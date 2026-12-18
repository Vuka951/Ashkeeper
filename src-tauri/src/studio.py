"""Private Studio worker. Only the explicit install command can download files."""
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import venv

CODE = "https://raw.githubusercontent.com/Stability-AI/stable-audio-3/4007b6f2987bcb760626c2b4ae3e3541753984e9/"
WEIGHTS = "https://huggingface.co/stabilityai/stable-audio-3-optimized/resolve/30cb2644da54bfa63275d1bc7f1fa67fc718680f/MLX/"
ROOT = Path("mlx")
PYTHON = Path("runtime/bin/python")
# Pinned upstream code and weights. Only text-to-audio inference is needed.
SOURCE_HASHES = {
    "LICENSE": "16bd922f0deee6f11a76f5582258fdc3abdf67c6b8719dbcafbc34dee31979a6",
    "models/__init__.py": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "models/defs/__init__.py": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "scripts/weights.py": "9b367084a8cfa6dffa090bf39e84f850981f689e43aab78112787fdcb3d16bf0",
    "scripts/sa3_mlx.py": "312c2833fac5ca270cbeebe7037b3fbeacd87b10c9b5d057587c5eaf824fb951",
    "scripts/examples.py": "011f05d5a690b2f46a7b8a0b898a4d94aa130205a121d12dfbdd18c6c8506213",
    "models/defs/dit_mlx.py": "7a57f7140c1c2ecde477c1029770f05adf1b77f8dd876a1231c5255da509e75a",
    "models/defs/t5gemma_mlx.py": "ec8f9c088c72174c75aabf9e54ce410d53ff306244ccd397657ac961683a11e3",
    "models/defs/sa3_pipeline.py": "e8aca5225eeda40e1d3f53c04968bbce9df6290021f4bdc5c1a67d6d68013de8",
    "models/defs/same_s_decoder.py": "2733dc254a67c133489108616652f353aec21566e900169b15d8d871ec57c88c"
}
MODEL_HASHES = {
    "dit_sm-music_f16.npz": "8ed3f38e2597f361ee675051f1265d9aa2ae2fffce1c61acd2e9fe31e1db1cbc",
    "dit_sm-sfx_f16.npz": "7e702d2640699a57fe436ca975fda16832040ba568c1e092c2ae826987558118",
    "same_s_decoder_f32.npz": "909928a8e6937c1ebe6ac4b729f0462bd3773704a11ea18278e42671dc69bfe4",
    "t5gemma_f16.npz": "8deb20489f36d9aec539f26c9c67321f99bc5fe300d470435ed6e76be4f16bbd"
}


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url, path, digest):
    if path.is_file() and checksum(path) == digest:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        part = Path(tmp) / "download"
        subprocess.run(["/usr/bin/curl", "-q", "--proto", "=https", "-fsSL",
                        "--connect-timeout", "20", "--retry", "2", "--max-time", "3600",
                        "-o", str(part), url], check=True)
        if checksum(part) != digest:
            raise ValueError("File verification failed")
        part.replace(path)


def install(kind):
    if kind not in ("music", "sfx"):
        raise ValueError("Unknown model")
    if not Path("ready-v1").exists() or not PYTHON.is_file():
        if sys.version_info < (3, 11):
            raise RuntimeError("Python 3.11+ required")
        venv.create("runtime", with_pip=True, symlinks=True)
        subprocess.run([str(PYTHON), "-I", "-m", "pip", "--isolated", "install",
                        "--only-binary=:all:", "mlx==0.32.5", "numpy>=1.24,<3",
                        "sentencepiece>=0.2,<0.3"], check=True)
    for name, digest in SOURCE_HASHES.items():
        remote = name if name == "LICENSE" else "optimized/mlx/" + name
        fetch(CODE + remote, ROOT / name, digest)
    subprocess.run([str(PYTHON), "-I", "-c",
                    "import mlx.core, numpy, sentencepiece"], check=True)
    Path("ready-v1").touch()
    for name in ("t5gemma_f16.npz", "same_s_decoder_f32.npz", f"dit_sm-{kind}_f16.npz"):
        fetch(WEIGHTS + name, ROOT / "models/mlx" / name, MODEL_HASHES[name])


def render(output):
    request = json.load(sys.stdin)
    script = str(ROOT / "scripts/sa3_mlx.py")
    sys.argv = [script, "--dit", "sm-" + request["kind"], "--decoder", "same-s",
                "--seed", str(request["seed"]), "--seconds", str(request["seconds"]),
                "--out", output, "--prompt=" + request["prompt"]]
    runpy.run_path(script, run_name="__main__")


if __name__ == "__main__":
    if sys.argv[1] == "install":
        install(sys.argv[2])
    elif sys.argv[1] == "generate":
        render(sys.argv[2])

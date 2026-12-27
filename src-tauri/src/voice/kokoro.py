"""Kokoro runs in its own local environment. Reply text arrives only on stdin."""
from pathlib import Path
import re
import sys

PACK = "kokoro-multi-lang-v1_0"


def install(archive):
    import subprocess
    import tarfile
    import venv
    import tempfile

    venv.create("runtime", with_pip=True)
    python = Path("runtime") / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    subprocess.run([str(python), "-I", "-m", "pip", "--disable-pip-version-check",
                    "install", "--only-binary=:all:", "sherpa-onnx==1.12.29",
                    "numpy==2.2.6", "sounddevice==0.5.3"], check=True)
    subprocess.run([str(python), "-I", "-c", "import numpy, sherpa_onnx, sounddevice"], check=True)
    if not Path(PACK).exists():
        with tempfile.TemporaryDirectory(dir=".") as tmp, tarfile.open(archive) as tar:
            tar.extractall(tmp, filter="data")
            (Path(tmp) / PACK).rename(PACK)
    Path("ready-v1").touch()


def sentences(text):
    # Keep titles with names. Prefer clause breaks to mid-phrase cuts when
    # limiting the size of one call to the offline synthesizer.
    for paragraph in text.splitlines():
        start = 0
        for match in re.finditer(r"(?<=[.!?…])\s+|$", paragraph):
            line = paragraph[start:match.start()].strip()
            if match.start() < len(paragraph) and re.search(
                    r"\b(?:Mr|Ms|Dr|Mrs|Prof|St|e\.g|i\.e)\.$", line, re.I):
                continue
            start = match.end()
            while len(line) > 200:
                cut = max(line.rfind(mark, 80, 200) for mark in (", ", "; ", ": ")) + 1
                if not cut:
                    cut = line.rfind(" ", 60, 201)
                if cut < 0:
                    cut = 200
                yield line[:cut]
                line = line[cut:].lstrip()
            if line:
                yield line


def phrasing(sentence, speed):
    """Return a modest pace adjustment and a pause in milliseconds."""
    ending = sentence.rstrip("\"'”’)]")
    pace, pause = 1.0, 0
    if ending.endswith(("…", "...")):
        pace, pause = 0.94, 210
    elif ending.endswith(("?", "？")):
        pace, pause = 0.97, 120
    elif ending.endswith(("!", "！")):
        pace, pause = 1.03, 85
    elif ending.endswith((".", "。")):
        pause = 85
    elif ending.endswith((",", ";", ":")):
        pause = 40
    return max(100, min(260, speed * pace)) / 180, pause


def load_engine():
    import sherpa_onnx as sherpa

    model = sherpa.OfflineTtsKokoroModelConfig(
        model=PACK+"/model.onnx", voices=PACK+"/voices.bin",
        tokens=PACK+"/tokens.txt", data_dir=PACK+"/espeak-ng-data", lang="en-us")
    return sherpa.OfflineTts(sherpa.OfflineTtsConfig(
        model=sherpa.OfflineTtsModelConfig(kokoro=model, num_threads=3)))


def render(text, name, speed, engine):
    import numpy as np
    voice = {"Emma": 21, "Michael": 16, "Voice01": 0, "Voice02": 1, "Voice03": 2, "Voice04": 3}[name]
    for sentence in sentences(text):
        pace, pause = phrasing(sentence, speed)
        audio = engine.generate(sentence, sid=voice, speed=pace)
        x = np.asarray(audio.samples, dtype=np.float32)
        if not x.size:
            continue
        if not np.isfinite(x).all():
            raise ValueError("Invalid voice output")
        # Narrow, tapered rejection of the two stationary tones measured in Kokoro 1.0.
        n = 1 << (len(x) + 2047).bit_length()
        freq = np.fft.rfftfreq(n, 1/audio.sample_rate)
        spectrum = np.fft.rfft(x, n)
        for hz in (4800, 9600):
            spectrum *= np.clip((abs(freq-hz)-12)/24, 0, 1)
        samples = np.fft.irfft(spectrum, n)[:len(x)]
        fade = min(len(x)//2, audio.sample_rate//200)
        if fade:
            ramp = np.linspace(0, 1, fade)
            samples[:fade] *= ramp
            samples[-fade:] *= ramp[::-1]
        # Top up existing end silence, never double it. Keep a single chunk
        # so the background prefetch still prepares the following sentence.
        gap = audio.sample_rate * pause // 1000
        if gap:
            tail = np.flatnonzero(np.abs(samples[-gap:]) > 0.003)
            if tail.size:
                missing = gap - (min(len(samples), gap) - tail[-1] - 1)
                samples = np.pad(samples, (0, missing))
        yield audio.sample_rate, np.clip(samples, -1, 1).astype("float32")


def play(chunks):
    from concurrent.futures import ThreadPoolExecutor
    import sounddevice as sd

    rate, first = next(chunks)
    with ThreadPoolExecutor(max_workers=1) as worker, sd.OutputStream(
            samplerate=rate, channels=1, dtype="float32") as output:
        current = first
        while True:
            future = worker.submit(next, chunks, None)
            output.write(current)
            following = future.result()
            if following is None:
                break
            _, current = following


def serve():
    import json
    engine = load_engine()
    lines = iter(sys.stdin.buffer)

    def turn(first):
        line = first
        while line:
            request = json.loads(line)
            if request is None:
                return
            name, speed, text = request
            yield from render(text, name, speed, engine)
            line = next(lines, None)

    for first in lines:
        if first.strip() != b"null":
            play(turn(first))
        sys.stdout.buffer.write(b"+")
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    if sys.argv[1] == "install":
        install(sys.argv[2])
    elif sys.argv[1] == "export":
        import wave
        with wave.open(sys.argv[4], "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            for rate, samples in render(sys.stdin.buffer.read().decode("utf-8"), sys.argv[2], int(sys.argv[3]), load_engine()):
                if not output.getnframes():
                    output.setframerate(rate)
                output.writeframesraw((samples * 32767).astype("<i2").tobytes())
    elif sys.argv[1] == "worker":
        serve()
    else:
        play(render(sys.stdin.buffer.read().decode("utf-8"), sys.argv[1], int(sys.argv[2]), load_engine()))

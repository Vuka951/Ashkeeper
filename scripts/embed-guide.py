"""Refresh the bundled guide vectors with the Library Q8 GGUF and llama-server."""
from pathlib import Path
import json
import math
import os
import secrets
import socket
import struct
import subprocess
import sys
import time
import urllib.request

docs = Path(__file__).resolve().parents[1] / "docs"
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
token = secrets.token_hex(16)
server = subprocess.Popen([
    sys.argv[1], "-m", sys.argv[2], "--offline", "--no-ui", "--embedding",
    "--pooling", "last", "--host", "127.0.0.1", "--port", str(port),
    "-c", "512", "-np", "1", "--alias", "local"
], env=dict(os.environ, LLAMA_API_KEY=token))


def call(path, data=None):
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}/v1/{path}",
        json.dumps(data).encode() if data else None,
        {"Authorization": "Bearer " + token, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


try:
    for _ in range(500):
        try:
            call("models")
            break
        except OSError:
            if server.poll() is not None:
                raise
            time.sleep(0.1)
    output = bytearray()
    for part in (docs / "guide.txt").read_text(encoding="utf-8").strip().split("\n\n"):
        assert len(part.encode()) < 480
        vector = call("embeddings", {"input": part, "model": "local"})["data"][0]["embedding"]
        norm = math.sqrt(sum(x*x for x in vector))
        output.extend(struct.pack("<1024f", *(x/norm for x in vector)))
    (docs / "guide.f32").write_bytes(output)
finally:
    server.terminate()
    server.wait()

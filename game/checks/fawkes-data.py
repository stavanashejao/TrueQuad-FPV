"""Fetch the four recorded flights to an external folder and decode locally."""

import hashlib
import subprocess
import sys
from pathlib import Path

folder = Path(sys.argv[1]).resolve()
folder.mkdir(parents=True, exist_ok=True)
decoder = Path(sys.argv[2]).resolve()
base = "https://raw.githubusercontent.com/mdimitri/bbx-analyzer/7cf2aeb0b37901533dc257b95d905b60d0eb9a47/logs/"
flights = {
    "122732": "b73bd6014eb63b3f6030499b63ac26a0e3bba7509ad257a477981fd9a3b4a8eb",
    "124526": "c6cf96339c7b9a98385c383a65a07216c31407f195f1a6aaa4ef5ffb3df3fb02",
    "130023": "4d70c89fb336f0961f02768ddae3b4c251fc9ef22f926e72855f3b29b75d4cd9",
    "131418": "e6074ac865ce26d84752d7ade748f086daecd6034a6f363dd4acc81f1239277b",
}
for i, (time, digest) in enumerate(flights.items()):
    file = folder / f"fawk{i}.bbl"
    url = base + f"BTFL_BLACKBOX_LOG_FAWKES_20261010_{time}_SUB250REDFOXF722AIO.BBL"
    data = (
        file.read_bytes()
        if file.exists()
        else subprocess.check_output(["curl", "-fsSL", "--retry", "2", url])
    )
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Recording mismatch for {time}")
    if not file.exists():
        file.write_bytes(data)
    subprocess.run([decoder, file], check=True)

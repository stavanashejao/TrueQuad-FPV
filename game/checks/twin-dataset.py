import os, subprocess, hashlib, json, re, concurrent.futures as cf
import pandas as pd, numpy as np, io
from pathlib import Path
import gzip, urllib.parse, csv, sys

decoder = os.environ.get("BLACKBOX_DECODER", "blackbox_decode")
root = Path(__file__).resolve().parent.parent
li = json.load(open(root / "docs/twin-sources.json"))
selected = set(
    re.findall(
        r'"([a-f0-9]{5})(?:\.\d+)?"', (root / "checks/twin-validation.mjs").read_text()
    )
)


def download(key):
    repo, rev, path, size = li[key]
    url = (
        "https://raw.githubusercontent.com/"
        + repo
        + "/"
        + rev
        + "/"
        + urllib.parse.quote(path)
    )
    b = subprocess.check_output(
        ["curl", "-fsSL", "--max-time", "90", "--retry", "1", url]
    )
    if (
        len(b) != size
        or hashlib.sha1(b"blob " + str(size).encode() + b"\0" + b).hexdigest() != key
    ):
        raise ValueError(key)
    Path(key + ".bbl").write_bytes(gzip.decompress(b) if path.endswith(".gz") else b)


def run(f):
    key = f[:-4]
    if Path(key + ".meta").exists():
        return
    if not Path(f).exists():
        download(key)
    repo, commit, path, size = li[key]
    data = open(f, "rb").read()
    sections = [m.start() for m in re.finditer(b"H Product:Blackbox", data)] + [
        len(data)
    ]
    rows = []
    for index, (lo, hi) in enumerate(zip(sections, sections[1:]), 1):
        block = data[lo:hi]
        h = block[:13000].decode("latin1")
        field = lambda name: (re.findall("^H " + name + ":([^\\n]*)", h, re.M) or [""])[
            0
        ].strip()
        craft = field("Craft name")[:45]
        id = key + "." + str(index)
        record = dict(
            id=id,
            craft=craft,
            rev=field("Firmware revision")[:26],
            poles=field("motor_poles"),
            high=field("blackbox_high_resolution"),
            g=field("acc_1G"),
            file=key,
            status="excluded",
        )
        rows.append(record)
        if (
            not record["rev"].startswith("Betaflight")
            or hi - lo < 60000
            or re.search(
                "sitl|simulat|demo|synthetic|wing|bench|fake|generated|testpattern",
                repo + " " + path + " " + craft,
                re.I,
            )
            or repo in ["Nordix1/SkyVitals-Updates", "raaaaaif/aleph-margin"]
        ):
            continue
        if "motor[3]" not in field("Field I name") or "motor[4]" in field(
            "Field I name"
        ):
            continue
        try:
            record["status"] = "decode"
            raw = subprocess.check_output(
                ["timeout", "30", decoder, "--index", str(index), "--stdout", f],
                stderr=subprocess.DEVNULL,
            )
            use = [
                "time (us)",
                "vbatLatest (V)",
                "amperageLatest (A)",
                "accSmooth[2]",
            ] + [
                k + "[" + str(i) + "]"
                for k in ["gyroADC", "motor", "eRPM", "setpoint", "rcCommand"]
                for i in range(4)
            ]
            a = pd.read_csv(
                io.BytesIO(raw),
                skipinitialspace=True,
                usecols=lambda k: k in use,
                on_bad_lines="skip",
                dtype="float64",
            )
            del raw
            t = a["time (us)"].values
            duration = (t[-1] - t[0]) * 1e-6
            gyro = a[["gyroADC[0]", "gyroADC[1]", "gyroADC[2]"]].values
            motors = a[["motor[%d]" % i for i in range(4)]].values
            scale = 10 if record["high"] == "1" else 1
            record.update(
                duration=round(duration, 2),
                n=len(a),
                fingerprint=hashlib.sha256(
                    np.column_stack([np.diff(t), gyro[1:], motors[1:]])
                    .astype("<f8")
                    .tobytes()
                ).hexdigest(),
                status="short or insufficient motion",
            )
            if (
                duration < 4
                or len(a) < 1000
                or not np.isfinite(gyro).all()
                or np.sum(np.max(abs(gyro), axis=1) > 20 * scale) < 250
                or np.ptp(motors) < 100
            ):
                continue
            record.update(
                status="motion",
                rpm="eRPM[3]" in a,
                va="vbatLatest (V)" in a and "amperageLatest (A)" in a,
                rc="rcCommand[3]" in a,
                acc="accSmooth[2]" in a,
            )
            if "vbatLatest (V)" in a:
                record["v"] = round(float(a["vbatLatest (V)"].quantile(0.95)), 2)
            if key[:5] in selected and record["rpm"]:
                cols = [k for k in a if not k.startswith("rcCommand")]
                np.savetxt(
                    id + ".clean",
                    a[cols].values,
                    delimiter=",",
                    header=",".join(cols),
                    comments="",
                    fmt=[
                        "%.2f" if " (V)" in k or " (A)" in k else "%.0f" for k in cols
                    ],
                )
            if "setpoint[2]" in a:
                targets = a[["setpoint[%d]" % i for i in range(3)]].values / scale
                record["track"] = round(
                    float(np.sqrt(np.mean((targets - gyro / scale) ** 2))), 3
                )
        except Exception as e:
            print(id, str(e)[:70], flush=True)
    json.dump(rows, open(key + ".meta", "w"))
    print(repo, len(rows), sum(i["status"] == "motion" for i in rows), flush=True)


def catalog():
    seen = set()
    keys = "id status duration n rpm va acc rc track".split()
    with open("twin-screen.csv", "w", newline="") as out:
        writer = csv.DictWriter(
            out, fieldnames=keys, extrasaction="ignore", lineterminator="\n"
        )
        writer.writeheader()
        for key in li:
            for x in json.load(open(key + ".meta")):
                if li[key][0].startswith(
                    ("Sierra1729/", "Extelligence-ai/", "cmpsmn/")
                ):
                    x["status"] = "uncertain source"
                if x["status"] == "motion":
                    if x["fingerprint"] in seen:
                        x["status"] = "duplicate"
                    seen.add(x["fingerprint"])
                writer.writerow(x)


if __name__ == "__main__":
    if "--catalog-only" not in sys.argv:
        with cf.ProcessPoolExecutor(2) as pool:
            list(
                pool.map(
                    run,
                    [
                        key + ".bbl"
                        for key in li
                        if "--pairs" not in sys.argv or key[:5] in selected
                    ],
                )
            )
    if "--pairs" not in sys.argv:
        catalog()

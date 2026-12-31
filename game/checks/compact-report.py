"""Run with a directory containing compact audit and view logs. Writes the map inventory."""

import json, sys
from pathlib import Path

root = Path(sys.argv[1])
catalog = json.loads(Path("expansion/catalog.json").read_text())
audit = [
    json.loads(row)
    for row in (root / "audit").read_text().splitlines()
    if row.startswith('{"n":')
]
views = {
    int(i): json.loads(line)
    for i, line in (
        s.split(" ", 1) for s in (root / "render4").read_text().splitlines()
    )
}
assert len(audit) == len(catalog) == len(views) == 36
print("""## Recovery ledger

All measurements below are local. Dimensions are square side lengths in metres. Downloads are actual UTF-8 bytes. Counts refer to authored and generated definitions with centre checks, not a tally of routes completed by a pilot. Each signature is an abbreviated activity. The peak calls and triangles are independent maxima across three scenery-only views. Android L/M/H means low, mid and upper device tiers. U means unverified.

|#|Park|Side m|Pads|Areas|Gaps|Secrets|Races|Lines|Missions|Signature|Bytes|Peak calls / triangles|Android L/M/H|Status|
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---|---|---|""")
for m, a in zip(catalog, audit):
    assert m["id"] == a["id"] and not a["faults"]
    i = m["n"]
    v = views[i]
    assert v["distance"] > 0.35 and len(v["metrics"]) == 3
    assert all((root / "views4" / f"{i:02}-{j}.jpg").is_file() for j in range(3))
    peaks = " / ".join(
        str(max(r[k] for r in v["metrics"])) for k in ["calls", "triangles"]
    )
    print(
        "|"
        + "|".join(
            map(
                str,
                [
                    i,
                    m["name"],
                    a["side"],
                    *a["counts"],
                    a["signature"],
                    a["bytes"],
                    peaks,
                    "U/U/U",
                    "Prototype",
                ],
            )
        )
        + "|"
    )
print(
    "\nTotals for the expansion in table order, from pads through missions, are "
    + ", ".join(map(str, map(sum, zip(*(a["counts"] for a in audit)))))
    + "."
)

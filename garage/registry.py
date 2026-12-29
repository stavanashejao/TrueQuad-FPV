"""Extract identifier-only offline indexes from the two pinned upstream files."""
import json
from pathlib import Path
import re
import sys

inav, copter = (Path(arg).read_text() for arg in sys.argv[1:])
indexes = {
    "inav": sorted(set(re.findall(r"^      - name: ([a-z][a-z0-9_]+)\s*$", inav, re.M))),
    "ap": sorted(set(re.findall(r"<h3>([A-Z][A-Z0-9_]+)(?=[: (])", copter))),
}
for family, names in indexes.items():
    print(family, len(names))
    assert len(names) > 400
Path(__file__).with_name("names.json").write_text(json.dumps(indexes, indent=2)+"\n")

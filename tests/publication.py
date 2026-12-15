"""Check public fixtures and relative links in an artifact-free checkout."""

import gzip
import json
import re
from io import BytesIO
from pathlib import Path

from pypdf import PdfReader

release = Path("docs/release")
demo = json.loads(gzip.decompress(Path("demo/fictional.bin").read_bytes()))
assert set(demo) == {
    "records",
    "profiles",
    "models",
    "forecast",
    "example",
    "india",
    "original",
}
assert len(demo["profiles"]) == 10000 and len(demo["records"]) == 77322
assert all(
    re.fullmatch("IN[0-9]{5}|D10[1-4]", row[0]) and len(row) == 9 and row[3] >= row[2]
    for row in demo["records"]
)
assert [r[1] for r in demo["records"] if r[0] == "D101" and r[3] <= 1768003200] == [
    "E01",
    "E02",
]
assert [round(r["metrics"]["Selected"]["auc"], 3) for r in demo["models"]] == [
    0.591,
    0.500,
    0.795,
]
assert all(not r["errors"] for r in demo["models"])
assert (
    demo["forecast"]["metrics"]
    == json.loads((release / "forecast.json").read_text())["metrics"]
)
assert demo["forecast"]["evaluated"] == 35
assert set(json.loads((release / "horizons.json").read_text())) == {"7", "14", "30"}
pdf = PdfReader(BytesIO((release / "D101.pdf").read_bytes()))
content = " ".join(page.extract_text() for page in pdf.pages)
assert "E02" in content and "E03" not in content and "E04" not in content
for md in [Path("README.md"), Path("HANDOFF.md"), *Path("docs").rglob("*.md")]:
    for ref in re.findall(r"\]\(([^)\s]+)\)", md.read_text()):
        if not ref.startswith(("https://", "http://", "#")):
            assert (md.parent / ref.split("#")[0]).exists(), (md, ref)
print("Verified demo, evidence boundaries, evaluations and local documentation links.")

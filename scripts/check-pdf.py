"""Offline acceptance checks for PDF exports and the exact downloaded JSON."""
import json, re, sys
from pathlib import Path
from pypdf import PdfReader

folder = Path(sys.argv[1])
for stem in ("storefront", "long", "saved", "measurements"):
    source = json.loads((folder / (stem + ".json")).read_text(encoding="utf8"))
    pdf = PdfReader(folder / (stem + ".pdf"))
    pages = [page.extract_text() for page in pdf.pages]
    text = " ".join(" ".join(pages).split())
    compact = re.sub(r"\s+", "", text)
    for i, page in enumerate(pages, 1):
        assert f"Page{i}of{len(pages)}" in re.sub(r"\s+", "", page)
        assert len(page.strip()) > 65, "Empty page"
    assert (source.get("revision") or source["snapshotSha256"]) in compact
    if stem in ("storefront", "long"):
        paths = source["affected"]
        comparison = source["comparison"]
        for label, count in [
            ("Direct paths", sum(p["kind"] == "direct" for p in paths)),
            ("Indirect paths", sum(p["kind"] == "indirect" for p in paths)),
            ("New failures", len(comparison["newFailures"])),
            ("Existing failures", len(comparison["preExistingFailures"]))
        ]:
            assert re.search(r"(?<!\d)" + str(count) + " " + label, text), label
        for path in paths:
            assert path["file"] in compact, path["file"][-50:]
        for phase, before in source["baseline"]["checks"].items():
            assert " ".join([phase, before, source["candidate"]["checks"][phase]]) in text
        assert "Measurements unavailable" in text
        assert source["nextStep"] in text
        assert "legacy delivery estimate" in text and "ERR_MODULE_NOT_FOUND" in text
    if stem == "long":
        assert len(pages) > 1
        links = [ref.get_object().get("/A", {}).get("/URI") for p in pdf.pages for ref in p.get("/Annots", [])]
        assert "https://osv.dev/vulnerability/GHSA-29mw-wpgm-hmr9" in links
        assert "1 of 2 locked versions checked" in text
    elif stem == "saved":
        assert str(len(source["usage"])) + " Usage records" in text
        assert "No baseline and candidate experiment" in text
    elif stem == "measurements":
        assert "Verified measurements" in text
        for part in ("before", "after", "savings"):
            for key in ("rawBytes", "gzipBytes", "runtimePackages", "scanMedianMs"):
                assert str(source[part][key]) in text
    print("PASS", stem, len(pages), "page(s) read offline and matched to JSON")

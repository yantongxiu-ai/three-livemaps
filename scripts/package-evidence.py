"""Bundle measured outputs for both HTTP and local-file preview."""

import json
import sys
from pathlib import Path

assets = Path(__file__).resolve().parents[1] / "assets" / "evidence"
results = {}
for key, name in zip(("ocr", "pill"), sys.argv[1:], strict=True):
    payload = json.loads(Path(name).read_text(encoding="utf-8-sig"))
    dump = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    (assets / f"{key}-results.json").write_text(dump, encoding="utf-8", newline="\n")
    results[key] = payload

module = "window.RECOGNITION_EVIDENCE = " + json.dumps(results, ensure_ascii=False, separators=(",", ":")) + ";\n"
(assets / "results.js").write_text(module, encoding="utf-8", newline="\n")

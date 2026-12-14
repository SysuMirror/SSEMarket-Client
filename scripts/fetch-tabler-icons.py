"""重新生成 src/assets/icons/tabler-subset.json（站内实际引用的 tabler 图标子集）。

用法：python3 scripts/fetch-tabler-icons.py . src/assets/icons/tabler-subset.json

新增图标后跑一次即可；脚本会报告 Iconify 集里不存在的图标名（这些名字运行时会 404，图标空白）。
只依赖 Python 标准库，不进前端包。"""
import json
import re
import sys
import urllib.request
from pathlib import Path

repo = Path(sys.argv[1])
out = Path(sys.argv[2])
names = set()
for path in list(repo.glob("src/**/*.vue")) + list(repo.glob("src/**/*.ts")) + list(repo.glob("src/**/*.tsx")):
    if ".bak" in path.name or path.name.endswith(".test.ts"):
        continue
    text = path.read_text(encoding="utf-8", errors="ignore")
    names.update(re.findall(r"tabler:([a-z0-9-]+)", text))
names = sorted(names)
icons, aliases, not_found = {}, {}, []
for i in range(0, len(names), 60):
    batch = names[i:i + 60]
    url = "https://api.iconify.design/tabler.json?icons=" + ",".join(batch)
    req = urllib.request.Request(url, headers={"User-Agent": "curl/8.5.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    icons.update(data.get("icons", {}))
    aliases.update(data.get("aliases", {}))
    not_found.extend(data.get("not_found", []))
missing = [n for n in names if n not in icons and n not in aliases]
collection = {"prefix": "tabler", "width": 24, "height": 24, "icons": dict(sorted(icons.items()))}
if aliases:
    collection["aliases"] = dict(sorted(aliases.items()))
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"requested={len(names)} icons={len(icons)} aliases={len(aliases)} not_found={not_found} missing={missing}")
print(f"wrote {out} ({out.stat().st_size} bytes)")

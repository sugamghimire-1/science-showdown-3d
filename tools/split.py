"""One-time: split game/index.html back into editable sources under src/.
Run from the project root: python tools/split.py
Bytes are kept exactly (stray \\r characters inside lines included), so build.py round-trips.
"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / "game" / "index.html").read_bytes().decode("utf-8")
lines = html.split("\n")

def idx(pred, start=0):
    for i in range(start, len(lines)):
        if pred(lines[i]):
            return i
    raise SystemExit("marker not found")

def put(path, text):
    path.write_bytes(text.encode("utf-8"))

s_open = idx(lambda l: l.strip() == "<style>")
s_close = idx(lambda l: l.strip() == "</style>", s_open)
m_open = idx(lambda l: l.strip() == '<script type="module">', s_close)
m_close = max(i for i, l in enumerate(lines) if l.strip() == "</script>")

src = ROOT / "src"
(src / "js").mkdir(parents=True, exist_ok=True)
put(src / "head.html", "\n".join(lines[:s_open]) + "\n")
put(src / "style.css", "\n".join(lines[s_open + 1:s_close]) + "\n")
put(src / "body.html", "\n".join(lines[s_close + 1:m_open]) + "\n")
put(src / "tail.html", "\n".join(lines[m_close + 1:]))

marker = re.compile(r"^// ===== (\S+\.js) =====")
name, buf, parts = "00_imports.js", [], []
for l in lines[m_open + 1:m_close]:
    m = marker.match(l)
    if m:
        parts.append((name, buf)); name, buf = m.group(1), []
    buf.append(l)
parts.append((name, buf))
for n, b in parts:
    put(src / "js" / n, "\n".join(b) + "\n")
print("wrote", len(parts), "js files")

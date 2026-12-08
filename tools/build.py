"""Build game/index.html from src/ (run from anywhere): python tools/build.py
Test builds: python tools/build.py --out index.<name>.html   (writes game/index.<name>.html, same folder so ./three paths work)

src/head.html            everything before <style>
src/style.css            the page CSS
src/body.html            markup between </style> and the game script
src/js/*.js              the game script, joined in file-name order into ONE module
                         (they share one scope, exactly like the original single file)
src/tail.html            everything after the game script
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
src = ROOT / "src"
rd = lambda p: p.read_bytes().decode("utf-8")  # keep line endings exactly as written
js = "".join(rd(p) for p in sorted((src / "js").glob("*.js")))
out = (rd(src / "head.html") + "<style>\n" + rd(src / "style.css") + "</style>\n"
       + rd(src / "body.html") + '<script type="module">\n' + js + "</script>\n" + rd(src / "tail.html"))
dest = ROOT / "game" / (sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else "index.html")
dest.write_bytes(out.encode("utf-8"))
print(f"built game/{dest.name} ({len(out.encode('utf-8')) / 1024:.0f} KB)")

"""Create the offline single-file demo from the browser source."""
import re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
dist = root / "dist"
page = (dist / "index.html").read_text(encoding="utf-8")
css = (dist / "style.css").read_text(encoding="utf-8")
page, styles = re.subn(r'<link rel="stylesheet" href="\./style\.css(?:\?[^"]*)?">',
                       lambda _: f"<style>\n{css}</style>", page)
if styles != 1:
    raise ValueError("Expected one CityBranch stylesheet")
scripts = []

def collect(match):
    js = (dist / match.group(1)).read_text(encoding="utf-8")
    if "</script" in js.lower():
        raise ValueError("A literal closing script tag cannot appear in the inline build")
    scripts.append(f"<script>\n{js}</script>")
    return ""

page = re.sub(r'<script defer src="\./([\w.-]+\.js)(?:\?[^"]*)?"></script>\n', collect, page)
if not scripts:
    raise ValueError("No CityBranch scripts found")
page = page.replace("</body>", "\n".join(scripts) + "\n</body>")
(root / "CityBranch.html").write_text(page, encoding="utf-8")

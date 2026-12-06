"""Create the offline single-file apps from the browser source.

dist/index.html (the planner app) → CityBranch.html
dist/trip.html (the attendee travel helper) → CityBranch-trip.html
"""
import re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
dist = root / "dist"
PAGES = (("index.html", "style.css", "CityBranch.html"), ("trip.html", "trip.css", "CityBranch-trip.html"))


def build(source, stylesheet, output):
    page = (dist / source).read_text(encoding="utf-8")
    css = (dist / stylesheet).read_text(encoding="utf-8")
    page, styles = re.subn(r'<link rel="stylesheet" href="\./' + re.escape(stylesheet) + r'(?:\?[^"]*)?">',
                           lambda _: f"<style>\n{css}</style>", page)
    if styles != 1:
        raise ValueError(f"Expected one stylesheet in {source}")
    scripts = []

    def collect(match):
        js = (dist / match.group(1)).read_text(encoding="utf-8")
        if "</script" in js.lower():
            raise ValueError("A literal closing script tag cannot appear in the inline build")
        scripts.append(f"<script>\n{js}</script>")
        return ""

    # Scripts the hosted page loads on demand (data-lazy, see dist/lazy.js) are inlined too, in
    # page order, so every panel works from the single file without a network.
    page = re.sub(r'<script (?:defer src|data-lazy="[\w ]+" data-src)="\./([\w.-]+\.js)(?:\?[^"]*)?"></script>\n', collect, page)
    if "data-lazy" in page:
        raise ValueError("A lazy script tag was not inlined")
    if not scripts:
        raise ValueError(f"No CityBranch scripts found in {source}")
    page = page.replace("</body>", "\n".join(scripts) + "\n</body>")
    (root / output).write_text(page, encoding="utf-8")


for source, stylesheet, output in PAGES:
    build(source, stylesheet, output)

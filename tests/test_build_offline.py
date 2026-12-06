import re
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent


def test_offline_build_makes_both_single_file_pages():
    subprocess.run([sys.executable, str(root / "scripts" / "build_offline.py")], check=True)
    for name, marker in (("CityBranch.html", "CityFutureToronto"), ("CityBranch-trip.html", "CityTrip")):
        page = (root / name).read_text(encoding="utf-8")
        assert marker in page
        assert not re.search(r'<script[^>]+src=', page), name
        assert '<link rel="stylesheet"' not in page, name

"""Prepare the station-only Paris timetable during a deployment build."""
from argparse import ArgumentParser
from pathlib import Path
import sys

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))
from future_cities import PARIS_FEED, compact_paris_feed, refresh_paris_feed

if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Use a previously downloaded IDFM GTFS archive")
    options = parser.parse_args()
    if options.source:
        PARIS_FEED.parent.mkdir(parents=True, exist_ok=True)
        compact_paris_feed(options.source, PARIS_FEED)
    else:
        refresh_paris_feed()
    print(f"Paris station timetable prepared ({PARIS_FEED.stat().st_size:,} bytes).")

#!/usr/bin/env python3
"""Refresh selected context samples from the official TTC 2024 workbook.

Usage: python scripts/build_transit.py <downloaded workbook.xlsx>
Dependency: openpyxl (development only). The site does not fetch anything.
Source: https://open.toronto.ca/dataset/ttc-subway-delay-data/
Licence: https://open.toronto.ca/open-data-license/
"""
import datetime
import json
from pathlib import Path
import re
import sys

import openpyxl

DATES = {"2024-07-15", "2024-07-16", "2024-08-17"}

def build(path):
    rows = openpyxl.load_workbook(path, read_only=True, data_only=True)["Subway"].values
    if tuple(next(rows)[:9]) != ("Date", "Time", "Day", "Station", "Code", "Min Delay", "Min Gap", "Bound", "Line"):
        raise ValueError("Unexpected TTC workbook columns")
    keep = []
    for day, time, _, station, code, delay, _, bound, line, *_ in rows:
        if not isinstance(day, datetime.datetime) or str(day.date()) not in DATES or not isinstance(delay, int) or delay <= 0:
            continue
        if not isinstance(time, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", time):
            raise ValueError(f"Invalid TTC time {time!r}")
        keep.append([str(day.date()), time, station.strip(), delay, line, code])
    if {row[0] for row in keep} != DATES:
        raise ValueError("Expected all selected sample dates")
    out = Path(__file__).resolve().parents[1] / "dist" / "history-transit.js"
    data = "[\n" + "\n".join("    " + json.dumps(x, ensure_ascii=False) + "," for x in sorted(keep)) + "\n  ]"
    start, tail = out.read_text(encoding="utf-8").split("/* TTC BEGIN */", 1)
    _, end = tail.split("/* TTC END */", 1)
    out.write_text(start + "/* TTC BEGIN */" + data + "/* TTC END */" + end, encoding="utf-8")
    print(f"Wrote {len(keep)} verified TTC context rows.")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    build(sys.argv[1])

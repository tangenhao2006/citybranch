"""Aggregate public 2025 NYC TLC and MLB data around Citi Field."""
import argparse
import csv
from collections import defaultdict
from datetime import date, datetime, timedelta
import io
import json
from pathlib import Path
import sys
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from future_toronto import download

NY = ZoneInfo("America/New_York")
MONTHS = ("2025-06-01", "2025-07-01", "2025-08-01")
SCHEDULE = ("https://statsapi.mlb.com/api/v1/schedule?sportId=1&teamId=121"
            "&startDate=2025-06-01&endDate=2025-07-31")


def trips_url(first, last):
    return "https://data.cityofnewyork.us/resource/nt46-nv3c.csv?" + urlencode({
        "$select": "request_datetime,pickup_datetime",
        "$where": f"pulocationid=93 AND pickup_datetime >= '{first}T00:00:00' "
                  f"AND pickup_datetime < '{last}T00:00:00'",
        "$limit": 50000, "$order": "pickup_datetime,:id",
    })


def aggregate(first, last, text):
    days = defaultdict(lambda: [[0, 0.0, 0] for _ in range(24)])
    count = 0
    for row in csv.DictReader(io.StringIO(text)):
        pickup = datetime.fromisoformat(row["pickup_datetime"])
        cell = days[pickup.date().isoformat()][pickup.hour]
        cell[0] += 1
        count += 1
        raw_request = row["request_datetime"]
        if raw_request:
            wait = (pickup - datetime.fromisoformat(raw_request)).total_seconds() / 60
            if 0 <= wait <= 120:
                cell[1] += wait
                cell[2] += 1
    if not count or count >= 50000:
        raise ValueError("The zone query returned an empty or truncated month")
    days_expected = (date.fromisoformat(last) - date.fromisoformat(first)).days
    if len(days) != days_expected:
        raise ValueError("Incomplete date coverage in the zone query")
    return {day: [[n, round(total / known, 2) if known else None] for n, total, known in cells]
            for day, cells in sorted(days.items())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--june", type=Path)
    parser.add_argument("--july", type=Path)
    parser.add_argument("--schedule", type=Path)
    args = parser.parse_args()
    days = {}
    for first, last, override in zip(MONTHS[:-1], MONTHS[1:], (args.june, args.july)):
        text = override.read_text() if override else download(trips_url(first, last), timeout=50).decode()
        days.update(aggregate(first, last, text))
    schedule = args.schedule.read_text() if args.schedule else download(SCHEDULE).decode()
    matches = []
    for day in json.loads(schedule)["dates"]:
        for game in day["games"]:
            if game["venue"]["id"] != 3289 or game["status"]["abstractGameState"] != "Final":
                continue
            # Approximate egress as three hours after the published start.
            end = datetime.fromisoformat(game["gameDate"]).astimezone(NY) + timedelta(hours=3)
            matches.append([end.date().isoformat(), end.hour])
    if len(matches) < 3:
        parser.error("Missing Citi Field schedule")
    file = ROOT / "dist" / "nyc-ride-data.js"
    with file.open("w", encoding="utf-8") as out:
        out.write("// NYC TLC high-volume FHV trips, Zone 93, and MLB Citi Field schedule.\n")
        out.write("const CityNYCRideData = {\n")
        out.write("  excludeMatches: true,\n")
        out.write("  matches: " + json.dumps(matches, separators=(",", ":")) + ",\n")
        out.write("  days: {\n")
        for day, cells in days.items():
            out.write(f'    "{day}": '+json.dumps(cells, separators=(",", ":"))+",\n")
        out.write("  }\n};\nif(typeof module!=='undefined')module.exports=CityNYCRideData;\n")
    print(f"Zone 93: {len(days)} days and {len(matches)} Citi Field games.")


if __name__ == "__main__":
    main()

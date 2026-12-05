"""Bundle public 2026 Ward 10 ride-hailing hourly aggregates for CityBranch."""
import argparse
from collections import defaultdict
import csv
from datetime import date, datetime, time, timedelta
import io
import json
from pathlib import Path
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from future_toronto import TORONTO, download

SOURCE = "https://opendata.toronto.ca/transportation.services/private-transportation-company-dev/trips/trips_2026.zip"
# City of Toronto's final match schedule. Use kickoff + 2 hours as a
# reproducible approximation of when post-match dispersal began.
MATCHES = [
    ["2026-06-12", 17], ["2026-06-17", 21], ["2026-06-20", 18],
    ["2026-06-23", 21], ["2026-06-26", 17], ["2026-07-02", 21],
]


def aggregate(archive):
    hours = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))
    for name in archive.namelist():
        if not name.endswith(".csv"):
            continue
        with archive.open(name) as source:
            reader = csv.DictReader(io.TextIOWrapper(source, encoding="utf-8-sig", newline=""))
            for row in reader:
                if row["pickup_ward"] != "10 - Spadina-Fort York":
                    continue
                local_day, pickup = row["pickup_hr"].split(" ", 1)
                hour = int(pickup[:2])
                trips = int(row["trips_total"])
                cell = hours[local_day][hour]
                cell[0] += trips
                if row["waittime_avg"]:
                    wait = float(row["waittime_avg"])
                    if wait >= 0:
                        cell[1] += trips * wait
                        cell[2] += trips

    def is_regular_day(day):
        today = date.fromisoformat(day)
        tomorrow = today + timedelta(days=1)
        offset = lambda value: datetime.combine(value, time.min, TORONTO).utcoffset()
        return offset(today) == offset(tomorrow)

    return {
        day: [[count, round(weighted / observed, 2) if observed else None]
              for count, weighted, observed in (cells[hour] for hour in range(24))]
        for day, cells in sorted(hours.items())
        if len(cells) == 24 and is_regular_day(day)
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Previously downloaded official 2026 ZIP")
    args = parser.parse_args()
    source = args.archive or io.BytesIO(download(SOURCE, limit=75_000_000, timeout=60))
    with ZipFile(source) as archive:
        days = aggregate(archive)
    if len(days) < 30 or any(day not in days for day, _ in MATCHES):
        parser.error("The official archive does not contain complete reference data")
    file = ROOT / "dist" / "toronto-ride-data.js"
    with file.open("w", encoding="utf-8") as output:
        output.write("// Contains information licensed under the Open Government Licence – Toronto.\n")
        output.write("const CityTorontoRideData = {\n")
        output.write("  matches: " + json.dumps(MATCHES, separators=(",", ":")) + ",\n")
        output.write("  days: {\n")
        for day, cells in days.items():
            output.write(f'    "{day}": ' + json.dumps(cells, separators=(",", ":")) + ",\n")
        output.write("  }\n};\nif(typeof module!=='undefined')module.exports=CityTorontoRideData;\n")
    print(f"Ward 10: {len(days)} complete days, {min(days)} to {max(days)}.")


if __name__ == "__main__":
    main()

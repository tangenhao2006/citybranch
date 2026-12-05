"""Build the Exhibition Place subset from Toronto Open Data downloads."""
import argparse
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from future_toronto import SNAPSHOT_PATH, download, inside, now

DATA = "https://ckan0.cf.opendata.inter.prod-toronto.ca"
CENTRE = DATA + "/dataset/1d079757-377b-4564-82df-eb5638583bfb/resource/7bc94ccf-7bcf-4a7d-88b1-bdfc8ec5aaf1/download/centreline-version-2-4326.geojson"
SVC = DATA + "/dataset/7a0ac637-43da-4e42-a79c-6d8279e21d85/resource/68c727f5-fd14-46e1-9023-1cd002ab7294/download/svc_most_recent_summary_data.csv"
TMC = DATA + "/dataset/811c4c10-7e5d-4c76-8d42-dab4e31c8265/resource/d5999173-dd33-4156-a5c7-bbbf2d2763b8/download/tmc_most_recent_summary_data.csv"

def read(url, local):
    if local:
        with Path(local).open(encoding="utf-8-sig") as file:
            yield from file
    else:
        import io
        yield from io.TextIOWrapper(io.BytesIO(download(url, 150_000_000, 60)), encoding="utf-8-sig")


def streets(lines):
    for line in lines:
        if not line.lstrip().startswith('{ "type": "Feature",'):
            continue
        record = json.loads(line.strip().removesuffix(","))
        props = record["properties"]
        geom = record["geometry"]
        paths = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
        for path in paths:
            if any(inside(*point) for point in path):
                yield [props["CENTRELINE_ID"], props["LINEAR_NAME_FULL"], props["FEATURE_CODE_DESC"],
                       props["ONEWAY_DIR_CODE_DESC"], [[round(x, 6), round(y, 6)] for x, y in path]]


def traffic(lines, kind):
    for row in csv.DictReader(lines):
        try:
            x, y = float(row["longitude"]), float(row["latitude"])
            if not inside(x, y):
                continue
            location = {"name": row["location_name"], "id": int(row["centreline_id"]),
                        "at": [round(x, 6), round(y, 6)]}
            if kind == "speed":
                yield {**location, "date": row["latest_count_date_start"],
                       "speed": float(row["avg_speed"]) if row["avg_speed"] else None,
                       "volume": float(row["avg_daily_vol"]) if row["avg_daily_vol"] else None}
            else:
                yield {**location, "date": row["latest_count_date"],
                       "hours": float(row["count_duration"]), "vehicles": int(row["total_vehicle"]),
                       "pedestrians": int(row["total_pedestrian"])}
        except (KeyError, ValueError, TypeError):
            continue


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ["centre", "svc", "tmc"]:
        parser.add_argument("--" + flag, help="Use a downloaded official source file")
    args = parser.parse_args()
    data = {"collected": now().date().isoformat(),
            "roads": list(streets(read(CENTRE, args.centre))),
            "speed": list(traffic(read(SVC, args.svc), "speed")),
            "counts": list(traffic(read(TMC, args.tmc), "counts"))}
    if not all(data[key] for key in ("roads", "speed", "counts")):
        parser.error("Expected three populated Toronto data sources. Check the export formats.")
    with SNAPSHOT_PATH.open("w", encoding="utf-8") as output:
        output.write("// Contains information licensed under the Open Government Licence – Toronto.\n")
        output.write("const CityTorontoStreets = {\n")
        output.write(f'  collected: {json.dumps(data["collected"])},\n')
        for key in ("roads", "speed", "counts"):
            output.write(f"  {key}: [\n")
            for entry in data[key]:
                output.write("    " + json.dumps(entry, ensure_ascii=False, separators=(",", ":")) + ",\n")
            output.write("  ],\n")
        output.write("};\nif(typeof module!=='undefined')module.exports=CityTorontoStreets;\n")
    print({key: len(data[key]) for key in ("roads", "speed", "counts")})

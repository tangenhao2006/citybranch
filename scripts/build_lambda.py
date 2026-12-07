"""Stage just the API runtime files for aws cloudformation package."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "infra" / ".lambda-build.zip"
FILES = (
    "lambda_handler.py",
    "api.py",
    "quota_store.py",
    "amap_routes.py",
    "future_cities.py",
    "future_roads.py",
    "future_toronto.py",
    "live_alerts.py",
    "traffic_routes.py",
)

if __name__ == "__main__":
    with ZipFile(ARCHIVE, "w") as archive:
        for name in sorted(FILES):
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3  # ZIP's Unix file attributes.
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, (ROOT / name).read_bytes(), compress_type=ZIP_DEFLATED)
    print(ARCHIVE.relative_to(ROOT))

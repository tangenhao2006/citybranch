"""Stage just the API runtime files for aws cloudformation package."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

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
    "dist/toronto-streets.js",  # The bundled Toronto restrictions fallback.
)

if __name__ == "__main__":
    with ZipFile(ARCHIVE, "w", ZIP_DEFLATED) as archive:
        for name in FILES:
            archive.write(ROOT / name, name)
    print(ARCHIVE.relative_to(ROOT))

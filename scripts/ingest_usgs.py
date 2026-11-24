#!/usr/bin/env python3
"""Ambil katalog gempa USGS (CSV), validasi isinya, lalu tulis artefak untuk CD.

Contoh:
    python scripts/ingest_usgs.py --start 2024-01-01 --end 2024-02-01 --out data/events.csv
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

USGS_ENDPOINT = "https://earthquake.usgs.gov/fdsnws/event/1/query"
REQUIRED_COLUMNS = ("time", "latitude", "longitude", "depth", "mag", "id", "place")
DEFAULT_MIN_MAGNITUDE = 2.5
DEFAULT_WINDOW_DAYS = 30


def build_url(start: str, end: str, min_magnitude: float) -> str:
    """Bentuk URL query USGS FDSN untuk satu jendela waktu."""
    query = urllib.parse.urlencode(
        {
            "format": "csv",
            "starttime": start,
            "endtime": end,
            "minmagnitude": min_magnitude,
        }
    )
    return f"{USGS_ENDPOINT}?{query}"


def fetch_csv(url: str, timeout: int = 120, attempts: int = 3) -> str:
    """Unduh CSV dari USGS dan kembalikan isinya sebagai teks."""
    request = urllib.request.Request(
        url, headers={"User-Agent": "cloud-usgs-earthquake/1.0"}
    )
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read().decode("utf-8")
        except OSError as error:
            last_error = error
            if attempt < attempts:
                time.sleep(5 * attempt)
    raise OSError(f"gagal mengunduh setelah {attempts} percobaan: {last_error}")


def _parse_time(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def validate_csv(text: str) -> dict:
    """Periksa kolom wajib dan nilai tiap baris. Gagal dengan ValueError."""
    if not text.strip():
        raise ValueError("respons USGS kosong")

    reader = csv.DictReader(io.StringIO(text))
    header = reader.fieldnames or []
    missing = [name for name in REQUIRED_COLUMNS if name not in header]
    if missing:
        raise ValueError(f"kolom wajib tidak ada: {', '.join(missing)}")

    rows = 0
    for line, row in enumerate(reader, start=2):
        rows += 1
        try:
            latitude = float(row["latitude"])
            longitude = float(row["longitude"])
            float(row["mag"])
        except (TypeError, ValueError) as error:
            raise ValueError(f"baris {line}: angka tidak valid ({error})") from error

        if not -90 <= latitude <= 90:
            raise ValueError(f"baris {line}: latitude di luar rentang: {latitude}")
        if not -180 <= longitude <= 180:
            raise ValueError(f"baris {line}: longitude di luar rentang: {longitude}")
        if not (row["id"] or "").strip():
            raise ValueError(f"baris {line}: kolom id kosong")

        try:
            _parse_time(row["time"])
        except (TypeError, ValueError) as error:
            raise ValueError(f"baris {line}: waktu tidak valid: {row['time']}") from error

    if rows == 0:
        raise ValueError("tidak ada baris data pada respons USGS")

    return {"rows": rows, "columns": len(header)}


def write_artifact(text: str, out_path: str, manifest: dict) -> tuple[Path, Path]:
    """Tulis CSV dan manifest.json di folder yang sama."""
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")

    manifest_path = out.with_name("manifest.json")
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return out, manifest_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Ambil dan validasi katalog gempa USGS.")
    parser.add_argument(
        "--start", help="tanggal awal YYYY-MM-DD, default 30 hari sebelum --end"
    )
    parser.add_argument(
        "--end",
        default=date.today().isoformat(),
        help="tanggal akhir YYYY-MM-DD, default hari ini",
    )
    parser.add_argument("--min-magnitude", type=float, default=DEFAULT_MIN_MAGNITUDE)
    parser.add_argument("--out", default="data/events.csv", help="berkas CSV keluaran")
    args = parser.parse_args(argv)

    end = date.fromisoformat(args.end)
    start = (
        date.fromisoformat(args.start)
        if args.start
        else end - timedelta(days=DEFAULT_WINDOW_DAYS)
    )
    url = build_url(start.isoformat(), end.isoformat(), args.min_magnitude)

    try:
        text = fetch_csv(url)
        report = validate_csv(text)
    except (ValueError, OSError) as error:
        print(f"gagal: {error}", file=sys.stderr)
        return 1

    manifest = {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "min_magnitude": args.min_magnitude,
        "rows": report["rows"],
        "columns": report["columns"],
        "source_url": url,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    out, manifest_path = write_artifact(text, args.out, manifest)

    print(f"baris    : {report['rows']}")
    print(f"kolom    : {report['columns']}")
    print(f"berkas   : {out}")
    print(f"manifest : {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

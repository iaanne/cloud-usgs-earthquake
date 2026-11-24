#!/usr/bin/env python3
"""Ambil satu jendela data USGS untuk keperluan ingest otomatis.

Skrip ini membungkus ingest_usgs.py supaya jendela 30 hari terakhir
selalu dihitung dari tanggal eksekusi, lalu menuliskan artefak ke
folder yang dipakai workflow GitHub Actions.
"""

from __future__ import annotations

import sys
from datetime import date, timedelta
from pathlib import Path


def main() -> int:
    end = date.today()
    start = end - timedelta(days=30)
    out = Path("data/events.csv")

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from ingest_usgs import main as ingest_main

    return ingest_main(
        ["--start", start.isoformat(), "--end", end.isoformat(), "--out", str(out)]
    )


if __name__ == "__main__":
    raise SystemExit(main())

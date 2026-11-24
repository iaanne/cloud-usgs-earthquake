#!/usr/bin/env python3
"""Ambil satu jendela data USGS untuk keperluan ingest otomatis.

Skrip ini membungkus ingest_usgs.py supaya jendela 30 hari terakhir
selalu dihitung dari tanggal eksekusi, lalu menuliskan artefak ke
folder yang dipakai workflow GitHub Actions.
"""

from __future__ import annotations

import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path


def main() -> int:
    end = date.today()
    start = end - timedelta(days=30)
    out = Path("data/events.csv")
    command = [
        sys.executable,
        "scripts/ingest_usgs.py",
        "--start",
        start.isoformat(),
        "--end",
        end.isoformat(),
        "--out",
        str(out),
    ]
    return subprocess.call(command)


if __name__ == "__main__":
    raise SystemExit(main())

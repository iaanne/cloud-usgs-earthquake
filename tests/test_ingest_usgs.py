"""Tes skrip ingest terhadap data contoh.

Data pada fixtures/sample_usgs.csv adalah data karangan untuk pengujian,
bukan keluaran asli USGS.
"""

import json
from pathlib import Path

import pytest

import ingest_usgs

FIXTURE = Path(__file__).parent / "fixtures" / "sample_usgs.csv"


def test_build_url_contains_parameters():
    url = ingest_usgs.build_url("2024-01-01", "2024-02-01", 2.5)

    assert url.startswith("https://earthquake.usgs.gov/fdsnws/event/1/query?")
    assert "format=csv" in url
    assert "starttime=2024-01-01" in url
    assert "endtime=2024-02-01" in url
    assert "minmagnitude=2.5" in url


def test_sample_data_is_valid():
    report = ingest_usgs.validate_csv(FIXTURE.read_text(encoding="utf-8"))

    assert report == {"rows": 3, "columns": 22}


def test_missing_required_column_rejected():
    text = "time,latitude,longitude\n2024-01-01T00:00:00.000Z,-1.0,100.0\n"

    with pytest.raises(ValueError, match="kolom wajib"):
        ingest_usgs.validate_csv(text)


def test_empty_response_rejected():
    with pytest.raises(ValueError, match="kosong"):
        ingest_usgs.validate_csv("  \n")


def test_out_of_range_latitude_rejected():
    text = FIXTURE.read_text(encoding="utf-8").replace("-2.100", "-95.000", 1)

    with pytest.raises(ValueError, match="latitude"):
        ingest_usgs.validate_csv(text)


def test_unparsable_magnitude_rejected():
    text = FIXTURE.read_text(encoding="utf-8").replace(",5.2,", ",salah,", 1)

    with pytest.raises(ValueError, match="angka tidak valid"):
        ingest_usgs.validate_csv(text)


def test_write_artifact_creates_csv_and_manifest(tmp_path):
    text = FIXTURE.read_text(encoding="utf-8")
    manifest = {"start": "2024-01-01", "end": "2024-01-31", "rows": 3}

    out, manifest_path = ingest_usgs.write_artifact(
        text, tmp_path / "data" / "events.csv", manifest
    )

    assert out.read_text(encoding="utf-8") == text
    assert json.loads(manifest_path.read_text(encoding="utf-8"))["rows"] == 3

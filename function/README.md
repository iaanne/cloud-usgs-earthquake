# Azure Function — inference prediksi gempa

Fungsi HTTP untuk menyajikan probabilitas gempa M>=5 dalam 7 hari per sel grid.
Model LightGBM dimuat dari `model.txt` (format booster, bukan pickle), jadi
runtime hanya butuh `numpy` dan `lightgbm`.

## Endpoint

| Metode | Route | Isi |
|---|---|---|
| GET | `/api/health` | status |
| GET | `/api/model` | target, versi, daftar fitur |
| POST | `/api/predict` | `{"data": [{...fitur...}]}` -> probabilitas |

## Menyiapkan model

`model.txt` tidak disimpan di repo karena dihasilkan dari Gold. Buat dari model
hasil training:

```python
import joblib

model = joblib.load("model.joblib")
model.booster_.save_model("function/model.txt")
```

## Deploy

```bash
zip -r function.zip function
az functionapp deployment source config-zip \
  -g Project-Cloud-Kelompok2 -n <nama-function-app> \
  --src function.zip --build-remote true
```

Function App yang dipakai: `earthquake-fn-7mb9` (Linux Consumption, Python 3.11).

import json
import os

import azure.functions as func
import lightgbm as lgb
import numpy as np

FEATURES = [
    "event_count_7d", "event_count_30d", "event_count_90d",
    "avg_mag_7d", "avg_mag_30d", "avg_mag_90d",
    "max_mag_7d", "max_mag_30d", "max_mag_90d",
    "avg_depth_7d", "avg_depth_30d", "avg_depth_90d",
    "energy_accum_7d", "energy_accum_30d", "energy_accum_90d",
    "small_eq_freq_30d", "magnitude", "depth", "grid_lat", "grid_lon",
]

MODEL_VERSION = "3"
MODEL = lgb.Booster(model_file=os.path.join(os.path.dirname(__file__), "model.txt"))

app = func.FunctionApp(http_auth_level=func.AuthLevel.FUNCTION)


def _json(payload, status=200):
    return func.HttpResponse(json.dumps(payload), status_code=status,
                             mimetype="application/json")


@app.route(route="health", methods=["GET"])
def health(req: func.HttpRequest) -> func.HttpResponse:
    return _json({"status": "ok"})


@app.route(route="model", methods=["GET"])
def model_info(req: func.HttpRequest) -> func.HttpResponse:
    return _json({
        "target": "gempa M>=5 di grid yang sama dalam 7 hari",
        "version": MODEL_VERSION,
        "features": FEATURES,
    })


@app.route(route="predict", methods=["POST"])
def predict(req: func.HttpRequest) -> func.HttpResponse:
    try:
        body = req.get_json()
    except ValueError:
        return _json({"error": "body harus JSON"}, 400)
    rows = body.get("data") if isinstance(body, dict) else None
    if not isinstance(rows, list) or not rows:
        return _json({"error": "data harus array berisi minimal satu baris"}, 400)
    matrix = []
    for row in rows:
        if not isinstance(row, dict):
            return _json({"error": "setiap item data harus object"}, 400)
        missing = [c for c in FEATURES if c not in row]
        if missing:
            return _json({"error": f"kolom kurang: {missing}"}, 400)
        matrix.append([
            float(row[c]) if row[c] is not None else float("nan")
            for c in FEATURES
        ])
    prob = MODEL.predict(np.asarray(matrix))
    return _json({
        "probabilitas": [round(float(v), 4) for v in prob],
        "versi_model": MODEL_VERSION,
    })

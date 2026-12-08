# %%
from pyspark.sql import functions as F

GOLD       = "abfss://datalake@cloudearthquake.dfs.core.windows.net/gold/earthquake_features"
MODEL_URI  = "abfss://datalake@cloudearthquake.dfs.core.windows.net/models/earthquake-gap/v3/model.pkl"
OUT        = "abfss://datalake@cloudearthquake.dfs.core.windows.net/gold/eval"

MODEL_VERSION = "earthquake-gap-v3"
LOCAL_MODEL   = "/tmp/earthquake-gap-v3.pkl"

EVAL_START = "2026-11-01"
EVAL_END   = "2026-12-01"

THRESHOLD = 4.0
HORIZON   = 3

# %%
gold = spark.read.parquet(GOLD)

print("Jumlah baris Gold:", gold.count())
print("Kolom Gold:", gold.columns)
gold.printSchema()
display(gold.limit(5))

# %%
from pyspark.sql import Window

gold = gold.withColumn("event_time", F.to_timestamp("time"))

w = Window.partitionBy("grid_id").orderBy("event_time")

gold = gold.withColumn(
    "next_big_time",
    F.min(
        F.when(F.col("magnitude") >= THRESHOLD, F.col("event_time"))
    ).over(w.rowsBetween(1, Window.unboundedFollowing)),
)

gold = gold.withColumn(
    "actual_days",
    F.datediff(F.to_date("next_big_time"), F.to_date("event_time")),
)

eval_df = gold.filter(
    F.col("actual_days").isNotNull()
    & (F.col("actual_days") >= 0)
    & (F.col("actual_days") <= HORIZON)
)

if EVAL_START:
    eval_df = eval_df.filter(F.col("event_time") >= F.lit(EVAL_START).cast("timestamp"))
if EVAL_END:
    eval_df = eval_df.filter(F.col("event_time") < F.lit(EVAL_END).cast("timestamp"))

print("Baris evaluasi:", eval_df.count())
display(eval_df.select("grid_id", "event_time", "magnitude", "actual_days").limit(10))

# %%
import joblib

try:
    mssparkutils.fs.rm("file://" + LOCAL_MODEL, True)
except Exception:
    pass

mssparkutils.fs.cp(MODEL_URI, "file://" + LOCAL_MODEL)

try:
    model = joblib.load(LOCAL_MODEL)
except Exception:
    import pickle
    with open(LOCAL_MODEL, "rb") as f:
        model = pickle.load(f)

if hasattr(model, "booster_"):
    FEATURES = model.booster_.feature_name()
elif hasattr(model, "feature_name_"):
    FEATURES = list(model.feature_name_)
else:
    FEATURES = model.feature_name()

missing = [c for c in FEATURES if c not in eval_df.columns]
if missing:
    raise ValueError(f"Fitur model tidak ada di Gold: {missing}")

print("Model:", type(model).__name__)
print("Jumlah fitur:", len(FEATURES))
print("Fitur:", FEATURES)

# %%
import json
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error

pdf = eval_df.select(
    "grid_id", "event_time", "actual_days", *FEATURES
).toPandas()

if pdf.empty:
    raise ValueError("Data evaluasi kosong. Cek EVAL_START/EVAL_END.")

X = pdf[FEATURES]
p = np.asarray(model.predict(X), dtype=float)
actual = pdf["actual_days"].astype(float).to_numpy()

pdf["prediction"] = p
pdf["gap"] = pdf["prediction"] - actual
pdf["abs_gap"] = np.abs(pdf["gap"])

metrics = {
    "model": "earthquake-gap",
    "version": "v3",
    "threshold": THRESHOLD,
    "horizon_days": HORIZON,
    "eval_start": EVAL_START,
    "eval_end": EVAL_END,
    "rows": int(len(pdf)),
    "mae_hari": float(mean_absolute_error(actual, p)),
    "rmse_hari": float(mean_squared_error(actual, p) ** 0.5),
    "bias_hari": float((p - actual).mean()),
    "p90_abs_gap_hari": float(np.percentile(pdf["abs_gap"], 90)),
    "mean_actual_hari": float(actual.mean()),
    "mean_prediction_hari": float(p.mean()),
}

print(json.dumps(metrics, indent=2))

# %%
pred_cols = [
    "grid_id", "event_time", "actual_days",
    "prediction", "gap", "abs_gap",
]
pred_out = pdf[pred_cols].copy()
pred_out["model_version"] = MODEL_VERSION

spark.createDataFrame(pred_out).write.mode("overwrite").parquet(
    OUT + "/predictions"
)

bins = [-0.01, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5]
pdf["pred_bin"] = pd.cut(pdf["prediction"], bins=bins, include_lowest=True)

summary = (
    pdf.groupby("pred_bin", observed=True)
    .agg(
        n=("actual_days", "size"),
        pred_mean=("prediction", "mean"),
        actual_mean=("actual_days", "mean"),
        mae=("abs_gap", "mean"),
    )
    .reset_index()
)
summary["pred_bin"] = summary["pred_bin"].astype(str)

spark.createDataFrame(summary).write.mode("overwrite").parquet(
    OUT + "/residual_summary"
)

mssparkutils.fs.put(
    OUT + "/metrics.json",
    json.dumps(metrics, indent=2),
    True,
)

print("Tersimpan:")
print(OUT + "/predictions")
print(OUT + "/residual_summary")
print(OUT + "/metrics.json")

# %%
display(
    spark.read.parquet(OUT + "/predictions")
    .orderBy(F.desc("gap"))
    .limit(20)
)

display(
    spark.read.parquet(OUT + "/residual_summary")
    .orderBy("pred_bin")
)

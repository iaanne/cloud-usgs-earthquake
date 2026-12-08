import { BlobServiceClient, type ContainerClient } from "@azure/storage-blob";
import { DefaultAzureCredential } from "@azure/identity";
import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

import sample from "@/data/sample.json";
import type {
  DashboardData,
  DashboardMetrics,
  LatestPredictionRow,
  PredictionRow,
  ResidualRow,
} from "./types";

const ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT ?? "cloudearthquake";
const CONTAINER = process.env.AZURE_CONTAINER ?? "datalake";
const PREFIX = process.env.AZURE_PREFIX ?? "gold/eval";
const LATEST_PREFIX = process.env.AZURE_LATEST_PREFIX ?? "inference/latest";
const SAS = process.env.AZURE_STORAGE_SAS?.replace(/^\?/, "");
const CONNECTION_STRING = process.env.AZURE_STORAGE_CONNECTION_STRING;

let cache: { data: DashboardData; at: number } | null = null;

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// hyparquet mengembalikan kolom timestamp sebagai Date; ubah ke ISO agar bisa
// dibandingkan dan dipotong sebagai teks tanggal.
function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  const text = String(value ?? "");
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? text : parsed.toISOString();
}

function enrichPrediction(row: Record<string, unknown>): PredictionRow {
  const gridId = String(row.grid_id ?? "");
  // grid_id dari Gold berformat lon_lat, mis. -178_51 = lon -178, lat 51.
  const [lonRaw, latRaw] = gridId.split("_");
  const prediction = toNumber(row.prediction);
  const actual = toNumber(row.actual_days);
  const gap = Number.isFinite(Number(row.gap)) ? Number(row.gap) : prediction - actual;

  return {
    grid_id: gridId,
    grid_lat: toNumber(row.grid_lat, toNumber(latRaw, 0)),
    grid_lon: toNumber(row.grid_lon, toNumber(lonRaw, 0)),
    event_time: toIso(row.event_time),
    actual_days: actual,
    prediction,
    gap,
    abs_gap: Math.abs(gap),
    model_version: String(row.model_version ?? "earthquake-gap-v3"),
    magnitude: row.magnitude == null ? null : toNumber(row.magnitude),
    depth: row.depth == null ? null : toNumber(row.depth),
  };
}

function enrichResidual(row: Record<string, unknown>): ResidualRow {
  return {
    pred_bin: String(row.pred_bin ?? ""),
    n: toNumber(row.n),
    pred_mean: toNumber(row.pred_mean),
    actual_mean: toNumber(row.actual_mean),
    mae: toNumber(row.mae),
  };
}

function enrichLatest(row: Record<string, unknown>): LatestPredictionRow {
  const gridId = String(row.grid_id ?? "");
  const [lonRaw, latRaw] = gridId.split("_");

  return {
    id: String(row.id ?? ""),
    grid_id: gridId,
    grid_lat: toNumber(row.grid_lat, toNumber(latRaw, 0)),
    grid_lon: toNumber(row.grid_lon, toNumber(lonRaw, 0)),
    event_time: toIso(row.event_time),
    magnitude: row.magnitude == null ? null : toNumber(row.magnitude),
    depth: row.depth == null ? null : toNumber(row.depth),
    predicted_days: toNumber(
      row.predicted_days_to_next_sig_eq ?? row.prediction,
    ),
    model_version: String(row.model_version ?? "earthquake-gap-v3"),
    inference_time: toIso(row.inference_time_utc ?? row.inference_time),
  };
}

function normalize(
  predictions: Record<string, unknown>[],
  residual: Record<string, unknown>[],
  metrics: DashboardMetrics,
  latest: Record<string, unknown>[],
  source: "adls" | "sample",
  updatedAt: string,
): DashboardData {
  return {
    predictions: predictions
      .map(enrichPrediction)
      .filter((row) => row.grid_id && row.event_time)
      .sort((a, b) => b.event_time.localeCompare(a.event_time)),
    residual: residual.map(enrichResidual).filter((row) => row.pred_bin),
    metrics,
    latest: latest
      .map(enrichLatest)
      .filter((row) => row.grid_id && row.event_time && Number.isFinite(row.predicted_days))
      .sort((a, b) => a.predicted_days - b.predicted_days),
    source,
    updatedAt,
  };
}

async function readParquetPrefix(
  container: ContainerClient,
  prefix: string,
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];

  for await (const blob of container.listBlobsFlat({ prefix })) {
    if (!blob.name.endsWith(".parquet")) continue;

    const buffer = await container.getBlobClient(blob.name).downloadToBuffer();
    const arrayBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;

    const part = (await parquetReadObjects({
      file: arrayBuffer,
      compressors,
    })) as Record<string, unknown>[];

    rows.push(...part);
  }

  return rows;
}

function createBlobService(): BlobServiceClient {
  if (CONNECTION_STRING) {
    return BlobServiceClient.fromConnectionString(CONNECTION_STRING);
  }

  const endpoint = `https://${ACCOUNT}.blob.core.windows.net`;

  if (SAS) {
    return new BlobServiceClient(`${endpoint}?${SAS}`);
  }

  return new BlobServiceClient(endpoint, new DefaultAzureCredential());
}

async function loadFromAdls(): Promise<DashboardData> {
  const service = createBlobService();
  const container = service.getContainerClient(CONTAINER);

  const [predictions, residual, metricsBlob, latest] = await Promise.all([
    readParquetPrefix(container, `${PREFIX}/predictions/`),
    readParquetPrefix(container, `${PREFIX}/residual_summary/`).catch(() => []),
    container.getBlobClient(`${PREFIX}/metrics.json`).downloadToBuffer(),
    readParquetPrefix(container, `${LATEST_PREFIX}/`).catch(() => []),
  ]);

  const metrics = JSON.parse(metricsBlob.toString("utf8")) as DashboardMetrics;
  const props = await container
    .getBlobClient(`${PREFIX}/metrics.json`)
    .getProperties();

  return normalize(
    predictions,
    residual,
    metrics,
    latest,
    "adls",
    props.lastModified?.toISOString() ?? new Date().toISOString(),
  );
}

export async function getDashboardData(): Promise<DashboardData> {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) {
    return cache.data;
  }

  if (process.env.USE_SAMPLE_DATA === "1") {
    const data = normalize(
      sample.predictions as Record<string, unknown>[],
      sample.residual as Record<string, unknown>[],
      sample.metrics as DashboardMetrics,
      [],
      "sample",
      "data contoh",
    );
    cache = { data, at: Date.now() };
    return data;
  }

  const data = await loadFromAdls();
  cache = { data, at: Date.now() };
  return data;
}

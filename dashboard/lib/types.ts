export type PredictionRow = {
  grid_id: string;
  grid_lat: number;
  grid_lon: number;
  event_time: string;
  actual_days: number;
  prediction: number;
  gap: number;
  abs_gap: number;
  model_version: string;
  magnitude?: number | null;
  depth?: number | null;
};

export type ResidualRow = {
  pred_bin: string;
  n: number;
  pred_mean: number;
  actual_mean: number;
  mae: number;
};

export type DashboardMetrics = {
  model?: string;
  version?: string;
  threshold?: number;
  horizon_days?: number;
  eval_start?: string;
  eval_end?: string;
  rows?: number;
  mae_hari?: number;
  rmse_hari?: number;
  bias_hari?: number;
  p90_abs_gap_hari?: number;
  mean_actual_hari?: number;
  mean_prediction_hari?: number;
  [key: string]: unknown;
};

export type LatestPredictionRow = {
  id: string;
  grid_id: string;
  grid_lat: number;
  grid_lon: number;
  event_time: string;
  magnitude: number | null;
  depth: number | null;
  predicted_days: number;
  model_version: string;
  inference_time: string;
};

export type DashboardData = {
  predictions: PredictionRow[];
  residual: ResidualRow[];
  metrics: DashboardMetrics;
  latest: LatestPredictionRow[];
  source: "adls" | "sample";
  updatedAt: string;
};

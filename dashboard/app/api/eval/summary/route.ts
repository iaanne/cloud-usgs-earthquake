import { NextResponse, type NextRequest } from "next/server";

import { authorize } from "@/lib/api/auth";
import { getDashboardData } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, hint: auth.hint }, { status: auth.status });
  }

  const dashboard = await getDashboardData();
  const rows = dashboard.predictions;
  const threshold = Number(dashboard.metrics.threshold ?? 4);
  const horizon = Number(dashboard.metrics.horizon_days ?? 3);

  const quadrant = rows.reduce(
    (acc, row) => {
      const fastPrediction = row.prediction <= 1;
      const fastActual = row.actual_days <= 1;
      if (fastPrediction && fastActual) acc.correct += 1;
      else if (fastPrediction && !fastActual) acc.false_alarm += 1;
      else if (!fastPrediction && fastActual) acc.critical_miss += 1;
      else acc.safe += 1;
      return acc;
    },
    { correct: 0, false_alarm: 0, critical_miss: 0, safe: 0 },
  );

  return NextResponse.json(
    {
      source: "gold/eval",
      retrieved_at: new Date().toISOString(),
      data_updated_at: dashboard.updatedAt,
      model: dashboard.metrics.model ?? "earthquake-gap",
      model_version: dashboard.metrics.version ?? "v3",
      target: { magnitude_threshold: threshold, horizon_days: horizon },
      metrics: {
        rows: rows.length,
        mae_days: dashboard.metrics.mae_hari ?? null,
        rmse_days: dashboard.metrics.rmse_hari ?? null,
        bias_days: dashboard.metrics.bias_hari ?? null,
        p90_abs_gap_days: dashboard.metrics.p90_abs_gap_hari ?? null,
        mean_actual_days: dashboard.metrics.mean_actual_hari ?? null,
        mean_prediction_days: dashboard.metrics.mean_prediction_hari ?? null,
        eval_start: dashboard.metrics.eval_start ?? null,
        eval_end: dashboard.metrics.eval_end ?? null,
      },
      quadrant: { threshold_days: 1, ...quadrant },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

import { NextResponse, type NextRequest } from "next/server";

import { authorize } from "@/lib/api/auth";
import { getDashboardData } from "@/lib/data";
import { regionName } from "@/lib/region";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, hint: auth.hint }, { status: auth.status });
  }

  const params = req.nextUrl.searchParams;
  const region = (params.get("region") ?? "").trim().toLowerCase();
  const maxHours = Number(params.get("max_hours") ?? 0);
  const requestedLimit = Number(params.get("limit") ?? 100);
  const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 100, 1), 1000);

  const dashboard = await getDashboardData();
  let rows = dashboard.latest;

  if (region) {
    rows = rows.filter(
      (row) =>
        row.grid_id.toLowerCase().includes(region) ||
        regionName(row.grid_lat, row.grid_lon).toLowerCase().includes(region),
    );
  }

  if (Number.isFinite(maxHours) && maxHours > 0) {
    rows = rows.filter((row) => row.predicted_days * 24 <= maxHours);
  }

  const sorted = [...rows].sort((a, b) => a.predicted_days - b.predicted_days);
  const page = sorted.slice(0, limit);

  return NextResponse.json(
    {
      source: "inference/latest",
      unit: "hour",
      retrieved_at: new Date().toISOString(),
      data_updated_at: dashboard.updatedAt,
      total_matching: rows.length,
      returned: page.length,
      data: page.map((row) => ({
        region: regionName(row.grid_lat, row.grid_lon),
        grid_id: row.grid_id,
        latitude: row.grid_lat,
        longitude: row.grid_lon,
        event_time: row.event_time,
        magnitude: row.magnitude,
        depth_km: row.depth,
        predicted_hours: Math.round(row.predicted_days * 24 * 10) / 10,
        model_version: row.model_version,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

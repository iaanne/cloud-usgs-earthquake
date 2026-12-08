"use client";

import { CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";

export type MapMetric = "prediction" | "abs_gap" | "gap" | "actual_days";

export type MapPoint = {
  grid_id: string;
  grid_lat: number;
  grid_lon: number;
  prediction: number;
  actual_days: number;
  gap: number;
  abs_gap: number;
  n: number;
  size?: number;
  label?: string;
  event_time?: string;
  magnitude?: number | null;
  depth?: number | null;
};

// Tangga warna: merah -> oranye -> biru.
const RAMP = [
  [220, 38, 38],
  [234, 88, 12],
  [37, 99, 235],
] as const;

function metricColor(value: number, min: number, max: number, metric: MapMetric): string {
  const span = Math.max(max - min, 0.0001);
  let ratio = (value - min) / span;
  ratio = Math.min(Math.max(ratio, 0), 1);

  // Untuk prediksi/aktual: nilai kecil = risiko tinggi = merah.
  if (metric === "prediction" || metric === "actual_days") {
    ratio = 1 - ratio;
  }

  const scaled = ratio * (RAMP.length - 1);
  const index = Math.min(Math.floor(scaled), RAMP.length - 2);
  const t = scaled - index;
  const from = RAMP[index];
  const to = RAMP[index + 1];
  const channel = (a: number, b: number) => Math.round(a + (b - a) * t);

  return `rgb(${channel(from[0], to[0])}, ${channel(from[1], to[1])}, ${channel(from[2], to[2])})`;
}

export default function RiskMap({
  points,
  metric,
  height = 520,
  mode = "eval",
  unitLabel = "hari",
  colorFor,
}: {
  points: MapPoint[];
  metric: MapMetric;
  height?: number;
  mode?: "eval" | "latest";
  unitLabel?: string;
  colorFor?: (value: number) => string;
}) {
  if (!points.length) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[var(--line)] text-sm text-[var(--muted)]"
        style={{ height }}
      >
        Tidak ada grid untuk filter ini.
      </div>
    );
  }

  const center: [number, number] = [
    points.reduce((sum, point) => sum + point.grid_lat, 0) / points.length,
    points.reduce((sum, point) => sum + point.grid_lon, 0) / points.length,
  ];

  const values = points.map((point) => point[metric]);
  const min = Math.min(...values);
  const max = Math.max(...values);

  return (
    <MapContainer
      center={center}
      zoom={1}
      minZoom={1}
      maxZoom={7}
      scrollWheelZoom
      worldCopyJump
      style={{ height, width: "100%" }}
    >
      <TileLayer
        attribution='Tiles &copy; Esri'
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
      />

      {points.map((point) => {
        const color = colorFor ? colorFor(point[metric]) : metricColor(point[metric], min, max, metric);
        const basis = point.size ?? point.n;
        const radius =
          mode === "latest"
            ? 4 + Math.min(9, Math.max(0, (basis - 2.5) * 2.4))
            : 6 + Math.min(12, Math.log2(basis + 1) * 2.2);

        return (
          <CircleMarker
            key={`${point.grid_id}-${point.grid_lat}-${point.grid_lon}`}
            center={[point.grid_lat, point.grid_lon]}
            radius={radius}
            pathOptions={{
              color,
              fillColor: color,
              fillOpacity: 0.82,
              weight: 1.5,
            }}
          >
            <Tooltip direction="top" offset={[0, -6]} opacity={1}>
              <div className="space-y-1 text-xs">
                <div className="font-semibold">{point.label ?? point.grid_id}</div>
                <div>Prediksi: {point.prediction.toFixed(2)} {unitLabel}</div>
                {mode === "latest" ? (
                  <>
                    <div>Magnitudo: {point.magnitude == null ? "-" : point.magnitude.toFixed(2)}</div>
                    <div>Kedalaman: {point.depth == null ? "-" : `${point.depth.toFixed(0)} km`}</div>
                    <div>Kejadian: {point.event_time ? point.event_time.slice(0, 10) : "-"}</div>
                  </>
                ) : (
                  <>
                    <div>Aktual: {point.actual_days.toFixed(2)} hari</div>
                    <div>Gap: {point.gap >= 0 ? "+" : ""}{point.gap.toFixed(2)} hari</div>
                    <div>|Gap|: {point.abs_gap.toFixed(2)} hari</div>
                    <div>Jumlah: {point.n}</div>
                  </>
                )}
              </div>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}


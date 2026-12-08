"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Download,
  Gauge,
  Globe2,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DashboardData, LatestPredictionRow, PredictionRow } from "@/lib/types";
import { regionName } from "@/lib/region";
import type { MapMetric, MapPoint } from "./RiskMap";

const RiskMap = dynamic(() => import("./RiskMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center rounded-xl border border-[var(--line)] text-sm text-[var(--muted)]">
      Memuat peta...
    </div>
  ),
});

type TabKey = "ringkasan" | "peta" | "terbaru" | "prediksi" | "peringkat" | "model";

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: "ringkasan", label: "Ringkasan", icon: <Gauge size={15} /> },
  { key: "peta", label: "Peta Risiko", icon: <Globe2 size={15} /> },
  { key: "terbaru", label: "Prediksi Terbaru", icon: <Clock size={15} /> },
  { key: "prediksi", label: "Prediksi vs Aktual", icon: <Target size={15} /> },
  { key: "peringkat", label: "Peringkat", icon: <TrendingUp size={15} /> },
  { key: "model", label: "Model & Operasi", icon: <Cpu size={15} /> },
];

const METRIC_LABEL: Record<MapMetric, string> = {
  prediction: "Prediksi gap (merah = cepat)",
  abs_gap: "Error absolut (merah = besar)",
  gap: "Gap (merah = over-predict)",
  actual_days: "Aktual (merah = cepat)",
};

function num(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return "-";
  return value.toFixed(digits);
}

function signed(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function dateOf(row: PredictionRow): string {
  return row.event_time.slice(0, 10);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function shortDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  const index = Number(month) - 1;
  return `${Number(day)} ${MONTHS[index] ?? month} ${year}`;
}

function duration(days: number): string {
  const hours = days * 24;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} menit`;
  if (hours < 10) return `${hours.toFixed(1)} jam`;
  return `${Math.round(hours)} jam`;
}

// Ambang warna peta Prediksi Terbaru (dalam jam).
const HOUR_BANDS = [
  { label: "≤ 24 jam", color: "#dc2626" },
  { label: "24–36 jam", color: "#ea580c" },
  { label: "> 36 jam", color: "#2563eb" },
] as const;

function hourColor(hours: number): string {
  if (hours <= 24) return HOUR_BANDS[0].color;
  if (hours <= 36) return HOUR_BANDS[1].color;
  return HOUR_BANDS[2].color;
}

function downloadCsv(rows: PredictionRow[]) {
  const headers = [
    "grid_id",
    "event_time",
    "prediction",
    "actual_days",
    "gap",
    "abs_gap",
    "magnitude",
    "depth",
    "model_version",
  ];

  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((key) => {
          const value = row[key as keyof PredictionRow];
          if (value == null) return "";
          const text = String(value);
          return text.includes(",") ? `"${text.replaceAll('"', '""')}"` : text;
        })
        .join(","),
    ),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "prediksi_terfilter.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function downloadLatestCsv(rows: LatestPredictionRow[]) {
  const headers = [
    "wilayah",
    "grid_id",
    "event_time",
    "magnitude",
    "depth",
    "predicted_days",
    "model_version",
  ];

  const values = rows.map((row) => [
    regionName(row.grid_lat, row.grid_lon),
    row.grid_id,
    row.event_time,
    row.magnitude == null ? "" : String(row.magnitude),
    row.depth == null ? "" : String(row.depth),
    String(row.predicted_days),
    row.model_version,
  ]);

  const lines = [
    headers.join(","),
    ...values.map((line) =>
      line
        .map((text) => (text.includes(",") ? `"${text.replaceAll('"', '""')}"` : text))
        .join(","),
    ),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "prediksi_terbaru.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function Kpi({
  label,
  value,
  hint,
  tone = "cyan",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "cyan" | "green" | "yellow" | "red" | "blue";
}) {
  const toneClass = {
    cyan: "text-[var(--text)]",
    green: "text-emerald-300",
    yellow: "text-amber-300",
    red: "text-rose-300",
    blue: "text-[var(--muted)]",
  }[tone];

  return (
    <div className="card p-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</p>
      <p className={`kpi-value mt-2 text-2xl font-semibold ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-[var(--muted)]">{hint}</p> : null}
    </div>
  );
}

function DataTable({
  rows,
  columns,
  maxHeight = 360,
}: {
  rows: PredictionRow[];
  columns: { key: keyof PredictionRow; label: string }[];
  maxHeight?: number;
}) {
  return (
    <div className="table-wrap" style={{ maxHeight }}>
      <table className="data">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.label}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.grid_id}-${row.event_time}-${index}`}>
              {columns.map((column) => {
                const value = row[column.key];

                if (column.key === "event_time") {
                  return <td key={column.label}>{String(value).replace("T", " ").slice(0, 16)}</td>;
                }
                if (column.key === "grid_id") {
                  return (
                    <td key={column.label} className="font-medium text-cyan-200">
                      {String(value)}
                    </td>
                  );
                }
                if (typeof value === "number") {
                  return <td key={column.label}>{num(value, column.key === "magnitude" ? 2 : 2)}</td>;
                }
                return <td key={column.label}>{value == null ? "-" : String(value)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function errorColor(intensity: number): string {
  const t = Math.min(Math.max(intensity, 0), 1) * 2;
  const low = [37, 99, 235];
  const mid = [234, 88, 12];
  const high = [220, 38, 38];
  const from = t <= 1 ? low : mid;
  const to = t <= 1 ? mid : high;
  const k = t <= 1 ? t : t - 1;
  const mix = (a: number, b: number) => Math.round(a + (b - a) * k);
  return `rgb(${mix(from[0], to[0])}, ${mix(from[1], to[1])}, ${mix(from[2], to[2])})`;
}

function RiskQuadrant({ rows, threshold }: { rows: PredictionRow[]; threshold: number }) {
  const correct = rows.filter((row) => row.prediction <= threshold && row.actual_days <= threshold).length;
  const miss = rows.filter((row) => row.prediction > threshold && row.actual_days <= threshold).length;
  const alarm = rows.filter((row) => row.prediction <= threshold && row.actual_days > threshold).length;
  const safe = rows.filter((row) => row.prediction > threshold && row.actual_days > threshold).length;
  const total = Math.max(rows.length, 1);
  const share = (count: number) => Math.round((count / total) * 100);
  const limit = `${num(threshold, 1)} hari`;

  const cells = [
    { label: "Correct alert", value: correct, dot: "#2563eb", tint: "#f3f6fd" },
    { label: "False alarm", value: alarm, dot: "#ea580c", tint: "#fdf6ee" },
    { label: "Critical miss", value: miss, dot: "#e5322d", tint: "#fdf2f1" },
    { label: "Safe", value: safe, dot: "#9ca3af", tint: "#f6f7f9" },
  ];

  return (
    <div>
      <div className="grid grid-cols-[46px_1fr_1fr] gap-1.5 text-[10px]">
        <span />
        <span className="pb-0.5 text-center font-medium text-[var(--muted)]">Aktual cepat</span>
        <span className="pb-0.5 text-center font-medium text-[var(--muted)]">Aktual lambat</span>

        <span className="flex items-center justify-end pr-1 text-right font-medium leading-tight text-[var(--muted)]">
          Prediksi cepat
        </span>
        {cells.slice(0, 2).map((cell) => (
          <div key={cell.label} className="rounded-[10px] px-3 py-3" style={{ background: cell.tint }}>
            <div className="flex items-baseline justify-between">
              <span className="text-[22px] font-semibold leading-none tabular-nums">{cell.value}</span>
              <span className="text-[10px] tabular-nums text-[var(--muted)]">{share(cell.value)}%</span>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[10px] text-[var(--muted)]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: cell.dot }} />
              {cell.label}
            </p>
          </div>
        ))}

        <span className="flex items-center justify-end pr-1 text-right font-medium leading-tight text-[var(--muted)]">
          Prediksi lambat
        </span>
        {cells.slice(2).map((cell) => (
          <div key={cell.label} className="rounded-[10px] px-3 py-3" style={{ background: cell.tint }}>
            <div className="flex items-baseline justify-between">
              <span className="text-[22px] font-semibold leading-none tabular-nums">{cell.value}</span>
              <span className="text-[10px] tabular-nums text-[var(--muted)]">{share(cell.value)}%</span>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[10px] text-[var(--muted)]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: cell.dot }} />
              {cell.label}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-[10px] leading-4 text-[var(--muted)]">
        Ambang {limit}. {miss} dari {rows.length} kejadian cepat tidak terdeteksi.
      </p>
    </div>
  );
}

function ScatterTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: PredictionRow }> }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-3 text-xs shadow-lg">
      <p className="font-semibold text-cyan-200">{row.grid_id}</p>
      <p className="muted">{row.event_time.replace("T", " ").slice(0, 16)}</p>
      <p className="mt-1">Prediksi: {num(row.prediction)} hari</p>
      <p>Aktual: {num(row.actual_days)} hari</p>
      <p className={row.gap >= 0 ? "text-rose-300" : "text-cyan-300"}>Gap: {signed(row.gap)} hari</p>
    </div>
  );
}

export default function Dashboard({ data }: { data: DashboardData }) {
  const rowsSorted = data.predictions;
  const minDate = rowsSorted.length ? dateOf(rowsSorted[rowsSorted.length - 1]) : "";
  const maxDate = rowsSorted.length ? dateOf(rowsSorted[0]) : "";

  const [tab, setTab] = useState<TabKey>("ringkasan");
  const [startDate, setStartDate] = useState(minDate);
  const [endDate, setEndDate] = useState(maxDate);
  const [modelVersion, setModelVersion] = useState("all");
  const [query, setQuery] = useState("");
  const [riskThreshold, setRiskThreshold] = useState(1);
  const [maxError, setMaxError] = useState(3);
  const [mapMetric, setMapMetric] = useState<MapMetric>("prediction");
  const [topN, setTopN] = useState(80);
  const [latestMax, setLatestMax] = useState(48);
  const [latestRecent, setLatestRecent] = useState(true);

  const modelOptions = useMemo(() => {
    return Array.from(new Set(rowsSorted.map((row) => row.model_version))).sort();
  }, [rowsSorted]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return rowsSorted.filter((row) => {
      const day = dateOf(row);
      if (day < startDate || day > endDate) return false;
      if (modelVersion !== "all" && row.model_version !== modelVersion) return false;
      if (q && !row.grid_id.toLowerCase().includes(q)) return false;
      if (row.abs_gap > maxError) return false;
      return true;
    });
  }, [rowsSorted, startDate, endDate, modelVersion, query, maxError]);

  const stats = useMemo(() => {
    const gaps = filtered.map((row) => row.gap);
    const absGaps = filtered.map((row) => row.abs_gap);
    const rmse = Math.sqrt(mean(filtered.map((row) => (row.prediction - row.actual_days) ** 2)));
    const sorted = [...absGaps].sort((a, b) => a - b);
    const p90 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 0;

    return {
      mae: mean(absGaps),
      rmse,
      bias: mean(gaps),
      p90,
      meanActual: mean(filtered.map((row) => row.actual_days)),
      meanPrediction: mean(filtered.map((row) => row.prediction)),
    };
  }, [filtered]);

  const daily = useMemo(() => {
    const grouped = new Map<string, { date: string; mae: number[]; bias: number[] }>();

    for (const row of filtered) {
      const day = dateOf(row);
      const item = grouped.get(day) ?? { date: day, mae: [], bias: [] };
      item.mae.push(row.abs_gap);
      item.bias.push(row.gap);
      grouped.set(day, item);
    }

    return Array.from(grouped.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        date: item.date,
        mae: mean(item.mae),
        bias: mean(item.bias),
      }));
  }, [filtered]);

  const mapPoints = useMemo<MapPoint[]>(() => {
    const grouped = new Map<string, MapPoint>();

    for (const row of filtered) {
      const item = grouped.get(row.grid_id) ?? {
        grid_id: row.grid_id,
        grid_lat: row.grid_lat,
        grid_lon: row.grid_lon,
        prediction: 0,
        actual_days: 0,
        gap: 0,
        abs_gap: 0,
        n: 0,
      };

      item.prediction += row.prediction;
      item.actual_days += row.actual_days;
      item.gap += row.gap;
      item.abs_gap += row.abs_gap;
      item.n += 1;
      grouped.set(row.grid_id, item);
    }

    return Array.from(grouped.values()).map((item) => ({
      ...item,
      prediction: item.prediction / item.n,
      actual_days: item.actual_days / item.n,
      gap: item.gap / item.n,
      abs_gap: item.abs_gap / item.n,
    }));
  }, [filtered]);

  const visibleMapPoints = useMemo(() => {
    const sorted = [...mapPoints].sort((a, b) => {
      if (mapMetric === "prediction" || mapMetric === "actual_days") {
        return a[mapMetric] - b[mapMetric];
      }
      return b[mapMetric] - a[mapMetric];
    });
    return sorted.slice(0, topN);
  }, [mapPoints, mapMetric, topN]);

  const histogram = useMemo(() => {
    const bins = Array.from({ length: 25 }, (_, index) => -3 + index * 0.25);
    return bins.map((bin) => {
      const next = bin + 0.25;
      const count = filtered.filter((row) => row.gap >= bin && row.gap < next).length;
      return {
        label: bin.toFixed(2),
        center: bin + 0.125,
        count,
      };
    });
  }, [filtered]);

  const criticalMiss = useMemo(() => {
    return filtered
      .filter((row) => row.actual_days <= riskThreshold && row.prediction > riskThreshold)
      .sort((a, b) => a.actual_days - b.actual_days || b.prediction - a.prediction)
      .slice(0, 10);
  }, [filtered, riskThreshold]);

  const topRiskGrids = useMemo(() => {
    return [...mapPoints].sort((a, b) => a.prediction - b.prediction).slice(0, 5);
  }, [mapPoints]);

  const riskBuckets = useMemo(() => {
    const high = mapPoints.filter((point) => point.prediction <= 1).length;
    const medium = mapPoints.filter((point) => point.prediction > 1 && point.prediction <= 2).length;
    const low = mapPoints.filter((point) => point.prediction > 2).length;
    const total = Math.max(mapPoints.length, 1);

    return [
      { label: "<= 1 hari", count: high, pct: (high / total) * 100, color: "#dc2626" },
      { label: "1-2 hari", count: medium, pct: (medium / total) * 100, color: "#ea580c" },
      { label: "> 2 hari", count: low, pct: (low / total) * 100, color: "#2563eb" },
    ];
  }, [mapPoints]);

  const latestInferenceTime = useMemo(() => {
    return data.latest.reduce(
      (latest, row) => (row.inference_time > latest ? row.inference_time : latest),
      "",
    );
  }, [data.latest]);

  const latestRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cutoff = latestInferenceTime
      ? new Date(new Date(latestInferenceTime).getTime() - 30 * 86400000).toISOString()
      : "";

    return data.latest.filter((row) => {
      const region = regionName(row.grid_lat, row.grid_lon).toLowerCase();
      if (q && !row.grid_id.toLowerCase().includes(q) && !region.includes(q)) return false;
      if (row.predicted_days * 24 > latestMax) return false;
      if (latestRecent && cutoff && row.event_time < cutoff) return false;
      return true;
    });
  }, [data.latest, query, latestMax, latestRecent, latestInferenceTime]);

  const latestPoints = useMemo<MapPoint[]>(() => {
    return latestRows.map((row) => ({
      grid_id: row.grid_id,
      grid_lat: row.grid_lat,
      grid_lon: row.grid_lon,
      prediction: row.predicted_days * 24,
      actual_days: 0,
      gap: 0,
      abs_gap: 0,
      n: 1,
      size: row.magnitude ?? 4,
      label: `${regionName(row.grid_lat, row.grid_lon)} (${row.grid_id})`,
      event_time: row.event_time,
      magnitude: row.magnitude,
      depth: row.depth,
    }));
  }, [latestRows]);

  const latestStats = useMemo(() => {
    const values = latestRows.map((row) => row.predicted_days).sort((a, b) => a - b);
    const median = values.length
      ? values[Math.floor(values.length / 2)]
      : 0;
    const cutoff7 = latestInferenceTime
      ? new Date(new Date(latestInferenceTime).getTime() - 7 * 86400000).toISOString()
      : "";

    return {
      grids: latestRows.length,
      median,
      medianHours: median * 24,
      soon: latestRows.filter((row) => row.predicted_days * 24 <= 24).length,
      recent7: cutoff7
        ? latestRows.filter((row) => row.event_time >= cutoff7).length
        : 0,
      top: [...latestRows].sort((a, b) => a.predicted_days - b.predicted_days).slice(0, 25),
    };
  }, [latestRows, latestInferenceTime]);

  const latestRegions = useMemo(() => {
    const grouped = new Map<
      string,
      { name: string; count: number; soonest: number; soonestRow: LatestPredictionRow }
    >();

    for (const row of latestRows) {
      const name = regionName(row.grid_lat, row.grid_lon);
      const item = grouped.get(name);

      if (!item) {
        grouped.set(name, { name, count: 1, soonest: row.predicted_days, soonestRow: row });
      } else {
        item.count += 1;
        if (row.predicted_days < item.soonest) {
          item.soonest = row.predicted_days;
          item.soonestRow = row;
        }
      }
    }

    return Array.from(grouped.values()).sort((a, b) => a.soonest - b.soonest);
  }, [latestRows]);

  const sourceLabel = data.source === "sample" ? "Data contoh" : "ADLS live";
  const sourceTone = data.source === "sample" ? "bg-amber-400/15 text-amber-200" : "bg-emerald-400/15 text-emerald-200";

  return (
    <div className="min-h-screen p-4 lg:p-8">
      <div className="app-shell mx-auto max-w-[1520px] overflow-hidden rounded-[24px]">
      <header className="border-b border-[var(--line)] bg-[var(--panel-2)]">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-4 px-5 py-4 lg:px-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--red)] text-white">
            <Activity size={22} />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Dashboard Prediksi Gempa Susulan USGS</h1>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${sourceTone}`}>{sourceLabel}</span>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-[11px] text-[var(--muted)]">
              {tab === "terbaru" ? latestRows.length.toLocaleString("id-ID") : filtered.length} baris
            </span>
            <button
              onClick={() => window.location.reload()}
              className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] transition hover:border-[var(--line)] hover:text-[var(--text)]"
              title="Refresh data"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
      </header>

      {data.source === "sample" ? (
        <div className="border-b border-amber-400/30 bg-amber-400/10 px-5 py-2 text-center text-xs text-amber-100">
          Mode data contoh. Set <code>USE_SAMPLE_DATA=0</code> dan login Azure untuk membaca Gold asli.
        </div>
      ) : null}

      <div className="grid gap-5 px-4 py-5 lg:px-6 xl:grid-cols-[270px_minmax(0,1fr)]">
        <aside className="glass h-fit rounded-2xl p-4 xl:sticky xl:top-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <Search size={15} className="text-cyan-300" />
            Filter
          </div>

          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Rentang tanggal
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={startDate}
              min={minDate}
              max={maxDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel-2)] px-2 py-2 text-xs"
            />
            <input
              type="date"
              value={endDate}
              min={minDate}
              max={maxDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel-2)] px-2 py-2 text-xs"
            />
          </div>

          <label className="mb-1 mt-4 block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Model
          </label>
          <select
            value={modelVersion}
            onChange={(event) => setModelVersion(event.target.value)}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel-2)] px-2 py-2 text-xs"
          >
            <option value="all">Semua model</option>
            {modelOptions.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>

          <label className="mb-1 mt-4 block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Cari grid
          </label>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tab === "terbaru" ? "contoh: Sumatera" : "contoh: -178_51"}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel-2)] px-2 py-2 text-xs"
          />

          <label className="mb-1 mt-4 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            <span>Ambang risiko</span>
            <span className="text-cyan-200">{riskThreshold.toFixed(1)} hari</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={riskThreshold}
            onChange={(event) => setRiskThreshold(Number(event.target.value))}
            className="w-full accent-cyan-400"
          />

          <label className="mb-1 mt-4 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            <span>Error maksimal</span>
            <span className="text-cyan-200">{maxError.toFixed(1)} hari</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={maxError}
            onChange={(event) => setMaxError(Number(event.target.value))}
            className="w-full accent-cyan-400"
          />

          <div className="mt-5 rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-3 text-[11px] leading-5 text-[var(--muted)]">
            <p className="font-semibold text-[var(--text)]">Cara membaca</p>
            {tab === "terbaru" ? (
              <p className="mt-1">
                Angka prediksi adalah perkiraan jeda dalam jam sampai gempa signifikan berikutnya di wilayah
                itu. Satu baris per wilayah, tanpa jawaban benar atau salah.
              </p>
            ) : (
              <p className="mt-1">
                <code className="text-cyan-200">gap = prediction - actual_days</code>. Positif berarti model
                memprediksi gap lebih panjang dari kenyataan.
              </p>
            )}
          </div>

          <button
            onClick={() => (tab === "terbaru" ? downloadLatestCsv(latestRows) : downloadCsv(filtered))}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--red)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#c92a25]"
          >
            <Download size={14} /> Download CSV
          </button>
        </aside>

        <main className="min-w-0">
          <div className="mb-4 flex w-fit flex-wrap gap-1 rounded-full border border-[var(--line)] bg-[var(--panel-2)] p-1">
            {TABS.map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tab === item.key
                    ? "pill-tab-active"
                    : "text-[var(--muted)] hover:bg-[#f2f4f7] hover:text-[var(--text)]"
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="card p-10 text-center text-sm text-[var(--muted)]">
              Tidak ada data pada filter ini.
            </div>
          ) : null}

          {tab === "ringkasan" && filtered.length > 0 ? (
            <section className="space-y-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <Kpi label="Baris evaluasi" value={filtered.length.toLocaleString("id-ID")} hint="setelah filter" />
                <Kpi label="MAE" value={`${num(stats.mae, 3)} hari`} hint="rata-rata |gap|" tone="cyan" />
                <Kpi label="RMSE" value={`${num(stats.rmse, 3)} hari`} hint="akar kuadrat error" tone="blue" />
                <Kpi
                  label="Bias"
                  value={`${signed(stats.bias)} hari`}
                  hint={stats.bias > 0 ? "cenderung over-predict" : "cenderung under-predict"}
                  tone={stats.bias > 0 ? "yellow" : "cyan"}
                />
                <Kpi label="P90 |gap|" value={`${num(stats.p90, 3)} hari`} hint="90% error di bawah ini" tone="yellow" />
                <Kpi label="Rata-rata prediksi" value={`${num(stats.meanPrediction, 3)} hari`} hint={`aktual ${num(stats.meanActual, 3)}`} />
              </div>

              <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
                <div className="card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <p className="eyebrow">Performa harian</p>
                      <h2 className="text-base font-semibold">MAE dan bias per tanggal</h2>
                    </div>
                    <CalendarDays size={18} className="text-[var(--muted)]" />
                  </div>
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={daily} margin={{ top: 6, right: 8, bottom: 0, left: -16 }}>
                      <CartesianGrid stroke="#e4e7ec" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#667085" }} tickFormatter={(v) => String(v).slice(5)} />
                      <YAxis tick={{ fontSize: 10, fill: "#667085" }} />
                      <Tooltip
                        contentStyle={{
                          background: "#ffffff",
                          border: "1px solid #e4e7ec",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Line type="monotone" dataKey="mae" name="MAE" stroke="#e5322d" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="bias" name="Bias" stroke="#2563eb" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="card p-4">
                  <div className="mb-3">
                    <p className="eyebrow">Risk quadrant</p>
                    <h2 className="text-base font-semibold">Ambang {riskThreshold.toFixed(1)} hari</h2>
                  </div>
                  <RiskQuadrant rows={filtered} threshold={riskThreshold} />
                </div>
              </div>

              <div className="grid gap-5 xl:grid-cols-2">
                <div className="card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <p className="eyebrow">Prioritas</p>
                      <h2 className="text-base font-semibold">10 error terbesar</h2>
                    </div>
                    <AlertTriangle size={18} className="text-rose-300" />
                  </div>
                  <DataTable
                    rows={filtered.toSorted((a, b) => b.abs_gap - a.abs_gap).slice(0, 10)}
                    columns={[
                      { key: "grid_id", label: "Grid" },
                      { key: "prediction", label: "Prediksi" },
                      { key: "actual_days", label: "Aktual" },
                      { key: "gap", label: "Gap" },
                      { key: "abs_gap", label: "|Gap|" },
                    ]}
                    maxHeight={330}
                  />
                </div>

                <div className="card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <p className="eyebrow">Perhatian</p>
                      <h2 className="text-base font-semibold">Critical miss</h2>
                    </div>
                    <AlertTriangle size={18} className="text-amber-300" />
                  </div>
                  {criticalMiss.length ? (
                    <DataTable
                      rows={criticalMiss}
                      columns={[
                        { key: "grid_id", label: "Grid" },
                        { key: "event_time", label: "Waktu" },
                        { key: "prediction", label: "Prediksi" },
                        { key: "actual_days", label: "Aktual" },
                        { key: "gap", label: "Gap" },
                      ]}
                      maxHeight={330}
                    />
                  ) : (
                    <div className="flex h-[250px] items-center justify-center text-sm text-[var(--muted)]">
                      Tidak ada critical miss pada filter ini.
                    </div>
                  )}
                </div>
              </div>
            </section>
          ) : null}

          {tab === "peta" && filtered.length > 0 ? (
            <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
              <div className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow">Peta risiko</p>
                    <h2 className="text-xl font-semibold">Sebaran grid berdasarkan hasil model</h2>
                  </div>
                  <div className="w-full md:w-56">
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      Warnai berdasarkan
                    </label>
                    <select
                      value={mapMetric}
                      onChange={(event) => setMapMetric(event.target.value as MapMetric)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel-2)] px-2 py-2 text-xs"
                    >
                      {Object.entries(METRIC_LABEL).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="map-shell">
                  <RiskMap points={visibleMapPoints} metric={mapMetric} height={560} />
                  <div className="map-overlay">
                    <div>
                      <div className="label">Rentang</div>
                      <div className="value">{startDate.slice(5)} - {endDate.slice(5)}</div>
                    </div>
                    <div>
                      <div className="label">Model</div>
                      <div className="value">{String(data.metrics.version ?? "v3")}</div>
                    </div>
                    <div>
                      <div className="label">Maks mag</div>
                      <div className="value">{Math.max(...filtered.map((row) => row.magnitude ?? 0)).toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="label">Kejadian</div>
                      <div className="value">{filtered.length.toLocaleString("id-ID")}</div>
                    </div>
                    <div>
                      <div className="label">MAE</div>
                      <div className="value">{num(stats.mae, 2)} hari</div>
                    </div>
                  </div>
                </div>

                <div className="glass flex flex-wrap items-center gap-4 rounded-2xl px-4 py-3 text-[11px] text-[var(--muted)]">
                  <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-rose-400" /> Risiko tinggi</span>
                  <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-300" /> Sedang</span>
                  <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-300" /> Rendah</span>
                  <span className="ml-auto flex items-center gap-3">
                    <span>Grid: {visibleMapPoints.length}/{mapPoints.length}</span>
                    <input
                      type="range"
                      min={20}
                      max={200}
                      step={10}
                      value={topN}
                      onChange={(event) => setTopN(Number(event.target.value))}
                      className="w-32 accent-cyan-400"
                    />
                  </span>
                </div>

                <div className="glass rounded-2xl p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <p className="eyebrow">Histogram</p>
                      <h3 className="text-sm font-semibold">Distribusi gap</h3>
                    </div>
                    <span className="text-[11px] text-[var(--muted)]">gap = prediction - actual</span>
                  </div>
                  <ResponsiveContainer width="100%" height={170}>
                    <BarChart data={histogram} margin={{ top: 6, right: 8, bottom: 0, left: -20 }}>
                      <CartesianGrid stroke="#e4e7ec" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#667085" }} interval={3} />
                      <YAxis tick={{ fontSize: 9, fill: "#667085" }} />
                      <Tooltip
                        contentStyle={{
                          background: "#ffffff",
                          border: "1px solid #e4e7ec",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <ReferenceLine x="0.00" stroke="#dc2626" strokeDasharray="4 4" />
                      <Bar dataKey="count" name="Jumlah">
                        {histogram.map((bin) => (
                          <Cell key={bin.label} fill={bin.center >= 0 ? "#ef4444" : "#2563eb"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <aside className="space-y-3">
                <div className="glass rounded-2xl p-4">
                  <p className="eyebrow">Risk snapshot</p>
                  <h3 className="mt-1 text-lg font-semibold">Ringkasan grid</h3>

                  <div className="mt-4 divide-y divide-[var(--line-soft)] border-y border-[var(--line-soft)]">
                    {[
                      { label: "Total grid", value: String(mapPoints.length), hint: "unik" },
                      { label: "Risiko tinggi", value: String(riskBuckets[0].count), hint: "prediksi pendek" },
                      {
                        label: "Critical miss",
                        value: String(
                          filtered.filter(
                            (row) => row.actual_days <= riskThreshold && row.prediction > riskThreshold,
                          ).length,
                        ),
                        hint: "kejadian",
                      },
                      { label: "MAE", value: num(stats.mae, 2), hint: "hari" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-baseline justify-between py-2.5">
                        <span className="text-[11px] text-[var(--muted)]">{row.label}</span>
                        <span className="text-sm font-semibold tabular-nums">
                          {row.value}{" "}
                          <span className="text-[10px] font-normal text-[var(--muted)]">{row.hint}</span>
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 space-y-3">
                    {riskBuckets.map((bucket) => (
                      <div key={bucket.label}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="flex items-center gap-1.5 text-[var(--muted)]">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: bucket.color }} />
                            {bucket.label}
                          </span>
                          <span className="tabular-nums text-[var(--muted)]">{bucket.count}</span>
                        </div>
                        <div className="risk-bar-track mt-1">
                          <div
                            className="risk-bar-fill"
                            style={{ width: `${bucket.pct}%`, background: bucket.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="glass rounded-2xl p-4">
                  <p className="eyebrow">Prioritas</p>
                  <h3 className="mt-1 text-lg font-semibold">Top 5 grid</h3>

                  <div className="mt-2 divide-y divide-[var(--line-soft)]">
                    {topRiskGrids.map((point, index) => (
                      <div key={point.grid_id} className="flex items-center gap-3 py-2.5">
                        <span className="w-4 text-[10px] font-semibold tabular-nums text-[var(--muted)]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{point.grid_id}</p>
                          <p className="text-[10px] text-[var(--muted)]">
                            aktual {num(point.actual_days)} hari · {point.n} kejadian
                          </p>
                        </div>
                        <span className="text-sm font-semibold tabular-nums">{num(point.prediction)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="glass rounded-2xl p-4 text-[11px] leading-5 text-[var(--muted)]">
                  <p className="font-semibold text-[var(--text)]">Cara membaca</p>
                  <p className="mt-1">
                    Merah = prediksi gap pendek atau error besar, tergantung metrik. Radius titik mengikuti
                    jumlah kejadian pada grid.
                  </p>
                </div>
              </aside>
            </section>
          ) : null}

          {tab === "terbaru" ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">inference/latest</p>
                  <h2 className="text-lg font-semibold">Prediksi terbaru per wilayah</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)]">
                  <Clock size={13} className="text-cyan-300" />
                  <span>
                    inferensi terakhir:{" "}
                    <span className="text-cyan-200">
                      {latestInferenceTime ? latestInferenceTime.replace("T", " ").slice(0, 16) : "-"}
                    </span>
                  </span>
                </div>
              </div>

              {data.latest.length === 0 ? (
                <div className="card p-8 text-center text-sm text-[var(--muted)]">
                  Belum ada data <code className="text-cyan-200">inference/latest</code> di ADLS.
                  {data.source === "sample" ? " Mode data contoh tidak memuat data inferensi." : ""}
                </div>
              ) : (
                <>
                  <div className="card p-5">
                    <p className="eyebrow">Ringkasan</p>
                    <p className="mt-2 text-base leading-7">
                      Median prediksi{" "}
                      <span className="font-semibold text-cyan-300">{duration(latestStats.median)}</span> setelah
                      gempa terakhir. {latestStats.soon} dari {latestStats.grids.toLocaleString("id-ID")} wilayah
                      aktif di bawah 24 jam.
                      {latestStats.top[0]
                        ? ` Tercepat ${regionName(
                            latestStats.top[0].grid_lat,
                            latestStats.top[0].grid_lon,
                          )}: ${duration(latestStats.top[0].predicted_days)}, M${num(
                            latestStats.top[0].magnitude,
                            1,
                          )}, ${shortDate(latestStats.top[0].event_time)}.`
                        : ""}
                    </p>
                    <p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">
                      Perkiraan jeda, bukan peringatan resmi BMKG atau USGS. Dihitung dari gempa terakhir tiap
                      wilayah, bukan dari hari ini.
                    </p>
                  </div>

                  <div className="card flex flex-wrap items-center gap-4 p-4 text-xs">
                    <label className="flex items-center gap-2 text-[var(--muted)]">
                      <input
                        type="checkbox"
                        checked={latestRecent}
                        onChange={(event) => setLatestRecent(event.target.checked)}
                        className="accent-cyan-400"
                      />
                      Hanya grid dengan kejadian 30 hari terakhir
                    </label>
                    <label className="flex flex-1 items-center gap-3 text-[var(--muted)]">
                      <span className="whitespace-nowrap">Prediksi maksimal</span>
                      <input
                        type="range"
                        min={12}
                        max={48}
                        step={2}
                        value={latestMax}
                        onChange={(event) => setLatestMax(Number(event.target.value))}
                        className="min-w-[140px] flex-1 accent-cyan-400"
                      />
                      <span className="whitespace-nowrap text-cyan-200">{latestMax} jam</span>
                    </label>
                    <button
                      onClick={() => window.location.reload()}
                      className="flex items-center gap-2 rounded-lg border border-[var(--line)] px-3 py-1.5 font-semibold text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <RefreshCw size={13} /> Muat ulang
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Kpi label="Wilayah aktif" value={latestStats.grids.toLocaleString("id-ID")} hint="gempa dalam 30 hari" />
                    <Kpi label="Jeda tengah" value={duration(latestStats.median)} hint="nilai tengah" tone="cyan" />
                    <Kpi label="Muncul ≤ 24 jam" value={latestStats.soon.toLocaleString("id-ID")} hint="wilayah paling cepat" tone="red" />
                    <Kpi label="Gempa ≤ 7 hari lalu" value={latestStats.recent7.toLocaleString("id-ID")} hint="dari waktu inferensi" tone="yellow" />
                  </div>

                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
                    <div className="card p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="eyebrow">Peta prediksi</p>
                          <h3 className="text-base font-semibold">Waktu tunggu terprediksi</h3>
                        </div>
                        <span className="text-[11px] text-[var(--muted)]">warna = perkiraan jam</span>
                      </div>
                      <RiskMap
                        points={latestPoints}
                        metric="prediction"
                        height={520}
                        mode="latest"
                        unitLabel="jam"
                        colorFor={hourColor}
                      />
                      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-[var(--muted)]">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ background: HOUR_BANDS[0].color }} />
                          <span className="font-semibold text-[var(--text)]">Merah</span> ≤ 24 jam, paling cepat
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ background: HOUR_BANDS[1].color }} />
                          <span className="font-semibold text-[var(--text)]">Oranye</span> 24–36 jam
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ background: HOUR_BANDS[2].color }} />
                          <span className="font-semibold text-[var(--text)]">Biru</span> lebih dari 36 jam
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-[var(--muted)]">
                        Merah = paling cepat, bukan paling berbahaya. Radius = magnitudo gempa terakhir. Nama
                        wilayah perkiraan dari koordinat grid.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div className="glass rounded-2xl p-4">
                        <p className="eyebrow">Sebaran</p>
                        <h3 className="mt-1 text-lg font-semibold">Kelompok prediksi</h3>
                        <div className="mt-3 space-y-2">
                          {HOUR_BANDS.map((bucket, index) => {
                            const hours = (row: LatestPredictionRow) => row.predicted_days * 24;
                            const count = latestRows.filter((row) =>
                              index === 0
                                ? hours(row) <= 24
                                : index === 1
                                  ? hours(row) > 24 && hours(row) <= 36
                                  : hours(row) > 36,
                            ).length;
                            const pct = latestRows.length ? (count / latestRows.length) * 100 : 0;

                            return (
                              <div key={bucket.label}>
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="flex items-center gap-1.5 text-[var(--muted)]">
                                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: bucket.color }} />
                                    {bucket.label}
                                  </span>
                                  <span className="tabular-nums text-[var(--muted)]">{count}</span>
                                </div>
                                <div className="risk-bar-track mt-1">
                                  <div
                                    className="risk-bar-fill"
                                    style={{ width: `${pct}%`, background: bucket.color }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="glass rounded-2xl p-4">
                        <p className="eyebrow">Sorotan</p>
                        <h3 className="mt-1 text-lg font-semibold">5 wilayah tercepat</h3>
                        <div className="mt-2 divide-y divide-[var(--line-soft)]">
                          {latestStats.top.slice(0, 5).map((row, index) => (
                            <div key={row.id} className="flex items-center gap-3 py-2.5">
                              <span className="w-4 text-[10px] font-semibold tabular-nums text-[var(--muted)]">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium">
                                  {regionName(row.grid_lat, row.grid_lon)}
                                </p>
                                <p className="truncate text-[10px] text-[var(--muted)]">
                                  {row.grid_id} · M{num(row.magnitude, 1)} · {shortDate(row.event_time)}
                                </p>
                              </div>
                              <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                                {duration(row.predicted_days)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="card p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <p className="eyebrow">Rekap</p>
                        <h3 className="text-sm font-semibold">Waktu tunggu tercepat per wilayah</h3>
                      </div>
                      <span className="text-[11px] text-[var(--muted)]">
                        {latestRegions.length.toLocaleString("id-ID")} wilayah
                      </span>
                    </div>
                    <div className="table-wrap" style={{ maxHeight: 340 }}>
                      <table className="data">
                        <thead>
                          <tr>
                            <th>Wilayah</th>
                            <th>Jumlah grid</th>
                            <th>Tercepat (jam)</th>
                            <th>Gempa terakhir</th>
                          </tr>
                        </thead>
                        <tbody>
                          {latestRegions.slice(0, 20).map((region) => (
                            <tr key={region.name}>
                              <td className="font-medium text-cyan-200">{region.name}</td>
                              <td>{region.count}</td>
                              <td>{Math.round(region.soonest * 24)}</td>
                              <td>
                                M{num(region.soonestRow.magnitude, 1)} ·{" "}
                                {shortDate(region.soonestRow.event_time)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="card p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <p className="eyebrow">Daftar</p>
                        <h3 className="text-sm font-semibold">25 grid dengan waktu tunggu terpendek</h3>
                      </div>
                      <span className="text-[11px] text-[var(--muted)]">
                        {latestRows.length.toLocaleString("id-ID")} grid
                      </span>
                    </div>
                    <div className="table-wrap" style={{ maxHeight: 420 }}>
                      <table className="data">
                        <thead>
                          <tr>
                            <th>Wilayah</th>
                            <th>Grid</th>
                            <th>Prediksi (jam)</th>
                            <th>Magnitudo</th>
                            <th>Kedalaman (km)</th>
                            <th>Kejadian terakhir</th>
                            <th>Model</th>
                          </tr>
                        </thead>
                        <tbody>
                          {latestStats.top.map((row) => (
                            <tr key={`${row.id}-${row.grid_id}`}>
                              <td className="font-medium text-[var(--text)]">
                                {regionName(row.grid_lat, row.grid_lon)}
                              </td>
                              <td className="text-cyan-200">{row.grid_id}</td>
                              <td>{Math.round(row.predicted_days * 24)}</td>
                              <td>{num(row.magnitude, 2)}</td>
                              <td>{row.depth == null ? "-" : num(row.depth, 0)}</td>
                              <td>{shortDate(row.event_time)}</td>
                              <td>{row.model_version}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </section>
          ) : null}

          {tab === "prediksi" && filtered.length > 0 ? (
            <section className="space-y-5">
              <div className="grid gap-5 xl:grid-cols-2">
                <div className="card p-4">
                  <div className="mb-3">
                    <p className="eyebrow">Akurasi</p>
                    <h2 className="text-base font-semibold">Scatter prediksi vs aktual</h2>
                  </div>
                  <ResponsiveContainer width="100%" height={320}>
                    <ScatterChart margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
                      <CartesianGrid stroke="#e4e7ec" strokeDasharray="3 3" />
                      <XAxis
                        type="number"
                        dataKey="actual_days"
                        name="Aktual"
                        domain={[0, 3]}
                        tick={{ fontSize: 10, fill: "#667085" }}
                        label={{ value: "Aktual (hari)", position: "insideBottom", offset: -2, fill: "#667085", fontSize: 11 }}
                      />
                      <YAxis
                        type="number"
                        dataKey="prediction"
                        name="Prediksi"
                        domain={[0, 3]}
                        tick={{ fontSize: 10, fill: "#667085" }}
                        label={{ value: "Prediksi (hari)", angle: -90, position: "insideLeft", fill: "#667085", fontSize: 11 }}
                      />
                      <Tooltip content={<ScatterTooltip />} />
                      <ReferenceLine
                        segment={[
                          { x: 0, y: 0 },
                          { x: 3, y: 3 },
                        ]}
                        stroke="#98a2b3"
                        strokeDasharray="5 5"
                      />
                      <Scatter data={filtered} fill="#2563eb">
                        {filtered.map((row) => {
                          const intensity = Math.min(1, row.abs_gap / 1.5);
                          return (
                            <Cell
                              key={`${row.grid_id}-${row.event_time}`}
                              fill={errorColor(intensity)}
                            />
                          );
                        })}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                  <p className="mt-2 text-[11px] text-[var(--muted)]">
                    Titik di atas garis = over-predict; di bawah = under-predict.
                  </p>
                </div>

                <div className="card p-4">
                  <div className="mb-3">
                    <p className="eyebrow">Residual</p>
                    <h2 className="text-base font-semibold">Distribusi gap</h2>
                  </div>
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={histogram} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
                      <CartesianGrid stroke="#e4e7ec" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#667085" }} interval={2} />
                      <YAxis tick={{ fontSize: 10, fill: "#667085" }} />
                      <Tooltip
                        contentStyle={{
                          background: "#ffffff",
                          border: "1px solid #e4e7ec",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <ReferenceLine x="0.00" stroke="#dc2626" strokeDasharray="4 4" />
                      <Bar dataKey="count" name="Jumlah">
                        {histogram.map((bin) => (
                          <Cell key={bin.label} fill={bin.center >= 0 ? "#ef4444" : "#2563eb"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid gap-5 xl:grid-cols-2">
                <div className="card p-4">
                  <div className="mb-3">
                    <p className="eyebrow">Kalibrasi</p>
                    <h2 className="text-base font-semibold">MAE per bin prediksi</h2>
                  </div>
                  {data.residual.length ? (
                    <DataTable
                      rows={data.residual.map((row) => ({
                        grid_id: row.pred_bin,
                        grid_lat: 0,
                        grid_lon: 0,
                        event_time: "",
                        actual_days: row.actual_mean,
                        prediction: row.pred_mean,
                        gap: row.mae,
                        abs_gap: row.mae,
                        model_version: "",
                        magnitude: row.n,
                        depth: null,
                      }))}
                      columns={[
                        { key: "grid_id", label: "Bin" },
                        { key: "prediction", label: "Pred mean" },
                        { key: "actual_days", label: "Actual mean" },
                        { key: "abs_gap", label: "MAE" },
                        { key: "magnitude", label: "n" },
                      ]}
                      maxHeight={300}
                    />
                  ) : (
                    <p className="text-sm text-[var(--muted)]">residual_summary belum tersedia.</p>
                  )}
                </div>

                <div className="card p-4">
                  <div className="mb-3">
                    <p className="eyebrow">Bias harian</p>
                    <h2 className="text-base font-semibold">Bias dan MAE per tanggal</h2>
                  </div>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={daily} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
                      <CartesianGrid stroke="#e4e7ec" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#667085" }} tickFormatter={(v) => String(v).slice(5)} />
                      <YAxis tick={{ fontSize: 10, fill: "#667085" }} />
                      <Tooltip
                        contentStyle={{
                          background: "#ffffff",
                          border: "1px solid #e4e7ec",
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <ReferenceLine y={0} stroke="#98a2b3" strokeDasharray="4 4" />
                      <Line type="monotone" dataKey="bias" name="Bias" stroke="#2563eb" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="mae" name="MAE" stroke="#e5322d" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          ) : null}

          {tab === "peringkat" && filtered.length > 0 ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Daftar kasus</p>
                  <h2 className="text-lg font-semibold">Peringkat prediksi</h2>
                </div>
                <button
                  onClick={() => downloadCsv(filtered)}
                  className="flex items-center gap-2 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200"
                >
                  <Download size={14} /> Download CSV
                </button>
              </div>

              <div className="grid gap-5 xl:grid-cols-3">
                {[
                  {
                    title: "Error terbesar",
                    tone: "text-rose-300",
                    rows: filtered.toSorted((a, b) => b.abs_gap - a.abs_gap).slice(0, 25),
                  },
                  {
                    title: "Over-predict",
                    tone: "text-amber-300",
                    rows: filtered.toSorted((a, b) => b.gap - a.gap).slice(0, 25),
                  },
                  {
                    title: "Under-predict",
                    tone: "text-cyan-300",
                    rows: filtered.toSorted((a, b) => a.gap - b.gap).slice(0, 25),
                  },
                ].map((section) => (
                  <div key={section.title} className="card p-4">
                    <h3 className={`mb-3 text-sm font-semibold ${section.tone}`}>{section.title}</h3>
                    <DataTable
                      rows={section.rows}
                      columns={[
                        { key: "grid_id", label: "Grid" },
                        { key: "prediction", label: "Pred" },
                        { key: "actual_days", label: "Aktual" },
                        { key: "gap", label: "Gap" },
                      ]}
                      maxHeight={560}
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {tab === "model" && filtered.length > 0 ? (
            <section className="space-y-5">
              <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
                <div className="card p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="eyebrow">Model card</p>
                      <h2 className="text-lg font-semibold">
                        {String(data.metrics.model ?? "earthquake-gap")}{" "}
                        <span className="text-cyan-300">{String(data.metrics.version ?? "v3")}</span>
                      </h2>
                    </div>
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                      champion
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
                    {[
                      ["Target", "M>=4 dalam maks. 3 hari"],
                      ["Horizon", `${data.metrics.horizon_days ?? 3} hari`],
                      ["Threshold", String(data.metrics.threshold ?? 4)],
                      ["MAE", `${num(data.metrics.mae_hari as number, 3)} hari`],
                      ["RMSE", `${num(data.metrics.rmse_hari as number, 3)} hari`],
                      ["Bias", `${signed(Number(data.metrics.bias_hari ?? 0))} hari`],
                      ["P90 |gap|", `${num(data.metrics.p90_abs_gap_hari as number, 3)} hari`],
                      ["Rata-rata aktual", `${num(data.metrics.mean_actual_hari as number, 3)} hari`],
                      ["Rata-rata prediksi", `${num(data.metrics.mean_prediction_hari as number, 3)} hari`],
                    ].map(([label, value]) => (
                      <div key={label} className="card-soft p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--text)]">{value}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-4 text-xs leading-6 text-[var(--muted)]">
                    <p className="font-semibold text-[var(--text)]">Cara membaca</p>
                    <p className="mt-1">
                      <code className="text-cyan-200">gap = prediction - actual_days</code>. Positif berarti model
                      memprediksi gempa berikutnya lebih lama dari kenyataan (over-predict); negatif berarti
                      under-predict.
                    </p>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="card p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <Database size={16} className="text-cyan-300" />
                      <h3 className="text-sm font-semibold">Data freshness</h3>
                    </div>
                    <div className="space-y-2 text-xs text-[var(--muted)]">
                      <p>
                        Sumber: <span className="text-cyan-200">{data.source === "sample" ? "data contoh" : "ADLS gold/eval"}</span>
                      </p>
                      <p>File metrics diperbarui: {data.updatedAt}</p>
                      <p>Kejadian terakhir: {maxDate}</p>
                      <p>Rentang pada filter: {startDate} s/d {endDate}</p>
                      <p>Baris pada filter: {filtered.length.toLocaleString("id-ID")}</p>
                    </div>
                  </div>

                  <div className="card p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <Cpu size={16} className="text-cyan-300" />
                      <h3 className="text-sm font-semibold">Metrik mentah</h3>
                    </div>
                    <pre className="max-h-60 overflow-auto rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-3 text-[11px] leading-5 text-cyan-100">
{JSON.stringify(data.metrics, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>

              <div className="card p-5">
                <div className="mb-3 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-300" />
                  <h3 className="text-sm font-semibold">Batas interpretasi</h3>
                </div>
                <ul className="list-disc space-y-2 pl-5 text-xs leading-6 text-[var(--muted)]">
                  <li>Dashboard ini adalah evaluasi historis; `actual_days` hanya ada untuk kejadian yang sudah lewat.</li>
                  <li>MAE kecil belum cukup: lihat juga bias dan critical miss.</li>
                  <li>Jangan mencampur prediksi masa depan dengan aktual historis pada satu warna tanpa label.</li>
                </ul>
              </div>
            </section>
          ) : null}
        </main>
      </div>
      </div>
    </div>
  );
}



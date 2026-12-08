# Dashboard Next.js — Evaluasi Gempa USGS

Dashboard lima tab untuk hasil ML `earthquake-gap` v3.

## Sumber data

```text
abfss://datalake@cloudearthquake.dfs.core.windows.net/gold/eval/predictions
abfss://datalake@cloudearthquake.dfs.core.windows.net/gold/eval/residual_summary
abfss://datalake@cloudearthquake.dfs.core.windows.net/gold/eval/metrics.json
```

Server Next.js membaca Parquet langsung dari ADLS Gen2 memakai `@azure/storage-blob`, `DefaultAzureCredential`, dan `hyparquet`. Tidak ada backend Python.

## Jalankan

```powershell
cd dashboard
npm install

az login --tenant 7d67c75a-7370-4af4-b7c2-0210d01db957
az account set --subscription 6bfe6081-34f2-49af-9df8-c77c26bcc3d1

npm run dev
```

Buka `http://localhost:3000`.

Loader memakai urutan kredensial:

1. `AZURE_STORAGE_CONNECTION_STRING` kalau diisi.
2. `AZURE_STORAGE_SAS` kalau diisi.
3. `DefaultAzureCredential` (Azure CLI, managed identity, atau environment credential).

Akun yang dipakai `az login` harus punya **Storage Blob Data Reader** pada storage `cloudearthquake`. `Owner` di resource group saja tidak cukup untuk membaca blob.

Alternatif tanpa role assignment: buat SAS read/list di portal storage, lalu isi `.env.local`:

```text
USE_SAMPLE_DATA=0
AZURE_STORAGE_ACCOUNT=cloudearthquake
AZURE_CONTAINER=datalake
AZURE_PREFIX=gold/eval
AZURE_STORAGE_SAS=sv=...&ss=b&srt=co&sp=rl...
```

`.env.local` sudah diabaikan Git.

Untuk mencoba UI tanpa Azure:

```powershell
$env:USE_SAMPLE_DATA="1"
npm run dev
```

Data contoh ada di `data/sample.json` dan diberi banner “Data contoh”.

## Isi dashboard

1. **Ringkasan** — KPI, MAE/bias harian, risk quadrant, critical miss.
2. **Peta Risiko** — peta Leaflet, warna per prediksi/error/gap/aktual.
3. **Prediksi vs Aktual** — scatter, histogram residual, MAE per bin, bias harian.
4. **Peringkat** — error terbesar, over-predict, under-predict, download CSV.
5. **Model & Operasi** — kartu model, metrik mentah, data freshness.

## Environment

| Variable | Default | Isi |
|---|---|---|
| `AZURE_STORAGE_ACCOUNT` | `cloudearthquake` | Storage account |
| `AZURE_CONTAINER` | `datalake` | Container |
| `AZURE_PREFIX` | `gold/eval` | Prefix hasil evaluasi |
| `USE_SAMPLE_DATA` | `0` | `1` untuk data contoh |

## Deploy

```bash
npm run build
```

Docker:

```bash
docker build -t <registry>.azurecr.io/earthquake-dashboard:v1 .
docker push <registry>.azurecr.io/earthquake-dashboard:v1
```

Container App perlu system-assigned identity dan role **Storage Blob Data Reader** pada storage `cloudearthquake`. Jika memakai data contoh, tidak perlu Azure identity.

## Catatan

- Dashboard ini evaluasi historis karena memakai `actual_days`.
- Untuk peta prediksi terbaru, buat tabel `gold/predictions/latest` tanpa `actual_days`.
- Peta mengagregasi per grid; jangan memuat ratusan ribu titik mentah.

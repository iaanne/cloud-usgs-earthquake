# Bukti Eksekusi

Dokumen ini mencatat bukti yang harus diambil untuk laporan dan presentasi. Gambar disimpan di folder `docs/img/`. Gambar 1-5 dibuat dari data ADF dan daftar berkas ADLS, bukan tangkapan layar portal; kalau dosen mensyaratkan tampilan portal, ambil ulang manual.

## Yang perlu diambil

| No | Bukti | Cara mengambil | Status |
|---|---|---|---|
| 1 | Trigger run history dengan seluruh jendela Succeeded | ADF Studio, Monitor, Trigger runs | selesai, `docs/img/ian-01-trigger-run-history.png` |
| 2 | Satu pipeline run detail, termasuk durasi dan data read/write | ADF Studio, Monitor, Pipeline runs, klik satu run | selesai, `docs/img/ian-02-pipeline-run-detail.png` |
| 3 | Isi folder Bronze di portal storage, memperlihatkan partisi `year=` dan `dt=` | Portal storage, container `datalake`, folder `bronze/usgs_batch` | selesai, `docs/img/ian-03-bronze-partitions.png` |
| 4 | Cuplikan 3 baris pertama CSV | `head -3` pada berkas hasil unduhan | selesai, `docs/img/ian-04-csv-head.png` |
| 5 | Jumlah berkas dan total ukuran | `scripts/verify_bronze.sh` | selesai, `docs/img/ian-05-bronze-count-size.png` |
| 6 | Budget alert di Cost Management | Portal, Cost Management, Budgets | belum |
| 7 | Role assignment pada storage account | Portal, storage account, Access control (IAM) | belum |
| 8 | Workflow sukses beserta tes yang lolos | GitHub, tab Actions, run `CI-CD USGS Pipeline`, job `continuous-integration` | selesai, 24 November 2026 |
| 9 | Artefak `usgs-events` pada run tersebut | GitHub, run yang sama, bagian Artifacts | selesai |
| 10 | Job CD sukses dan hasil unggahan di Bronze | GitHub, job `continuous-deployment`, lalu portal storage folder `bronze/usgs_actions` | selesai |
| 11 | Metric `IncomingMessages` saat uji stream | Namespace Event Hubs, Metrics, 14:15-14:52 UTC | sudah diambil sebagai angka, screenshot belum |
| 12 | Daftar berkas Avro di `bronze/usgs_stream` | `az storage fs file list` pada folder itu | sudah diverifikasi, ringkasan di `docs/img/streaming-summary.md` |
| 13 | Log eksekusi producer 10.000 event | keluaran `producer/replay_bronze.py` | ada di `docs/replay_10k.log` |
| 14 | Contoh event hasil Capture | baca kolom Body dari file Avro | ada di `docs/img/contoh-event-capture.md` |


## Angka yang sudah terverifikasi

| Metrik | Nilai | Sumber |
|---|---|---|
| Jendela trigger | 126 | Trigger runs ADF |
| Jendela gagal | 0 | Trigger runs ADF |
| Berkas CSV | 128 | Blob list per 2 Desember 2026 |
| Total baris | 301.973 | hitung baris seluruh CSV per 2 Desember 2026 |
| Ukuran | 65,8 MB | Blob list per 2 Desember 2026 |
| Uji satu jendela | 2.107 baris, 510 KB | run manual Januari 2024 setelah pembersihan duplikat |
| Jendela Actions | 1 | run `CI-CD USGS Pipeline`, partisi `dt=2026-10-25` |
| Baris CSV Actions | mengikuti artefak CI | `manifest.json` di Bronze, tercantum di ringkasan job CD |
| Ukuran CSV Actions | sekitar 350 KB | `az storage blob show`, sama dengan artefak CI |
| Baris Silver | 299.350 | tabel Delta `silver/earthquake_events` |
| Baris Gold | 299.350 | 8 part Parquet di `gold/earthquake_features` |
| Event unik di Capture | 10.000 | hitung id unik dari 28 berkas Avro |
| Baris Avro total | 20.001 | 10.000 uji final + 10.001 uji pertama |
| Durasi kirim final | 1.358 detik, 7,4 event/detik | log producer |


## Perintah verifikasi cepat

```bash
STORAGE=cloudearthquake CONTAINER=datalake ./scripts/verify_bronze.sh

RG=<resource-group> FACTORY=<nama-data-factory> \
SINCE=2026-11-16T00:00:00Z UNTIL=2026-11-18T00:00:00Z \
./scripts/verify_bronze.sh

# hasil CD GitHub Actions
az storage blob list --account-name cloudearthquake --auth-mode login \
  -c datalake --prefix bronze/usgs_actions/ --query "[].name" -o table
```

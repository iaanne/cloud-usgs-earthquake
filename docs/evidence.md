# Bukti Eksekusi

Dokumen ini mencatat bukti yang harus diambil untuk laporan dan presentasi. Screenshot disimpan di folder `docs/img/`.

## Yang perlu diambil

| No | Bukti | Cara mengambil | Status |
|---|---|---|---|
| 1 | Trigger run history dengan seluruh jendela Succeeded | ADF Studio, Monitor, Trigger runs | belum |
| 2 | Satu pipeline run detail, termasuk durasi dan data read/write | ADF Studio, Monitor, Pipeline runs, klik satu run | belum |
| 3 | Isi folder Bronze di portal storage, memperlihatkan partisi `year=` dan `dt=` | Portal storage, container `datalake`, folder `bronze/usgs_batch` | belum |
| 4 | Cuplikan 3 baris pertama CSV | `head -3` pada berkas hasil unduhan | belum |
| 5 | Jumlah berkas dan total ukuran | `scripts/verify_bronze.sh` | belum |
| 6 | Budget alert di Cost Management | Portal, Cost Management, Budgets | belum |
| 7 | Role assignment pada storage account | Portal, storage account, Access control (IAM) | belum |
| 8 | Workflow sukses beserta tes yang lolos | GitHub, tab Actions, run `CI-CD USGS Pipeline`, job `continuous-integration` | selesai, 24 November 2026 |
| 9 | Artefak `usgs-events` pada run tersebut | GitHub, run yang sama, bagian Artifacts | selesai |
| 10 | Job CD sukses dan hasil unggahan di Bronze | GitHub, job `continuous-deployment`, lalu portal storage folder `bronze/usgs_actions` | selesai |

## Angka yang sudah terverifikasi

| Metrik | Nilai | Sumber |
|---|---|---|
| Jendela trigger | 126 | Trigger runs ADF |
| Jendela gagal | 0 | Trigger runs ADF |
| Berkas CSV | 126 | Blob list |
| Total baris | 298.930 | hitung baris seluruh CSV |
| Ukuran | 65,1 MB | Blob list |
| Uji satu jendela | 2.249 baris, 522 KB | run manual Januari 2024 |
| Jendela Actions | 1 | run `CI-CD USGS Pipeline`, partisi `dt=2026-10-25` |
| Baris CSV Actions | mengikuti artefak CI | `manifest.json` di Bronze, tercantum di ringkasan job CD |
| Ukuran CSV Actions | sekitar 350 KB | `az storage blob show`, sama dengan artefak CI |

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

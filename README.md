# TCBA — Ingesti Data Gempa USGS ke Azure Data Lake (Bronze)

Proyek akhir mata kuliah **Teknologi Cloud untuk Big Data dan Data Analitik**, Program Studi Sains Data, Universitas Sebelas Maret.

Topik proyek: **Sistem Prediksi dan Peringatan Dini Gempa Susulan** di atas Microsoft Azure.

Repo ini berisi lapisan **ingestion dan Bronze** yang sudah berjalan: Azure Data Factory menarik katalog gempa USGS secara otomatis dan menuliskannya ke Azure Data Lake Storage Gen2.

---

## 1. Status terhadap ketentuan proyek

### Ketentuan wajib

| Ketentuan | Status | Keterangan |
|---|---|---|
| Azure Data Factory sebagai pipeline otomatis | selesai | Tumbling window trigger, 126 jendela, seluruhnya Succeeded |
| Implementasi ML/DL di dalam pipeline | sebagian | Training dan retraining berjalan di Azure ML, bukan di ADF |
| Retrain otomatis minimal 2 kali | sedang berjalan | Schedule harian 3-4 Desember, lalu mingguan 7 Desember |
| Inference Azure Function berformat JSON | selesai | `earthquake-fn-7mb9`, `/predict` mengembalikan JSON dengan model v3 |

### Target bonus

| Target | Status | Keterangan |
|---|---|---|
| Data 100.000 baris | selesai | **301.973 baris** di Bronze per 2 Desember 2026 |
| Kredit di bawah 80 dolar | terpantau | Budget alert 20 dolar per bulan, ambang 20/40/60/80/100 persen |
| Dashboard berisi hasil ML | belum | |
| Retrain lebih dari 3 kali | belum | |
| Konversi ke Parquet/ORC dan query Gold dari file hasil konversi | sebagian | Gold sudah Parquet; salinan khusus dan query belum |

---

## 2. Arsitektur

```mermaid
flowchart LR
    USGS[USGS FDSN API] -->|HTTP, CSV| ADF[Azure Data Factory]
    USGS -->|HTTP, CSV| CI[GitHub Actions CI]
    CI -->|artefak lolos uji| CD[GitHub Actions CD]
    ADF -->|Copy activity, tumbling window 30 hari| BRONZE[(ADLS Gen2<br/>bronze/)]
    CD -->|OIDC, unggah artefak| BRONZE
    BRONZE -->|Spark notebook| SILVER[(silver/earthquakes)]
    SILVER -->|Spark notebook| GOLD[(gold/seismic_features)]
    GOLD --> ML[Training model]
    ML --> FUNC[Azure Function<br/>inference JSON]
    FUNC --> DASH[Dashboard Streamlit]
```

Yang sudah berjalan di repo ini adalah `USGS -> ADF -> Bronze` untuk backfill dan `USGS -> GitHub Actions -> Bronze` untuk demonstrasi CI/CD. Sisanya rencana kerja tahap berikutnya dan digambarkan abu-abu pada laporan.

---

## 3. Sumber data

- Endpoint: `https://earthquake.usgs.gov/fdsnws/event/1/query`
- Format: CSV, 22 kolom, header disertakan
- Filter: magnitudo minimal **2.5**
- Rentang: **11 Juni 2016 s.d. 30 November 2026**
- Jendela: **30 hari** per permintaan

Jendela 30 hari dipilih karena API USGS membatasi sekitar 20.000 event per permintaan, sedangkan M>=2.5 global hanya sekitar 2.250 event per bulan. Dengan jarak yang lebar ini, tidak ada jendela yang berisiko terpotong.

### Kolom CSV

`time, latitude, longitude, depth, mag, magType, nst, gap, dmin, rms, net, id, updated, place, type, horizontalError, depthError, magError, magNst, status, locationSource, magSource`

Kolom `id` adalah kunci unik kejadian dari USGS dan dipakai untuk deduplikasi pada lapisan Silver.

---

## 4. Struktur data lake

Container: `datalake` pada storage account ber-HNS.

```
datalake/
└── bronze/
    ├── usgs_batch/
    │   └── year=YYYY/
    │       └── dt=YYYY-MM-DD/
    │           └── events.csv
    └── usgs_actions/
        └── year=YYYY/
            └── dt=YYYY-MM-DD/
                ├── events.csv
                └── manifest.json
```

`bronze/usgs_batch/` diisi Azure Data Factory. `bronze/usgs_actions/` diisi GitHub Actions CD dari artefak yang lolos uji. Satu berkas per jendela ingest. Partisi `dt=` memakai tanggal awal jendela, sehingga setiap ingest memiliki jejak yang tidak saling menimpa. Penggabungan berkas kecil dilakukan saat penulisan Silver, bukan di Bronze.

Folder `silver/` dan `gold/` sudah terisi hasil notebook. Folder `models/`, `inference/`, dan `checkpoints/` masih kosong.

---

## 5. Aset Azure Data Factory

| Jenis | Nama | Berkas |
|---|---|---|
| Linked service | `ls_usgs` | `adf/linked-services/ls_usgs.json` |
| Linked service | `ls_datalake` | `adf/linked-services/ls_datalake.json` |
| Dataset sumber | `ds_usgs_csv` | `adf/datasets/ds_usgs_csv.json` |
| Dataset tujuan | `ds_bronze_csv` | `adf/datasets/ds_bronze_csv.json` |
| Pipeline | `pl_ingest_usgs` | `adf/pipelines/pl_ingest_usgs.json` |
| Trigger | `twr_usgs_30d` | `adf/triggers/twr_usgs_30d.json` |
| Trigger lanjutan | `twr_usgs_30d_next` | `adf/triggers/twr_usgs_30d_next.json` |

### Alur parameter

Pipeline menerima empat parameter: `startDate`, `endDate`, `tahun`, `tanggal`. Trigger tumbling window mengisinya dari jendela waktu yang sedang diproses:

| Parameter | Ekspresi |
|---|---|
| `startDate` | `@formatDateTime(trigger().outputs.windowStartTime,'yyyy-MM-dd')` |
| `endDate` | `@formatDateTime(trigger().outputs.windowEndTime,'yyyy-MM-dd')` |
| `tahun` | `@formatDateTime(trigger().outputs.windowStartTime,'yyyy')` |
| `tanggal` | `@formatDateTime(trigger().outputs.windowStartTime,'yyyy-MM-dd')` |

`twr_usgs_30d` dipakai untuk backfill historis dan sudah berhenti pada 1 November 2026. `twr_usgs_30d_next` mengambil alih mulai 1 Desember 2026 dengan jendela 30 hari, sehingga jendelanya tidak tumpang tindih dengan hasil backfill. Jendela pertama trigger baru baru berjalan pada 31 Desember 2026, saat jendela 1-31 Desember sudah lengkap.

URL sumber dibentuk di dalam Copy activity:

```
@concat('query?format=csv&starttime=', pipeline().parameters.startDate,
        '&endtime=', pipeline().parameters.endDate, '&minmagnitude=2.5')
```

---

## 6. CI/CD dengan GitHub Actions

Jalur ini mengikuti pola materi kuliah: **CI** memeriksa perubahan kode dan data contoh, **CD** mengunggah artefak yang sudah lolos uji ke Azure. Ingesti lewat Actions dipakai untuk demonstrasi, sedangkan ADF tetap dipakai untuk backfill 126 jendela historis.

**CI** adalah pemeriksaan otomatis setiap ada perubahan kode. **CD** adalah pengiriman hasil uji ke Azure. **OIDC** adalah cara GitHub meminta token Azure sementara, sehingga tidak ada kata sandi yang disimpan di repo.

### Alur

```mermaid
sequenceDiagram
    participant Dev as Push, PR, manual, schedule
    participant Test as Job test
    participant Ingest as Job ingest
    participant USGS as USGS FDSN
    participant Deploy as Job deploy
    participant ADLS as ADLS Gen2

    Dev->>Test: pemicu workflow
    Test->>Test: pytest pada tests/fixtures/sample_usgs.csv
    Test-->>Ingest: test lulus, needs terpenuhi
    Ingest->>USGS: GET 30 hari terakhir, M>=2.5
    USGS-->>Ingest: CSV
    Ingest->>Ingest: validasi kolom, koordinat, magnitudo, waktu
    Ingest->>Ingest: simpan artifact usgs-events
    Ingest-->>Deploy: ingest selesai, needs terpenuhi
    Deploy->>Deploy: unduh artifact usgs-events
    Deploy->>ADLS: unggah bronze/usgs_actions/year=YYYY/dt=YYYY-MM-DD/
    Deploy->>ADLS: cek nama dan ukuran blob
```

Job `ingest` dan `deploy` hanya berjalan pada `workflow_dispatch` atau `schedule` dari branch `main`. Push dan pull request berhenti di job `test` agar perubahan kode diperiksa lebih dulu.

### Berkas

| Berkas | Isi |
|---|---|
| `scripts/ingest_usgs.py` | Ambil CSV USGS, validasi, tulis `events.csv` dan `manifest.json` |
| `tests/test_ingest_usgs.py` | Tes kolom wajib, rentang koordinat, magnitudo, waktu, dan penulisan artefak |
| `.github/workflows/usgs-cicd.yaml` | Workflow berisi job `test`, `ingest`, dan `deploy` dengan ketergantungan berurutan |
| `.github/workflows/main.yml` | Workflow lama bergaya tugas Jimly, disimpan sebagai pembanding |
| `docs/azure-oidc-setup.md` | Langkah membuat app registration, federated credential, IAM, dan variables |

### Variabel yang diperlukan

| Nama | Isi |
|---|---|
| `AZURE_CLIENT_ID` | Client ID app registration dengan federated credential GitHub |
| `AZURE_TENANT_ID` | Tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Subscription ID |
| `AZURE_STORAGE_ACCOUNT` | `usgscicdian` |
| `AZURE_STORAGE_CONTAINER` | `usgs-cicd` |

Kelima nilai itu bukan rahasia, jadi disimpan sebagai repository variables seperti pada tugas Jimly. Tidak ada client secret yang dibuat. Cara membuat app registration, federated credential, dan role assignment ada di `docs/azure-oidc-setup.md`.

### Jalur sementara dengan SAS

Karena akun kampus belum bisa membuat app registration, CD untuk sementara memakai `AZURE_STORAGE_SAS` yang disimpan sebagai repository secret. Token ini dibuat dari stored access policy `gh-cicd-sas` pada container `datalake`, berizin baca dan tulis, dan berlaku sampai 23 Januari 2027. Saat secret SAS ada, CD memakai SAS. Saat variabel OIDC terisi, CD otomatis kembali ke OIDC tanpa mengubah workflow.

Policy membuat SAS bisa dicabut tanpa merotasi kunci storage:

```bash
KEY=$(az storage account keys list -g Project-Cloud-Kelompok2 \
  -n cloudearthquake --query "[0].value" -o tsv)
az storage container policy delete --account-name cloudearthquake \
  -c datalake -n gh-cicd-sas --account-key "$KEY"
```

### Menjalankan

```bash
# uji lokal tanpa jaringan
python -m pytest -q

# satu jendela ingest lokal
python scripts/ingest_usgs.py --start 2024-01-01 --end 2024-02-01 --out data/events.csv

# jalankan workflow secara manual
gh workflow run "CI-CD USGS Pipeline"

# verifikasi isi Bronze hasil Actions
az storage blob list --account-name cloudearthquake --auth-mode login \
  -c datalake --prefix bronze/usgs_actions/ --query "[].name" -o table
```

### Catatan

- Push dan pull request ke `main` hanya menjalankan job `test`. Ingest dan deploy berjalan saat dipicu manual atau schedule dari branch `main`.
- Job `ingest` dan `deploy` hanya jalan untuk branch `main`, jadi hasil pull request tidak masuk Bronze.
- Nama container pada `AZURE_STORAGE_CONTAINER` harus sama dengan container yang dibuat di Azure. Jangan mengganti nama hanya di YAML tanpa membuat container dengan nama yang sama.
- Satu run menulis satu partisi baru. Ingest ulang dengan tanggal mulai yang sama akan menimpa `events.csv` pada partisi itu.
- ADF tetap memegang backfill; Actions hanya menambah satu jendela per run.
- Identitas OIDC belum bisa dibuat dari akun `adrianyatyoga@student.uns.ac.id` karena tenant menolak pembuatan app registration. Sampai ada akun yang berwenang, CD memakai SAS sementara seperti dijelaskan di atas. Ini bukan masalah kode.

---

## 7. Streaming ke Event Hub

Data Bronze juga diputar ulang sebagai aliran event untuk menguji jalur streaming tanpa menunggu gempa sungguhan.

| Aspek | Nilai |
|---|---|
| Producer | `producer/replay_bronze.py` |
| Kontrak event | `docs/event-schema.md`, 10 field, partition key `id` |
| Ukuran kelompok | 100 event per putaran |
| Batas laju | 200 event per detik |
| Percobaan ulang | 3 kali, jeda 1, 2, dan 4 detik |
| Kredensial | Key Vault `kv-earthquake-l0224036`, secret `eventhub-usgs-send` |
| Capture | Avro, interval 300 detik, folder `bronze/usgs_stream` |
| Hasil uji | 10.000 event, 0 gagal, 1.358 detik |

Namespace Event Hub `earthquake-space` sudah dihapus untuk menghentikan biaya. File Capture tetap ada di `bronze/usgs_stream`. Panduan lengkap ada di `docs/streaming.md`.

---

## 8. Hasil yang sudah tercapai

| Metrik | Nilai |
|---|---|
| Jendela trigger terproses | 126 |
| Jendela gagal | 0 |
| Run manual tambahan | 2 (24 November dan 1 Desember 2026) |
| Berkas CSV di Bronze | 128 |
| Total baris data | **301.973** |
| Ukuran di lake | 65,8 MB |
| Biaya ADF untuk seluruh backfill | sekitar 0,6 dolar |

Verifikasi ulang dengan `scripts/verify_bronze.sh`.

---

## 9. Cara mereproduksi

Prasyarat: Azure CLI sudah login, resource group dan storage account sudah ada, dan identitas ADF memiliki role **Storage Blob Data Contributor** pada storage account.

```bash
RG=<resource-group>
FACTORY=<nama-data-factory>

az datafactory linked-service create -g $RG --factory-name $FACTORY \
  -n ls_usgs --properties @adf/linked-services/ls_usgs.json

az datafactory linked-service create -g $RG --factory-name $FACTORY \
  -n ls_datalake --properties @adf/linked-services/ls_datalake.json

az datafactory dataset create -g $RG --factory-name $FACTORY \
  -n ds_usgs_csv --properties @adf/datasets/ds_usgs_csv.json

az datafactory dataset create -g $RG --factory-name $FACTORY \
  -n ds_bronze_csv --properties @adf/datasets/ds_bronze_csv.json

az datafactory pipeline create -g $RG --factory-name $FACTORY \
  --name pl_ingest_usgs --pipeline @adf/pipelines/pl_ingest_usgs.json

az datafactory trigger create -g $RG --factory-name $FACTORY \
  -n twr_usgs_30d --properties @adf/triggers/twr_usgs_30d.json

az datafactory trigger start -g $RG --factory-name $FACTORY -n twr_usgs_30d
```

### Uji satu jendela tanpa trigger

```bash
az datafactory pipeline create-run -g $RG --factory-name $FACTORY \
  --name pl_ingest_usgs \
  --parameters '{"startDate":"2024-01-01","endDate":"2024-02-01","tahun":"2024","tanggal":"2024-01-01"}'
```

Hasil yang diharapkan: satu berkas 522 KB berisi 2.249 baris, sama dengan jumlah event M>=2.5 pada Januari 2024 menurut USGS.

---

## 10. Biaya

| Komponen | Perkiraan |
|---|---|
| ADF backfill 126 jendela | 0,6 dolar |
| ADLS Gen2, 66 MB | di bawah 0,01 dolar per bulan |
| Budget alert | gratis |

Komponen termahal pada proyek ini bukan penyimpanan dan bukan ADF, melainkan jam hidup Synapse Spark pool. Pool Small berukuran 4 vCore per node dengan minimum 3 node, sehingga biayanya sekitar 1,9 dolar per jam. Auto-pause 5 menit wajib aktif.

---

## 11. Struktur repo

```
.
├── .github/
│   └── workflows/
│       └── main.yml
├── README.md
├── adf/
│   ├── datasets/
│   ├── linked-services/
│   ├── pipelines/
│   └── triggers/
├── docs/
│   ├── azure-oidc-setup.md
│   └── evidence.md
├── scripts/
│   ├── ingest_usgs.py
│   └── verify_bronze.sh
└── tests/
    ├── fixtures/
    │   └── sample_usgs.csv
    └── test_ingest_usgs.py
```

Data CSV tidak disimpan di repo karena berukuran 66 MB dan dapat dibuat ulang kapan saja dengan menyalakan trigger. Hasil ingest lokal dan artefak CI ditulis ke `data/` yang diabaikan git. Yang disimpan adalah definisi pipeline dan kode ingest sehingga hasilnya reproducible.

---

## 12. Tim

| Nama | NID | Bagian |
|---|---|---|
| Adrian Farrel Aziz Yatyoga | L0224040 | Ingestion, ADF, Bronze |
| Zaki Elias Al Haqqani Kudus | L0224039 | Silver, Gold, query, dashboard |
| Nadhifa Sakha Tri Yasmin | L0224036 | Platform Azure, RBAC, biaya, streaming |
| Fathul Fajar Nur Ikshan | L0224018 | ML, evaluasi, inference |

---

## 13. Langkah berikutnya

1. Notebook Silver: pembersihan, pengetikan kolom, deduplikasi berdasarkan `id`.
2. Notebook Gold: fitur agregat per sel grid dengan rolling window 7/30/90 hari dan akumulasi energi Gutenberg-Richter.
3. Dataset berlabel gempa susulan dengan pemisahan waktu untuk mencegah kebocoran data.
4. Training model, evaluasi terhadap baseline hukum Omori, penyimpanan model berversi.
5. Trigger retraining memanggil notebook training, minimal dua kali otomatis.
6. Azure Function untuk inference berformat JSON.
7. Dashboard Streamlit berisi hasil prediksi.

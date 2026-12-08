# PANDUAN BUKTI SCREENSHOT UNTUK BAB IV

Dokumen ini melengkapi `Laporan_TCBA_Revisi.md`. Setiap gambar di bawah sudah punya nomor dan caption di laporan; tugasnya hanya mengambil tangkapan layar lalu menempelkannya pada posisi caption tersebut.

## Aturan umum

- Lebar jendela browser 1440–1600 px, zoom 100 persen, agar teks terbaca saat dicetak.
- Sertakan nama resource dan tanggal/waktu sistem bila memungkinkan.
- Jangan menampilkan connection string, kunci akun, SAS penuh, atau email pribadi. Tutup atau potong bagian itu.
- Simpan berkas dengan nama `gambar-4-x.png` agar mudah ditelusuri.
- Setelah ditempel, hapus baris caption sementara berbentuk *(screenshot: ...)* dan sisakan caption resminya.

## Daftar tangkapan layar

| Gambar | Untuk rubrik | Halaman dan langkah | Yang harus terlihat |
|---|---|---|---|
| 4.1 Resource group | Desain arsitektur E2E (20) | Portal Azure, Resource groups, Project-Cloud-Kelompok2, Overview | Daftar resource: storage, ADF, Synapse, Spark pool, Container App, ACR, Key Vault, Log Analytics, alert |
| 4.2 Pipeline ADF | Ingestion dan storage (15) | ADF Studio, Author, Pipelines, pl_ingest_usgs | Kanvas dengan CopyUsgsToBronze dan Notebook1 beserta panah dependensi |
| 4.3 Riwayat run | Ingestion, observabilitas (15, 10) | ADF Studio, Monitor, Trigger runs, filter usgs_daily | Empat status Succeeded dan satu Failed, lengkap dengan tanggal |
| 4.4 Struktur lake | Ingestion dan storage (15) | Portal, storage cloudearthquake, Containers, datalake | Folder bronze, silver, gold, models beserta beberapa berkas di dalamnya |
| 4.5 Query Parquet | Query dan transformasi (10) | Synapse Studio, Notebook, sel Spark SQL | Perintah SELECT ke gold/earthquake_features atau gold/eval/predictions dan tabel hasilnya |
| 4.6 Model dan metrik | Machine learning (10) | Portal storage, models/earthquake-gap/v3, dan berkas metrics.json, atau sel notebook yang mencetak metrics | Nama model, versi v3, berkas model.pkl, isi metrics.json |
| 4.7 Endpoint inferensi | Machine learning, API (10) | Alamat Container App, /docs atau terminal | Balasan /model (versi dan target) dan /predict (JSON prediksi) |
| 4.8 Dashboard | Visualisasi dan BI (5) | localhost:3000 | Tab Ringkasan dan tab Peta Risiko; tambahkan tab lain di lampiran |
| 4.9 Keamanan, alert, biaya | Keamanan (10), observabilitas dan biaya (10) | Portal storage, Access control (IAM); portal alert adf-pipeline-failure; Cost Management, Cost analysis | Peran Storage Blob Data Reader, status alert, grafik biaya bulanan |

## Tangkapan tambahan yang menaikkan nilai

- Spark pool `sparkearthquake`: halaman Configuration yang menunjukkan autoscale 3–5 node dan auto-pause 5 menit, untuk aspek biaya.
- Key Vault `kv-earthquake-l0224036`: daftar secret tanpa menampilkan nilainya, untuk aspek keamanan.
- Log Analytics `law-earthquake`: query `AzureDiagnostics` yang menampilkan log pipeline, untuk aspek observabilitas.
- Container App revision: menampilkan image v6, 0,5 vCPU, 1 GiB, dan skala 0–1, untuk aspek biaya dan operasi.
- Dashboard tab Prediksi vs Aktual dan Peringkat: memperkuat aspek visualisasi bila ditempatkan di lampiran.
- Semua tab dashboard dalam satu tangkapan panjang (full page) dapat dipakai sebagai lampiran.

## Urutan penempatan di laporan

1. Bab 4.1 paragraf Resource group → Gambar 4.1.
2. Bab 4.1 paragraf Pipeline → Gambar 4.2.
3. Bab 4.1 paragraf Eksekusi harian → Gambar 4.3.
4. Bab 4.1 paragraf Penyimpanan berlapis → Gambar 4.4.
5. Bab 4.1 paragraf Query dan transformasi → Gambar 4.5.
6. Bab 4.1 paragraf Model dan evaluasi → Gambar 4.6.
7. Bab 4.1 paragraf Layanan inferensi → Gambar 4.7.
8. Bab 4.1 paragraf Dashboard → Gambar 4.8.
9. Bab 4.1 paragraf Keamanan, pemantauan, biaya → Gambar 4.9.

## Catatan penilaian

Rubrik Final Project memberi bobot terbesar pada desain arsitektur (20) serta ingestion dan storage (15). Karena itu Gambar 4.1 sampai 4.4 wajib ada dan harus menampilkan nama resource yang nyata, bukan diagram ulang. Aspek streaming (10) tidak dapat dipenuhi karena sistem hanya batch harian; ini sudah dinyatakan terbuka pada Tabel 4.5 dan Bab V.

Bukti Tugas Individu 4 (ML lengkap API inference atau dashboard terintegrasi) terpenuhi lewat kombinasi Gambar 4.6, 4.7, dan 4.8.

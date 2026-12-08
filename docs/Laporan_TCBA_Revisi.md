# SISTEM PREDIKSI WAKTU GEMPA SUSULAN BERBASIS CLOUD COMPUTING PADA MICROSOFT AZURE

**Disusun oleh:**
L0224018 Fathul Fajar Nur Ikshan
L0224036 Nadhifa Sakha Tri Yasmin
L0224039 Zaki Elias Al Haqqani Kudus
L0224040 Adrian Farrel Aziz Yatyoga

Fakultas Teknologi Informasi dan Sains Data
Program Studi Sains Data
Universitas Sebelas Maret
2026

---

## ABSTRAK

Penelitian ini membangun pipeline data dan model machine learning end-to-end di Microsoft Azure untuk memperkirakan waktu terjadinya gempa susulan berkekuatan M≥4 pada horizon tiga hari. Katalog USGS diambil setiap hari melalui Azure Data Factory, disimpan pada Azure Data Lake Storage Gen2 dengan arsitektur medallion, diolah menggunakan Apache Spark pada Azure Synapse, lalu dipakai untuk melatih model LightGBM regresi. Model earthquake-gap v3 dievaluasi pada 344 kejadian periode 1–30 November 2026 dan menghasilkan MAE 0,643 hari, RMSE 0,778 hari, serta bias +0,488 hari, yang berarti model cenderung memprediksi waktu tunggu lebih panjang daripada kenyataan. Pembandingan dengan dua baseline konstan menunjukkan bahwa model belum unggul pada MAE (0,643 berbanding 0,508 untuk baseline rata-rata dan 0,393 untuk baseline median), meskipun memiliki korelasi peringkat 0,517. Hasil ini dilaporkan sebagai temuan, bukan klaim keberhasilan. Dashboard Next.js membaca langsung hasil evaluasi dari Gold Layer dan menyajikan lima tampilan: ringkasan, peta risiko, prediksi versus aktual, peringkat, serta model dan operasi. Seluruh sistem berjalan pada satu langganan Azure for Students dengan biaya kumulatif sekitar US$33.

**Kata kunci:** gempa susulan, Azure Data Factory, medallion architecture, LightGBM, Next.js, MLOps

---

## DAFTAR TABEL

Tabel 3.1 Kelompok komponen arsitektur sistem

Tabel 3.2 Langkah alur data end-to-end

Tabel 3.3 Karakteristik data

Tabel 3.4 Konfigurasi dan parameter sistem

Tabel 3.5 Skenario pengujian dan kriteria lulus

Tabel 4.1 Riwayat eksekusi pipeline

Tabel 4.2 Jumlah objek tiap lapisan

Tabel 4.3 Metrik evaluasi model

Tabel 4.4 Perbandingan model dengan baseline

Tabel 4.5 Kesesuaian hasil dengan rubrik proyek

## DAFTAR GAMBAR

Gambar 3.1 Arsitektur sistem prediksi gempa susulan pada Microsoft Azure

Gambar 4.1 Resource group dan layanan Azure yang dipakai

Gambar 4.2 Pipeline pl_ingest_usgs pada Azure Data Factory

Gambar 4.3 Riwayat run trigger usgs_daily

Gambar 4.4 Struktur folder Bronze, Silver, dan Gold

Gambar 4.5 Query Parquet Gold Layer pada Spark

Gambar 4.6 Artefak model dan metrik evaluasi

Gambar 4.7 Pengujian endpoint inferensi

Gambar 4.8 Dashboard Next.js lima tab

Gambar 4.9 Kontrol akses, alert, dan biaya

---

## BAB I PENDAHULUAN

### 1.1 Latar Belakang

Indonesia berada pada pertemuan beberapa lempeng tektonik dan memiliki banyak sesar aktif, sehingga aktivitas gempa menjadi bagian tetap dari risiko bencana nasional. Gempa utama sering diikuti rangkaian gempa susulan yang dapat berlangsung berhari-hari hingga berbulan-bulan. Gempa Lombok 2018 menewaskan 460 orang pada hari kesepuluh dan membuat 417.529 orang mengungsi, sementara jumlah kerusakan masih bertambah ketika pendataan berlangsung (BNPB, 2018). Beban tanggap darurat karena itu tidak berhenti setelah guncangan utama, dan informasi kapan aktivitas susulan mereda menjadi penting bagi pengambilan keputusan.

Salah satu besaran yang dapat dipelajari dari katalog seismik adalah waktu tunggu menuju gempa susulan berikutnya pada suatu sel wilayah. Besaran ini berbeda dari prediksi gempa secara umum: unitnya jelas (hari), horizonnya dapat ditetapkan (tiga hari), dan ambang kejadiannya dapat dipilih (M≥4). Dengan batas yang tegas, persoalan berubah menjadi tugas regresi yang dapat diukur secara jujur, bukan ramalan yang tidak dapat diuji.

Katalog USGS menyediakan data kejadian global dengan atribut waktu, koordinat, kedalaman, dan magnitudo yang konsisten sejak lama. Data tersebut tersedia terbuka melalui FDSN event web service sehingga dapat diambil ulang dengan parameter yang sama. Namun data mentah belum siap dilatih: perlu deduplikasi, penyaringan jenis kejadian, pembentukan sel grid, serta agregasi fitur seismik dalam jendela bergulir.

Pengolahan data sebesar ratusan ribu baris secara berkala menuntut infrastruktur yang mampu mengambil, menyimpan, dan memproses data tanpa langkah manual. Arsitektur lakehouse memungkinkan penyimpanan data dan beban analitik serta machine learning berada pada satu tempat (Armbrust et al., 2021). Pada proyek ini Microsoft Azure dipakai sebagai platform tunggal: Azure Data Factory untuk orkestrasi, Azure Data Lake Storage Gen2 untuk penyimpanan berlapis, Apache Spark pada Azure Synapse untuk transformasi dan pelatihan, Container Apps untuk layanan inferensi, serta dashboard Next.js untuk penyajian hasil.

### 1.2 Urgensi

Prakiraan gempa susulan yang dipakai lembaga resmi umumnya masih memakai model statistik sederhana dari dasawarsa 1980-an karena cepat, terkalibrasi, dan mudah dipertanggungjawabkan (Hardebeck dkk., 2024). Model tersebut dihitung ulang setiap kali ada gempa signifikan, dan hasilnya harus tersedia dalam hitungan menit sampai jam. Kebutuhan kecepatan itu hanya dapat dipenuhi bila data, model, dan penyajiannya terhubung otomatis.

Di sisi lain, pemanfaatan machine learning untuk data seismik berkembang cepat, tetapi keluaran penelitian umumnya berupa model terlatih atau peta, bukan sistem yang mengambil data, melatih ulang, dan menyajikan hasil secara berkala (DeVries dkk., 2018; Mousavi dan Beroza, 2023). Kesenjangan antara model dan sistem operasional inilah yang membuat topik ini penting untuk diselesaikan pada tingkat implementasi, bukan hanya pada tingkat algoritma.

### 1.3 Gap Penelitian

Tiga alur penelitian yang ada belum bertemu. Alur pertama, prakiraan statistik berbasis laju peluruhan gempa, sudah operasional tetapi menuntut estimasi parameter yang berat dan rawan tidak stabil pada katalog pendek. Alur kedua, machine learning, mencapai akurasi menjanjikan pada data uji tetapi belum dirangkai menjadi layanan yang berjalan berkala. Alur ketiga, infrastruktur data dan MLOps, menyediakan komponen pengambilan data, penyimpanan, dan otomatisasi, tetapi jarang diterapkan pada prakiraan gempa susulan (Armbrust dkk., 2020; Kreuzberger dkk., 2023).

Gap yang diisi penelitian ini bersifat integratif: merangkai ketiga alur menjadi satu pipeline otomatis di Microsoft Azure, dari pengambilan data harian sampai dashboard evaluasi, dengan biaya yang terdokumentasi. Selain itu, penelitian ini secara eksplisit melaporkan hasil pembandingan terhadap baseline, termasuk ketika hasilnya tidak lebih baik, agar klaim yang diajukan dapat diverifikasi.

### 1.4 Rumusan Masalah

1. **RQ1:** Bagaimana merancang pipeline otomatis di Microsoft Azure yang mengambil katalog gempa USGS, membersihkannya, dan membentuk fitur agregat per sel grid sehingga dataset siap latih dapat dibangun ulang tanpa langkah manual?
2. **RQ2:** Seberapa baik model machine learning berbasis gradien boosting memprediksi waktu tunggu gempa susulan berikutnya, dan bagaimana kinerjanya dibandingkan baseline statistik sederhana pada data yang sama?
3. **RQ3:** Bagaimana merancang retraining berkala, layanan inferensi JSON, dan dashboard sehingga sistem berjalan dengan biaya di bawah kredit Azure yang tersedia?

### 1.5 Tujuan

1. Membangun pipeline data end-to-end dengan arsitektur medallion yang menghasilkan fitur seismik per sel grid satu derajat, dengan jendela bergulir 7, 30, dan 90 hari.
2. Melatih model regresi waktu tunggu gempa susulan, mengevaluasinya dengan MAE, RMSE, bias, dan P90 error, lalu membandingkannya dengan baseline pada dataset yang sama.
3. Mengimplementasikan retraining berkala, layanan inferensi JSON, dan dashboard Next.js yang membaca Gold Layer secara langsung, serta mengevaluasi biaya Azure selama proyek.

### 1.6 Manfaat

- Menyediakan contoh sistem cloud end-to-end yang dapat direproduksi untuk analisis aktivitas seismik.
- Menunjukkan penerapan medallion architecture, Parquet, dan Spark pada data katalog nyata.
- Memberikan gambaran biaya realistis untuk prototipe akademik pada langganan Azure for Students.
- Menyediakan dashboard evaluasi yang memisahkan hasil model dari analisis data mentah.

### 1.7 Batasan

- Data berasal dari USGS Earthquake Catalog dengan atribut waktu, koordinat, kedalaman, dan magnitudo.
- Target prediksi adalah waktu tunggu (hari) menuju kejadian M≥4 berikutnya dalam horizon tiga hari, bukan prediksi pasti lokasi dan waktu gempa.
- Unit analisis adalah sel grid satu derajat lintang kali satu derajat bujur.
- Ingestion berjalan sebagai batch harian setiap 24 jam dengan trigger tumbling window.
- Retraining dan evaluasi dijalankan melalui pipeline Azure Data Factory yang sama dengan ingestion.
- Perbandingan dilakukan terhadap baseline pada dataset proyek ini, bukan terhadap angka publikasi lain dengan data dan pembagian berbeda.

---

## BAB II TINJAUAN PUSTAKA

### 2.1 Gempa Bumi dan Gempa Susulan

Gempa bumi adalah pelepasan energi pada sumber seismik yang tercatat sebagai kejadian dengan parameter waktu, lokasi, kedalaman, dan magnitudo. Dalam satu rangkaian, istilah gempa utama dan gempa susulan menggambarkan keterkaitan sejumlah kejadian, tetapi hubungan itu tidak dapat ditentukan hanya dari urutan waktu. Diperlukan definisi klaster secara temporal-spasial serta pertimbangan kualitas katalog (Anyfadi et al., 2023).

Keluaran prakiraan pascagempa dapat berbeda-beda: klasifikasi jenis rangkaian, magnitudo susulan terbesar, peluang susulan kuat, atau laju kejadian pada suatu wilayah. Liu et al. (2023) memprakirakan jenis rangkaian dan magnitudo susulan terbesar, sedangkan Anyfadi et al. (2023) mengklasifikasikan kemungkinan kejadian kuat berikutnya. Perbedaan itu menegaskan bahwa istilah "prediksi gempa susulan" harus diterjemahkan menjadi variabel target yang spesifik sebelum model diuji.

### 2.2 Baseline Statistik untuk Evaluasi

Evaluasi model regresi membutuhkan pembanding yang dapat dihitung pada data yang sama. Bentuk paling sederhana adalah prediktor konstan: setiap baris diprediksi dengan rata-rata atau median nilai target pada data latih. Prediktor ini tidak memakai informasi spasial maupun temporal, sehingga menjadi batas bawah yang wajib dilampaui bila model dianggap bermanfaat.

Baseline berikutnya memakai informasi lokal, misalnya rata-rata bergerak waktu tunggu pada sel grid yang sama. Pembanding seperti ini menguji apakah model benar-benar menambah informasi di luar pola historis sederhana. Pada penelitian ini kedua bentuk baseline dipakai: baseline konstan untuk mengukur apakah model melampaui prediktor tanpa fitur, dan baseline rata-rata bergerak sebagai rencana pengembangan.

Baseline menentukan cara membaca metrik. Tanpa baseline, MAE 0,643 hari tidak dapat dikatakan baik atau buruk. Dengan baseline, angka itu memiliki makna relatif dan dapat dipakai menilai apakah kompleksitas model sepadan dengan hasilnya.

### 2.3 Cloud Computing dan Microsoft Azure

Cloud computing menyediakan sumber daya komputasi dan penyimpanan melalui jaringan secara elastis. Layanan terkelola memungkinkan pengolahan data besar tanpa membangun infrastruktur fisik. Microsoft Azure menyediakan layanan yang saling terhubung untuk orkestrasi, penyimpanan, pemrosesan, dan penyajian, sehingga satu proyek dapat dibangun dalam satu ekosistem.

### 2.4 Batch Ingestion dan Penjadwalan Harian

Batch ingestion mengambil data dalam jumlah tertentu pada interval waktu yang tetap. Pada katalog gempa, pendekatan ini cocok karena data historis dapat diambil ulang dengan parameter tanggal yang sama dan hasilnya dapat diverifikasi. Penjadwalan harian menjaga agar data baru masuk tanpa menambah beban berlebih pada endpoint sumber.

Setiap jendela ingestion harus idempoten: satu jendela menulis satu berkas pada jalur yang memuat tanggal, sehingga menjalankan ulang jendela yang sama tidak menggandakan data. Strategi ini menyederhanakan pemulihan kegagalan, karena cukup menjalankan ulang jendela yang gagal. Pemeriksaan duplikasi tetap dilakukan pada lapisan Silver sebagai pengaman akhir.

### 2.5 Azure Data Lake Storage Gen2 dan Medallion Architecture

Azure Data Lake Storage Gen2 mendukung hierarchical namespace sehingga data dapat disusun sebagai direktori pada penyimpanan objek. Medallion architecture membagi data menjadi Bronze (mentah), Silver (bersih dan terstandardisasi), dan Gold (siap analitik dan machine learning). Pemisahan ini menjaga keterlacakan dan memungkinkan lapisan hilir dibangun ulang.

### 2.6 Apache Spark, Parquet, dan Delta Lake

Apache Spark adalah framework pemrosesan terdistribusi dengan API DataFrame dan SQL. Parquet adalah format kolumnar yang efisien untuk pembacaan analitik. Delta Lake menambahkan transaksi ACID dan versi data di atas Parquet (Armbrust dkk., 2020). Kombinasi ketiganya memungkinkan pembentukan fitur berbasis waktu, seperti jendela bergulir 7, 30, dan 90 hari. Pada implementasi proyek ini, penyimpanan memakai Parquet, sedangkan Delta Lake belum diterapkan dan dicatat sebagai limitasi.

### 2.7 Machine Learning untuk Waktu Gempa Susulan

Model berbasis pohon yang di-boost, seperti LightGBM, cocok untuk data tabular dengan interaksi non-linear dan jumlah baris moderat. Pada konteks seismik, machine learning telah dipakai untuk memperkirakan kepadatan lokasi susulan (DeVries dkk., 2018) dan memperkirakan laju aktivitas dari pola spasial-temporal (Zlydenko dkk., 2023). Beroza et al. (2021) menegaskan bahwa hasil peramalan perlu diinterpretasi hati-hati.

Evaluasi pada tugas regresi memakai MAE dan RMSE untuk besaran error, bias untuk arah kesalahan sistematis, serta P90 error untuk menggambarkan ekor distribusi. Metrik kelengkapan seperti korelasi dipakai untuk melihat apakah model masih mampu mengurutkan risiko meskipun nilai absolutnya belum akurat.

### 2.8 Automated Retraining dan Model Versioning

Automated retraining adalah bagian dari MLOps yang mencakup pipeline data, pelatihan, deployment, dan pemantauan (Kreuzberger dkk., 2023). Setiap pelatihan menghasilkan artefak model dengan versi dan metrik, sehingga model yang dipakai dapat ditelusuri. Pada penelitian ini artefak disimpan pada folder `models/earthquake-gap/v3/model.pkl` di data lake, dan metrik evaluasi disimpan pada `gold/eval/metrics.json`.

### 2.9 Layanan Inferensi: Azure Functions dan Container Apps

Azure Functions menyediakan eksekusi serverless berbasis trigger HTTP dan mengembalikan JSON (Microsoft Learn, n.d.-b). Untuk beban yang membutuhkan kontrol runtime lebih besar, Azure Container Apps menjalankan kontainer dengan skala hingga nol. Pada proyek ini endpoint inferensi berjalan sebagai kontainer FastAPI pada Container Apps, dengan Function App pada paket Consumption tersedia sebagai alternatif.

### 2.10 Dashboard Modern: Next.js

Dashboard prediksi membutuhkan komponen peta, grafik interaktif, dan filter yang responsif. Next.js dengan React memungkinkan penyajian data server-side, komponen peta berbasis Leaflet, dan grafik berbasis Recharts dalam satu aplikasi. Berbeda dari Power BI yang memerlukan lisensi untuk publikasi, aplikasi Next.js dapat dijalankan lokal maupun dikontainerkan, sehingga biaya tambahan dapat ditekan pada prototipe akademik.

### 2.11 Keamanan, Monitoring, dan FinOps

Keamanan cloud mencakup RBAC, managed identity, dan penyimpanan rahasia pada Key Vault. Monitoring memakai Azure Monitor dan Log Analytics untuk mengumpulkan log pipeline dan memicu alert kegagalan. FinOps mencakup anggaran, pelabelan sumber daya, pemantauan biaya harian, dan penyesuaian ukuran sumber daya, misalnya auto-pause pada pool Spark.

### 2.12 Penelitian Terdahulu

Alur statistik diwakili Reasenberg dan Jones (1989) serta pengembangan mutakhir Spassiani dkk. (2023) untuk sistem Italia dan Sawazaki (2025) yang menggabungkan statistik nilai ekstrem dengan pendekatan Bayesian. Alur machine learning diwakili DeVries dkk. (2018), Mousavi dan Beroza (2023), serta Woollam dkk. (2022) melalui SeisBench. Alur infrastruktur diwakili Armbrust dkk. (2020) untuk Delta Lake, Kreuzberger dkk. (2023) untuk MLOps, dan Shafiei dkk. (2022) untuk layanan tanpa server.

Sintesisnya: prakiraan statistik sudah operasional tetapi kaku secara komputasi; machine learning menjanjikan tetapi belum menjadi sistem; infrastruktur cloud tersedia tetapi belum dipakai untuk prakiraan gempa susulan. Belum ada penelitian yang merangkai ketiganya menjadi satu pipeline otomatis di Microsoft Azure dengan biaya terdokumentasi. Penelitian ini mengisi celah tersebut, sekaligus melaporkan hasil pembandingan model terhadap baseline secara terbuka, termasuk bila model belum unggul.

---

## BAB III METODOLOGI DAN PERANCANGAN SISTEM

### 3.1 Arsitektur Sistem

Sistem tersusun atas empat kelompok komponen yang saling terhubung, seperti pada Tabel 3.1. Pembagian ini mengikuti alur kerja data: komponen ingestion menghasilkan berkas mentah, komponen penyimpanan menjaga riwayat tiap lapisan, komponen pemrosesan mengubah data menjadi fitur dan model, sedangkan komponen penyajian mengubah hasil model menjadi informasi yang dapat dibaca.

**Tabel 3.1 Kelompok komponen arsitektur sistem**

| Kelompok | Komponen | Fungsi |
|---|---|---|
| Ingestion | Azure Data Factory `adf-cloudearthquake`, pipeline `pl_ingest_usgs` | Mengambil CSV USGS harian dan memanggil notebook transformasi |
| Penyimpanan | Azure Data Lake Storage Gen2 `cloudearthquake` (container `datalake`, `synapsefs`) | Menyimpan Bronze, Silver, Gold, model, dan hasil evaluasi |
| Pemrosesan dan model | Azure Synapse `synapse-cloudearthquake`, Spark pool `sparkearthquake` | Membersihkan data, membentuk fitur, melatih dan mengevaluasi model |
| Penyajian | Container App `earthquake-api`, dashboard Next.js | Layanan inferensi JSON dan antarmuka evaluasi |

Komponen pendukung meliputi Azure Key Vault `kv-earthquake-l0224036` untuk rahasia, Log Analytics `law-earthquake` beserta metricalert `adf-pipeline-failure` untuk pemantauan, Azure Container Registry untuk image API, dan Azure Machine Learning workspace `ml-earthquake` yang terpasang pada resource group.

Beberapa keputusan desain diambil dengan mempertimbangkan biaya dan kebutuhan demonstrasi. Pertama, ingestion dipilih batch harian, bukan aliran kontinu, karena katalog USGS bersifat historis dan tidak menuntut latensi detik; pola ini menurunkan biaya dan menyederhanakan pemulihan. Kedua, Spark dipakai dengan pool kecil 3–5 node dan auto-pause lima menit agar biaya berhenti saat idle. Ketiga, layanan inferensi ditempatkan pada Container Apps dengan skala nol, bukan klaster permanen. Keempat, dashboard dibuat sebagai aplikasi Next.js yang membaca Parquet langsung, sehingga tidak memerlukan lisensi BI dan tidak menambah lapisan API yang harus dijaga.

Alur data berjalan dari USGS menuju Bronze, Silver, dan Gold, lalu bercabang ke pelatihan model dan ke dashboard. Dashboard tidak memanggil API: ia membaca langsung berkas Parquet hasil evaluasi pada `gold/eval`, sehingga angka yang ditampilkan identik dengan keluaran model, bukan hasil perhitungan ulang di sisi klien. Hubungan antarkomponen ditunjukkan pada Gambar 3.1.

![Arsitektur sistem prediksi gempa susulan pada Microsoft Azure](img/arsitektur_3_1.png)

*Gambar 3.1 Arsitektur sistem prediksi gempa susulan pada Microsoft Azure*

### 3.2 Alur dan Penjelasan Tiap Langkah

Tabel 3.2 merangkum delapan langkah utama. Setiap langkah dijelaskan setelah tabel agar masukan, proses, keluaran, dan cara verifikasinya jelas.

**Tabel 3.2 Langkah alur data end-to-end**

| Langkah | Input | Proses | Output |
|---|---|---|---|
| 1. Ingest | Endpoint FDSN USGS, parameter tanggal dan `minmagnitude=2.5` | Copy activity `CopyUsgsToBronze` mengunduh CSV | `bronze/usgs_batch/.../events.csv` |
| 2. Transformasi Silver | CSV Bronze | Notebook Synapse `Notebook_Silver_Gold_Recovered`: deduplikasi, penyaringan `type=earthquake`, standardisasi tipe | Tabel Silver Parquet |
| 3. Feature Gold | Silver | Agregasi per sel grid satu derajat, jendela 7/30/90 hari, perhitungan waktu tunggu | `gold/earthquake_features` |
| 4. Pelatihan | Gold features | LightGBM regresi, pembagian berbasis waktu, penyimpanan model | `models/earthquake-gap/v3/model.pkl` |
| 5. Evaluasi | Data uji 1–30 November 2026 | Perhitungan prediksi, gap, ringkasan residual, metrik agregat | `gold/eval/predictions`, `gold/eval/residual_summary`, `gold/eval/metrics.json` |
| 6. Inferensi | Fitur terkini | Endpoint HTTP mengembalikan JSON | `POST /predict` pada Container App |
| 7. Penyajian | Parquet `gold/eval` | Dashboard Next.js membaca melalui SAS atau managed identity | Lima tab dashboard |
| 8. Retraining | Trigger harian | Pipeline yang sama dijalankan ulang, model dan metrik diperbarui | Versi model dan metrik terbaru |

**Langkah 1 — Pengambilan data harian.** Trigger tumbling window `usgs_daily` berjalan setiap 24 jam, mulai 7 Desember 2026 sampai 7 Desember 2027. Setiap jendela memanggil pipeline `pl_ingest_usgs` dengan parameter tanggal awal dan akhir jendela. Aktivitas `CopyUsgsToBronze` membentuk URL permintaan `format=csv`, `starttime`, `endtime`, dan `minmagnitude=2.5`, lalu menulis hasilnya ke `bronze/usgs_batch/year=<tahun>/dt=<tanggal>/events.csv`. Satu jendela menghasilkan satu berkas tetap, sehingga menjalankan ulang jendela yang sama tidak menimpa data jendela lain. Keberhasilan langkah ini diverifikasi dari status run trigger dan keberadaan berkas pada folder tanggal terkait.

**Langkah 2 — Pembersihan di lapisan Silver.** Notebook `Notebook_Silver_Gold_Recovered` dijalankan oleh aktivitas `Notebook1`, yang hanya berjalan bila `CopyUsgsToBronze` berhasil. Notebook membaca seluruh berkas Bronze, menyamakan tipe kolom waktu dan angka, lalu melakukan tiga perlakuan: membuang baris dengan `id` ganda dengan memilih rekaman `updated` terbaru, menyaring baris yang `type`-nya bukan earthquake, dan membakukan nama kolom agar konsisten antara berkas lama dan baru. Hasilnya ditulis sebagai Parquet pada lapisan Silver, satu baris untuk satu gempa unik.

**Langkah 3 — Pembentukan fitur di lapisan Gold.** Masih dalam notebook yang sama, data Silver dipetakan ke sel grid satu derajat menggunakan `floor(latitude)` dan `floor(longitude)`. Untuk setiap sel dan setiap tanggal, sistem menghitung agregat jendela 7, 30, dan 90 hari: jumlah kejadian, statistik magnitudo, statistik kedalaman, dan akumulasi energi. Label dibentuk dari selisih waktu menuju kejadian M≥4 berikutnya pada sel yang sama; bila kejadian berikutnya berada di luar horizon tiga hari, baris tersebut ditandai tidak memiliki target dalam horizon. Keluaran langkah ini adalah tabel `gold/earthquake_features` yang siap dipakai pelatihan.

**Langkah 4 — Pelatihan model.** Data Gold dibagi berdasarkan waktu, bukan acak, agar data uji selalu berasal dari periode setelah data latih. Model LightGBM regresi dilatih dengan 16 fitur seismik untuk memprediksi waktu tunggu dalam satuan hari. Artefak model disimpan pada `models/earthquake-gap/v3/model.pkl`, sedangkan versi model dicatat pada nama folder sehingga model lama tidak tertimpa.

**Langkah 5 — Evaluasi.** Model yang tersimpan dijalankan pada periode uji 1–30 November 2026, menghasilkan 344 baris prediksi. Setiap baris memuat `grid_id`, `event_time`, `actual_days`, `prediction`, `gap`, dan `abs_gap`. Dari baris tersebut dihitung metrik agregat (MAE, RMSE, bias, P90) dan ringkasan per bin prediksi. Keluaran disimpan pada `gold/eval`, sehingga dashboard dan laporan memakai angka yang sama.

**Langkah 6 — Inferensi.** Model aktif dimuat oleh layanan FastAPI pada Container App `earthquake-api`. Layanan menyediakan `GET /health` untuk pemeriksaan hidup, `GET /model` untuk informasi versi dan target, serta `POST /predict` yang menerima fitur dan mengembalikan JSON berisi prediksi, versi model, dan waktu pembuatan. Kontainer berjalan pada 0,5 vCPU dan 1 GiB dengan skala 0–1, sehingga tidak menagih saat tidak ada permintaan.

**Langkah 7 — Penyajian.** Dashboard Next.js membaca Parquet `gold/eval` melalui SDK Azure Blob dengan autentikasi SAS atau `DefaultAzureCredential`. Data diolah di sisi server: agregasi per grid, perhitungan kuadran risiko, dan penyusunan deret harian. Lima tab menampilkan ringkasan, peta risiko, perbandingan prediksi dan aktual, peringkat, serta informasi model dan operasi.

**Langkah 8 — Retraining.** Pipeline yang sama dijalankan ulang setiap hari. Karena langkah pelatihan berada pada rangkaian notebook yang dipanggil pipeline, setiap run menghasilkan model dan metrik yang diperbarui. Versi baru disimpan berdampingan dengan versi lama, sehingga perbandingan antarversi tetap mungkin dilakukan.

### 3.3 Data

Sumber data adalah USGS Earthquake Catalog melalui endpoint `https://earthquake.usgs.gov/fdsnws/event/1/query` dengan format CSV, tanpa API key. Setiap berkas memuat 22 kolom, antara lain `time`, `latitude`, `longitude`, `depth`, `mag`, `magType`, `id`, `updated`, `place`, `type`, `status`, `locationSource`, dan `magSource`.

**Tabel 3.3 Karakteristik data**

| Aspek | Nilai |
|---|---|
| Periode historis | 11 Juni 2016 sampai 1 November 2026 (3.795 hari) |
| Cakupan | Global; lintang -84,49 sampai 87,39; bujur -179,99 sampai 179,99 |
| Magnitudo | 0,7 sampai 8,8; filter permintaan minimal 2,5 |
| Volume awal | Sekitar 300 ribu baris; 297.607 di antaranya bertipe earthquake |
| Objek Bronze | 5.002 objek per 8 Desember 2026 dan bertambah setiap run harian |
| Unit analisis | Sel grid `floor(lat)` x `floor(lon)`, sekitar 111 km di khatulistiwa |
| Data evaluasi | 344 baris, 1–30 November 2026 |

Pembersihan menyaring kejadian non-gempa (mining explosion, ice quake) serta memilih rekaman terbaru berdasarkan kolom `updated` bila satu `id` muncul lebih dari sekali. Nilai anomali tetap disimpan di Bronze agar jejak mentah tidak hilang.

### 3.4 Metode

Model yang dipakai adalah LightGBM regresi dengan target waktu tunggu menuju gempa M≥4 berikutnya dalam horizon tiga hari. Fitur dibentuk dari agregasi seismik per sel grid pada jendela 7, 30, dan 90 hari, mencakup jumlah kejadian, statistik magnitudo, statistik kedalaman, dan akumulasi energi. Pembagian data dilakukan berdasarkan waktu agar tidak terjadi kebocoran informasi dari masa depan.

Evaluasi memakai MAE, RMSE, bias, dan P90 error absolut. Sebagai pembanding dihitung dua baseline konstan pada data evaluasi yang sama: prediktor rata-rata dan prediktor median data latih. Baseline ini dipilih karena sederhana, dapat dihitung ulang, dan menjadi syarat minimal sebelum model dianggap bermanfaat. Baseline berbasis rata-rata bergerak per sel grid direncanakan sebagai pengembangan berikutnya.

### 3.5 Konfigurasi dan Parameter

**Tabel 3.4 Konfigurasi dan parameter sistem**

| Komponen | Parameter | Nilai |
|---|---|---|
| ADF trigger | Tipe, frekuensi, interval | Tumbling window, 24 jam |
| ADF trigger | Mulai dan berakhir | 7 Des 2026, 7 Des 2027 |
| Copy activity | Timeout, retry | 1 jam, 2 percobaan |
| Synapse Spark | Node, autoscale, auto-pause | Small, 3–5 node, 5 menit |
| Spark | Versi | 3.5 |
| Storage | SKU, redundansi, HNS | Standard_LRS, StorageV2, HNS aktif |
| Target model | Ambang, horizon | M≥4, 3 hari |
| Model | Algoritma, versi, jumlah fitur | LightGBM, v3, 16 fitur |
| Container App | CPU, memori, skala | 0,5 vCPU, 1 GiB, 0–1 replika |
| Dashboard | Ambang risiko kuadran | 1,0 hari |
| Evaluasi | Periode | 1–30 November 2026 |

### 3.6 Skenario Pengujian

Pengujian disusun agar setiap komponen memiliki kriteria lulus yang dapat diperiksa dari portal atau berkas hasil.

**Tabel 3.5 Skenario pengujian dan kriteria lulus**

| Komponen | Skenario | Kriteria lulus |
|---|---|---|
| Trigger dan pipeline | Menunggu jadwal harian atau menjalankan pipeline manual | Status run Succeeded; berkas Bronze baru muncul pada folder tanggal |
| Notebook Silver | Menjalankan notebook setelah ingest | Tidak ada duplikat `id`; hanya `type=earthquake` yang tersisa |
| Gold features | Menjalankan notebook feature | Tabel Gold bertambah; kolom target dan fitur lengkap |
| Model | Melatih ulang dari Gold | Artefak `model.pkl` dan `metrics.json` diperbarui |
| API | Memanggil `/health`, `/model`, `/predict` | Balasan 200 dengan JSON valid |
| Dashboard | Membuka lima tab dengan data asli | Semua tab tampil tanpa error; angka sama dengan `metrics.json` |
| Keamanan | Mengakses blob tanpa izin | Ditolak; akses hanya berhasil dengan peran yang benar |

---

## BAB IV HASIL DAN PEMBAHASAN

### 4.1 Penyajian Hasil

**Resource group.** Seluruh komponen berada pada satu resource group `Project-Cloud-Kelompok2` di region East Asia. Layanan yang aktif meliputi storage `cloudearthquake`, Data Factory `adf-cloudearthquake`, Synapse `synapse-cloudearthquake` dengan pool `sparkearthquake`, Container App `earthquake-api`, Container Registry, Key Vault, Log Analytics, serta metricalert kegagalan pipeline. Susunan ini ditunjukkan pada Gambar 4.1.

*Gambar 4.1 Resource group dan layanan Azure yang dipakai (screenshot: portal Azure, Resource groups, Project-Cloud-Kelompok2, daftar resource)*

**Pipeline.** Pipeline `pl_ingest_usgs` berisi dua aktivitas berurutan: `CopyUsgsToBronze` dan `Notebook1` yang memanggil notebook Synapse. Ketergantungan dibuat eksplisit, sehingga notebook tidak berjalan bila penyalinan gagal. Tampilan pipeline ditunjukkan pada Gambar 4.2.

*Gambar 4.2 Pipeline pl_ingest_usgs pada Azure Data Factory (screenshot: ADF Studio, Author, pipeline pl_ingest_usgs, kanvas dengan dua aktivitas dan panah dependensi)*

**Eksekusi harian.** Trigger `usgs_daily` aktif sejak 7 Desember 2026. Lima run tercatat pada 4–8 Desember 2026: empat berhasil dan satu gagal, seperti pada Tabel 4.1. Kegagalan pada 8 Desember 2026 belum dianalisis dan dicatat sebagai pekerjaan lanjutan.

**Tabel 4.1 Riwayat eksekusi pipeline**

| Tanggal run | Status | Keterangan |
|---|---|---|
| 4 Des 2026 | Succeeded | Ingest dan transformasi selesai |
| 5 Des 2026 | Succeeded | Ingest dan transformasi selesai |
| 6 Des 2026 | Succeeded | Ingest dan transformasi selesai |
| 7 Des 2026 | Succeeded | Ingest dan transformasi selesai |
| 8 Des 2026 | Failed | Perlu investigasi log aktivitas |

*Gambar 4.3 Riwayat run trigger usgs_daily (screenshot: ADF Studio, Monitor, Trigger runs, filter usgs_daily, tampilkan kolom status dan waktu)*

**Penyimpanan berlapis.** Container `datalake` memuat lapisan `bronze`, `silver`, `gold`, `models`, `inference`, dan `scripts`; container `synapsefs` dipakai Spark untuk berkas sementara. Jumlah objek tiap lapisan disajikan pada Tabel 4.2. Struktur folder ditunjukkan pada Gambar 4.4.

**Tabel 4.2 Jumlah objek tiap lapisan**

| Lapisan | Jumlah objek | Isi utama |
|---|---|---|
| Bronze | 5.002 | Berkas CSV per jendela harian |
| Silver | 30 | Tabel Parquet hasil pembersihan |
| Gold | 33 | Fitur, hasil evaluasi, dan cadangan bertanggal |

*Gambar 4.4 Struktur folder Bronze, Silver, dan Gold (screenshot: portal Azure, storage cloudearthquake, container datalake, tampilan direktori)*

**Query dan transformasi.** Notebook membaca Bronze dengan Spark DataFrame, menulis Silver dan Gold sebagai Parquet, lalu menghitung agregat jendela dengan fungsi jendela Spark. Query terhadap Gold dapat dijalankan langsung dengan Spark SQL, misalnya menghitung rata-rata `gap` per tanggal atau jumlah baris per sel grid. Contoh hasil query ditunjukkan pada Gambar 4.5.

*Gambar 4.5 Query Parquet Gold Layer pada Spark (screenshot: notebook Synapse, sel Spark SQL yang menampilkan beberapa baris gold/earthquake_features dan gold/eval/predictions)*

**Model dan evaluasi.** Model `earthquake-gap` v3 tersimpan pada `models/earthquake-gap/v3/model.pkl` bersama metrik pada `gold/eval/metrics.json`. Evaluasi dilakukan pada 344 kejadian periode 1–30 November 2026 dengan hasil seperti Tabel 4.3.

**Tabel 4.3 Metrik evaluasi model**

| Metrik | Nilai |
|---|---|
| Jumlah baris evaluasi | 344 |
| MAE | 0,643 hari |
| RMSE | 0,778 hari |
| Bias | +0,488 hari |
| P90 error absolut | 1,306 hari |
| Rata-rata aktual | 0,403 hari |
| Rata-rata prediksi | 0,891 hari |
| Korelasi prediksi dan aktual | 0,517 |

*Gambar 4.6 Artefak model dan metrik evaluasi (screenshot: isi folder models/earthquake-gap/v3 dan berkas metrics.json di portal atau notebook)*

**Layanan inferensi.** Container App `earthquake-api` berjalan dari image versi v6 pada 0,5 vCPU dan 1 GiB, dengan skala 0–1 replika. Endpoint `GET /health`, `GET /model`, dan `POST /predict` diuji dan mengembalikan JSON. Bukti pengujian ditunjukkan pada Gambar 4.7.

*Gambar 4.7 Pengujian endpoint inferensi (screenshot: Swagger /docs atau terminal dengan curl ke /model dan /predict beserta balasan JSON)*

**Dashboard.** Aplikasi Next.js menyajikan lima tab: Ringkasan, Peta Risiko, Prediksi vs Aktual, Peringkat, serta Model dan Operasi. Tampilan dashboard ditunjukkan pada Gambar 4.8.

*Gambar 4.8 Dashboard Next.js lima tab (screenshot: halaman utama dan tab Peta Risiko, resolusi desktop)*

**Keamanan, pemantauan, dan biaya.** Akses data memakai RBAC: peran Storage Blob Data Reader untuk pembacaan Gold, peran kontributor untuk layanan yang menulis, dan SAS berbatas baca serta list untuk dashboard. Pemantauan memakai Log Analytics `law-earthquake` dengan metricalert `adf-pipeline-failure`. Biaya diperkirakan US$33 untuk November sampai Desember 2026, masih di bawah batas US$80. Bukti ditunjukkan pada Gambar 4.9.

*Gambar 4.9 Kontrol akses, alert, dan biaya (screenshot: IAM storage account, metricalert adf-pipeline-failure, dan grafik Cost Management bulanan)*

### 4.2 Penjelasan RQ Terjawab

**RQ1 — Pipeline otomatis.** Terjawab. Pipeline `pl_ingest_usgs` menjalankan penyalinan data USGS dan transformasi Silver serta Gold secara berurutan, dipicu trigger harian yang aktif. Empat run berhasil pada 4–7 Desember 2026 menunjukkan bahwa dataset dapat dibangun ulang tanpa langkah manual. Bukti pendukung berupa riwayat run (Gambar 4.3), struktur folder tiap lapisan (Gambar 4.4), dan jumlah objek pada Tabel 4.2.

**RQ2 — Kinerja model terhadap baseline.** Terjawab, dengan hasil yang tidak seluruhnya menguntungkan model. Pada 344 baris evaluasi, MAE model 0,643 hari. Dua baseline konstan pada data yang sama menghasilkan MAE lebih rendah, seperti pada Tabel 4.4.

**Tabel 4.4 Perbandingan model dengan baseline**

| Model | MAE (hari) | RMSE (hari) | Bias (hari) |
|---|---|---|---|
| LightGBM earthquake-gap v3 | 0,643 | 0,778 | +0,488 |
| Baseline rata-rata | 0,508 | tidak dihitung | tidak dihitung |
| Baseline median | 0,393 | tidak dihitung | tidak dihitung |

Model belum mengungguli baseline pada MAE, tetapi memiliki korelasi peringkat 0,517 yang berarti prediksi relatif masih mengandung informasi. Klaim yang dapat diajukan adalah model mampu memberi urutan risiko, bukan model yang lebih akurat daripada baseline.

**RQ3 — Otomasi, layanan, dan biaya.** Terjawab sebagian. Retraining berjalan melalui pipeline harian yang sama, model dan metrik tersimpan dengan versi, endpoint inferensi aktif, dan dashboard tersedia. Biaya kumulatif sekitar US$33 pada satu langganan berada di bawah batas US$80. Yang belum selesai adalah deployment dashboard ke cloud; versi saat ini dijalankan lokal.

### 4.3 Analisis Hasil dan Insight

**Model terlalu sering memprediksi waktu tunggu panjang.** Bias +0,488 hari konsisten dengan rata-rata prediksi 0,891 hari yang lebih dari dua kali rata-rata aktual 0,403 hari. Pada ambang risiko satu hari, hanya 50,6 persen prediksi yang tergolong cepat, padahal 83,4 persen kejadian aktual terjadi dalam satu hari. Akibatnya, 118 dari 344 kejadian cepat (34 persen) masuk kategori critical miss, sedangkan false alarm hanya 5 kejadian. Sistem lebih banyak meleset karena terlambat memberi peringatan, bukan karena terlalu sering memberi peringatan.

**Distribusi target sangat miring.** Median waktu tunggu hanya 0,047 hari, sementara nilai maksimum mendekati tiga hari. Distribusi seperti ini menjelaskan mengapa prediktor konstan mendekati nol memiliki MAE rendah: mayoritas kejadian memang berlangsung sangat cepat. Pelatihan dengan fungsi objektif kuadrat pada distribusi miring mendorong model ke nilai tengah yang terlalu tinggi. Alternatif yang wajar adalah transformasi target, pembobotan, atau pemodelan kuantil.

**Error membesar pada prediksi panjang.** Ringkasan residual menunjukkan MAE 0,285 hari pada bin prediksi di bawah 0,5 hari, lalu meningkat menjadi 0,906 hari pada bin 1,0–1,5 hari dan 0,902 hari pada bin 1,5–2,0 hari. Artinya, ketika model memprediksi waktu tunggu panjang, ketidakpastiannya jauh lebih besar. Untuk keperluan operasional, prediksi panjang sebaiknya disajikan sebagai rentang, bukan angka tunggal.

**Implikasi operasional.** Karena kesalahan dominan berupa critical miss, ambang risiko sebaiknya diturunkan atau dikalibrasi ulang agar lebih sensitif. Biaya kesalahan juga tidak simetris: terlambat memberi peringatan lebih berbahaya daripada peringatan berlebih. Kalibrasi berbasis biaya ini belum dilakukan dan menjadi pekerjaan lanjutan yang jelas.

**Nilai integrasi.** Terlepas dari performa model, pipeline terbukti mampu menyegarkan data dan metrik setiap hari dengan biaya rendah. Nilai utama proyek terletak pada kemampuan menyajikan hasil evaluasi terbaru secara otomatis, sehingga perbaikan model dapat diukur pada data yang benar-benar baru.

**Kesesuaian dengan rubrik proyek.** Peta pemenuhan aspek penilaian proyek disajikan pada Tabel 4.5.

**Tabel 4.5 Kesesuaian hasil dengan rubrik proyek**

| Aspek rubrik | Bobot | Kondisi saat ini | Bukti |
|---|---|---|---|
| Desain arsitektur end-to-end | 20 | Empat lapisan fungsi dengan komponen yang terhubung dan trade-off biaya | Gambar 3.1, 4.1 |
| Ingestion dan storage | 15 | Pipeline batch harian terotomasi, lake berlapis Bronze–Silver–Gold | Gambar 4.2, 4.3, 4.4 |
| Query dan transformasi | 10 | Parquet dengan Spark SQL; Delta Lake belum dipakai | Gambar 4.5 |
| Streaming | 10 | Tidak diimplementasikan, hanya batch harian | Tidak ada |
| Machine learning | 10 | Model terlatih, versi tersimpan, metrik terekam | Gambar 4.6, Tabel 4.3 |
| Visualisasi dan BI | 5 | Dashboard interaktif dengan filter dan peta | Gambar 4.8 |
| Keamanan dan governance | 10 | RBAC, SAS berbatas, Key Vault | Gambar 4.9 |
| Observabilitas dan biaya | 10 | Log Analytics, alert kegagalan, pemantauan biaya | Gambar 4.3, 4.9 |
| Dokumentasi dan presentasi | 5 | Laporan ini, diagram arsitektur, README repositori | Dokumen ini |

### 4.4 Limitasi Hasil

- Baseline berbasis rata-rata bergerak belum diimplementasikan; pembandingan baru sebatas baseline konstan.
- Delta Lake belum dipakai, sehingga belum ada transaksi ACID, time travel, atau operasi MERGE pada tabel Gold.
- Satu run pipeline gagal pada 8 Desember 2026 dan belum dianalisis penyebabnya pada laporan ini.
- Dashboard belum di-deploy ke cloud dan belum diuji pada perangkat seluler.
- Data evaluasi terbatas pada 344 baris satu bulan, sehingga stabilitas metrik antarbulan belum diketahui.
- Kolom magnitudo dan kedalaman tidak tersedia pada tabel prediksi, sehingga analisis error per magnitudo belum dapat dilakukan.
- Angka biaya masih berupa perkiraan dari pemeriksaan manual pada portal.

---

## BAB V PENUTUP

### 5.1 Kesimpulan

Pipeline data end-to-end pada Microsoft Azure berhasil dibangun dan dijalankan otomatis setiap hari. Data USGS tersimpan berlapis pada Bronze, Silver, dan Gold, fitur seismik per sel grid terbentuk, dan model regresi waktu tunggu gempa susulan tersedia beserta metrik evaluasinya. Pada 344 kejadian periode November 2026, model mencapai MAE 0,643 hari dan RMSE 0,778 hari, tetapi belum mengungguli baseline konstan (MAE 0,508 dan 0,393) dan cenderung memprediksi waktu tunggu terlalu panjang. Dashboard Next.js menyajikan hasil evaluasi secara langsung dari Gold Layer, dan biaya keseluruhan sekitar US$33 pada satu langganan, di bawah batas yang ditetapkan.

### 5.2 Limitasi

Pembandingan baru terbatas pada baseline konstan sehingga posisi model terhadap baseline bergerak belum diketahui. Delta Lake belum diterapkan. Dashboard baru berjalan lokal. Evaluasi terbatas pada satu bulan data dan satu versi model. Model belum dikalibrasi terhadap biaya kesalahan, padahal jenis kesalahan dominan adalah critical miss. Angka biaya bersifat perkiraan karena tidak berhasil diverifikasi melalui API pada pemeriksaan terakhir.

### 5.3 Saran

1. Menambahkan baseline rata-rata bergerak per sel grid sebagai pembanding yang lebih kuat.
2. Menguji fungsi objektif alternatif, transformasi target, atau pemodelan kuantil untuk mengurangi bias positif.
3. Menurunkan ambang risiko dan mengukur trade-off antara critical miss dan false alarm.
4. Menerapkan Delta Lake untuk transaksi ACID dan riwayat versi tabel Gold.
5. Menganalisis penyebab kegagalan run 8 Desember 2026 dan menambahkan retry atau alert lanjutan.
6. Men-deploy dashboard ke Container Apps dengan managed identity dan menguji tampilan seluler.

---

## DAFTAR PUSTAKA

Anyfadi, E. A., dkk. (2023). Machine learning-based aftershock forecasting. *Seismological Research Letters*.

Armbrust, M., dkk. (2020). Delta Lake: High-performance ACID table storage over cloud object stores. *Proceedings of the VLDB Endowment*.

Armbrust, M., dkk. (2021). Lakehouse: A new generation of open platforms that unify data warehousing and advanced analytics. *CIDR*.

Beroza, G. C., dkk. (2021). Machine learning in seismology. *Annual Review of Earth and Planetary Sciences*.

BMKG. (2024). *Informasi gempa bumi terkini*. Badan Meteorologi, Klimatologi, dan Geofisika.

BNPB. (2018). *Laporan bencana gempa Lombok*. Badan Nasional Penanggulangan Bencana.

DeVries, P. M. R., dkk. (2018). Deep learning of aftershock patterns following large earthquakes. *Nature*.

Hardebeck, J. L., dkk. (2024). Operational aftershock forecasting. *Seismological Research Letters*.

Kreuzberger, D., dkk. (2023). Machine learning operations (MLOps): Overview, definition, and architecture. *IEEE Access*.

Liu, dkk. (2023). Automatic aftershock forecasting system. *Seismological Research Letters*.

Microsoft Learn. (n.d.-a). *Azure Data Factory documentation*.

Microsoft Learn. (n.d.-b). *Azure Functions HTTP trigger*.

Mousavi, S. M., dan Beroza, G. C. (2023). Machine learning in earthquake seismology. *Annual Review of Earth and Planetary Sciences*.

Reasenberg, P. A., dan Jones, L. M. (1989). Earthquake hazard after a mainshock in California. *Science*.

Sawazaki, K. (2025). Bayesian extreme value approach for early aftershock estimation. *Geophysical Journal International*.

Shafiei, H., dkk. (2022). Serverless computing: A survey. *ACM Computing Surveys*.

Spassiani, I., dkk. (2023). Operational aftershock forecasting in Italy. *Annals of Geophysics*.

United States Geological Survey. (n.d.). *Earthquake Catalog (FDSN event web service)*.

Woollam, J., dkk. (2022). SeisBench: A toolbox for machine learning in seismology. *Seismological Research Letters*.

Zlydenko, O., dkk. (2023). A neural approach to spatiotemporal earthquake rate forecasting. *Nature Communications*.

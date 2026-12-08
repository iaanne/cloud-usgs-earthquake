# ISI TAMBAHAN UNTUK DOKUMEN GOOGLE DOCS

Blok di bawah disusun mengikuti nomor subbab yang sudah ada di dokumen, sehingga dapat ditempel pada posisi masing-masing tanpa menghapus teks lama.

---

## 3.7.1 Penentuan Target dan Pelabelan Gempa Susulan

Target prediksi ditetapkan sebagai waktu tunggu dalam satuan hari menuju kejadian berikutnya dengan magnitudo minimal 4 pada sel grid yang sama. Untuk setiap baris fitur, sistem mencari kejadian pertama setelah waktu acuan pada grid tersebut, lalu menghitung selisih waktu dalam hari, termasuk fraksi hari. Jika kejadian berikutnya berada di luar horizon tiga hari, baris tersebut ditandai tidak memiliki target dalam horizon dan tidak dipakai pada pelatihan.

Pendekatan ini dipilih karena tiga alasan. Pertama, satuannya mudah dipahami operator: satu hari, dua hari, tiga hari. Kedua, horizon tiga hari memberi ruang tindakan yang cukup bagi mitigasi tanpa membuat target terlalu jauh sehingga sulit diprediksi. Ketiga, ambang M≥4 menyaring getaran kecil yang jumlahnya sangat banyak dan secara operasional kurang berarti.

Pelabelan dilakukan per sel grid, bukan per kejadian individu, agar model belajar dari konteks wilayah. Dengan cara ini, dua kejadian pada grid yang sama pada waktu berbeda tetap memiliki target yang konsisten. Data yang tidak memiliki kejadian lanjutan dalam horizon tetap disimpan, tetapi diberi penanda dan dikeluarkan dari perhitungan metrik.

## 3.7.2 Perancangan Fitur Seismik dan Rolling Window 7/30/90 Hari

Fitur dibentuk dari agregasi kejadian pada tiga jendela waktu: 7 hari untuk menangkap aktivitas terbaru, 30 hari untuk konteks bulanan, dan 90 hari untuk latar belakang aktivitas. Setiap jendela menghasilkan jumlah kejadian, magnitudo rata-rata, magnitudo maksimum, kedalaman rata-rata, dan akumulasi energi. Total terdapat 16 fitur yang dipakai model versi ketiga.

Jendela bergulir dihitung mundur dari waktu acuan, sehingga tidak ada informasi dari masa depan yang masuk ke fitur. Aturan ini penting karena kesalahan paling umum pada data deret waktu adalah kebocoran informasi, yaitu fitur yang secara tidak sengaja memuat kejadian setelah waktu prediksi.

Selain fitur agregat, disertakan identitas sel grid sebagai penanda konteks wilayah serta fitur turunan seperti rasio aktivitas 7 hari terhadap 30 hari. Rasio ini membantu model membedakan wilayah yang sedang meningkat aktivitasnya dari wilayah yang stabil.

## 3.7.3 Pemilihan Algoritma dan Pembagian Dataset

Algoritma yang dipilih adalah LightGBM regresi. Pemilihan ini didasarkan pada empat pertimbangan: data berbentuk tabular dengan jumlah baris moderat, adanya interaksi non-linear antarfitur, kebutuhan pelatihan cepat agar dapat dijalankan ulang setiap hari, dan kemampuan menangani nilai kosong tanpa imputasi rumit.

Pembagian data dilakukan berdasarkan waktu, bukan acak. Data sebelum periode uji dipakai untuk pelatihan, sedangkan periode 1–30 November 2026 dipakai sebagai data evaluasi. Pembagian acak sengaja dihindari karena akan mencampur kejadian dari periode yang berbeda dan menghasilkan skor yang terlalu optimistis.

Data evaluasi berisi 344 baris setelah penyaringan. Jumlah ini cukup untuk mengukur besaran error, tetapi belum cukup untuk menyimpulkan stabilitas model antarmusim, sehingga hasilnya dilaporkan sebagai gambaran satu periode.

## 3.7.4 Perancangan Pelatihan dan Evaluasi Model

Pelatihan dijalankan pada Spark pool yang sama dengan proses transformasi. Hasil pelatihan disimpan sebagai artefak `models/earthquake-gap/v3/model.pkl`, sedangkan metrik evaluasi ditulis ke `gold/eval/metrics.json`. Penamaan folder memuat nama model dan versi sehingga model lama tetap tersedia untuk pembandingan.

Evaluasi menghasilkan tiga berkas: prediksi per baris (`gold/eval/predictions`), ringkasan residual per bin prediksi (`gold/eval/residual_summary`), dan metrik agregat (`gold/eval/metrics.json`). Dashboard membaca ketiga berkas tersebut, sehingga angka pada laporan dan angka pada dashboard selalu identik.

Selain metrik agregat, dihitung pula kuadran risiko pada ambang satu hari: correct alert, false alarm, critical miss, dan safe. Kuadran ini dipakai untuk menilai jenis kesalahan, bukan hanya besarnya.

## 3.7.5 Metode Evaluasi Model

Metrik utama adalah MAE, yaitu rata-rata selisih absolut antara prediksi dan aktual dalam hari. RMSE dipakai untuk memberi bobot lebih besar pada kesalahan besar. Bias mengukur arah kesalahan: nilai positif berarti model cenderung memprediksi waktu tunggu lebih panjang.

P90 error absolut menggambarkan ekor distribusi, yaitu nilai yang menampung 90 persen kesalahan. Metrik ini penting karena rata-rata dapat menyembunyikan sejumlah kecil kesalahan yang sangat besar.

Sebagai pembanding dihitung dua baseline konstan pada data evaluasi yang sama: prediktor rata-rata dan prediktor median. Baseline ini tidak memakai fitur apa pun, sehingga menjadi batas minimal yang harus dilampaui model agar kompleksitasnya sepadan. Korelasi antara prediksi dan aktual juga dilaporkan untuk melihat apakah model masih mampu mengurutkan risiko meskipun nilai absolutnya belum akurat.

## 3.8.1 Mekanisme Retraining Otomatis melalui Azure Data Factory

Retraining tidak dijalankan sebagai pipeline terpisah, tetapi sebagai bagian dari pipeline harian yang sama. Trigger tumbling window `usgs_daily` berjalan setiap 24 jam, memanggil `pl_ingest_usgs`, yang terdiri atas aktivitas `CopyUsgsToBronze` dan `Notebook1`. Setelah penyalinan berhasil, notebook memproses Silver, membentuk Gold, melatih model, lalu menulis metrik.

Pendekatan ini dipilih agar tidak ada dua jalur yang harus dijaga. Kelemahannya, kegagalan pada salah satu tahap menghentikan seluruh rantai, sehingga pemantauan status run menjadi penting. Ketergantungan antaraktivitas dibuat eksplisit: notebook hanya berjalan bila penyalinan berhasil.

## 3.8.2 Skenario Minimal Dua Event Retraining

Skenario retraining diuji dengan membiarkan trigger berjalan harian. Pada periode 4–8 Desember 2026 tercatat lima run: empat berhasil dan satu gagal. Empat run berhasil menunjukkan bahwa siklus pengambilan data, transformasi, dan pembaruan model dapat berjalan berulang tanpa intervensi manual.

Run yang gagal pada 8 Desember 2026 dicatat sebagai temuan dan belum dianalisis penyebabnya. Untuk penggunaan nyata, kegagalan seperti ini sebaiknya memicu alert dan percobaan ulang otomatis.

## 3.8.3 Model Versioning dan Pemilihan Model Terbaik

Setiap artefak disimpan pada folder yang memuat nama model dan nomor versi, misalnya `models/earthquake-gap/v3/`. Metrik evaluasi disimpan terpisah pada `gold/eval/metrics.json` dan memuat nama model, versi, ambang, horizon, periode evaluasi, jumlah baris, serta nilai metrik.

Dengan pemisahan ini, versi baru tidak menimpa versi lama. Perbandingan antarversi dapat dilakukan dengan membaca metrik masing-masing. Mekanisme pemilihan otomatis berdasarkan kriteria promosi belum diterapkan; versi yang aktif masih ditentukan saat deployment.

## 3.9.1 Arsitektur Deployment Model

Model dijalankan sebagai layanan kontainer pada Azure Container Apps dengan nama `earthquake-api`. Image dibangun dari Container Registry dan dijalankan pada 0,5 vCPU serta 1 GiB memori. Skala minimum nol dan maksimum satu replika dipilih agar layanan tidak menagih saat tidak dipakai, namun tetap dapat melayani permintaan saat diuji.

Pendekatan kontainer dipilih karena memberi kontrol atas versi runtime dan dependensi, sesuatu yang lebih sulit dijamin pada layanan fungsi. Function App pada paket Consumption tetap tersedia sebagai alternatif bila beban bersifat sporadis.

## 3.9.2 Perancangan HTTP Trigger dan Endpoint

Layanan menyediakan tiga endpoint. `GET /health` dipakai untuk memeriksa apakah layanan hidup. `GET /model` mengembalikan informasi model aktif, termasuk nama, versi, ambang, dan horizon. `POST /predict` menerima data fitur dan mengembalikan hasil prediksi.

Setiap balasan memakai format JSON dengan kode status yang jelas: 200 untuk permintaan berhasil, 400 untuk masukan tidak valid, dan 500 untuk kegagalan internal. Autentikasi memakai kunci fungsi pada Function App atau pembatasan akses pada Container App, sesuai lingkungan.

## 3.9.3 Perancangan Format Input dan Output JSON

Masukan prediksi berupa objek JSON yang memuat identitas grid dan fitur seismik yang sama dengan urutan fitur saat pelatihan. Keluaran memuat nilai prediksi dalam hari, versi model, waktu pembuatan, serta identitas grid yang diprediksi.

Format ini dipilih agar hasil dapat langsung dipakai oleh layanan lain tanpa penerjemahan tambahan. Contoh keluaran:

```json
{"grid_id":"130_-3","prediction_days":1.28,"model_version":"earthquake-gap-v3","generated_at":"2026-12-08T07:00:00Z"}
```

## 3.10.1 Perancangan Dashboard Next.js

Dashboard dirancang sebagai aplikasi Next.js, bukan Power BI. Alasannya, data hasil model tersimpan sebagai Parquet pada ADLS Gen2, dan aplikasi web dapat membacanya langsung tanpa lisensi BI maupun lapisan API tambahan. Aplikasi memakai Tailwind untuk tata letak, Recharts untuk grafik, dan Leaflet untuk peta.

Data diolah di sisi server: berkas Parquet dibaca melalui SDK Azure Blob dengan autentikasi SAS atau managed identity, lalu diagregasi per grid dan per tanggal sebelum dikirim ke browser. Dengan cara ini, halaman tetap ringan meski data evaluasi bertambah.

Tampilan dibagi menjadi lima tab: Ringkasan, Peta Risiko, Prediksi vs Aktual, Peringkat, serta Model dan Operasi. Filter global pada sidebar mencakup rentang tanggal, model, pencarian grid, ambang risiko, dan batas error.

## 3.10.2 Perancangan Visualisasi Hasil Prediksi Model

Visualisasi utama adalah peta sebaran grid dengan warna berdasarkan prediksi, error, gap, atau nilai aktual. Radius titik mengikuti jumlah kejadian pada grid, sehingga wilayah dengan aktivitas tinggi terlihat lebih menonjol. Tooltip menampilkan prediksi, aktual, gap, dan jumlah kejadian.

Selain peta, disediakan scatter prediksi terhadap aktual dengan garis diagonal sebagai acuan, histogram residual untuk melihat arah kesalahan, MAE per bin prediksi untuk melihat di mana model paling meleset, serta grafik bias harian. Tabel peringkat menampilkan grid dengan error terbesar, over-predict, dan under-predict, lengkap dengan unduhan CSV.

## 3.10.3 Integrasi Dashboard dengan Sumber Data

Dashboard membaca `gold/eval` secara langsung, bukan melalui API prediksi. Keputusan ini diambil agar angka evaluasi tidak berubah karena perhitungan ulang di sisi klien dan agar riwayat evaluasi tetap dapat ditampilkan meski layanan inferensi sedang tidak aktif.

Kredensial dibaca dari variabel lingkungan: nama akun, nama container, prefiks, dan SAS atau kredensial identitas. Pada mode pengembangan, tersedia data contoh agar tampilan dapat diuji tanpa koneksi Azure.

## 3.11.1 Pengaturan Hak Akses dan Keamanan Data

Akses data memakai RBAC. Peran Storage Blob Data Reader diberikan kepada identitas yang hanya perlu membaca, sedangkan layanan yang menulis memakai peran kontributor pada akun penyimpanan. Kredensial rahasia disimpan pada Key Vault, bukan di kode atau repositori.

Untuk dashboard, SAS dibatasi pada operasi baca dan list, hanya untuk container yang dipakai, dengan masa berlaku terbatas. Kunci akun tidak dipakai pada aplikasi. Prinsip hak akses paling kecil diterapkan dengan memisahkan identitas penulis dan pembaca.

## 3.11.2 Monitoring Resource dan Pengendalian Biaya Azure

Pemantauan memakai Log Analytics `law-earthquake` yang menerima log aktivitas pipeline, serta metricalert `adf-pipeline-failure` yang memicu action group saat pipeline gagal. Selain itu, tersedia alert anggaran pada Cost Management.

Pengendalian biaya dilakukan melalui empat cara: pool Spark dengan autoscale 3–5 node dan auto-pause lima menit, Container App dengan skala nol, trigger yang berjalan satu kali sehari, dan penyimpanan Standard_LRS. Biaya dipantau berkala pada Cost Management untuk memastikan tetap di bawah batas kredit.

## 3.12.1 Pengujian Pipeline Otomatis

Pengujian dilakukan dengan menunggu jadwal harian dan memeriksa status run pada ADF Monitor. Kriteria lulus: status Succeeded, berkas Bronze baru muncul pada folder tanggal terkait, dan notebook Silver berjalan setelah penyalinan. Kegagalan diuji dengan melihat apakah alert aktif.

## 3.12.2 Pengujian Machine Learning dan Automated Retraining

Pengujian model memeriksa tiga hal: artefak model tersimpan dengan versi benar, metrik evaluasi bertambah setelah pelatihan, dan dashboard menampilkan angka yang sama dengan `metrics.json`. Retraining diuji dengan membiarkan trigger berjalan beberapa hari lalu menghitung jumlah run berhasil.

## 3.12.3 Pengujian Layanan Inferensi dan Output JSON

Pengujian endpoint memakai `/health` untuk memastikan layanan hidup, `/model` untuk memastikan versi yang aktif, dan `/predict` dengan contoh fitur. Kriteria lulus: balasan 200, struktur JSON sesuai kontrak, dan nilai prediksi berada pada rentang yang wajar.

## 3.12.4 Pengujian Dashboard dan UI

Pengujian dilakukan pada lima tab dengan data asli dan data contoh. Kriteria lulus: tidak ada error runtime, filter mengubah angka secara konsisten, peta menampilkan titik pada koordinat yang benar, dan unduhan CSV berisi baris yang sedang tampil.

## 3.12.5 Pengujian Kinerja, Konsistensi Data, dan Biaya Cloud

Konsistensi diuji dengan membandingkan jumlah baris pada prediksi dan metrik, serta memastikan tidak ada `id` ganda pada Silver. Kinerja diukur dari durasi run pipeline dan waktu muat dashboard. Biaya diperiksa pada Cost Management dan dibandingkan dengan batas yang ditetapkan.

---

# BAB IV

## 4.1.1 Implementasi Resource dan Layanan Microsoft Azure

Seluruh komponen berada pada satu resource group `Project-Cloud-Kelompok2` di region East Asia. Layanan aktif meliputi storage `cloudearthquake`, Data Factory `adf-cloudearthquake`, Synapse `synapse-cloudearthquake` dengan pool `sparkearthquake`, Container App `earthquake-api`, Container Registry, Key Vault `kv-earthquake-l0224036`, Log Analytics `law-earthquake`, dan metricalert `adf-pipeline-failure`.

Pemilihan satu resource group memudahkan pengelolaan izin dan pemantauan biaya. Konsekuensinya, penghapusan resource group akan menghapus seluruh sistem, sehingga pemisahan lingkungan pengembangan dan produksi belum dilakukan.

## 4.1.2 Hasil Integrasi Antar-Layanan Cloud

Integrasi berjalan melalui identitas terkelola dan RBAC. Data Factory dan Synapse mengakses storage tanpa menyimpan kunci pada pipeline. Dashboard mengakses data melalui SAS berbatas baca atau kredensial identitas, sedangkan rahasia lain disimpan pada Key Vault.

Kontrak data antar lapisan dibekukan: Bronze berupa CSV mentah, Silver satu baris per gempa unik, Gold satu baris per grid dan tanggal dengan fitur serta target, dan evaluasi berupa tabel prediksi beserta metrik. Perubahan pada salah satu kontrak akan memengaruhi lapisan berikutnya, sehingga dicatat pada laporan ini.

## 4.2.1 Hasil Implementasi Batch Ingestion USGS

Pipeline `pl_ingest_usgs` berisi dua aktivitas berurutan. `CopyUsgsToBronze` membentuk URL permintaan USGS dari parameter tanggal dan menulis CSV ke `bronze/usgs_batch/year=/dt=/events.csv`. `Notebook1` memanggil notebook Synapse untuk membentuk Silver dan Gold.

Pada 4–7 Desember 2026, empat run berhasil berturut-turut. Setiap run menambah objek baru pada lapisan Bronze tanpa menimpa objek sebelumnya, sehingga jumlah objek mencapai 5.002 per 8 Desember 2026.

## 4.2.2 Hasil Trigger dan Scheduling Pipeline

Trigger `usgs_daily` bertipe tumbling window dengan interval 24 jam, mulai 7 Desember 2026 dan berakhir 7 Desember 2027. Konkurensi dibatasi satu jendela agar dua penulisan tidak terjadi bersamaan. Status trigger aktif, sehingga pipeline berjalan tanpa intervensi manual.

## 4.2.3 Hasil Pengujian Otomatisasi dan Monitoring Pipeline

Pemantauan memakai ADF Monitor dan Log Analytics. Metricalert `adf-pipeline-failure` memicu action group saat run gagal. Pada 8 Desember 2026 satu run tercatat gagal; status ini terlihat pada riwayat run dan menjadi bukti bahwa mekanisme pemantauan bekerja, meskipun analisis penyebab belum dilakukan.

## 4.3.1 Hasil Penyimpanan Data Bronze Layer

Lapisan Bronze menyimpan CSV mentah per jendela tanpa perubahan nilai. Struktur partisi `year=` dan `dt=` memudahkan penelusuran berkas berdasarkan tanggal. Jumlah objek mencapai 5.002, dengan ukuran per berkas relatif kecil karena satu jendela hanya memuat kejadian pada rentang pendek.

## 4.3.2 Hasil Data Cleaning dan Transformation pada Silver Layer

Notebook membuang duplikat berdasarkan `id` dengan memilih rekaman `updated` terbaru, menyaring `type` selain earthquake, dan membakukan tipe kolom. Hasilnya ditulis sebagai Parquet pada lapisan Silver, dengan 30 objek per 8 Desember 2026. Pemeriksaan menunjukkan tidak ada `id` ganda pada data yang dipakai evaluasi.

## 4.3.3 Hasil Feature Engineering pada Gold Layer

Data Silver dipetakan ke sel grid satu derajat, lalu diagregasi pada jendela 7, 30, dan 90 hari. Fitur yang dihasilkan mencakup jumlah kejadian, statistik magnitudo, statistik kedalaman, dan akumulasi energi, dengan total 16 fitur. Tabel Gold `earthquake_features` tersimpan sebagai Parquet dalam delapan bagian berkas.

## 4.3.4 Hasil Konversi Data dan Query Berbasis Parquet

Seluruh lapisan Silver dan Gold disimpan sebagai Parquet. Query dilakukan dengan Spark SQL dan DataFrame, misalnya menghitung rata-rata `gap` per tanggal atau jumlah baris per grid. Format kolumnar mempercepat pembacaan kolom tertentu, dan ukuran berkas jauh lebih kecil dibanding CSV untuk jumlah baris yang sama.

## 4.3.5 Hasil Validasi Kualitas dan Jumlah Data

Validasi mencakup pengecekan jumlah baris, rentang tanggal, duplikasi `id`, dan keberadaan nilai kosong pada kolom kunci. Data evaluasi berisi 344 baris pada periode 1–30 November 2026. Nilai magnitudo dan kedalaman tidak tersedia pada tabel prediksi, sehingga analisis error per magnitudo belum dapat dilakukan.

## 4.4.1 Hasil Pengolahan Dataset dan Pelabelan Gempa Susulan

Pelabelan menghasilkan waktu tunggu dalam satuan hari untuk setiap baris fitur. Distribusi target sangat miring: median hanya 0,047 hari, sedangkan nilai maksimum mendekati tiga hari. Pola ini mencerminkan bahwa sebagian besar gempa susulan terjadi dalam hitungan jam setelah kejadian sebelumnya.

## 4.4.2 Hasil Pembentukan Fitur Seismik

Sebanyak 16 fitur dihasilkan dari agregasi tiga jendela waktu. Fitur dengan variasi terbesar adalah jumlah kejadian 7 hari dan akumulasi energi 30 hari, karena keduanya berubah cepat ketika terjadi rangkaian gempa. Fitur jendela 90 hari lebih stabil dan berperan sebagai latar belakang aktivitas.

## 4.4.3 Hasil Pelatihan Model Machine Learning

Model LightGBM dilatih dari data Gold dan disimpan sebagai `models/earthquake-gap/v3/model.pkl`. Pelatihan berjalan pada pool Spark yang sama dengan transformasi, sehingga tidak memerlukan klaster terpisah. Artefak model dan metrik tersimpan berdampingan dengan data, memudahkan penelusuran versi.

## 4.4.4 Evaluasi Performa Model

Pada 344 baris evaluasi, model mencapai MAE 0,643 hari, RMSE 0,778 hari, bias +0,488 hari, dan P90 error 1,306 hari. Rata-rata prediksi 0,891 hari dibanding rata-rata aktual 0,403 hari menunjukkan kecenderungan memprediksi waktu tunggu lebih panjang.

Dibandingkan baseline konstan, model belum unggul: baseline rata-rata mencapai MAE 0,508 dan baseline median 0,393. Korelasi prediksi dan aktual sebesar 0,517 menunjukkan bahwa model masih memiliki kemampuan mengurutkan risiko, meskipun nilai absolutnya belum akurat.

## 4.4.5 Analisis Hasil Prediksi Probabilitas Gempa Susulan

Pada ambang satu hari, 169 kejadian tergolong correct alert, 5 false alarm, 118 critical miss, dan 52 safe. Dominasi critical miss berarti kesalahan terbesar adalah terlambat memberi peringatan, bukan terlalu sering memberi peringatan. Untuk keperluan operasional, ambang sebaiknya diturunkan atau dikalibrasi terhadap biaya kesalahan.

## 4.5.1 Implementasi Workflow Retraining melalui Azure Data Factory

Retraining berjalan sebagai bagian pipeline harian. Setiap run memanggil notebook yang membentuk Silver dan Gold, lalu memperbarui model dan metrik. Tidak ada pipeline terpisah yang harus dijadwalkan, sehingga risiko dua proses yang saling menimpa dapat dihindari.

## 4.5.2 Hasil Pengujian Event Retraining Otomatis

Lima run tercatat pada 4–8 Desember 2026: empat berhasil dan satu gagal. Empat run berhasil menunjukkan siklus retraining berjalan berulang. Run yang gagal belum dianalisis dan menjadi pekerjaan lanjutan.

## 4.5.3 Perbandingan Performa Model Sebelum dan Sesudah Retraining

Perbandingan antarversi belum dilakukan secara sistematis karena hanya versi ketiga yang metrik lengkapnya tersimpan pada `gold/eval/metrics.json`. Struktur penyimpanan sudah memungkinkan perbandingan, tetapi prosedur pencatatan metrik tiap versi perlu dibakukan.

## 4.5.4 Hasil Model Versioning dan Pembaruan Model

Versi model tercatat pada nama folder `models/earthquake-gap/v3/`, dan metrik menyertakan nama serta versi model. Pembaruan model terjadi ketika artefak baru ditulis pada folder versi berikutnya, sedangkan versi lama tetap tersedia untuk pembandingan.

## 4.6.1 Implementasi Deployment Model Inference

Model dijalankan sebagai kontainer FastAPI pada Container App `earthquake-api`, image versi v6, dengan 0,5 vCPU, 1 GiB memori, dan skala 0–1 replika. Skala nol memastikan tidak ada biaya saat layanan tidak dipakai.

## 4.6.2 Hasil Pengujian HTTP Endpoint

Endpoint `/health`, `/model`, dan `/predict` diuji dan mengembalikan status 200. `/model` menampilkan nama model, versi, ambang, dan horizon. `/predict` menerima fitur dan mengembalikan prediksi beserta versi model dan waktu pembuatan.

## 4.6.3 Validasi Output Prediksi dalam Format JSON

Balasan JSON diperiksa terhadap kontrak: nama field konsisten, tipe data benar, dan nilai prediksi berada pada rentang nol sampai tiga hari. Kesalahan masukan menghasilkan kode 400 dengan pesan yang menjelaskan field yang tidak valid.

## 4.7.1 Implementasi Dashboard Next.js

Dashboard dibangun dengan Next.js, Tailwind, Recharts, dan Leaflet, lalu dijalankan secara lokal pada port 3000. Aplikasi membaca Parquet `gold/eval` melalui Azure Blob SDK dengan autentikasi SAS atau kredensial identitas. Halaman menyajikan lima tab dan filter global pada sidebar.

## 4.7.2 Visualisasi Hasil Prediksi Gempa Susulan

Peta risiko menampilkan 94 grid dengan warna berdasarkan prediksi, error, gap, atau aktual. Scatter prediksi terhadap aktual memperlihatkan pola over-predict pada nilai prediksi tinggi. Histogram residual menunjukkan distribusi gap yang condong ke positif, konsisten dengan bias +0,488 hari.

## 4.7.3 Integrasi Dashboard dengan Sumber Data

Dashboard tidak memanggil API inferensi. Integrasi dilakukan langsung ke `gold/eval`, sehingga angka yang tampil identik dengan metrik evaluasi. Pada mode data contoh, dashboard membaca berkas JSON lokal agar tampilan dapat diuji tanpa koneksi Azure.

## 4.7.4 Pengujian Fungsionalitas User Interface

Kelima tab diuji dengan data asli: tidak ada error runtime, filter tanggal dan model mengubah angka secara konsisten, peta menampilkan koordinat yang benar, dan unduhan CSV sesuai baris yang tampil. Pengujian pada perangkat seluler belum dilakukan.

## 4.8.1 Evaluasi Waktu Eksekusi Pipeline ADF

Setiap run harian berjalan dalam hitungan menit setelah pool Spark tersedia. Waktu tunggu terbesar berasal dari auto-pause pool, karena Spark perlu start ulang setelah idle. Untuk demonstrasi, kondisi ini perlu diperhitungkan agar tidak dianggap kegagalan.

## 4.8.2 Evaluasi Performa Pemrosesan Spark

Pool berjalan pada 3–5 node Small dengan Spark 3.5. Beban transformasi relatif ringan karena data per jendela hanya ribuan baris, sehingga waktu proses lebih banyak ditentukan oleh start pool daripada volume data.

## 4.8.3 Evaluasi Penggunaan Resource dan Biaya Azure

Biaya November 2026 tercatat US$25,44 dan Desember 2026 US$7,55, sehingga total sekitar US$33 pada satu langganan. Angka ini berstatus perkiraan karena API biaya langganan mahasiswa tidak mengembalikan nilai pada pemeriksaan terakhir. Penghematan berasal dari auto-pause Spark, skala nol Container App, dan trigger harian.

## 4.8.4 Evaluasi Keamanan dan Keandalan Sistem

Akses data memakai RBAC dan SAS berbatas. Alert kegagalan pipeline aktif dan mencatat satu kegagalan pada 8 Desember 2026. Keandalan belum diuji dengan skenario kegagalan layanan, dan belum ada prosedur pemulihan otomatis selain menjalankan ulang pipeline.

---

# BAB V

## 5.1 Kesimpulan

Pipeline data end-to-end pada Microsoft Azure berhasil dibangun dan dijalankan otomatis setiap hari. Data USGS tersimpan berlapis pada Bronze, Silver, dan Gold, fitur seismik per sel grid terbentuk, dan model regresi waktu tunggu gempa susulan tersedia beserta metrik evaluasinya.

Pada 344 kejadian periode November 2026, model mencapai MAE 0,643 hari dan RMSE 0,778 hari, tetapi belum mengungguli baseline konstan dengan MAE 0,508 dan 0,393. Model cenderung memprediksi waktu tunggu terlalu panjang, dengan bias +0,488 hari dan 118 critical miss pada ambang satu hari.

Dashboard Next.js menyajikan hasil evaluasi langsung dari Gold Layer tanpa perhitungan ulang di sisi klien. Biaya keseluruhan sekitar US$33 pada satu langganan, di bawah batas yang ditetapkan.

## 5.2 Saran

1. Menambahkan baseline rata-rata bergerak per sel grid sebagai pembanding yang lebih kuat.
2. Menguji fungsi objektif alternatif, transformasi target, atau pemodelan kuantil untuk mengurangi bias positif.
3. Menurunkan ambang risiko dan mengukur trade-off antara critical miss dan false alarm.
4. Menerapkan Delta Lake untuk transaksi ACID dan riwayat versi tabel Gold.
5. Menganalisis penyebab kegagalan run 8 Desember 2026 dan menambahkan percobaan ulang otomatis.
6. Men-deploy dashboard ke Container Apps dengan managed identity dan menguji tampilan seluler.

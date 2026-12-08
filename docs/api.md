# API Data Gempa untuk Layanan Luar

Dashboard tetap membaca ADLS langsung di server. API ini untuk **layanan lain** yang ingin memakai data yang sama tanpa diberi akses penyimpanan.

Alurnya: daftar sekali, tukar kredensial menjadi token, pakai token 12 jam, lalu minta token baru setelah kedaluwarsa.

## 1. Daftar

```http
POST /api/register
Content-Type: application/json

{"name": "Nama Layanan"}
```

Balasan `201`:

```json
{
  "client_id": "cli_...",
  "client_secret": "sk_...",
  "token_url": "/api/token",
  "token_masa_berlaku_detik": 43200
}
```

`client_secret` hanya ditampilkan sekali. Server menyimpan hash SHA-256-nya, bukan nilai aslinya.

## 2. Tukar kredensial menjadi token

```http
POST /api/token
Content-Type: application/json

{"client_id": "cli_...", "client_secret": "sk_..."}
```

Balasan:

```json
{
  "access_token": "eyJ...",
  "token_type": "Bearer",
  "expires_in": 43200,
  "expires_at": "2026-12-09T04:35:06.000Z"
}
```

Token ditandatangani HMAC-SHA256 dan berlaku **12 jam**. Setelah kedaluwarsa, kirim ulang `client_id` dan `client_secret` ke endpoint yang sama untuk mendapat token baru.

Selagi token lama masih berlaku, bisa juga:

```http
POST /api/token/renew
Authorization: Bearer eyJ...
```

## 3. Ambil data

Semua endpoint data wajib header `Authorization: Bearer {access_token}`.

```http
GET /api/predictions/latest?limit=50
GET /api/predictions/latest?region=Sumatera
GET /api/predictions/latest?max_hours=24
GET /api/eval/summary
```

Contoh balasan prediksi:

```json
{
  "source": "inference/latest",
  "unit": "hour",
  "returned": 2,
  "total_matching": 1462,
  "data": [
    {
      "region": "Meksiko",
      "grid_id": "-109_20",
      "latitude": 20,
      "longitude": -109,
      "event_time": "2026-11-26T15:26:44.294Z",
      "magnitude": 5.7,
      "depth_km": 10,
      "predicted_hours": 24.7,
      "model_version": "earthquake-gap-v3"
    }
  ]
}
```

`GET /api/eval/summary` mengembalikan metrik evaluasi (MAE, RMSE, bias, P90) dan hitungan kuadran risiko.

`GET /api` (tanpa token) hanya menampilkan daftar endpoint dan status.

## Kode kesalahan

| Status | Arti |
|---|---|
| 400 | Body atau parameter tidak lengkap |
| 401 | Token tidak ada, salah tanda tangan, atau kedaluwarsa |
| 401 | `client_id`/`client_secret` salah |

Pesan 401 untuk token kedaluwarsa menyertakan petunjuk untuk meminta token baru.

## Penyimpanan klien

Untuk demo, klien disimpan di `dashboard/.data/api-clients.json` dan kunci tanda tangan di `dashboard/.data/api-secret`. Keduanya masuk `.gitignore`.

Keterbatasan: berkas lokal tidak cocok untuk banyak replika atau filesystem read-only. Untuk produksi, pindahkan daftar klien ke Azure Table Storage atau database, dan set `API_TOKEN_SECRET` di environment.

## Catatan keamanan

- Jangan taruh `client_secret` atau token di kode, repo, atau URL.
- Kirim lewat HTTPS.
- Kunci tanda tangan (`API_TOKEN_SECRET`) harus sama di semua replika.
- Token tidak disimpan di server; validitasnya dicek dari tanda tangan dan waktu kedaluwarsa.

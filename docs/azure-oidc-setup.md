# Menyiapkan identitas OIDC Azure

Langkah ini mengikuti pola tugas Jimly Syahbatin: Microsoft Entra ID, federated credentials, IAM, lalu repository variables.

Sambil menunggu identitas ini tersedia, CD memakai repository secret `AZURE_STORAGE_SAS` yang dijelaskan di `README.md` bagian 6. Jalur SAS itu sementara dan tidak mengubah perintah di bawah.

## Yang dibutuhkan

Akun yang menjalankan perintah di bawah harus memiliki izin untuk membuat app registration di tenant `7d67c75a-7370-4af4-b7c2-0210d01db957`. Akun `adrianyatyoga@student.uns.ac.id` sudah dicoba dan ditolak dengan `Insufficient privileges to complete the operation`, jadi ini harus dijalankan oleh Fathul atau admin tenant.

Perintah ini hanya menyiapkan identitas. Tidak ada kredensial rahasia yang dibuat.

## 1. Buat app registration dan service principal

```bash
APP_NAME=gh-usgs-earthquake-cicd
APP_ID=$(az ad app create --display-name "$APP_NAME" --query appId -o tsv)
az ad sp create --id "$APP_ID" >/dev/null
```

## 2. Tambah federated credential

Simpan berkas `federated.json`:

```json
{
  "name": "github-main",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:iaanne/usgs-earthquake-cicd:ref:refs/heads/main",
  "audiences": ["api://AzureADTokenExchange"]
}
```

Lalu jalankan:

```bash
az ad app federated-credential create --id "$APP_ID" --parameters @federated.json
```

Subjek di atas mengikat identitas ini ke branch `main` repo `iaanne/usgs-earthquake-cicd` saja.

## 3. Beri akses tulis ke storage

```bash
SUB=6bfe6081-34f2-49af-9df8-c77c26bcc3d1
SCOPE=/subscriptions/$SUB/resourceGroups/Project-Cloud-Kelompok2/providers/Microsoft.Storage/storageAccounts/cloudearthquake

az role assignment create \
  --assignee "$APP_ID" \
  --role "Storage Blob Data Contributor" \
  --scope "$SCOPE"
```

## 4. Isi repository variables

Buka GitHub, repo ini, Settings, Secrets and variables, Actions, tab Variables. Tambahkan lima variabel berikut.

| Variable | Nilai |
|---|---|
| `AZURE_CLIENT_ID` | `$APP_ID` dari langkah 1 |
| `AZURE_TENANT_ID` | `7d67c75a-7370-4af4-b7c2-0210d01db957` |
| `AZURE_SUBSCRIPTION_ID` | `6bfe6081-34f2-49af-9df8-c77c26bcc3d1` |
| `AZURE_STORAGE_ACCOUNT` | `cloudearthquake` |
| `AZURE_STORAGE_CONTAINER` | `datalake` |

Nilai `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, dan `AZURE_SUBSCRIPTION_ID` bukan rahasia, sehingga ditempatkan sebagai variables seperti pada tugas Jimly.

## 5. Jalankan ulang workflow

Buka Actions, pilih run `CI-CD USGS Pipeline` terbaru, lalu klik Re-run jobs. Job `continuous-deployment` akan login dengan OIDC, mengunggah artefak CI ke `bronze/usgs_actions/`, dan memverifikasi ukuran berkasnya.

## Pemeriksaan

```bash
az storage blob list --account-name cloudearthquake --auth-mode login \
  -c datalake --prefix bronze/usgs_actions/ --query "[].name" -o table
```

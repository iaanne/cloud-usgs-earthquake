import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export type ApiClient = {
  client_id: string;
  name: string;
  secret_hash: string;
  created_at: string;
  last_token_at?: string;
};

// Penyimpanan klien untuk demo: berkas JSON di folder .data.
// Di produksi ganti dengan Azure Table Storage atau database agar tahan
// restart dan bisa dipakai beberapa replika.
const DATA_DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "api-clients.json");

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

async function readClients(): Promise<ApiClient[]> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ApiClient[]) : [];
  } catch {
    return [];
  }
}

async function writeClients(clients: ApiClient[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(clients, null, 2), "utf8");
}

export async function registerClient(name: string): Promise<{
  client_id: string;
  client_secret: string;
}> {
  const clients = await readClients();
  const client_id = `cli_${randomBytes(9).toString("hex")}`;
  const client_secret = `sk_${randomBytes(24).toString("base64url")}`;

  clients.push({
    client_id,
    name,
    secret_hash: hashSecret(client_secret),
    created_at: new Date().toISOString(),
  });
  await writeClients(clients);

  return { client_id, client_secret };
}

export async function verifyClient(
  clientId: string,
  clientSecret: string,
): Promise<ApiClient | null> {
  const clients = await readClients();
  const client = clients.find((item) => item.client_id === clientId);
  if (!client) return null;
  if (client.secret_hash !== hashSecret(clientSecret)) return null;

  client.last_token_at = new Date().toISOString();
  await writeClients(clients);

  return client;
}

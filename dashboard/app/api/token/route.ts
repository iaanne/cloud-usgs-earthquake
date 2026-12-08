import { NextResponse } from "next/server";

import { verifyClient } from "@/lib/api/store";
import { issueToken, TOKEN_TTL_SECONDS } from "@/lib/api/token";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body harus JSON" }, { status: 400 });
  }

  const record = body as { client_id?: unknown; client_secret?: unknown };
  const clientId = typeof record?.client_id === "string" ? record.client_id : "";
  const clientSecret = typeof record?.client_secret === "string" ? record.client_secret : "";

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "client_id dan client_secret wajib diisi" },
      { status: 400 },
    );
  }

  const client = await verifyClient(clientId, clientSecret);
  if (!client) {
    return NextResponse.json(
      { error: "client_id atau client_secret salah" },
      { status: 401 },
    );
  }

  const { token, expiresIn, expiresAt } = await issueToken(client.client_id);

  return NextResponse.json(
    {
      access_token: token,
      token_type: "Bearer",
      expires_in: expiresIn,
      expires_at: expiresAt,
      catatan: `Token berlaku ${TOKEN_TTL_SECONDS / 3600} jam. Setelah itu minta token baru dengan client_id dan client_secret yang sama.`,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

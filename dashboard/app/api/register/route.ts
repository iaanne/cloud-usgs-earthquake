import { NextResponse } from "next/server";

import { registerClient } from "@/lib/api/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body harus JSON" }, { status: 400 });
  }

  const name = typeof (body as { name?: unknown })?.name === "string"
    ? (body as { name: string }).name.trim()
    : "";

  if (name.length < 3 || name.length > 80) {
    return NextResponse.json(
      { error: "name wajib diisi, 3 sampai 80 karakter" },
      { status: 400 },
    );
  }

  const { client_id, client_secret } = await registerClient(name);

  return NextResponse.json(
    {
      client_id,
      client_secret,
      catatan: "Simpan client_secret sekarang. Nilainya tidak ditampilkan lagi.",
      token_url: "/api/token",
      token_masa_berlaku_detik: 43200,
    },
    { status: 201 },
  );
}

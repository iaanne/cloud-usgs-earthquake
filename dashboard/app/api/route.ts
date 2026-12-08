import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    time: new Date().toISOString(),
    alur: [
      "POST /api/register  -> client_id + client_secret",
      "POST /api/token     -> access_token (12 jam)",
      "POST /api/token/renew -> token baru selagi token lama berlaku",
      "GET  /api/predictions/latest",
      "GET  /api/eval/summary",
    ],
  });
}

import { NextResponse, type NextRequest } from "next/server";

import { authorize } from "@/lib/api/auth";
import { issueToken } from "@/lib/api/token";

export const dynamic = "force-dynamic";

// Perpanjangan tanpa mengirim ulang client_secret, selama token lama masih berlaku.
export async function POST(req: NextRequest) {
  const auth = await authorize(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, hint: auth.hint },
      { status: auth.status },
    );
  }

  const { token, expiresIn, expiresAt } = await issueToken(auth.clientId);

  return NextResponse.json(
    {
      access_token: token,
      token_type: "Bearer",
      expires_in: expiresIn,
      expires_at: expiresAt,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

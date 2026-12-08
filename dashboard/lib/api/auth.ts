import type { NextRequest } from "next/server";

import { verifyToken } from "./token";

export type AuthResult =
  | { ok: true; clientId: string }
  | { ok: false; status: number; error: string; hint?: string };

export async function authorize(req: NextRequest): Promise<AuthResult> {
  const header = req.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Token tidak ada",
      hint: "Kirim header Authorization: Bearer {access_token} dari POST /api/token",
    };
  }

  const token = header.slice(7).trim();
  const result = await verifyToken(token);

  if (!result.valid) {
    if (result.reason === "expired") {
      return {
        ok: false,
        status: 401,
        error: "Token kedaluwarsa",
        hint: "Masa berlaku token 12 jam. Minta token baru di POST /api/token dengan client_id dan client_secret.",
      };
    }
    return { ok: false, status: 401, error: "Token tidak valid" };
  }

  return { ok: true, clientId: result.payload.sub };
}

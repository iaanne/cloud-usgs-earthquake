import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const TOKEN_TTL_SECONDS = 12 * 60 * 60;

type TokenPayload = {
  sub: string;
  iat: number;
  exp: number;
  jti: string;
};

let cachedSecret: string | null = null;

async function getSecret(): Promise<string> {
  if (process.env.API_TOKEN_SECRET) return process.env.API_TOKEN_SECRET;
  if (cachedSecret) return cachedSecret;

  const dir = path.join(process.cwd(), ".data");
  const file = path.join(dir, "api-secret");

  try {
    cachedSecret = (await fs.readFile(file, "utf8")).trim();
  } catch {
    cachedSecret = randomBytes(32).toString("hex");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, cachedSecret, "utf8");
  }

  return cachedSecret;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

export async function issueToken(clientId: string): Promise<{
  token: string;
  expiresIn: number;
  expiresAt: string;
}> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload: TokenPayload = {
    sub: clientId,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
    jti: randomBytes(8).toString("hex"),
  };

  const body = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signature = createHmac("sha256", await getSecret()).update(body).digest("base64url");

  return {
    token: `${body}.${signature}`,
    expiresIn: TOKEN_TTL_SECONDS,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export async function verifyToken(
  token: string,
): Promise<{ valid: true; payload: TokenPayload } | { valid: false; reason: "format" | "signature" | "expired" }> {
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false, reason: "format" };

  const [header, payload, signature] = parts;
  const expected = createHmac("sha256", await getSecret())
    .update(`${header}.${payload}`)
    .digest("base64url");

  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return { valid: false, reason: "signature" };
  }

  let decoded: TokenPayload;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as TokenPayload;
  } catch {
    return { valid: false, reason: "format" };
  }

  if (!decoded.exp || decoded.exp * 1000 < Date.now()) {
    return { valid: false, reason: "expired" };
  }

  return { valid: true, payload: decoded };
}

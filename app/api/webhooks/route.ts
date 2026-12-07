import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const ipHits = new Map<string, RateLimitEntry>();

function resolveHmacSecret(): string | null {
  const candidates = [
    process.env.WEBHOOK_HMAC_SECRET,
    process.env.WEBHOOK_SECRET,
    process.env.API_HMAC_SECRET,
  ];

  for (const raw of candidates) {
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return null;
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function checkRateLimit(ip: string, now: number): boolean {
  if (ipHits.size > 5_000) {
    for (const [key, entry] of ipHits.entries()) {
      if (entry.resetAt <= now) {
        ipHits.delete(key);
      }
    }
  }

  const current = ipHits.get(ip);
  if (!current || current.resetAt <= now) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }

  current.count += 1;
  return true;
}

function timingSafeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyHmacStrict(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader) return false;

  const normalizedHeader = signatureHeader
    .trim()
    .replace(/^sha256=/i, "")
    .trim()
    .toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(normalizedHeader)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex")
    .toLowerCase();

  return timingSafeEqualUtf8(normalizedHeader, expectedHex);
}

export async function POST(req: NextRequest) {
  try {
    const now = Date.now();
    const clientIp = getClientIp(req);

    if (!checkRateLimit(clientIp, now)) {
      return NextResponse.json(
        { error: "Limite de pedidos excedido." },
        { status: 429 }
      );
    }

    const secret = resolveHmacSecret();
    if (!secret) {
      return NextResponse.json(
        { error: "Segredo HMAC não configurado no servidor." },
        { status: 500 }
      );
    }

    const rawBody = await req.text();
    const signature =
      req.headers.get("x-signature-256") ||
      req.headers.get("x-hub-signature-256") ||
      req.headers.get("x-hmac-signature");

    if (!verifyHmacStrict(rawBody, signature, secret)) {
      return NextResponse.json(
        { error: "Assinatura HMAC inválida ou ausente." },
        { status: 401 }
      );
    }

    let payload: unknown;
    try {
      payload = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return NextResponse.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return NextResponse.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    console.log("[webhooks] Webhook válido recebido em:", new Date(now).toISOString());

    return NextResponse.json(
      { ok: true, received: true },
      { status: 200 }
    );
  } catch (err) {
    console.error("[webhooks] Erro interno:", err);
    return NextResponse.json(
      { error: "Erro interno no webhook." },
      { status: 500 }
    );
  }
}


import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_LEAD_STATUSES = new Set([
  "pending",
  "contacted",
  "qualified",
  "closed",
  "rejected",
]);

function resolveHmacSecret(): string | null {
  const candidates = [
    process.env.API_HMAC_SECRET,
    process.env.WEBHOOK_HMAC_SECRET,
    process.env.WEBHOOK_SECRET,
  ];

  for (const raw of candidates) {
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return null;
}

function readOptionalText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function signPayload(rawBody: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");
}

function resolveTargetEndpoint(): string {
  const baseUrl =
    process.env.SECURE_ENDPOINT_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://rd-core-digital.vercel.app";
  return `${baseUrl}/api/secure-endpoint`;
}

export async function POST(req: NextRequest) {
  try {
    const secret = resolveHmacSecret();
    if (!secret) {
      return NextResponse.json(
        { error: "Segredo HMAC não configurado no servidor." },
        { status: 500 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Dados inválidos." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const companyName =
      readOptionalText(input.company_name) ||
      readOptionalText(input.company) ||
      "";
    const email = readOptionalText(input.email) || "";

    if (!companyName || !email) {
      return NextResponse.json(
        { error: "Empresa e e-mail são obrigatórios." },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Formato de e-mail inválido." },
        { status: 400 }
      );
    }

    const rawStatus = readOptionalText(input.status);
    const normalizedStatus = (rawStatus || "pending").toLowerCase();
    if (!ALLOWED_LEAD_STATUSES.has(normalizedStatus)) {
      return NextResponse.json(
        { error: "Estado de lead inválido." },
        { status: 400 }
      );
    }

    const outboundPayload: Record<string, unknown> = {
      company_name: companyName,
      email,
      status: normalizedStatus,
      origem: readOptionalText(input.origem) || "enzo-ui",
    };

    if ("decision" in input) {
      outboundPayload.decision = input.decision;
    }
    if ("approved" in input) {
      outboundPayload.approved = input.approved;
    }
    if ("confirm" in input) {
      outboundPayload.confirm = input.confirm;
    }

    const decisionMaker = readOptionalText(input.decision_maker);
    if (decisionMaker) {
      outboundPayload.decision_maker = decisionMaker;
    }

    const website = readOptionalText(input.website);
    if (website) {
      outboundPayload.website = website;
    }

    const notes = readOptionalText(input.notes);
    if (notes) {
      outboundPayload.notes = notes;
    }

    const serializedBody = JSON.stringify(outboundPayload);
    const hmacHex = signPayload(serializedBody, secret);
    const endpointUrl = resolveTargetEndpoint();

    const response = await fetch(endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-signature-256": `sha256=${hmacHex}`,
      },
      body: serializedBody,
      cache: "no-store",
    });

    const rawText = await response.text();
    let parsedBody: unknown = rawText;
    try {
      parsedBody = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsedBody = { raw: rawText };
    }

    return NextResponse.json(
      {
        ok: response.ok,
        status: response.status,
        data: parsedBody,
      },
      { status: response.ok ? 200 : response.status }
    );
  } catch (error) {
    console.error("[proxy-enzo] Falha no encaminhamento:", error);
    return NextResponse.json(
      { error: "Erro interno no proxy do Enzo." },
      { status: 500 }
    );
  }
}

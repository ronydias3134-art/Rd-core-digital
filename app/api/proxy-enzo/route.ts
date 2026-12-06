import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const VALID_STATUSES = new Set(["pending", "contacted", "qualified"]);

function getHmacSecret(): string | null {
  const secret =
    process.env.API_HMAC_SECRET ||
    process.env.WEBHOOK_HMAC_SECRET ||
    process.env.WEBHOOK_SECRET;
  return secret && secret.trim() ? secret.trim() : null;
}

export async function POST(req: NextRequest) {
  try {
    const secret = getHmacSecret();
    if (!secret) {
      return NextResponse.json(
        { error: "Segredo HMAC não configurado no servidor." },
        { status: 500 }
      );
    }

    const incoming = await req.json();
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
      return NextResponse.json(
        { error: "Dados inválidos." },
        { status: 400 }
      );
    }

    const companyName =
      typeof incoming.company_name === "string"
        ? incoming.company_name.trim()
        : typeof incoming.company === "string"
          ? incoming.company.trim()
          : "";
    const email = typeof incoming.email === "string" ? incoming.email.trim() : "";

    if (!companyName || !email) {
      return NextResponse.json(
        { error: "Empresa e e-mail são obrigatórios." },
        { status: 400 }
      );
    }

    const rawStatus =
      typeof incoming.status === "string" ? incoming.status.trim() : "";
    const status = VALID_STATUSES.has(rawStatus) ? rawStatus : "pending";

    const payload: Record<string, string> = {
      company_name: companyName,
      email,
      status,
      origem:
        typeof incoming.origem === "string" && incoming.origem.trim()
          ? incoming.origem.trim()
          : "enzo-ui",
    };

    if (typeof incoming.decision_maker === "string" && incoming.decision_maker.trim()) {
      payload.decision_maker = incoming.decision_maker.trim();
    }
    if (typeof incoming.website === "string" && incoming.website.trim()) {
      payload.website = incoming.website.trim();
    }
    if (typeof incoming.notes === "string" && incoming.notes.trim()) {
      payload.notes = incoming.notes.trim();
    }

    const rawBody = JSON.stringify(payload);
    const signature = crypto
      .createHmac("sha256", secret)
      .update(rawBody, "utf8")
      .digest("hex");

    const origin = req.nextUrl.origin || "https://rd-core-digital.vercel.app";
    const upstream = await fetch(`${origin}/api/secure-endpoint`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-signature-256": signature,
      },
      body: rawBody,
    });

    const rawText = await upstream.text();
    let data: unknown;
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { error: rawText || "Resposta não-JSON do servidor." };
    }

    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro interno no proxy." },
      { status: 500 }
    );
  }
}

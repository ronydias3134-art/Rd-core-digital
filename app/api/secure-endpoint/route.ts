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

function resolveSupabaseConfig(): { url: string; serviceKey: string } | null {
  const rawUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  const url = rawUrl.trim().replace(/\/+$/, "");
  const serviceKey = rawKey.trim();

  if (!url || !serviceKey) return null;
  return { url, serviceKey };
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

function verifyHmacSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  const providedHex = trimmed.startsWith("sha256=")
    ? trimmed.slice("sha256=".length).trim()
    : trimmed;

  if (!/^[0-9a-fA-F]{64}$/.test(providedHex)) return false;

  const expectedHex = signPayload(rawBody, secret);
  const a = Buffer.from(providedHex.toLowerCase(), "hex");
  const b = Buffer.from(expectedHex.toLowerCase(), "hex");

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isApprovedDecision(input: Record<string, unknown>): boolean {
  const decision = readOptionalText(input.decision)?.toLowerCase();
  const confirmText = readOptionalText(input.confirm)?.toLowerCase();

  if (
    input.approved === false ||
    input.confirm === false ||
    decision === "nao" ||
    decision === "não" ||
    decision === "no" ||
    decision === "reject" ||
    confirmText === "nao" ||
    confirmText === "não" ||
    confirmText === "no"
  ) {
    return false;
  }

  return (
    input.approved === true ||
    input.confirm === true ||
    decision === "sim" ||
    decision === "yes" ||
    decision === "approve" ||
    confirmText === "sim" ||
    confirmText === "yes"
  );
}

function buildNotesValue(input: Record<string, unknown>): string {
  const origem = readOptionalText(input.origem) || "enzo-ui";
  const extraNotes = readOptionalText(input.notes);

  if (!extraNotes) {
    return `origem:${origem}`;
  }

  if (extraNotes.toLowerCase().includes("origem:")) {
    return extraNotes;
  }

  return `origem:${origem} | ${extraNotes}`;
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

    const rawBody = await req.text();
    const signatureHeader = req.headers.get("x-signature-256");

    if (!verifyHmacSignature(rawBody, signatureHeader, secret)) {
      return NextResponse.json(
        { error: "Assinatura HMAC inválida ou em falta." },
        { status: 401 }
      );
    }

    let body: unknown;
    try {
      body = rawBody ? JSON.parse(rawBody) : null;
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

    if (!isApprovedDecision(input)) {
      return NextResponse.json(
        {
          ok: true,
          saved: false,
          decision: "rejected",
          message: "Gravação ignorada: decisão Não ou sem confirmação Sim.",
        },
        { status: 200 }
      );
    }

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
    const status = (rawStatus || "pending").toLowerCase();
    if (!ALLOWED_LEAD_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Estado de lead inválido." },
        { status: 400 }
      );
    }

    const supabaseCfg = resolveSupabaseConfig();
    if (!supabaseCfg) {
      return NextResponse.json(
        { error: "Configuração do Supabase incompleta no servidor." },
        { status: 500 }
      );
    }

    const leadRecord: Record<string, string> = {
      company_name: companyName,
      email,
      status,
      notes: buildNotesValue(input),
    };

    const decisionMaker = readOptionalText(input.decision_maker);
    if (decisionMaker) {
      leadRecord.decision_maker = decisionMaker;
    }

    const website = readOptionalText(input.website);
    if (website) {
      leadRecord.website = website;
    }

    const dbResponse = await fetch(`${supabaseCfg.url}/rest/v1/leads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseCfg.serviceKey,
        Authorization: `Bearer ${supabaseCfg.serviceKey}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify(leadRecord),
      cache: "no-store",
    });

    const dbText = await dbResponse.text();
    let dbData: unknown = dbText;
    try {
      dbData = dbText ? JSON.parse(dbText) : null;
    } catch {
      dbData = { raw: dbText };
    }

    if (!dbResponse.ok) {
      console.error("[secure-endpoint] Falha ao inserir na tabela leads:", {
        status: dbResponse.status,
        data: dbData,
      });
      return NextResponse.json(
        {
          error: "Falha ao gravar lead no Supabase.",
          status: dbResponse.status,
          details: dbData,
        },
        { status: dbResponse.status >= 400 ? dbResponse.status : 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        saved: true,
        lead: dbData,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[secure-endpoint] Erro interno:", error);
    return NextResponse.json(
      { error: "Erro interno no endpoint seguro." },
      { status: 500 }
    );
  }
}

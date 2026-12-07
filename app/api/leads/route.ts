import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = [
  "lead_enrichment",
  "outreach_draft",
  "follow_up_draft",
  "sample_preparation",
] as const;

type AllowedAction = (typeof ALLOWED_ACTIONS)[number];

const ALLOWED_LEAD_STATUSES = new Set([
  "pending",
  "contacted",
  "qualified",
  "closed",
  "rejected",
]);

interface LeadMapInput {
  companyName: string;
  email: string;
  source: string;
  initialAction: AllowedAction;
  status: string;
  decisionMaker?: string;
  website?: string;
  contextNotes?: string;
}

type ValidationResult =
  | { valid: true; data: LeadMapInput; error?: never }
  | { valid: false; error: string; data?: never };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const ipHits = new Map<string, RateLimitEntry>();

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

function verifyHmacSignature(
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

function isAllowedAction(value: unknown): value is AllowedAction {
  return (
    typeof value === "string" &&
    (ALLOWED_ACTIONS as readonly string[]).includes(value)
  );
}

function cleanOptionalText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateLeadPayload(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, error: "Corpo da requisição inválido." };
  }

  const obj = raw as Record<string, unknown>;
  const companyName =
    cleanOptionalText(obj.company_name) || cleanOptionalText(obj.companyName);
  const email = cleanOptionalText(obj.email)?.toLowerCase();
  const source =
    cleanOptionalText(obj.source) ||
    cleanOptionalText(obj.origem) ||
    "comando-rd";

  const candidateAction = obj.initialAction ?? obj.initial_action;
  const initialAction: AllowedAction = isAllowedAction(candidateAction)
    ? candidateAction
    : "lead_enrichment";

  const rawStatus = (cleanOptionalText(obj.status) || "pending").toLowerCase();
  const status = ALLOWED_LEAD_STATUSES.has(rawStatus) ? rawStatus : "pending";

  if (!companyName || companyName.length < 2) {
    return { valid: false, error: "Nome da empresa é obrigatório." };
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    return { valid: false, error: "E-mail válido é obrigatório." };
  }

  return {
    valid: true,
    data: {
      companyName,
      email,
      source,
      initialAction,
      status,
      decisionMaker: cleanOptionalText(obj.decision_maker),
      website: cleanOptionalText(obj.website),
      contextNotes:
        cleanOptionalText(obj.notes) || cleanOptionalText(obj.contextNotes),
    },
  };
}

function getSupabaseClient(): SupabaseClient | null {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !url.trim() || !key || !key.trim()) {
    return null;
  }

  return createClient(url.trim(), key.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
      req.headers.get("x-hmac-signature") ||
      req.headers.get("x-signature");

    if (!verifyHmacSignature(rawBody, signature, secret)) {
      return NextResponse.json(
        { error: "Assinatura HMAC inválida ou ausente." },
        { status: 401 }
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return NextResponse.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    const validation = validateLeadPayload(parsedBody);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { data } = validation;
    const notesParts: string[] = [
      `origem:${data.source}`,
      `acao:${data.initialAction}`,
    ];
    if (data.contextNotes) {
      notesParts.push(data.contextNotes);
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Configuração do Supabase em falta no servidor." },
        { status: 500 }
      );
    }

    const { data: inserted, error } = await supabase
      .from("leads")
      .insert({
        company_name: data.companyName,
        email: data.email,
        status: data.status,
        decision_maker: data.decisionMaker ?? null,
        website: data.website ?? null,
        notes: notesParts.join(" | "),
      })
      .select()
      .single();

    if (error) {
      console.error("[leads] Erro ao inserir lead:", error);
      return NextResponse.json(
        { error: "Falha ao gravar lead na base de dados." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, lead: inserted }, { status: 201 });
  } catch (err) {
    console.error("[leads] Erro interno:", err);
    return NextResponse.json(
      { error: "Erro interno na rota de leads." },
      { status: 500 }
    );
  }
}

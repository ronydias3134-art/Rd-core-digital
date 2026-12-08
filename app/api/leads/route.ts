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

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function getClientIdentifier(req: NextRequest): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown-client";
}

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const current = rateLimitStore.get(clientKey);

  if (!current || now > current.resetAt) {
    rateLimitStore.set(clientKey, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return false;
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }

  current.count += 1;
  return false;
}

function verifyHmacSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WEBHOOK_HMAC_SECRET || process.env.LEADS_HMAC_SECRET;
  if (!secret || !signatureHeader) {
    return false;
  }

  const normalizedHeader = signatureHeader.replace(/^sha256=/i, "").trim();
  if (!normalizedHeader) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const actualBuf = Buffer.from(normalizedHeader, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function isAllowedAction(value: unknown): value is AllowedAction {
  return typeof value === "string" && (ALLOWED_ACTIONS as readonly string[]).includes(value);
}

function normalizeLeadPayload(body: Record<string, unknown>): LeadMapInput | null {
  const companyName =
    typeof body.company_name === "string"
      ? body.company_name.trim()
      : typeof body.companyName === "string"
        ? body.companyName.trim()
        : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const source =
    typeof body.source === "string" && body.source.trim()
      ? body.source.trim()
      : "comando_rd";

  const rawAction = body.initial_action ?? body.initialAction ?? "lead_enrichment";
  const initialAction: AllowedAction = isAllowedAction(rawAction)
    ? rawAction
    : "lead_enrichment";

  const rawStatus =
    typeof body.status === "string" && body.status.trim()
      ? body.status.trim().toLowerCase()
      : "pending";
  const status = ALLOWED_LEAD_STATUSES.has(rawStatus) ? rawStatus : "pending";

  if (!companyName || !email || !email.includes("@")) {
    return null;
  }

  return {
    companyName,
    email,
    source,
    initialAction,
    status,
    decisionMaker:
      typeof body.decision_maker === "string"
        ? body.decision_maker.trim()
        : typeof body.decisionMaker === "string"
          ? body.decisionMaker.trim()
          : undefined,
    website: typeof body.website === "string" ? body.website.trim() : undefined,
    contextNotes:
      typeof body.context_notes === "string"
        ? body.context_notes.trim()
        : typeof body.contextNotes === "string"
          ? body.contextNotes.trim()
          : undefined,
  };
}

export async function POST(req: NextRequest) {
  try {
    const clientKey = getClientIdentifier(req);
    if (isRateLimited(clientKey)) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429 }
      );
    }

    const rawBody = await req.text();
    const signature =
      req.headers.get("x-signature-hmac-sha256") ||
      req.headers.get("x-hub-signature-256") ||
      req.headers.get("x-signature");

    if (!verifyHmacSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Invalid or missing signature" },
        { status: 401 }
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      return NextResponse.json(
        { error: "Payload must be an object" },
        { status: 400 }
      );
    }

    const leadInput = normalizeLeadPayload(parsedBody as Record<string, unknown>);
    if (!leadInput) {
      return NextResponse.json(
        { error: "Missing or invalid required fields" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Database configuration error" },
        { status: 500 }
      );
    }

    const { data, error } = await supabase
      .from("leads")
      .insert([
        {
          company_name: leadInput.companyName,
          email: leadInput.email,
          source: leadInput.source,
          initial_action: leadInput.initialAction,
          status: leadInput.status,
          decision_maker: leadInput.decisionMaker ?? null,
          website: leadInput.website ?? null,
          context_notes: leadInput.contextNotes ?? null,
        },
      ])
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to persist lead" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, lead: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const clientKey = getClientIdentifier(req);
  if (isRateLimited(clientKey)) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429 }
    );
  }

  return NextResponse.json(
    { ok: true, service: "leads-endpoint", status: "active" },
    { status: 200 }
  );
}
9

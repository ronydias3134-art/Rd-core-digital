import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIN_INTERVAL_MS = 40_000;
const MAX_BATCH_SIZE = 10;
const MAX_DAILY_CAP = 30;
const ALLOWED_QUEUE_STATUSES = new Set([
  "pending_approval",
  "approved",
  "rejected",
]);

function safeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getOperatorSecret(): string {
  const candidates = [
    process.env.OPERATOR_DECISION_KEY,
    process.env.API_HMAC_SECRET,
    process.env.WEBHOOK_HMAC_SECRET,
  ];

  for (const raw of candidates) {
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return "";
}

function isAuthorized(req: NextRequest): boolean {
  const secret = getOperatorSecret();
  if (!secret) return false;

  const provided = (req.headers.get("x-operator-key") || "").trim();
  if (!provided) return false;

  return safeEqualUtf8(provided, secret);
}

function isWeekendUTC(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

function sleepSafe(ms: number): Promise<void> {
  const safeMs = Math.max(ms, MIN_INTERVAL_MS);
  return new Promise((resolve) => setTimeout(resolve, safeMs));
}

function getSupabaseConfig(): {
  url: string;
  headers: Record<string, string>;
} | null {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!url || !serviceKey) {
    return null;
  }

  return {
    url,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorized(req)) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const sb = getSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: "Configuração do Supabase em falta no servidor." },
        { status: 500 }
      );
    }

    const rawStatus = (
      req.nextUrl.searchParams.get("status") || "pending_approval"
    )
      .trim()
      .toLowerCase();

    const filterStatus = ALLOWED_QUEUE_STATUSES.has(rawStatus)
      ? rawStatus
      : "pending_approval";

    const queryUrl = `${sb.url}/rest/v1/robot_action_queue?approval_status=eq.${encodeURIComponent(
      filterStatus
    )}&order=created_at.desc&limit=25`;

    const response = await fetch(queryUrl, {
      method: "GET",
      headers: sb.headers,
      cache: "no-store",
    });

    const bodyText = await response.text();
    let items: unknown = [];
    try {
      items = bodyText ? JSON.parse(bodyText) : [];
    } catch {
      return NextResponse.json(
        { error: "Resposta inválida ao consultar a fila." },
        { status: 502 }
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        {
          error: "Falha ao consultar a fila de operações.",
          details: items,
        },
        { status: response.status }
      );
    }

    const now = new Date();
    return NextResponse.json(
      {
        ok: true,
        status: filterStatus,
        guardrails: {
          minIntervalMs: MIN_INTERVAL_MS,
          maxBatchSize: MAX_BATCH_SIZE,
          maxDailyCap: MAX_DAILY_CAP,
          isWeekendUTC: isWeekendUTC(now),
          manualApprovalRequired: true,
        },
        items,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[operation-queue] Erro interno:", err);
    return NextResponse.json(
      { error: "Erro interno na fila de operações." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isAuthorized(req)) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const sb = getSupabaseConfig();
    if (!sb) {
      return NextResponse.json(
        { error: "Configuração do Supabase em falta no servidor." },
        { status: 500 }
      );
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return NextResponse.json(
        { error: "Dados inválidos." },
        { status: 400 }
      );
    }

    const body = payload as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action.trim() : "";

    if (action === "pace_check") {
      const requestedMs =
        typeof body.waitMs === "number" && Number.isFinite(body.waitMs)
          ? Math.min(Math.max(Math.floor(body.waitMs), MIN_INTERVAL_MS), 120_000)
          : MIN_INTERVAL_MS;
      await sleepSafe(requestedMs);
      return NextResponse.json(
        { ok: true, pacedMs: requestedMs },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Execução externa bloqueada sem aprovação manual explícita (Sim / Não).",
      },
      { status: 403 }
    );
  } catch (err) {
    console.error("[operation-queue] Erro interno no POST:", err);
    return NextResponse.json(
      { error: "Erro interno na fila de operações." },
      { status: 500 }
    );
  }
}

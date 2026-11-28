import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set(["pending_approval", "approved", "rejected"]);
const MAX_BATCH_SIZE = 10;
const MIN_INTERVAL_MS = 40_000;
const MAX_DAILY_CAP = 30;

type QueueRow = {
  id: string;
  lead_id: string | null;
  action_type: string;
  approval_status: string;
  operator_decision_at: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
};

type LeadRow = {
  id: string;
  company_name: string | null;
  email: string | null;
  source: string | null;
  status: string | null;
};

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getOperatorSecret(): string {
  return (
    process.env.OPERATOR_DECISION_KEY?.trim() ||
    process.env.API_HMAC_SECRET?.trim() ||
    ""
  );
}

function isAuthorized(req: NextRequest): boolean {
  const secret = getOperatorSecret();
  if (!secret) return false;
  const provided = req.headers.get("x-operator-key")?.trim() || "";
  return safeEqual(provided, secret);
}

function getSupabaseConfig(): { url: string; headers: Record<string, string> } | null {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const url = rawUrl.replace(/\/+$/, "");
  if (!url || !serviceKey) return null;

  return {
    url,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
  };
}

function isWeekendUtc(date = new Date()): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

function sanitizeUuid(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(trimmed) ? trimmed : "";
}

async function fetchLeadsMap(
  sb: { url: string; headers: Record<string, string> },
  leadIds: string[]
): Promise> {
  const map = new Map<string, LeadRow>();
  if (leadIds.length === 0) return map;

  const uniqueIds = Array.from(new Set(leadIds));
  const encodedIn = encodeURIComponent(`(${uniqueIds.join(",")})`);
  const leadsUrl = `${sb.url}/rest/v1/b2b_leads?id=in.${encodedIn}&select=id,company_name,email,source,status`;

  const res = await fetch(leadsUrl, { headers: sb.headers, cache: "no-store" });
  if (!res.ok) return map;

  const rows = (await res.json()) as LeadRow[];
  for (const row of rows) {
    if (row?.id) {
      map.set(String(row.id), row);
    }
  }
  return map;
}

export async function GET(req: NextRequest) {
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

  try {
    const requestedStatus =
      req.nextUrl.searchParams.get("status")?.trim() || "pending_approval";
    const status = ALLOWED_STATUSES.has(requestedStatus)
      ? requestedStatus
      : "pending_approval";

    const queueUrl = `${sb.url}/rest/v1/robot_action_queue?approval_status=eq.${encodeURIComponent(
      status
    )}&order=created_at.desc&limit=25`;

    const qRes = await fetch(queueUrl, { headers: sb.headers, cache: "no-store" });
    if (!qRes.ok) {
      return NextResponse.json(
        { error: "Falha ao consultar a fila de aprovação." },
        { status: 502 }
      );
    }

    const queueItems = (await qRes.json()) as QueueRow[];
    const leadIds = queueItems
      .map((item) => item.lead_id)
      .filter((id): id is string => Boolean(id));

    const leadsMap = await fetchLeadsMap(sb, leadIds);

    const items = queueItems.map((item) => ({
      ...item,
      lead: item.lead_id ? leadsMap.get(String(item.lead_id)) || null : null,
    }));

    return NextResponse.json({ ok: true, status, items }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Erro interno ao ler a fila operacional." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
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

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  // Fluxo A: bloqueio explícito de disparo quando confirmDispatch não é verdadeiro
  if (body.confirmDispatch !== undefined || body.dispatch === true) {
    if (body.confirmDispatch !== true) {
      return NextResponse.json(
        {
          error:
            "Aprovação humana obrigatória: disparo bloqueado (confirmDispatch deve ser true).",
        },
        { status: 423 }
      );
    }

    if (isWeekendUtc() && body.allowWeekend !== true) {
      return NextResponse.json(
        {
          error:
            "Bloqueio de fim de semana ativo: sem envios externos sem autorização expressa.",
        },
        { status: 423 }
      );
    }

    const rawIds = Array.isArray(body.ids) ? body.ids : [];
    const validIds = rawIds
      .map((item) => sanitizeUuid(item))
      .filter((id): id is string => Boolean(id));

    if (validIds.length === 0) {
      return NextResponse.json(
        { error: "Nenhum ID de item aprovado válido fornecido para despacho." },
        { status: 400 }
      );
    }

    if (validIds.length > MAX_BATCH_SIZE) {
      return NextResponse.json(
        {
          error: `Limite de lote excedido: máximo de ${MAX_BATCH_SIZE} itens por bloco.`,
          maxBatchSize: MAX_BATCH_SIZE,
          maxDailyCap: MAX_DAILY_CAP,
          minIntervalMs: MIN_INTERVAL_MS,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        mode: "dispatch_ready",
        approvedIds: validIds,
        cadence: {
          batchSize: validIds.length,
          maxBatchSize: MAX_BATCH_SIZE,
          minIntervalMs: MIN_INTERVAL_MS,
          maxDailyCap: MAX_DAILY_CAP,
        },
      },
      { status: 200 }
    );
  }

  // Fluxo B: decisão humana (approved / rejected) sobre item em pending_approval
  const id = sanitizeUuid(body.id);
  const decision = typeof body.decision === "string" ? body.decision.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 400) : "";

  if (!id) {
    return NextResponse.json(
      { error: "ID da linha inválido ou em falta." },
      { status: 400 }
    );
  }

  if (decision !== "approved" && decision !== "rejected") {
    return NextResponse.json(
      { error: "Decisão inválida. Usa apenas 'approved' ou 'rejected'." },
      { status: 400 }
    );
  }

  try {
    const fetchUrl = `${sb.url}/rest/v1/robot_action_queue?id=eq.${encodeURIComponent(
      id
    )}&select=id,lead_id,action_type,approval_status,operator_decision_at,payload,created_at`;

    const curRes = await fetch(fetchUrl, { headers: sb.headers, cache: "no-store" });
    if (!curRes.ok) {
      return NextResponse.json(
        { error: "Falha ao consultar item na fila." },
        { status: 502 }
      );
    }

    const existingRows = (await curRes.json()) as QueueRow[];
    if (existingRows.length === 0) {
      return NextResponse.json(
        { error: "Item não encontrado na fila." },
        { status: 404 }
      );
    }

    const current = existingRows[0];
    if (current.approval_status !== "pending_approval") {
      return NextResponse.json(
        {
          error: `Item já processado (estado atual: ${current.approval_status}).`,
        },
        { status: 409 }
      );
    }

    const basePayload =
      current.payload &&
      typeof current.payload === "object" &&
      !Array.isArray(current.payload)
        ? current.payload
        : {};

    const nextPayload: Record<string, unknown> = {
      ...basePayload,
      human_decision: decision === "approved" ? "Sim" : "Não",
      decided_by: "Ronny Dias",
      ...(note ? { operator_note: note } : {}),
    };

    const patchUrl = `${sb.url}/rest/v1/robot_action_queue?id=eq.${encodeURIComponent(
      id
    )}&approval_status=eq.pending_approval`;

    const patchRes = await fetch(patchUrl, {
      method: "PATCH",
      headers: {
        ...sb.headers,
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        approval_status: decision,
        operator_decision_at: new Date().toISOString(),
        payload: nextPayload,
      }),
    });

    if (!patchRes.ok) {
      return NextResponse.json(
        { error: "Falha ao atualizar estado na fila." },
        { status: 502 }
      );
    }

    const updatedRows = (await patchRes.json()) as QueueRow[];
    return NextResponse.json(
      { ok: true, item: updatedRows[0] || null },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Erro interno ao registar decisão humana." },
      { status: 500 }
    );
  }
}

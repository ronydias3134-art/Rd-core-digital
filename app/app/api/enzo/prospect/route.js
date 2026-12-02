import { NextResponse } from "next/server";

export async function GET(req) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const expectedKey = process.env.API_HMAC_SECRET || process.env.enzo_api_key;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      {
        ok: false,
        error: "Falta SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY no projeto."
      },
      { status: 500 }
    );
  }

  const providedKey =
    req.headers.get("x-api-key") ||
    req.headers.get("x-enzo-key") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");

  if (!expectedKey || providedKey !== expectedKey) {
    return NextResponse.json(
      { ok: false, error: "Chave de acesso inválida ou em falta." },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    agent: "Enzo",
    ecosystem: "Comando RD",
    mode: "prospecting_core_no_gemini",
    market_policy: "external_only_no_cv_initial",
    approval_rule: "explicit_yes_no_required_before_external_action"
  });
}

export async function POST(req) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const expectedKey = process.env.API_HMAC_SECRET || process.env.enzo_api_key;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      {
        ok: false,
        error: "Falta SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY no projeto."
      },
      { status: 500 }
    );
  }

  const providedKey =
    req.headers.get("x-api-key") ||
    req.headers.get("x-enzo-key") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");

  if (!expectedKey || providedKey !== expectedKey) {
    return NextResponse.json(
      { ok: false, error: "Chave de acesso inválida ou em falta." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const {
    title = "Prospeção externa B2B/OaaS",
    objective = "Identificar e qualificar alvos fora de Cabo Verde",
    target_market = "external_non_cv",
    requires_approval = true,
    approved_by_user = false
  } = body || {};

  if (target_market === "cv_domestic") {
    return NextResponse.json(
      {
        ok: false,
        error: "Mercado interno de Cabo Verde bloqueado nesta fase inicial do Comando RD."
      },
      { status: 400 }
    );
  }

  if (requires_approval && !approved_by_user) {
    return NextResponse.json({
      ok: true,
      status: "pending_user_approval",
      agent: "Enzo",
      message:
        "Tarefa registada em modo de espera: aguarda confirmação explícita (Sim/Não) antes de executar ação externa."
    });
  }

  try {
    const logRes = await fetch(`${supabaseUrl}/rest/v1/enzo_logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        level: "info",
        message: `[Enzo Prospeção] ${String(title).slice(0, 100)} | Mercado: ${String(target_market).slice(0, 40)} | Objetivo: ${String(objective).slice(0, 140)}`
      })
    });

    if (!logRes.ok) {
      const errDetail = await logRes.text();
      return NextResponse.json(
        {
          ok: false,
          error: "Falha ao gravar registo em enzo_logs no Supabase.",
          detail: errDetail.slice(0, 200)
        },
        { status: 502 }
      );
    }

    const savedLog = await logRes.json();

    return NextResponse.json({
      ok: true,
      status: "executed_and_logged",
      agent: "Enzo",
      ecosystem: "Comando RD",
      log: savedLog
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "Erro interno ao processar tarefa no Enzo.",
        detail: String(err?.message || err).slice(0, 200)
      },
      { status: 500 }
    );
  }
}

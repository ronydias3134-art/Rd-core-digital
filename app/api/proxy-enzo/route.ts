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

interface EnzoQueueItem {
  id: string;
  company_name: string;
  decision_maker: string;
  email: string;
  website: string;
  status: "pending" | "contacted" | "qualified" | "closed" | "rejected";
  notes: string;
  objective: string;
  similarityScore?: number;
  matchReason?: string;
}

interface EnzoLiveRuntime {
  currentTask: string;
  nextTask: string;
  lastError: string | null;
  lastReply: string | null;
  queueIndex: number;
  queue: EnzoQueueItem[];
}

interface DispatchResult {
  sent: boolean;
  skippedNoTarget?: boolean;
  status?: number;
  error?: string;
}

const CANDIDATE_COMPANIES: Array<
  Omit<EnzoQueueItem, "similarityScore" | "matchReason">
> = [
  {
    id: "task-1",
    company_name: "Nordic OaaS Growth Studio",
    decision_maker: "Mikkel Lind",
    email: "hello@nordicoaasgrowth.example",
    website: "https://nordicoaasgrowth.example",
    status: "pending",
    notes:
      "Mercado externo — operação OaaS e produtos digitais com automação de funil e workflows.",
    objective:
      "Selecionada por alta afinidade com operação OaaS e automação em mercados externos.",
  },
  {
    id: "task-2",
    company_name: "Kestrel Digital Ops Ltd",
    decision_maker: "Hannah Reid",
    email: "ops@kestreldigital.example",
    website: "https://kestreldigital.example",
    status: "pending",
    notes:
      "Mercado externo — operação OaaS focada em automação de processos e receita recorrente.",
    objective:
      "Validar oportunidade externa e avançar para a próxima tarefa da fila.",
  },
  {
    id: "task-3",
    company_name: "Verbena Workflow Labs",
    decision_maker: "Lucas Meyer",
    email: "lucas@verbenaworkflow.example",
    website: "https://verbenaworkflow.example",
    status: "pending",
    notes:
      "Mercado externo — equipa digital com foco em operações OaaS e automação B2B.",
    objective:
      "Decidir Sim ou Não e chamar a tarefa seguinte na fila do Enzo.",
  },
  {
    id: "task-4",
    company_name: "Brightline MicroOaaS Co",
    decision_maker: "Claire Bennett",
    email: "claire@brightlinemicrooaas.example",
    website: "https://brightlinemicrooaas.example",
    status: "pending",
    notes:
      "Mercado externo — criação de produtos digitais e automação de aquisição OaaS.",
    objective:
      "Avaliar afinidade com ecossistema OaaS externo.",
  },
];

function isDomesticCaboVerde(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("cabo verde") ||
    lower.includes("mindelo") ||
    lower.includes("são vicente") ||
    lower.includes("sao vicente") ||
    lower.includes("santo antão") ||
    lower.includes("santo antao") ||
    lower.includes("praia") ||
    lower.includes(".cv")
  );
}

function scoreSimilarityToUs(
  item: Omit<EnzoQueueItem, "similarityScore" | "matchReason">
): { score: number; reason: string } {
  const combined =
    `${item.company_name} ${item.notes} ${item.website} ${item.email}`.toLowerCase();

  if (isDomesticCaboVerde(combined)) {
    return {
      score: -100,
      reason: "Excluído: foco atual é estritamente mercados externos.",
    };
  }

  let score = 0;
  const reasons: string[] = [];

  const digitalKeywords = [
    "oaas",
    "digital",
    "automação",
    "automacao",
    "workflow",
    "produto",
    "software",
    "web",
    "ai",
    "recorrente",
  ];
  const matchedKeywords = digitalKeywords.filter((kw) =>
    combined.includes(kw)
  );
  if (matchedKeywords.length > 0) {
    score += matchedKeywords.length * 15;
    reasons.push(`afinidade OaaS (${matchedKeywords.slice(0, 3).join(", ")})`);
  }

  if (combined.includes("mercado externo") || combined.includes("b2b")) {
    score += 20;
    reasons.push("alinhado com mercado externo");
  }

  if (item.email && item.email.includes("@")) {
    score += 10;
  }
  if (item.website && item.website.startsWith("http")) {
    score += 10;
  }
  if (item.decision_maker && item.decision_maker.trim().length > 0) {
    score += 10;
    reasons.push("decisor identificado");
  }

  return {
    score,
    reason:
      reasons.length > 0
        ? `Melhor correspondência: ${reasons.join(" + ")}.`
        : "Candidato externo avaliado pelo Enzo.",
  };
}

function buildRankedQueue(
  candidates: Array<Omit<EnzoQueueItem, "similarityScore" | "matchReason">>
): EnzoQueueItem[] {
  return candidates
    .map((item) => {
      const evaluated = scoreSimilarityToUs(item);
      return {
        ...item,
        similarityScore: evaluated.score,
        matchReason: evaluated.reason,
      };
    })
    .filter((item) => (item.similarityScore ?? 0) >= 0)
    .sort((a, b) => (b.similarityScore ?? 0) - (a.similarityScore ?? 0));
}

const globalForEnzoProxy = globalThis as typeof globalThis & {
  __enzoProxyRuntime?: EnzoLiveRuntime;
};

function getEnzoRuntime(): EnzoLiveRuntime {
  if (!globalForEnzoProxy.__enzoProxyRuntime) {
    const ranked = buildRankedQueue(CANDIDATE_COMPANIES);
    const bestFirst = ranked[0];
    const second = ranked[1];

    globalForEnzoProxy.__enzoProxyRuntime = {
      currentTask: `Enzo selecionou a melhor empresa para ti (Sim/Não): ${bestFirst.company_name}`,
      nextTask: second
        ? `Após Sim/Não, apresentar próxima selecionada: ${second.company_name}`
        : "Pesquisar novo lote de empresas externas",
      lastError: null,
      lastReply: bestFirst.matchReason || null,
      queueIndex: 0,
      queue: ranked,
    };
  }
  return globalForEnzoProxy.__enzoProxyRuntime;
}

function getActiveQueueItem(rt: EnzoLiveRuntime): EnzoQueueItem {
  if (rt.queue.length === 0) {
    rt.queue = buildRankedQueue(CANDIDATE_COMPANIES);
  }
  if (rt.queueIndex < 0 || rt.queueIndex >= rt.queue.length) {
    rt.queueIndex = 0;
  }
  return rt.queue[rt.queueIndex];
}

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

function resolveOutreachWebhookUrl(): string | null {
  const raw = process.env.OUTREACH_WEBHOOK_URL?.trim();
  if (!raw) return null;
  return raw;
}

async function postSignedJson(
  url: string,
  payload: Record<string, unknown>,
  secret: string | null
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const serializedBody = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (secret) {
    headers["x-signature-256"] = `sha256=${signPayload(serializedBody, secret)}`;
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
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

  return {
    ok: response.ok,
    status: response.status,
    data: parsedBody,
  };
}

async function forwardLeadToSecureEndpoint(
  payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  conflict?: boolean;
  status: number;
  data: unknown;
  error?: string;
}> {
  const secret = resolveHmacSecret();
  if (!secret) {
    return {
      ok: false,
      status: 500,
      data: null,
      error: "Segredo HMAC não configurado no servidor.",
    };
  }

  const endpointUrl = resolveTargetEndpoint();
  const result = await postSignedJson(endpointUrl, payload, secret);

  if (result.status === 409) {
    return {
      ok: true,
      conflict: true,
      status: 409,
      data: result.data,
    };
  }

  if (!result.ok) {
    return {
      ok: false,
      status: result.status,
      data: result.data,
      error: `Falha no endpoint seguro (HTTP ${result.status}).`,
    };
  }

  return {
    ok: true,
    conflict: false,
    status: result.status,
    data: result.data,
  };
}

async function dispatchApprovedMessage(
  payload: Record<string, unknown>
): Promise<DispatchResult> {
  const webhookUrl = resolveOutreachWebhookUrl();
  if (!webhookUrl) {
    return {
      sent: false,
      skippedNoTarget: true,
      error: "OUTREACH_WEBHOOK_URL não configurado no ambiente.",
    };
  }

  const secret = resolveHmacSecret();
  const messagePayload: Record<string, unknown> = {
    event: "lead.approved_and_send",
    sent_at: new Date().toISOString(),
    ...payload,
  };

  try {
    const res = await postSignedJson(webhookUrl, messagePayload, secret);
    if (!res.ok) {
      return {
        sent: false,
        status: res.status,
        error: `Falha no envio da mensagem (HTTP ${res.status}).`,
      };
    }
    return {
      sent: true,
      status: res.status,
    };
  } catch (err) {
    return {
      sent: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro de rede ao disparar mensagem após aprovação.",
    };
  }
}

export async function GET(req: NextRequest) {
  const rt = getEnzoRuntime();
  const currentItem = getActiveQueueItem(rt);
  const nextItem = rt.queue[(rt.queueIndex + 1) % rt.queue.length];
  const stream = req.nextUrl.searchParams.get("stream");

  return NextResponse.json(
    {
      ok: true,
      stream: stream || "default",
      currentTask: rt.currentTask,
      nextTask: rt.nextTask,
      lastError: rt.lastError,
      reply: rt.lastReply,
      queueItem: currentItem,
      upcomingQueueItem: nextItem,
      queuePosition: `${rt.queueIndex + 1}/${rt.queue.length}`,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rt = getEnzoRuntime();

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      rt.lastError = "Corpo JSON inválido no proxy do Enzo.";
      return NextResponse.json(
        { error: "Corpo JSON inválido." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      rt.lastError = "Dados inválidos recebidos no proxy do Enzo.";
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;

    if (input.action === "command") {
      const commandText = readOptionalText(input.command) || "";
      if (!commandText) {
        return NextResponse.json(
          { error: "O comando para o Enzo não pode estar vazio." },
          { status: 400 }
        );
      }

      const activeItem = getActiveQueueItem(rt);
      rt.currentTask = `Enzo a processar comando: "${commandText}"`;
      rt.nextTask = `Manter "${activeItem.company_name}" pronto para Sim/Não`;
      rt.lastReply = `Comando recebido: "${commandText}". Empresa selecionada com maior afinidade: ${activeItem.company_name} (${activeItem.matchReason || "foco externo"}).`;
      rt.lastError = null;

      return NextResponse.json(
        {
          ok: true,
          currentTask: rt.currentTask,
          nextTask: rt.nextTask,
          reply: rt.lastReply,
          queueItem: activeItem,
          queuePosition: `${rt.queueIndex + 1}/${rt.queue.length}`,
        },
        { status: 200 }
      );
    }

    if (input.action === "decision") {
      const approved = Boolean(input.approved);
      const currentQueueItem = getActiveQueueItem(rt);
      const rawItem =
        input.item && typeof input.item === "object" && !Array.isArray(input.item)
          ? (input.item as Record<string, unknown>)
          : {};

      const companyName =
        readOptionalText(rawItem.company_name) ||
        readOptionalText(rawItem.company) ||
        currentQueueItem.company_name;
      const email = readOptionalText(rawItem.email) || currentQueueItem.email;
      const rawStatus =
        readOptionalText(rawItem.status) || currentQueueItem.status;
      const normalizedStatus = rawStatus.toLowerCase();

      if (!ALLOWED_LEAD_STATUSES.has(normalizedStatus)) {
        rt.lastError = "Estado de lead inválido na decisão.";
        return NextResponse.json(
          { error: "Estado de lead inválido." },
          { status: 400 }
        );
      }

      const outboundPayload: Record<string, unknown> = {
        company_name: companyName,
        email,
        status: normalizedStatus,
        origem: "enzo-autonomous-selector",
        decision: approved ? "Sim" : "Não",
        approved,
        confirm: approved,
        send_message: approved,
      };

      const decisionMaker = readOptionalText(rawItem.decision_maker);
      if (decisionMaker) outboundPayload.decision_maker = decisionMaker;

      const website = readOptionalText(rawItem.website);
      if (website) outboundPayload.website = website;

      const notes = readOptionalText(rawItem.notes);
      if (notes) outboundPayload.notes = notes;

      let wasConflict = false;
      let dispatchResult: DispatchResult = { sent: false };

      if (approved) {
        if (!companyName || !email || !isValidEmail(email)) {
          rt.lastError =
            "Empresa ou e-mail inválido ao tentar aprovar com Sim.";
          return NextResponse.json(
            { error: "Empresa e e-mail válido são obrigatórios." },
            { status: 400 }
          );
        }

        rt.currentTask = `Aprovado "Sim" para ${companyName} — a registar e enviar mensagem`;
        rt.nextTask = "Selecionar e carregar imediatamente a próxima empresa";

        const forwarded = await forwardLeadToSecureEndpoint(outboundPayload);
        if (!forwarded.ok) {
          rt.lastError =
            forwarded.error ||
            `Falha ao encaminhar aprovação de ${companyName} (HTTP ${forwarded.status}).`;
          rt.currentTask = `Falha ao processar aprovação de ${companyName}`;
          return NextResponse.json(
            {
              ok: false,
              status: forwarded.status,
              error: rt.lastError,
              data: forwarded.data,
            },
            { status: forwarded.status }
          );
        }
        wasConflict = Boolean(forwarded.conflict);
        dispatchResult = await dispatchApprovedMessage(outboundPayload);
      }

      rt.queueIndex = (rt.queueIndex + 1) % rt.queue.length;
      const nextQueueItem = getActiveQueueItem(rt);
      const followingItem = rt.queue[(rt.queueIndex + 1) % rt.queue.length];

      const regPart = wasConflict
        ? `"${companyName}" já constava registado (sem duplicar)`
        : `"${companyName}" registado`;

      const sendPart = !approved
        ? "descartado"
        : dispatchResult.sent
          ? "mensagem enviada"
          : dispatchResult.skippedNoTarget
            ? "envio pendente (OUTREACH_WEBHOOK_URL não configurado)"
            : `falha no envio (${dispatchResult.error || "erro"})`;

      rt.currentTask = `Próxima selecionada pelo Enzo (Sim/Não): ${nextQueueItem.company_name}`;
      rt.nextTask = followingItem
        ? `Após esta decisão, apresentar: ${followingItem.company_name}`
        : "Pesquisar novo lote de empresas externas";
      rt.lastReply = approved
        ? `Aprovado (Sim): ${regPart}; ${sendPart}. Próxima empresa selecionada: ${nextQueueItem.company_name}.`
        : `Marcado (Não): "${companyName}" ${sendPart}. Próxima empresa selecionada: ${nextQueueItem.company_name}.`;
      rt.lastError =
        approved && !dispatchResult.sent && !dispatchResult.skippedNoTarget
          ? dispatchResult.error || null
          : null;

      return NextResponse.json(
        {
          ok: true,
          approved,
          conflict: wasConflict,
          messageSent: dispatchResult.sent,
          dispatch: dispatchResult,
          savedItem: approved
            ? {
                ...outboundPayload,
                status: dispatchResult.sent ? "contacted" : normalizedStatus,
              }
            : null,
          queueItem: nextQueueItem,
          upcomingQueueItem: followingItem,
          queuePosition: `${rt.queueIndex + 1}/${rt.queue.length}`,
          currentTask: rt.currentTask,
          nextTask: rt.nextTask,
          reply: rt.lastReply,
          ...(rt.lastError ? { warning: rt.lastError } : {}),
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

    if ("decision" in input) outboundPayload.decision = input.decision;
    if ("approved" in input) outboundPayload.approved = input.approved;
    if ("confirm" in input) outboundPayload.confirm = input.confirm;

    const decisionMaker = readOptionalText(input.decision_maker);
    if (decisionMaker) outboundPayload.decision_maker = decisionMaker;

    const website = readOptionalText(input.website);
    if (website) outboundPayload.website = website;

    const notes = readOptionalText(input.notes);
    if (notes) outboundPayload.notes = notes;

    const forwarded = await forwardLeadToSecureEndpoint(outboundPayload);
    if (!forwarded.ok) {
      rt.lastError =
        forwarded.error || `Falha no proxy do Enzo (HTTP ${forwarded.status}).`;
      rt.currentTask = `Falha ao enviar lead "${companyName}"`;
    } else {
      rt.lastError = null;
      rt.currentTask = forwarded.conflict
        ? `Lead "${companyName}" já registado (409 tratado)`
        : `Lead "${companyName}" enviado ao endpoint seguro`;
      rt.nextTask = "Aguardar próxima tarefa ou comando";
    }

    return NextResponse.json(
      {
        ok: forwarded.ok,
        conflict: Boolean(forwarded.conflict),
        status: forwarded.status,
        data: forwarded.data,
        ...(forwarded.error ? { error: forwarded.error } : {}),
      },
      { status: forwarded.ok ? 200 : forwarded.status }
    );
  } catch (error) {
    console.error("[proxy-enzo] Falha no encaminhamento:", error);
    rt.lastError = "Erro interno no proxy do Enzo.";
    return NextResponse.json(
      { error: "Erro interno no proxy do Enzo." },
      { status: 500 }
    );
  }
}

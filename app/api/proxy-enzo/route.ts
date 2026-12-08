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
  emailSubject: string;
  emailBody: string;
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
  provider?: "resend" | "webhook";
  status?: number;
  error?: string;
}

function buildDefaultOutreachMessage(params: {
  company_name: string;
  decision_maker: string;
  notes: string;
}): { subject: string; body: string } {
  const firstName =
    params.decision_maker.trim().split(/\s+/)[0] || "Team";
  const subject = `Operational automation & workflow scaling for ${params.company_name}`;
  const body = [
    `Hi ${firstName},`,
    ``,
    `I reviewed ${params.company_name}'s digital operations and noticed strong alignment with our Operational-as-a-Service (OaaS) workflow automation systems.`,
    ``,
    `We build and run automated acquisition, lead-routing, and operational pipelines that cut manual overhead and accelerate recurring revenue without adding headcount.`,
    ``,
    `Would you be open to a brief 10-minute look at a tailored workflow map for ${params.company_name} this week?`,
    ``,
    `Best regards,`,
    `Ronny Dias`,
    `Comando RD · OaaS Operations`,
  ].join("\n");

  return { subject, body };
}

const RAW_CANDIDATES: Array<
  Omit<
    EnzoQueueItem,
    "similarityScore" | "matchReason" | "emailSubject" | "emailBody"
  >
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
  item: Omit<
    EnzoQueueItem,
    "similarityScore" | "matchReason" | "emailSubject" | "emailBody"
  >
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

function buildRankedQueue(): EnzoQueueItem[] {
  return RAW_CANDIDATES.map((item) => {
    const evaluated = scoreSimilarityToUs(item);
    const drafted = buildDefaultOutreachMessage({
      company_name: item.company_name,
      decision_maker: item.decision_maker,
      notes: item.notes,
    });
    return {
      ...item,
      emailSubject: drafted.subject,
      emailBody: drafted.body,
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
    const ranked = buildRankedQueue();
    const bestFirst = ranked[0];
    const second = ranked[1];

    globalForEnzoProxy.__enzoProxyRuntime = {
      currentTask: `Enzo preparou empresa e mensagem (Sim/Não): ${bestFirst.company_name}`,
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
    rt.queue = buildRankedQueue();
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

async function sendImmediatelyToRecipient(params: {
  to: string;
  subject: string;
  body: string;
  leadPayload: Record<string, unknown>;
}): Promise<DispatchResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.OUTREACH_FROM_EMAIL?.trim() || "onboarding@resend.dev";
  const webhookUrl = process.env.OUTREACH_WEBHOOK_URL?.trim();

  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: params.subject,
          text: params.body,
        }),
        cache: "no-store",
      });

      if (!res.ok) {
        const errText = await res.text();
        return {
          sent: false,
          provider: "resend",
          status: res.status,
          error: `Resend recusou o envio (HTTP ${res.status}): ${errText}`,
        };
      }

      return {
        sent: true,
        provider: "resend",
        status: res.status,
      };
    } catch (err) {
      return {
        sent: false,
        provider: "resend",
        error:
          err instanceof Error
            ? err.message
            : "Erro de rede ao enviar via Resend.",
      };
    }
  }

  if (webhookUrl) {
    const secret = resolveHmacSecret();
    try {
      const res = await postSignedJson(
        webhookUrl,
        {
          event: "lead.approved_send_now",
          sent_at: new Date().toISOString(),
          to: params.to,
          subject: params.subject,
          message: params.body,
          ...params.leadPayload,
        },
        secret
      );

      if (!res.ok) {
        return {
          sent: false,
          provider: "webhook",
          status: res.status,
          error: `Webhook de envio falhou (HTTP ${res.status}).`,
        };
      }

      return {
        sent: true,
        provider: "webhook",
        status: res.status,
      };
    } catch (err) {
      return {
        sent: false,
        provider: "webhook",
        error:
          err instanceof Error
            ? err.message
            : "Erro de rede no webhook de envio.",
      };
    }
  }

  return {
    sent: false,
    error:
      "Canal de envio não configurado na Vercel: define RESEND_API_KEY ou OUTREACH_WEBHOOK_URL para o e-mail sair imediatamente.",
  };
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
      rt.nextTask = `Manter "${activeItem.company_name}" e mensagem prontos para Sim/Não`;
      rt.lastReply = `Comando recebido: "${commandText}". Empresa selecionada: ${activeItem.company_name}. Podes rever a mensagem abaixo e clicar em Sim para enviar já.`;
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
      const decisionMaker =
        readOptionalText(rawItem.decision_maker) ||
        currentQueueItem.decision_maker;
      const website =
        readOptionalText(rawItem.website) || currentQueueItem.website;
      const notes = readOptionalText(rawItem.notes) || currentQueueItem.notes;
      const emailSubject =
        readOptionalText(rawItem.emailSubject) || currentQueueItem.emailSubject;
      const emailBody =
        readOptionalText(rawItem.emailBody) || currentQueueItem.emailBody;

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
        decision_maker: decisionMaker,
        website,
        notes,
        email_subject: emailSubject,
        email_body: emailBody,
        status: approved ? "contacted" : "rejected",
        origem: "enzo-autonomous-selector",
        decision: approved ? "Sim" : "Não",
        approved,
        confirm: approved,
      };

      let wasConflict = false;

      if (approved) {
        if (!companyName || !email || !isValidEmail(email)) {
          rt.lastError = "Empresa ou e-mail do destinatário inválido.";
          return NextResponse.json(
            { error: "Empresa e e-mail válido do destinatário são obrigatórios." },
            { status: 400 }
          );
        }

        if (!emailSubject || !emailBody) {
          rt.lastError = "Assunto e corpo da mensagem são obrigatórios para enviar.";
          return NextResponse.json(
            { error: "Assunto e mensagem não podem estar vazios." },
            { status: 400 }
          );
        }

        rt.currentTask = `A enviar mensagem agora para ${email} (${companyName})`;
        rt.nextTask = "Carregar próxima empresa e mensagem";

        const dispatch = await sendImmediatelyToRecipient({
          to: email,
          subject: emailSubject,
          body: emailBody,
          leadPayload: outboundPayload,
        });

        if (!dispatch.sent) {
          rt.lastError =
            dispatch.error ||
            `Falha ao enviar mensagem imediatamente para ${email}.`;
          rt.currentTask = `Falha no envio imediato para ${email}`;
          return NextResponse.json(
            {
              ok: false,
              error: rt.lastError,
              dispatch,
            },
            { status: 502 }
          );
        }

        const forwarded = await forwardLeadToSecureEndpoint(outboundPayload);
        if (!forwarded.ok) {
          rt.lastError =
            forwarded.error ||
            `Mensagem enviada, mas falhou o registo de ${companyName} (HTTP ${forwarded.status}).`;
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
      }

      rt.queueIndex = (rt.queueIndex + 1) % rt.queue.length;
      const nextQueueItem = getActiveQueueItem(rt);
      const followingItem = rt.queue[(rt.queueIndex + 1) % rt.queue.length];

      rt.currentTask = `Próxima selecionada pelo Enzo (Sim/Não): ${nextQueueItem.company_name}`;
      rt.nextTask = followingItem
        ? `Após esta decisão, apresentar: ${followingItem.company_name}`
        : "Pesquisar novo lote de empresas externas";
      rt.lastReply = approved
        ? `Enviado imediatamente para ${email} (${companyName})${wasConflict ? " · lead já constava registado" : ""}. Próxima empresa carregada: ${nextQueueItem.company_name}.`
        : `Marcado (Não): "${companyName}" descartado sem envio. Próxima empresa carregada: ${nextQueueItem.company_name}.`;
      rt.lastError = null;

      return NextResponse.json(
        {
          ok: true,
          approved,
          conflict: wasConflict,
          messageSent: approved,
          savedItem: approved
            ? {
                ...outboundPayload,
                emailSubject,
                emailBody,
                status: "contacted",
              }
            : null,
          queueItem: nextQueueItem,
          upcomingQueueItem: followingItem,
          queuePosition: `${rt.queueIndex + 1}/${rt.queue.length}`,
          currentTask: rt.currentTask,
          nextTask: rt.nextTask,
          reply: rt.lastReply,
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      { error: "Ação não suportada neste endpoint." },
      { status: 400 }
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

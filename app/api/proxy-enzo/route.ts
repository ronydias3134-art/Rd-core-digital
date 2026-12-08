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
}

interface EnzoLiveRuntime {
  currentTask: string;
  nextTask: string;
  lastError: string | null;
  lastReply: string | null;
  queueIndex: number;
  queue: EnzoQueueItem[];
}

const DEFAULT_ENZO_QUEUE: EnzoQueueItem[] = [
  {
    id: "task-1",
    company_name: "Nordic SaaS Growth Studio",
    decision_maker: "Mikkel Lind",
    email: "hello@nordicsaasgrowth.example",
    website: "https://nordicsaasgrowth.example",
    status: "pending",
    notes:
      "Alvo externo B2B — foco em produto digital e automacao para mercados externos.",
    objective:
      "Aprovar oportunidade externa e avancar imediatamente para o proximo item da fila.",
  },
  {
    id: "task-2",
    company_name: "Kestrel Digital Ops Ltd",
    decision_maker: "Hannah Reid",
    email: "ops@kestreldigital.example",
    website: "https://kestreldigital.example",
    status: "pending",
    notes:
      "Operacao externa com necessidade de automatizar fluxos e acelerar conversao.",
    objective:
      "Validar contacto externo e preparar proxima tarefa de geracao de rendimento.",
  },
  {
    id: "task-3",
    company_name: "Verbena Workflow Labs",
    decision_maker: "Lucas Meyer",
    email: "lucas@verbenaworkflow.example",
    website: "https://verbenaworkflow.example",
    status: "pending",
    notes:
      "Equipa externa em expansao — candidato a produto digital / automacao recorrente.",
    objective:
      "Decidir Sim ou Nao e chamar a tarefa seguinte na fila do Enzo.",
  },
];

const globalForEnzoProxy = globalThis as typeof globalThis & {
  __enzoProxyRuntime?: EnzoLiveRuntime;
};

function getEnzoRuntime(): EnzoLiveRuntime {
  if (!globalForEnzoProxy.__enzoProxyRuntime) {
    const first = DEFAULT_ENZO_QUEUE[0];
    const second = DEFAULT_ENZO_QUEUE[1];
    globalForEnzoProxy.__enzoProxyRuntime = {
      currentTask: `Pronto para tua decisao (Sim/Nao): ${first.company_name}`,
      nextTask: second
        ? `Apos Sim/Nao, apresentar tarefa: ${second.company_name}`
        : "Carregar novo lote de tarefas para rendimento",
      lastError: null,
      lastReply: null,
      queueIndex: 0,
      queue: DEFAULT_ENZO_QUEUE,
    };
  }
  return globalForEnzoProxy.__enzoProxyRuntime;
}

function getActiveQueueItem(rt: EnzoLiveRuntime): EnzoQueueItem {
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

async function forwardLeadToSecureEndpoint(
  payload: Record<string, unknown>
): Promise<{
  ok: boolean;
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
      error: "Segredo HMAC nao configurado no servidor.",
    };
  }

  const serializedBody = JSON.stringify(payload);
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

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      data: parsedBody,
      error: `Falha no endpoint seguro (HTTP ${response.status}).`,
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsedBody,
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
      rt.lastError = "Corpo JSON invalido no proxy do Enzo.";
      return NextResponse.json(
        { error: "Corpo JSON invalido." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      rt.lastError = "Dados invalidos recebidos no proxy do Enzo.";
      return NextResponse.json({ error: "Dados invalidos." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;

    // 1) Contacto direto contigo: envio de comando para o Enzo
    if (input.action === "command") {
      const commandText = readOptionalText(input.command) || "";
      if (!commandText) {
        return NextResponse.json(
          { error: "O comando para o Enzo nao pode estar vazio." },
          { status: 400 }
        );
      }

      const activeItem = getActiveQueueItem(rt);
      rt.currentTask = `Executando comando direto: "${commandText}"`;
      rt.nextTask = `Manter "${activeItem.company_name}" pronto para Sim/Nao e acelerar rendimento`;
      rt.lastReply = `Comando registado: "${commandText}". Enzo focado em rendimento e com "${activeItem.company_name}" pronto para clicares em Sim ou Nao.`;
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

    // 2) Aprovacao/decisao Sim ou Nao na fila preenchida pelo Enzo -> avanca logo para a proxima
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
      const email =
        readOptionalText(rawItem.email) || currentQueueItem.email;
      const rawStatus =
        readOptionalText(rawItem.status) || currentQueueItem.status;
      const normalizedStatus = rawStatus.toLowerCase();

      if (!ALLOWED_LEAD_STATUSES.has(normalizedStatus)) {
        rt.lastError = "Estado de lead invalido na decisao.";
        return NextResponse.json(
          { error: "Estado de lead invalido." },
          { status: 400 }
        );
      }

      const outboundPayload: Record<string, unknown> = {
        company_name: companyName,
        email,
        status: normalizedStatus,
        origem: "enzo-queue-decision",
        decision: approved ? "Sim" : "Nao",
        approved,
        confirm: approved,
      };

      const decisionMaker = readOptionalText(rawItem.decision_maker);
      if (decisionMaker) outboundPayload.decision_maker = decisionMaker;

      const website = readOptionalText(rawItem.website);
      if (website) outboundPayload.website = website;

      const notes = readOptionalText(rawItem.notes);
      if (notes) outboundPayload.notes = notes;

      if (approved) {
        if (!companyName || !email || !isValidEmail(email)) {
          rt.lastError =
            "Empresa ou e-mail invalido ao tentar aprovar com Sim.";
          return NextResponse.json(
            { error: "Empresa e e-mail valido sao obrigatorios." },
            { status: 400 }
          );
        }

        rt.currentTask = `Aprovado "Sim" para ${companyName} — a enviar ao endpoint seguro`;
        rt.nextTask = "Avancar imediatamente para a proxima tarefa da fila";

        const forwarded = await forwardLeadToSecureEndpoint(outboundPayload);
        if (!forwarded.ok) {
          rt.lastError =
            forwarded.error ||
            `Falha ao encaminhar aprovacao de ${companyName} (HTTP ${forwarded.status}).`;
          rt.currentTask = `Falha ao processar aprovacao de ${companyName}`;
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
      }

      // Avanca logo para a proxima tarefa na fila apos Sim ou Nao
      rt.queueIndex = (rt.queueIndex + 1) % rt.queue.length;
      const nextQueueItem = getActiveQueueItem(rt);
      const followingItem = rt.queue[(rt.queueIndex + 1) % rt.queue.length];

      rt.currentTask = `Proxima tarefa pronta (Sim/Nao): ${nextQueueItem.company_name}`;
      rt.nextTask = followingItem
        ? `Apos esta decisao, apresentar: ${followingItem.company_name}`
        : "Preparar proximo item de rendimento";
      rt.lastReply = approved
        ? `Aprovado (Sim): "${companyName}" processado. Proxima tarefa carregada: ${nextQueueItem.company_name}.`
        : `Marcado (Nao): "${companyName}" avancado. Proxima tarefa carregada: ${nextQueueItem.company_name}.`;
      rt.lastError = null;

      return NextResponse.json(
        {
          ok: true,
          approved,
          savedItem: approved ? outboundPayload : null,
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

    // 3) Fluxo padrao de envio de lead (preserva comportamento original)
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

    const forwarded = await forwardLeadToSecureEndpoint(outboundPayload);
    if (!forwarded.ok) {
      rt.lastError =
        forwarded.error || `Falha no proxy do Enzo (HTTP ${forwarded.status}).`;
      rt.currentTask = `Falha ao enviar lead "${companyName}"`;
    } else {
      rt.lastError = null;
      rt.currentTask = `Lead "${companyName}" enviado ao endpoint seguro`;
      rt.nextTask = "Aguardar proxima tarefa ou comando do Ronny";
    }

    return NextResponse.json(
      {
        ok: forwarded.ok,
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

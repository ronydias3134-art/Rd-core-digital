"use client";

import React, { useEffect, useRef, useState } from "react";

type LeadStatus = "pending" | "contacted" | "qualified" | "closed" | "rejected";

interface LeadRecord {
  id?: string;
  company_name: string;
  decision_maker?: string | null;
  email: string;
  website?: string | null;
  status: LeadStatus | string;
  notes?: string | null;
  emailSubject?: string;
  emailBody?: string;
}

interface QueueItem {
  id: string;
  company_name: string;
  decision_maker?: string | null;
  email: string;
  website?: string | null;
  status?: LeadStatus | string | null;
  notes?: string | null;
  emailSubject?: string;
  emailBody?: string;
}

interface EnzoLiveState {
  currentTask: string;
  nextTask: string;
  lastError: string | null;
  lastUpdatedAt: string;
  lastReply?: string | null;
  queuePosition?: string;
}

const DEFAULT_QUEUE_ITEM: QueueItem = {
  id: "task-1",
  company_name: "Nordic OaaS Growth Studio",
  decision_maker: "Mikkel Lind",
  email: "hello@nordicoaasgrowth.example",
  website: "https://nordicoaasgrowth.example",
  status: "pending",
  notes:
    "Mercado externo — operação OaaS e produtos digitais com automação de funil e workflows.",
  emailSubject:
    "Operational automation & workflow scaling for Nordic OaaS Growth Studio",
  emailBody: [
    "Hi Mikkel,",
    "",
    "I reviewed Nordic OaaS Growth Studio's digital operations and noticed strong alignment with our Operational-as-a-Service (OaaS) workflow automation systems.",
    "",
    "We build and run automated acquisition, lead-routing, and operational pipelines that cut manual overhead and accelerate recurring revenue without adding headcount.",
    "",
    "Would you be open to a brief 10-minute look at a tailored workflow map for Nordic OaaS Growth Studio this week?",
    "",
    "Best regards,",
    "Ronny Dias",
    "Comando RD · OaaS Operations",
  ].join("\n"),
};

function normalizeStatus(value: unknown): LeadStatus {
  if (typeof value !== "string") return "pending";
  const cleaned = value.trim().toLowerCase();
  if (
    cleaned === "pending" ||
    cleaned === "contacted" ||
    cleaned === "qualified" ||
    cleaned === "closed" ||
    cleaned === "rejected"
  ) {
    return cleaned;
  }
  return "pending";
}

function normalizeQueueItem(
  raw: Partial<QueueItem> | null | undefined
): QueueItem {
  const base = raw || {};
  return {
    id:
      typeof base.id === "string" && base.id.trim().length > 0
        ? base.id.trim()
        : DEFAULT_QUEUE_ITEM.id,
    company_name:
      typeof base.company_name === "string" &&
      base.company_name.trim().length > 0
        ? base.company_name.trim()
        : DEFAULT_QUEUE_ITEM.company_name,
    decision_maker:
      typeof base.decision_maker === "string"
        ? base.decision_maker
        : DEFAULT_QUEUE_ITEM.decision_maker || "",
    email:
      typeof base.email === "string" && base.email.trim().length > 0
        ? base.email.trim()
        : DEFAULT_QUEUE_ITEM.email,
    website:
      typeof base.website === "string"
        ? base.website
        : DEFAULT_QUEUE_ITEM.website || "",
    status: normalizeStatus(base.status),
    notes:
      typeof base.notes === "string"
        ? base.notes
        : DEFAULT_QUEUE_ITEM.notes || "",
    emailSubject:
      typeof base.emailSubject === "string" && base.emailSubject.trim().length > 0
        ? base.emailSubject
        : DEFAULT_QUEUE_ITEM.emailSubject || "",
    emailBody:
      typeof base.emailBody === "string" && base.emailBody.trim().length > 0
        ? base.emailBody
        : DEFAULT_QUEUE_ITEM.emailBody || "",
  };
}

const styles: Record<string, React.CSSProperties> = {
  main: {
    minHeight: "100vh",
    backgroundColor: "#0a0a0a",
    color: "#f5f5f5",
    padding: "20px 16px",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    boxSizing: "border-box",
  },
  container: {
    maxWidth: "540px",
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: "24px",
  },
  header: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  badge: {
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#a3a3a3",
    margin: 0,
    fontWeight: 600,
  },
  title: {
    fontSize: "24px",
    fontWeight: 700,
    margin: 0,
    color: "#ffffff",
  },
  subtitle: {
    fontSize: "14px",
    color: "#a3a3a3",
    margin: 0,
  },
  card: {
    backgroundColor: "#171717",
    border: "1px solid #262626",
    borderRadius: "12px",
    padding: "18px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  fieldGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  label: {
    fontSize: "14px",
    fontWeight: 500,
    color: "#e5e5e5",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    backgroundColor: "#0a0a0a",
    border: "1px solid #404040",
    borderRadius: "8px",
    padding: "10px 12px",
    fontSize: "15px",
    color: "#ffffff",
    outline: "none",
  },
  messagePreviewBox: {
    backgroundColor: "#0f172a",
    border: "1px solid #1e3a8a",
    borderRadius: "10px",
    padding: "14px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  messageHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "8px",
  },
  messageTitle: {
    fontSize: "13px",
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: "#93c5fd",
    fontWeight: 700,
    margin: 0,
  },
  confirmBox: {
    backgroundColor: "#0a0a0a",
    border: "1px solid #262626",
    borderRadius: "8px",
    padding: "12px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  confirmGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
  },
  choiceBtn: {
    padding: "12px 14px",
    borderRadius: "8px",
    fontSize: "15px",
    fontWeight: 700,
    border: "1px solid #404040",
    backgroundColor: "#171717",
    color: "#ffffff",
    cursor: "pointer",
  },
  choiceYes: {
    border: "1px solid #10b981",
    backgroundColor: "#065f46",
    color: "#ffffff",
  },
  choiceNo: {
    border: "1px solid #f43f5e",
    backgroundColor: "#881337",
    color: "#ffffff",
  },
  errorBox: {
    backgroundColor: "rgba(127, 29, 29, 0.45)",
    border: "1px solid #991b1b",
    borderRadius: "8px",
    padding: "12px",
    fontSize: "14px",
    color: "#fecaca",
  },
  infoBox: {
    backgroundColor: "rgba(120, 53, 15, 0.45)",
    border: "1px solid #b45309",
    borderRadius: "8px",
    padding: "12px",
    fontSize: "14px",
    color: "#fde68a",
  },
  successBox: {
    backgroundColor: "rgba(6, 78, 59, 0.45)",
    border: "1px solid #065f46",
    borderRadius: "8px",
    padding: "12px",
    fontSize: "14px",
    color: "#a7f3d0",
  },
  button: {
    width: "100%",
    backgroundColor: "#ffffff",
    color: "#0a0a0a",
    fontWeight: 600,
    fontSize: "15px",
    padding: "12px 16px",
    borderRadius: "8px",
    border: "none",
    cursor: "pointer",
  },
  buttonDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
  sectionTitle: {
    fontSize: "16px",
    fontWeight: 600,
    margin: 0,
    color: "#f5f5f5",
  },
  leadCard: {
    backgroundColor: "#171717",
    border: "1px solid #262626",
    borderRadius: "10px",
    padding: "14px",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    marginBottom: "10px",
  },
  leadHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "8px",
  },
  leadCompany: {
    fontWeight: 600,
    fontSize: "15px",
    color: "#ffffff",
  },
  statusPill: {
    fontSize: "12px",
    padding: "3px 8px",
    borderRadius: "6px",
    backgroundColor: "#262626",
    color: "#d4d4d4",
  },
  sentPill: {
    fontSize: "12px",
    padding: "3px 8px",
    borderRadius: "6px",
    backgroundColor: "#065f46",
    color: "#a7f3d0",
    fontWeight: 600,
  },
  leadEmail: {
    fontSize: "14px",
    color: "#a3a3a3",
    margin: 0,
  },
  leadNotes: {
    fontSize: "13px",
    color: "#d4d4d4",
    margin: 0,
    whiteSpace: "pre-wrap",
  },
  liveMeta: {
    fontSize: "12px",
    color: "#10b981",
    margin: 0,
    fontWeight: 600,
  },
  liveRow: {
    backgroundColor: "#0a0a0a",
    border: "1px solid #262626",
    borderRadius: "8px",
    padding: "10px 12px",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  liveLabel: {
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: "#a3a3a3",
    fontWeight: 600,
  },
  liveValue: {
    fontSize: "14px",
    color: "#ffffff",
    margin: 0,
  },
};

export default function EnzoPage() {
  const [activeItemId, setActiveItemId] = useState<string>(
    DEFAULT_QUEUE_ITEM.id
  );
  const [companyName, setCompanyName] = useState<string>(
    DEFAULT_QUEUE_ITEM.company_name
  );
  const [decisionMaker, setDecisionMaker] = useState<string>(
    DEFAULT_QUEUE_ITEM.decision_maker || ""
  );
  const [email, setEmail] = useState<string>(DEFAULT_QUEUE_ITEM.email);
  const [website, setWebsite] = useState<string>(
    DEFAULT_QUEUE_ITEM.website || ""
  );
  const [status, setStatus] = useState<LeadStatus>("pending");
  const [notes, setNotes] = useState<string>(DEFAULT_QUEUE_ITEM.notes || "");
  const [emailSubject, setEmailSubject] = useState<string>(
    DEFAULT_QUEUE_ITEM.emailSubject || ""
  );
  const [emailBody, setEmailBody] = useState<string>(
    DEFAULT_QUEUE_ITEM.emailBody || ""
  );

  const [deciding, setDeciding] = useState(false);
  const decidingRef = useRef(false);
  const lastSignatureRef = useRef<string | null>(null);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackInfo, setFeedbackInfo] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [savedLeads, setSavedLeads] = useState<LeadRecord[]>([]);

  const [enzoCommand, setEnzoCommand] = useState("");
  const [sendingCommand, setSendingCommand] = useState(false);
  const [enzoState, setEnzoState] = useState<EnzoLiveState>({
    currentTask: `Enzo preparou empresa e mensagem (Sim/Não): ${DEFAULT_QUEUE_ITEM.company_name}`,
    nextTask: "Após Sim/Não, apresentar próxima empresa selecionada",
    lastError: null,
    lastUpdatedAt: new Date().toLocaleTimeString("pt-PT"),
    lastReply: null,
    queuePosition: "1/4",
  });

  function applyQueueItem(
    rawItem: Partial<QueueItem> | null | undefined,
    force = false
  ) {
    const item = normalizeQueueItem(rawItem);
    const sig = `${item.id}|${item.company_name}|${item.email}|${item.emailSubject || ""}|${item.emailBody || ""}`;
    if (!force && lastSignatureRef.current === sig) {
      return;
    }
    lastSignatureRef.current = sig;
    setActiveItemId(item.id);
    setCompanyName(item.company_name);
    setDecisionMaker(item.decision_maker || "");
    setEmail(item.email);
    setWebsite(item.website || "");
    setStatus(normalizeStatus(item.status));
    setNotes(item.notes || "");
    setEmailSubject(item.emailSubject || "");
    setEmailBody(item.emailBody || "");
  }

  useEffect(() => {
    applyQueueItem(DEFAULT_QUEUE_ITEM, true);
    let active = true;

    async function pollEnzo() {
      const nowTime = new Date().toLocaleTimeString("pt-PT");
      try {
        const res = await fetch("/api/proxy-enzo?stream=1", {
          method: "GET",
          cache: "no-store",
        });
        if (!active) return;

        if (!res.ok) {
          setEnzoState((prev) => ({
            ...prev,
            lastError: `Falha no canal ao vivo do Enzo (HTTP ${res.status})`,
            lastUpdatedAt: nowTime,
          }));
          return;
        }

        const raw = await res.text();
        if (!raw) {
          setEnzoState((prev) => ({ ...prev, lastUpdatedAt: nowTime }));
          return;
        }

        try {
          const parsed = JSON.parse(raw) as {
            currentTask?: string;
            nextTask?: string;
            lastError?: string | null;
            reply?: string | null;
            queueItem?: QueueItem;
            queuePosition?: string;
          };

          if (parsed.queueItem && !decidingRef.current) {
            applyQueueItem(parsed.queueItem, false);
          }

          setEnzoState((prev) => ({
            currentTask: parsed.currentTask || prev.currentTask,
            nextTask: parsed.nextTask || prev.nextTask,
            lastError: parsed.lastError !== undefined ? parsed.lastError : null,
            lastReply: parsed.reply ?? prev.lastReply,
            queuePosition: parsed.queuePosition || prev.queuePosition,
            lastUpdatedAt: nowTime,
          }));
        } catch {
          setEnzoState((prev) => ({ ...prev, lastUpdatedAt: nowTime }));
        }
      } catch (err) {
        if (!active) return;
        setEnzoState((prev) => ({
          ...prev,
          lastError:
            err instanceof Error
              ? err.message
              : "Sem ligação ao canal do Enzo.",
          lastUpdatedAt: nowTime,
        }));
      }
    }

    pollEnzo();
    const timer = setInterval(pollEnzo, 1000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function handleEnzoCommand(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = enzoCommand.trim();
    if (!text) return;

    const nowTime = new Date().toLocaleTimeString("pt-PT");
    setSendingCommand(true);
    setEnzoState((prev) => ({
      ...prev,
      currentTask: `A processar comando direto: "${text}"`,
      nextTask: "Atualizar resposta do Enzo e manter fila ativa",
      lastError: null,
      lastUpdatedAt: nowTime,
    }));

    try {
      const res = await fetch("/api/proxy-enzo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "command",
          command: text,
          origem: "enzo-live-console",
        }),
      });

      const raw = await res.text();
      let data: {
        error?: string;
        reply?: string;
        currentTask?: string;
        nextTask?: string;
        queueItem?: QueueItem;
      } = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || "Resposta inválida do servidor." };
      }

      const doneTime = new Date().toLocaleTimeString("pt-PT");
      if (!res.ok || data.error) {
        const msg =
          data.error || `Erro ao enviar comando (HTTP ${res.status})`;
        setEnzoState((prev) => ({
          ...prev,
          currentTask: "Falha na execução do comando",
          lastError: msg,
          lastUpdatedAt: doneTime,
        }));
        return;
      }

      if (data.queueItem && !decidingRef.current) {
        applyQueueItem(data.queueItem, false);
      }

      setEnzoState((prev) => ({
        ...prev,
        currentTask: data.currentTask || `Comando recebido pelo Enzo: "${text}"`,
        nextTask: data.nextTask || prev.nextTask,
        lastReply: data.reply || "Comando registado pelo Enzo.",
        lastError: null,
        lastUpdatedAt: doneTime,
      }));
      setEnzoCommand("");
    } catch (err) {
      setEnzoState((prev) => ({
        ...prev,
        currentTask: "Falha de rede no contacto direto com o Enzo",
        lastError:
          err instanceof Error
            ? err.message
            : "Erro de rede ao falar com o Enzo.",
        lastUpdatedAt: new Date().toLocaleTimeString("pt-PT"),
      }));
    } finally {
      setSendingCommand(false);
    }
  }

  async function handleQueueDecision(approved: boolean) {
    setFeedbackError(null);
    setFeedbackInfo(null);
    setFeedbackSuccess(null);

    const cleanCompany = companyName.trim() || DEFAULT_QUEUE_ITEM.company_name;
    const cleanEmail = email.trim() || DEFAULT_QUEUE_ITEM.email;
    const cleanSubject = emailSubject.trim();
    const cleanBody = emailBody.trim();

    const startTime = new Date().toLocaleTimeString("pt-PT");
    decidingRef.current = true;
    setDeciding(true);
    setEnzoState((prev) => ({
      ...prev,
      currentTask: approved
        ? `A enviar mensagem agora para "${cleanEmail}" (${cleanCompany})`
        : `A marcar "Não" e chamar próxima empresa`,
      nextTask: "Carregar imediatamente a próxima empresa e mensagem",
      lastError: null,
      lastUpdatedAt: startTime,
    }));

    try {
      const res = await fetch("/api/proxy-enzo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "decision",
          approved,
          item: {
            id: activeItemId,
            company_name: cleanCompany,
            decision_maker: decisionMaker.trim(),
            email: cleanEmail,
            website: website.trim(),
            status,
            notes: notes.trim(),
            emailSubject: cleanSubject,
            emailBody: cleanBody,
          },
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        error?: string;
        savedItem?: QueueItem | null;
        queueItem?: QueueItem;
        queuePosition?: string;
        currentTask?: string;
        nextTask?: string;
        reply?: string;
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: rawText || "Resposta inválida do servidor." };
      }

      const doneTime = new Date().toLocaleTimeString("pt-PT");

      if (!res.ok || data.error) {
        const errMsg =
          data.error || `Falha ao enviar mensagem (HTTP ${res.status}).`;
        setFeedbackError(errMsg);
        setEnzoState((prev) => ({
          ...prev,
          currentTask: "Envio bloqueado / falhou",
          lastError: errMsg,
          lastUpdatedAt: doneTime,
        }));
        return;
      }

      if (approved) {
        const recorded: LeadRecord = data.savedItem
          ? {
              id: data.savedItem.id,
              company_name: data.savedItem.company_name,
              decision_maker: data.savedItem.decision_maker ?? null,
              email: data.savedItem.email,
              website: data.savedItem.website ?? null,
              status: "contacted",
              notes: data.savedItem.notes ?? null,
              emailSubject: data.savedItem.emailSubject || cleanSubject,
              emailBody: data.savedItem.emailBody || cleanBody,
            }
          : {
              company_name: cleanCompany,
              decision_maker: decisionMaker.trim() || null,
              email: cleanEmail,
              website: website.trim() || null,
              status: "contacted",
              notes: notes.trim() || null,
              emailSubject: cleanSubject,
              emailBody: cleanBody,
            };
        setSavedLeads((prev) => [recorded, ...prev]);
        setFeedbackSuccess(
          `Enviado imediatamente para ${recorded.email} (${recorded.company_name}). Próxima empresa carregada.`
        );
      } else {
        setFeedbackInfo(
          "Marcado como Não. Enzo avançou logo para a próxima empresa sem enviar."
        );
      }

      if (data.queueItem) {
        applyQueueItem(data.queueItem, true);
      }

      setEnzoState((prev) => ({
        ...prev,
        currentTask: data.currentTask || prev.currentTask,
        nextTask: data.nextTask || prev.nextTask,
        lastReply: data.reply || prev.lastReply,
        queuePosition: data.queuePosition || prev.queuePosition,
        lastError: null,
        lastUpdatedAt: doneTime,
      }));
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Erro de rede ao enviar mensagem.";
      setFeedbackError(errMsg);
      setEnzoState((prev) => ({
        ...prev,
        currentTask: "Erro de rede no envio imediato",
        lastError: errMsg,
        lastUpdatedAt: new Date().toLocaleTimeString("pt-PT"),
      }));
    } finally {
      decidingRef.current = false;
      setDeciding(false);
    }
  }

  return (
    <main translate="no" className="notranslate" style={styles.main}>
      <div style={styles.container}>
        <header style={styles.header}>
          <p style={styles.badge}>Comando RD · Enzo</p>
          <h1 style={styles.title}>Seleção do Enzo · Sim / Não</h1>
          <p style={styles.subtitle}>
            Revê os dados e a mensagem exata abaixo — ao clicar em Sim, sai
            imediatamente para o destinatário.
          </p>
        </header>

        <div style={styles.card}>
          <div style={styles.leadHeader}>
            <span style={styles.label}>Empresa selecionada pelo Enzo</span>
            <span style={styles.statusPill}>
              Fila {enzoState.queuePosition || "1/4"}
            </span>
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Empresa *</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>E-mail do destinatário *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Decisor</label>
            <input
              type="text"
              value={decisionMaker}
              onChange={(e) => setDecisionMaker(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Website</label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Notas / Contexto</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={styles.input}
            />
          </div>

          <div style={styles.messagePreviewBox}>
            <div style={styles.messageHeader}>
              <h2 style={styles.messageTitle}>
                Mensagem que vai ser enviada ao destinatário
              </h2>
              <span style={styles.statusPill}>Editável</span>
            </div>

            <div style={styles.fieldGroup}>
              <label style={styles.label}>Assunto *</label>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                style={styles.input}
              />
            </div>

            <div style={styles.fieldGroup}>
              <label style={styles.label}>Corpo da mensagem *</label>
              <textarea
                rows={8}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                style={styles.input}
              />
            </div>
          </div>

          <div style={styles.confirmBox}>
            <span style={styles.label}>
              Enviar esta mensagem agora ao destinatário e avançar?
            </span>
            <div style={styles.confirmGrid}>
              <button
                type="button"
                disabled={deciding}
                onClick={() => handleQueueDecision(true)}
                style={{
                  ...styles.choiceBtn,
                  ...styles.choiceYes,
                  ...(deciding ? styles.buttonDisabled : {}),
                }}
              >
                {deciding ? "A enviar agora..." : "Sim · Enviar já"}
              </button>
              <button
                type="button"
                disabled={deciding}
                onClick={() => handleQueueDecision(false)}
                style={{
                  ...styles.choiceBtn,
                  ...styles.choiceNo,
                  ...(deciding ? styles.buttonDisabled : {}),
                }}
              >
                {deciding ? "A processar..." : "Não"}
              </button>
            </div>
          </div>

          <div aria-live="polite">
            {feedbackError ? (
              <div style={styles.errorBox}>
                <span>{feedbackError}</span>
              </div>
            ) : null}

            {feedbackInfo ? (
              <div style={styles.infoBox}>
                <span>{feedbackInfo}</span>
              </div>
            ) : null}

            {feedbackSuccess ? (
              <div style={styles.successBox}>
                <span>{feedbackSuccess}</span>
              </div>
            ) : null}
          </div>
        </div>

        <section style={styles.card} aria-live="polite">
          <div style={styles.leadHeader}>
            <h2 style={styles.sectionTitle}>
              Contacto Direto · Enzo ao Segundo
            </h2>
            <span style={styles.statusPill}>1s live</span>
          </div>
          <p style={styles.liveMeta}>
            Última verificação ao segundo: {enzoState.lastUpdatedAt}
          </p>

          <div style={styles.liveRow}>
            <span style={styles.liveLabel}>O que está a fazer agora</span>
            <p style={styles.liveValue}>{enzoState.currentTask}</p>
          </div>

          <div style={styles.liveRow}>
            <span style={styles.liveLabel}>O que vai fazer a seguir</span>
            <p style={styles.liveValue}>{enzoState.nextTask}</p>
          </div>

          {enzoState.lastReply ? (
            <div style={styles.liveRow}>
              <span style={styles.liveLabel}>Última resposta do Enzo</span>
              <p style={styles.liveValue}>{enzoState.lastReply}</p>
            </div>
          ) : null}

          {enzoState.lastError ? (
            <div style={styles.errorBox}>
              <strong>Alerta de falha:</strong> {enzoState.lastError}
            </div>
          ) : null}

          <form onSubmit={handleEnzoCommand} style={styles.fieldGroup}>
            <label style={styles.label}>Falar diretamente com o Enzo</label>
            <input
              type="text"
              value={enzoCommand}
              onChange={(e) => setEnzoCommand(e.target.value)}
              placeholder="Escreve uma ordem ou pergunta para o Enzo..."
              style={styles.input}
            />
            <button
              type="submit"
              disabled={sendingCommand}
              style={{
                ...styles.button,
                ...(sendingCommand ? styles.buttonDisabled : {}),
              }}
            >
              <span>
                {sendingCommand ? "A enviar ao Enzo..." : "Enviar ao Enzo"}
              </span>
            </button>
          </form>
        </section>

        {savedLeads.length > 0 ? (
          <section>
            <h2 style={styles.sectionTitle}>
              Mensagens enviadas nesta sessão
            </h2>
            <div style={{ marginTop: "10px" }}>
              {savedLeads.map((item, idx) => (
                <div
                  key={item.id || `${item.email}-${idx}`}
                  style={styles.leadCard}
                >
                  <div style={styles.leadHeader}>
                    <span style={styles.leadCompany}>{item.company_name}</span>
                    <span style={styles.sentPill}>enviado agora</span>
                  </div>
                  <p style={styles.leadEmail}>Para: {item.email}</p>
                  {item.emailSubject ? (
                    <p style={styles.leadEmail}>Assunto: {item.emailSubject}</p>
                  ) : null}
                  {item.emailBody ? (
                    <p style={styles.leadNotes}>{item.emailBody}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
 

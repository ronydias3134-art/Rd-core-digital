"use client";

import React, { useEffect, useRef, useState } from "react";

type ItemStatus = "pending_approval" | "approved" | "rejected" | "sent";

interface EnzoItem {
  id: string;
  company: string;
  email: string;
  subject: string;
  body: string;
  status: ItemStatus;
  decidedAt?: string | null;
}

const STORAGE_KEY = "enzo_mobile_comando_rd_v1";

const DEFAULT_ITEMS: EnzoItem[] = [
  {
    id: "item-1",
    company: "Estúdio Digital Atlântico",
    email: "contacto@estudiodigital.example",
    subject: "Captação e triagem comercial com aprovação humana — Comando RD",
    body: "Olá,\n\nNa operação comercial digital, o maior desperdício costuma surgir quando as leads entram mas a triagem demora ou há receio de automações agirem sem revisão.\n\nNo Comando RD estruturamos a captação limpa e a fila de aprovação humana (Sim / Não) antes de qualquer ação sensível avançar — implementação base de 300.000$00 CVE, com opção de acompanhamento mensal.\n\nPodemos fazer uma conversa rápida de 15 minutos esta semana?\n\nRonny Dias · Comando RD",
    status: "pending_approval",
    decidedAt: null,
  },
  {
    id: "item-2",
    company: "Consultoria B2B Horizonte",
    email: "direcao@consultoriahorizonte.example",
    subject: "Menos perdas na entrada de leads com controlo humano",
    body: "Olá,\n\nAjudamos equipas comerciais digitais a organizar contactos de entrada, eliminar duplicações e manter decisão humana explícita antes de cada passo.\n\nA implementação base é de 300.000$00 CVE, com possibilidade de suporte contínuo.\n\nFaz sentido partilhar um breve diagnóstico de 15 minutos?\n\nRonny Dias · Comando RD",
    status: "pending_approval",
    decidedAt: null,
  },
];

export default function EnzoPage() {
  const [items, setItems] = useState<EnzoItem[]>([]);
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [intervalSec, setIntervalSec] = useState<number>(40);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>(["Enzo pronto no telemóvel."]);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pushLog = (msg: string) => {
    const stamp = new Date().toLocaleTimeString("pt-PT");
    setLogs((prev) => [...prev.slice(-60), `[${stamp}] ${msg}`]);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setItems(JSON.parse(raw));
      } else {
        setItems(DEFAULT_ITEMS);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_ITEMS));
      }
    } catch {
      setItems(DEFAULT_ITEMS);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const persist = (next: EnzoItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignora erro de armazenamento local
    }
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !email.trim() || !subject.trim() || !body.trim()) {
      pushLog("Preenche empresa, e-mail, assunto e mensagem.");
      return;
    }
    const novo: EnzoItem = {
      id: "item-" + Date.now(),
      company: company.trim(),
      email: email.trim(),
      subject: subject.trim(),
      body: body.trim(),
      status: "pending_approval",
      decidedAt: null,
    };
    const next = [novo, ...items];
    persist(next);
    setCompany("");
    setEmail("");
    setSubject("");
    setBody("");
    pushLog(`Adicionado como pendente: ${novo.company}`);
  };

  const decide = (id: string, status: ItemStatus) => {
    const now = new Date().toLocaleString("pt-PT");
    const next = items.map((it) =>
      it.id === id ? { ...it, status, decidedAt: now } : it
    );
    persist(next);
    const found = next.find((it) => it.id === id);
    if (found) pushLog(`${found.company} → ${status}`);
  };

  const stopQueue = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRunning(false);
    pushLog("Fila cadenciada parada.");
  };

  const startQueue = () => {
    stopQueue();
    const safeSec = Math.max(40, Number(intervalSec) || 40);
    setIntervalSec(safeSec);

    const approvedCount = items.filter((i) => i.status === "approved").length;
    if (approvedCount === 0) {
      pushLog("Nenhum item aprovado. Clica primeiro em Aprovar (Sim).");
      return;
    }

    setRunning(true);
    pushLog(`Fila iniciada (${approvedCount} aprovado(s), intervalo ≥ ${safeSec}s).`);

    const step = () => {
      setItems((curr) => {
        const idx = curr.findIndex((i) => i.status === "approved");
        if (idx === -1) {
          stopQueue();
          pushLog("Todos os itens aprovados foram processados.");
          return curr;
        }
        const now = new Date().toLocaleString("pt-PT");
        const updated = curr.map((it, i) =>
          i === idx ? { ...it, status: "sent" as ItemStatus, decidedAt: now } : it
        );
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {}
        pushLog(`Despachado na fila: ${curr[idx].company} <${curr[idx].email}>`);
        return updated;
      });
    };

    step();
    timerRef.current = setInterval(step, safeSec * 1000);
  };

  const resetDefaults = () => {
    stopQueue();
    persist(DEFAULT_ITEMS);
    pushLog("Rascunhos base repostos.");
  };

  const counts = {
    pending: items.filter((i) => i.status === "pending_approval").length,
    approved: items.filter((i) => i.status === "approved").length,
    rejected: items.filter((i) => i.status === "rejected").length,
    sent: items.filter((i) => i.status === "sent").length,
  };

  const badgeStyle = (st: ItemStatus): React.CSSProperties => {
    if (st === "approved") return { background: "#14532d", color: "#86efac" };
    if (st === "rejected") return { background: "#7f1d1d", color: "#fca5a5" };
    if (st === "sent") return { background: "#0c4a6e", color: "#7dd3fc" };
    return { background: "#78350f", color: "#fcd34d" };
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0b1120",
        color: "#f8fafc",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "14px",
      }}
    >
      <div style={{ maxWidth: "820px", margin: "0 auto" }}>
        <header
          style={{
            background: "#111827",
            border: "1px solid #283548",
            borderRadius: "14px",
            padding: "14px",
            marginBottom: "12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: "1.15rem" }}>Enzo · Comando RD</h1>
            <p style={{ margin: "4px 0 0 0", color: "#94a3b8", fontSize: "0.82rem" }}>
              Aprovação humana (Sim / Não) e fila cadenciada (≥ 40s)
            </p>
          </div>
          <button
            type="button"
            onClick={resetDefaults}
            style={{
              background: "#1e293b",
              color: "#f8fafc",
              border: "1px solid #334155",
              borderRadius: "8px",
              padding: "8px 12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Repor Exemplos
          </button>
        </header>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: "8px",
            marginBottom: "12px",
          }}
        >
          {[
            ["Pendentes", counts.pending],
            ["Aprovados", counts.approved],
            ["Rejeitados", counts.rejected],
            ["Enviados", counts.sent],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              style={{
                background: "#111827",
                border: "1px solid #283548",
                borderRadius: "10px",
                padding: "10px",
              }}
            >
              <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{label}</div>
              <div style={{ fontSize: "1.25rem", fontWeight: 700, marginTop: "2px" }}>{val}</div>
            </div>
          ))}
        </section>

        <form
          onSubmit={addItem}
          style={{
            background: "#111827",
            border: "1px solid #283548",
            borderRadius: "14px",
            padding: "14px",
            marginBottom: "12px",
          }}
        >
          <h2 style={{ margin: "0 0 10px 0", fontSize: "0.98rem" }}>Novo Rascunho para Amanhã</h2>
          <div style={{ display: "grid", gap: "8px", marginBottom: "8px" }}>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Empresa"
              style={inputStyle}
            />
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail de destino"
              style={inputStyle}
            />
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Assunto"
              style={inputStyle}
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Mensagem..."
              rows={4}
              style={{ ...inputStyle, resize: "vertical" }}
            />
          </div>
          <button
            type="submit"
            style={{
              background: "#38bdf8",
              color: "#062538",
              border: 0,
              borderRadius: "8px",
              padding: "9px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Guardar como Pendente
          </button>
        </form>

        <section
          style={{
            background: "#111827",
            border: "1px solid #283548",
            borderRadius: "14px",
            padding: "14px",
            marginBottom: "12px",
          }}
        >
          <h2 style={{ margin: "0 0 8px 0", fontSize: "0.98rem" }}>Fila de Despacho (Aprovados)</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>Intervalo (s, mín. 40):</span>
            <input
              type="number"
              min={40}
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
              style={{ ...inputStyle, width: "90px" }}
            />
            <button
              type="button"
              onClick={startQueue}
              style={{
                background: "#22c55e",
                color: "#052e16",
                border: 0,
                borderRadius: "8px",
                padding: "9px 14px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {running ? "A correr..." : "Iniciar Fila"}
            </button>
            <button
              type="button"
              onClick={stopQueue}
              style={{
                background: "#f59e0b",
                color: "#451a03",
                border: 0,
                borderRadius: "8px",
                padding: "9px 14px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Parar
            </button>
          </div>
          <div
            style={{
              marginTop: "10px",
              background: "#060a13",
              border: "1px solid #283548",
              borderRadius: "8px",
              padding: "10px",
              fontSize: "0.78rem",
              fontFamily: "monospace",
              maxHeight: "140px",
              overflowY: "auto",
            }}
          >
            {logs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        </section>

        <section style={{ display: "grid", gap: "10px" }}>
          {items.map((it) => (
            <article
              key={it.id}
              style={{
                background: "#111827",
                border: "1px solid #283548",
                borderRadius: "14px",
                padding: "14px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "6px",
                }}
              >
                <div>
                  <strong>{it.company}</strong>{" "}
                  <span style={{ color: "#94a3b8", fontSize: "0.82rem" }}>· {it.email}</span>
                </div>
                <span
                  style={{
                    ...badgeStyle(it.status),
                    padding: "3px 9px",
                    borderRadius: "999px",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                  }}
                >
                  {it.status}
                </span>
              </div>
              <div style={{ fontSize: "0.84rem", color: "#cbd5e1", marginBottom: "8px" }}>
                <strong>Assunto:</strong> {it.subject}
              </div>
              <div
                style={{
                  background: "#1e293b",
                  border: "1px solid #283548",
                  borderRadius: "10px",
                  padding: "10px",
                  fontSize: "0.88rem",
                  whiteSpace: "pre-line",
                  marginBottom: "10px",
                }}
              >
                {it.body}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => decide(it.id, "approved")}
                  style={{
                    background: "#22c55e",
                    color: "#052e16",
                    border: 0,
                    borderRadius: "8px",
                    padding: "8px 12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Aprovar (Sim)
                </button>
                <button
                  type="button"
                  onClick={() => decide(it.id, "rejected")}
                  style={{
                    background: "#ef4444",
                    color: "#ffffff",
                    border: 0,
                    borderRadius: "8px",
                    padding: "8px 12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Rejeitar (Não)
                </button>
                <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                  {it.decidedAt ? `Decidido: ${it.decidedAt}` : "A aguardar decisão"}
                </span>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "#1e293b",
  color: "#f8fafc",
  border: "1px solid #334155",
  borderRadius: "8px",
  padding: "9px 10px",
  fontSize: "0.9rem",
};

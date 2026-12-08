"use client";

import React, { useState } from "react";

type LeadStatus = "pending" | "contacted" | "qualified";
type ConfirmationChoice = "yes" | "no" | null;

interface LeadRecord {
  id?: string;
  created_at?: string;
  company_name: string;
  decision_maker?: string | null;
  email: string;
  website?: string | null;
  status: LeadStatus | string;
  notes?: string | null;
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
    padding: "10px 12px",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: 600,
    border: "1px solid #404040",
    backgroundColor: "#171717",
    color: "#e5e5e5",
    cursor: "pointer",
  },
  choiceYesActive: {
    border: "1px solid #10b981",
    backgroundColor: "#065f46",
    color: "#ffffff",
  },
  choiceNoActive: {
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
    margin: "0 0 10px 0",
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
  leadEmail: {
    fontSize: "14px",
    color: "#a3a3a3",
    margin: 0,
  },
  leadNotes: {
    fontSize: "13px",
    color: "#737373",
    margin: 0,
  },
};

export default function EnzoPage() {
  const [companyName, setCompanyName] = useState("");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<LeadStatus>("pending");
  const [notes, setNotes] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationChoice>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackInfo, setFeedbackInfo] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [savedLeads, setSavedLeads] = useState<LeadRecord[]>([]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackInfo(null);
    setFeedbackSuccess(null);

    const cleanCompany = companyName.trim();
    const cleanEmail = email.trim();

    if (!cleanCompany || !cleanEmail) {
      setFeedbackError("Preenche pelo menos a empresa e o e-mail.");
      return;
    }

    if (confirmation === null) {
      setFeedbackError("Seleciona Sim ou Não antes de guardar o lead.");
      return;
    }

    const isApproved = confirmation === "yes";

    setSubmitting(true);
    try {
      const payload: Record<string, string | boolean> = {
        company_name: cleanCompany,
        email: cleanEmail,
        status,
        origem: "enzo-ui",
        decision: isApproved ? "Sim" : "Não",
        approved: isApproved,
      };

      if (decisionMaker.trim()) payload.decision_maker = decisionMaker.trim();
      if (website.trim()) payload.website = website.trim();
      if (notes.trim()) payload.notes = notes.trim();

      const res = await fetch("/api/proxy-enzo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let data: { ok?: boolean; error?: string; lead?: LeadRecord } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: rawText || "Resposta inválida do servidor." };
      }

      if (!res.ok || data.error) {
        setFeedbackError(data.error || `Falha ao guardar (HTTP ${res.status}).`);
        return;
      }

      if (!isApproved) {
        setFeedbackInfo(
          `Lead "${cleanCompany}" não gravado (confirmado como Não).`
        );
        setConfirmation(null);
        return;
      }

      const createdLead: LeadRecord = data.lead || {
        company_name: cleanCompany,
        decision_maker: decisionMaker.trim() || null,
        email: cleanEmail,
        website: website.trim() || null,
        status,
        notes: notes.trim() || null,
      };

      setSavedLeads((prev) => [createdLead, ...prev]);
      setFeedbackSuccess(
        `Lead "${createdLead.company_name}" gravado com sucesso (${createdLead.status}).`
      );

      setCompanyName("");
      setDecisionMaker("");
      setEmail("");
      setWebsite("");
      setNotes("");
      setStatus("pending");
      setConfirmation(null);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Erro de rede ao enviar."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main translate="no" className="notranslate" style={styles.main}>
      <div style={styles.container}>
        <header style={styles.header}>
          <p style={styles.badge}>Comando RD · Enzo</p>
          <h1 style={styles.title}>Registo de Leads</h1>
          <p style={styles.subtitle}>
            Envio autenticado via servidor para a base de dados.
          </p>
        </header>

        <form onSubmit={handleSubmit} style={styles.card}>
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Empresa *</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Atlântico Soluções Lda"
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>E-mail *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contacto@empresa.com"
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Decisor</label>
            <input
              type="text"
              value={decisionMaker}
              onChange={(e) => setDecisionMaker(e.target.value)}
              placeholder="Nome do responsável"
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Website</label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://empresa.com"
              style={styles.input}
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Estado</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LeadStatus)}
              style={styles.input}
            >
              <option value="pending">pending</option>
              <option value="contacted">contacted</option>
              <option value="qualified">qualified</option>
            </select>
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label}>Notas</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexto ou observações..."
              style={styles.input}
            />
          </div>

          <div style={styles.confirmBox}>
            <span style={styles.label}>Confirmar gravação deste lead? *</span>
            <div style={styles.confirmGrid}>
              <button
                type="button"
                onClick={() => setConfirmation("yes")}
                style={{
                  ...styles.choiceBtn,
                  ...(confirmation === "yes" ? styles.choiceYesActive : {}),
                }}
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => setConfirmation("no")}
                style={{
                  ...styles.choiceBtn,
                  ...(confirmation === "no" ? styles.choiceNoActive : {}),
                }}
              >
                Não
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

          <button
            type="submit"
            disabled={submitting}
            style={{
              ...styles.button,
              ...(submitting ? styles.buttonDisabled : {}),
            }}
          >
            <span>{submitting ? "A enviar..." : "Guardar Lead"}</span>
          </button>
        </form>

        {savedLeads.length > 0 ? (
          <section>
            <h2 style={styles.sectionTitle}>Enviados nesta sessão</h2>
            <div>
              {savedLeads.map((item, idx) => (
                <div
                  key={item.id || `${item.email}-${idx}`}
                  style={styles.leadCard}
                >
                  <div style={styles.leadHeader}>
                    <span style={styles.leadCompany}>{item.company_name}</span>
                    <span style={styles.statusPill}>{item.status}</span>
                  </div>
                  <p style={styles.leadEmail}>{item.email}</p>
                  {item.notes ? (
                    <p style={styles.leadNotes}>{item.notes}</p>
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

"use client";

import React, { useState } from "react";

type LeadStatus = "pending" | "contacted" | "qualified";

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

export default function EnzoPage() {
  const [companyName, setCompanyName] = useState("");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<LeadStatus>("pending");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [savedLeads, setSavedLeads] = useState<LeadRecord[]>([]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const cleanCompany = companyName.trim();
    const cleanEmail = email.trim();

    if (!cleanCompany || !cleanEmail) {
      setFeedbackError("Preenche pelo menos a empresa e o e-mail.");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, string> = {
        company_name: cleanCompany,
        email: cleanEmail,
        status,
        origem: "enzo-ui",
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
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Erro de rede ao enviar."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      translate="no"
      className="notranslate min-h-screen bg-neutral-950 text-neutral-100 p-4 sm:p-6"
    >
      <div className="max-w-xl mx-auto space-y-6">
        <header className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Comando RD · Enzo
          </p>
          <h1 className="text-2xl font-bold">Registo de Leads</h1>
          <p className="text-sm text-neutral-400">
            Envio autenticado via servidor para a base de dados.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4"
        >
          <div>
            <label className="block text-sm font-medium mb-1">Empresa *</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Atlântico Soluções Lda"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">E-mail *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contacto@empresa.com"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Decisor</label>
            <input
              type="text"
              value={decisionMaker}
              onChange={(e) => setDecisionMaker(e.target.value)}
              placeholder="Nome do responsável"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Website</label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://empresa.com"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Estado</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LeadStatus)}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            >
              <option value="pending">pending</option>
              <option value="contacted">contacted</option>
              <option value="qualified">qualified</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Notas</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexto ou observações..."
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div aria-live="polite">
            {feedbackError ? (
              <div className="rounded-lg border border-red-800 bg-red-950/60 p-3 text-sm text-red-200">
                <span>{feedbackError}</span>
              </div>
            ) : null}

            {feedbackSuccess ? (
              <div className="rounded-lg border border-emerald-800 bg-emerald-950/60 p-3 text-sm text-emerald-200">
                <span>{feedbackSuccess}</span>
              </div>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-white text-neutral-950 font-semibold py-2.5 px-4 text-sm hover:bg-neutral-200 disabled:opacity-50 transition"
          >
            <span>{submitting ? "A enviar..." : "Guardar Lead"}</span>
          </button>
        </form>

        {savedLeads.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-base font-semibold">Enviados nesta sessão</h2>
            <div className="space-y-2">
              {savedLeads.map((item, idx) => (
                <div
                  key={item.id || `${item.email}-${idx}`}
                  className="rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-sm space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{item.company_name}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-neutral-800 text-neutral-300">
                      {item.status}
                    </span>
                  </div>
                  <p className="text-neutral-400">{item.email}</p>
                  {item.notes ? (
                    <p className="text-xs text-neutral-500">{item.notes}</p>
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
"use client";

import React, { useState } from "react";

type LeadStatus = "pending" | "contacted" | "qualified";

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

export default function EnzoPage() {
  const [companyName, setCompanyName] = useState("");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<LeadStatus>("pending");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [savedLeads, setSavedLeads] = useState<LeadRecord[]>([]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const cleanCompany = companyName.trim();
    const cleanEmail = email.trim();

    if (!cleanCompany || !cleanEmail) {
      setFeedbackError("Preenche pelo menos a empresa e o e-mail.");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, string> = {
        company_name: cleanCompany,
        email: cleanEmail,
        status,
        origem: "enzo-ui",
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
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Erro de rede ao enviar."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      translate="no"
      className="notranslate min-h-screen bg-neutral-950 text-neutral-100 p-4 sm:p-6"
    >
      <div className="max-w-xl mx-auto space-y-6">
        <header className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Comando RD · Enzo
          </p>
          <h1 className="text-2xl font-bold">Registo de Leads</h1>
          <p className="text-sm text-neutral-400">
            Envio autenticado via servidor para a base de dados.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4"
        >
          <div>
            <label className="block text-sm font-medium mb-1">Empresa *</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Atlântico Soluções Lda"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">E-mail *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contacto@empresa.com"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Decisor</label>
            <input
              type="text"
              value={decisionMaker}
              onChange={(e) => setDecisionMaker(e.target.value)}
              placeholder="Nome do responsável"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Website</label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://empresa.com"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Estado</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LeadStatus)}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            >
              <option value="pending">pending</option>
              <option value="contacted">contacted</option>
              <option value="qualified">qualified</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Notas</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexto ou observações..."
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div aria-live="polite">
            {feedbackError ? (
              <div className="rounded-lg border border-red-800 bg-red-950/60 p-3 text-sm text-red-200">
                <span>{feedbackError}</span>
              </div>
            ) : null}

            {feedbackSuccess ? (
              <div className="rounded-lg border border-emerald-800 bg-emerald-950/60 p-3 text-sm text-emerald-200">
                <span>{feedbackSuccess}</span>
              </div>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-white text-neutral-950 font-semibold py-2.5 px-4 text-sm hover:bg-neutral-200 disabled:opacity-50 transition"
          >
            <span>{submitting ? "A enviar..." : "Guardar Lead"}</span>
          </button>
        </form>

        {savedLeads.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-base font-semibold">Enviados nesta sessão</h2>
            <div className="space-y-2">
              {savedLeads.map((item, idx) => (
                <div
                  key={item.id || `${item.email}-${idx}`}
                  className="rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-sm space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{item.company_name}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-neutral-800 text-neutral-300">
                      {item.status}
                    </span>
                  </div>
                  <p className="text-neutral-400">{item.email}</p>
                  {item.notes ? (
                    <p className="text-xs text-neutral-500">{item.notes}</p>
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

"use client";

import React, { useState } from "react";

type LeadStatus = "pending" | "contacted" | "qualified" | "closed" | "rejected";

interface PendingActionSummary {
  companyName: string;
  email: string;
  status: LeadStatus;
  decisionMaker?: string;
  website?: string;
  notes?: string;
}

const LEAD_STATUS_OPTIONS: Array<{ value: LeadStatus; label: string }> = [
  { value: "pending", label: "Pendente (pending)" },
  { value: "contacted", label: "Contactado (contacted)" },
  { value: "qualified", label: "Qualificado (qualified)" },
  { value: "closed", label: "Fechado (closed)" },
  { value: "rejected", label: "Rejeitado (rejected)" },
];

export default function EnzoPage() {
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<LeadStatus>("pending");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [website, setWebsite] = useState("");
  const [notes, setNotes] = useState("");

  const [draftAction, setDraftAction] = useState<PendingActionSummary | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error" | "info";
    message: string;
  } | null>(null);

  function handlePrepareAction(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    const cleanCompany = companyName.trim();
    const cleanEmail = email.trim();

    if (!cleanCompany || !cleanEmail) {
      setFeedback({
        type: "error",
        message: "Preenche a empresa e o e-mail antes de pedir confirmação.",
      });
      return;
    }

    setDraftAction({
      companyName: cleanCompany,
      email: cleanEmail,
      status,
      decisionMaker: decisionMaker.trim() || undefined,
      website: website.trim() || undefined,
      notes: notes.trim() || undefined,
    });

    setFeedback({
      type: "info",
      message:
        "Ação preparada. Confirma com 'Sim' para registar ou 'Não' para cancelar.",
    });
  }

  function handleCancelAction() {
    setDraftAction(null);
    setFeedback({
      type: "info",
      message: "Ação cancelada (Não). Nenhum pedido foi enviado.",
    });
  }

  async function handleConfirmYes() {
    if (!draftAction || submitting) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const payload: Record<string, string> = {
        company_name: draftAction.companyName,
        email: draftAction.email,
        status: draftAction.status,
        origem: "enzo-ui",
      };

      if (draftAction.decisionMaker) {
        payload.decision_maker = draftAction.decisionMaker;
      }
      if (draftAction.website) {
        payload.website = draftAction.website;
      }
      if (draftAction.notes) {
        payload.notes = draftAction.notes;
      }

      const res = await fetch("/api/proxy-enzo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));

      if (!res.ok || body?.ok === false) {
        setFeedback({
          type: "error",
          message:
            body?.error ||
            body?.data?.error ||
            "Falha ao processar o pedido no proxy do Enzo.",
        });
        return;
      }

      setDraftAction(null);
      setCompanyName("");
      setEmail("");
      setStatus("pending");
      setDecisionMaker("");
      setWebsite("");
      setNotes("");

      setFeedback({
        type: "ok",
        message: "Lead registado com sucesso após confirmação manual (Sim).",
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de ligação ao enviar o pedido.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-neutral-100">
      <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-6 shadow-sm">
        <div className="mb-6">
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Comando RD · Enzo Operacional
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Enzo — Gestão de Leads</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Fluxo com aprovação manual explícita (Sim / Não) e sem execução
            externa automática.
          </p>
        </div>

        <form onSubmit={handlePrepareAction} className="space-y-4">
          <div>
            <label
              htmlFor="company_name"
              className="mb-1 block text-sm font-medium text-neutral-200"
            >
              Empresa *
            </label>
            <input
              id="company_name"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Atlântico Digital Lda"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-neutral-400"
              required
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-neutral-200"
            >
              E-mail *
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contacto@empresa.cv"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-neutral-400"
              required
            />
          </div>

          <div>
            <label
              htmlFor="status"
              className="mb-1 block text-sm font-medium text-neutral-200"
            >
              Estado
            </label>
            <select
              id="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as LeadStatus)}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-neutral-400"
            >
              {LEAD_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="decision_maker"
                className="mb-1 block text-sm font-medium text-neutral-200"
              >
                Decisor
              </label>
              <input
                id="decision_maker"
                type="text"
                value={decisionMaker}
                onChange={(e) => setDecisionMaker(e.target.value)}
                placeholder="Nome do responsável"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-neutral-400"
              />
            </div>

            <div>
              <label
                htmlFor="website"
                className="mb-1 block text-sm font-medium text-neutral-200"
              >
                Website
              </label>
              <input
                id="website"
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://empresa.cv"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-neutral-400"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="notes"
              className="mb-1 block text-sm font-medium text-neutral-200"
            >
              Notas
            </label>
            <textarea
              id="notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexto ou observações internas..."
              className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-neutral-400"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
          >
            Preparar registo (pede Sim / Não)
          </button>
        </form>

        {draftAction && (
          <section className="mt-6 rounded-lg border border-amber-500/40 bg-amber-950/20 p-4">
            <h2 className="text-sm font-semibold text-amber-300">
              Confirmação manual necessária — Sim / Não
            </h2>
            <p className="mt-1 text-xs text-neutral-300">
              Nenhum envio externo automático é feito. Confirma se queres
              avançar com este registo:
            </p>
            <ul className="mt-3 space-y-1 text-xs text-neutral-200">
              <li>
                <strong>Empresa:</strong> {draftAction.companyName}
              </li>
              <li>
                <strong>E-mail:</strong> {draftAction.email}
              </li>
              <li>
                <strong>Estado:</strong> {draftAction.status}
              </li>
              {draftAction.decisionMaker && (
                <li>
                  <strong>Decisor:</strong> {draftAction.decisionMaker}
                </li>
              )}
              {draftAction.website && (
                <li>
                  <strong>Website:</strong> {draftAction.website}
                </li>
              )}
              {draftAction.notes && (
                <li>
                  <strong>Notas:</strong> {draftAction.notes}
                </li>
              )}
            </ul>

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={handleConfirmYes}
                disabled={submitting}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-neutral-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? "A enviar..." : "Sim"}
              </button>
              <button
                type="button"
                onClick={handleCancelAction}
                disabled={submitting}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-medium text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
              >
                Não
              </button>
            </div>
          </section>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-5 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
                : feedback.type === "error"
                ? "border-red-500/40 bg-red-950/30 text-red-200"
                : "border-neutral-700 bg-neutral-900 text-neutral-200"
            }`}
          >
            {feedback.message}
          </div>
        )}
      </div>
    </main>
  );
}

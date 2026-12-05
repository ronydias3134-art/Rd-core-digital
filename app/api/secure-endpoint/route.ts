import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const ALLOWED_LEAD_FIELDS = new Set([
  "company_name",
  "nome",
  "decision_maker",
  "email",
  "website",
  "status",
  "notes",
  "origem",
]);

function getHmacSecret(): string | null {
  const secret =
    process.env.API_HMAC_SECRET ||
    process.env.WEBHOOK_HMAC_SECRET ||
    process.env.WEBHOOK_SECRET;
  return secret && secret.trim() ? secret.trim() : null;
}

function verifyHmacSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = getHmacSecret();
  if (!secret || !signatureHeader) return false;

  const cleanSig = signatureHeader.replace(/^sha256=/i, "").trim();
  if (!cleanSig) return false;

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(cleanSig, "utf8");

  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature =
      req.headers.get("x-signature-256") ||
      req.headers.get("x-hmac-signature") ||
      req.headers.get("x-signature");

    if (!verifyHmacSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Assinatura inválida ou ausente." },
        { status: 401 }
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json(
          { error: "Corpo JSON inválido." },
          { status: 400 }
        );
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "JSON malformado." },
        { status: 400 }
      );
    }

    const unknownKeys = Object.keys(body).filter(
      (key) => !ALLOWED_LEAD_FIELDS.has(key)
    );
    if (unknownKeys.length > 0) {
      return NextResponse.json(
        {
          error: `Campo(s) não permitido(s) ou inexistente(s): ${unknownKeys.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const rawCompanyName =
      typeof body.company_name === "string"
        ? body.company_name.trim()
        : typeof body.nome === "string"
          ? body.nome.trim()
          : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const decisionMaker =
      typeof body.decision_maker === "string" ? body.decision_maker.trim() : "";
    const website = typeof body.website === "string" ? body.website.trim() : "";
    const status =
      typeof body.status === "string" && body.status.trim()
        ? body.status.trim()
        : "pendente";
    const origem =
      typeof body.origem === "string" && body.origem.trim()
        ? body.origem.trim()
        : "secure-endpoint";
    const notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : `origem:${origem}`;

    if (!rawCompanyName || !email) {
      return NextResponse.json(
        { error: "Campos 'company_name' (ou 'nome') e 'email' são obrigatórios." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Configuração do Supabase ausente no servidor." },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });

    const payload: Record<string, string> = {
      company_name: rawCompanyName,
      email,
      status,
      notes,
    };
    if (decisionMaker) payload.decision_maker = decisionMaker;
    if (website) payload.website = website;

    const { data, error } = await supabase
      .from("leads")
      .insert(payload)
      .select("id, created_at, company_name, decision_maker, email, website, status, notes")
      .single();

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, lead: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro interno no servidor.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

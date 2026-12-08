import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = [
  "lead_enrichment",
  "outreach_draft",
  "follow_up_draft",
  "sample_preparation",
] as const;

type AllowedAction = (typeof ALLOWED_ACTIONS)[number];

const ALLOWED_LEAD_STATUSES = new Set([
  "pending",
  "contacted",
  "qualified",
  "closed",
  "rejected",
]);

interface LeadMapInput {
  companyName: string;
  email: string;
  source: string;
  initialAction: AllowedAction;
  status: string;
  decisionMaker?: string;
  website?: string;
  contextNotes?: string;
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function getClientIdentifier(req: NextRequest): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown-client";
}

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const current = rateLimitStore.get(clientKey);

  if (!current || now > current.resetAt) {
    rateLimitStore.set(clientKey, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return false;
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }

  current.count += 1;
  return false;
}

function verifyHmacSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WEBHOOK_HMAC_SECRET || process.env.LEADS_HMAC_SECRET;
  if (!secret || !signatureHeader) {
    return false;
  }

  const normalizedHeader = signatureHeader.replace(/^sha256=/i, "").trim();
  if (!normalizedHeader) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const actualBuf = Buffer.from(normalizedHeader, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");

  if

// The site's own Worker API (contract: .shipsite/plan/backend-contract.md).
// Mounted in worker.mjs after the platform auth bridge, before static assets.
//
// Free-first launch: sign-in and selling are deferred (lib/site-config.json
// freeFirstLaunch), so nothing links here from the pages and /api/generate
// answers 402 to every caller today. The metered path is fully implemented so
// it works unchanged when the owner's Google broker pair and LLM_API_KEY are
// bound: signed-in buyers on Pro (530 cloud generations a month, monthly or
// yearly) or a 130-credit pack get a Gemini-compatible cloud reply with
// per-sentence feedback, counted in D1 usage_counts.

import { recordTrialTask } from "./trial-task.mjs";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function redirect(location) {
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

function hexId(prefix, bytes = 8) {
  const raw = new Uint8Array(bytes);
  crypto.getRandomValues(raw);
  return prefix + Array.from(raw, (n) => n.toString(16).padStart(2, "0")).join("");
}

function isProbe(request) {
  return request.headers.has("x-shipsite-probe") || request.headers.has("x-shipsite-qa-visit");
}

// --- entitlements (Monetization Contract) ---
const TIER_LIMITS = {
  pro: { billing_period: "month", monthly: 530 },
  pro_yearly: { billing_period: "year", monthly: 530 },
  credit_pack: { billing_period: "none", total: 130 },
};

function cookieValue(request, name) {
  const match = (request.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (!match) return "";
  try { return decodeURIComponent(match[1]); } catch { return match[1]; }
}

async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
}

// Mirror the platform auth module: a browser navigation is redirected, a
// script calling the route (fetch, JSON accept) gets JSON answers.
function wantsJson(request) {
  const mode = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  if (mode === "navigate" || mode === "nested-navigate") return false;
  const accept = (request.headers.get("accept") || "").toLowerCase();
  if (accept.includes("text/html")) return false;
  return true;
}

// The session row belongs to the platform auth bridge (shipsite_session
// cookie, shipsite_sessions table with token_hash = SHA-256 hex of the token,
// user_sub, user_email, expires_at ISO). Read defensively: the bridge is not
// bound on this free-first launch, it owns its schema, and legacy
// direct-login rows (token / session_token columns) stay valid.
async function findSession(env, request) {
  if (!env.DB) return null;
  const token = cookieValue(request, "shipsite_session");
  if (!/^[A-Za-z0-9_.-]{16,128}$/.test(token)) return null;
  let row = null;
  try { row = await env.DB.prepare("SELECT * FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).first(); } catch { row = null; }
  if (!row) {
    for (const column of ["token", "session_token"]) {
      try { row = await env.DB.prepare(`SELECT * FROM shipsite_sessions WHERE ${column} = ?`).bind(token).first(); } catch { row = null; }
      if (row) break;
    }
  }
  if (!row) return null;
  const googleId = row.user_sub ?? row.google_id ?? row.googleId ?? row.google ?? null;
  const email = row.user_email ?? row.email ?? "";
  const expires = row.expires_at ?? row.expiresAt ?? row.expiry ?? row.expires ?? 0;
  const expiresMs = typeof expires === "number" ? (expires > 1e12 ? expires : expires * 1000) : Date.parse(String(expires));
  if (!googleId || (Number.isFinite(expiresMs) && expiresMs < Date.now())) return null;
  return { googleId: String(googleId), email: String(email || "") };
}

async function activePlan(db, googleId) {
  if (!db || !googleId) return null;
  try {
    const row = await db.prepare("SELECT tier, billing_period, status FROM orders_and_plans WHERE google_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1").bind(googleId).first();
    if (!row || !TIER_LIMITS[row.tier]) return null;
    return { tier: row.tier, billing_period: row.billing_period || TIER_LIMITS[row.tier].billing_period };
  } catch { return null; }
}

function monthPeriod(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function usedCount(db, googleId, period) {
  if (!db) return 0;
  try {
    const row = await db.prepare("SELECT count FROM usage_counts WHERE google_id = ? AND period = ?").bind(googleId, period).first();
    return row?.count ?? 0;
  } catch { return 0; }
}

const minuteWindows = new Map();
function overRateLimit(googleId) {
  const bucket = Math.floor(Date.now() / 60000);
  const key = `${googleId}:${bucket}`;
  const count = (minuteWindows.get(key) ?? 0) + 1;
  minuteWindows.set(key, count);
  if (minuteWindows.size > 4096) {
    for (const k of minuteWindows.keys()) {
      if (!k.endsWith(`:${bucket}`)) minuteWindows.delete(k);
      if (minuteWindows.size <= 2048) break;
    }
  }
  return count > 60;
}

async function callModel(env, { topic, turn, history }) {
  const base = String(env.LLM_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
  const model = String(env.LLM_MODEL || "gemini-2.0-flash");
  const system = [
    "You are a friendly English conversation partner for an adult learner.",
    topic ? `The conversation topic: ${topic}.` : "Keep the conversation on everyday topics.",
    "Reply in 2-4 short, natural sentences at the learner's level.",
    "Then check the learner's last message; for each sentence that needs fixing add one note.",
    'Answer only with a JSON object {"reply": string, "notes": [{"sentence": string, "note": string}]} where note gives the corrected sentence and a one-sentence reason. If nothing needs fixing, notes is [].',
  ].join(" ");
  const contents = [];
  history.forEach((text, i) => contents.push({ role: i % 2 === 0 ? "user" : "model", parts: [{ text }] }));
  contents.push({ role: "user", parts: [{ text: turn }] });
  try {
    const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 600, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) return null;
    try {
      const parsed = JSON.parse(text);
      const notes = Array.isArray(parsed?.notes)
        ? parsed.notes.filter((n) => n && typeof n.sentence === "string" && typeof n.note === "string").slice(0, 6)
        : [];
      const reply = typeof parsed?.reply === "string" && parsed.reply.trim() ? parsed.reply.trim() : text.trim();
      return { reply, notes };
    } catch {
      return { reply: text.trim(), notes: [] };
    }
  } catch {
    return null;
  }
}

async function handleGenerate(request, env, ctx) {
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const topic = typeof body?.topic === "string" ? body.topic.slice(0, 64) : "";
  const turn = typeof body?.turn === "string" ? body.turn.trim().slice(0, 2000) : "";
  const history = Array.isArray(body?.history)
    ? body.history.filter((t) => typeof t === "string" && t.trim()).slice(-12).map((t) => t.trim().slice(0, 2000))
    : [];
  if (!turn) return json({ error: "invalid_request", detail: "turn is required" }, 400);
  const session = await findSession(env, request);
  if (!session) return json({ error: "upgrade_required", detail: "no cloud allowance on the free tier" }, 402);
  const plan = await activePlan(env.DB, session.googleId);
  if (!plan) return json({ error: "upgrade_required", detail: "no cloud allowance on the free tier" }, 402);
  if (!env.LLM_API_KEY) return json({ error: "llm_not_connected" }, 503);
  const limit = TIER_LIMITS[plan.tier];
  const period = plan.tier === "credit_pack" ? "total" : monthPeriod();
  const cap = plan.tier === "credit_pack" ? limit.total : limit.monthly;
  if (overRateLimit(session.googleId)) return json({ error: "rate_limited", detail: "too many requests, try again in a minute" }, 429);
  const used = await usedCount(env.DB, session.googleId, period);
  if (used >= cap) return json({ error: "quota_reached", used, cap }, 429);
  const result = await callModel(env, { topic, turn, history });
  if (!result) {
    ctx?.waitUntil?.(recordTrialTask(env.DB, {
      projectId: env.SHIPSITE_PROJECT_ID || "", jobId: hexId("gen_", 16), completedAt: new Date().toISOString(),
      outcome: "error", production: env.SHIPSITE_ENVIRONMENT === "production",
      realVisitor: !isProbe(request), analyticsAllowed: !isProbe(request) && env.SHIPSITE_ANALYTICS !== "off",
      access: "paid", costMicros: null, allowance: null, hit: false, coveredFrom: null,
    }));
    return json({ error: "generation_failed" }, 503);
  }
  try {
    await env.DB.prepare("INSERT INTO usage_counts (google_id, period, count) VALUES (?, ?, 1) ON CONFLICT (google_id, period) DO UPDATE SET count = count + 1")
      .bind(session.googleId, period).run();
  } catch { /* metering failure must not turn a good reply into an error */ }
  ctx?.waitUntil?.(recordTrialTask(env.DB, {
    projectId: env.SHIPSITE_PROJECT_ID || "", jobId: hexId("gen_", 16), completedAt: new Date().toISOString(),
    outcome: "ok", production: env.SHIPSITE_ENVIRONMENT === "production",
    realVisitor: !isProbe(request), analyticsAllowed: !isProbe(request) && env.SHIPSITE_ANALYTICS !== "off",
    access: "paid", costMicros: null, allowance: null, hit: false, coveredFrom: null,
  }));
  return json(result);
}

async function handlePlan(request, env) {
  const free = { tier: "free", billing_period: "none", metered_units_per_month: 0, remaining: 0 };
  const session = await findSession(env, request);
  if (!session) return json(free);
  const plan = await activePlan(env.DB, session.googleId);
  if (!plan) return json(free);
  const limit = TIER_LIMITS[plan.tier];
  const period = plan.tier === "credit_pack" ? "total" : monthPeriod();
  const cap = plan.tier === "credit_pack" ? limit.total : limit.monthly;
  const used = await usedCount(env.DB, session.googleId, period);
  return json({ tier: plan.tier, billing_period: plan.billing_period, metered_units_per_month: cap, remaining: Math.max(0, cap - used) });
}

async function verifyStripeSignature(header, rawBody, secret, toleranceSec = 300) {
  if (typeof header !== "string" || !header) return false;
  const fields = header.split(",").map((part) => part.trim());
  const ts = fields.find((field) => /^t=\d+$/.test(field))?.slice(2);
  const signatures = fields.filter((field) => /^v1=[a-f0-9]{64}$/i.test(field)).map((field) => field.slice(3));
  if (!ts || !signatures.length) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const payload = new TextEncoder().encode(`${ts}.${rawBody}`);
  for (const sig of signatures) {
    const bytes = Uint8Array.from(sig.match(/../g), (pair) => parseInt(pair, 16));
    if (await crypto.subtle.verify("HMAC", key, bytes, payload)) return true;
  }
  return false;
}

async function handleWebhook(request, env) {
  const secret = String(env.STRIPE_WEBHOOK_SECRET || env.PAYMENT_WEBHOOK_SECRET || "");
  if (secret.length < 16) return json({ error: "webhook_not_configured" }, 503);
  const raw = await request.text();
  if (!(await verifyStripeSignature(request.headers.get("stripe-signature"), raw, secret))) {
    return json({ error: "invalid_signature" }, 400);
  }
  let event = null;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  if (!event || typeof event !== "object" || !event.type) return json({ error: "invalid_json" }, 400);
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  // The event is verified here; fulfillStripeEvent is the shared fulfillment
  // logic (the relay mount calls it with its own verified events).
  try {
    const outcome = await fulfillStripeEvent(event, env);
    if (!outcome) return json({ error: "fulfillment_failed" }, 500);
    return json(outcome);
  } catch (error) {
    console.warn("stripe_fulfillment_failed:", error?.message ?? error);
    return json({ error: "fulfillment_failed" }, 500);
  }
}

// --- Stripe fulfillment (shared: /api/pay/webhook + the relay mount) ---
// Receives an ALREADY VERIFIED event: no signature or relay-secret check in
// here. Grants only what the pricing contract sells, matched on the checkout
// metadata (shipsite_project_id / order_id / shipsite_tier_id), amount,
// currency and period; dedupes by Stripe event id (shipsite_relay_events,
// the same table the relay module uses) and by durable order_id.
const TIER_CONTRACT = {
  pro: { tier: "pro", interval: "month", amountUsd: 7 },
  "pro-annual": { tier: "pro_yearly", interval: "year", amountUsd: 70 },
  pack: { tier: "credit_pack", interval: "none", amountUsd: 3.99 },
};
const SUBSCRIPTION_TIERS = new Set(["pro", "pro_yearly"]);
const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing", "past_due"]);

const round2 = (n) => Math.round(n * 100) / 100;

let relayTableReady = null;
function ensureRelayTable(db) {
  if (!relayTableReady) {
    relayTableReady = db
      .prepare("CREATE TABLE IF NOT EXISTS shipsite_relay_events (event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, processed_at_ms INTEGER NOT NULL)")
      .run()
      .catch((error) => { relayTableReady = null; throw error; });
  }
  return relayTableReady;
}

async function orderDigest(provider, orderId) {
  return sha256Hex(`${provider}:${orderId}`);
}

// Server-only analytics events (production + real visitors; test-mode grants
// are marked test: true so the preview can prove fulfillment offline).
async function recordEvent(db, name, props) {
  const bytes = new TextEncoder().encode(JSON.stringify([name, props.shipsite_project_id, props.order_id_digest]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const id = "evs_" + Array.from(digest.slice(0, 8), (n) => n.toString(16).padStart(2, "0")).join("");
  await db.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, '/', ?, ?, '') ON CONFLICT (id) DO NOTHING")
    .bind(id, name, JSON.stringify(props), new Date().toISOString()).run();
}

export async function fulfillStripeEvent(event, env) {
  const db = env?.DB;
  if (!db) return false;
  if (!event || typeof event !== "object" || typeof event.type !== "string" || !event.data?.object) return false;
  await ensureRelayTable(db);
  const eventId = typeof event.id === "string" ? event.id : "";
  if (eventId) {
    const seen = await db.prepare("SELECT event_id FROM shipsite_relay_events WHERE event_id = ?").bind(eventId).first();
    if (seen) return { received: true, duplicate: true };
  }
  const object = event.data.object;
  const projectId = typeof env.SHIPSITE_PROJECT_ID === "string" ? env.SHIPSITE_PROJECT_ID.trim() : "";
  const metadata = object.metadata && typeof object.metadata === "object" ? object.metadata : {};
  const metaProject = typeof metadata.shipsite_project_id === "string" ? metadata.shipsite_project_id : "";
  // A checkout tagged for another project is never granted here.
  if (metaProject && projectId && metaProject !== projectId) return { received: true, granted: false, reason: "project_mismatch" };

  let outcome;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      outcome = await grantCheckoutSession(object, event, db, projectId);
      break;
    case "invoice.paid":
      outcome = await grantInvoicePaid(object, event, db, projectId);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      outcome = await syncSubscription(object, db, projectId);
      break;
    case "charge.refunded":
      outcome = await applyRefund(object, event, db, projectId);
      break;
    default:
      outcome = { received: true, granted: false, reason: "unhandled_type" };
  }
  if (eventId) {
    await db.prepare("INSERT INTO shipsite_relay_events (event_id, event_type, processed_at_ms) VALUES (?, ?, ?) ON CONFLICT (event_id) DO NOTHING")
      .bind(eventId, event.type, Date.now()).run();
  }
  return outcome;
}

function contractFor(metadata) {
  const tierId = typeof metadata?.shipsite_tier_id === "string" ? metadata.shipsite_tier_id.trim() : "";
  return TIER_CONTRACT[tierId] ? { tierId, ...TIER_CONTRACT[tierId] } : null;
}

async function grantOrder(db, projectId, order) {
  const existing = await db.prepare("SELECT id, status FROM orders_and_plans WHERE order_id = ?").bind(order.orderId).first();
  if (existing) {
    // Same durable order: idempotent, no second grant, no duplicate event.
    if (existing.status !== "active" && existing.status !== "refunded" && existing.status !== "canceled") {
      await db.prepare("UPDATE orders_and_plans SET status = 'active' WHERE id = ?").bind(existing.id).run();
    }
    return { received: true, granted: true, duplicate: true, plan: order.tierId, order_id: order.orderId };
  }
  await db.prepare(
    "INSERT INTO orders_and_plans (google_id, stripe_customer_id, tier, billing_period, status, order_id, stripe_event_id, stripe_payment_intent, stripe_subscription_id, stripe_price_id, amount_usd, currency, livemode) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    order.buyer,
    order.stripeCustomerId ?? null,
    order.tier,
    order.tier === "credit_pack" ? "none" : order.billingPeriod,
    order.orderId,
    order.eventId ?? null,
    order.stripePaymentIntentId ?? null,
    order.stripeSubscriptionId ?? null,
    order.stripePriceId ?? null,
    order.amountUsd ?? null,
    order.currency ?? null,
    order.livemode ? 1 : 0
  ).run();
  const base = {
    shipsite_project_id: projectId,
    plan: order.tierId,
    billing_period: order.tier === "credit_pack" ? "none" : order.billingPeriod,
    amount_usd: order.amountUsd,
    currency: order.currency,
    provider: "stripe",
    order_id_digest: order.digest,
    test: !order.livemode,
  };
  await recordEvent(db, "purchase", base);
  await recordEvent(db, "checkout_completed", {
    shipsite_project_id: projectId,
    plan: order.tierId,
    amount_usd: order.amountUsd,
    order_id_digest: order.digest,
    test: !order.livemode,
  });
  return { received: true, granted: true, plan: order.tierId, order_id: order.orderId };
}

async function grantCheckoutSession(session, event, db, projectId) {
  const metadata = session.metadata && typeof session.metadata === "object" ? session.metadata : {};
  const contract = contractFor(metadata);
  if (!contract) return { received: true, granted: false, reason: "unknown_tier" };
  const mode = session.mode === "subscription" ? "subscription" : "payment";
  if (mode === "subscription" && contract.interval === "none") return { received: true, granted: false, reason: "wrong_interval" };
  if (mode === "payment" && contract.interval !== "none") return { received: true, granted: false, reason: "wrong_interval" };
  if (session.status !== "complete" && session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    return { received: true, granted: false, reason: "session_unpaid" };
  }
  const currency = String(session.currency || "").toLowerCase();
  if (currency !== "usd") return { received: true, granted: false, reason: "currency_mismatch", got: currency || null };
  const amountUsd = Number.isFinite(session.amount_total) ? round2(session.amount_total / 100) : null;
  if (amountUsd !== contract.amountUsd) return { received: true, granted: false, reason: "amount_mismatch", expected: contract.amountUsd, got: amountUsd };
  const buyer = String(metadata.user_sub || session.client_reference_id || session.customer_email || session.customer_details?.email || "").trim();
  if (!buyer) return { received: true, granted: false, reason: "buyer_missing" };
  const orderId = typeof metadata.order_id === "string" && metadata.order_id.trim() ? metadata.order_id.trim() : `stripe:checkout:${session.id}`;
  return grantOrder(db, projectId, {
    orderId,
    digest: await orderDigest("stripe", orderId),
    buyer: buyer.includes("@") ? buyer.toLowerCase() : buyer,
    tierId: contract.tierId,
    tier: contract.tier,
    billingPeriod: contract.interval,
    amountUsd,
    currency,
    livemode: event.livemode === true,
    eventId: typeof event.id === "string" ? event.id : null,
    stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
    stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null,
    stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null,
    stripePriceId: null,
  });
}

// A renewal (or the invoice that creates the subscription) keeps the plan
// active; an invoice for a subscription we never granted is not invented here.
async function grantInvoicePaid(invoice, event, db, projectId) {
  const reason = typeof invoice.billing_reason === "string" ? invoice.billing_reason : "";
  if (reason && reason !== "subscription_create" && reason !== "subscription_cycle") {
    return { received: true, granted: false, reason: "not_a_subscription_invoice" };
  }
  const subId = typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id ?? null;
  if (!subId) return { received: true, granted: false, reason: "not_a_subscription_invoice" };
  const row = await db.prepare("SELECT id, status, tier FROM orders_and_plans WHERE stripe_subscription_id = ? LIMIT 1").bind(subId).first();
  if (row) {
    if (row.status !== "active" && row.status !== "refunded" && row.status !== "canceled") {
      await db.prepare("UPDATE orders_and_plans SET status = 'active' WHERE id = ?").bind(row.id).run();
    }
    return { received: true, granted: true, duplicate: true, plan: row.tier };
  }
  const metadata = invoice.metadata && typeof invoice.metadata === "object" ? invoice.metadata : {};
  const contract = contractFor(metadata);
  if (!contract) return { received: true, granted: false, reason: "unknown_tier" };
  const amountUsd = Number.isFinite(invoice.amount_paid) ? round2(invoice.amount_paid / 100) : null;
  if (amountUsd !== contract.amountUsd) return { received: true, granted: false, reason: "amount_mismatch", expected: contract.amountUsd, got: amountUsd };
  const buyer = String(metadata.user_sub || invoice.customer_email || "").trim();
  if (!buyer) return { received: true, granted: false, reason: "buyer_missing" };
  const orderId = typeof metadata.order_id === "string" && metadata.order_id.trim() ? metadata.order_id.trim() : `stripe:invoice:${invoice.id}`;
  const currency = String(invoice.currency || "usd").toLowerCase();
  if (currency !== "usd") return { received: true, granted: false, reason: "currency_mismatch", got: currency };
  return grantOrder(db, projectId, {
    orderId,
    digest: await orderDigest("stripe", orderId),
    buyer: buyer.includes("@") ? buyer.toLowerCase() : buyer,
    tierId: contract.tierId,
    tier: contract.tier,
    billingPeriod: contract.interval,
    amountUsd,
    currency,
    livemode: event.livemode === true,
    eventId: typeof event.id === "string" ? event.id : null,
    stripeCustomerId: typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id ?? null,
    stripeSubscriptionId: subId,
    stripePaymentIntentId: typeof invoice.payment_intent === "string" ? invoice.payment_intent : invoice.payment_intent?.id ?? null,
    stripePriceId: typeof invoice.lines?.data?.[0]?.price?.id === "string" ? invoice.lines.data[0].price.id : null,
  });
}

// Renewals, plan changes (the tier follows the checkout metadata's
// shipsite_tier_id) and cancellations: the entitlement row follows the
// subscription's live status, so Pro limits end when the plan does.
async function syncSubscription(subscription, db, projectId) {
  const subId = typeof subscription.id === "string" ? subscription.id : "";
  if (!subId) return { received: true, granted: false, reason: "subscription_missing" };
  const row = await db.prepare("SELECT id, status, tier, billing_period FROM orders_and_plans WHERE stripe_subscription_id = ? LIMIT 1").bind(subId).first();
  if (!row) return { received: true, granted: false, reason: "no_matching_order" };
  const metadata = subscription.metadata && typeof subscription.metadata === "object" ? subscription.metadata : {};
  const contract = contractFor(metadata);
  const active = ACTIVE_SUBSCRIPTION_STATUSES.has(String(subscription.status || ""));
  const desiredStatus = active ? "active" : "canceled";
  const desiredTier = contract ? contract.tier : null;
  if (row.status !== desiredStatus || (desiredTier && row.tier !== desiredTier)) {
    const desiredPeriod = contract && desiredTier !== row.tier ? (desiredTier === "credit_pack" ? "none" : contract.interval) : row.billing_period;
    await db.prepare("UPDATE orders_and_plans SET status = ?, tier = ?, billing_period = ? WHERE id = ?")
      .bind(desiredStatus, desiredTier ?? row.tier, desiredPeriod ?? "none", row.id).run();
  }
  return { received: true, granted: active, plan: desiredTier ?? row.tier };
}

// A refund ends the plan it paid for (subscription or one-time); a refund
// that matches nothing is logged, never ignored silently.
async function applyRefund(charge, event, db, projectId) {
  const intentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id ?? null;
  const row = intentId
    ? await db.prepare("SELECT id, order_id, tier, status, amount_usd FROM orders_and_plans WHERE stripe_payment_intent = ? LIMIT 1").bind(intentId).first()
    : null;
  if (!row) {
    console.warn("stripe_refund_matched_no_order:", typeof event?.id === "string" ? event.id : "unknown");
    return { received: true, refunded: false, reason: "no_matching_order" };
  }
  const fullyRefunded = charge.refunded === true
    || (Number.isFinite(charge.amount_refunded) && Number.isFinite(charge.amount) && charge.amount_refunded >= charge.amount);
  if (!fullyRefunded) return { received: true, refunded: false, reason: "partial_refund_keeps_plan" };
  if (row.status === "refunded") return { received: true, refunded: true, duplicate: true, order_id: row.order_id };
  await db.prepare("UPDATE orders_and_plans SET status = 'refunded', refunded_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), row.id).run();
  await recordEvent(db, "refund", {
    shipsite_project_id: projectId,
    plan: row.tier,
    amount_usd: Number.isFinite(charge.amount_refunded) ? round2(charge.amount_refunded / 100) : row.amount_usd,
    currency: String(charge.currency || "usd").toLowerCase(),
    provider: "stripe",
    order_id_digest: await orderDigest("stripe", String(row.order_id || "")),
    test: event.livemode !== true,
  });
  return { received: true, refunded: true, order_id: row.order_id };
}

// Free-first launch: sign-in is deferred. With the unified broker unbound the
// site's own handlers answer exactly like the platform module does when the
// provider is missing (browser redirect, JSON 409) — never a dead link, and
// never a session.
function signInUnavailable(request) {
  if (wantsJson(request)) return json({ error: "google_auth_not_configured" }, 409);
  return redirect(`${new URL(request.url).origin}/?sign_in=google_auth_not_configured`);
}

// /api/auth/me over the platform bridge's own session rows (token_hash =
// SHA-256 hex of the shipsite_session token) or legacy direct-login rows.
async function handleAuthMe(request, env) {
  const session = await findSession(env, request);
  if (!session) return json({ signedIn: false }, 401);
  let plan = "free";
  let subscription = false;
  const entitlement = await activePlan(env.DB, session.googleId);
  if (entitlement) {
    plan = entitlement.tier;
    subscription = SUBSCRIPTION_TIERS.has(entitlement.tier);
  }
  const email = session.email;
  return json({
    signedIn: true,
    user: { email: email || null, name: email ? email.split("@")[0] : null, picture: null },
    plan,
    subscription,
  });
}

// Delete or revoke the session row, clear both session cookies, 303 to / for
// a browser navigation and JSON for fetch.
async function handleAuthLogout(request, env) {
  const token = cookieValue(request, "shipsite_session");
  if (token && env.DB) {
    try {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
      for (const column of ["token", "session_token"]) {
        try { await env.DB.prepare(`DELETE FROM shipsite_sessions WHERE ${column} = ?`).bind(token).run(); } catch { /* legacy column absent */ }
      }
    } catch { /* best-effort session cleanup */ }
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const headers = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  headers.append("Set-Cookie", `shipsite_session=; Path=/; HttpOnly${secure}; SameSite=Lax; Max-Age=0`);
  headers.append("Set-Cookie", `shipsite_session_hint=; Path=/${secure}; SameSite=Lax; Max-Age=0`);
  if (wantsJson(request) || (request.headers.get("x-requested-with") || "").toLowerCase() === "fetch") {
    headers.set("Content-Type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ ok: true, signedIn: false }), { status: 200, headers });
  }
  headers.set("Location", "/");
  return new Response(null, { status: 303, headers });
}

async function handleContact(request, env, url) {
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  let form = null;
  const type = (request.headers.get("content-type") || "").toLowerCase();
  try {
    if (type.includes("application/json")) {
      const data = await request.json();
      form = new Map(Object.entries(data && typeof data === "object" ? data : {}));
    } else {
      form = await request.formData();
    }
  } catch { return json({ error: "invalid_request" }, 400); }
  const value = (key) => { const v = form?.get?.(key); return typeof v === "string" ? v.trim() : ""; };
  const email = value("email");
  const message = value("message");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
    return json({ error: "invalid_request", detail: "email and message are required" }, 400);
  }
  const payload = {
    name: value("name"),
    email,
    message: message.slice(0, 5000),
    topic: value("topic"),
    path: value("path") || url.pathname || "/contact/",
    user_agent: (request.headers.get("user-agent") || "").slice(0, 256),
  };
  try {
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
      .bind(hexId("msg_"), payload.path, JSON.stringify(payload), new Date().toISOString()).run();
  } catch { return json({ error: "storage_unavailable" }, 503); }
  return json({ ok: true, stored: true });
}

const SERVER_ONLY_EVENTS = new Set(["purchase", "refund", "paid_task", "checkout_started", "checkout_completed", "trial_task"]);

async function handleEvents(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 64) : "";
  if (!name) return json({ error: "invalid_event" }, 400);
  if (SERVER_ONLY_EVENTS.has(name)) return json({ error: "server_only_event" }, 400);
  let props = body?.props && typeof body.props === "object" && !Array.isArray(body.props) ? { ...body.props } : {};
  if (isProbe(request)) props = { ...props, probe: 1 };
  if (env.DB) {
    try {
      await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(hexId("evs_"), name, typeof body?.path === "string" ? body.path.slice(0, 256) : "/", JSON.stringify(props), new Date().toISOString(),
          typeof body?.sid === "string" ? body.sid.slice(0, 64) : "").run();
    } catch (error) { console.warn("events_insert_failed:", error?.message ?? error); }
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function handleShipsiteApi(request, env, ctx) {
  let url;
  try { url = new URL(request.url); } catch { return null; }
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;
  if (path === "/api/generate") return method === "POST" ? handleGenerate(request, env, ctx) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path === "/api/pay/plan") return method === "GET" ? handlePlan(request, env) : json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  if (path === "/api/pay/checkout") return json({ error: "sales_not_available", detail: "Paid plans open when sign-in launches. The practice tool itself stays free." }, 503);
  if (path === "/api/pay/return") return redirect("/pricing/");
  if (path === "/api/pay/portal") return redirect("/pricing/");
  if (path === "/api/pay/webhook") return method === "POST" ? handleWebhook(request, env) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path === "/api/pay/status") {
    const secret = env.PAYMENT_SECRET_KEY || env.PAYMENT_TEST_SECRET_KEY || "";
    const live = /^(?:sk|rk)_live_/.test(secret);
    return json({
      keysBound: Boolean(secret),
      mode: secret ? (live ? "live" : "test") : "setup",
      ready: Boolean(secret),
      project: env.SHIPSITE_PROJECT_ID || null,
      products: []
    });
  }
  if (path === "/api/_site/contact") return method === "POST" ? handleContact(request, env, url) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path === "/api/_site/events") return method === "POST" ? handleEvents(request, env) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path === "/api/auth/me") return method === "GET" ? handleAuthMe(request, env) : json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  if (path === "/api/auth/logout") return method === "POST" ? handleAuthLogout(request, env) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path.startsWith("/api/auth/")) return signInUnavailable(request);
  return null;
}

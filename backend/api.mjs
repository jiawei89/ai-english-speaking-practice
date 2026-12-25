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

// The session row belongs to the platform auth bridge (shipsite_session
// cookie, shipsite_sessions table). Read defensively: the bridge is not bound
// on this free-first launch, and it owns its schema.
async function findSession(env, request) {
  if (!env.DB) return null;
  const token = cookieValue(request, "shipsite_session");
  if (!/^[A-Za-z0-9_.-]{16,128}$/.test(token)) return null;
  let row = null;
  for (const column of ["token", "session_token"]) {
    try { row = await env.DB.prepare(`SELECT * FROM shipsite_sessions WHERE ${column} = ?`).bind(token).first(); } catch { row = null; }
    if (row) break;
  }
  if (!row) return null;
  const googleId = row.google_id ?? row.googleId ?? row.google ?? null;
  const expires = row.expires_at ?? row.expiresAt ?? row.expiry ?? 0;
  const expiresMs = typeof expires === "number" ? (expires > 1e12 ? expires : expires * 1000) : Date.parse(String(expires));
  if (!googleId || (Number.isFinite(expiresMs) && expiresMs < Date.now())) return null;
  return { googleId: String(googleId) };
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
  const secret = String(env.PAYMENT_WEBHOOK_SECRET || "");
  if (secret.length < 16) return json({ error: "webhook_not_configured" }, 503);
  const raw = await request.text();
  if (!(await verifyStripeSignature(request.headers.get("stripe-signature"), raw, secret))) {
    return json({ error: "invalid_signature" }, 400);
  }
  let event = null;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  if (!event || typeof event !== "object" || !event.type) return json({ error: "invalid_json" }, 400);
  // Selling is paused on this free-first launch: no checkouts exist to grant.
  // Acknowledge verified notifications without side effects.
  return json({ received: true });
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
  if (path === "/api/_site/contact") return method === "POST" ? handleContact(request, env, url) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path === "/api/_site/events") return method === "POST" ? handleEvents(request, env) : json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (path === "/api/auth/me") return json({ user: null });
  if (path.startsWith("/api/auth/")) return json({ error: "not_found" }, 404);
  return null;
}

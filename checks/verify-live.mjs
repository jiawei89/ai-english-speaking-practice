// checks/verify-live.mjs — the site's own real-path script, run by verify_live
// against the deployed copy in Chromium and in WebKit. It drives every control
// a visitor can use on every page and checks the visible result of each action.
import { chromium, webkit } from "playwright";
import fs from "node:fs/promises";

const BASE = (process.env.SHIPSITE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const ENGINE = process.env.SHIPSITE_BROWSER || "chromium";
const routes = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];

// The words the site's own code writes (lib/ui-strings.ts, en).
const S = {
  micStop: "Stop listening",
  send: "Send this turn",
  unavailable: "Speech recognition isn't available",
  noCatch: "I didn't catch that",
  retry: "Retry this turn",
  restart: "Restart the scene",
  reportClose: "Back to the conversation",
  sampleTry: "Try this example",
  stored: "Message stored",
  soon: "Coming soon",
};

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
let failures = 0;

function ok(name, passed, detail = "") {
  const good = !!passed;
  controls.push({ name, ok: good, detail: String(detail).slice(0, 100) });
  if (!good) failures += 1;
}

function wire(page) {
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (t.includes("Report Only") || t.includes("report-only")) return;
    if (!consoleErrors.some((e) => e.includes(t.slice(0, 60)))) consoleErrors.push(t.slice(0, 160));
  });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (!u.startsWith(BASE)) return;
    failedRequests.push(`${u.slice(BASE.length) || "/"} ${r.failure()?.errorText || "failed"}`.slice(0, 120));
  });
  page.on("response", (r) => {
    const u = r.url();
    if (!u.startsWith(BASE) || r.status() < 400) return;
    failedRequests.push(`${u.slice(BASE.length) || "/"} -> ${r.status()}`.slice(0, 120));
  });
}

async function see(page, selector, timeout = 6000) {
  try {
    await page.locator(selector).first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}
async function say(page, text, timeout = 6000) {
  try {
    await page.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}
async function state(page) {
  return (await page.locator('[data-capability="speaking-practice"]').getAttribute("data-state")) || "";
}

async function routePass(page) {
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const h1 = (await page.locator("h1").first().textContent().catch(() => "")) || "";
    ok(`h1 ${route}`, h1.trim().length > 0, h1.trim().slice(0, 60));
    const chars = ((await page.locator("body").innerText().catch(() => "")) || "").length;
    ok(`page not blank ${route}`, chars > 400, `${chars} chars`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) overflow.push(`${route} 1440w +${over}px`);
  }
}

async function toolFlow(page, label) {
  const tool = page.locator('[data-capability="speaking-practice"]');
  ok(`${label}: tool present`, await see(page, '[data-capability="speaking-practice"]'));
  ok(`${label}: arrival idle`, (await state(page)) === "idle", await state(page));

  const send = page.locator("button.send");
  ok(`${label}: send not ready before input`, (await send.getAttribute("aria-disabled")) === "true", ((await send.textContent()) || "").trim());
  // The press answers even when not ready: force past the aria-disabled
  // actionability check and assert the tool's real answer below.
  await send.click({ force: true });
  ok(`${label}: empty press names the gap`, await say(page, S.noCatch));
  ok(`${label}: error state shows`, (await state(page)) === "error", await state(page));
  ok(`${label}: focus lands in the input`, await page.evaluate(() => document.activeElement && document.activeElement.id === "utter"));

  await page.locator("#scene").selectOption({ index: 1 });
  ok(`${label}: scene changes`, (await page.locator("#scene").inputValue()) !== (await page.locator("#scene option").first().getAttribute("value")));

  const mic = page.locator("#mic");
  await mic.click();
  await page.waitForTimeout(300);
  ok(`${label}: mic goes live`, (await mic.getAttribute("data-recording")) === "true");
  ok(`${label}: mic label says Stop`, (((await page.locator("#mic .mic-label").textContent()) || "")).includes(S.micStop));
  ok(`${label}: listening line shows`, await say(page, "Listening"));
  const hasRec = await page.evaluate(() => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
  if (!hasRec) {
    ok(`${label}: honest notice, no fake transcription`, await say(page, S.unavailable));
    ok(`${label}: partner greets first`, (await page.locator(".turn--ai").count()) >= 1);
  }
  await mic.click();
  await page.waitForTimeout(150);
  ok(`${label}: mic stops`, (await mic.getAttribute("data-recording")) === "false");

  await page.locator("#utter").fill("She have a latte, please.");
  ok(`${label}: send becomes ready`, (await send.getAttribute("aria-disabled")) === null);
  ok(`${label}: send reads the verb`, (((await send.textContent()) || "")).includes(S.send));
  await send.click();
  await page.waitForTimeout(350);
  ok(`${label}: your turn lands marked`, (await page.locator(".turn--me").count()) >= 1);
  ok(`${label}: engine marks the fix`, (await page.locator(".turn--me mark").count()) >= 1);
  ok(`${label}: partner answers`, (await page.locator(".turn--ai").count()) >= 2);
  ok(`${label}: success state`, (await state(page)) === "success", await state(page));

  await page.locator("button.report").click();
  ok(`${label}: report opens`, await see(page, "[data-report]"));
  const rep = ((await page.locator("[data-report]").innerText().catch(() => "")) || "");
  ok(`${label}: report names the scene`, rep.includes("Scene"), rep.split("\n")[1] || rep.slice(0, 40));
  ok(`${label}: report has the counts`, rep.includes("Grammar fixes") && rep.includes("Pronunciation notes"));
  await page.getByText(S.reportClose).click();
  await page.waitForTimeout(150);
  ok(`${label}: report closes back to the script`, !(await see(page, "[data-report]", 800)));

  // The download happens while the script still holds the exchange — the
  // moment a visitor would save it — then the retry takes the turn back.
  try {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 8000 }),
      page.locator('a[data-shipsite-export="txt"]').click(),
    ]);
    const buf = await fs.readFile(await dl.path()).catch(() => null);
    const good = !!buf && buf.length > 40 && buf.subarray(0, 240).toString("utf8").includes("You said");
    ok(`${label}: txt download`, good, buf ? `${buf.length}B text/plain` : "no file");
    downloads.push({ name: "txt", ok: good, type: "text/plain", bytes: buf ? buf.length : 0 });
  } catch (e) {
    ok(`${label}: txt download`, false, String(e).slice(0, 80));
    downloads.push({ name: "txt", ok: false, type: "-", bytes: 0 });
  }

  const before = await page.locator(".turns > .turn").count();
  await page.getByText(S.retry).click();
  await page.waitForTimeout(200);
  const after = await page.locator(".turns > .turn").count();
  ok(`${label}: retry takes the turn back`, after === before - 2, `${before} -> ${after}`);

  await page.locator("details.ss-more summary").click();
  await page.locator("#voice-replies").selectOption("off");
  const t0 = await page.locator(".turns > .turn").count();
  await page.locator(".suggest button").first().click();
  await page.waitForTimeout(300);
  ok(`${label}: chip sends its sentence`, (await page.locator(".turns > .turn").count()) === t0 + 2, `${t0} -> ${await page.locator(".turns > .turn").count()}`);

  await page.locator('[data-shipsite-example]').click();
  await page.waitForTimeout(200);
  const ex = await page.locator("#utter").inputValue();
  ok(`${label}: worked example loads`, /Yesterday/i.test(ex), ex.slice(0, 36));
  await send.click();
  await page.waitForTimeout(350);
  ok(`${label}: example gets an answer`, (await page.locator(".turns > .turn").count()) >= 4);

  const sample = page.locator("[data-shipsite-sample]");
  ok(`${label}: page sample shows engine output`, (await sample.locator("mark").count()) >= 1);
  await page.locator("[data-demo-sample]").click();
  await page.waitForTimeout(400);
  ok(`${label}: sample Try-it loads the tool`, /Yesterday/i.test(await page.locator("#utter").inputValue()));

  const rows = await page.evaluate(() => {
    const sels = ["#scene", "#mic", "#utter", "button.send", ".turns", 'a[data-shipsite-export="txt"]'];
    return sels.map((s) => {
      const el = document.querySelector(s);
      return { s, bottom: el ? Math.round(el.getBoundingClientRect().bottom) : -1 };
    });
  });
  const limit = await page.evaluate(() => window.innerHeight);
  const late = rows.filter((r) => r.bottom > limit);
  ok(`${label}: whole loop fits the first screen`, late.length === 0, late.length ? late.map((b) => `${b.s}@${b.bottom}>${limit}`).join(" ") : `all <= ${limit}`);
}

async function restartPass(page, label) {
  await page.getByText(S.restart).click();
  await page.waitForTimeout(250);
  ok(`${label}: restart returns to idle`, (await state(page)) === "idle", await state(page));
  ok(`${label}: script cleared`, (await page.locator(".turns > .turn").count()) === 0);
}

async function pricingPass(page, label) {
  await page.goto(BASE + "/pricing/", { waitUntil: "load" });
  await page.waitForTimeout(300);
  const cards = await page.locator(".ss-cards .ss-card").count();
  ok(`${label}: tiers render side by side`, cards >= 3, `${cards} cards`);
  const body = ((await page.locator("body").innerText().catch(() => "")) || "");
  ok(`${label}: paid CTAs are honest (free-first)`, body.includes(S.soon), S.soon);
  ok(`${label}: comparison table`, (await page.locator("table").count()) >= 1);
  const group = page.locator('[role="group"][aria-label="Billing period"]');
  ok(`${label}: billing toggle`, await see(page, '[role="group"][aria-label="Billing period"]'));
  await group.locator("button").nth(1).click();
  await page.waitForTimeout(150);
  ok(`${label}: yearly set shows`, await page.locator('[data-billing="yearly"]').isVisible() && !(await page.locator('[data-billing="monthly"]').isVisible()));
  await group.locator("button").nth(0).click();
  ok(`${label}: monthly set returns`, await page.locator('[data-billing="monthly"]').isVisible());
}

async function contactPass(page, label) {
  await page.goto(BASE + "/contact/", { waitUntil: "load" });
  await page.locator("form[data-shipsite-contact]").waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  ok(`${label}: form present`, await see(page, "form[data-shipsite-contact]"));
  await page.locator("#contact-email").fill("verify-live@example.com");
  await page.locator("#contact-topic").selectOption({ index: 1 });
  await page.locator("#contact-message").fill("Sent by the site's own live check. Please ignore.");
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/contact"), { timeout: 15000 }).catch(() => null),
    page.locator('form[data-shipsite-contact] button[type="submit"]').click(),
  ]);
  await page.waitForTimeout(1200);
  const status = (((await page.locator("[data-shipsite-status]").textContent().catch(() => "")) || "")).trim();
  ok(`${label}: status line answers`, status.length > 0, status.slice(0, 60));
  ok(`${label}: message stored`, status.includes(S.stored), status.slice(0, 70));
}

async function phonePass(context, label) {
  const page = await context.newPage();
  wire(page);
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: "load" });
    await page.waitForTimeout(250);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) overflow.push(`${route} 390w +${over}px`);
  }
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForTimeout(300);
  ok(`${label}: tool on the first screen`, await see(page, "#mic"));
  const micTop = await page.evaluate(() => {
    const el = document.getElementById("mic");
    return el ? Math.round(el.getBoundingClientRect().bottom) : -1;
  });
  ok(`${label}: mic within the fold`, micTop > 0 && micTop <= 844, `${micTop}px <= 844px`);
  await toolFlow(page, label);
  await restartPass(page, label);
  await page.close();
}

async function main() {
  const engine = ENGINE === "webkit" ? webkit : chromium;
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    wire(page);
    await routePass(page);
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.waitForTimeout(300);
    await toolFlow(page, "desktop");
    await restartPass(page, "desktop");
    await pricingPass(page, "desktop");
    await contactPass(page, "desktop");
    await context.close();

    if (ENGINE === "chromium") {
      const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await phone.addInitScript(() => {
        try {
          delete Navigator.prototype.gpu;
        } catch {
          /* no gpu anyway */
        }
      });
      await phonePass(phone, "phone");
      await phone.close();
    }
  } finally {
    await browser.close();
  }

  console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, share: undefined, overflow, consoleErrors, failedRequests }));
  const hard = failures + overflow.length + consoleErrors.length + failedRequests.length;
  process.exit(hard === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(String(e));
  console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, overflow, consoleErrors, failedRequests }));
  process.exit(1);
});

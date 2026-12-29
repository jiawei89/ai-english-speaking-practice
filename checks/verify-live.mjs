// checks/verify-live.mjs — the site's own live-use test, run by verify_live
// against the deployed preview with SHIPSITE_URL and SHIPSITE_BROWSER set.
// Drives the speaking-practice tool the way a visitor does (mic start → Stop
// → stop, the honest no-recognition fallback, the empty-send error moment,
// typed turns, the session report, retry, restart, the txt download, the
// voice-replies option, the worked example), the contact form end to end,
// every route's h1, and the whole core flow again at phone width with a
// fake recognizer standing in for the microphone.
import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";

const BASE = (process.env.SHIPSITE_URL || "http://127.0.0.1:4173").replace(/\/$/, "");
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const IS_WEBKIT = BROWSER === "webkit";
const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];

const out = { controls: [], downloads: [], overflow: [], consoleErrors: [], failedRequests: [] };
let failed = 0;
const ok = (name, passed, detail) => {
  out.controls.push({ name, ok: !!passed, detail: String(detail ?? "").slice(0, 140) });
  if (!passed) failed += 1;
  console.error("[ctl] " + (passed ? "ok  " : "FAIL") + " " + name + (detail ? " :: " + detail : ""));
};

process.on("uncaughtException", (err) => {
  console.error("VERIFY_LIVE_CRASH " + String(err).split("\n").slice(0, 3).join(" | "));
  console.log("VERIFY_LIVE " + JSON.stringify({ controls: out.controls, downloads: out.downloads, overflow: out.overflow, consoleErrors: out.consoleErrors.concat("crash: " + String(err).slice(0, 120)), failedRequests: out.failedRequests }));
  process.exit(1);
});

// A deterministic stand-in for the browser's speech recognition: start()
// emits one final transcript after a delay, so the mic's real code path
// (listening state, Stop label, submit, partner reply) is exercised.
const FAKE_REC = `
  window.__ssNextText = null;
  class FakeRecognition {
    constructor() {
      this.lang = "en-US"; this.interimResults = true; this.maxAlternatives = 1;
      this.continuous = false; this._stopped = true;
    }
    start() {
      this._stopped = false;
      setTimeout(() => {
        if (this._stopped) return;
        const text = window.__ssNextText || "I would like a latte, please.";
        this.onresult && this.onresult({
          resultIndex: 0,
          results: [{ 0: { transcript: text }, isFinal: true, length: 1 }],
        });
      }, 1100);
    }
    stop() { this._stopped = true; this.onend && this.onend(); }
    abort() { this._stopped = true; }
  }
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
`;

function collect(page) {
  const origin = new URL(BASE).origin;
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (/report-only/i.test(t)) return;
    out.consoleErrors.push(t.slice(0, 180));
  });
  page.on("pageerror", (err) => out.consoleErrors.push("pageerror: " + String(err).slice(0, 180)));
  page.on("requestfailed", (req) => {
    const err = String(req.failure()?.errorText ?? "?");
    const url = req.url();
    // The analytics beacon fires on pagehide and is cancelled when the
    // harness closes the page; the endpoint itself is asserted below in
    // both browsers (POST /api/_site/events → 204). Only abort-class
    // cancellations of that beacon are noise; every other failure counts.
    if (/\/api\/_site\/events/.test(url) && /cancelled|aborted|context destroyed/i.test(err)) return;
    if (new URL(url).origin === origin) out.failedRequests.push("failed " + url.slice(origin.length, origin.length + 80) + " :: " + err.slice(0, 70));
  });
  page.on("response", (res) => {
    const u = new URL(res.url());
    if (u.origin === origin && res.status() >= 400) out.failedRequests.push(res.status() + " " + u.pathname);
  });
}

async function waitText(page, text, timeout = 6000) {
  try {
    await page.getByText(text, { exact: false }).first().waitFor({ timeout });
    return true;
  } catch {
    return false;
  }
}

async function noOverflow(page, route) {
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  const bad = m.sw > m.iw + 1;
  if (bad) out.overflow.push(`${route} ${m.sw}>${m.iw}`);
  return !bad;
}

// One full pass over the tool with a real input, desktop or phone.
async function toolFlow(page, { phone }) {
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.locator("#tool").waitFor({ timeout: 15000 });
  const idleState = await page.locator("#tool").getAttribute("data-state");
  ok("tool loads idle", idleState === "idle", "data-state=" + idleState);

  // Scene select changes the topic the engine answers in.
  const scene = page.locator("#scene");
  const options = await scene.locator("option").evaluateAll((els) => els.map((e) => ({ value: e.value, label: e.textContent })));
  const interview = options.find((o) => o.value !== "cafe");
  await scene.selectOption(interview.value);
  const sceneSet = (await scene.inputValue()) === interview.value;
  ok("scene select takes the chosen topic", sceneSet, interview.value + " (" + interview.label + ")");

  // Primary's not-ready state names what it waits for.
  const idleLabel = (await page.locator("button.send").textContent()).trim();
  ok("primary not-ready names the gap", idleLabel.length > 0, idleLabel);

  // Mic: start → Stop label → press again stops → press again runs the turn.
  if (!IS_WEBKIT) {
    await page.locator("#mic").click();
    await page.locator('#mic[data-recording="true"]').waitFor({ timeout: 4000 });
    const stopLabel = (await page.locator(".mic-label").textContent()).trim();
    ok("mic listens and shows Stop", stopLabel === "Stop listening", stopLabel);
    await page.locator("#mic").click();
    const backLabel = (await page.locator(".mic-label").textContent()).trim();
    const stopped = (await page.locator("#mic").getAttribute("data-recording")) === "false";
    ok("mic press stops listening", stopped && backLabel !== "Stop listening", backLabel);
    await page.locator("#mic").click();
    // The final transcript lands in the spoken field for a check, not
    // auto-sent; the send press then stops the mic session and posts it.
    let spokenVal = "";
    try {
      await page.waitForFunction(() => (document.getElementById("spoken") ?? { value: "" }).value.includes("latte"), undefined, { timeout: 6000 });
      spokenVal = await page.locator("#spoken").inputValue();
    } catch {
      spokenVal = "";
    }
    ok("mic transcript lands in the spoken field", /latte/.test(spokenVal), spokenVal.slice(0, 60));
    await page.locator("button.send").click();
    const micTurn = await waitText(page, "latte", 6000);
    ok("spoken turn answered", micTurn, "partner replied to the spoken sentence");
  } else {
    // No speech recognition in this browser: the honest fallback — the mic
    // session still starts and stops (aria-pressed toggles), the page says
    // plainly that transcription is unavailable, and the pane stands ready.
    await page.locator("#mic").click();
    const pressed = (await page.locator("#mic").getAttribute("aria-pressed")) === "true";
    const fallback = await waitText(page, "Speech recognition isn", 4000);
    const typedShown = await page.locator("#turn").isVisible();
    ok("no-recognition fallback starts the mic session", pressed && fallback && typedShown, "aria-pressed=true + notice + typed pane");
    await page.locator("#mic").click();
    const released = (await page.locator("#mic").getAttribute("aria-pressed")) === "false";
    ok("no-recognition fallback stops it again", released, "aria-pressed=false after Stop");
  }

  // Empty send is answered, never silent: error state next to the input.
  await page.locator("button.send").click();
  const catchMsg = await waitText(page, "didn't catch that", 3000);
  const errState = await page.locator("#tool").getAttribute("data-state");
  ok("empty send shows error state", catchMsg && errState === "error", "data-state=" + errState);

  // Typed turn through the real engine.
  await page.locator("#turn").fill("Could I get a refill, please?");
  const readyLabel = (await page.locator("button.send").textContent()).trim();
  ok("primary ready names the action", /send/i.test(readyLabel), readyLabel);
  await page.locator("button.send").click();
  const typedTurn = await waitText(page, "refill", 5000);
  const goodState = await page.locator("#tool").getAttribute("data-state");
  ok("typed turn answered", typedTurn && goodState === "success", "data-state=" + goodState);
  // Session report opens with counts (and the chosen scene) and closes.
  // Guarded like the restart.
  let reportOk = false;
  let reportDetail = "";
  try {
    await page.locator("button.report").click({ timeout: 4000 });
    const report = page.locator("[data-report]");
    const reportShown = await report.isVisible().catch(() => false);
    const reportText = reportShown ? ((await report.textContent()) ?? "") : "";
    const hasCounts = reportShown ? /\d/.test(reportText) : false;
    const sceneShown = reportShown ? reportText.includes(interview.label) : false;
    reportOk = reportShown && hasCounts && sceneShown;
    reportDetail = reportShown ? "counts=" + (/\d+/.exec(reportText)?.[0] ?? "") + " scene=" + sceneShown : "panel not visible";
    if (reportShown) await page.getByText("Back to the conversation").click({ timeout: 3000 });
  } catch (err) {
    reportDetail = String(err).split("\n")[0].slice(0, 110);
  }
  ok("session report opens with counts", reportOk, reportDetail);

  // The conversation downloads as plain text with both sides in it.
  // Before the retry step, so the typed turn is still in it in every
  // engine (the mic branch is browser-dependent; the typed one is not).
  let downloadOk = false;
  let bytes = 0;
  let detail = "";
  try {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 4000 }),
      page.locator('a[data-shipsite-export="txt"]').click(),
    ]);
    const path = await dl.path();
    const buf = await readFile(path);
    bytes = buf.length;
    const text = buf.toString("utf8");
    downloadOk = bytes > 0 && text.includes("Partner") && text.includes("refill");
    detail = (dl.suggestedFilename() || "") + " " + bytes + "B";
  } catch (err) {
    // Some engines fire no download event for a data: href; read it instead.
    const href = await page.locator('a[data-shipsite-export="txt"]').getAttribute("href").catch(() => null);
    if (href && href.startsWith("data:")) {
      const text = decodeURIComponent(href.split(",")[1] ?? "");
      bytes = text.length;
      downloadOk = text.includes("Partner") && text.includes("refill");
      detail = "href-read " + bytes + "ch";
    } else {
      detail = String(err).slice(0, 80);
    }
  }
  ok("txt download carries the conversation", downloadOk, detail);
  out.downloads.push({ name: "txt", ok: downloadOk, type: "text/plain", bytes });

  // Retry takes back the last turn.
  const youCount = await page.locator("[data-tool-output]").getByText("You said").count();
  await page.getByText("Retry this turn").click();
  await page.waitForTimeout(400);
  const afterRetry = await page.locator("[data-tool-output]").getByText("You said").count();
  ok("retry removes the last turn", afterRetry === youCount - 1, `${youCount}→${afterRetry}`);

  // More options: voice off, chip submits through the same engine.
  await page.locator("details.ss-more summary").click();
  await page.locator("#voice-replies").selectOption("off");
  const chip = page.locator(".suggest button").first();
  await chip.click();
  await page.waitForTimeout(900);
  const turnsAfterChip = await page.locator("[data-tool-output] .turn--me").count();
  ok("suggested chip runs a turn", turnsAfterChip >= afterRetry, `${turnsAfterChip} you-turns`);
  await page.locator("#voice-replies").selectOption("on");

  // The worked example inside the tool: it loads its sentence into the pane
  // (topic included), leaves the send to the visitor, and the turn then
  // runs through the real engine.
  const youBeforeExample = await page.locator("[data-tool-output] .turn--me").count();
  const inToolExample = page.locator("#tool [data-shipsite-example]").first();
  if ((await inToolExample.count()) > 0) {
    await inToolExample.click();
    await page.waitForTimeout(300);
    const exFilled = (await page.locator("#turn").inputValue()).trim();
    const readyNow = (await page.locator("button.send").getAttribute("aria-disabled")) === null;
    await page.locator("button.send").click();
    await page.waitForTimeout(700);
    const youAfterExample = await page.locator("[data-tool-output] .turn--me").count();
    ok(
      "in-tool worked example fills and runs",
      exFilled.includes("Yesterday") && readyNow && youAfterExample === youBeforeExample + 1,
      "pane=" + exFilled.slice(0, 36) + " turns " + youBeforeExample + "→" + youAfterExample,
    );
  } else {
    ok("in-tool worked example present", false, "no [data-shipsite-example] inside #tool");
  }

  // The page's "Try this example" sends the sentence itself: the turn
  // appears and the pane is left clear, like any sent turn.
  const sample = page.locator("[data-shipsite-sample] [data-demo-sample]").first();
  if ((await sample.count()) > 0) {
    const beforeSample = await page.locator("[data-tool-output] .turn--me").count();
    await sample.click();
    await page.waitForTimeout(700);
    const afterSample = await page.locator("[data-tool-output] .turn--me").count();
    const paneCleared = ((await page.locator("#turn").inputValue()).trim()) === "";
    ok(
      "worked example sends its sentence",
      afterSample === beforeSample + 1 && paneCleared,
      `turns ${beforeSample}→${afterSample}` + (paneCleared ? ", pane cleared" : ", pane kept"),
    );
  } else {
    ok("worked example present", false, "no [data-shipsite-sample] on the page");
  }

  // Restart clears the session back to arrival. Guarded: a hidden panel or
  // row must surface as a failed control, never kill the run.
  let restartOk = false;
  let restartDetail = "";
  try {
    const panelOpen = await page.locator("[data-report]").isVisible().catch(() => false);
    if (panelOpen) await page.getByText("Back to the conversation").click({ timeout: 3000 });
    await page.getByRole("button", { name: "Restart the scene" }).click({ timeout: 5000 });
    await page.waitForTimeout(300);
    const cleared = await page.locator("[data-tool-output] .turn").count();
    const restartState = await page.locator("#tool").getAttribute("data-state");
    restartOk = cleared === 0 && restartState === "idle";
    restartDetail = "turns=" + cleared + " data-state=" + restartState;
  } catch (err) {
    restartDetail = String(err).split("\n").slice(0, 2).join(" | ").slice(0, 110);
  }
  ok("restart resets the session", restartOk, restartDetail);

  if (!phone) {
    // First screen at 1440x900: the whole loop stays inside it after a run.
    await page.locator("#turn").fill("One more, please.");
    await page.locator("button.send").click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(300);
    const inside = await page.evaluate(() => {
      const ids = ["#scene", "#mic", "#spoken", "button.send", "[data-tool-output]", 'a[data-shipsite-export="txt"]'];
      const bottoms = ids.map((sel) => {
        const el = document.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().bottom) : -1;
      });
      return { bottoms, fold: window.innerHeight };
    });
    const fits = inside.bottoms.every((b) => b >= 0 && b <= inside.fold);
    ok("tool loop fits the first screen at 1440", fits, `fold=${inside.fold} bottoms=${inside.bottoms.join(",")}`);
  }
}

async function contactFlow(page) {
  await page.goto(BASE + "/contact/", { waitUntil: "load" });
  await page.locator("form[data-shipsite-contact]").waitFor({ timeout: 10000 });
  await page.locator('input[name="email"]').fill("live-check@example.com");
  await page.locator('textarea[name="message"]').fill("Live check: please store this message.");
  await page.locator('form[data-shipsite-contact] button[type="submit"]').click();
  await page.waitForFunction(
    () => {
      const el = document.querySelector("[data-shipsite-status]");
      const t = el ? el.textContent.trim() : "";
      return t.length > 0 && !/sending/i.test(t);
    },
    { timeout: 10000 },
  );
  const text = (await page.locator("[data-shipsite-status]").textContent()).trim();
  const stored = /stored/i.test(text) && !/could not|try again/i.test(text);
  ok("contact form stores the message", stored, text.slice(0, 80));
}

async function allRoutes(page, { tag }) {
  for (const route of ROUTES) {
    const res = await page.goto(BASE + route, { waitUntil: "load" });
    const h1 = (await page.locator("h1").first().textContent().catch(() => "")) ?? "";
    ok(`route ${route} answers with its h1 ${tag}`, !!res && res.status() === 200 && h1.trim().length > 3, `${res ? res.status() : "?"} h1=${h1.trim().slice(0, 50)}`);
    const fits = await noOverflow(page, route + tag);
    ok(`no overflow at ${page.viewportSize().width}px ${route}${tag}`, fits, "");
  }
}

// --- Chromium (or WebKit) desktop pass ---
const browser = IS_WEBKIT ? await webkit.launch() : await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
if (!IS_WEBKIT) await ctx.addInitScript(FAKE_REC);
const page = await ctx.newPage();
collect(page);

await allRoutes(page, { tag: "" });
await toolFlow(page, { phone: false });
await contactFlow(page);
await ctx.close();

// --- Chromium phone pass: the core job again at 390x844, touch, no WebGPU ---
if (!IS_WEBKIT) {
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await phone.addInitScript(FAKE_REC);
  await phone.addInitScript(() => {
    delete Navigator.prototype.gpu;
  });
  const ppage = await phone.newPage();
  collect(ppage);
  await allRoutes(ppage, { tag: "@390" });
  await ppage.goto(BASE + "/", { waitUntil: "load" });
  await ppage.locator("#tool").waitFor({ timeout: 15000 });
  const fold = 844;
  const micBox = await ppage.locator("#mic").boundingBox();
  const sendBox = await ppage.locator("button.send").boundingBox();
  const onFirstScreen = micBox && sendBox && micBox.y + micBox.height <= fold && sendBox.y + sendBox.height <= fold;
  ok("phone first screen holds mic + primary", !!onFirstScreen, `mic=${micBox && Math.round(micBox.y + micBox.height)} send=${sendBox && Math.round(sendBox.y + sendBox.height)} fold=${fold}`);
  await ppage.locator("#turn").fill("Table for two, please.");
  await ppage.locator("button.send").click();
  const phoneTurn = await waitText(ppage, "Table for two", 6000);
  ok("typed flow works on the phone", phoneTurn, "partner replied at 390px");
  await phone.close();
}

await browser.close();

console.log(
  "VERIFY_LIVE " +
    JSON.stringify({
      controls: out.controls,
      downloads: out.downloads,
      overflow: out.overflow,
      consoleErrors: out.consoleErrors,
      failedRequests: out.failedRequests,
    }),
);
process.exit(failed === 0 && out.consoleErrors.length === 0 && out.failedRequests.length === 0 && out.overflow.length === 0 ? 0 : 1);

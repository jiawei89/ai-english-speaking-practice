// Measures text contrast on / at 1440 and 390 — the widths Shipsite's live
// check used when it flagged invisible ink (owner request orq_r32fze5hjz:
// a label reading 1.10:1 because it kept light-theme ink over a darker
// painted ground). Every text element inside the tool and every field label
// on the page gets its computed ink and the first opaque painted ancestor
// background behind it; the ratio must be >= 4.5:1 (>= 3:1 for text 24px+ or
// 18.66px bold). Nothing is hidden or dimmed to pass.
// Prints one MEASURE line per element and exits non-zero when one is out of
// bounds. Run: SHIPSITE_URL=https://… node checks/measure-home-contrast.mjs
import { chromium } from "playwright";

const URL = process.env.SHIPSITE_URL || "http://127.0.0.1:4173";

function luminance([r, g, b]) {
  const chan = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}
function ratio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

let allOk = true;

for (const width of [1440, 390]) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`${URL}/`, { waitUntil: "networkidle" });
  // open the More options fold so its labels are laid out and painted
  const more = page.locator("details.ss-more");
  if ((await more.count()) > 0 && !(await more.first().getAttribute("open"))) {
    await more.first().locator("summary").click().catch(() => {});
  }
  await page.waitForTimeout(300);

  const items = await page.evaluate(() => {
    function parse(c) {
      const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
      if (!m) return [0, 0, 0, 0];
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    }
    function lum(c) {
      const [r, g, b] = c.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function ratio(a, b) {
      const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (l1 + 0.05) / (l2 + 0.05);
    }
    // the first opaque painted background from the element upward
    function ground(el) {
      let node = el;
      while (node && node !== document.documentElement) {
        const bg = parse(getComputedStyle(node).backgroundColor);
        if (bg[3] >= 0.95) return bg;
        node = node.parentElement;
      }
      return [255, 255, 255];
    }
    const selector = "#tool *:not(script):not(style), .ss-field-label, .ss-lede";
    const seen = new Set();
    const out = [];
    for (const el of document.querySelectorAll(selector)) {
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      // only elements that directly carry text
      const own = [...el.childNodes].some(
        (n) => n.nodeType === 3 && n.textContent.trim().length > 0,
      );
      if (!own) continue;
      const ink = parse(cs.color);
      const bg = ground(el);
      const big = Number.parseFloat(cs.fontSize) >= 24 || (Number.parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
      const key = `${el.tagName}:${el.textContent.trim().slice(0, 30)}:${Math.round(rect.top)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        text: el.textContent.trim().slice(0, 36),
        color: cs.color,
        bg: `rgb(${bg.slice(0, 3).join(",")})`,
        ratio: Math.round(ratio(ink, bg) * 100) / 100,
        bound: big ? 3 : 4.5,
      });
    }
    return out;
  });

  for (const it of items) {
    const okNow = it.ratio >= it.bound;
    if (!okNow) allOk = false;
    console.log(
      `MEASURE {"name":"home text contrast ${width}px '${it.text}'","ok":${okNow},"value":${it.ratio},"unit":":1","detail":"ink ${it.color} on painted bg ${it.bg}; bounds >=${it.bound}"}`,
    );
  }
  await browser.close();
}

process.exit(allOk ? 0 : 1);

// Measures, on /pricing/ at 1440 and 390 (the widths QA measured when it
// flagged invisible ink — owner request orq_r32fze5hjz):
//   1. the label contrast of every disabled paid CTA in the plan cards
//      (the "Start Pro" buttons) — must be >= 4.5:1 against the pixels
//      actually painted behind them;
//   2. the shared content edges: header row, page head, cards, comparison
//      table and footer grid must start and end on the same lines (±2px);
//   3. at 390 the page must not overflow horizontally.
// Prints one MEASURE line per finding and exits non-zero when one is out of
// bounds. Run: SHIPSITE_URL=https://… node checks/measure-pricing-contrast.mjs
import { chromium } from "playwright";

const URL = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/$/, "");
const widths = [1440, 390];
let allOk = true;

function srgbToLin(v) {
  v /= 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function luminance([r, g, b]) {
  return 0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b);
}
function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const browser = await chromium.launch();

for (const width of widths) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`${URL}/pricing/`, { waitUntil: "networkidle" });

  // 1. Disabled paid CTAs: read each button's painted ink and the first
  // opaque ancestor background behind it.
  const buttons = await page.evaluate(() => {
    function parse(c) {
      const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
      return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 1];
    }
    function bgOf(el) {
      let e = el;
      while (e && e !== document.documentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0.9) return c.slice(0, 3);
        e = e.parentElement;
      }
      return [255, 255, 255];
    }
    return [...document.querySelectorAll(".ss-card button.ss-primary")].map((b) => {
      const cs = getComputedStyle(b);
      const ink = parse(cs.color);
      const bg = bgOf(b);
      const l1 = 0.2126 * ((ink[0] / 255 <= 0.03928 ? ink[0] / 255 / 12.92 : Math.pow((ink[0] / 255 + 0.055) / 1.055, 2.4))) + 0.7152 * ((ink[1] / 255 <= 0.03928 ? ink[1] / 255 / 12.92 : Math.pow((ink[1] / 255 + 0.055) / 1.055, 2.4))) + 0.0722 * ((ink[2] / 255 <= 0.03928 ? ink[2] / 255 / 12.92 : Math.pow((ink[2] / 255 + 0.055) / 1.055, 2.4)));
      const l2 = 0.2126 * srgb2(bg[0]) + 0.7152 * srgb2(bg[1]) + 0.0722 * srgb2(bg[2]);
      function srgb2(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
      return {
        text: (b.textContent || "").trim().slice(0, 24),
        ratio: +(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2)),
        color: cs.color,
        bg: bg.join(","),
      };
    });
  });
  for (const b of buttons) {
    const ok = b.ratio >= 4.5;
    if (!ok) allOk = false;
    console.log(`MEASURE {"name":"pricing disabled cta contrast ${width}px '${b.text}'","ok":${ok},"value":${b.ratio},"unit":":1","detail":"ink ${b.color} on painted bg rgb(${b.bg}); bounds >=4.5"}`);
  }

  // 2. Shared content edges.
  const edges = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: +r.left.toFixed(1), right: +r.right.toFixed(1) };
    };
    return {
      headerRow: pick(".ss-header-row"),
      docHead: pick(".ss-doc-head"),
      cards: pick(".ss-cards"),
      table: pick(".ss-scroll") || pick(".ss-tablewrap"),
      footer: pick(".ss-footer-grid"),
    };
  });
  const present = Object.values(edges).filter(Boolean);
  if (present.length >= 2) {
    const left = Math.max(...present.map((e) => e.left));
    const right = Math.min(...present.map((e) => e.right));
    const leftSpread = +(left - Math.min(...present.map((e) => e.left))).toFixed(1);
    const rightSpread = +(Math.max(...present.map((e) => e.right)) - right).toFixed(1);
    const ok = leftSpread <= 2 && rightSpread <= 2;
    if (!ok) allOk = false;
    console.log(`MEASURE {"name":"pricing shared content edges ${width}px","ok":${ok},"value":${Math.max(leftSpread, rightSpread)},"unit":"px","detail":"left spread ${leftSpread}, right spread ${rightSpread}; bounds <=2 (${JSON.stringify(edges)})"}`);
  }

  // 3. Overflow at phone width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (width === 390) {
    const ok = overflow <= 0;
    if (!ok) allOk = false;
    console.log(`MEASURE {"name":"pricing horizontal overflow 390px","ok":${ok},"value":${overflow},"unit":"px","detail":"scrollWidth - innerWidth; bounds <=0"}`);
  }

  await page.close();
}

await browser.close();
process.exit(allOk ? 0 : 1);

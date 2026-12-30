// Reproduces the live check's dark-scheme text-invisible measurement (owner
// request orq_r32fze5hjz): force Chromium's auto-dark mode the way the
// platform's dark pass does, then read the computed ink of the tool's
// "Replies" field label and sample the pixels actually painted behind it.
import { chromium } from "playwright";
import sharp from "sharp";

const url = process.argv.find((a) => a.startsWith("http")) || "http://127.0.0.1:4173/";
const dark = process.argv.includes("--dark");

const browser = await chromium.launch({
  args: dark
    ? ["--force-dark-mode", "--enable-features=WebContentsForceDark"]
    : [],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
if (dark) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setAutoDarkModeOverride", { enabled: true });
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  });
}
await page.goto(url, { waitUntil: "networkidle" });

const label = page.locator("label.ss-field-label", { hasText: "Replies" }).first();
const box = await label.boundingBox();
const ink = await label.evaluate((el) => getComputedStyle(el).color);
const clip = {
  x: Math.max(0, box.x - 8),
  y: Math.max(0, box.y - 8),
  width: box.width + 16,
  height: box.height + 16,
};
const shot = await page.screenshot({ clip });
const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
const counts = {};
for (let i = 0; i < data.length; i += info.channels) {
  const key = `${data[i]},${data[i + 1]},${data[i + 2]}`;
  counts[key] = (counts[key] || 0) + 1;
}
const bg = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
const lum = (c) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const [r, g, b] = bg.split(",").map(Number);
const rl = lum(r) * 0.2126 + lum(g) * 0.7152 + lum(b) * 0.0722;
const m = ink.match(/\d+/g).map(Number);
const il = lum(m[0]) * 0.2126 + lum(m[1]) * 0.7152 + lum(m[2]) * 0.0722;
const ratio = (Math.max(il, rl) + 0.05) / (Math.min(il, rl) + 0.05);
const toolBg = await page
  .locator("section.ss-tool")
  .first()
  .evaluate((el) => getComputedStyle(el).backgroundColor);
console.log(
  JSON.stringify({ dark, ink, bg, ratio: Number(ratio.toFixed(2)), toolBg })
);
await browser.close();

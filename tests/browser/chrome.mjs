// Shared by the browser check and the preview-picture maker: where things are, and how to start Chrome.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// How fast a visible run plays: --speed=2 is twice as fast, --speed=0.5 is half speed.
const speedArg = process.argv.find((arg) => arg.startsWith("--speed="));
export const speed = speedArg ? Math.max(0.1, Number(speedArg.split("=")[1]) || 1) : 1;

export const CHROME = process.env.CHROME_PATH || (process.platform === "linux" ? "/usr/bin/google-chrome" : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");

// The local preview's invite link, built from backend/.env.local (start it with
// `cd backend && uv run python manage.py runserver`). Set INVITE_LINK to a full link to
// drive a deployed site instead.
export function inviteLink() {
  if (process.env.INVITE_LINK) return process.env.INVITE_LINK;
  const env = readFileSync(resolve(ROOT, "backend/.env.local"), "utf8");
  const code = (env.match(/^INVITE_CODE=(.+)$/m) || [])[1];
  if (!code) throw new Error("INVITE_CODE is not set in backend/.env.local");
  return `http://127.0.0.1:${port()}/?k=${code.trim()}`;
}

// Django's local preview listens on 8000 by default.
function port() {
  return process.env.PORT || 8000;
}

// The host link, the same way: HOST_LINK for a deployed site, else HOST_CODE from backend/.env.local.
export function hostLink() {
  if (process.env.HOST_LINK) return process.env.HOST_LINK;
  const env = readFileSync(resolve(ROOT, "backend/.env.local"), "utf8");
  const code = (env.match(/^HOST_CODE=(.+)$/m) || [])[1];
  if (!code) throw new Error("HOST_CODE is not set in backend/.env.local");
  return `http://127.0.0.1:${port()}/?host=${code.trim()}`;
}

// Chrome starts with a fresh, empty profile each time, like a guest's phone.
export async function launch({ headed = false, width, height } = {}) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: !headed,
    slowMo: headed ? Math.round(170 / speed) : 0,
    args: headed ? [`--window-size=${width + 20},${height + 120}`, "--window-position=60,40"] : [],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  // The card follows the device's light or dark setting, and Chrome takes that from this Mac.
  // Fix it to light, so a test sees the same card whatever the Mac is set to.
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  // A fresh Chrome changes its certificate checks a few seconds after it starts, and
  // drops requests that are in flight. Wait that out so the map pictures all load.
  await sleep(7000);
  return { browser, page };
}

// Every piece of text on the card, measured against what is behind it: an element's own text, the
// example in an empty box, the headings a phone shows before each cell of the replies, and the look button's icon.
// Returns the ones below 4.5 to 1, as "ratio  what". Left out, on purpose: the wooden dinner table and its
// plates, the speech bubbles, and the countdown tiles (pictures and gradients, the same in both looks); and a
// crossed-out dish or a control that is switched off, which are faint by design.
export function lowContrast(page) {
  return page.evaluate(async () => {
    // Wait for what is fading in to arrive: half-shown text would be measured as faint.
    await Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})));
    const parse = (c) => {
      const m = c.match(/[\d.]+/g).map(Number);
      return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 };
    };
    const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const lum = (c) => {
      const f = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const behind = (el) => {
      const layers = [];
      for (let at = el; at; at = at.parentElement) {
        const cs = getComputedStyle(at);
        if (cs.backgroundImage !== "none" && !layers.length) return null;
        const bg = parse(cs.backgroundColor);
        if (bg.a > 0) layers.push(bg);
        if (bg.a === 1) break;
      }
      let colour = { r: 30, g: 21, b: 16, a: 1 };
      for (const layer of layers.reverse()) colour = over(layer, colour);
      return colour;
    };
    // How see-through an element is, counting every box it sits in.
    const strength = (el) => {
      let a = 1;
      for (let at = el; at; at = at.parentElement) a *= Number(getComputedStyle(at).opacity);
      return a;
    };
    const bad = new Set();
    const measure = (el, colour, name) => {
      const bg = behind(el);
      if (!bg) return;
      const text = parse(colour);
      const fg = over({ ...text, a: text.a * strength(el) }, bg);
      const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
      if (ratio < 4.5) bad.add(`${ratio.toFixed(1)}  ${name}`);
    };
    const nameOf = (el) => (el.id ? `#${el.id}` : (typeof el.className === "string" && el.className) || el.tagName.toLowerCase());
    for (const el of document.querySelectorAll(".invite *")) {
      if (!el.getClientRects().length || el.closest(".feast, .speech, .bigcount-tiles, label.taken, :disabled")) continue;
      if (el.closest("svg")) continue; // an icon is measured through its button, below
      const cs = getComputedStyle(el);
      const box = el.matches("textarea, input:not([type=checkbox]):not([type=radio])"); // a box that shows text
      if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || (box && el.value)) measure(el, cs.color, nameOf(el));
      if (box && !el.value && el.placeholder) measure(el, getComputedStyle(el, "::placeholder").color, `${nameOf(el)} (the example in the box)`);
      const before = getComputedStyle(el, "::before");
      if (before.content !== "none" && before.content !== '""' && before.content !== "normal") measure(el, before.color, `${nameOf(el)} (its heading)`);
      if (el.matches(".theme-toggle")) measure(el, cs.color, "the look button's icon");
    }
    return [...bad].sort();
  });
}

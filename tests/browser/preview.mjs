// Makes each theme's two pictures, in backend/events/open/themes/: the one a messaging app shows next to a link
// (<theme>.png), and the email's moving one (<theme>.gif).
//
//   node tests/browser/preview.mjs             the theme pictures
//   node tests/browser/preview.mjs --neutral   first, backend/events/open/preview.png again
//   node tests/browser/preview.mjs halloween   only the pictures of these themes
//
// Each is tools/preview-card.html at 1200 x 630. The page shows the plain picture as it is; for a theme, the theme's
// colours, words, and picture go into it (frontend/src/themes/preview-cards.tsx). The PNG is a screenshot. The GIF is a
// screenshot at each frame of the theme's `motion`, made into one picture by ffmpeg (a tool on this Mac, not the site's):
// it plays once, and its first and last frames are the PNG. Nothing here knows a theme: each brings its own moves.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, launch } from "./chrome.mjs";

const OPEN = resolve(ROOT, "backend/events/open");
const NEUTRAL = resolve(OPEN, "preview.png");
const THEMES = resolve(OPEN, "themes");
const CARD = pathToFileURL(resolve(ROOT, "tools/preview-card.html")).href;
const FFMPEG = process.env.FFMPEG || "ffmpeg";
// The email shows the picture 600 pixels wide; a phone draws that with two or three of its own pixels to each.
const GIF_WIDTH = 900;
const chosen = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { cwd: resolve(ROOT, "frontend"), encoding: "utf8" })).filter(
  (card) => !chosen.length || chosen.includes(card.key),
);

mkdirSync(THEMES, { recursive: true });
const { browser, page } = await launch({ width: 1200, height: 630 });
await page.goto(CARD);
if (process.argv.includes("--neutral")) {
  await page.screenshot({ path: NEUTRAL });
  console.log(`wrote ${NEUTRAL}`);
}
for (const card of cards) {
  await page.goto(CARD);
  await page.evaluate(dress, card);
  const still = resolve(THEMES, `${card.key}.png`);
  await page.screenshot({ path: still });
  console.log(`wrote ${still}`);
  const moving = resolve(THEMES, `${card.key}.gif`);
  await film(card, moving);
  console.log(`wrote ${moving}`);
}
await browser.close();

// Runs in the page: the theme's colours, words, and picture.
function dress(one) {
  const [top, middle, bottom] = one.stops;
  document.body.style.background = `linear-gradient(180deg, ${top} 0%, ${middle} 55%, ${bottom} 100%)`;
  document.body.style.color = one.words;
  const eyebrow = document.querySelector(".eyebrow");
  eyebrow.textContent = "You're invited";
  eyebrow.hidden = false;
  eyebrow.style.color = one.eyebrow;
  // A long occasion takes two lines, and leaves the mascot alone.
  eyebrow.parentElement.style.maxWidth = "680px";
  document.querySelector("h1").textContent = one.occasion;
  const speech = document.querySelector(".speech");
  speech.textContent = one.says;
  speech.hidden = false;
  speech.style.background = one.speech;
  speech.style.color = one.speechWords;
  speech.style.setProperty("--tail", one.speech);
  const art = document.querySelector(".art");
  art.removeAttribute("style");
  art.innerHTML = one.art;
}

// Runs in the page: each move of the theme's motion, held at its first moment. A crosser comes as it walks on the
// page (the Scene's class `go`), with its legs' own animations. A drawing's poses go at even steps between its start
// and its end, with rest before, between them and the poses, and after: rest names each property the poses move.
function cue({ key, motion, crosser }) {
  const AT_REST = { transform: "none", opacity: 1 };
  for (const move of motion.moves) {
    let targets;
    let keyframes = move.keyframes;
    if (move.of === "crosser") {
      const [, , wide, high] = crosser.box.split(" ").map(Number);
      const width = (move.height * wide) / high;
      const layer = document.querySelector(".crosser");
      layer.setAttribute("viewBox", crosser.box);
      layer.innerHTML = crosser.art;
      layer.classList.add("go");
      Object.assign(layer.style, { display: "block", top: `${move.top}px`, left: `${-width}px`, width: `${width}px`, height: `${move.height}px` });
      targets = [layer];
    } else {
      const art = document.querySelector(".art");
      // A part drawn twice (a pair of claws, one of them mirrored) moves as a pair.
      targets = move.part ? [...art.querySelectorAll(`.${move.part}`)] : [art];
      if (!targets.length) throw new Error(`${key}: its motion moves "${move.part}", and its picture has no part of that class`);
      for (const target of targets) {
        if (move.origin) target.style.transformOrigin = move.origin;
        if (move.part) target.style.transformBox = "view-box";
      }
      const moved = Object.keys(AT_REST).filter((name) => move.poses.some((pose) => name in pose));
      const REST = Object.fromEntries(moved.map((name) => [name, AT_REST[name]]));
      const steps = [REST, ...move.poses, REST];
      const at = (nth) => move.start + ((move.end - move.start) * nth) / (steps.length - 1);
      keyframes = [{ ...REST, offset: 0 }, ...steps.map((pose, nth) => ({ ...pose, offset: at(nth) })), { ...REST, offset: 1 }];
    }
    for (const target of targets) target.animate(keyframes, { duration: motion.seconds * 1000, fill: "both" });
  }
}

// Runs in the page: every animation in it, the moves' and the drawings' own (CSS and SVG), at this moment.
function seek(ms) {
  for (const playing of document.getAnimations()) {
    playing.pause();
    playing.currentTime = ms;
  }
  for (const drawing of document.querySelectorAll("svg")) {
    drawing.pauseAnimations();
    drawing.setCurrentTime(ms / 1000);
  }
}

// Runs in the page: each moved part that leaves the drawing's 64 by 64 box at this moment, by more than half a unit.
// The box clips it there, so its edge would show cut.
function strays({ key, motion }, ms) {
  const drawing = document.querySelector(".art");
  const toDrawing = drawing.getScreenCTM().inverse();
  const found = [];
  for (const move of motion.moves.filter((one) => one.of === "drawing" && one.part)) {
    for (const part of drawing.querySelectorAll(`.${move.part}`)) {
      const box = part.getBBox();
      const into = toDrawing.multiply(part.getScreenCTM());
      const corners = [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(into));
      const out = Math.max(...corners.flatMap(({ x, y }) => [-x, x - 64, -y, y - 64]));
      if (out > 0.5) found.push(`${key}: its part "${move.part}" leaves the drawing's box by ${out.toFixed(1)} at ${Math.round(ms)} ms`);
    }
  }
  return found;
}

async function film(card, out) {
  const frames = mkdtempSync(join(tmpdir(), `preview-${card.key}-`));
  try {
    await page.evaluate(cue, card);
    // One frame to throw away: the browser draws a moving part once before it draws it the same in every held frame.
    await page.evaluate(seek, 0);
    await page.screenshot();
    for (const [nth, at] of card.film.at.entries()) {
      await page.evaluate(seek, at);
      const cut = await page.evaluate(strays, card, at);
      if (cut.length) throw new Error(cut[0]);
      await page.screenshot({ path: join(frames, `${String(nth).padStart(4, "0")}.png`) });
    }
    // One palette for every frame, from all of them. An ordered dither changes no pixel that did not move, so each
    // frame after the first holds only the box around what moved.
    const filters = `[0:v]scale=${GIF_WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
    // `-loop -1`: no count of loops, so it plays once.
    execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-framerate", `100/${card.film.hundredths}`, "-i", join(frames, "%04d.png"), "-filter_complex", filters, "-loop", "-1", out]);
  } finally {
    rmSync(frames, { recursive: true, force: true });
  }
}

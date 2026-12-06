import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { atEachTime, dressedIn, KEYS, type TimeOfDay } from "./themes";

// Every look, as a guest sees it move: each part of a drawing that turns or grows turns about a point on itself. A
// `transform-origin` in the drawing's units, on a part inside a group that is moved, turns the part about a point far
// off, and the part leaves its body (the Mother's Day bonnet ribbon and butterfly wings, #175).

test.beforeEach(aFreshEvent);

// How far the point a part turns about may lie outside the part's own box, as a share of the box's longer side.
const NEAR = 0.25;
// Moments of each loop at which the point is measured.
const MOMENTS = 24;

type Turn = { part: string; off: number; size: number; at: number };

// Each part that turns or grows in the drawings now on the page, at its worst moment: how far the point it turns about
// lies from its own box. The point is measured, not read from the style: it is the one point that the part's own
// transform, less any move, leaves in place.
const turns = (page: Page) =>
  page.evaluate((moments) => {
    type Part = SVGGraphicsElement;
    const local = (part: Part) =>
      ((part.parentNode as Part).getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
    const name = (part: Part) =>
      `${part.tagName}${part.getAttribute("class") ? `.${part.getAttribute("class")?.split(" ").join(".")}` : ""}`;
    // How far the points that `turn` leaves in place lie from the part's box: none (null) when it only moves.
    const offFromBox = (part: Part, turn: DOMMatrix, move: [number, number]) => {
      const [a, b, c, d] = [1 - turn.a, -turn.c, -turn.b, 1 - turn.d];
      if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) < 1e-3) return null;
      const box = part.getBBox();
      const corners = [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ];
      const det = a * d - b * c;
      if (Math.abs(det) > 1e-6) {
        const x = (move[0] * d - b * move[1]) / det;
        const y = (a * move[1] - c * move[0]) / det;
        return Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
      }
      // A flip on one axis leaves a whole line in place.
      const [p, q, r] = Math.hypot(a, b) > Math.hypot(c, d) ? [a, b, move[0]] : [c, d, move[1]];
      const sides = corners.map(([x, y]) => p * x + q * y - r);
      return Math.min(...sides) <= 0 && Math.max(...sides) >= 0 ? 0 : Math.min(...sides.map(Math.abs)) / Math.hypot(p, q);
    };
    const found = new Map<Part, { off: number; at: number }>();
    const note = (part: Part, off: number | null, at: number) => {
      if (off !== null && off >= (found.get(part)?.off ?? -1)) found.set(part, { off, at });
    };
    const inDrawing = (target: Element | null | undefined): target is Part =>
      target instanceof SVGGraphicsElement && target.ownerSVGElement !== null;

    // Everything holds still while it is measured: a falling drawing or a crosser would move the part between two reads.
    for (const one of document.getAnimations()) one.pause();
    // A style's animations: the transform of the moment is the style's, and the rest of the part's transform is the
    // origin it turns about.
    const styled = document.getAnimations().filter((one) => {
      const effect = one.effect as KeyframeEffect | null;
      return inDrawing(effect?.target) && effect.getKeyframes().some(({ transform }) => /rotate|scale|matrix|skew/.test(String(transform)));
    });
    for (let nth = 0; nth < moments; nth++) {
      for (const one of styled) {
        const { delay = 0, duration } = one.effect?.getComputedTiming() ?? {};
        one.currentTime = Number(delay) + (Number(duration) * nth) / moments;
      }
      for (const one of styled) {
        const part = (one.effect as KeyframeEffect).target as Part;
        const style = getComputedStyle(part).transform;
        const turn = new DOMMatrix(style === "none" ? undefined : style);
        const whole = local(part);
        note(part, offFromBox(part, turn, [whole.e - turn.e, whole.f - turn.f]), nth / moments);
      }
    }
    // An SVG animation that turns or grows a part names the point in the turn itself, so the part's whole transform
    // leaves that point in place.
    for (const animation of document.querySelectorAll<SVGAnimateTransformElement>('animateTransform:is([type="rotate"], [type="scale"])')) {
      const part = animation.targetElement as Part | null;
      if (!inDrawing(part)) continue;
      const drawing = part.ownerSVGElement as SVGSVGElement;
      drawing.pauseAnimations();
      for (let nth = 0; nth < moments; nth++) {
        drawing.setCurrentTime(animation.getStartTime() + (animation.getSimpleDuration() * nth) / moments);
        const whole = local(part);
        note(part, offFromBox(part, whole, [whole.e, whole.f]), nth / moments);
      }
    }
    return [...found].map(([part, { off, at }]) => {
      const box = part.getBBox();
      return { part: name(part), off, size: Math.max(box.width, box.height), at };
    });
  }, MOMENTS);

// A guest who wants motion, at the first pass of the look's crosser.
async function aGuestSeesItCross(browser: Browser, baseURL: string | undefined, key: string, time: TimeOfDay | null) {
  execFileSync("psql", ["--quiet", DATABASE, "--command", dressedIn(key, time)], {
    env: onThisMachine(),
    stdio: "pipe",
  });
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".strutter.go svg > *").first()).toBeAttached();
  if (time) await expect(page.locator("html"), "the page draws the event's time of day").toHaveAttribute("data-time-of-day", time);
  return { page, context };
}

for (const { key, time, named } of atEachTime(KEYS)) {
  test(`${key}${named}: each part of its drawings that turns, turns about a point on itself`, async ({ browser, baseURL }) => {
    const { page, context } = await aGuestSeesItCross(browser, baseURL, key, time);
    const measured: Turn[] = await turns(page);
    const far = measured.filter(({ off, size }) => off > NEAR * size);
    expect(
      far.map(({ part, off, size, at }) => `${part}: ${off.toFixed(1)} off its box of ${size.toFixed(1)}, at ${at.toFixed(2)} of its loop`),
    ).toEqual([]);
    await context.close();
  });

  // A move that comes once in each pass (a lid that opens, a heart that pops out) runs with the pass, so it starts with
  // it. One that runs from the page's load is out of step with the pass (#179, #181). Each animation inside the crosser
  // that does not loop for ever is such a move, whatever its length.
  test(`${key}${named}: each move of its crosser that does not loop starts with the pass`, async ({ browser, baseURL }) => {
    const { page, context } = await aGuestSeesItCross(browser, baseURL, key, time);
    const { start, late } = await page.evaluate(async () => {
      const crosser = document.querySelector(".strutter.go") as Element;
      const all = document.getAnimations() as CSSAnimation[];
      await Promise.all(all.map((one) => one.ready));
      const strut = all.find((one) => (one.effect as KeyframeEffect).target === crosser && one.animationName === "strut") as CSSAnimation;
      const inside = all.filter((one) => {
        const target = (one.effect as KeyframeEffect).target;
        return target !== crosser && target && crosser.contains(target) && Number.isFinite(one.effect?.getComputedTiming().iterations);
      });
      return {
        start: strut.startTime,
        late: inside.filter((one) => one.startTime !== strut.startTime).map((one) => `${one.animationName} starts at ${one.startTime}`),
      };
    });
    expect(late, `the pass starts at ${start}`).toEqual([]);
    await context.close();
  });
}

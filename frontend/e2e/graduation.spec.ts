import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// Graduation: an owl in a cap tows a banner across, and the cap on the stack of books in the corner is tossed now and
// then, and lands back on the books.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'graduation'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .grad-toss")).toBeAttached();
  return { page, close: () => context.close() };
}

// The stack, with its moves stopped at `share` of their turn (`null`: as the page shows it now), in the drawing's own
// units. The corner's own sway is held still, so only the stack moves.
// - `sink`: how far the lowest point of the cap's skull cap is below the top of the top book. Above zero, the cap is in
//   the book.
// - `middle`: where the skull cap is across.
// - `glints`: how much the glints show.
const stack = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    // Each path is drawn in its own units; this takes its points into the corner's.
    const along = (selector: string) => {
      const path = corner.querySelector(selector) as SVGPathElement;
      const toBox = (corner.getScreenCTM() as DOMMatrix).inverse().multiply(path.getScreenCTM() as DOMMatrix);
      const length = path.getTotalLength();
      return Array.from({ length: 400 }, (_, nth) => path.getPointAtLength((length * nth) / 400).matrixTransform(toBox));
    };
    const cap = along(".grad-cap-base");
    const book = along(".grad-top");
    const lowest = Math.max(...cap.map(({ y }) => y));
    return {
      moves: moves.length,
      sink: lowest - Math.min(...book.map(({ y }) => y)),
      middle: cap.reduce((sum, { x }) => sum + x, 0) / cap.length,
      glints: Number(getComputedStyle(corner.querySelector(".grad-shine") as Element).opacity),
    };
  }, share);

test("with less motion, the stack keeps still, its cap resting on the top book", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, sink, glints } = await stack(page, null);
  expect(moves).toBe(0);
  expect(Math.abs(sink)).toBeLessThan(1);
  expect(glints).toBe(0);
  await close();
});

test("the cap flies up off the books, never sinks into them, and lands where it rested, so the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 120 }, (_, nth) => nth / 120), 0.999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await stack(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  expect(Math.min(...turn.map(({ sink }) => sink))).toBeLessThan(-12);
  expect(Math.max(...turn.map(({ glints }) => glints))).toBeGreaterThan(0.9);
  for (const { share, sink } of turn) expect(sink, `the cap above the top book at ${share}`).toBeLessThan(0.6);
  for (const end of [first, last]) {
    expect(Math.abs(end.sink)).toBeLessThan(1);
    expect(end.glints).toBe(0);
  }
  expect(last.middle).toBeCloseTo(first.middle, 2);
  await close();
});

test("the rope runs from the owl's feet to the banner's pole, and the owl's eyes are open but for a blink", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const owl = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = owl.getAnimations({ subtree: true });
    const rope = owl.querySelector(".grad-rope") as SVGPathElement;
    const flag = owl.querySelector(".grad-flag") as SVGPathElement;
    const grip = owl.querySelector(".grad-grip") as SVGPathElement;
    const lid = owl.querySelector(".grad-lid") as Element;
    return Array.from({ length: 50 }, (_, nth) => nth / 50).map((share) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
      const onPage = (at: DOMPoint) => at.matrixTransform(rope.getScreenCTM() as DOMMatrix);
      const [start, end] = [onPage(rope.getPointAtLength(0)), onPage(rope.getPointAtLength(rope.getTotalLength()))];
      const { left, right, top, bottom } = grip.getBoundingClientRect();
      return {
        moves: moves.length,
        inFeet: start.x >= left && start.x <= right && start.y >= top && start.y <= bottom,
        onBanner: flag.isPointInFill(end.matrixTransform((flag.getScreenCTM() as DOMMatrix).inverse())),
        lid: Number(getComputedStyle(lid).opacity),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const [nth, { inFeet, onBanner }] of moments.entries()) expect({ nth, inFeet, onBanner }).toEqual({ nth, inFeet: true, onBanner: true });
  const shut = moments.filter(({ lid }) => lid > 0.5).length;
  expect(moments[0].lid).toBe(0);
  expect(shut).toBeGreaterThan(0);
  expect(shut).toBeLessThan(moments.length / 10);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the owl's diploma says ${says.join(" ")}, each word on the paper and clear of its wings`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await page.getByText(answer, { exact: true }).click();
    await page.getByLabel("Last name").fill("Maple");
    if (answer === "Yes") {
      await page.getByRole("button", { name: "Next" }).click();
      await page.getByLabel("How many people, including you?").fill("2");
      await page.getByRole("button", { name: "Next" }).click();
      await page.getByLabel("Who's coming?").fill("Tom and Ann");
      await page.getByRole("button", { name: "Next" }).click();
      await page.locator('#dishes label:has(input[value="rolls"])').click();
    }
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    const sign = page.locator(".thanks-turkey.holds-sign svg");
    await expect(sign.locator(".grad-sheet")).toBeAttached();
    const { lines, sheet, wings } = await sign.evaluate((owl) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...owl.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        sheet: box(owl.querySelector(".grad-sheet") as Element),
        wings: [...owl.querySelectorAll(".grad-wing-tip")].map(box),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(sheet.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(sheet.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(sheet.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(sheet.bottom);
      for (const wing of wings) expect(line.right < wing.left || line.left > wing.right, `${line.words} clear of a wing`).toBe(true);
    }
    expect(wings).toHaveLength(2);
    await close();
  });
}

for (const width of [320, 360, 390]) {
  test(`on a phone ${width} wide, what a falling thing says stays on the screen and clear of the corner through its whole fall`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".leaf .speech")).not.toHaveCount(0);
    const edges = await page.locator(".leaf:has(.speech)").evaluateAll((leaves) =>
      leaves.map((leaf) => {
        // The corner is drawn in front of what falls, so a bubble that passes into its box is hidden behind it. Its box
        // is read at rest: on a fresh page it is still dropping into place.
        const stack = document.querySelector("svg.pumpkin") as SVGSVGElement;
        stack.style.animation = "none";
        const corner = stack.getBoundingClientRect();
        stack.style.animation = "";
        const fall = leaf.getAnimations().find((one) => (one as CSSAnimation).animationName === "drift") as Animation;
        const { delay = 0, duration } = fall.effect?.getComputedTiming() ?? {};
        const length = Number(duration);
        // A fall starts part way through, with a negative delay: a time below zero would show nothing.
        const turns = Math.ceil(-delay / length);
        fall.pause();
        const says = leaf.querySelector(".speech") as Element;
        const places = Array.from({ length: 41 }, (_, nth) => {
          fall.currentTime = delay + length * (turns + nth / 40);
          return says.getBoundingClientRect();
        });
        return {
          says: says.textContent,
          left: Math.min(...places.map(({ left }) => left)),
          right: Math.max(...places.map(({ right }) => right)),
          inCorner: places.filter((at) => at.right > corner.left && at.left < corner.right && at.bottom > corner.top && at.top < corner.bottom).length,
        };
      }),
    );
    for (const { says, left, right, inCorner } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
    }
    await close();
  });
}

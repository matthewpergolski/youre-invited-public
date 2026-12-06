import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// Valentine's Day: two lovebirds carry a heart across on ribbons, and the box of chocolates in the corner tips its
// lid now and then, so that a chocolate hops up and a heart floats out.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'valentines'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .val-lid")).toBeAttached();
  return { page, close: () => context.close() };
}

// The box, with its moves stopped at `share` of their turn (`null`: as the page shows it now), in the drawing's own
// units. The corner's own sway is held still, so only the box moves.
// - `seat`: how far the lid's lowest edge is from the box rim's lowest edge.
// - `hinge`: how far the point of the lid's edge that rests on the box rim's right end has moved from it. The lid turns
//   about that point, so it stays there.
// - `left`: the height of the lid's left end.
// - `headroom`: how far the chocolate's top is below the lid's underside above it. Below zero, it pokes through.
// - `top`: the height of the chocolate's top.
const box = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    // Each path is drawn in the box's units, so a point before its move is where it rests.
    const resting = (selector: string) => {
      const path = corner.querySelector(selector) as SVGPathElement;
      const length = path.getTotalLength();
      return Array.from({ length: 400 }, (_, nth) => path.getPointAtLength((length * nth) / 400));
    };
    const along = (selector: string) => {
      const path = corner.querySelector(selector) as SVGPathElement;
      const toBox = (corner.getScreenCTM() as DOMMatrix).inverse().multiply(path.getScreenCTM() as DOMMatrix);
      return resting(selector).map((point) => point.matrixTransform(toBox));
    };
    const lid = along(".val-lid-edge");
    const rim = along(".val-rim");
    const chocolate = along(".val-hopper");
    const [lowest, rightmost, leftmost] = [
      (points: DOMPoint[]) => points.reduce((a, b) => (a.y > b.y ? a : b)),
      (points: DOMPoint[]) => points.reduce((a, b) => (a.x > b.x ? a : b)),
      (points: DOMPoint[]) => points.reduce((a, b) => (a.x < b.x ? a : b)),
    ];
    const middle = chocolate.reduce((sum, { x }) => sum + x, 0) / chocolate.length;
    const above = lid.filter(({ x }) => Math.abs(x - middle) < 1.2).map(({ y }) => y);
    const top = Math.min(...chocolate.map(({ y }) => y));
    const end = rightmost(rim);
    const away = (point: DOMPoint) => Math.hypot(point.x - end.x, point.y - end.y);
    const atRest = resting(".val-lid-edge").map(away);
    const onHinge = atRest.indexOf(Math.min(...atRest));
    return {
      moves: moves.length,
      seat: lowest(lid).y - lowest(rim).y,
      hinge: away(lid[onHinge]),
      left: leftmost(lid).y,
      headroom: top - (Math.min(...above) + Math.max(...above)) / 2,
      top,
      heart: Number(getComputedStyle(corner.querySelector(".val-rise") as Element).opacity),
    };
  }, share);

test("with less motion, the box keeps still, its lid closed on it, and its chocolate in the box", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, seat, hinge, headroom, heart } = await box(page, null);
  expect(moves).toBe(0);
  expect(Math.abs(seat)).toBeLessThan(1);
  expect(hinge).toBeLessThan(1);
  expect(headroom).toBeGreaterThan(0);
  expect(heart).toBe(0);
  await close();
});

test("the lid tips open on its right end and closes, the chocolate hops only under the open lid, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 120 }, (_, nth) => nth / 120), 0.999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await box(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  expect(Math.max(...turn.map(({ left }) => first.left - left))).toBeGreaterThan(10);
  expect(Math.max(...turn.map(({ top }) => first.top - top))).toBeGreaterThan(5);
  expect(Math.max(...turn.map(({ heart }) => heart))).toBeGreaterThan(0.9);
  for (const { share, hinge, headroom } of turn) {
    expect(hinge, `the lid's hinge at ${share}`).toBeLessThan(1);
    expect(headroom, `the chocolate under the lid at ${share}`).toBeGreaterThan(0);
  }
  for (const end of [first, last]) {
    expect(Math.abs(end.seat)).toBeLessThan(1);
    expect(end.heart).toBe(0);
  }
  expect(last.left).toBeCloseTo(first.left, 2);
  expect(last.top).toBeCloseTo(first.top, 2);
  await close();
});

test("each ribbon starts at a bird's beak or feet and ends inside the heart", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const birds = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = birds.getAnimations({ subtree: true });
    const held = birds.querySelector(".val-held") as SVGPathElement;
    const grips = [...birds.querySelectorAll(".val-grip")];
    return [0, 0.2, 0.4, 0.6, 0.8].map((share) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
      const toHeart = (held.getScreenCTM() as DOMMatrix).inverse();
      return {
        moves: moves.length,
        ribbons: [...birds.querySelectorAll<SVGPathElement>(".val-ribbon")].map((ribbon) => {
          const onPage = (at: DOMPoint) => at.matrixTransform(ribbon.getScreenCTM() as DOMMatrix);
          const [start, end] = [onPage(ribbon.getPointAtLength(0)), onPage(ribbon.getPointAtLength(ribbon.getTotalLength()))];
          const inBird = grips.some((grip) => {
            const { left, right, top, bottom } = grip.getBoundingClientRect();
            return start.x >= left - 0.5 && start.x <= right + 0.5 && start.y >= top - 0.5 && start.y <= bottom + 0.5;
          });
          return { inBird, onHeart: held.isPointInFill(end.matrixTransform(toHeart)) };
        }),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { ribbons } of moments) expect(ribbons).toEqual([{ inBird: true, onHeart: true }, { inBird: true, onHeart: true }]);
  await close();
});

for (const width of [320, 390]) {
  test(`on a phone ${width} wide, what a falling thing says stays on the screen through its whole fall`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".leaf .speech")).not.toHaveCount(0);
    const edges = await page.locator(".leaf:has(.speech)").evaluateAll((leaves) =>
      leaves.map((leaf) => {
        const fall = leaf.getAnimations().find((one) => (one as CSSAnimation).animationName === "drift") as Animation;
        const { delay = 0, duration } = fall.effect?.getComputedTiming() ?? {};
        const length = Number(duration);
        // A fall starts part way through, with a negative delay: a time below zero would show nothing.
        const turns = Math.ceil(-delay / length);
        fall.pause();
        const says = leaf.querySelector(".speech") as Element;
        const places = Array.from({ length: 21 }, (_, nth) => {
          fall.currentTime = delay + length * (turns + nth / 20);
          const at = says.getBoundingClientRect();
          return [at.left, at.right];
        });
        return { says: says.textContent, left: Math.min(...places.map(([left]) => left)), right: Math.max(...places.map(([, right]) => right)) };
      }),
    );
    for (const { says, left, right } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
    }
    await close();
  });
}

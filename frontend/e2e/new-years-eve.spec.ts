import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// New Year's Eve: the clock in the corner says a minute to midnight, and now and then it strikes twelve.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'new-years-eve'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .nye-minute-tip")).toBeAttached();
  return { page, close: () => context.close() };
}

// The minute hand, with the clock's moves stopped at `share` of their turn (`null`: as the page shows it now): how many
// degrees it is past twelve on the clock's own face (below zero: before twelve), and where the clock's middle is. The
// corner's own sway is held still, so only the clock moves.
const hand = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    const middle = (selector: string) => {
      const { left, right, top, bottom } = (corner.querySelector(selector) as Element).getBoundingClientRect();
      return [(left + right) / 2, (top + bottom) / 2];
    };
    const [[tipX, tipY], [hubX, hubY], [twelveX, twelveY]] = [middle(".nye-minute-tip"), middle(".nye-hub"), middle(".nye-twelve")];
    const toward = (x: number, y: number) => Math.atan2(x - hubX, hubY - y);
    return { past: ((toward(tipX, tipY) - toward(twelveX, twelveY)) * 180) / Math.PI, moves: moves.length, hub: [hubX, hubY] };
  }, share);

test("with less motion, the clock says a minute to midnight and keeps still", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { past, moves } = await hand(page, null);
  expect(moves).toBe(0);
  expect(past).toBeCloseTo(-6, 0);
  await close();
});

test("the clock starts at a minute to midnight, strikes twelve, and rings while the hands point up", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const turn = await Promise.all(Array.from({ length: 41 }, async (_, nth) => ({ share: nth / 40, ...(await hand(page, nth / 40)) })));
  const [first] = turn;
  expect(first.moves).toBeGreaterThan(0);
  expect(first.past).toBeCloseTo(-6, 0);
  const midnight = turn.filter(({ past }) => Math.abs(past) < 1);
  expect(midnight.length).toBeGreaterThan(0);
  // It rings: the clock rocks, so its middle moves, at some moment while the hands are at twelve.
  const rocked = midnight.some(({ hub }) => Math.hypot(hub[0] - first.hub[0], hub[1] - first.hub[1]) > 0.5);
  expect(rocked).toBe(true);
  // Before midnight comes, it is still a minute to.
  expect(turn.findIndex(({ past }) => Math.abs(past) < 1)).toBeGreaterThan(10);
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

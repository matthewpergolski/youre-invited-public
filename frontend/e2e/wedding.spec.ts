import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// The wedding: two doves carry a ribbon across, and the cake in the corner rocks its gold rings now and then.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'wedding'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .wed-topper")).toBeAttached();
  return { page, close: () => context.close() };
}

// The cake, with its moves stopped at `share` of their turn (`null`: as the page shows it now), in the drawing's own
// units: how far the rings' lowest edge is below the top of the top tier, how far the rings lean, and how much of the
// heart shows. The corner's own sway is held still, so only the cake moves.
const cake = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    const toCake = (element: SVGGraphicsElement) => (corner.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const rings = [...corner.querySelectorAll<SVGCircleElement>(".wed-topper circle")].map((ring) => {
      const middle = new DOMPoint(ring.cx.baseVal.value, ring.cy.baseVal.value).matrixTransform(toCake(ring));
      return { x: middle.x, y: middle.y, outer: ring.r.baseVal.value + Number(getComputedStyle(ring).strokeWidth.replace("px", "")) / 2 };
    });
    const top = corner.querySelector(".wed-top-tier") as SVGRectElement;
    const tierTop = new DOMPoint(0, top.y.baseVal.value).matrixTransform(toCake(top)).y;
    const [left, right] = [rings.reduce((a, b) => (a.x < b.x ? a : b)), rings.reduce((a, b) => (a.x > b.x ? a : b))];
    return {
      moves: moves.length,
      below: Math.max(...rings.map(({ y, outer }) => y + outer)) - tierTop,
      lean: (Math.atan2(right.y - left.y, right.x - left.x) * 180) / Math.PI,
      heart: Number(getComputedStyle(corner.querySelector(".wed-rise") as Element).opacity),
    };
  }, share);

test("with less motion, the cake keeps still, with its rings standing on the top tier", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, below, lean, heart } = await cake(page, null);
  expect(moves).toBe(0);
  expect(below).toBeGreaterThanOrEqual(0);
  expect(below).toBeLessThan(1);
  expect(lean).toBeCloseTo(0, 1);
  expect(heart).toBe(0);
  await close();
});

test("the rings rock and a heart floats up, the rings never leave the cake, and the turn ends as it starts", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 60 }, (_, nth) => nth / 60), 0.999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await cake(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  expect(Math.max(...turn.map(({ lean }) => Math.abs(lean)))).toBeGreaterThan(5);
  expect(Math.max(...turn.map(({ heart }) => heart))).toBeGreaterThan(0.9);
  for (const { share, below } of turn) {
    expect(below, `at ${share}`).toBeGreaterThanOrEqual(0);
    expect(below, `at ${share}`).toBeLessThan(1.5);
  }
  for (const end of [first, last]) {
    expect(end.lean).toBeCloseTo(0, 1);
    expect(end.heart).toBe(0);
  }
  expect(last.below).toBeCloseTo(first.below, 2);
  await close();
});

test("as they fly and the ribbon sways, each dove holds its end of the ribbon", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const doves = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = doves.getAnimations({ subtree: true });
    return [0, 0.2, 0.4, 0.6, 0.8].map((share) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
      const ribbon = doves.querySelector(".wed-ribbon") as SVGPathElement;
      const onPage = (at: DOMPoint) => at.matrixTransform(ribbon.getScreenCTM() as DOMMatrix);
      const ends = [onPage(ribbon.getPointAtLength(0)), onPage(ribbon.getPointAtLength(ribbon.getTotalLength()))];
      const grips = [...doves.querySelectorAll(".wed-grip")].map((grip) => grip.getBoundingClientRect());
      return {
        moves: moves.length,
        held: ends.map((end) => grips.some(({ left, right, top, bottom }) => end.x >= left - 0.5 && end.x <= right + 0.5 && end.y >= top - 0.5 && end.y <= bottom + 0.5)),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { held } of moments) expect(held).toEqual([true, true]);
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

import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// St. Patrick's Day: a frog floats across in a rainbow balloon, and the pot of gold in the corner flips a coin now and then.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'st-patricks'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .sp-coin")).toBeAttached();
  return { page, close: () => context.close() };
}

// The pot, with its moves stopped at `share` of their turn (`null`: as the page shows it now), in the drawing's own
// units: how far the coin's lowest edge is below the top of the heap, how high the coin is over its place, whether it
// shows its back (it is turned over), and how much of the rays shows. The corner's own sway is held still, so only the
// pot's drawing moves.
const pot = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    const toPot = (element: SVGGraphicsElement) => (corner.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const coin = corner.querySelector(".sp-coin") as SVGCircleElement;
    const onPot = toPot(coin);
    const outer = coin.r.baseVal.value + Number(getComputedStyle(coin).strokeWidth.replace("px", "")) / 2;
    const middle = new DOMPoint(coin.cx.baseVal.value, coin.cy.baseVal.value).matrixTransform(onPot);
    const heap = corner.querySelector(".sp-heap") as SVGPathElement;
    const heapTop = new DOMPoint(0, heap.getBBox().y).matrixTransform(toPot(heap)).y;
    return {
      moves: moves.length,
      below: middle.y + outer - heapTop,
      up: coin.cy.baseVal.value - middle.y,
      turned: onPot.a < 0,
      rays: Number(getComputedStyle(corner.querySelector(".sp-rays") as Element).opacity),
    };
  }, share);

test("with less motion, the pot keeps still, with its coin standing on the heap", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, below, up, turned, rays } = await pot(page, null);
  expect(moves).toBe(0);
  expect(below).toBeGreaterThanOrEqual(0);
  expect(below).toBeLessThan(1);
  expect(up).toBeCloseTo(0, 1);
  expect(turned).toBe(false);
  expect(rays).toBe(0);
  await close();
});

test("the coin hops up, turns over, and lands back on the heap, never sinks into the pot, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 100 }, (_, nth) => nth / 100), 0.999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await pot(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  expect(Math.max(...turn.map(({ up }) => up))).toBeGreaterThan(15);
  expect(turn.some(({ turned }) => turned)).toBe(true);
  expect(Math.max(...turn.map(({ rays }) => rays))).toBeGreaterThan(0.9);
  for (const { share, below } of turn) expect(below, `at ${share}`).toBeLessThan(first.below + 0.3);
  for (const end of [first, last]) {
    expect(end.below).toBeGreaterThanOrEqual(0);
    expect(end.below).toBeLessThan(1);
    expect(end.up).toBeCloseTo(0, 1);
    expect(end.turned).toBe(false);
    expect(end.rays).toBe(0);
  }
  await close();
});

test("in the corner, each band of the rainbow comes down into its cloud: the band's whole end is inside the cloud, which is in front", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const feet = await page.evaluate(() => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    const cloud = corner.querySelector(".sp-cloud path") as SVGPathElement;
    return [...corner.querySelectorAll<SVGPathElement>(".sp-band")].map((band) => {
      // A band starts at its foot by the cloud, going straight up, so its end runs across from one edge to the other.
      const foot = band.getPointAtLength(0);
      const half = Number(getComputedStyle(band).strokeWidth.replace("px", "")) / 2;
      const toCloud = (cloud.getScreenCTM() as DOMMatrix).inverse().multiply(band.getScreenCTM() as DOMMatrix);
      return {
        inCloud: [-half, 0, half].every((dx) => cloud.isPointInFill(new DOMPoint(foot.x + dx, foot.y).matrixTransform(toCloud))),
        cloudInFront: Boolean(band.compareDocumentPosition(cloud) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    });
  });
  expect(feet).toHaveLength(6);
  for (const foot of feet) expect(foot).toEqual({ inCloud: true, cloudInFront: true });
  await close();
});

test("as the basket sways under the balloon, each rope runs from the balloon's mouth to the basket's rim", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const balloon = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = balloon.getAnimations({ subtree: true });
    const inside = (at: DOMPoint, box: DOMRect) =>
      at.x >= box.left - 0.5 && at.x <= box.right + 0.5 && at.y >= box.top - 0.5 && at.y <= box.bottom + 0.5;
    return [0, 0.125, 0.25, 0.5, 0.75].map((share) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
      const mouth = (balloon.querySelector(".sp-skirt") as Element).getBoundingClientRect();
      const rim = (balloon.querySelector(".sp-rim") as Element).getBoundingClientRect();
      const ropes = [...balloon.querySelectorAll<SVGPathElement>(".sp-rope")].map((rope) => {
        const onPage = (at: DOMPoint) => at.matrixTransform(rope.getScreenCTM() as DOMMatrix);
        return [onPage(rope.getPointAtLength(0)), onPage(rope.getPointAtLength(rope.getTotalLength()))];
      });
      const [left, right] = ropes.map(([, end]) => end);
      return {
        moves: moves.length,
        tilt: (Math.atan2(right.y - left.y, right.x - left.x) * 180) / Math.PI,
        held: ropes.map(([top, end]) => [inside(top, mouth), inside(end, rim)]),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  expect(Math.max(...moments.map(({ tilt }) => Math.abs(tilt)))).toBeGreaterThan(2);
  for (const { held } of moments)
    expect(held).toEqual([
      [true, true],
      [true, true],
    ]);
  await close();
});

for (const width of [320, 390]) {
  test(`on a phone ${width} wide, what a falling thing says stays on the screen and clear of the pot through its whole fall`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".leaf .speech")).not.toHaveCount(0);
    // The pot in the corner is in front of a falling thing, so a bubble that passes over it is cut.
    const pot = await page.locator("svg.pumpkin").evaluate((corner) => corner.getBoundingClientRect().left);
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
      expect(right, `${says ?? "a bubble"} beside the pot`).toBeLessThanOrEqual(pot);
    }
    await close();
  });
}

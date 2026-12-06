import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// Mother's Day: a mother duck walks across with her ducklings in a line, and a butterfly visits the flowerpot in the
// corner now and then.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'mothers-day'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .md-bloom")).toBeAttached();
  return { page, close: () => context.close() };
}

// The flowerpot, with its moves stopped at `share` of their turn (`null`: as the page shows it now), and its wings `beat`
// ms into their beat (0: open, at their widest), in the corner's own units. The corner's own sway is held still, so
// only the pot's drawing moves.
// - `shows`: how much of the butterfly shows.
// - `onBloom`: whether the butterfly's feet are inside the middle tulip.
// - `wings`: the box of the whole butterfly.
// - `flap`: the box of its wings alone, and `body`: the middle of its body, across.
// - `feet`: where its feet are.
// - `bow`: how far the middle tulip leans from its stem's sway, in degrees.
// - `heart`: how much of the heart shows, and `heartBox`: where it is.
const pot = (page: Page, share: number | null, beat = 0) =>
  page.evaluate(([share, beat]) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = (move as CSSAnimation).animationName === "md-flap" ? beat : Number(move.effect?.getComputedTiming().duration) * share;
      }
    const toCorner = (element: SVGGraphicsElement) =>
      (corner.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const inCorner = (element: SVGGraphicsElement) => {
      const box = element.getBBox();
      const corners = [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(toCorner(element)));
      return {
        left: Math.min(...corners.map(({ x }) => x)),
        right: Math.max(...corners.map(({ x }) => x)),
        top: Math.min(...corners.map(({ y }) => y)),
        bottom: Math.max(...corners.map(({ y }) => y)),
      };
    };
    const visit = corner.querySelector(".md-visit") as SVGGElement;
    const feet = corner.querySelector(".md-feet") as SVGEllipseElement;
    const foot = new DOMPoint(feet.cx.baseVal.value, feet.cy.baseVal.value + feet.ry.baseVal.value - 0.2).matrixTransform(toCorner(feet));
    const petals = [...corner.querySelectorAll<SVGPathElement>(".md-bloom path")];
    const onBloom = petals.some((petal) => petal.isPointInFill(foot.matrixTransform(toCorner(petal).inverse())));
    const bow = corner.querySelector(".md-bow") as SVGGElement;
    const lean = ((bow.parentElement as unknown as SVGGElement).getScreenCTM() as DOMMatrix).inverse().multiply(bow.getScreenCTM() as DOMMatrix);
    const rise = corner.querySelector(".md-rise") as SVGGElement;
    return {
      moves: moves.length,
      shows: Number(getComputedStyle(visit).opacity),
      onBloom,
      feet: { x: foot.x, y: foot.y },
      wings: inCorner(visit),
      flap: inCorner(corner.querySelector(".md-flap") as SVGGElement),
      body: new DOMPoint(feet.cx.baseVal.value, feet.cy.baseVal.value).matrixTransform(toCorner(feet)).x,
      bow: (Math.atan2(lean.b, lean.a) * 180) / Math.PI,
      heart: Number(getComputedStyle(rise).opacity),
      heartBox: inCorner(rise),
    };
  }, [share, beat] as const);

test("with less motion, the flowerpot keeps still, with no butterfly and no heart", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, shows, heart } = await pot(page, null);
  expect(moves).toBe(0);
  expect(shows).toBe(0);
  expect(heart).toBe(0);
  await close();
});

test("the butterfly flies in, sits with its feet on the middle tulip, flies away inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 200 }, (_, nth) => nth / 200), 0.9999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await pot(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  const seen = turn.filter(({ shows }) => shows > 0.05);
  expect(seen.length).toBeGreaterThan(40);
  // It sits for a while: the moments it is fully there with its feet on the bloom.
  expect(turn.filter(({ shows, onBloom }) => shows > 0.95 && onBloom).length).toBeGreaterThan(25);
  for (const { share, wings } of seen) {
    expect(wings.left, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(wings.right, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
    expect(wings.top, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
  }
  // The middle tulip bows under it while it sits.
  const sitting = turn.filter(({ shows, onBloom }) => shows > 0.95 && onBloom);
  expect(Math.max(...sitting.map(({ bow }) => Math.abs(bow))), "the tulip bows while the butterfly sits").toBeGreaterThan(3);
  // The heart rises only once the butterfly has landed, and stays inside the corner.
  expect(Math.max(...turn.map(({ heart }) => heart))).toBeGreaterThan(0.9);
  for (const { share, shows, onBloom, heart, heartBox } of turn.filter(({ heart }) => heart > 0.05)) {
    expect({ share, shows: shows > 0.95, onBloom }, "the heart shows only while the butterfly sits").toEqual({ share, shows: true, onBloom: true });
    expect(heartBox.left, `the heart inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(heartBox.right, `the heart inside the corner at ${share}`).toBeLessThanOrEqual(64);
    expect(heartBox.top, `the heart inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
  }
  for (const end of [first, last]) {
    expect(end.shows).toBe(0);
    expect(end.heart).toBe(0);
  }
  expect(last.feet.x).toBeCloseTo(first.feet.x, 1);
  expect(last.feet.y).toBeCloseTo(first.feet.y, 1);
  await close();
});

test("as the butterfly's wings beat, they stay on its body and inside the corner", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // Every 0.02 of its visit, and every 20 ms of the 0.3 s beat.
  const shares = Array.from({ length: 25 }, (_, nth) => 0.4 + nth * 0.02);
  const beats = Array.from({ length: 16 }, (_, nth) => nth * 20);
  const moments = await Promise.all(shares.flatMap((share) => beats.map(async (beat) => ({ share, beat, ...(await pot(page, share, beat)) }))));
  expect(moments.filter(({ shows }) => shows > 0.95).length).toBeGreaterThan(100);
  for (const { share, beat, flap, body } of moments) {
    const at = `at ${share} of the turn, ${beat} ms into the beat`;
    expect(Math.abs((flap.left + flap.right) / 2 - body), `the wings centred on the body ${at}`).toBeLessThan(1);
    expect(flap.left, `the wings inside the corner ${at}`).toBeGreaterThanOrEqual(0);
    expect(flap.right, `the wings inside the corner ${at}`).toBeLessThanOrEqual(64);
    expect(flap.top, `the wings inside the corner ${at}`).toBeGreaterThanOrEqual(0);
  }
  await close();
});

test("as the ducks waddle, each keeps its feet on the ground, the last one hops and lands, the gift tulip stays in the first duckling's bill, the bonnet and its ribbon stay on, and no two ducks rock in step", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const ducks = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = ducks.getAnimations({ subtree: true });
    const toDucks = (element: SVGGraphicsElement) => (ducks.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const feet = (group: Element) =>
      [...group.querySelectorAll<SVGPathElement>(".md-foot")].flatMap((foot) => {
        const length = foot.getTotalLength();
        return Array.from({ length: 40 }, (_, nth) => foot.getPointAtLength((length * nth) / 40).matrixTransform(toDucks(foot)));
      });
    const lowest = (group: Element) => Math.max(...feet(group).map(({ y }) => y));
    const inFill = (shape: SVGGeometryElement, at: DOMPoint) => shape.isPointInFill(at.matrixTransform(toDucks(shape).inverse()));
    const stem = ducks.querySelector(".md-gift .md-stem") as SVGPathElement;
    const bill = ducks.querySelector(".md-one .md-bill") as SVGPathElement;
    const brim = ducks.querySelector(".md-brim") as SVGEllipseElement;
    const head = ducks.querySelector(".md-head") as SVGCircleElement;
    // Where the ribbon is tied: the start of its first tail, on the ribbon as it flutters, and on the bonnet that holds it.
    const ribbon = ducks.querySelector(".md-ribbon") as SVGGElement;
    const tied = (ribbon.querySelector("path") as SVGPathElement).getPointAtLength(0);
    const bonnet = ribbon.parentElement as unknown as SVGGElement;
    return Array.from({ length: 41 }, (_, nth) => nth / 40).map((share) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = Math.min(Number(move.effect?.getComputedTiming().duration) * share, 799);
      }
      return {
        moves: moves.length,
        walkers: [...ducks.querySelectorAll(".md-waddle")].map(lowest),
        // Where each duck stands: the middle of its feet, across.
        stands: [...ducks.querySelectorAll(".md-waddle")].map((group) => {
          const points = feet(group);
          return points.reduce((sum, { x }) => sum + x, 0) / points.length;
        }),
        hopper: lowest(ducks.querySelector(".md-hop") as Element),
        held: inFill(bill, stem.getPointAtLength(0).matrixTransform(toDucks(stem))),
        hatOn: inFill(head, new DOMPoint(brim.cx.baseVal.value, brim.cy.baseVal.value).matrixTransform(toDucks(brim))),
        ribbonOff: (() => {
          const on = tied.matrixTransform(toDucks(ribbon));
          const knot = tied.matrixTransform(toDucks(bonnet));
          return Math.hypot(on.x - knot.x, on.y - knot.y);
        })(),
        // How far each duck leans, in degrees.
        leans: [...ducks.querySelectorAll<SVGGElement>(".md-waddle")].map((group) => {
          const { a, b } = toDucks(group);
          return (Math.atan2(b, a) * 180) / Math.PI;
        }),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  expect(moments[0].walkers).toHaveLength(4);
  for (const [nth, { walkers, held, hatOn, ribbonOff }] of moments.entries()) {
    for (const feet of walkers) expect(Math.abs(feet - 57.5), `feet on the ground at moment ${nth}`).toBeLessThan(1);
    expect({ nth, held, hatOn }).toEqual({ nth, held: true, hatOn: true });
    expect(ribbonOff, `the ribbon tied to the bonnet at moment ${nth}`).toBeLessThan(1);
  }
  // Each duck rocks a little after the one before: no two lean the same way at every moment.
  for (const one of [0, 1, 2, 3])
    for (const other of [0, 1, 2, 3].filter((nth) => nth > one)) {
      const apart = Math.max(...moments.map(({ leans }) => Math.abs(leans[one] - leans[other])));
      expect(apart, `ducks ${one} and ${other} out of step`).toBeGreaterThan(1);
    }
  // A duck rocks from foot to foot where it stands: its feet do not slide.
  for (const nth of [0, 1, 2, 3]) {
    const across = moments.map(({ stands }) => stands[nth]);
    expect(Math.max(...across) - Math.min(...across), `duck ${nth} stands in its place`).toBeLessThan(1);
  }
  const hops = moments.map(({ hopper }) => hopper);
  expect(Math.min(...hops)).toBeLessThan(57.5 - 4);
  expect(Math.max(...hops), "the hopper never goes below the ground").toBeLessThan(57.5 + 0.5);
  for (const end of [hops[0], hops[hops.length - 1]]) expect(Math.abs(end - 57.5)).toBeLessThan(0.5);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the hen's card says ${says.join(" ")}, each word on the card and clear of her wings`, async ({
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
    await expect(sign.locator(".md-card")).toBeAttached();
    const { lines, card, wings } = await sign.evaluate((hen) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...hen.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        card: box(hen.querySelector(".md-card") as Element),
        wings: [...hen.querySelectorAll(".md-wing-tip")].map(box),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    expect(wings).toHaveLength(2);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(card.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(card.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(card.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(card.bottom);
      for (const wing of wings) expect(line.right < wing.left || line.left > wing.right, `${line.words} clear of a wing`).toBe(true);
    }
    for (const wing of wings) expect(wing.right > card.left && wing.left < card.right, "each wing holds the card's edge").toBe(true);
    await close();
  });
}

test("the duckling that floats down holds its tulip's stem in its bill", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawing as it falls.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const held = await page.locator(".leaf:has(.speech) svg").evaluate((drawing) => {
    const stem = drawing.querySelector(".md-stem") as SVGPathElement;
    const bill = drawing.querySelector(".md-bill") as SVGPathElement;
    const end = stem.getPointAtLength(stem.getTotalLength()).matrixTransform(stem.getCTM() as DOMMatrix);
    return bill.isPointInFill(end.matrixTransform((bill.getCTM() as DOMMatrix).inverse()));
  });
  expect(held).toBe(true);
  await close();
});

for (const width of [320, 360, 390, 1280]) {
  test(`${width} wide, what a falling thing says stays on the screen and clear of the corner${width > 1000 ? " and the card" : ""} through its whole fall`, async ({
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
        const pot = document.querySelector("svg.pumpkin") as SVGSVGElement;
        pot.style.animation = "none";
        const corner = pot.getBoundingClientRect();
        pot.style.animation = "";
        const card = (document.querySelector(".card") as Element).getBoundingClientRect();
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
        const over = (box: DOMRect) => places.filter((at) => at.right > box.left && at.left < box.right && at.bottom > box.top && at.top < box.bottom).length;
        return {
          says: says.textContent,
          left: Math.min(...places.map(({ left }) => left)),
          right: Math.max(...places.map(({ right }) => right)),
          inCorner: over(corner),
          onCard: over(card),
        };
      }),
    );
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// The anniversary: an old penguin couple walk across flipper in flipper, a cake on a stand in the corner has a number
// candle that flips from forever through the years and back, and two old swans float beside Thank you.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'anniversary'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .an-forever")).toBeAttached();
  return { page, close: () => context.close() };
}

// Shared by the measures below, put on the page once.
// - `toward`: from an element's own units to a drawing's.
// - `at`: a point in an element's own units, in a drawing's.
// - `inFill`: whether a point in a drawing's units is inside a shape's fill.
// - `reach`: where the drawn shapes inside `root` reach, in the drawing's units, the round ends of lines too. A shape
//   that cannot be seen at this moment (its opacity, or a group's, near 0) is left out.
// - `words`: each line of words drawn in the drawings inside `roots`, a list of selectors, with how it reads against the shape it is drawn
//   on: the last shape painted before it whose fill holds the middle of the line.
const MEASURE = () => {
  const toward = (drawing: SVGSVGElement, element: SVGGraphicsElement) =>
    (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
  const at = (drawing: SVGSVGElement, element: SVGGraphicsElement, x: number, y: number) =>
    new DOMPoint(x, y).matrixTransform(toward(drawing, element));
  const inFill = (drawing: SVGSVGElement, shape: SVGGeometryElement, point: DOMPoint) =>
    shape.isPointInFill(point.matrixTransform(toward(drawing, shape).inverse()));
  const seen = (element: Element, root: Element) => {
    let shows = 1;
    for (let one: Element | null = element; one && one !== root.parentElement; one = one.parentElement) shows *= Number(getComputedStyle(one).opacity);
    return shows > 0.02;
  };
  const reach = (drawing: SVGSVGElement, root: Element) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of root.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
      if (!seen(shape, root)) continue;
      const style = getComputedStyle(shape);
      const into = toward(drawing, shape);
      const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
      const length = shape.getTotalLength();
      for (let step = 0; step <= 100; step++) {
        const { x, y } = shape.getPointAtLength((length * step) / 100).matrixTransform(into);
        [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
      }
    }
    return { left, top, right, bottom };
  };
  const light = (colour: string) => {
    const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
      const value = Number(part) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const words = (roots: string) =>
    [...document.querySelectorAll<SVGTextElement>(roots.split(",").map((root) => `${root} svg text`).join(","))].map((line) => {
      const drawing = line.ownerSVGElement as SVGSVGElement;
      const { x, y, width, height } = line.getBBox();
      const middle = at(drawing, line, x + width / 2, y + height / 2);
      const under = [...drawing.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")]
        .filter((shape) => shape.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING)
        .filter((shape) => getComputedStyle(shape).fill !== "none" && seen(shape, drawing) && inFill(drawing, shape, middle))
        .at(-1);
      const ink = light(getComputedStyle(line).fill);
      const ground = under ? light(getComputedStyle(under).fill) : Number.NaN;
      return { words: line.textContent, on: under?.getAttribute("class") ?? under?.tagName, contrast: (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05) };
    });
  (window as unknown as { measure: object }).measure = { toward, at, inFill, reach, words };
};
type Reach = { left: number; top: number; right: number; bottom: number };
type Measure = {
  toward: (drawing: SVGSVGElement, element: SVGGraphicsElement) => DOMMatrix;
  at: (drawing: SVGSVGElement, element: SVGGraphicsElement, x: number, y: number) => DOMPoint;
  inFill: (drawing: SVGSVGElement, shape: SVGGeometryElement, point: DOMPoint) => boolean;
  reach: (drawing: SVGSVGElement, root: Element) => Reach;
  words: (roots: string) => { words: string | null; on: string | undefined; contrast: number }[];
};
const measuring = (page: Page) => page.evaluate(MEASURE);

// The candle's numbers, in the order of its turn.
const NUMBERS = ["an-forever", "an-one", "an-ten", "an-twenty-five", "an-forty", "an-fifty"];

// The cake and its candle, with every move of the corner's drawing stopped at each share of the candle's 10 s turn
// (`null`: as the page shows it now). The corner's own sway is held still, so only its drawing moves.
// - `shown`: how much each number shows; `tall`: how tall each is drawn, against its still height; `feet`: where the
//   foot of each is, in the corner's units.
// - `onWicks`: whether each flame that shows holds the top of its wick.
// - `sparkle`: how much the sparkles show; `box`: where the candle and the sparkles reach, as they show.
const candle = (page: Page, shares: (number | null)[]) =>
  page.evaluate(
    ({ shares, numbers }) => {
      const { toward, at, inFill, reach } = (window as unknown as { measure: Measure }).measure;
      const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
      corner.style.animation = "none";
      const moves = corner.getAnimations({ subtree: true });
      const groups = numbers.map((name) => corner.querySelector(`.${name}`) as SVGGElement);
      return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 10000 * share;
        }
      return {
        share,
        moves: moves.length,
        shown: groups.map((group) => Number(getComputedStyle(group).opacity)),
        tall: groups.map((group) => toward(corner, group).d),
        feet: groups.map((group) => {
          const { x, y, width, height } = group.getBBox();
          return at(corner, group, x + width / 2, y + height).y;
        }),
        onWicks: groups.flatMap((group) =>
          Number(getComputedStyle(group).opacity) < 0.05
            ? []
            : [...group.querySelectorAll<SVGPathElement>(".an-flame")].map((flame) => {
                const wick = flame.previousElementSibling as SVGPathElement;
                const top = wick.getPointAtLength(wick.getTotalLength());
                return inFill(corner, flame, at(corner, wick, top.x, top.y));
              }),
        ),
        sparkle: Number(getComputedStyle(corner.querySelector(".an-sparkle") as Element).opacity),
        // Only the candle and the sparkles move: the cake under them holds still.
          box: [...groups, corner.querySelector(".an-sparkle") as Element]
            .map((part) => reach(corner, part))
            .reduce((all, one) => ({
              left: Math.min(all.left, one.left),
              top: Math.min(all.top, one.top),
              right: Math.max(all.right, one.right),
              bottom: Math.max(all.bottom, one.bottom),
            })),
      };
      });
    },
    { shares, numbers: NUMBERS },
  );

test("with less motion, the candle keeps still: forever stands on the cake with its two flames, no other number shows, and no sparkles", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await measuring(page);
  const [{ moves, shown, sparkle, onWicks }] = await candle(page, [null]);
  expect(moves).toBe(0);
  expect(shown).toEqual([1, 0, 0, 0, 0, 0]);
  expect(sparkle).toBe(0);
  expect(onWicks).toEqual([true, true]);
  await close();
});

test("the candle flips from forever through one, ten, twenty-five, forty, and fifty, and back to forever, each number about its own foot on the cake; one number at a time; the flames stay on their wicks; sparkles show only as forever comes back; all inside the corner; the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.setTimeout(90_000);
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await measuring(page);
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const turn = await candle(page, [...Array.from({ length: 400 }, (_, nth) => nth / 400), 0.9999]);
  const [still] = turn;
  expect(still.moves).toBeGreaterThan(0);
  const order: string[] = [];
  for (const { share, shown, tall, feet, onWicks, sparkle, box } of turn) {
    expect(shown.filter((one) => one > 0.5).length, `at most one number shows clearly at ${share}`).toBeLessThanOrEqual(1);
    const clear = shown.findIndex((one) => one > 0.98);
    if (clear >= 0 && order.at(-1) !== NUMBERS[clear]) order.push(NUMBERS[clear]);
    for (const [nth, one] of shown.entries()) {
      if (one < 0.05) continue;
      expect(Math.abs(feet[nth] - still.feet[nth]), `${NUMBERS[nth]} turns about its foot at ${share}`).toBeLessThan(0.3);
      if (one > 0.98) expect(tall[nth], `${NUMBERS[nth]} at its full height while it shows at ${share}`).toBeGreaterThan(0.95);
    }
    expect(onWicks.every(Boolean), `each flame on its wick at ${share}`).toBe(true);
    if (sparkle > 0.05) expect(shown[0], `sparkles only as forever comes back, at ${share}`).toBeGreaterThan(0.3);
    expect(box.left, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(box.right, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
    expect(box.top, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(box.bottom, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
  }
  expect(order).toEqual([...NUMBERS, "an-forever"]);
  expect(Math.max(...turn.map(({ sparkle }) => sparkle)), "the sparkles show").toBeGreaterThan(0.9);
  const last = turn[turn.length - 1];
  expect(last.shown.map((one) => Number(one.toFixed(2)))).toEqual(still.shown);
  expect(last.sparkle).toBeLessThan(0.02);
  await close();
});

// The penguins at moments of their walk, in the drawing's own units. Every move of the drawing is stopped at `time`.
const walking = (page: Page, times: number[]) =>
  page.evaluate((times) => {
    const { toward, at, inFill, reach } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector(".strutter svg") as SVGSVGElement;
    // Everything on the page holds still while it is measured: the pass would move the drawing between two reads.
    for (const move of document.getAnimations()) move.pause();
    const moves = drawing.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const bodies = [one<SVGPathElement>(".an-her-body"), one<SVGPathElement>(".an-his-body")];
    const [herFlipper, hisFlipper] = [one<SVGPathElement>(".an-her-flipper"), one<SVGPathElement>(".an-his-flipper")];
    // A flipper's tip: the point of its outline farthest from where it starts, at the shoulder, in the drawing's units.
    const tip = (flipper: SVGPathElement) => {
      const length = flipper.getTotalLength();
      const shoulder = flipper.getPointAtLength(0);
      const far = Array.from({ length: 121 }, (_, nth) => flipper.getPointAtLength((length * nth) / 120)).reduce((best, point) =>
        Math.hypot(point.x - shoulder.x, point.y - shoulder.y) > Math.hypot(best.x - shoulder.x, best.y - shoulder.y) ? point : best,
      );
      // A little way in from the edge, toward the shoulder, so that it is inside its own flipper.
      const inward = new DOMPoint(far.x + (shoulder.x - far.x) * 0.06, far.y + (shoulder.y - far.y) * 0.06);
      return inward.matrixTransform(toward(drawing, flipper));
    };
    const handle = one<SVGPathElement>(".an-bag-handle");
    const bagFlipper = drawing.querySelector(".an-bag")?.previousElementSibling as SVGPathElement;
    const cane = one<SVGPathElement>(".an-cane");
    const caneFlipper = one<SVGPathElement>(".an-cane-flipper");
    const caneTip = one<SVGPathElement>(".an-cane-tip");
    // The lowest point a line paints, its round end too, in the drawing's units.
    const lowest = (line: SVGPathElement) => {
      const into = toward(drawing, line);
      const half = (Number.parseFloat(getComputedStyle(line).strokeWidth) * Math.hypot(into.a, into.b)) / 2;
      const length = line.getTotalLength();
      return Math.max(...Array.from({ length: 101 }, (_, nth) => line.getPointAtLength((length * nth) / 100).matrixTransform(into).y)) + half;
    };
    const { x: viewX, y: viewY, width, height } = drawing.viewBox.baseVal;
    return times.map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      // Feet in DOM order: her far, his far, her near, his near.
      const feet = [...drawing.querySelectorAll<SVGPathElement>(".an-foot")].map((foot) => {
        const { x, y, width: wide, height: high } = foot.getBBox();
        const low = at(drawing, foot, x + wide / 2, y + high);
        return { x: low.x, y: low.y };
      });
      const legsIn = [...drawing.querySelectorAll<SVGRectElement>(".an-leg")].map((leg, nth) =>
        inFill(drawing, bodies[nth % 2], at(drawing, leg, leg.x.baseVal.value + leg.width.baseVal.value / 2, leg.y.baseVal.value + 0.5)),
      );
      const [her, his] = [tip(herFlipper), tip(hisFlipper)];
      // The top of the handle, where it hangs on her flipper: in the flipper, and where the flipper holds it.
      const top = handle.getPointAtLength(handle.getTotalLength() / 2);
      const knot = top.matrixTransform(toward(drawing, handle));
      const held = top.matrixTransform(toward(drawing, bagFlipper));
      // The flipper grips the cane: some point along the cane is inside it.
      // The tip of the flipper that holds the cane is on the cane's shaft.
      const grip = tip(caneFlipper).matrixTransform(toward(drawing, cane).inverse());
      return {
        time,
        moves: moves.length,
        feet,
        legsIn,
        clasp: {
          gap: Math.hypot(her.x - his.x, her.y - his.y),
          herInHis: inFill(drawing, hisFlipper, her),
          hisInHers: inFill(drawing, herFlipper, his),
        },
        bagOnFlipper: inFill(drawing, bagFlipper, knot) && Math.hypot(knot.x - held.x, knot.y - held.y) < 0.3,
        caneInFlipper: cane.isPointInStroke(grip),
        caneLow: { shaft: lowest(cane), tip: lowest(caneTip) },
        box: reach(drawing, drawing),
        view: { left: viewX, top: viewY, right: viewX + width, bottom: viewY + height },
      };
    });
  }, times);

test("as the penguins walk in step, each always has a foot on the ground and none slides, their legs stay in their bodies, their joined flippers stay joined at the same gap, her handbag hangs from her flipper, his cane stays in his, and all of it stays inside their box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.setTimeout(90_000);
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .an-cap")).toBeAttached();
  await measuring(page);
  // Two whole steps of each foot, every 20 ms.
  const moments = await walking(
    page,
    Array.from({ length: 101 }, (_, nth) => nth * 20),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  expect(moments[0].feet).toHaveLength(4);
  const ground = 74;
  const gaps = moments.map(({ clasp }) => clasp.gap);
  for (const { time, feet, legsIn, clasp, bagOnFlipper, caneInFlipper, box, view } of moments) {
    const down = feet.map(({ y }) => Math.abs(y - ground) < 0.3);
    expect(down[0] || down[2], `a foot of hers on the ground at ${time} ms`).toBe(true);
    expect(down[1] || down[3], `a foot of his on the ground at ${time} ms`).toBe(true);
    expect({ time, legsIn, herInHis: clasp.herInHis, hisInHers: clasp.hisInHers, bagOnFlipper, caneInFlipper }).toEqual({
      time,
      legsIn: [true, true, true, true],
      herInHis: true,
      hisInHers: true,
      bagOnFlipper: true,
      caneInFlipper: true,
    });
    expect(box.left, `inside the box at ${time} ms`).toBeGreaterThanOrEqual(view.left);
    expect(box.right, `inside the box at ${time} ms`).toBeLessThanOrEqual(view.right);
    expect(box.top, `inside the box at ${time} ms`).toBeGreaterThanOrEqual(view.top);
    expect(box.bottom, `inside the box at ${time} ms`).toBeLessThanOrEqual(view.bottom);
  }
  expect(Math.max(...gaps) - Math.min(...gaps), "the joined flippers keep the same gap").toBeLessThan(0.02);
  for (const side of [0, 1, 2, 3]) {
    const heights = moments.map(({ feet }) => ground - feet[side].y);
    const across = moments.map(({ feet }) => feet[side].x);
    expect(Math.max(...heights), `foot ${side} lifts`).toBeGreaterThan(2);
    expect(Math.min(...heights), `foot ${side} comes down`).toBeLessThan(0.3);
    expect(Math.max(...across) - Math.min(...across), `foot ${side} stays in its place`).toBeLessThan(0.3);
  }
  // Each lifts its near foot while its far foot is down, then the other way: in turn, never both up at once.
  const herUp = moments.map(({ feet }) => [feet[0], feet[2]].map(({ y }) => ground - y > 0.3));
  expect(herUp.some(([far, near]) => near && !far) && herUp.some(([far, near]) => far && !near), "her feet lift in turn").toBe(true);
  await close();
});

test("his cane stands on the ground while he bobs: the foot of its shaft and its rubber tip stay down, and his flipper stays on it", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.setTimeout(90_000);
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .an-cap")).toBeAttached();
  await measuring(page);
  // One whole bob of his body, every 5 ms.
  const moments = await walking(
    page,
    Array.from({ length: 101 }, (_, nth) => nth * 5),
  );
  const ground = 74;
  for (const { time, caneLow, caneInFlipper } of moments) {
    expect(Math.abs(caneLow.shaft - ground), `the foot of the shaft is on the ground at ${time} ms (${caneLow.shaft.toFixed(2)})`).toBeLessThan(0.3);
    expect(Math.abs(caneLow.tip - ground), `the rubber tip is on the ground at ${time} ms (${caneLow.tip.toFixed(2)})`).toBeLessThan(0.3);
    expect(caneInFlipper, `his flipper is on the cane at ${time} ms`).toBe(true);
  }
  await close();
});

test("the cap tips about a point on his head, and lands back where it was", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .an-cap")).toBeAttached();
  await measuring(page);
  const moments = await page.evaluate(() => {
    const { at } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector(".strutter svg") as SVGSVGElement;
    const cap = drawing.querySelector(".an-cap") as SVGGElement;
    const edge = cap.querySelector("path") as SVGPathElement;
    const body = drawing.querySelector(".an-his-body") as SVGPathElement;
    const [move] = cap.getAnimations();
    // Everything on the page holds still while it is measured: the pass would move the drawing between two reads.
    for (const one of document.getAnimations()) one.pause();
    for (const one of drawing.getAnimations({ subtree: true })) {
      one.pause();
      one.currentTime = 0;
    }
    const { x, y, width, height } = edge.getBBox();
    return Array.from({ length: 181 }, (_, nth) => nth * 50).map((time) => {
      move.currentTime = time;
      const brim = at(drawing, edge, x + width, y + height);
      // The point the cap turns about, in his body's units: the one point the cap's turn leaves where it was.
      const { a, b, c, d, e, f } = (body.getScreenCTM() as DOMMatrix).inverse().multiply(cap.getScreenCTM() as DOMMatrix);
      const turned = Math.abs(Math.atan2(b, a)) > 0.05;
      const det = (1 - a) * (1 - d) - b * c;
      const pivot = turned ? new DOMPoint(((1 - d) * e + c * f) / det, (b * e + (1 - a) * f) / det) : null;
      const onHead = pivot ? body.isPointInFill(pivot) || body.isPointInStroke(pivot) : null;
      return { time, brimY: brim.y, pivot: pivot && { x: pivot.x, y: pivot.y }, onHead };
    });
  });
  const rest = moments[0].brimY;
  expect(Math.min(...moments.map(({ brimY }) => brimY)), "the brim lifts").toBeLessThan(rest - 8);
  const tipped = moments.filter(({ pivot }) => pivot);
  expect(tipped.length, "the cap is tipped for a while").toBeGreaterThan(20);
  for (const { time, pivot, onHead } of tipped) {
    expect(onHead, `the cap turns about a point on his head at ${time} ms (${pivot?.x.toFixed(2)}, ${pivot?.y.toFixed(2)})`).toBe(true);
    const first = tipped[0].pivot as { x: number; y: number };
    expect(Math.hypot((pivot?.x ?? 0) - first.x, (pivot?.y ?? 0) - first.y), `the cap turns about the same point at ${time} ms`).toBeLessThan(0.3);
  }
  expect(moments[moments.length - 1].brimY).toBeCloseTo(rest, 1);
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, once in each pass he tips his cap and a heart pops up from their joined flippers, both with the pass and while they are on the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .an-cap")).toBeAttached();
    // The pass and the two moves have started: each has its start time.
    await page.waitForFunction(() => {
      const walker = document.querySelector(".strutter") as HTMLElement;
      const pass = walker.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut");
      return pass?.startTime != null && [".an-cap", ".an-pop"].every((name) => walker.querySelector(name)?.getAnimations()[0]?.startTime != null);
    });
    await measuring(page);
    const { starts, moments } = await page.evaluate(() => {
      const walker = document.querySelector(".strutter") as HTMLElement;
      const drawing = walker.querySelector("svg") as SVGSVGElement;
      const pass = walker.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as Animation;
      const cap = drawing.querySelector(".an-cap") as SVGGElement;
      const pop = drawing.querySelector(".an-pop") as SVGGElement;
      const { toward, inFill } = (window as unknown as { measure: Measure }).measure;
      const heartShape = pop.querySelector("path") as SVGPathElement;
      const flippers = [".an-her-flipper", ".an-his-flipper"].map((name) => drawing.querySelector(name) as SVGPathElement);
      // The lowest point of the heart's outline, in the drawing's units, and whether it is in one of their flippers or on its edge.
      const heartFoot = () => {
        const into = toward(drawing, heartShape);
        const length = heartShape.getTotalLength();
        const low = Array.from({ length: 121 }, (_, nth) => heartShape.getPointAtLength((length * nth) / 120).matrixTransform(into)).reduce(
          (lowest, point) => (point.y > lowest.y ? point : lowest),
        );
        const inFlipper = flippers.some(
          (flipper) => inFill(drawing, flipper, low) || flipper.isPointInStroke(low.matrixTransform(toward(drawing, flipper).inverse())),
        );
        return { x: low.x, y: low.y, inFlipper };
      };
      const starts = { pass: pass.startTime, cap: cap.getAnimations()[0].startTime, pop: pop.getAnimations()[0].startTime };
      for (const move of document.getAnimations()) move.pause();
      const moves = [...walker.getAnimations(), ...drawing.getAnimations({ subtree: true })];
      const moments = Array.from({ length: 301 }, (_, nth) => Math.min(nth * 30, 8999)).map((time) => {
        for (const move of moves) move.currentTime = time;
        const turned = (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(cap.getScreenCTM() as DOMMatrix);
        const [capBox, popBox] = [cap, pop].map((part) => {
          const { left, right } = part.getBoundingClientRect();
          return { left, right };
        });
        const heart = Number(getComputedStyle(pop).opacity);
        return { time, capTurn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI, heart, foot: heartFoot(), capBox, popBox };
      });
      return { starts, moments };
    });
    expect(starts.cap, "the cap's move starts with the pass").toBe(starts.pass);
    expect(starts.pop, "the heart's move starts with the pass").toBe(starts.pass);
    expect(moments.filter(({ capTurn }) => capTurn < -20).length, "the cap is up for a while").toBeGreaterThan(20);
    expect(Math.max(...moments.map(({ heart }) => heart)), "the heart shows").toBeGreaterThan(0.9);
    // It pops up from where it waits unseen: in their joined flippers, straight below where it first shows.
    const shown = moments.findIndex(({ heart }) => heart > 0.05);
    const [waits, pops] = [moments[shown - 1].foot, moments[shown].foot];
    expect(waits.inFlipper, `the heart waits in their joined flippers (${waits.x.toFixed(2)}, ${waits.y.toFixed(2)})`).toBe(true);
    expect(Math.abs(pops.x - waits.x), "the heart first shows straight above where it waited").toBeLessThan(0.5);
    expect(pops.y, "the heart first shows above where it waited").toBeLessThan(waits.y);
    for (const { time, capTurn, heart, capBox, popBox } of moments) {
      if (capTurn < -2) expect(capBox.left >= 0 && capBox.right <= width, `the cap is on the screen while it tips, at ${time} ms`).toBe(true);
      if (heart > 0.05) expect(popBox.left >= 0 && popBox.right <= width, `the heart is on the screen while it shows, at ${time} ms`).toBe(true);
    }
    for (const { capTurn, heart } of [moments[0], moments[moments.length - 1]]) {
      expect(Math.abs(capTurn)).toBeLessThan(0.5);
      expect(heart).toBeLessThan(0.02);
    }
    await close();
  });
}

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the swans hold up a hoop that says ${says.join(" ")}: each word on its linen, clear of their heads, and dark enough to read; each beak holds the rim`, async ({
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
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".an-hoop")).toBeAttached();
    await measuring(page);
    const { lines, contrast, beaksOnRim } = await drawing.evaluate((swans) => {
      const { toward, words } = (window as unknown as { measure: Measure }).measure;
      const svg = swans as SVGSVGElement;
      const hoop = svg.querySelector(".an-hoop") as SVGEllipseElement;
      const [cx, cy, rx, ry] = [hoop.cx, hoop.cy, hoop.rx, hoop.ry].map((one) => one.baseVal.value);
      const inner = Number.parseFloat(getComputedStyle(hoop).strokeWidth) / 2;
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      const heads = [...svg.querySelectorAll(".an-swan-head, .an-beak")].map(box);
      return {
        lines: [...svg.querySelectorAll<SVGTextElement>("text")].map((line) => {
          const { x, y, width, height } = line.getBBox();
          const corners = [
            [x, y],
            [x + width, y],
            [x, y + height],
            [x + width, y + height],
          ].map(([px, py]) => new DOMPoint(px, py).matrixTransform(toward(svg, line)));
          const onLinen = corners.every(({ x: px, y: py }) => ((px - cx) / (rx - inner)) ** 2 + ((py - cy) / (ry - inner)) ** 2 <= 1);
          const here = box(line);
          const clear = heads.every((head) => here.right < head.left || here.left > head.right || here.bottom < head.top || here.top > head.bottom);
          return { words: line.textContent, onLinen, clear };
        }),
        contrast: words(".thanks-turkey"),
        // Each beak's tip, its point farthest from the middle of its head, is in the rim.
        beaksOnRim: [...svg.querySelectorAll<SVGPathElement>(".an-beak")].map((beak) => {
          const head = beak.previousElementSibling as SVGCircleElement;
          const middle = new DOMPoint(head.cx.baseVal.value, head.cy.baseVal.value);
          const length = beak.getTotalLength();
          const far = Array.from({ length: 81 }, (_, nth) => beak.getPointAtLength((length * nth) / 80)).reduce((best, point) =>
            Math.hypot(point.x - middle.x, point.y - middle.y) > Math.hypot(best.x - middle.x, best.y - middle.y) ? point : best,
          );
          return hoop.isPointInStroke(far.matrixTransform(toward(svg, beak)).matrixTransform(toward(svg, hoop).inverse()));
        }),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const { words, onLinen, clear } of lines) expect({ words, onLinen, clear }).toEqual({ words, onLinen: true, clear: true });
    expect(contrast.map(({ on }) => on)).toEqual(["an-hoop", "an-hoop"]);
    for (const { words, contrast: ratio } of contrast) expect(ratio, `${words} reads at 4.5 to 1 on the linen`).toBeGreaterThanOrEqual(4.5);
    expect(beaksOnRim).toEqual([true, true]);
    await close();
  });
}

test("the falling hearts throb, the sea-glass heart glints, and the seahorses' fins flutter: each grows and shrinks over its own loop", async ({
  browser,
  baseURL,
}) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawings as they fall.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const changes = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    drawings.flatMap((drawing) =>
      [...drawing.querySelectorAll<SVGGraphicsElement>(".an-throb, .an-glint, .an-fin")].map((part) => {
        const [move] = part.getAnimations();
        const name = (part.getAttribute("class") ?? "").split(" ")[0];
        if (!move) return { part: name, change: 0 };
        move.pause();
        const sizes = [0, 0.15, 0.25, 0.5, 0.75].map((share) => {
          move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
          const { width, height } = part.getBoundingClientRect();
          return [width, height];
        });
        const change = Math.max(...sizes.flatMap(([width, height]) => [Math.abs(width / sizes[0][0] - 1), Math.abs(height / sizes[0][1] - 1)]));
        return { part: name, change };
      }),
    ),
  );
  expect(new Set(changes.map(({ part }) => part))).toEqual(new Set(["an-throb", "an-glint", "an-fin"]));
  for (const { part, change } of changes) expect(change, `${part} changes size`).toBeGreaterThan(0.03);
  await close();
});

test("the two seahorses that float down have their tails curled round each other, and each fin stays on its back as it flutters", async ({
  browser,
  baseURL,
}) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawing as it falls.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await measuring(page);
  const { crossed, finsOn } = await page.locator(".leaf:has(.speech) svg").evaluate((drawing) => {
    const { toward, at, inFill } = (window as unknown as { measure: Measure }).measure;
    const svg = drawing as SVGSVGElement;
    const tails = [...svg.querySelectorAll(".an-tail")].map((tail) => [...tail.querySelectorAll<SVGPathElement>("path")]);
    // Some point along the middle of the one tail lies in the other tail, edge and all, and the other way round.
    const crosses = ([, line]: SVGPathElement[], [edge]: SVGPathElement[]) => {
      const length = line.getTotalLength();
      return Array.from({ length: 81 }, (_, nth) => line.getPointAtLength((length * nth) / 80)).some((point) =>
        edge.isPointInStroke(point.matrixTransform(toward(svg, line)).matrixTransform(toward(svg, edge).inverse())),
      );
    };
    const bodies = [...svg.querySelectorAll<SVGPathElement>(".an-seahorse-body")];
    const fins = [...svg.querySelectorAll<SVGPathElement>(".an-fin")];
    const finsOn = fins.flatMap((fin, nth) => {
      const [move] = fin.getAnimations();
      move.pause();
      const start = fin.getPointAtLength(0);
      // The fin's edge on the back runs from its first point to its last.
      const end = fin.getPointAtLength(fin.getTotalLength() - 0.01);
      return [0, 0.25, 0.5, 0.75].map((share) => {
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
        return inFill(svg, bodies[nth], at(svg, fin, (start.x + end.x) / 2, (start.y + end.y) / 2));
      });
    });
    return { crossed: tails.length === 2 && crosses(tails[0], tails[1]) && crosses(tails[1], tails[0]), finsOn };
  });
  expect(crossed).toBe(true);
  expect(finsOn).toHaveLength(8);
  expect(finsOn.every(Boolean)).toBe(true);
  await close();
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await expect(page.locator(".leaf svg.sprite")).not.toHaveCount(0);
  await measuring(page);
  const outside = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    (drawings as SVGSVGElement[]).flatMap((drawing, nth) => {
      const { reach } = (window as unknown as { measure: Measure }).measure;
      // A heart's throb is at its largest early in its loop.
      for (const move of drawing.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * 0.15;
      }
      const { width, height } = drawing.viewBox.baseVal;
      const { left, top, right, bottom } = reach(drawing, drawing);
      const by = Math.max(-left, -top, right - width, bottom - height);
      return by > 0.05 ? [{ nth, by: Number(by.toFixed(2)) }] : [];
    }),
  );
  expect(outside).toEqual([]);
  await close();
});

// The picture and its moves as the email's picture maker gets them (tests/browser/preview.mjs).
const swanCard = () =>
  JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })).find(({ key }: { key: string }) => key === "anniversary");

test("in the email picture, she leans her head over to him about the foot of her neck on her body, the heart rises between their necks, and every pose stays inside the picture", async ({
  page,
}) => {
  const card = swanCard();
  await page.setContent(`<svg viewBox="0 0 64 64" width="256" height="256">${card.art}</svg>`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await measuring(page);
  const poses = await page.evaluate((moves: { of: string; part?: string; origin?: string; poses?: { transform: string }[] }[]) => {
    const { toward, inFill, reach } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const [herNeck, hisNeck] = [...drawing.querySelectorAll<SVGPathElement>(".an-neck")];
    const herBody = drawing.querySelector(".an-swan-body") as SVGPathElement;
    const heart = drawing.querySelector(".an-heart path") as SVGPathElement;
    const foot = () => herNeck.getPointAtLength(0).matrixTransform(toward(drawing, herNeck));
    const rest = foot();
    return moves
      .filter(({ of, part }) => of === "drawing" && part)
      .flatMap(({ part, origin, poses }) =>
        [{ transform: "none" }, ...(poses ?? [])].map(({ transform }) => {
          const moved = drawing.querySelector(`.${part}`) as SVGGElement;
          Object.assign(moved.style, { transformBox: "view-box", transformOrigin: origin ?? "", transform });
          const here = foot();
          const love = heart.getBBox();
          const [low, high] = [new DOMPoint(love.x, love.y + love.height), new DOMPoint(love.x + love.width, love.y)].map((point) =>
            point.matrixTransform(toward(drawing, heart)),
          );
          // Between the necks: right of hers and left of his, at the heart's middle height.
          const level = (low.y + high.y) / 2;
          const across = (neck: SVGPathElement) => {
            const length = neck.getTotalLength();
            const points = Array.from({ length: 200 }, (_, nth) => neck.getPointAtLength((length * nth) / 199).matrixTransform(toward(drawing, neck)));
            return points.reduce((best, point) => (Math.abs(point.y - level) < Math.abs(best.y - level) ? point : best)).x;
          };
          const { left, top, right, bottom } = reach(drawing, moved);
          const result = {
            part,
            transform,
            footStays: Math.hypot(here.x - rest.x, here.y - rest.y),
            footOnBody: inFill(drawing, herBody, here),
            heartBetween: low.x > across(herNeck) && high.x < across(hisNeck),
            inside: left >= 0 && top >= 0 && right <= 64 && bottom <= 64,
          };
          moved.style.transform = "";
          return result;
        }),
      );
  }, card.motion.moves);
  expect(poses.map(({ part }) => part)).toEqual(expect.arrayContaining(["an-nod", "an-heart"]));
  for (const { part, transform, footStays, footOnBody, heartBetween, inside } of poses) {
    expect(footStays, `the foot of her neck stays put: ${part} at ${transform}`).toBeLessThan(0.1);
    expect({ part, transform, footOnBody, heartBetween, inside }).toEqual({ part, transform, footOnBody: true, heartBetween: true, inside: true });
  }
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
        const cake = document.querySelector("svg.pumpkin") as SVGSVGElement;
        cake.style.animation = "none";
        const corner = cake.getBoundingClientRect();
        cake.style.animation = "";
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

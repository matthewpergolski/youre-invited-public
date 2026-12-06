import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { ownSizeOnly } from "./own-size";

// Game day, basketball: a kangaroo in a sweatband hops across and dribbles a ball: its feet are down for half of each
// hop and stay put there, and the ball goes down to the floor and back up to its paw. Once in each pass, in the middle
// of the screen, it dunks: it leaps with the ball up in both paws, hangs, and slams the ball down; in the opening flight
// it makes one long leap across the clouds. In the corner, a ball arcs in and drops through the hoop, and the net
// swishes. Beside "Thank you", a giraffe balances a ball on its horns, and after a reply it stands over a banner that
// says what the reply means.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'game-day-basketball'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
});

// The ground the kangaroo stands on, in its drawing's units, and its drawing's box.
const GROUND = 98;
const BOX = 100;

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to its drawing's.
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`,
//   when both are drawn at this moment. A joined part that turns about the wrong point leaves its place.
// - `inside(drawing, shape, part, x, y)`: whether the point (x, y) of a part lies in the fill of `shape` at this moment.
// - `outline(drawing, inside, strokes, steps)`: the box of everything in `inside` that shows, in the drawing's units, with
//   half the stroke of each line (none with `strokes` false: the shapes themselves), read at `steps` points along each.
// - `points(path)`: the points a path's `d` names, in order.
// - `onPage(drawing, x, y)`: where a point of a drawing is on the page with every move on it: the moves of the element
//   it is in, and the drawing's own. `rest`: where the point would be with none of the drawing's own moves.
// - `shows(element, root)`: how much of it shows, its own opacity times each group's above it, up to `root`.
// - `frames(n)`: a promise of n frames from now.
function kit() {
  const self = window as unknown as Record<string, unknown>;
  const into = (drawing: SVGSVGElement, part: SVGGraphicsElement) =>
    (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
  const shows = (element: Element, root: Element) => {
    let seen = 1;
    for (let one: Element | null = element; one && one !== root.parentElement; one = one.parentElement) seen *= Number(getComputedStyle(one).opacity);
    return seen;
  };
  self.into = into;
  self.shows = shows;
  self.slip = (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => {
    const moved = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    const joined = new DOMPoint(x, y).matrixTransform(into(drawing, on));
    return Math.hypot(moved.x - joined.x, moved.y - joined.y);
  };
  self.inside = (drawing: SVGSVGElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => {
    const point = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    return shape.isPointInFill(point.matrixTransform(into(drawing, shape).inverse()));
  };
  self.outline = (drawing: SVGSVGElement, inside: Element, strokes = true, steps = 120) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of inside.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
      const style = getComputedStyle(shape);
      if (shows(shape, drawing) <= 0.02 || (style.fill === "none" && style.stroke === "none")) continue;
      const matrix = into(drawing, shape);
      const half = !strokes || style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(matrix.a, matrix.b)) / 2;
      const length = shape.getTotalLength();
      for (let step = 0; step <= steps; step++) {
        const { x, y } = shape.getPointAtLength((length * step) / steps).matrixTransform(matrix);
        [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
      }
    }
    return { left, top, right, bottom };
  };
  self.points = (path: SVGPathElement) => {
    const found: [number, number][] = [];
    let at: [number, number] = [0, 0];
    for (const [, command, numbers] of (path.getAttribute("d") ?? "").matchAll(/([MLHVCQZ])([^MLHVCQZ]*)/gi)) {
      const values = numbers.match(/-?[\d.]+/g)?.map(Number) ?? [];
      if (command === "H") at = [values[0], at[1]];
      else if (command === "V") at = [at[0], values[0]];
      else if (values.length >= 2) at = [values[values.length - 2], values[values.length - 1]];
      else continue;
      found.push(at);
    }
    return found;
  };
  self.onPage = (drawing: SVGSVGElement, x: number, y: number) => {
    const [width, height] = [drawing.clientWidth, drawing.clientHeight];
    const view = drawing.viewBox.baseVal;
    const scale = Math.min(width / view.width, height / view.height);
    const at = { x: (width - view.width * scale) / 2 + (x - view.x) * scale, y: (height - view.height * scale) / 2 + (y - view.y) * scale };
    const style = getComputedStyle(drawing);
    const [ox, oy] = style.transformOrigin.split(" ").map(Number.parseFloat);
    const turn = new DOMMatrix(style.transform === "none" ? undefined : style.transform);
    const moved = (px: number, py: number) => new DOMPoint(px - ox, py - oy).matrixTransform(turn);
    const corners = [moved(0, 0), moved(width, 0), moved(0, height), moved(width, height)];
    const box = drawing.getBoundingClientRect();
    const left = box.left - Math.min(...corners.map((corner) => corner.x + ox));
    const top = box.top - Math.min(...corners.map((corner) => corner.y + oy));
    const point = moved(at.x, at.y);
    return { x: left + ox + point.x, y: top + oy + point.y, rest: { x: left + at.x, y: top + at.y } };
  };
  self.frames = (count: number) =>
    new Promise<void>((done) => {
      const next = (left: number) => (left ? requestAnimationFrame(() => next(left - 1)) : done());
      next(count);
    });
}
type Point = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };
type Kit = {
  into: (drawing: SVGSVGElement, part: SVGGraphicsElement) => DOMMatrix;
  shows: (element: Element, root: Element) => number;
  slip: (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => number;
  inside: (drawing: SVGSVGElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => boolean;
  outline: (drawing: SVGSVGElement, inside: Element, strokes?: boolean, steps?: number) => Box;
  points: (path: SVGPathElement) => [number, number][];
  onPage: (drawing: SVGSVGElement, x: number, y: number) => Point & { rest: Point };
  frames: (count: number) => Promise<void>;
};

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390, flight = false) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  if (!flight) await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(kit);
  await context.addInitScript(heldWalk);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  if (!flight) {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("svg.pumpkin .gdh-board")).toBeAttached();
  }
  return { page, close: () => context.close() };
}

async function reply(page: Page, answer: "Yes" | "No") {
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
}

// The kangaroo at each of `times` (ms) of the pass, with every move of the page held there, and `count` frames (2 by
// default) for the drawing to set its parts by where the kangaroo is.
// - `going`: whether the pass is still on. The page ends it by its own clock, which these held moves do not hold.
// - `hop`, `leap`: how much of the hopper and of the leaper shows.
// - `feet`: in pixels on the page, the bottom of each of the hopper's feet at its heel, with every move on it; `ground`:
//   where the ground line is on the page, from the drawing's own ground, with none of the drawing's own moves.
// - `ball`: in pixels on the page, the bottom of the ball it dribbles; `ballGap`: in the drawing's units, from the paw's
//   foot down to the ball's top (less than 0: they overlap).
// - `leapLow`: in pixels on the page, the lowest point of the leaper's own shapes, with no line's stroke; `leapHold`:
//   for each of the leaper's paws, how far its middle is off the edge of its ball, in the drawing's units.
// - `held`, `dribbled`, `lines`, `thud`: how much shows of the ball in the leaper's paws, of the ball it dribbles, of the
//   dunk's speed lines, and of the burst on the floor where the dunked ball hits.
// In the drawing's units:
// - `legsOn`: whether each leg's top is in the body; `tailOn`: how far the tail's root has come off the body;
//   `tailInBody`: whether its root is in the body.
// - `drawn`: where the kangaroo's ink reaches; `box`: where its drawing is on the screen.
const kangarooAt = (page: Page, times: number[], count = 2) =>
  page.evaluate(
    async ({ times, count, GROUND }) => {
      const { into, shows, slip, inside, outline, points, onPage, holdTheWalk } = window as unknown as Kit & HeldWalk;
      const walker = document.querySelector(".strutter") as HTMLElement;
      const drawing = walker.querySelector("svg") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
      const [hop, leap, body, tail, ball, paw, leapBall] = [
        one(".gdh-hop"),
        one(".gdh-leap"),
        one<SVGGeometryElement>(".gdh-body"),
        one(".gdh-tail"),
        one<SVGCircleElement>(".gdh-dribble .gdh-hide"),
        one<SVGCircleElement>(".gdh-paw"),
        one<SVGCircleElement>(".gdh-leap-ball .gdh-hide"),
      ];
      const leapPaws = [...drawing.querySelectorAll<SVGCircleElement>(".gdh-leap-paw")];
      const feet = [...drawing.querySelectorAll<SVGPathElement>(".gdh-hop .gdh-foot")].map((foot) => ({ foot, heel: points(foot)[4] }));
      const legs = [...drawing.querySelectorAll<SVGGElement>(".gdh-step")].map((leg) => ({ leg, top: points(leg.querySelector("path") as SVGPathElement)[0] }));
      const tailRoot = points(tail.querySelector("path:last-of-type") as SVGPathElement)[0];
      const at = (part: SVGGraphicsElement, x: number, y: number) => new DOMPoint(x, y).matrixTransform(into(drawing, part));
      const circle = (round: SVGCircleElement) => ({ x: round.cx.baseVal.value, y: round.cy.baseVal.value, r: round.r.baseVal.value });
      const found = [];
      for (const time of times) {
        await holdTheWalk(time, count);
        const box = drawing.getBoundingClientRect();
        const b = circle(ball);
        const p = circle(paw);
        const lb = circle(leapBall);
        const lbMiddle = at(leapBall, lb.x, lb.y);
        found.push({
          time,
          going: walker.classList.contains("go"),
          hop: shows(hop, drawing),
          leap: shows(leap, drawing),
          held: shows(leapBall, drawing),
          dribbled: shows(ball, drawing),
          lines: shows(one(".gdh-slam-lines"), drawing),
          thud: shows(one(".gdh-thud"), drawing),
          feet: feet.map(({ foot, heel }) => {
            const point = at(foot, ...heel);
            const { x, y } = onPage(drawing, point.x, point.y);
            return { x, y };
          }),
          ground: onPage(drawing, 0, GROUND).rest.y,
          ball: onPage(drawing, 0, at(ball, b.x, b.y + b.r).y).y,
          ballGap: at(ball, b.x, b.y - b.r).y - at(paw, p.x, p.y + p.r).y,
          leapLow: onPage(drawing, 0, outline(drawing, leap, false).bottom).y,
          leapHold: leapPaws.map((one) => {
            const c = circle(one);
            const middle = at(one, c.x, c.y);
            return Math.abs(Math.hypot(middle.x - lbMiddle.x, middle.y - lbMiddle.y) - lb.r);
          }),
          legsOn: legs.map(({ leg, top }) => inside(drawing, body, leg, ...top)),
          tailOn: slip(drawing, tail, tail.parentElement as unknown as SVGGraphicsElement, ...tailRoot),
          tailInBody: inside(drawing, body, tail, ...tailRoot),
          drawn: outline(drawing, drawing),
          box: { left: box.left, right: box.right },
        });
      }
      return found;
    },
    { times, count, GROUND },
  );

type Moment = Awaited<ReturnType<typeof kangarooAt>>[number];
const outOfBox = ({ drawn }: Moment) => Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX);
// The kangaroo's feet are down at a moment when both are on the ground line.
const down = ({ feet, ground }: Moment) => feet.every(({ y }) => Math.abs(y - ground) < 0.5);

test("as the kangaroo hops, its two feet go down and up together, half of the time on the ground line and never below it; its legs stay in its haunch, its tail on its rump, the hopper or the leaper shows, and all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .gdh-hop").first()).toBeAttached({ timeout: 15_000 });
  const moments = await kangarooAt(
    page,
    Array.from({ length: 226 }, (_, nth) => Math.min(nth * 40, 8999)),
  );
  for (const moment of moments) {
    const { time, hop, leap, feet, ground, legsOn, tailOn, tailInBody } = moment;
    expect(hop + leap, `the hopper or the leaper shows at ${time} ms`).toBeCloseTo(1, 2);
    if (hop > 0.5) {
      expect(Math.abs(feet[0].y - feet[1].y), `the feet together at ${time} ms`).toBeLessThan(0.5);
      for (const [nth, foot] of feet.entries()) expect(foot.y - ground, `foot ${nth} not below the ground at ${time} ms`).toBeLessThan(0.5);
    } else expect(moment.leapLow - ground, `the leaper not below the ground at ${time} ms`).toBeLessThan(0.5);
    expect(legsOn, `each leg's top in the body at ${time} ms`).toEqual([true, true]);
    expect(tailOn, `the tail on its root at ${time} ms`).toBeLessThan(0.05);
    expect(tailInBody, `the tail's root in the body at ${time} ms`).toBe(true);
    expect(outOfBox(moment), `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  const grounds = moments.map(({ ground }) => ground);
  expect(Math.max(...grounds) - Math.min(...grounds), "the ground line stays where it is").toBeLessThan(0.5);
  const hopping = moments.filter(({ hop }) => hop > 0.5);
  const share = hopping.filter(down).length / hopping.length;
  expect(share, "its feet are down about half of the time").toBeGreaterThan(0.4);
  expect(share, "its feet are down about half of the time").toBeLessThan(0.6);
  const lifts = hopping.map(({ feet, ground }) => ground - feet[0].y);
  expect(Math.max(...lifts), "it hops up off the ground, in px").toBeGreaterThan(10);
  await close();
});

// The ball's bounce, read every 4 ms for 1.2 s after the dunk, where the kangaroo hops on the screen: at 4 ms a moment,
// the ball is never more than about 0.7 px off its lowest point in a bounce.
test("the ball goes down to touch the floor once in each hop while the kangaroo's feet are down, never goes below it, and rides under the paw while the kangaroo is in the air", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .gdh-hop").first()).toBeAttached({ timeout: 15_000 });
  const moments = await kangarooAt(
    page,
    Array.from({ length: 301 }, (_, nth) => 5600 + nth * 4),
  );
  for (const { time, going, hop } of moments) expect({ going, hop }, `the pass is on, and it hops, at ${time} ms`).toEqual({ going: true, hop: 1 });
  // Runs of moments with the feet down, and in the air.
  const runs: { down: boolean; moments: Moment[] }[] = [];
  for (const moment of moments) {
    const now = down(moment);
    if (runs.at(-1)?.down === now) runs.at(-1)?.moments.push(moment);
    else runs.push({ down: now, moments: [moment] });
  }
  const whole = runs.slice(1, -1);
  expect(whole.filter(({ down }) => down).length, "it hops more than twice").toBeGreaterThan(2);
  for (const { down: feetDown, moments: run } of whole) {
    const from = run[0].time;
    for (const { time, ball, ground } of run) expect(ball - ground, `the ball not below the floor at ${time} ms`).toBeLessThan(0.5);
    if (feetDown) {
      const lowest = Math.max(...run.map(({ ball }) => ball));
      expect(Math.abs(lowest - run[0].ground), `the ball touches the floor in the hop from ${from} ms`).toBeLessThan(1);
    } else for (const { time, ballGap } of run) expect(Math.abs(ballGap), `the ball under the paw at ${time} ms`).toBeLessThan(0.3);
  }
  await close();
});

// A foot that is down stays where it is on the ground until it lifts: each run of moments in which a foot is down
// (less than 0.25 px from the ground line) keeps it within 1.5 px on the page. The page's pass takes 9 s on every screen,
// so the kangaroo hops faster on a wider one.
const plantedRuns = (moments: Moment[]) =>
  moments[0].feet.map((_, nth) => {
    const runs: { time: number; x: number }[][] = [];
    let run: { time: number; x: number }[] = [];
    for (const { time, feet, ground } of moments) {
      if (ground - feet[nth].y < 0.25) run.push({ time, x: feet[nth].x });
      else if (run.length) {
        runs.push(run);
        run = [];
      }
    }
    if (run.length) runs.push(run);
    return runs
      .filter((one) => one.length >= 2)
      .map((one) => ({ from: one[0].time, to: one[one.length - 1].time, slides: Math.max(...one.map(({ x }) => x)) - Math.min(...one.map(({ x }) => x)) }));
  });

for (const width of [320, 390, 1280]) {
  test(`${width} wide, as the kangaroo hops across the bottom, a foot that is down stays put on the ground: it does not skate`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gdh-hop").first()).toBeAttached({ timeout: 15_000 });
    // After the dunk, where the kangaroo hops on the screen: 0.8 s, a moment each 10 ms.
    const moments = await kangarooAt(
      page,
      Array.from({ length: 81 }, (_, nth) => 5600 + nth * 10),
    );
    for (const { time, going, hop } of moments) expect({ going, hop }, `the pass is on, and it hops, at ${time} ms`).toEqual({ going: true, hop: 1 });
    expect(moments[80].box.left - moments[0].box.left, "the kangaroo moves across").toBeGreaterThan(width / 20);
    for (const [nth, runs] of plantedRuns(moments).entries()) {
      expect(runs.length, `foot ${nth} is put down`).toBeGreaterThan(0);
      for (const { from, to, slides } of runs) expect(slides, `${width} wide, foot ${nth}, down from ${from} to ${to} ms: how far it slides, in px`).toBeLessThan(1.5);
    }
    await close();
  });
}

// The dunk, read every 20 ms of the pass. A first-time viewer has time to see it at every width: the kangaroo is in the
// air for half a second or more, and hangs at the top; then the ball goes down hard to the floor while it is still in
// the air, and it lands on its feet.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, once in each pass, in the middle of the screen, the kangaroo dunks: it leaps up with the ball in both paws, hangs at the top, slams the ball down to the floor with speed lines while still in the air, and lands with its feet on the ground line`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gdh-hop").first()).toBeAttached({ timeout: 15_000 });
    const moments = await kangarooAt(
      page,
      Array.from({ length: 451 }, (_, nth) => Math.min(nth * 20, 8999)),
      1,
    );
    const leaping = moments.filter(({ leap }) => leap > 0.5);
    expect(leaping.length, "it leaps a while").toBeGreaterThan(3);
    const runs = leaping.filter(({ time }, nth) => nth === 0 || time - leaping[nth - 1].time > 30).length;
    expect(runs, "it leaps once in the pass").toBe(1);
    const [first, last] = [leaping[0], leaping[leaping.length - 1]];
    expect(last.time + 20 - first.time, "it is in the air half a second or more, in ms").toBeGreaterThanOrEqual(500);
    for (const moment of leaping) {
      const { time, box, leapLow, ground } = moment;
      expect(box.left >= 0 && box.right <= width, `the kangaroo is on the screen at ${time} ms`).toBe(true);
      expect(Math.abs((box.left + box.right) / 2 - width / 2), `near the middle of the screen at ${time} ms`).toBeLessThan(box.right - box.left);
      expect(leapLow - ground, `the leaper not below the ground at ${time} ms`).toBeLessThan(0.5);
      expect(outOfBox(moment), `the leaper inside its box at ${time} ms`).toBeLessThanOrEqual(0);
    }
    const ups = leaping.map(({ leapLow, ground }) => ground - leapLow);
    const highest = Math.max(...ups);
    expect(highest, "it leaps high, in px").toBeGreaterThan(width > 1000 ? 16 : 11);
    const top = leaping.filter((_, nth) => ups[nth] > highest - 1);
    expect(top[top.length - 1].time - top[0].time, "it hangs at the top, in ms").toBeGreaterThanOrEqual(150);
    // It goes up with the ball held high in both paws, and holds it at the top.
    const holding = leaping.filter(({ held }) => held > 0.5);
    expect(holding[0], "it leaves the ground with the ball in its paws").toBe(first);
    expect(holding[holding.length - 1].time, "it holds the ball at the top").toBeGreaterThanOrEqual(top[0].time);
    for (const { time, leapHold } of holding) for (const [nth, off] of leapHold.entries()) expect(off, `paw ${nth} on the ball at ${time} ms`).toBeLessThan(1);
    // Then it slams the ball down: the ball hits the floor soon after its paws let go, while the kangaroo is still up.
    const letGo = holding[holding.length - 1].time;
    const thrown = leaping.filter(({ time }) => time > letGo);
    for (const { time, held, dribbled } of thrown) expect({ held, dribbled }, `one ball, out of its paws, at ${time} ms`).toEqual({ held: 0, dribbled: 1 });
    const hit = thrown.find(({ ball, ground }) => Math.abs(ball - ground) < 1) as Moment;
    expect(hit, "the ball hits the floor before the kangaroo lands").toBeDefined();
    expect(hit.time - letGo, "from its paws to the floor, in ms").toBeLessThan(250);
    expect(hit.ground - hit.leapLow, "the kangaroo is still up as the ball hits the floor, in px").toBeGreaterThan(3);
    for (const { time, ball, ground } of thrown) expect(ball - ground, `the ball not below the floor at ${time} ms`).toBeLessThan(0.5);
    // Speed lines follow the ball down, and lines burst on the floor as it hits.
    const lined = moments.filter(({ lines }) => lines > 0.5);
    expect(lined.length, "the speed lines show").toBeGreaterThan(0);
    for (const { time } of lined) expect(time > letGo && time <= hit.time, `the speed lines show at ${time} ms, only as the ball goes down`).toBe(true);
    const burst = moments.filter(({ thud }) => thud > 0.5);
    expect(burst.length, "the floor's burst shows").toBeGreaterThan(0);
    for (const { time } of burst) expect(time >= hit.time && time < last.time, `the burst shows at ${time} ms, once the ball hits`).toBe(true);
    // It lands on its feet, and they stay put.
    const after = moments.filter(({ time }) => time > last.time && time <= last.time + 400);
    expect(down(after[0]), `its feet on the ground line as it lands, at ${after[0].time} ms`).toBe(true);
    for (const [nth, [planted]] of plantedRuns(after).entries())
      expect(planted.slides, `foot ${nth}, down as it lands: how far it slides, in px`).toBeLessThan(1.5);
    for (const at of [moments[0], moments[moments.length - 1]]) expect(at.hop, "it hops at the start and the end of the pass").toBe(1);
    await close();
  });
}

// In the opening flight the kangaroo crosses the clouds in 2.4 s: three or four times as fast as at the bottom. Hops
// there would flutter, so it makes one long leap across, the ball held up for the dunk: it rises as it comes in toward
// the middle of the screen and comes down as it goes out.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, in the opening flight, the kangaroo makes one long leap across the clouds, the ball up in both paws, never below its ground line`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width, true);
    const mascot = page.locator(".flight-mascot");
    await expect(mascot).toHaveClass(/rolls/);
    await page.waitForFunction(() => document.querySelector(".voyage")?.classList.contains("in-clouds"), null, { timeout: 20_000 });
    const moments = await mascot.evaluate(async (crossing, GROUND) => {
      const { shows, outline, onPage, frames } = window as unknown as Kit;
      const drawing = crossing.querySelector(".mascot-art") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const moves = [...crossing.getAnimations(), ...drawing.getAnimations({ subtree: true })].map((move) => ({ move, from: Number(move.currentTime) }));
      const [hop, leap] = [".gdh-hop", ".gdh-leap"].map((name) => drawing.querySelector(name) as SVGGElement);
      const found = [];
      for (let nth = 0; nth <= 60; nth++) {
        for (const { move, from } of moves) move.currentTime = from + nth * 40;
        await frames(2);
        const box = drawing.getBoundingClientRect();
        found.push({
          hop: shows(hop, drawing),
          leap: shows(leap, drawing),
          lowest: onPage(drawing, 0, outline(drawing, leap, false).bottom).y,
          ground: onPage(drawing, 0, GROUND).rest.y,
          drawn: outline(drawing, drawing),
          middle: (box.left + box.right) / 2,
          seen: Number(getComputedStyle(crossing).opacity),
        });
      }
      return found;
    }, GROUND);
    expect(moments[60].middle - moments[0].middle, "the kangaroo crosses").toBeGreaterThan(width / 4);
    for (const [nth, { hop, leap, lowest, ground, drawn }] of moments.entries()) {
      expect({ hop, leap }, `it leaps, and does not hop, at moment ${nth}`).toEqual({ hop: 0, leap: 1 });
      expect(lowest - ground, `not below its ground line at moment ${nth}`).toBeLessThan(0.5);
      expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside its box at moment ${nth}`).toBeLessThanOrEqual(0);
    }
    // Before its crossing starts, and after it ends, the page shows none of it: its pose then is not judged.
    const ups = moments.filter(({ seen }) => seen > 0.05).map(({ lowest, ground, middle }) => ({ up: ground - lowest, middle }));
    const top = ups.reduce((most, one) => (one.up > most.up ? one : most));
    expect(top.up, "it rises over the clouds, in px").toBeGreaterThan(8);
    expect(Math.abs(top.middle - width / 2), "highest near the middle of the screen").toBeLessThan(width / 4);
    const edges = ups.filter(({ middle }) => middle < width * 0.15 || middle > width * 0.85);
    expect(edges.length, "it is seen near an edge of the screen").toBeGreaterThan(0);
    for (const { up, middle } of edges) expect(up, `lower near the edge of the screen than in the middle, at ${middle.toFixed(0)} px`).toBeLessThan(top.up / 2);
    await close();
  });
}

// With less motion the page shows no crosser at all (styles.css), so nothing of it is measured on the screen: its own
// parts are read from its styles.
test("with less motion, the kangaroo keeps still: its legs, its tail, and its ball are not moved, and the leaper does not show, even when a pass is asked for", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await page.locator(".strutter").evaluate((walker) => ({
    hop: getComputedStyle(walker.querySelector(".gdh-hop") as Element).opacity,
    leap: getComputedStyle(walker.querySelector(".gdh-leap") as Element).opacity,
    parts: [...walker.querySelectorAll(".gdh-step, .gdh-tail, .gdh-dribble, .gdh-hop, .gdh-leap")].map((part) => part.getAttribute("transform")),
    moves: walker.getAnimations({ subtree: true }).length,
  }));
  expect(still).toEqual({ hop: "1", leap: "0", parts: Array(7).fill(null), moves: 0 });
  await close();
});

// The joey peeks out of the pouch: the pouch's front is painted over its chin, and its face is on top.
test("the joey peeks out of the kangaroo's pouch: its face shows, and the pouch is in front of its chin", async ({ page }) => {
  const art = execFileSync(
    "bun",
    ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { littleKangaroo } from "./src/themes/game-day-basketball/art"; process.stdout.write(renderToStaticMarkup(littleKangaroo))'],
    { encoding: "utf8" },
  );
  await page.setContent(`<svg viewBox="0 0 64 64" width="320" height="320">${art}</svg>`);
  const found = await page.evaluate(() => {
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const head = drawing.querySelector(".gdh-joey-head") as SVGCircleElement;
    const [x, y, rad] = [head.cx.baseVal.value, head.cy.baseVal.value, head.r.baseVal.value];
    const top = (px: number, py: number) => {
      const at = new DOMPoint(px, py).matrixTransform(drawing.getScreenCTM() as DOMMatrix);
      return document.elementFromPoint(at.x, at.y)?.getAttribute("class") ?? "nothing";
    };
    return { face: top(x - rad * 0.5, y - rad * 0.4), chin: top(x, y + rad * 0.9) };
  });
  expect(found).toEqual({ face: "gdh-joey-head", chin: "gdh-pouch" });
});

// The corner, with its moves held at `share` of its 6 s turn (`null`: as the page shows it now), in its own units. The
// corner's own entry and sway are held still, so only its drawing moves.
// - `ball`: how much of the shot ball shows, and its middle and radius; `rim`: the two ends of the rim and its height;
//   `floor`: the floor's top; `net`: how far the net is stretched down (1 at rest); `lines`: how much of the swish lines
//   beside the net shows.
const cornerAt = (page: Page, shares: (number | null)[]) =>
  page.evaluate((shares) => {
    const { into, shows, outline } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => corner.querySelector(name) as T;
    const [shot, ball, net, rim, floor] = [one(".gdh-shot"), one<SVGCircleElement>(".gdh-shot-ball .gdh-hide"), one(".gdh-net"), one<SVGPathElement>(".gdh-rim-front"), one<SVGRectElement>("rect")];
    const ends = ((rim.getAttribute("d") ?? "").match(/-?[\d.]+/g) ?? []).map(Number);
    const perUnit = corner.getBoundingClientRect().width / corner.viewBox.baseVal.width;
    return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 6000 * share;
        }
      const middle = new DOMPoint(ball.cx.baseVal.value, ball.cy.baseVal.value).matrixTransform(into(corner, ball));
      return {
        share,
        moves: moves.length,
        shows: shows(shot, corner),
        lines: shows(one(".gdh-lines"), corner),
        ball: { x: middle.x, y: middle.y, r: ball.r.baseVal.value },
        rim: { left: ends[0], right: ends[ends.length - 2], y: ends[1] },
        floor: floor.y.baseVal.value,
        net: into(corner, net).d,
        perUnit,
        netSize: (({ left, right }) => (right - left) * perUnit)(outline(corner, net, true, 20)),
        box: outline(corner, corner, true, 30),
      };
    });
  }, shares);

// What the corner paints on top at the point (x, y) of its drawing, with its moves held at `share` of its turn: the
// class of the first shape from the top that can be seen there. The corner takes no pointer, so here it does.
const onTopAt = (page: Page, share: number, x: number, y: number) =>
  page.evaluate(
    ({ share, x, y }) => {
      const { shows } = window as unknown as Kit;
      const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
      corner.style.animation = "none";
      corner.style.pointerEvents = "auto";
      for (const move of corner.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = 6000 * share;
      }
      const at = new DOMPoint(x, y).matrixTransform(corner.getScreenCTM() as DOMMatrix);
      const first = document.elementsFromPoint(at.x, at.y).find((shape) => shape !== corner && corner.contains(shape) && shows(shape, corner) > 0.02);
      return first?.getAttribute("class") ?? first?.tagName ?? "nothing";
    },
    { share, x, y },
  );

// What the corner paints on top at a point of the net's white lines that lies over the shot ball, with its moves held at
// `share` of its turn: a net in front of the ball shows its line there.
const netOverBall = (page: Page, share: number) =>
  page.evaluate((share) => {
    const { into, shows } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    corner.style.pointerEvents = "auto";
    for (const move of corner.getAnimations({ subtree: true })) {
      move.pause();
      move.currentTime = 6000 * share;
    }
    const line = corner.querySelector(".gdh-net-line") as SVGPathElement;
    const ball = corner.querySelector(".gdh-shot-ball .gdh-hide") as SVGCircleElement;
    const middle = new DOMPoint(ball.cx.baseVal.value, ball.cy.baseVal.value).matrixTransform(into(corner, ball));
    const length = line.getTotalLength();
    for (let step = 0; step <= 400; step++) {
      const point = line.getPointAtLength((length * step) / 400).matrixTransform(into(corner, line));
      if (Math.hypot(point.x - middle.x, point.y - middle.y) > ball.r.baseVal.value - 1.5) continue;
      const at = point.matrixTransform(corner.getScreenCTM() as DOMMatrix);
      const first = document.elementsFromPoint(at.x, at.y).find((shape) => shape !== corner && corner.contains(shape) && shows(shape, corner) > 0.02);
      return first?.getAttribute("class") ?? first?.tagName ?? "nothing";
    }
    return "no line over the ball";
  }, share);

test("with less motion, the corner keeps still: no ball is shot, and the net hangs at rest", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const [still] = await cornerAt(page, [null]);
  expect(still.moves).toBe(0);
  expect(still.shows, "no ball shows").toBe(0);
  expect(still.net, "the net at rest").toBeCloseTo(1, 5);
  await close();
});

test("once a turn, a ball arcs in from the left and drops through the rim, between its ends; the net swishes only once the ball is in it; the ball bounces on the floor and never goes into it; all inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 301 }, (_, nth) => nth / 300),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { share, box } of moments)
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share}`).toBeLessThanOrEqual(0.05);
  const seen = moments.filter(({ shows }) => shows > 0.5);
  const runs = seen.filter(({ share }, nth) => nth === 0 || share - seen[nth - 1].share > 0.01).length;
  expect(runs, "one shot a turn").toBe(1);
  const first = seen[0];
  expect(first.ball.x, "it comes in from the left").toBeLessThan(first.rim.left);
  const top = seen.reduce((most, at) => (at.ball.y < most.ball.y ? at : most));
  expect(top.ball.y, "it arcs up over the rim").toBeLessThan(first.rim.y - 10);
  // Where it goes down past the rim's height, its middle is between the rim's ends, with room for the ball.
  const through = seen.find(({ ball, rim, share }) => share > top.share && ball.y >= rim.y) as (typeof seen)[number];
  expect(through.ball.x - through.ball.r, "through the rim, clear of its left end").toBeGreaterThan(through.rim.left - 0.5);
  expect(through.ball.x + through.ball.r, "through the rim, clear of its right end").toBeLessThan(through.rim.right + 0.5);
  for (const { share, ball, floor } of seen) expect(ball.y + ball.r, `not into the floor at ${share}`).toBeLessThanOrEqual(floor + 0.05);
  const lands = seen.filter(({ ball, floor }) => Math.abs(ball.y + ball.r - floor) < 0.3);
  const bounces = lands.filter(({ share }, nth) => nth === 0 || share - lands[nth - 1].share > 0.01).length;
  expect(bounces, "it lands on the floor, bounces, and lands again").toBe(2);
  const swished = moments.filter(({ net }) => Math.abs(net - 1) > 0.02);
  expect(swished.length, "the net swishes").toBeGreaterThan(3);
  expect(Math.max(...swished.map(({ net }) => net)), "the net stretches down").toBeGreaterThan(1.15);
  for (const { share } of swished) expect(share, "the net swishes once the ball is through the rim").toBeGreaterThanOrEqual(through.share - 0.01);
  const [start, end] = [moments[0], moments[moments.length - 1]];
  expect(end.shows).toBe(start.shows);
  expect(end.net).toBeCloseTo(start.net, 5);
  await close();
});

// The swish lines beside the net say that the ball went in: a person who sees them sees the ball in the net.
test("the swish lines beside the net show only once the ball has gone through the rim, and are gone before it lands on the floor", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 301 }, (_, nth) => nth / 300),
  );
  const seen = moments.filter(({ shows }) => shows > 0.5);
  const top = seen.reduce((most, at) => (at.ball.y < most.ball.y ? at : most));
  const through = seen.find(({ ball, rim, share }) => share > top.share && ball.y >= rim.y) as (typeof seen)[number];
  const lands = seen.find(({ ball, floor }) => Math.abs(ball.y + ball.r - floor) < 0.3) as (typeof seen)[number];
  const swish = moments.filter(({ lines }) => lines > 0.5);
  expect(swish.length, "the swish lines show").toBeGreaterThan(3);
  for (const { share } of swish)
    expect(
      share >= through.share - 0.01 && share < lands.share,
      `the swish lines show at ${share}: only from the ball going through the rim (${through.share}) to its landing (${lands.share})`,
    ).toBe(true);
  await close();
});

// The phone's corner is 58 px wide, so the ball and the net must be drawn large enough to see there, and a ball that
// goes through the hoop goes behind the net and the front of the rim.
for (const width of [320, 390]) {
  test(`${width} wide, the shot ball and the net are large enough to see in the corner, the ball shows over the backboard, and it goes through the hoop behind the net`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    const moments = await cornerAt(
      page,
      Array.from({ length: 121 }, (_, nth) => nth / 120),
    );
    const seen = moments.filter(({ shows }) => shows > 0.98);
    expect(seen[0].ball.r * 2 * seen[0].perUnit, "the ball across, in px").toBeGreaterThan(9);
    expect(seen[0].netSize, "the net across, in px").toBeGreaterThan(15);
    const top = seen.reduce((most, at) => (at.ball.y < most.ball.y ? at : most));
    expect(await onTopAt(page, Number(top.share), top.ball.x, top.ball.y), "the ball at the top of its arc is on top").toMatch(/^gdh-(hide|seam)$/);
    const inNet = seen.find(({ ball, rim, share }) => share > top.share && ball.y > rim.y + 3 && ball.y < rim.y + 8) as (typeof seen)[number];
    expect(inNet, "the ball goes through the net").toBeTruthy();
    expect(await netOverBall(page, Number(inNet.share)), "the net is in front of the ball in it").toBe("gdh-net-line");
    await close();
  });
}

test("the giraffe beside Thank you keeps its ball on its horns as the ball wobbles, flicks an ear on its head, swishes its tail on its rump, blinks, and stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const art = execFileSync(
    "bun",
    ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { giraffeThanks } from "./src/themes/game-day-basketball/art"; process.stdout.write(renderToStaticMarkup(giraffeThanks))'],
    { encoding: "utf8" },
  );
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-giraffe" viewBox="0 0 64 64" width="128" height="128">${art}</svg>`);
  }, art);
  const moments = await page.locator("svg.the-giraffe").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, inside, outline, points } = window as unknown as Kit;
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const [ball, head, body, ear, blink, tail] = [
      one<SVGCircleElement>(".gdh-held-ball .gdh-hide"),
      one<SVGGeometryElement>(".gdh-giraffe-head"),
      one<SVGGeometryElement>(".gdh-giraffe-body"),
      one(".gdh-flick"),
      one(".gdh-blink"),
      one(".gdh-swish"),
    ];
    const horns = [...drawing.querySelectorAll<SVGCircleElement>(".gdh-horn")].map((horn) => ({ x: horn.cx.baseVal.value, y: horn.cy.baseVal.value, r: horn.r.baseVal.value }));
    const root = points(tail.querySelector("path") as SVGPathElement)[0];
    const earBase = (() => {
      const outline = points(ear.querySelector("path") as SVGPathElement);
      return [outline[0], outline[outline.length - 1]];
    })();
    const eyeMiddle = (() => {
      const eye = blink.querySelector("circle") as SVGCircleElement;
      return [eye.cx.baseVal.value, eye.cy.baseVal.value] as [number, number];
    })();
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    const turn = (part: SVGGraphicsElement) => (Math.atan2(into(drawing, part).b, into(drawing, part).a) * 180) / Math.PI;
    const moves = drawing.getAnimations({ subtree: true });
    return Array.from({ length: 177 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 25 * nth;
      }
      const middle = new DOMPoint(ball.cx.baseVal.value, ball.cy.baseVal.value).matrixTransform(into(drawing, ball));
      const rad = ball.r.baseVal.value;
      // How far each horn's knob is from the ball's edge: less than 0, it is in the ball.
      const off = horns.map(({ x, y, r }) => Math.hypot(x - middle.x, y - middle.y) - rad - r);
      return {
        time: 25 * nth,
        hornsOff: off,
        ballTurn: turn(ball),
        ballOnHead: inside(drawing, head, ball, ball.cx.baseVal.value, ball.cy.baseVal.value + rad),
        tailOn: slip(drawing, tail, parent(tail), ...root),
        tailTurn: turn(tail),
        earOnHead: earBase.map(([x, y]) => inside(drawing, head, ear, x, y)),
        earTurn: turn(ear),
        eyeInPlace: slip(drawing, blink, parent(blink), ...eyeMiddle),
        eyeOpen: into(drawing, blink).d,
        bodyHasTail: inside(drawing, body, tail, ...root),
        box: outline(drawing, drawing),
      };
    });
  });
  for (const { time, hornsOff, ballOnHead, tailOn, earOnHead, eyeInPlace, bodyHasTail, box } of moments) {
    expect(Math.min(...hornsOff), `the ball rests on a horn at ${time} ms`).toBeLessThan(0.3);
    for (const off of hornsOff) expect(off, `the ball not into a horn at ${time} ms`).toBeGreaterThan(-1.6);
    expect(ballOnHead, `the ball's foot not in its head at ${time} ms`).toBe(false);
    expect(tailOn, `the tail turns on its root at ${time} ms`).toBeLessThan(0.05);
    expect(bodyHasTail, `the tail's root on its rump at ${time} ms`).toBe(true);
    expect(earOnHead, `the ear on its head at ${time} ms`).toEqual([true, true]);
    expect(eyeInPlace, `the eye closes on its middle at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  const ballTurns = moments.map(({ ballTurn }) => ballTurn);
  expect(Math.max(...ballTurns) - Math.min(...ballTurns), "the ball wobbles").toBeGreaterThan(6);
  const tailTurns = moments.map(({ tailTurn }) => tailTurn);
  expect(Math.max(...tailTurns) - Math.min(...tailTurns), "the tail swishes").toBeGreaterThan(8);
  expect(Math.max(...moments.map(({ earTurn }) => Math.abs(earTurn))), "the ear flicks").toBeGreaterThan(8);
  expect(Math.min(...moments.map(({ eyeOpen }) => eyeOpen)), "it blinks").toBeLessThan(0.3);
  await close();
});

// The ball shows in front of the horns and the head: it rests on them, it does not sink in.
test("the giraffe's ball is painted in front of its horns", async ({ page }) => {
  const art = execFileSync(
    "bun",
    ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { giraffeThanks } from "./src/themes/game-day-basketball/art"; process.stdout.write(renderToStaticMarkup(giraffeThanks))'],
    { encoding: "utf8" },
  );
  await page.setContent(`<svg viewBox="0 0 64 64" width="320" height="320">${art}</svg>`);
  const onTop = await page.evaluate(() => {
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const ball = drawing.querySelector(".gdh-held-ball .gdh-hide") as SVGCircleElement;
    const [x, y, rad] = [ball.cx.baseVal.value, ball.cy.baseVal.value, ball.r.baseVal.value];
    const at = new DOMPoint(x + rad * 0.3, y + rad * 0.85).matrixTransform(drawing.getScreenCTM() as DOMMatrix);
    return document.elementFromPoint(at.x, at.y)?.getAttribute("class");
  });
  expect(onTop).toMatch(/^gdh-(hide|seam)$/);
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU AT", "TIP-OFF!"]],
  ["No", ["NEXT GAME,", "FOR SURE!"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the giraffe stands over a banner that says ${says.join(" ")}, each word inside the banner's dashed edge`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".gdh-banner")).toBeAttached();
    const { lines, edge, head, ball, art } = await drawing.evaluate((svg) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...svg.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        edge: box(svg.querySelector(".gdh-banner-edge") as Element),
        head: box(svg.querySelector(".gdh-giraffe-head") as Element),
        ball: box(svg.querySelector(".gdh-held-ball") as Element),
        art: box(svg),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(edge.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(edge.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(edge.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(edge.bottom);
    }
    expect(head.bottom, "the giraffe's face is above the banner").toBeLessThanOrEqual(edge.top);
    expect(ball.top, "its ball is inside the drawing").toBeGreaterThanOrEqual(art.top);
    await close();
  });
}

// What lies on a shape stays inside it: the seams of every basketball in its leather, off its dark edge.
test("every basketball's seams end inside the ball", async ({ page }) => {
  const drawings = JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        'import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/game-day-basketball/art"; const all = { bigBasketball: art.bigBasketball, smallBasketball: art.smallBasketball, small: art.small[0], trophy: art.trophy, giraffeThanks: art.giraffeThanks, littleKangaroo: art.littleKangaroo, hoop: art.hoop, theDunk: art.theDunk }; process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(all).map(([name, drawing]) => [name, renderToStaticMarkup(drawing)]))))',
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;
  await page.setContent(Object.entries(drawings).map(([name, art]) => `<svg data-name="${name}" viewBox="0 0 64 64" width="320" height="320">${art}</svg>`).join(""));
  const found = await page.evaluate(() => {
    const name = (element: Element) => (element.closest("svg") as SVGSVGElement).dataset.name;
    // Each point along a seam, and each point round it at its half width and half the ball's edge, in the ball's fill.
    // The seams are drawn in a group turned in the ball's own group, so each point is taken into the ball's units.
    return [...document.querySelectorAll<SVGPathElement>(".gdh-seam")].map((seam) => {
      const hide = seam.closest("g")?.parentElement?.querySelector(".gdh-hide") as SVGCircleElement;
      const toHide = (hide.getScreenCTM() as DOMMatrix).inverse().multiply(seam.getScreenCTM() as DOMMatrix);
      const reach = Number(seam.getAttribute("stroke-width")) / 2 + Number(hide.getAttribute("stroke-width")) / 2;
      const length = seam.getTotalLength();
      let out = 0;
      for (let step = 0; step <= 200; step++) {
        const { x, y } = seam.getPointAtLength((length * step) / 200);
        for (let way = 0; way < 16; way++) {
          const angle = (way * Math.PI) / 8;
          const point = new DOMPoint(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach).matrixTransform(toHide);
          if (!hide.isPointInFill(point)) out++;
        }
      }
      return { what: `${name(seam)}: a basketball's seams`, out };
    });
  });
  expect(found.map(({ what }) => what).sort()).toEqual(
    ["bigBasketball", "giraffeThanks", "hoop", "littleKangaroo", "small", "smallBasketball", "theDunk", "trophy"].map((name) => `${name}: a basketball's seams`),
  );
  for (const { what, out } of found) expect(out, `${what}: points outside`).toBe(0);
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await expect(page.locator(".leaf svg.sprite")).not.toHaveCount(0);
  const outside = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    (drawings as SVGSVGElement[]).flatMap((drawing, nth) => {
      const { outline } = window as unknown as Kit;
      return [0, 0.25, 0.5, 0.75].flatMap((share) => {
        for (const move of drawing.getAnimations({ subtree: true })) {
          move.pause();
          move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
        }
        const { width, height } = drawing.viewBox.baseVal;
        const { left, top, right, bottom } = outline(drawing, drawing);
        const by = Math.max(-left, -top, right - width, bottom - height);
        return by > 0.05 ? [{ nth, share, by: Number(by.toFixed(2)) }] : [];
      });
    }),
  );
  expect(outside).toEqual([]);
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
        const sign = document.querySelector("svg.pumpkin") as SVGSVGElement;
        sign.style.animation = "none";
        const corner = sign.getBoundingClientRect();
        sign.style.animation = "";
        const card = (document.querySelector(".card") as Element).getBoundingClientRect();
        const fall = leaf.getAnimations().find((one) => (one as CSSAnimation).animationName === "drift") as Animation;
        const { delay = 0, duration } = fall.effect?.getComputedTiming() ?? {};
        const length = Number(duration);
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
    expect(edges.map(({ says }) => says)).toEqual(["Nothing but net!"]);
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

test("in the email picture, each move turns about the point the drawing has for it: the kangaroo about its toes, the arm on its shoulder, the net on its rim, and the tail on its root; every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "game-day-basketball");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/game-day-basketball.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual(["gdh-pic-roo", "gdh-pic-arm", "gdh-pic-net", "gdh-pic-tail"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate((moves) => {
    const { points, outline } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    // The point the drawing itself has for each move, as drawn: the bottom of the near foot's toe, where the arm's line
    // starts (its shoulder), the middle of the rim's line, and where the tail's outline starts (its root).
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const foot = one<SVGPathElement>(".gdh-pic-roo .gdh-leap-foot");
    const toe = foot.getBBox();
    const net = points(one(".gdh-pic-net").querySelector("path") as SVGPathElement);
    const joints: Record<string, [number, number]> = {
      "gdh-pic-roo": [toe.x + toe.width / 2, toe.y + toe.height],
      "gdh-pic-arm": points(one(".gdh-pic-arm").querySelector("path") as SVGPathElement)[0],
      "gdh-pic-net": [(net[0][0] + net[3][0]) / 2, net[0][1]],
      "gdh-pic-tail": points(one(".gdh-pic-tail").querySelector("path") as SVGPathElement)[0],
    };
    return moves.flatMap((move) =>
      move.poses.map((pose) => {
        const part = drawing.querySelector(`.${move.part}`) as SVGGraphicsElement;
        part.style.transformBox = "view-box";
        part.style.transformOrigin = move.origin ?? "";
        part.style.transform = pose.transform ?? "none";
        const box = outline(drawing, part);
        const [ox, oy] = (move.origin ?? "0px 0px").split(" ").map(Number.parseFloat);
        const [jx, jy] = joints[move.part as string];
        part.style.transform = "";
        return {
          part: move.part,
          pose: pose.transform,
          out: Math.max(-box.left, box.right - 64, -box.top, box.bottom - 64),
          originOff: Math.hypot(ox - jx, oy - jy),
        };
      }),
    );
  }, card?.motion.moves.filter(({ part }) => part) ?? []);
  for (const { part, pose, out, originOff } of found) {
    expect(out, `${part} inside the picture at ${pose}`).toBeLessThanOrEqual(0.5);
    expect(originOff, `${part} turns about the drawing's own point`).toBeLessThan(0.05);
  }
});

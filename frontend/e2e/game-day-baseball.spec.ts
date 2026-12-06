import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { ownSizeOnly } from "./own-size";

// Game day, baseball: a raccoon in a ball cap runs across, a foot always on the ground, and once a pass it slides feet
// first in a cloud of dust and runs on; in the opening flight it slides the whole way across the clouds. In the corner,
// three mice on the bleachers do the wave, and a kernel pops out of the popcorn. Beside "Thank you", a squirrel in a
// catcher's mask holds up its mitt and tosses the ball up out of it, and after a reply it sits behind a ticket that says
// what the reply means.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'game-day-baseball'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
});

// The ground the raccoon stands and slides on, in its drawing's units, and its drawing's box.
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
  const into = (drawing: SVGGraphicsElement, part: SVGGraphicsElement) =>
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
  into: (drawing: SVGGraphicsElement, part: SVGGraphicsElement) => DOMMatrix;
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
    await expect(page.locator("svg.pumpkin .gdb-riser")).toBeAttached();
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

// The raccoon at each of `times` (ms) of the pass, with every move of the page held there, and `count` frames (2 by
// default) for the drawing to set its legs and arms by where the raccoon is.
// - `going`: whether the pass is still on. The page ends it by its own clock, which these held moves do not hold.
// - `run`, `slide`: how much of the runner and of the slider shows.
// - `feet`: in pixels on the page, where the bottom of each of the runner's feet is (x and y), with every move on it;
//   `ground`: where the ground line is on the page, from the drawing's own ground, with none of the drawing's own moves.
// - `lowest`: in pixels on the page, the lowest point of the slider's own shapes, with no line's stroke.
// In the drawing's units:
// - `legsOn`: whether each leg's top is in the body; `armsOn`: how far each arm's shoulder has come off the body;
//   `tailOn`: how far the tail's root has come off the body.
// - `drawn`: where the raccoon's ink reaches; `box`: where its drawing is on the screen.
const raccoonAt = (page: Page, times: number[], count = 2) =>
  page.evaluate(
    async ({ times, count, GROUND }) => {
      const { into, shows, slip, inside, outline, points, onPage, holdTheWalk } = window as unknown as Kit & HeldWalk;
      const walker = document.querySelector(".strutter") as HTMLElement;
      const raccoon = walker.querySelector("svg") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const one = <T extends SVGGraphicsElement>(name: string) => raccoon.querySelector(name) as T;
      const [run, slide, slider, body, tail] = [one(".gdb-run"), one(".gdb-slide"), one(".gdb-slider"), one<SVGGeometryElement>(".gdb-body"), one(".gdb-tail")];
      const feet = [...raccoon.querySelectorAll<SVGEllipseElement>(".gdb-foot")].map((foot) => ({
        foot,
        x: foot.cx.baseVal.value,
        y: foot.cy.baseVal.value + foot.ry.baseVal.value,
      }));
      const legs = [...raccoon.querySelectorAll<SVGGElement>(".gdb-step")].map((leg) => {
        const top = leg.querySelector("rect") as SVGRectElement;
        const [x, y, width, round] = [top.x.baseVal.value, top.y.baseVal.value, top.width.baseVal.value, top.rx.baseVal.value];
        return { leg, corners: [[x + round, y], [x + width - round, y]] };
      });
      const arms = [...raccoon.querySelectorAll<SVGGElement>(".gdb-swing")].map((arm) => ({
        arm,
        shoulder: points(arm.querySelector("path") as SVGPathElement)[0],
      }));
      const tailRoot = points(tail.querySelector("path:last-of-type") as SVGPathElement)[0];
      const found = [];
      for (const time of times) {
        await holdTheWalk(time, count);
        const drawn = outline(raccoon, raccoon);
        const low = outline(raccoon, slider, false).bottom;
        const box = raccoon.getBoundingClientRect();
        found.push({
          time,
          going: walker.classList.contains("go"),
          run: shows(run, raccoon),
          slide: shows(slide, raccoon),
          feet: feet.map(({ foot, x, y }) => {
            const { x: px, y: py } = new DOMPoint(x, y).matrixTransform(into(raccoon, foot));
            const { x: left, y: top } = onPage(raccoon, px, py);
            return { x: left, y: top };
          }),
          ground: onPage(raccoon, 0, GROUND).rest.y,
          lowest: onPage(raccoon, 0, low).y,
          legsOn: legs.flatMap(({ leg, corners }) => corners.map(([x, y]) => inside(raccoon, body, leg, x, y))),
          armsOn: arms.map(({ arm, shoulder }) => inside(raccoon, body, arm, ...shoulder)),
          tailOn: slip(raccoon, tail, tail.parentElement as unknown as SVGGraphicsElement, ...tailRoot),
          tailInBody: inside(raccoon, body, tail, ...tailRoot),
          drawn,
          box: { left: box.left, right: box.right },
        });
      }
      return found;
    },
    { times, count, GROUND },
  );

test("as the raccoon runs, a foot is always on the ground line and none goes below it, and as it slides it slides on the ground line; it does not rock, its legs stay under its body, its arms on its shoulders and its tail on its rump, one of the two shows at a time, and all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .gdb-run")).toBeAttached({ timeout: 15_000 });
  const moments = await raccoonAt(
    page,
    Array.from({ length: 226 }, (_, nth) => Math.min(nth * 40, 8999)),
  );
  for (const { time, run, slide, feet, ground, lowest, legsOn, armsOn, tailOn, tailInBody, drawn } of moments) {
    expect(run + slide, `one of the runner and the slider shows at ${time} ms`).toBeCloseTo(1, 2);
    if (run > 0.5) {
      expect(Math.abs(Math.max(...feet.map(({ y }) => y)) - ground), `a foot on the ground line at ${time} ms`).toBeLessThan(0.5);
      for (const [nth, foot] of feet.entries()) expect(foot.y - ground, `foot ${nth} not below the ground at ${time} ms`).toBeLessThan(0.5);
    } else expect(Math.abs(lowest - ground), `the slide on the ground line at ${time} ms`).toBeLessThan(0.5);
    expect(legsOn, `each leg's top in the body at ${time} ms`).toEqual(legsOn.map(() => true));
    expect(armsOn, `each arm's shoulder in the body at ${time} ms`).toEqual([true, true]);
    expect(tailOn, `the tail on its root at ${time} ms`).toBeLessThan(0.05);
    expect(tailInBody, `the tail's root in the body at ${time} ms`).toBe(true);
    expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  const grounds = moments.map(({ ground }) => ground);
  expect(Math.max(...grounds) - Math.min(...grounds), "the ground line stays where it is").toBeLessThan(0.5);
  // It runs: each foot lifts off the ground and comes down again.
  const running = moments.filter(({ run }) => run > 0.5);
  for (const nth of running[0].feet.keys()) {
    const lifts = running.map(({ feet, ground }) => ground - feet[nth].y);
    expect(Math.max(...lifts), `foot ${nth} lifts`).toBeGreaterThan(3);
    expect(Math.min(...lifts), `foot ${nth} comes down`).toBeLessThan(0.5);
  }
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, once in each pass, with the pass, the raccoon slides in a cloud of dust and runs on, while it is on the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gdb-run")).toBeAttached({ timeout: 15_000 });
    const starts = await page.evaluate(async () => {
      const walker = document.querySelector(".strutter") as HTMLElement;
      const strut = walker.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as Animation;
      const own = (walker.querySelector("svg") as SVGSVGElement)
        .getAnimations({ subtree: true })
        .filter((move) => ["gdb-run", "gdb-slide", "gdb-dust", "gdb-dust-2"].includes((move as CSSAnimation).animationName));
      await Promise.all([strut, ...own].map((move) => move.ready));
      return own.map((move) => Math.abs(Number(move.startTime) - Number(strut.startTime)));
    });
    expect(starts.length, "the slide and its dust run").toBeGreaterThanOrEqual(4);
    for (const start of starts) expect(start, "each starts with the pass").toBeLessThan(1);
    const moments = await raccoonAt(
      page,
      Array.from({ length: 181 }, (_, nth) => Math.min(nth * 50, 8999)),
      0,
    );
    const dust = await page.locator(".strutter svg").evaluate(async (raccoon: SVGSVGElement) => {
      const { shows, outline } = window as unknown as Kit;
      const moves = [...(raccoon.closest(".strutter") as HTMLElement).getAnimations(), ...raccoon.getAnimations({ subtree: true })];
      return Array.from({ length: 181 }, (_, nth) => {
        for (const move of moves) move.currentTime = Math.min(nth * 50, 8999);
        const puffs = [...raccoon.querySelectorAll(".gdb-dust")];
        return { up: Math.max(...puffs.map((puff) => shows(puff, raccoon))), drawn: outline(raccoon, raccoon) };
      });
    });
    const sliding = moments.filter(({ slide }) => slide > 0.5);
    expect(sliding.length, "it slides a while").toBeGreaterThan(10);
    const runs = sliding.filter(({ time }, nth) => nth === 0 || time - sliding[nth - 1].time > 60).length;
    expect(runs, "it slides once in the pass").toBe(1);
    for (const { time, box } of sliding) expect(box.left >= 0 && box.right <= width, `the raccoon is on the screen at ${time} ms`).toBe(true);
    const puffed = dust.map(({ up }, nth) => ({ up, time: moments[nth].time })).filter(({ up }) => up > 0.5);
    expect(puffed.length, "the dust flies up").toBeGreaterThan(5);
    for (const { time } of puffed) expect(moments.find((at) => at.time === time)?.slide, `the dust flies only round the slide, at ${time} ms`).toBeGreaterThan(0.5);
    for (const [nth, { drawn }] of dust.entries())
      expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `the dust inside the box at ${moments[nth].time} ms`).toBeLessThanOrEqual(0);
    for (const at of [moments[0], moments[moments.length - 1]]) expect(at.run, "it runs at the start and the end of the pass").toBe(1);
    await close();
  });
}

// The dust flies up off the infield: at each moment of the slide, each puff that shows sits on the ground line, or on
// a puff that does (the two overlap), and none goes below the ground line. All in pixels on the page.
test("as the raccoon slides, each puff of dust sits on the ground line or on a puff that does, and none goes below it, while it flies up and settles", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 390);
  await expect(page.locator(".strutter.go .gdb-run")).toBeAttached({ timeout: 15_000 });
  const moments = await page.evaluate(
    async ({ GROUND }) => {
      const { into, shows, onPage } = window as unknown as Kit;
      const walker = document.querySelector(".strutter") as HTMLElement;
      const raccoon = walker.querySelector("svg") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const moves = [...walker.getAnimations(), ...raccoon.getAnimations({ subtree: true })];
      const puffs = [...raccoon.querySelectorAll<SVGCircleElement>(".gdb-dust circle")];
      return Array.from({ length: 37 }, (_, nth) => {
        const time = 3700 + nth * 50;
        for (const move of moves) move.currentTime = time;
        const ground = onPage(raccoon, 0, GROUND).rest.y;
        const shown = puffs
          .filter((puff) => shows(puff, raccoon) > 0.02)
          .map((puff) => {
            const matrix = into(raccoon, puff);
            const [cx, cy, radius] = [puff.cx.baseVal.value, puff.cy.baseVal.value, puff.r.baseVal.value];
            const middle = new DOMPoint(cx, cy).matrixTransform(matrix);
            const foot = new DOMPoint(cx, cy + radius).matrixTransform(matrix);
            const [m, f] = [onPage(raccoon, middle.x, middle.y), onPage(raccoon, foot.x, foot.y)];
            return { middle: { x: m.x, y: m.y }, foot: f.y, radius: Math.hypot(f.x - m.x, f.y - m.y) };
          });
        return { time, ground, puffs: shown };
      });
    },
    { GROUND },
  );
  const dusty = moments.filter(({ puffs }) => puffs.length > 0);
  expect(dusty.length, "the dust shows a while").toBeGreaterThan(10);
  expect(Math.max(...dusty.map(({ puffs }) => puffs.length)), "every puff shows").toBe(5);
  for (const { time, ground, puffs } of dusty) {
    const grounded = puffs.filter(({ foot }) => Math.abs(foot - ground) < 0.5);
    for (const [nth, puff] of puffs.entries()) {
      expect(puff.foot - ground, `puff ${nth} not below the ground at ${time} ms`).toBeLessThan(0.5);
      const resting = grounded.some((under) => under === puff || Math.hypot(under.middle.x - puff.middle.x, under.middle.y - puff.middle.y) < under.radius + puff.radius);
      expect(resting, `puff ${nth} on the ground line, or on a puff that is, at ${time} ms`).toBe(true);
    }
  }
  await close();
});

// A foot that is down stays where it is on the ground until it lifts: each run of moments in which a foot is down
// (`ground` less than 0.25 px from it) keeps it within 1.5 px on the page. The page's pass takes 9 s on every screen, so
// the raccoon runs faster on a wider one.
const plantedRuns = (moments: { time: number; feet: Point[]; ground: number }[]) =>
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
  test(`${width} wide, as the raccoon runs across the bottom, a foot that is down stays put on the ground: it does not skate`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gdb-run")).toBeAttached({ timeout: 15_000 });
    // After the slide, where the raccoon runs on the screen: 0.8 s, a moment each 10 ms.
    const moments = await raccoonAt(
      page,
      Array.from({ length: 81 }, (_, nth) => 5400 + nth * 10),
    );
    for (const { time, going, run } of moments) expect({ going, run }, `the pass is on, and it runs, at ${time} ms`).toEqual({ going: true, run: 1 });
    expect(moments[80].box.left - moments[0].box.left, "the raccoon runs").toBeGreaterThan(width / 20);
    for (const [nth, runs] of plantedRuns(moments).entries()) {
      expect(runs.length, `foot ${nth} is put down`).toBeGreaterThan(0);
      for (const { from, to, slides } of runs) expect(slides, `${width} wide, foot ${nth}, down from ${from} to ${to} ms: how far it slides, in px`).toBeLessThan(1.5);
    }
    await close();
  });
}

// In the opening flight the raccoon crosses the clouds in 2.4 s: three or four times as fast as at the bottom. Legs that
// stepped there would flutter, so it slides the whole way, and puffs of cloud fly up behind it.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, in the opening flight, the raccoon slides across the clouds the whole way, on its ground line, with puffs of cloud behind it`, async ({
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
      const raccoon = crossing.querySelector(".mascot-art") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const moves = [...crossing.getAnimations(), ...raccoon.getAnimations({ subtree: true })].map((move) => ({ move, from: Number(move.currentTime) }));
      const [run, slide, slider, trail] = [".gdb-run", ".gdb-slide", ".gdb-slider", ".gdb-trail"].map((name) => raccoon.querySelector(name) as SVGGElement);
      const found = [];
      for (let nth = 0; nth <= 60; nth++) {
        for (const { move, from } of moves) move.currentTime = from + nth * 40;
        await frames(1);
        const puffs = [...trail.querySelectorAll(".gdb-puff")].map((puff) => shows(puff, raccoon));
        found.push({
          run: shows(run, raccoon),
          slide: shows(slide, raccoon),
          puffs: Math.max(...puffs),
          lowest: onPage(raccoon, 0, outline(raccoon, slider, false).bottom).y,
          ground: onPage(raccoon, 0, GROUND).rest.y,
          drawn: outline(raccoon, raccoon),
          left: raccoon.getBoundingClientRect().left,
        });
      }
      return found;
    }, GROUND);
    expect(moments[60].left - moments[0].left, "the raccoon crosses").toBeGreaterThan(width / 4);
    for (const [nth, { run, slide, lowest, ground, drawn }] of moments.entries()) {
      expect({ run, slide }, `it slides, and does not run, at moment ${nth}`).toEqual({ run: 0, slide: 1 });
      expect(Math.abs(lowest - ground), `the slide on its ground line at moment ${nth}`).toBeLessThan(0.5);
      expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside its box at moment ${nth}`).toBeLessThanOrEqual(0);
    }
    expect(Math.max(...moments.map(({ puffs }) => puffs)), "puffs of cloud fly up behind it").toBeGreaterThan(0.6);
    await close();
  });
}

// With less motion the page shows no crosser at all (styles.css), so nothing of it is measured on the screen: its own
// moves are read from its styles.
test("with less motion, the raccoon's legs, arms, and slide keep still, even when a pass is asked for", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await page.locator(".strutter").evaluate((walker) => ({
    run: getComputedStyle(walker.querySelector(".gdb-run") as Element).opacity,
    slide: getComputedStyle(walker.querySelector(".gdb-slide") as Element).opacity,
    legs: [...walker.querySelectorAll(".gdb-step, .gdb-swing")].map((part) => part.getAttribute("transform")),
    moves: walker.getAnimations({ subtree: true }).length,
  }));
  expect(still).toEqual({ run: "1", slide: "0", legs: Array(4).fill(null), moves: 0 });
  await close();
});

// The corner, with its moves held at `share` of its 5 s turn (`null`: as the page shows it now), in its own units. The
// corner's own entry and sway are held still, so only its drawing moves.
// - `fans`: for each mouse, how far it has risen, where its head's middle is, how far each arm's shoulder has come off
//   its body and how far the arm has turned, and where its body's bottom is.
const cornerAt = (page: Page, shares: (number | null)[]) =>
  page.evaluate((shares) => {
    const { into, shows, slip, outline, points } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string, within: Element = corner) => within.querySelector(name) as T;
    const riser = one<SVGRectElement>(".gdb-riser");
    const pop = one(".gdb-pop");
    const finger = one(".gdb-finger");
    const fans = [".gdb-fan-1", ".gdb-fan-2", ".gdb-fan-3"].map((name) => {
      const fan = one<SVGGElement>(name);
      const body = one<SVGEllipseElement>(".gdb-fan-body", fan);
      const head = one<SVGCircleElement>(".gdb-fan-head", fan);
      const arms = [...fan.querySelectorAll<SVGGElement>(".gdb-arm-left, .gdb-arm-right, .gdb-pump")].map((arm) => ({
        arm,
        shoulder: points(arm.querySelector("path") as SVGPathElement)[0],
      }));
      return { fan, body, head, arms, pump: fan.querySelector<SVGGElement>(".gdb-pump") };
    });
    const perUnit = corner.getBoundingClientRect().width / corner.viewBox.baseVal.width;
    const turn = (part: SVGGraphicsElement) => (Math.atan2(into(corner, part).b, into(corner, part).a) * 180) / Math.PI;
    return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 5000 * share;
        }
      return {
        share,
        moves: moves.length,
        fans: fans.map(({ fan, body, head, arms, pump }) => {
          const middle = new DOMPoint(head.cx.baseVal.value, head.cy.baseVal.value).matrixTransform(into(corner, head));
          return {
            rise: -into(corner, fan).f,
            head: { x: middle.x, y: middle.y, size: 2 * head.r.baseVal.value * perUnit },
            bodyBottom: new DOMPoint(body.cx.baseVal.value, body.cy.baseVal.value + body.ry.baseVal.value).matrixTransform(into(corner, body)).y,
            armsOn: arms.map(({ arm, shoulder }) => slip(corner, arm, fan, ...shoulder)),
            armTurns: arms.map(({ arm }) => Math.abs(turn(arm))),
            pumpTurn: pump ? Math.abs(turn(pump)) : 0,
          };
        }),
        riserTop: riser.y.baseVal.value,
        pop: { shows: shows(pop, corner), box: outline(corner, pop, true, 40) },
        finger: (({ top, bottom }) => ({ height: (bottom - top) * perUnit }))(outline(corner, finger, true, 40)),
        perUnit,
        box: outline(corner, corner, true, 40),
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
        move.currentTime = 5000 * share;
      }
      const at = new DOMPoint(x, y).matrixTransform(corner.getScreenCTM() as DOMMatrix);
      const first = document.elementsFromPoint(at.x, at.y).find((shape) => shape !== corner && corner.contains(shape) && shows(shape, corner) > 0.02);
      return first?.getAttribute("class") ?? first?.tagName ?? "nothing";
    },
    { share, x, y },
  );

test("with less motion, the corner keeps still: the mice sit with their arms down, and no kernel pops", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const [still] = await cornerAt(page, [null]);
  expect(still.moves).toBe(0);
  expect(still.pop.shows, "no kernel pops").toBe(0);
  for (const fan of still.fans) {
    expect(fan.rise, "each mouse sits").toBeCloseTo(0, 5);
    for (const turn of fan.armTurns) expect(turn, "its arms are down").toBeLessThan(0.01);
  }
  await close();
});

test("once a turn, the three mice do the wave: each stands up with its arms up and sits down, from left to right; their bodies stay behind the riser and their arms on their shoulders; the kernel pops up twice and drops back into the bucket; all inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 201 }, (_, nth) => nth / 200),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { share, fans, riserTop, box } of moments) {
    for (const [nth, fan] of fans.entries()) {
      expect(fan.bodyBottom, `mouse ${nth}'s body stays behind the riser at ${share}`).toBeGreaterThan(riserTop + 2);
      for (const off of fan.armsOn) expect(off, `mouse ${nth}'s arms turn on their shoulders at ${share}`).toBeLessThan(0.05);
    }
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share}`).toBeLessThanOrEqual(0.05);
  }
  const peaks = [0, 1, 2].map((nth) => {
    const rises = moments.map(({ fans }) => fans[nth].rise);
    const top = Math.max(...rises);
    expect(top, `mouse ${nth} stands`).toBeGreaterThan(6);
    const up = moments.filter(({ fans }) => fans[nth].rise > top / 2);
    const runs = up.filter(({ share }, at) => at === 0 || share - up[at - 1].share > 0.01).length;
    expect(runs, `mouse ${nth} stands once a turn`).toBe(1);
    // Up, an arm goes up with it.
    const turns = up.map(({ fans }) => Math.max(...fans[nth].armTurns));
    expect(Math.max(...turns), `mouse ${nth}'s arm goes up`).toBeGreaterThan(120);
    return up[Math.floor(up.length / 2)].share;
  });
  expect(peaks[0] < peaks[1] && peaks[1] < peaks[2], "the wave goes from left to right").toBe(true);
  // The middle mouse pumps its foam finger while it sits.
  const pumps = moments.filter(({ fans }) => fans[1].pumpTurn > 8);
  expect(pumps.length, "the foam finger pumps").toBeGreaterThan(3);
  for (const { share, fans } of pumps) expect(fans[1].rise, `the mouse sits while it pumps, at ${share}`).toBeLessThan(0.01);
  const popped = moments.filter(({ pop }) => pop.shows > 0.5);
  const pops = popped.filter(({ share }, nth) => nth === 0 || share - popped[nth - 1].share > 0.01).length;
  expect(pops, "the kernel pops twice a turn").toBe(2);
  const heights = popped.map(({ pop }) => pop.box.bottom);
  expect(Math.max(...heights) - Math.min(...heights), "it pops up out of the bucket").toBeGreaterThan(9);
  const [first, last] = [moments[0], moments[moments.length - 1]];
  expect(last.fans.map(({ rise }) => rise.toFixed(3))).toEqual(first.fans.map(({ rise }) => rise.toFixed(3)));
  expect(last.pop.shows).toBe(first.pop.shows);
  await close();
});

// The phone's corner is 58 px wide, so the mice, their wave, the foam finger, and the kernel must be drawn large
// enough to see there, and a mouse that stands shows on top of the riser.
for (const width of [320, 390]) {
  test(`${width} wide, the mice's heads, their wave, the foam finger, and the popping kernel are large enough to see in the corner, and a mouse that stands is on top of the riser`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    const moments = await cornerAt(
      page,
      Array.from({ length: 201 }, (_, nth) => nth / 200),
    );
    for (const [nth, fan] of moments[0].fans.entries()) expect(fan.head.size, `mouse ${nth}'s head across, in px`).toBeGreaterThan(10);
    for (const nth of [0, 1, 2]) {
      const rise = Math.max(...moments.map(({ fans }) => fans[nth].rise)) * moments[0].perUnit;
      expect(rise, `how far mouse ${nth} stands up, in px`).toBeGreaterThan(5.5);
    }
    expect(moments[0].finger.height, "the foam finger's height, in px").toBeGreaterThan(12);
    const popped = moments.filter(({ pop }) => pop.shows > 0.98);
    const popSize = Math.max(...popped.map(({ pop }) => pop.box.right - pop.box.left)) * moments[0].perUnit;
    expect(popSize, "the kernel's size, in px").toBeGreaterThan(5);
    // The middle mouse at the top of its stand: its head, and the riser in front of its body.
    const standing = moments.reduce((most, at) => (at.fans[1].rise > most.fans[1].rise ? at : most));
    const { head, bodyBottom } = standing.fans[1];
    expect(await onTopAt(page, Number(standing.share), head.x, head.y), "the head of a mouse that stands is on top").toBe("gdb-fan-head");
    expect(await onTopAt(page, Number(standing.share), head.x, (standing.riserTop + bodyBottom) / 2), "the riser is in front of its body").toBe("gdb-riser");
    const high = popped.reduce((most, at) => (at.pop.box.top < most.pop.box.top ? at : most));
    const kernel = high.pop.box;
    expect(await onTopAt(page, Number(high.share), (kernel.left + kernel.right) / 2, (kernel.top + kernel.bottom) / 2), "the kernel at the top of its pop is on top").not.toMatch(/gdb-riser|gdb-bucket/);
    await close();
  });
}

// Drawn at the size it has beside "Thank you" (58 px), so that a measure in px is what a person sees. The box is read in
// full once, and then, at each moment, only the parts that move: the others stay where they were.
test("the catcher beside Thank you swishes its tail on its root, twitches an ear on its head, blinks, and tosses the ball up out of its mitt and catches it, and stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const art = execFileSync(
    "bun",
    ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { squirrelThanks } from "./src/themes/game-day-baseball/art"; process.stdout.write(renderToStaticMarkup(squirrelThanks))'],
    { encoding: "utf8" },
  );
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-squirrel" viewBox="0 0 64 64" width="58" height="58">${art}</svg>`);
  }, art);
  const { moments, still } = await page.locator("svg.the-squirrel").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, inside, outline, points } = window as unknown as Kit;
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const [tail, head, ear, blink, ball] = [one(".gdb-swish"), one<SVGGeometryElement>(".gdb-squirrel-head"), one(".gdb-twitch"), one(".gdb-blink"), one(".gdb-toss .gdb-hide")];
    const root = points(tail.querySelector("path") as SVGPathElement)[0];
    const earBase = (() => {
      const outline = points(ear.querySelector("path") as SVGPathElement);
      return [outline[0], outline[outline.length - 1]];
    })();
    const eyeMiddles = [...blink.querySelectorAll("circle")].slice(0, 2).map((eye) => [eye.cx.baseVal.value, eye.cy.baseVal.value] as [number, number]);
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    const turn = (part: SVGGraphicsElement) => (Math.atan2(into(drawing, part).b, into(drawing, part).a) * 180) / Math.PI;
    const moves = drawing.getAnimations({ subtree: true });
    const moving = [...new Set(moves.map((move) => (move.effect as KeyframeEffect).target as Element))];
    const at = (time: number) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
    };
    at(0);
    const still = outline(drawing, drawing);
    return {
      still,
      moments: Array.from({ length: 177 }, (_, nth) => {
        at(25 * nth);
        const boxes = moving.map((part) => outline(drawing, part));
        return {
          time: 25 * nth,
          tailOn: slip(drawing, tail, parent(tail), ...root),
          tailTurn: turn(tail),
          earOnHead: earBase.map(([x, y]) => inside(drawing, head, ear, x, y)),
          earTurn: turn(ear),
          eyesInPlace: Math.max(...eyeMiddles.map(([x, y]) => slip(drawing, blink, parent(blink), x, y))),
          eyesOpen: into(parent(blink), blink).d,
          ballTop: ball.getBoundingClientRect().top,
          box: {
            left: Math.min(...boxes.map(({ left }) => left)),
            top: Math.min(...boxes.map(({ top }) => top)),
            right: Math.max(...boxes.map(({ right }) => right)),
            bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
          },
        };
      }),
    };
  });
  expect(Math.max(-still.left, -still.top, still.right - 64, still.bottom - 64), "inside the box").toBeLessThanOrEqual(0.05);
  for (const { time, tailOn, earOnHead, eyesInPlace, box } of moments) {
    expect(tailOn, `the tail turns on its root at ${time} ms`).toBeLessThan(0.05);
    expect(earOnHead, `the ear on its head at ${time} ms`).toEqual([true, true]);
    expect(eyesInPlace, `each eye closes on its middle at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  const tailTurns = moments.map(({ tailTurn }) => tailTurn);
  expect(Math.max(...tailTurns) - Math.min(...tailTurns), "the tail swishes").toBeGreaterThan(8);
  expect(Math.max(...moments.map(({ earTurn }) => Math.abs(earTurn))), "the ear twitches").toBeGreaterThan(8);
  expect(Math.min(...moments.map(({ eyesOpen }) => eyesOpen)), "it blinks").toBeLessThan(0.3);
  expect(moments[0].eyesOpen).toBeCloseTo(1, 3);
  // On the page, at 58 px: the ball goes up out of the mitt so that a person sees it, and comes back down into it.
  const rest = moments[0].ballTop;
  const highest = moments.reduce((most, now) => (now.ballTop < most.ballTop ? now : most));
  expect(rest - highest.ballTop, "how far the ball goes up, in px").toBeGreaterThan(5);
  const caught = moments.filter(({ time }) => time > highest.time).map(({ ballTop }) => Math.abs(ballTop - rest));
  expect(Math.min(...caught), "the ball comes back down into the mitt, in px").toBeLessThan(0.1);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU AT", "FIRST PITCH!"]],
  ["No", ["RAIN CHECK?", "NEXT TIME!"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the squirrel sits behind a ticket that says ${says.join(" ")}, each word inside the ticket's dashed edge`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".gdb-ticket")).toBeAttached();
    const { lines, edge, head } = await drawing.evaluate((art) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...art.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        edge: box(art.querySelector(".gdb-ticket-edge") as Element),
        head: box(art.querySelector(".gdb-squirrel-head") as Element),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(edge.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(edge.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(edge.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(edge.bottom);
    }
    expect(head.bottom, "the squirrel's face is above the ticket").toBeLessThanOrEqual(edge.top);
    await close();
  });
}

// The catcher holds its mitt up in front of it, with the ball in the pocket: what is painted, from the top down. Where
// the mitt and the squirrel meet, the mitt is in front, and the squirrel's paw is inside the mitt. At the ball's middle,
// the ball is on top, and right under it is the mitt's pocket. Beside "Thank you", and behind each ticket.
test("the catcher holds its mitt in front of it with its paw inside, and the ball sits in the mitt's pocket, beside Thank you and behind each ticket", async ({
  page,
}) => {
  const drawings = JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        'import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/game-day-baseball/art"; const all = { squirrelThanks: art.squirrelThanks, seeYouAtFirstPitch: art.seeYouAtFirstPitch, rainCheck: art.rainCheck }; process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(all).map(([name, drawing]) => [name, renderToStaticMarkup(drawing)]))))',
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;
  await page.setContent(Object.entries(drawings).map(([name, art]) => `<svg data-name="${name}" viewBox="0 0 64 64" width="256" height="256">${art}</svg>`).join(""));
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate(() => {
    const { points } = window as unknown as Kit;
    return [...document.querySelectorAll<SVGSVGElement>("svg[data-name]")].map((drawing) => {
      const what = (shape: Element) => {
        if (shape.closest(".gdb-toss")) return ["ball"];
        if (shape.closest(".gdb-pocket")) return ["pocket"];
        if (shape.closest(".gdb-mitt")) return ["mitt"];
        if (shape.closest(".gdb-catch-arm") || shape.matches(".gdb-squirrel-head, .gdb-squirrel-body")) return ["squirrel"];
        return [];
      };
      const painted = (x: number, y: number) => document.elementsFromPoint(x, y).flatMap(what);
      const onScreen = (part: SVGGraphicsElement, x: number, y: number) => new DOMPoint(x, y).matrixTransform(part.getScreenCTM() as DOMMatrix);
      // Every pixel over the mitt where the mitt and the squirrel are both painted.
      const mitt = (drawing.querySelector(".gdb-mitt") as Element).getBoundingClientRect();
      let meet = 0;
      let squirrelOver = 0;
      for (let x = Math.ceil(mitt.left); x < mitt.right; x++) {
        for (let y = Math.ceil(mitt.top); y < mitt.bottom; y++) {
          const order = painted(x, y).filter((one) => one !== "ball");
          if (!order.includes("squirrel") || !order.some((one) => one !== "squirrel")) continue;
          meet++;
          if (order[0] === "squirrel") squirrelOver++;
        }
      }
      const arm = drawing.querySelector(".gdb-catch-arm path") as SVGPathElement;
      const paw = onScreen(arm, ...points(arm).at(-1)!);
      const hide = drawing.querySelector(".gdb-toss .gdb-hide") as SVGCircleElement;
      const ball = onScreen(hide, hide.cx.baseVal.value, hide.cy.baseVal.value);
      return {
        name: drawing.dataset.name,
        meet,
        squirrelOver,
        paw: painted(paw.x, paw.y).flatMap((one) => (one === "ball" ? [] : one === "pocket" ? ["mitt"] : [one])),
        ball: painted(ball.x, ball.y).slice(0, 2),
      };
    });
  });
  expect(found.map(({ name }) => name)).toEqual(["squirrelThanks", "seeYouAtFirstPitch", "rainCheck"]);
  for (const { name, meet, squirrelOver, paw, ball } of found) {
    expect(meet, `${name}: the mitt and the squirrel meet, in px`).toBeGreaterThan(20);
    expect(squirrelOver, `${name}: px where the squirrel is painted over its mitt`).toBe(0);
    expect(paw.slice(0, 2), `${name}: the squirrel's paw is inside the mitt`).toEqual(["mitt", "squirrel"]);
    expect(ball, `${name}: the ball is on top, and the mitt's pocket right under it`).toEqual(["ball", "pocket"]);
  }
});

// What lies on a shape stays inside it: the stitches of every baseball in the hide, off its dark edge; each stripe of
// a popcorn bucket inside the bucket; each lace of the catcher's mitt on its web.
test("every baseball's stitches end inside its hide, every popcorn bucket's stripes inside the bucket, and the catcher's mitt's laces on its web", async ({ page }) => {
  const drawings = JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        'import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/game-day-baseball/art"; const all = { bigBaseball: art.bigBaseball, smallBaseball: art.smallBaseball, small: art.small[0], glove: art.glove, popcornBucket: art.popcornBucket, bleachers: art.bleachers, squirrelThanks: art.squirrelThanks }; process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(all).map(([name, drawing]) => [name, renderToStaticMarkup(drawing)]))))',
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;
  await page.setContent(Object.entries(drawings).map(([name, art]) => `<svg data-name="${name}" viewBox="0 0 64 64" width="320" height="320">${art}</svg>`).join(""));
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate(() => {
    const name = (element: Element) => (element.closest("svg") as SVGSVGElement).dataset.name;
    // Each point along a line, and each point round it at its half width, in the fill of `shape`, which is drawn in the
    // same group as the line.
    const outside = (line: SVGPathElement, shape: SVGGeometryElement, margin: number) => {
      const reach = Number(line.getAttribute("stroke-width")) / 2 + margin;
      const length = line.getTotalLength();
      let out = 0;
      for (let step = 0; step <= 60; step++) {
        const { x, y } = line.getPointAtLength((length * step) / 60);
        for (let way = 0; way < 16; way++) {
          const angle = (way * Math.PI) / 8;
          if (!shape.isPointInFill(new DOMPoint(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach))) out++;
        }
      }
      return out;
    };
    const seams = [...document.querySelectorAll<SVGPathElement>(".gdb-seam")].map((seam) => {
      const hide = seam.parentElement?.querySelector(".gdb-hide") as SVGCircleElement;
      return { what: `${name(seam)}: a baseball's stitches`, out: outside(seam, hide, Number(hide.getAttribute("stroke-width")) / 2) };
    });
    // Each corner of a band, a hair in toward the bucket's middle: a corner on the bucket's own side is on its edge.
    const stripes = [...document.querySelectorAll<SVGPathElement>(".gdb-bucket")].flatMap((bucket) =>
      [...(bucket.parentElement?.querySelectorAll<SVGPathElement>(":scope > .gdb-band") ?? [])].map((band) => {
        const into = (bucket.getScreenCTM() as DOMMatrix).inverse().multiply(band.getScreenCTM() as DOMMatrix);
        const box = bucket.getBBox();
        const corners = Array.from((band.getAttribute("d") ?? "").matchAll(/(-?[\d.]+) (-?[\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
        const out = corners.filter(([x, y]) => {
          const toward = new DOMPoint(x + Math.sign(box.x + box.width / 2 - x) * 0.05, y + Math.sign(box.y + box.height / 2 - y) * 0.05);
          return !bucket.isPointInFill(toward.matrixTransform(into));
        }).length;
        return { what: `${name(bucket)}: a bucket's stripe`, out };
      }),
    );
    const laces = [...document.querySelectorAll<SVGPathElement>(".gdb-laces")].map((lace) => ({
      what: `${name(lace)}: the mitt's laces`,
      out: outside(lace, lace.parentElement?.querySelector(".gdb-web") as SVGPathElement, 0),
    }));
    return [...seams, ...stripes, ...laces];
  });
  expect(found.filter(({ what }) => what.includes("stitches")).length, "every baseball").toBe(5);
  expect(found.filter(({ what }) => what.includes("stripe")).length, "every stripe of both buckets").toBe(10);
  expect(found.filter(({ what }) => what.includes("laces")).length, "the mitt's laces").toBe(1);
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
    expect(edges.map(({ says }) => says)).toEqual(["Get your peanuts!"]);
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

test("in the email picture, each move turns about the point the drawing has for it: the raccoon about its tucked foot, the dust about its foot on the ground, the arm on its shoulder, and the tail on its root; every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "game-day-baseball");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/game-day-baseball.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual(["gdb-pic-raccoon", "gdb-pic-dust", "gdb-pic-arm", "gdb-pic-tail"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate((moves) => {
    const { points } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (part: SVGGraphicsElement) => (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
    // The point the drawing itself has for each move, as drawn: the bottom of the tucked foot, the middle of the foot of
    // the dust's box, where the arm's line starts (its shoulder), and where the tail's root line starts.
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const dust = one(".gdb-pic-dust").getBBox();
    const foot = one<SVGEllipseElement>(".gdb-pic-raccoon .gdb-tucked-foot");
    const joints: Record<string, [number, number]> = {
      "gdb-pic-raccoon": [foot.cx.baseVal.value, foot.cy.baseVal.value + foot.ry.baseVal.value],
      "gdb-pic-dust": [dust.x + dust.width / 2, dust.y + dust.height],
      "gdb-pic-arm": points(one(".gdb-pic-arm").querySelector("path") as SVGPathElement)[0],
      "gdb-pic-tail": points(one(".gdb-pic-tail").querySelector("path:last-of-type") as SVGPathElement)[0],
    };
    return moves.flatMap((move) =>
      move.poses.map((pose) => {
        const part = drawing.querySelector(`.${move.part}`) as SVGGraphicsElement;
        part.style.transformBox = "view-box";
        part.style.transformOrigin = move.origin ?? "";
        part.style.transform = pose.transform ?? "none";
        const box = part.getBBox();
        const into = toDrawing(part);
        const corners = [
          [box.x, box.y],
          [box.x + box.width, box.y],
          [box.x, box.y + box.height],
          [box.x + box.width, box.y + box.height],
        ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(into));
        const [ox, oy] = (move.origin ?? "0px 0px").split(" ").map(Number.parseFloat);
        const [jx, jy] = joints[move.part as string];
        part.style.transform = "";
        return {
          part: move.part,
          pose: pose.transform,
          out: Math.max(...corners.flatMap(({ x, y }) => [-x, x - 64, -y, y - 64])),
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

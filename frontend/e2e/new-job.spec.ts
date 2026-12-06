import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { ownSizeOnly } from "./own-size";

// A new job: a beaver in a collar and a tie walks to its first day with its briefcase, a foot always on the ground, and
// its tie flaps on its knot; in the opening flight it sleds across the clouds on its briefcase. In the corner, a new
// desk: the steam rises out of the CONGRATS! mug, the plant sways on its pot, and a sticky note flaps. Beside "Thank
// you", the beaver waves at its desk, and after a reply it stands behind a sticky note that says what the reply means.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'new-job'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
});

// The ground the beaver walks and sleds on, in its drawing's units, and its drawing's box.
const GROUND = 98;
const BOX = 100;

// The drawings that the page shows outside a page of its own, as the look's file makes them.
const drawingsOf = (names: string[]) =>
  JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        `import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/new-job/art"; process.stdout.write(JSON.stringify(Object.fromEntries(${JSON.stringify(names)}.map((name) => [name, renderToStaticMarkup(art[name])]))))`,
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;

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
    await expect(page.locator("svg.pumpkin .nj-desk")).toBeAttached();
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

// The beaver at each of `times` (ms) of the pass, with every move of the page held there, and `count` frames (2 by
// default) for the drawing to set its legs and arms by where the beaver is. The page starts its walk again 26 s after
// the last walk began (Scene.tsx), with a new pass that runs: holdTheWalk (held-walk.ts) holds that one too.
// - `going`: whether the pass is still on; `walk`: how much of the walking beaver shows.
// - `feet`: in pixels on the page, where the bottom of each foot is, with every move on it; `ground`: where the ground
//   line is on the page, from the drawing's own ground, with none of the drawing's own moves.
// In the drawing's units:
// - `legsOn`: whether each leg's top is in the body; `armsOn`: whether each arm's shoulder is in the body;
//   `tailOn`: how far the tail's root has come off its place, and `tailInBody`: whether it is in the body;
//   `paddleOnStub`: whether the far end of the tail's stub is in its paddle, so that no gap shows between them; `tieOn`:
//   how far the knot's middle has come off its place; `tieTurn`, `tailTurn`: how far each has turned, in degrees.
// - `drawn`: where the beaver's ink reaches: all of it at the first moment, then the parts that move; `box`: where its
//   drawing is on the screen.
const beaverAt = (page: Page, times: number[], count = 2) =>
  page.evaluate(
    async ({ times, count, GROUND }) => {
      const { into, shows, slip, inside, outline, points, onPage, holdTheWalk } = window as unknown as Kit & HeldWalk;
      const walker = document.querySelector(".strutter") as HTMLElement;
      const beaver = walker.querySelector("svg") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const one = <T extends SVGGraphicsElement>(name: string) => beaver.querySelector(name) as T;
      const [walk, body, tail, tie, knot] = [one(".nj-walk"), one<SVGGeometryElement>(".nj-body"), one(".nj-tail"), one(".nj-tie"), one(".nj-knot")];
      const parent = (part: Element) => part.parentElement as unknown as SVGGraphicsElement;
      const turn = (part: SVGGraphicsElement) => (Math.atan2(into(parent(part), part).b, into(parent(part), part).a) * 180) / Math.PI;
      const feet = [...beaver.querySelectorAll<SVGEllipseElement>(".nj-foot")].map((foot) => ({
        foot,
        x: foot.cx.baseVal.value,
        y: foot.cy.baseVal.value + foot.ry.baseVal.value,
      }));
      const legs = [...beaver.querySelectorAll<SVGGElement>(".nj-step")].map((leg) => {
        const top = leg.querySelector("rect") as SVGRectElement;
        const [x, y, width, round] = [top.x.baseVal.value, top.y.baseVal.value, top.width.baseVal.value, top.rx.baseVal.value];
        return { leg, corners: [[x + round, y], [x + width - round, y]] };
      });
      const arms = [...beaver.querySelectorAll<SVGGElement>(".nj-swing")].map((arm) => ({ arm, shoulder: points(arm.querySelector("path") as SVGPathElement)[0] }));
      const stub = tail.querySelector(":scope > path") as SVGPathElement;
      const [tailRoot, stubEnd] = points(stub);
      const paddle = tail.querySelector(".nj-paddle") as SVGGeometryElement;
      const middle = (({ x, y, width, height }) => [x + width / 2, y + height / 2] as [number, number])(knot.getBBox());
      const moving = [...legs.map(({ leg }) => leg), ...arms.map(({ arm }) => arm), tail, tie];
      const found = [];
      for (const [nth, time] of times.entries()) {
        await holdTheWalk(time, count);
        const parts = moving.map((part) => outline(beaver, part));
        if (nth === 0) parts.push(outline(beaver, beaver));
        const box = beaver.getBoundingClientRect();
        found.push({
          time,
          going: walker.classList.contains("go"),
          walk: shows(walk, beaver),
          feet: feet.map(({ foot, x, y }) => {
            const { x: px, y: py } = new DOMPoint(x, y).matrixTransform(into(beaver, foot));
            const { x: left, y: top } = onPage(beaver, px, py);
            return { x: left, y: top };
          }),
          ground: onPage(beaver, 0, GROUND).rest.y,
          legsOn: legs.flatMap(({ leg, corners }) => corners.map(([x, y]) => inside(beaver, body, leg, x, y))),
          armsOn: arms.map(({ arm, shoulder }) => inside(beaver, body, arm, ...shoulder)),
          tailOn: slip(beaver, tail, parent(tail), ...tailRoot),
          tailInBody: inside(beaver, body, tail, ...tailRoot),
          paddleOnStub: inside(beaver, paddle, stub, ...stubEnd),
          tieOn: slip(beaver, tie, parent(tie), ...middle),
          tieTurn: turn(tie),
          tailTurn: turn(tail),
          drawn: {
            left: Math.min(...parts.map(({ left }) => left)),
            top: Math.min(...parts.map(({ top }) => top)),
            right: Math.max(...parts.map(({ right }) => right)),
            bottom: Math.max(...parts.map(({ bottom }) => bottom)),
          },
          box: { left: box.left, right: box.right },
        });
      }
      return found;
    },
    { times, count, GROUND },
  );

test("as the beaver walks, a foot is always on the ground line and none goes below it; it does not rock, its legs stay under its body, its arms on its shoulders, its tail on its rump and its paddle on its stub, and its tie on its knot as it flaps; all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .nj-walk")).toBeAttached({ timeout: 15_000 });
  const moments = await beaverAt(
    page,
    Array.from({ length: 151 }, (_, nth) => Math.min(nth * 60, 8999)),
  );
  for (const { time, walk, feet, ground, legsOn, armsOn, tailOn, tailInBody, paddleOnStub, tieOn, drawn } of moments) {
    expect(walk, `the walking beaver shows at ${time} ms`).toBe(1);
    expect(Math.abs(Math.max(...feet.map(({ y }) => y)) - ground), `a foot on the ground line at ${time} ms`).toBeLessThan(0.5);
    for (const [nth, foot] of feet.entries()) expect(foot.y - ground, `foot ${nth} not below the ground at ${time} ms`).toBeLessThan(0.5);
    expect(legsOn, `each leg's top in the body at ${time} ms`).toEqual(legsOn.map(() => true));
    expect(armsOn, `each arm's shoulder in the body at ${time} ms`).toEqual([true, true]);
    expect(tailOn, `the tail on its root at ${time} ms`).toBeLessThan(0.05);
    expect(tailInBody, `the tail's root in the body at ${time} ms`).toBe(true);
    expect(paddleOnStub, `the tail's paddle on its stub at ${time} ms`).toBe(true);
    expect(tieOn, `the tie on its knot at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  const grounds = moments.map(({ ground }) => ground);
  expect(Math.max(...grounds) - Math.min(...grounds), "the ground line stays where it is").toBeLessThan(0.5);
  for (const nth of moments[0].feet.keys()) {
    const lifts = moments.map(({ feet, ground }) => ground - feet[nth].y);
    expect(Math.max(...lifts), `foot ${nth} lifts`).toBeGreaterThan(3);
    expect(Math.min(...lifts), `foot ${nth} comes down`).toBeLessThan(0.5);
  }
  const tie = moments.map(({ tieTurn }) => tieTurn);
  expect(Math.max(...tie) - Math.min(...tie), "the tie flaps, in degrees").toBeGreaterThan(10);
  const tail = moments.map(({ tailTurn }) => tailTurn);
  expect(Math.max(...tail) - Math.min(...tail), "the tail bobs, in degrees").toBeGreaterThan(4);
  await close();
});

// A foot that is down stays where it is on the ground until it lifts: each run of moments in which a foot is down
// (`ground` less than 0.25 px from it) keeps it within 1.5 px on the page. The page's pass takes 9 s on every screen, so
// the beaver walks faster on a wider one.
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
  test(`${width} wide, as the beaver walks across the bottom, a foot that is down stays put on the ground: it does not skate`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .nj-walk")).toBeAttached({ timeout: 15_000 });
    // Where the beaver walks on the screen: 0.8 s, a moment each 10 ms.
    const moments = await beaverAt(
      page,
      Array.from({ length: 81 }, (_, nth) => 3800 + nth * 10),
    );
    for (const { time, going, box } of moments) {
      expect(going, `the pass is on at ${time} ms`).toBe(true);
      expect(box.left >= 0 && box.right <= width, `the beaver is on the screen at ${time} ms`).toBe(true);
    }
    expect(moments[80].box.left - moments[0].box.left, "the beaver walks").toBeGreaterThan(width / 20);
    for (const [nth, runs] of plantedRuns(moments).entries()) {
      expect(runs.length, `foot ${nth} is put down`).toBeGreaterThan(0);
      for (const { from, to, slides } of runs) expect(slides, `${width} wide, foot ${nth}, down from ${from} to ${to} ms: how far it slides, in px`).toBeLessThan(1.5);
    }
    await close();
  });
}

// In the opening flight the beaver crosses the clouds in 2.4 s: about three times as fast as at the bottom. Legs that
// stepped there would flutter, so it sleds the whole way on its briefcase, and its tie streams back in the wind.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, in the opening flight, the beaver sleds across the clouds the whole way on its briefcase, on its ground line, its tie streaming back`, async ({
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
      const { into, shows, outline, onPage, points, frames } = window as unknown as Kit;
      const beaver = crossing.querySelector(".mascot-art") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const moves = [...crossing.getAnimations(), ...beaver.getAnimations({ subtree: true })].map((move) => ({ move, from: Number(move.currentTime) }));
      const [walk, sled, sledCase, tie] = [".nj-walk", ".nj-sled", ".nj-sled-case", ".nj-sled-tie"].map((name) => beaver.querySelector(name) as SVGGraphicsElement);
      const blade = tie.querySelector(".nj-blade") as SVGPathElement;
      const [, , tip] = points(blade);
      const knot = (({ x, y, width, height }) => new DOMPoint(x + width / 2, y + height / 2))((tie.querySelector(".nj-knot") as SVGGraphicsElement).getBBox());
      // The lowest point of a shape, with no line's stroke, in the drawing's units.
      const bottomOf = (shape: SVGGraphicsElement) => {
        const { x, y, width, height } = shape.getBBox();
        const corners = [new DOMPoint(x, y + height), new DOMPoint(x + width, y + height)].map((corner) => corner.matrixTransform(into(beaver, shape)));
        return Math.max(...corners.map(({ y }) => y));
      };
      const found = [];
      for (let nth = 0; nth <= 60; nth++) {
        for (const { move, from } of moves) move.currentTime = from + nth * 40;
        await frames(1);
        const toDrawing = into(beaver, tie);
        const [end, middle] = [new DOMPoint(...tip).matrixTransform(toDrawing), knot.matrixTransform(toDrawing)];
        found.push({
          walk: shows(walk, beaver),
          sled: shows(sled, beaver),
          lowest: onPage(beaver, 0, bottomOf(sledCase)).y,
          ground: onPage(beaver, 0, GROUND).rest.y,
          drawn: outline(beaver, sled),
          back: middle.x - end.x,
          turn: (Math.atan2(toDrawing.b, toDrawing.a) * 180) / Math.PI,
          left: beaver.getBoundingClientRect().left,
        });
      }
      return found;
    }, GROUND);
    expect(moments[60].left - moments[0].left, "the beaver crosses").toBeGreaterThan(width / 4);
    for (const [nth, { walk, sled, lowest, ground, drawn, back }] of moments.entries()) {
      expect({ walk, sled }, `it sleds, and does not walk, at moment ${nth}`).toEqual({ walk: 0, sled: 1 });
      expect(Math.abs(lowest - ground), `the briefcase on its ground line at moment ${nth}`).toBeLessThan(0.5);
      expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside its box at moment ${nth}`).toBeLessThanOrEqual(0);
      expect(back, `the tie streams back behind its knot at moment ${nth}`).toBeGreaterThan(5);
    }
    const turns = moments.map(({ turn }) => turn);
    expect(Math.max(...turns) - Math.min(...turns), "the tie flutters, in degrees").toBeGreaterThan(6);
    await close();
  });
}

// With less motion the page shows no crosser at all (styles.css), so nothing of it is measured on the screen: its own
// moves are read from its styles.
test("with less motion, the beaver's legs, arms, tie, and tail keep still, and it walks, even when a pass is asked for", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await page.locator(".strutter").evaluate((walker) => ({
    walk: getComputedStyle(walker.querySelector(".nj-walk") as Element).opacity,
    sled: getComputedStyle(walker.querySelector(".nj-sled") as Element).opacity,
    legs: [...walker.querySelectorAll(".nj-step, .nj-swing")].map((part) => part.getAttribute("transform")),
    moves: walker.getAnimations({ subtree: true }).length,
  }));
  expect(still).toEqual({ walk: "1", sled: "0", legs: Array(4).fill(null), moves: 0 });
  await close();
});

// The corner, with its moves held at `share` of its 4 s turn (`null`: as the page shows it now), in its own units. The
// corner's own entry and sway are held still, so only its drawing moves.
// - `wisps`: for each wisp of steam, how much of it shows and where its top is.
// - `plant`: how far the stem's foot has come off the soil, and how far the plant has turned.
// - `note`: how far the middle of the note's top edge has come off its place, and how far the note has turned.
const cornerAt = (page: Page, shares: (number | null)[]) =>
  page.evaluate((shares) => {
    const { into, shows, slip, outline, points } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => corner.querySelector(name) as T;
    const [plant, note] = [one(".nj-sway"), one(".nj-flap")];
    const wisps = [1, 2, 3].map((nth) => one<SVGPathElement>(`.nj-steam-${nth}`));
    const foot = points(plant.querySelector("path") as SVGPathElement)[0];
    const edge = (({ x, y, width }) => [x + width / 2, y] as [number, number])((note.querySelector(".nj-note-small") as SVGGraphicsElement).getBBox());
    const parent = (part: Element) => part.parentElement as unknown as SVGGraphicsElement;
    const turn = (part: SVGGraphicsElement) => (Math.atan2(into(parent(part), part).b, into(parent(part), part).a) * 180) / Math.PI;
    const perUnit = corner.getBoundingClientRect().width / corner.viewBox.baseVal.width;
    const durations = moves.map((move) => Number(move.effect?.getComputedTiming().duration));
    return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 4000 * share;
        }
      return {
        share,
        moves: moves.length,
        durations,
        wisps: wisps.map((wisp) => ({ shows: shows(wisp, corner), top: new DOMPoint(0, wisp.getBBox().y).matrixTransform(into(corner, wisp)).y })),
        plant: { off: slip(corner, plant, parent(plant), ...foot), turn: turn(plant) },
        note: { off: slip(corner, note, parent(note), ...edge), turn: turn(note) },
        perUnit,
        box: outline(corner, corner, true, 40),
      };
    });
  }, shares);

// What the corner paints on top at the point (x, y) of its drawing, with its moves held at `share` of its turn: the
// class of the first shape from the top that can be seen there, or its tag. The corner takes no pointer, so here it does.
const onTopAt = (page: Page, share: number, x: number, y: number) =>
  page.evaluate(
    ({ share, x, y }) => {
      const { shows } = window as unknown as Kit;
      const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
      corner.style.animation = "none";
      corner.style.pointerEvents = "auto";
      for (const move of corner.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = 4000 * share;
      }
      const at = new DOMPoint(x, y).matrixTransform(corner.getScreenCTM() as DOMMatrix);
      const first = document.elementsFromPoint(at.x, at.y).find((shape) => shape !== corner && corner.contains(shape) && shows(shape, corner) > 0.02);
      return first?.getAttribute("class") ?? first?.tagName ?? "nothing";
    },
    { share, x, y },
  );

// The runs of moments in which `on` holds, round the turn: a run that ends the turn and one that starts it are one.
const runsOf = (on: boolean[]) => {
  const starts = on.flatMap((now, nth) => (now && !on[(nth - 1 + on.length) % on.length] ? [nth] : []));
  return on.every(Boolean) ? [0] : starts;
};

test("with less motion, the corner keeps still: the plant stands straight, the note lies flat, and the steam stays where it is", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const [still] = await cornerAt(page, [null]);
  expect(still.moves).toBe(0);
  expect(still.plant.turn, "the plant stands straight").toBeCloseTo(0, 5);
  expect(still.note.turn, "the note lies flat").toBeCloseTo(0, 5);
  await close();
});

test("in each turn of the corner, the steam rises out of the mug and fades, one wisp after another from left to right; the plant sways on its soil, and the note flaps once on its top edge; every loop fits the turn, all stays inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 161 }, (_, nth) => nth / 160),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const duration of moments[0].durations) expect(4000 % duration, `a loop of ${duration} ms fits the corner's 4 s turn`).toBe(0);
  for (const { share, plant, note, box } of moments) {
    expect(plant.off, `the plant turns on its soil at ${share}`).toBeLessThan(0.05);
    expect(note.off, `the note turns on its top edge at ${share}`).toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share}`).toBeLessThanOrEqual(0.05);
  }
  const turn = moments.slice(0, -1);
  const rises = [0, 1, 2].map((nth) => {
    const shown = turn.map(({ wisps }) => wisps[nth].shows > 0.5);
    const starts = runsOf(shown);
    expect(starts.length, `wisp ${nth} rises once a turn`).toBe(1);
    const tops = turn.filter((_, at) => shown[at]).map(({ wisps }) => wisps[nth].top);
    expect(Math.max(...tops) - Math.min(...tops), `wisp ${nth} rises, in the corner's units`).toBeGreaterThan(4);
    return starts[0];
  });
  expect(rises[0] < rises[1] && rises[1] < rises[2], "the wisps rise one after another, from left to right").toBe(true);
  const turns = moments.map(({ plant }) => plant.turn);
  expect(Math.max(...turns) - Math.min(...turns), "the plant sways, in degrees").toBeGreaterThan(8);
  const flaps = runsOf(turn.map(({ note }) => Math.abs(note.turn) > 0.05));
  expect(flaps.length, "the note flaps once a turn").toBe(1);
  expect(Math.max(...turn.map(({ note }) => Math.abs(note.turn))), "the note flaps, in degrees").toBeGreaterThan(8);
  const [first, last] = [moments[0], moments[moments.length - 1]];
  expect(last.plant.turn).toBeCloseTo(first.plant.turn, 3);
  expect(last.note.turn).toBeCloseTo(first.note.turn, 3);
  expect(last.wisps.map(({ shows }) => shows.toFixed(3))).toEqual(first.wisps.map(({ shows }) => shows.toFixed(3)));
  await close();
});

// The phone's corner is 58 px wide, so the mug, its words, the steam, and the note must be drawn large enough to see
// there; the words are painted on top of the mug, the pot in front of the stem's foot, and the note on the desk.
for (const width of [320, 390]) {
  test(`${width} wide, the mug, its words, the rising steam, and the sticky note are large enough to see in the corner, and each is painted where it belongs`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    const sizes = await page.locator("svg.pumpkin").evaluate((corner: SVGSVGElement) => {
      corner.style.animation = "none";
      const perUnit = corner.getBoundingClientRect().width / corner.viewBox.baseVal.width;
      const box = (name: string) => (corner.querySelector(name) as SVGGraphicsElement).getBBox();
      return {
        perUnit,
        mug: box(".nj-mug").width * perUnit,
        words: box(".nj-mug-words").height * perUnit,
        note: box(".nj-note-small").width * perUnit,
        plant: box(".nj-sway").height * perUnit,
      };
    });
    expect(sizes.perUnit * 64, "the corner's width, in px").toBeLessThan(70);
    expect(sizes.mug, "the mug's width, in px").toBeGreaterThan(20);
    expect(sizes.words, "the height of the mug's words, in px").toBeGreaterThan(5);
    expect(sizes.note, "the note's width, in px").toBeGreaterThan(7);
    expect(sizes.plant, "the plant's height, in px").toBeGreaterThan(18);
    const moments = await cornerAt(
      page,
      Array.from({ length: 41 }, (_, nth) => nth / 40),
    );
    const rise = Math.max(...[0, 1, 2].map((nth) => {
      const tops = moments.filter(({ wisps }) => wisps[nth].shows > 0.5).map(({ wisps }) => wisps[nth].top);
      return Math.max(...tops) - Math.min(...tops);
    }));
    expect(rise * sizes.perUnit, "how far the steam rises, in px").toBeGreaterThan(4);
    const words = await page.locator("svg.pumpkin .nj-mug-words").evaluate((group: SVGGraphicsElement) => {
      const { x, y, width, height } = group.getBBox();
      return [x + width / 2, y + height / 2] as const;
    });
    expect(await onTopAt(page, 0, ...words), "the mug's words are on top of it").toBe("text");
    expect(await onTopAt(page, 0, 13, 31.6), "the pot is in front of the stem's foot").toBe("nj-soil");
    expect(await onTopAt(page, 0, 42.4, 50.8), "the note is on the desk").toBe("nj-note-small");
    await close();
  });
}

// Drawn at the size it has beside "Thank you" (58 px), so that a measure in px is what a person sees. The box is read in
// full once, and then, at each moment, only the parts that move.
test("the beaver beside Thank you waves its tail on its root, out and in, and blinks, and stays inside its box", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const { beaverThanks } = drawingsOf(["beaverThanks"]);
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-beaver" viewBox="0 0 64 64" width="58" height="58">${art}</svg>`);
  }, beaverThanks);
  const { moments, still } = await page.locator("svg.the-beaver").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, outline, points } = window as unknown as Kit;
    const [tail, blink] = [drawing.querySelector(".nj-wag") as SVGGraphicsElement, drawing.querySelector(".nj-blink") as SVGGraphicsElement];
    const root = points(tail.querySelector("path") as SVGPathElement)[0];
    const eyeMiddles = [...blink.querySelectorAll("circle")].slice(0, 2).map((eye) => [eye.cx.baseVal.value, eye.cy.baseVal.value] as [number, number]);
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    const moves = drawing.getAnimations({ subtree: true });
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
      moments: Array.from({ length: 89 }, (_, nth) => {
        at(50 * nth);
        return {
          time: 50 * nth,
          tailOn: slip(drawing, tail, parent(tail), ...root),
          tailTurn: (Math.atan2(into(drawing, tail).b, into(drawing, tail).a) * 180) / Math.PI,
          eyesInPlace: Math.max(...eyeMiddles.map(([x, y]) => slip(drawing, blink, parent(blink), x, y))),
          eyesOpen: into(parent(blink), blink).d,
          box: outline(drawing, tail),
        };
      }),
    };
  });
  expect(Math.max(-still.left, -still.top, still.right - 64, still.bottom - 64), "inside the box").toBeLessThanOrEqual(0.05);
  for (const { time, tailOn, eyesInPlace, box } of moments) {
    expect(tailOn, `the tail turns on its root at ${time} ms`).toBeLessThan(0.05);
    expect(eyesInPlace, `each eye closes on its middle at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `the waving tail inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  const turns = moments.map(({ tailTurn }) => tailTurn);
  expect(Math.min(...turns), "the tail waves out").toBeLessThan(-10);
  expect(Math.max(...turns), "and in").toBeGreaterThan(5);
  expect(Math.min(...moments.map(({ eyesOpen }) => eyesOpen)), "it blinks").toBeLessThan(0.3);
  expect(moments[0].eyesOpen).toBeCloseTo(1, 3);
  await close();
});

// The outermost ring round the raised tail is the line a person sees against the card. Its paddle's own outline is dark.
// The rings share one oval, so the widest line reaches farthest out; of two as wide, the later one is painted over the
// other, and the one under it does not show.
test("on the dark card, the outermost ring of the tail beside Thank you stands apart from the card", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { beaverThanks } = drawingsOf(["beaverThanks"]);
  const { card, ring } = await page.evaluate((art) => {
    document.documentElement.dataset.theme = "dark";
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-beaver" viewBox="0 0 64 64" width="58" height="58">${art}</svg>`);
    const paddle = document.querySelector("svg.the-beaver .nj-wag .nj-paddle") as SVGEllipseElement;
    const rings = [...(paddle.parentElement as Element).querySelectorAll("ellipse")].map((one) => getComputedStyle(one));
    const outermost = rings.reduce((wide, one) => (Number.parseFloat(one.strokeWidth) >= Number.parseFloat(wide.strokeWidth) ? one : wide));
    const probe = document.createElement("i");
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--card");
    document.body.append(probe);
    return { card: getComputedStyle(probe).color, ring: outermost.stroke };
  }, beaverThanks);
  const light = (colour: string) => {
    const [r, g, b] = (colour.match(/[\d.]+/g) as string[]).slice(0, 3).map((part) => {
      const share = Number(part) / 255;
      return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  expect(light(card), "the card is the dark one").toBeLessThan(0.05);
  expect((Math.max(light(ring), light(card)) + 0.05) / (Math.min(light(ring), light(card)) + 0.05), "the ring against the card").toBeGreaterThan(3);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["CAN'T", "WAIT!"]],
  ["No", ["SAVING YOU", "SOME CAKE!"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the beaver stands behind a sticky note that says ${says.join(" ")}, each word inside the note, its face and teeth above it`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".nj-note")).toBeAttached();
    const { lines, note, face, teeth } = await drawing.evaluate((art) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...art.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        note: box(art.querySelector(".nj-note") as Element),
        face: box(art.querySelector(".nj-face") as Element),
        teeth: box(art.querySelector(".nj-front-teeth") as Element),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(note.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(note.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(note.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(note.bottom);
    }
    expect(face.bottom, "the beaver's face is above the note").toBeLessThanOrEqual(note.top);
    expect(teeth.bottom, "its teeth are above the note").toBeLessThanOrEqual(note.top);
    await close();
  });
}

// What holds what, read from what is painted, from the top down, at 256 px:
// - Walking, the beaver's paw is round the briefcase's handle: at the top of the handle the paw is on top, and the
//   handle's two ends go into the case, which is painted over them.
// - Sledding, its paw is on the sled's handle; its foot rests on the case's top, and so does its body.
// - At the desk, the desk is in front of the beaver wherever they meet; the paw on the desk is painted on the desk's top;
//   the pot stands on the desk's top; the left tooth is painted over its chin; and the tie's knot is right under the
//   point where the collar's two points meet.
test("the beaver holds its briefcase by the handle, sits on it to sled, rests a paw on its desk, and sits behind the desk, beside Thank you and behind each note", async ({
  page,
}) => {
  const drawings = drawingsOf(["beaver", "beaverThanks", "cantWait", "savingYouCake", "atTheDesk"]);
  // Every drawing in the window: a point outside it is not painted.
  await page.setViewportSize({ width: 1600, height: 600 });
  await page.setContent(
    [
      `<svg data-name="walking" viewBox="0 0 100 100" width="256" height="256">${drawings.beaver}</svg>`,
      `<div class="flight-mascot" style="display: inline-block"><svg data-name="sledding" viewBox="0 0 100 100" width="256" height="256">${drawings.beaver}</svg></div>`,
      ...["beaverThanks", "cantWait", "savingYouCake", "atTheDesk"].map((name) => `<svg data-name="${name}" class="desk" viewBox="0 0 64 64" width="256" height="256">${drawings[name]}</svg>`),
    ].join(""),
  );
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate(() => {
    const { shows, points } = window as unknown as Kit;
    const named = (name: string) => document.querySelector(`svg[data-name="${name}"]`) as SVGSVGElement;
    const painted = (drawing: SVGSVGElement, x: number, y: number) =>
      document
        .elementsFromPoint(x, y)
        .filter((shape) => drawing.contains(shape) && shape !== drawing && shows(shape, drawing) > 0.02)
        .map((shape) => shape.getAttribute("class") ?? shape.tagName);
    const onScreen = (part: SVGGraphicsElement, x: number, y: number) => new DOMPoint(x, y).matrixTransform(part.getScreenCTM() as DOMMatrix);
    const at = (drawing: SVGSVGElement, part: SVGGraphicsElement, x: number, y: number) => {
      const { x: px, y: py } = onScreen(part, x, y);
      return painted(drawing, px, py);
    };
    const walking = named("walking");
    const handle = walking.querySelector(".nj-handle") as SVGPathElement;
    const apex = handle.getPointAtLength(handle.getTotalLength() / 2);
    const ends = [points(handle)[0], points(handle).at(-1) as [number, number]];
    const sledding = named("sledding");
    const sledHandle = sledding.querySelector(".nj-sled-handle") as SVGPathElement;
    const sledApex = sledHandle.getPointAtLength(sledHandle.getTotalLength() / 2);
    const caseTop = (sledding.querySelector(".nj-sled-case") as SVGRectElement).y.baseVal.value;
    const foot = sledding.querySelector(".nj-sled-foot") as SVGEllipseElement;
    const desks = [...document.querySelectorAll<SVGSVGElement>("svg.desk")].map((drawing) => {
      const torso = drawing.querySelector(".nj-torso") as SVGGraphicsElement;
      const area = torso.getBoundingClientRect();
      let meet = 0;
      let beaverOver = 0;
      for (let x = Math.ceil(area.left); x < area.right; x += 2)
        for (let y = Math.ceil(area.top); y < area.bottom; y += 2) {
          const order = painted(drawing, x, y);
          const [beaver, desk] = [order.indexOf("nj-torso"), order.findIndex((name) => name.startsWith("nj-desk"))];
          if (beaver < 0 || desk < 0) continue;
          meet++;
          if (beaver < desk) beaverOver++;
        }
      const paw = drawing.querySelector(".nj-desk-paw") as SVGCircleElement;
      const top = drawing.querySelector(".nj-desk-top") as SVGRectElement;
      const teeth = drawing.querySelector(".nj-front-teeth") as SVGRectElement;
      const pot = drawing.querySelector(".nj-desk-pot") as SVGPathElement;
      const collar = drawing.querySelector(".nj-collar") as SVGPathElement;
      const [, pointsMeet] = points(collar);
      return {
        name: drawing.dataset.name,
        meet,
        beaverOver,
        paw: at(drawing, paw, paw.cx.baseVal.value, paw.cy.baseVal.value),
        teeth: at(drawing, teeth, teeth.x.baseVal.value + teeth.width.baseVal.value / 4, teeth.y.baseVal.value + teeth.height.baseVal.value / 2)[0],
        potOff: Math.max(...points(pot).map(([, y]) => y)) - top.y.baseVal.value,
        underCollar: at(drawing, collar, pointsMeet[0], pointsMeet[1] + 0.4)[0],
      };
    });
    return {
      handleTop: at(walking, handle, apex.x, apex.y).slice(0, 2),
      handleEnds: ends.map(([x, y]) => at(walking, handle, x, y)[0]),
      sledHandleTop: at(sledding, sledHandle, sledApex.x, sledApex.y),
      footOff: foot.cy.baseVal.value + foot.ry.baseVal.value - caseTop,
      bodyOff: (({ y, height }) => y + height)((sledding.querySelector(".nj-sled-body") as SVGGraphicsElement).getBBox()) - caseTop,
      desks,
    };
  });
  expect(found.handleTop, "walking, the paw is round the top of the handle").toEqual(["nj-paw", "nj-handle"]);
  expect(found.handleEnds, "the handle's ends go into the case").toEqual(["nj-case", "nj-case"]);
  expect(found.sledHandleTop[0], "sledding, the paw is on top at the handle's top").toBe("nj-sled-paw");
  expect(found.sledHandleTop, "and the handle is under it").toContain("nj-sled-handle");
  expect(Math.abs(found.footOff), "the foot rests on the case's top").toBeLessThan(0.05);
  expect(Math.abs(found.bodyOff), "the body sits on the case's top").toBeLessThan(0.6);
  expect(found.desks.map(({ name }) => name)).toEqual(["beaverThanks", "cantWait", "savingYouCake", "atTheDesk"]);
  for (const { name, meet, beaverOver, paw, teeth, potOff, underCollar } of found.desks) {
    expect(meet, `${name}: the desk and the beaver meet, in px`).toBeGreaterThan(20);
    expect(beaverOver, `${name}: px where the beaver is painted over its desk`).toBe(0);
    expect(paw[0], `${name}: the paw is on top`).toBe("nj-desk-paw");
    expect(paw, `${name}: and the desk's top is under it`).toContain("nj-desk-top");
    expect(teeth, `${name}: the teeth are painted over the chin`).toBe("nj-front-teeth");
    expect(Math.abs(potOff), `${name}: the pot stands on the desk's top`).toBeLessThan(0.05);
    expect(underCollar, `${name}: the tie's knot is right under the collar's points`).toBe("nj-knot");
  }
});

// What lies on a shape stays inside it: each stripe of every tie inside its blade, and each line of every tail's scales
// inside its paddle.
test("every tie's stripes end inside its blade, and every tail's scales inside its paddle", async ({ page }) => {
  const names = ["beaver", "beaverThanks", "cantWait", "savingYouCake", "atTheDesk", "littleBeaver"];
  const drawings = drawingsOf(names);
  await page.setContent(names.map((name) => `<svg data-name="${name}" viewBox="0 0 100 100" width="320" height="320">${drawings[name]}</svg>`).join(""));
  const found = await page.evaluate(() => {
    const name = (element: Element) => (element.closest("svg") as SVGSVGElement).dataset.name;
    // Each point along a line, and each point round it at its half width, in the fill of `shape`, which is drawn in the
    // same group as the line.
    const outside = (line: SVGPathElement, shape: SVGGeometryElement) => {
      const reach = Number(line.getAttribute("stroke-width")) / 2;
      let out = 0;
      for (const piece of (line.getAttribute("d") ?? "").split(/(?=M)/)) {
        const part = document.createElementNS("http://www.w3.org/2000/svg", "path");
        part.setAttribute("d", piece);
        line.parentElement?.appendChild(part);
        const length = part.getTotalLength();
        for (let step = 0; step <= 20; step++) {
          const { x, y } = part.getPointAtLength((length * step) / 20);
          for (let way = 0; way < 16; way++) {
            const angle = (way * Math.PI) / 8;
            if (!shape.isPointInFill(new DOMPoint(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach))) out++;
          }
        }
        part.remove();
      }
      return out;
    };
    const stripes = [...document.querySelectorAll<SVGPathElement>(".nj-stripes")].map((line) => ({
      what: `${name(line)}: a tie's stripes`,
      out: outside(line, line.parentElement?.querySelector(".nj-blade") as SVGPathElement),
    }));
    const scales = [...document.querySelectorAll<SVGPathElement>(".nj-scales")].map((line) => ({
      what: `${name(line)}: a tail's scales`,
      out: outside(line, line.parentElement?.querySelector(".nj-paddle") as SVGEllipseElement),
    }));
    return [...stripes, ...scales];
  });
  expect(found.filter(({ what }) => what.includes("stripes")).length, "every tie: walking, sledding, at the desk four times, and the little one").toBe(7);
  expect(found.filter(({ what }) => what.includes("scales")).length, "every tail").toBe(7);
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
    expect(edges.map(({ says }) => says)).toEqual(["You got this!"]);
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

test("in the email picture, each move turns about the point the drawing has for it: the beaver pops up about the foot of its body, the tail turns on its root, the tie on its knot, and the plant on its soil; every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "new-job");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/new-job.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual(["nj-pic-beaver", "nj-pic-tail", "nj-pic-tie", "nj-pic-plant"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate((moves) => {
    const { points } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (part: SVGGraphicsElement) => (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
    // The point the drawing itself has for each move, as drawn: the middle of the foot of the beaver's body, where the
    // tail's stub starts (its root), the middle of the tie's knot, and where the plant's stem starts, on its soil.
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const knot = one(".nj-pic-tie .nj-knot").getBBox();
    const foot = points(one(".nj-pic-beaver .nj-torso"));
    const joints: Record<string, [number, number]> = {
      "nj-pic-beaver": [(foot[0][0] + (foot.at(-1) as [number, number])[0]) / 2, (foot[0][1] + (foot.at(-1) as [number, number])[1]) / 2],
      "nj-pic-tail": points(one(".nj-pic-tail").querySelector("path") as SVGPathElement)[0],
      "nj-pic-tie": [knot.x + knot.width / 2, knot.y + knot.height / 2],
      "nj-pic-plant": points(one(".nj-pic-plant").querySelector("path") as SVGPathElement)[0],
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

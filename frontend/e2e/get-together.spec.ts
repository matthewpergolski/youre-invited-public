import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { ownSizeOnly } from "./own-size";

// Friends' get-together: a capybara walks with a bird, a turtle, and a frog on its flat back, a foot always on the
// ground. A mouse runs behind them; halfway across it runs up and hops on, as the bird scoots over to make room. In the
// opening flight the capybara swims across the clouds. In the corner, a board game on a picnic blanket: its dice tumble
// and land on new numbers when the capybara reaches the corner. Beside "Thank you", everyone squeezes into one instant
// photo, and after a reply its strip says what the reply means.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'get-together'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
});

// In the capybara's own units (art.tsx): the ground, its flat back and where the back is flat, and the pass.
const GROUND = 98;
const BACK = 56;
const FLAT = { from: 20, to: 64 };
const BOX = 100;
const PASS = 9000;
// The moments of the pass (art.tsx, `gt-mouse` and `gt-scoot`): the mouse runs behind until 40%, runs up until 47%,
// and is on the back from 52%; the bird scoots over from 44% to 48.6%.
const MOUSE_RUNS_UP = 0.4 * PASS;
const MOUSE_HOPS = 0.47 * PASS;
const MOUSE_ON = 0.52 * PASS;
const BIRD_SCOOTS = 0.44 * PASS;
const BIRD_IS_OVER = 0.486 * PASS;
// Both go back to where they began once the pass has left the screen, from 98% to 98.5%.
const BACK_TO_THE_START = 0.98 * PASS;
// What the dice show, a throw at a time (art.tsx, THROWS).
const THROWS = [
  [5, 3],
  [2, 6],
  [6, 4],
];

// The drawings that the page shows outside a page of its own, as the look's file makes them.
const drawingsOf = (names: string[]) =>
  JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        `import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/get-together/art"; process.stdout.write(JSON.stringify(Object.fromEntries(${JSON.stringify(names)}.map((name) => [name, renderToStaticMarkup(art[name])]))))`,
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to the units of `drawing` (any element of a drawing).
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`,
//   when both are drawn at this moment. A joined part that turns about the wrong point leaves its place.
// - `inside(drawing, shape, part, x, y)`: whether the point (x, y) of a part lies in the fill of `shape` at this moment.
// - `outline(drawing, inside, strokes, steps)`: the box of everything in `inside` that shows, in the units of `drawing`,
//   with half the stroke of each line (none with `strokes` false), read at `steps` points along each.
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
  self.slip = (drawing: SVGGraphicsElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => {
    const moved = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    const joined = new DOMPoint(x, y).matrixTransform(into(drawing, on));
    return Math.hypot(moved.x - joined.x, moved.y - joined.y);
  };
  self.inside = (drawing: SVGGraphicsElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => {
    const point = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    return shape.isPointInFill(point.matrixTransform(into(drawing, shape).inverse()));
  };
  self.outline = (drawing: SVGGraphicsElement, inside: Element, strokes = true, steps = 120) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    const shapes = [inside, ...inside.querySelectorAll("path, circle, ellipse, rect")].filter((one) => one.matches("path, circle, ellipse, rect"));
    for (const shape of shapes as SVGGeometryElement[]) {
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
  slip: (drawing: SVGGraphicsElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => number;
  inside: (drawing: SVGGraphicsElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => boolean;
  outline: (drawing: SVGGraphicsElement, inside: Element, strokes?: boolean, steps?: number) => Box;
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
    await expect(page.locator("svg.pumpkin .gt-board")).toBeAttached();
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

// The capybara and its friends at each of `times` (ms) of the pass, with every move of the page held there, and
// `count` frames (2 by default) for the drawing to set the legs by where each one is. The page starts its walk again
// 26 s after the last walk began (Scene.tsx), with a new pass that runs: holdTheWalk (held-walk.ts) holds that one too.
// In pixels on the page: `feet`, the bottom of each of the capybara's feet, and `ground`, the ground line, from the
// drawing's own ground with none of the drawing's own moves; `mouseFeet`, the bottom of each of the mouse's feet;
// `box`, where the drawing is on the screen. In the capybara's own units:
// - `legsOn`: whether each leg's top is in the body;
// - `riders`: for the bird, the turtle, the frog, and the mouse, the box of what shows of each (no strokes), and
//   `birdFeet`, `mouseFeetUnits`: the bottom of each of their feet;
// - `birdBody`, `mouseBody`: the boxes of their round bodies, to see whether they overlap;
// - `drawn`: in the drawing's units, where its ink reaches.
const friendsAt = (page: Page, times: number[], count = 2) =>
  page.evaluate(
    async ({ times, count, GROUND }) => {
      const { into, shows, inside, outline, onPage, holdTheWalk } = window as unknown as Kit & HeldWalk;
      const walker = document.querySelector(".strutter") as HTMLElement;
      const drawing = walker.querySelector("svg") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
      const [placed, body] = [one(".gt-placed"), one<SVGGeometryElement>(".gt-body")];
      const bottoms = (selector: string, root: Element = drawing) =>
        [...root.querySelectorAll<SVGEllipseElement>(selector)].map((foot) => ({ foot, x: foot.cx.baseVal.value, y: foot.cy.baseVal.value + foot.ry.baseVal.value }));
      const feet = bottoms(".gt-step .gt-foot");
      const mouseFeet = bottoms(".gt-mouse-foot");
      const birdLegs = [...drawing.querySelectorAll<SVGPathElement>(".gt-bird-step path")];
      const legs = [...drawing.querySelectorAll<SVGGElement>(".gt-step")].map((leg) => {
        const top = leg.querySelector("rect") as SVGRectElement;
        const [x, y, width, round] = [top.x.baseVal.value, top.y.baseVal.value, top.width.baseVal.value, top.rx.baseVal.value];
        return { leg, corners: [[x + round, y + 0.5], [x + width - round, y + 0.5]] };
      });
      const riders = { bird: one(".gt-scoot"), turtle: one(".gt-turtle"), frog: one(".gt-frog-sits"), mouse: one(".gt-mouse") };
      const found = [];
      for (const [nth, time] of times.entries()) {
        await holdTheWalk(time, count);
        const page = (point: DOMPoint) => onPage(drawing, ...([point.x, point.y] as [number, number]));
        const box = drawing.getBoundingClientRect();
        found.push({
          time,
          going: walker.classList.contains("go"),
          feet: feet.map(({ foot, x, y }) => {
            const { x: px, y: py } = page(new DOMPoint(x, y).matrixTransform(into(drawing, foot)));
            return { x: px, y: py };
          }),
          mouseFeet: mouseFeet.map(({ foot, x, y }) => {
            const { x: px, y: py } = page(new DOMPoint(x, y).matrixTransform(into(drawing, foot)));
            return { x: px, y: py };
          }),
          mouseFeetUnits: mouseFeet.map(({ foot, x, y }) => new DOMPoint(x, y).matrixTransform(into(placed, foot)).y),
          birdFeet: birdLegs.map((leg) => outline(placed, leg, true).bottom),
          birdFeetAt: birdLegs.map((leg) => {
            const end = new DOMPoint(Number(leg.getAttribute("d")?.match(/M(-?[\d.]+)/)?.[1]), 55.6).matrixTransform(into(placed, leg));
            return { x: end.x, y: end.y };
          }),
          ground: onPage(drawing, 0, GROUND).rest.y,
          legsOn: legs.flatMap(({ leg, corners }) => corners.map(([x, y]) => inside(placed, body, leg, x, y))),
          riders: Object.fromEntries(Object.entries(riders).map(([name, rider]) => [name, outline(placed, rider, false, 40)])),
          birdBody: outline(placed, one(".gt-bird"), false, 40),
          mouseBody: outline(placed, one(".gt-mouse-body"), false, 40),
          mouseShows: shows(riders.mouse, drawing),
          drawn: nth === 0 || time % 600 === 0 ? outline(drawing, drawing, true, 40) : null,
          box: { left: box.left, right: box.right },
        });
      }
      return found;
    },
    { times, count, GROUND },
  );

test("as the capybara walks, a foot is always on the ground line and none goes below it; its legs stay under its body; the bird, the turtle, and the frog sit on its flat back the whole way; the mouse runs on the ground behind it, hops up, and rides on its back; all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .gt-placed")).toBeAttached({ timeout: 15_000 });
  const moments = await friendsAt(
    page,
    Array.from({ length: 151 }, (_, nth) => Math.min(nth * 60, 8999)),
  );
  const onTheBack = (box: Box) => box.bottom >= BACK - 0.6 && box.bottom <= BACK + 1.2 && box.left >= FLAT.from - 6 && box.right <= FLAT.to + 6;
  for (const { time, feet, ground, legsOn, riders, mouseFeetUnits, mouseBody, mouseShows, birdFeet, drawn, box } of moments) {
    expect(Math.abs(Math.max(...feet.map(({ y }) => y)) - ground), `a foot on the ground line at ${time} ms`).toBeLessThan(0.5);
    for (const [nth, foot] of feet.entries()) expect(foot.y - ground, `foot ${nth} not below the ground at ${time} ms`).toBeLessThan(0.5);
    expect(legsOn, `each leg's top in the body at ${time} ms`).toEqual(legsOn.map(() => true));
    for (const name of ["bird", "turtle", "frog"] as const) expect(onTheBack(riders[name]), `the ${name} on the back at ${time} ms: ${JSON.stringify(riders[name])}`).toBe(true);
    expect(Math.abs(Math.max(...birdFeet) - BACK), `a foot of the bird's on the back at ${time} ms`).toBeLessThan(0.3);
    for (const foot of birdFeet) expect(foot, `the bird's feet not below the back at ${time} ms`).toBeLessThan(BACK + 0.3);
    expect(mouseShows, `the mouse shows at ${time} ms`).toBe(1);
    const mouseFoot = Math.max(...mouseFeetUnits);
    if (time <= MOUSE_HOPS) expect(Math.abs(mouseFoot - GROUND), `the mouse's feet on the ground at ${time} ms`).toBeLessThan(0.3);
    else if (time > BACK_TO_THE_START) expect(box.left, `the friends have left the screen when the mouse goes back, at ${time} ms`).toBeGreaterThan(1280);
    else if (time >= MOUSE_ON) {
      expect(Math.abs(mouseFoot - BACK), `the mouse's feet on the back at ${time} ms`).toBeLessThan(0.3);
      expect(mouseBody.left >= FLAT.from - 6 && mouseBody.right <= FLAT.to, `the mouse on the back at ${time} ms: ${JSON.stringify(mouseBody)}`).toBe(true);
    } else expect(mouseFoot, `the mouse in the air, above the ground, at ${time} ms`).toBeLessThan(GROUND);
    if (drawn) expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside the box at ${time} ms: ${JSON.stringify(drawn)}`).toBeLessThanOrEqual(0);
  }
  const grounds = moments.map(({ ground }) => ground);
  expect(Math.max(...grounds) - Math.min(...grounds), "the ground line stays where it is").toBeLessThan(0.5);
  for (const nth of moments[0].feet.keys()) {
    const lifts = moments.map(({ feet, ground }) => ground - feet[nth].y);
    expect(Math.max(...lifts), `foot ${nth} lifts`).toBeGreaterThan(2);
    expect(Math.min(...lifts), `foot ${nth} comes down`).toBeLessThan(0.5);
  }
  await close();
});

test("halfway across, the bird scoots over before the mouse lands, so the mouse lands where the bird sat; the bird's feet step on the back as it scoots, and it stands on both feet before and after; the mouse's hop joins its run and ends on the back", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 390);
  await expect(page.locator(".strutter.go .gt-placed")).toBeAttached({ timeout: 15_000 });
  const moments = await friendsAt(
    page,
    Array.from({ length: 121 }, (_, nth) => 3300 + nth * 12.5),
  );
  const at = (time: number) => moments.reduce((near, one) => (Math.abs(one.time - time) < Math.abs(near.time - time) ? one : near));
  const overlap = (one: Box, two: Box) => one.left < two.right && two.left < one.right;
  const landed = at(MOUSE_ON);
  expect(overlap(landed.mouseBody, landed.birdBody), "the mouse and the bird side by side once it has landed").toBe(false);
  expect(overlap(landed.mouseBody, at(BIRD_SCOOTS - 100).birdBody), "the mouse lands where the bird sat before it scooted").toBe(true);
  expect(at(BIRD_IS_OVER).birdBody.left, "the bird has scooted before the mouse comes down").toBeGreaterThan(at(MOUSE_ON - 300).mouseBody.right - 6);
  // The bird's legs step only as it scoots: each foot lifts off the back, and comes down.
  const scooting = moments.filter(({ time }) => time > BIRD_SCOOTS && time < BIRD_IS_OVER);
  for (const nth of [0, 1]) {
    const lifts = scooting.map(({ birdFeetAt }) => BACK - 0.4 - birdFeetAt[nth].y);
    expect(Math.max(...lifts), `the bird's foot ${nth} lifts as it scoots`).toBeGreaterThan(0.5);
  }
  for (const time of [BIRD_SCOOTS - 200, MOUSE_ON + 300]) {
    const still = at(time);
    for (const [nth, foot] of still.birdFeetAt.entries()) expect(Math.abs(foot.y - (BACK - 0.4)), `the bird's foot ${nth} down at ${time} ms`).toBeLessThan(0.05);
  }
  // The hop joins the run: from one moment to the next (12.5 ms), the mouse moves a little, never jumps.
  const steps = moments.slice(1).map((one, nth) => Math.hypot(one.mouseBody.left - moments[nth].mouseBody.left, one.mouseBody.bottom - moments[nth].mouseBody.bottom));
  expect(Math.max(...steps), "the mouse never jumps from one moment to the next, in the capybara's units").toBeLessThan(2.2);
  expect(Math.abs(Math.max(...landed.mouseFeetUnits) - BACK), "the hop ends with the mouse's feet on the back").toBeLessThan(0.3);
  await close();
});

// A foot that is down stays where it is on the ground until it lifts: each run of moments in which a foot is down
// (`ground` less than 0.25 px from it) keeps it within 1.5 px on the page. The page's pass takes 9 s on every screen, so
// the capybara walks faster on a wider one.
const plantedRuns = (moments: { time: number; ground: number }[], feetOf: (moment: never) => Point[]) =>
  feetOf(moments[0] as never).map((_, nth) => {
    const runs: { time: number; x: number }[][] = [];
    let run: { time: number; x: number }[] = [];
    for (const moment of moments) {
      const foot = feetOf(moment as never)[nth];
      if (moment.ground - foot.y < 0.25) run.push({ time: moment.time, x: foot.x });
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
  test(`${width} wide, as the capybara walks and the mouse runs behind it and up to it, a foot that is down stays put on the ground: none skates; the mouse runs up and hops on while all of it is on the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gt-placed")).toBeAttached({ timeout: 15_000 });
    // Where the mouse runs behind, then runs up: 1 s, a moment each 10 ms.
    const moments = await friendsAt(
      page,
      Array.from({ length: 101 }, (_, nth) => 3300 + nth * 10),
    );
    for (const { time, going, box } of moments) {
      expect(going, `the pass is on at ${time} ms`).toBe(true);
      expect(box.left >= 0 && box.right <= width, `the friends are on the screen at ${time} ms`).toBe(true);
    }
    expect(moments[100].box.left - moments[0].box.left, "the capybara walks").toBeGreaterThan(width / 20);
    for (const [who, feetOf] of [
      ["the capybara", (moment: { feet: Point[] }) => moment.feet],
      ["the mouse", (moment: { mouseFeet: Point[] }) => moment.mouseFeet],
    ] as const) {
      for (const [nth, runs] of plantedRuns(moments, feetOf as (moment: never) => Point[]).entries()) {
        expect(runs.length, `${who}: foot ${nth} is put down`).toBeGreaterThan(0);
        for (const { from, to, slides } of runs) expect(slides, `${width} wide, ${who}, foot ${nth}, down from ${from} to ${to} ms: how far it slides, in px`).toBeLessThan(1.5);
      }
    }
    // The hop and the landing, on the screen too.
    const hop = await friendsAt(page, [MOUSE_HOPS, (MOUSE_HOPS + MOUSE_ON) / 2, MOUSE_ON]);
    for (const { time, box } of hop) expect(box.left >= 0 && box.right <= width, `the mouse's hop is on the screen at ${time} ms`).toBe(true);
    await close();
  });
}

test("with less motion, the capybara's legs keep still, all five friends ride together, and the dice keep their faces, even when a pass is asked for", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await page.evaluate(() => {
    const walker = document.querySelector(".strutter") as Element;
    const corner = document.querySelector("svg.pumpkin") as Element;
    return {
      legs: [...walker.querySelectorAll(".gt-step, .gt-mouse-step, .gt-bird-step")].map((part) => part.getAttribute("transform")),
      moves: walker.getAnimations({ subtree: true }).length + corner.getAnimations({ subtree: true }).length,
      mouse: getComputedStyle(walker.querySelector(".gt-mouse") as Element).transform,
      bird: getComputedStyle(walker.querySelector(".gt-scoot") as Element).transform,
      faces: [...corner.querySelectorAll(".gt-die")].map((die) => Number((die.querySelector(".gt-now") as SVGElement).dataset.face)),
    };
  });
  expect(still).toEqual({ legs: Array(8).fill(null), moves: 0, mouse: "none", bird: "none", faces: THROWS[0] });
  await close();
});

// In the opening flight the friends cross the clouds in 2.4 s: about three times as fast as at the bottom. Legs that
// stepped there would flutter, so the capybara swims: its legs paddle by their style, not by the distance, and the
// clouds splash at its feet. All five ride on its back.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, in the opening flight, the capybara swims across the clouds: its legs paddle on their tops, the clouds splash, and all five friends ride`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width, true);
    const mascot = page.locator(".flight-mascot");
    await expect(mascot).toHaveClass(/rolls/);
    await page.waitForFunction(() => document.querySelector(".voyage")?.classList.contains("in-clouds"), null, { timeout: 20_000 });
    const moments = await mascot.evaluate(async (crossing) => {
      const { into, shows, outline, slip, frames } = window as unknown as Kit;
      const drawing = crossing.querySelector(".mascot-art") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      const moves = [...crossing.getAnimations(), ...drawing.getAnimations({ subtree: true })].map((move) => ({ move, from: Number(move.currentTime) }));
      const placed = drawing.querySelector(".gt-placed") as SVGGraphicsElement;
      const legs = [...drawing.querySelectorAll<SVGGElement>(".gt-step")];
      const found = [];
      for (let nth = 0; nth <= 30; nth++) {
        for (const { move, from } of moves) move.currentTime = from + nth * 40;
        await frames(1);
        found.push({
          splash: shows(drawing.querySelector(".gt-splash") as Element, drawing),
          turns: legs.map((leg) => {
            const matrix = into(leg.parentElement as unknown as SVGGraphicsElement, leg);
            return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
          }),
          // Each leg's top, in the middle, stays where it is joined to the body.
          tops: legs.map((leg) => {
            const top = leg.querySelector("rect") as SVGRectElement;
            return slip(placed, leg, leg.parentElement as unknown as SVGGraphicsElement, top.x.baseVal.value + top.width.baseVal.value / 2, top.y.baseVal.value + 1);
          }),
          mouse: getComputedStyle(drawing.querySelector(".gt-mouse") as Element).transform,
          drawn: outline(drawing, drawing, true, 30),
          left: drawing.getBoundingClientRect().left,
        });
      }
      return found;
    });
    expect(moments[30].left - moments[0].left, "the friends cross").toBeGreaterThan(width / 8);
    for (const [nth, { splash, tops, mouse, drawn }] of moments.entries()) {
      expect(splash, `the clouds splash at moment ${nth}`).toBe(1);
      for (const [leg, off] of tops.entries()) expect(off, `leg ${leg} paddles on its top at moment ${nth}`).toBeLessThan(1.6);
      expect(mouse, `the mouse rides at moment ${nth}`).toBe("none");
      expect(Math.max(-drawn.left, -drawn.top, drawn.right - BOX, drawn.bottom - BOX), `inside its box at moment ${nth}`).toBeLessThanOrEqual(0);
    }
    for (const leg of moments[0].turns.keys()) {
      const turns = moments.map(({ turns }) => turns[leg]);
      expect(Math.max(...turns) - Math.min(...turns), `leg ${leg} paddles, in degrees`).toBeGreaterThan(10);
    }
    await close();
  });
}

// The corner when the pass is held at each of `times`: whether the dice are tumbling, whether the corner makes room,
// what each die shows, where the right edge of the friends' drawing is, and the corner's box (with its own entry and
// sway held still).
const cornerAsItPasses = (page: Page, times: number[]) =>
  page.evaluate(async (times) => {
    const { holdTheWalk } = window as unknown as HeldWalk;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const drawing = document.querySelector(".strutter svg") as SVGSVGElement;
    const found = [];
    for (const time of times) {
      await holdTheWalk(time, 3);
      const [at, by] = [corner.getBoundingClientRect(), drawing.getBoundingClientRect()];
      found.push({
        time,
        tumbling: (corner.querySelector(".gt-dice") as Element).classList.contains("gt-tumble"),
        room: corner.classList.contains("making-room"),
        faces: [...corner.querySelectorAll(".gt-die")].map((die) => Number((die.querySelector(".gt-now") as SVGElement).dataset.face)),
        right: by.right,
        left: by.left,
        corner: { left: at.left, width: at.width },
      });
    }
    return found;
  }, times);

for (const width of [320, 390, 1280]) {
  test(`${width} wide, the dice tumble once a pass, when the capybara reaches the corner and is on the screen, and land on the next throw`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gt-placed")).toBeAttached({ timeout: 15_000 });
    const moments = await cornerAsItPasses(
      page,
      Array.from({ length: 91 }, (_, nth) => nth * 100),
    );
    const first = moments.findIndex(({ tumbling }) => tumbling);
    expect(first, "the dice tumble in the pass").toBeGreaterThan(0);
    const [before, then] = [moments[first - 1], moments[first]];
    expect(before.faces, "before the capybara comes, the first throw").toEqual(THROWS[0]);
    expect(before.right, `not before it reaches the corner (${before.time} ms)`).toBeLessThan(before.corner.left + before.corner.width / 3);
    expect(then.right, `when it reaches the corner (${then.time} ms)`).toBeGreaterThanOrEqual(then.corner.left + then.corner.width / 3);
    expect(then.left, `it is on the screen (${then.time} ms)`).toBeLessThan(width);
    expect(then.faces, "the dice land on the next throw").toEqual(THROWS[1]);
    expect(moments.slice(first).every(({ faces }) => faces.join() === THROWS[1].join()), "one throw a pass").toBe(true);
    await close();
  });
}

test("the next pass throws again: the dice show the throw after", async ({ browser, baseURL }) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 390);
  await expect(page.locator(".strutter.go .gt-placed")).toBeAttached({ timeout: 15_000 });
  const every = Array.from({ length: 91 }, (_, nth) => nth * 100);
  const one = await cornerAsItPasses(page, every);
  expect(one.at(-1)?.faces).toEqual(THROWS[1]);
  // A new pass, as the page starts one (Scene.tsx): the walker's `go` comes off and back on.
  await page.evaluate(async () => {
    const walker = document.querySelector(".strutter") as HTMLElement;
    walker.classList.remove("go");
    void walker.offsetWidth;
    walker.classList.add("go");
  });
  const two = await cornerAsItPasses(page, every);
  expect(two[0].faces, "the new pass starts with the throw the last one left").toEqual(THROWS[1]);
  expect(two.at(-1)?.faces, "and ends on the throw after it").toEqual(THROWS[2]);
  await close();
});

// At the foot of the page the card ends above the corner, and the corner makes room (`CornerPass`, scene.ts).
test("at the foot of the page, the game slides up out of the capybara's way, and its dice tumble there, up, when the capybara reaches it", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 390);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator(".strutter.go .gt-placed")).toBeAttached({ timeout: 15_000 });
  const moments = await cornerAsItPasses(
    page,
    Array.from({ length: 91 }, (_, nth) => nth * 100),
  );
  const first = moments.findIndex(({ tumbling }) => tumbling);
  expect(first, "the dice tumble in the pass").toBeGreaterThan(0);
  const then = moments[first];
  expect(moments[first - 1].right, "not before it reaches the corner").toBeLessThan(moments[first - 1].corner.left + moments[first - 1].corner.width / 3);
  expect(then.right, `when it reaches the corner (${then.time} ms)`).toBeGreaterThanOrEqual(then.corner.left + then.corner.width / 3);
  expect(then.room, `the game is up out of the capybara's way as its dice tumble (${then.time} ms)`).toBe(true);
  expect(then.faces, "the dice land on the next throw").toEqual(THROWS[1]);
  await close();
});

// The dice's own tumble, held at `share` of its 0.9 s, in the corner's units: where each die's front face is, and which
// face shows.
const tumbleAt = (page: Page, shares: number[]) =>
  page.evaluate(
    ({ shares }) => {
      const { into, shows, outline } = window as unknown as Kit;
      const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
      corner.style.animation = "none";
      const dice = corner.querySelector(".gt-dice") as SVGGElement;
      dice.classList.remove("gt-tumble");
      // A throw, as the corner makes one: each die's face goes, and the next face up comes.
      for (const die of dice.querySelectorAll<SVGGElement>(".gt-die")) {
        const was = die.querySelector(".gt-now") as SVGGElement;
        was.classList.replace("gt-now", "gt-was");
        die.querySelector(`.gt-face-${(Number(was.dataset.face) % 6) + 1}`)?.classList.add("gt-now");
      }
      void dice.getBoundingClientRect();
      dice.classList.add("gt-tumble");
      const moves = dice.getAnimations({ subtree: true });
      return shares.map((share) => {
        for (const move of moves) {
          move.pause();
          move.currentTime = 900 * share;
        }
        return {
          share,
          moves: moves.length,
          faces: [...dice.querySelectorAll<SVGGElement>(".gt-die")].map((die) => ({
            was: shows(die.querySelector(".gt-was") as Element, corner),
            now: shows(die.querySelector(".gt-now") as Element, corner),
            top: (({ y }) => new DOMPoint(0, y).matrixTransform(into(corner, die.querySelector(".gt-die-face") as SVGGraphicsElement)).y)(
              (die.querySelector(".gt-die-face") as SVGGraphicsElement).getBBox(),
            ),
          })),
          box: outline(corner, corner, true, 30),
        };
      });
    },
    { shares },
  );

test("in its tumble the dice hop up and come down where they were; the face each showed goes at the top of the hop and the new one comes; all of it stays inside the corner", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await tumbleAt(
    page,
    Array.from({ length: 46 }, (_, nth) => nth / 45),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  const [first, last] = [moments[0], moments[moments.length - 1]];
  for (const nth of [0, 1]) {
    const tops = moments.map(({ faces }) => faces[nth].top);
    expect(first.faces[nth].top - Math.min(...tops), `die ${nth} hops, in the corner's units`).toBeGreaterThan(5);
    expect(last.faces[nth].top, `die ${nth} comes down where it was`).toBeCloseTo(first.faces[nth].top, 1);
    for (const { share, faces } of moments) {
      if (share > 0.01 && share < 0.39) expect(faces[nth], `die ${nth} shows its old face at ${share.toFixed(2)}`).toMatchObject({ was: 1, now: 0 });
      if (share > 0.41) expect(faces[nth], `die ${nth} shows its new face at ${share.toFixed(2)}`).toMatchObject({ was: 0, now: 1 });
    }
    expect(Math.min(...moments.filter(({ share }) => share > 0.3 && share < 0.5).map(({ faces }) => faces[nth].top)), `die ${nth} changes face near the top of its hop`).toBeLessThan(first.faces[nth].top - 5);
  }
  for (const { share, box } of moments)
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share.toFixed(2)}`).toBeLessThanOrEqual(0.05);
  await close();
});

// The phone's corner is 58 px wide, so the dice, their pips, the board, and the pawns must be drawn large enough to
// see there; each is painted where it belongs.
for (const width of [320, 390]) {
  test(`${width} wide, the dice, their pips, the board, and the pawns are large enough to see in the corner; the dice and the board lie on the blanket, and the pawns stand on the board`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    const found = await page.locator("svg.pumpkin").evaluate((corner: SVGSVGElement) => {
      const { inside } = window as unknown as Kit;
      corner.style.animation = "none";
      for (const move of corner.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = 0;
      }
      const perUnit = corner.getBoundingClientRect().width / corner.viewBox.baseVal.width;
      const box = (element: Element) => (element as SVGGraphicsElement).getBBox();
      const [blanket, board] = [corner.querySelector(".gt-blanket") as SVGGeometryElement, corner.querySelector(".gt-board") as SVGGeometryElement];
      const faces = [...corner.querySelectorAll(".gt-die-face")] as SVGGraphicsElement[];
      const pawns = [...corner.querySelectorAll(".gt-pawn")] as SVGGraphicsElement[];
      const pip = corner.querySelector(".gt-now circle") as SVGCircleElement;
      const near = (part: SVGGraphicsElement, dx: number) => {
        const { x, y, width, height } = part.getBBox();
        return [x + width * dx, y + height - 0.3] as [number, number];
      };
      return {
        perUnit,
        die: Math.min(...faces.map((face) => box(face).width)) * perUnit,
        pip: 2 * pip.r.baseVal.value * perUnit,
        board: box(board).width * perUnit,
        pawn: Math.min(...pawns.map((pawn) => box(pawn).height)) * perUnit,
        diceOnBlanket: faces.flatMap((face) => [0.05, 0.95].map((dx) => inside(corner, blanket, face, ...near(face, dx)))),
        boardOnBlanket: [0.02, 0.98].map((dx) => inside(corner, blanket, board, ...near(board as SVGGraphicsElement, dx))),
        pawnsOnBoard: pawns.map((pawn) => inside(corner, board, pawn, ...near(pawn, 0.5))),
      };
    });
    expect(found.perUnit * 64, "the corner's width, in px").toBeLessThan(70);
    expect(found.die, "a die's face, in px").toBeGreaterThan(8);
    expect(found.pip, "a pip, in px").toBeGreaterThan(1.8);
    expect(found.board, "the board, in px").toBeGreaterThan(24);
    expect(found.pawn, "a pawn's height, in px").toBeGreaterThan(8);
    expect(found.diceOnBlanket, "the dice lie on the blanket").toEqual([true, true, true, true]);
    expect(found.boardOnBlanket, "the board lies on the blanket").toEqual([true, true]);
    expect(found.pawnsOnBoard, "the pawns stand on the board").toEqual([true, true]);
    await close();
  });
}

test("with less motion the corner keeps still; with motion a pawn hops on its square once in each 4 s turn, and the turn ends as it starts, inside the corner", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const still = await aGuest(browser, baseURL, "reduce");
  expect(await still.page.locator("svg.pumpkin").evaluate((corner) => corner.getAnimations({ subtree: true }).filter((one) => (one as CSSAnimation).animationName !== "settle").length)).toBe(0);
  await still.close();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await page.locator("svg.pumpkin").evaluate((corner: SVGSVGElement) => {
    const { outline, into } = window as unknown as Kit;
    corner.style.animation = "none";
    const pawn = corner.querySelector(".gt-hop") as SVGGraphicsElement;
    const moves = pawn.getAnimations();
    return Array.from({ length: 81 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = (4000 * nth) / 80;
      }
      return { durations: moves.map((move) => Number(move.effect?.getComputedTiming().duration)), up: into(corner, pawn).f, box: outline(corner, corner, true, 20) };
    });
  });
  for (const duration of moments[0].durations) expect(4000 % duration, `a loop of ${duration} ms fits the corner's 4 s turn`).toBe(0);
  const ups = moments.map(({ up }) => up);
  expect(Math.max(...ups) - Math.min(...ups), "the pawn hops, in the corner's units").toBeGreaterThan(2);
  expect(moments[80].up).toBeCloseTo(moments[0].up, 3);
  for (const { box } of moments) expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64)).toBeLessThanOrEqual(0.05);
  await close();
});

// Drawn at the size it has beside "Thank you" (58 px). The photo's frame is painted last, round its window, so what is
// too wide for the window is cut by it, and nothing is drawn past the frame's outer edge.
test("beside Thank you, the bird hops on the capybara's head and comes back down on it, the frog waves on its shoulder, and all of it stays inside the photo's frame", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const { photoThanks } = drawingsOf(["photoThanks"]);
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-photo" viewBox="0 0 64 64" width="58" height="58">${art}</svg>`);
  }, photoThanks);
  const found = await page.locator("svg.the-photo").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, outline, points, inside } = window as unknown as Kit;
    const [bob, wave, frame] = [".gt-bob", ".gt-wave", ".gt-photo"].map((name) => drawing.querySelector(name) as SVGGraphicsElement);
    const head = drawing.querySelector(".gt-head") as SVGGeometryElement;
    const shoulder = points(wave.querySelector("path") as SVGPathElement)[0];
    const feet = [...bob.querySelectorAll<SVGPathElement>("path")].slice(0, 2);
    const moves = drawing.getAnimations({ subtree: true });
    const content = [...drawing.children].filter((one) => one !== frame && one.tagName !== "style");
    return Array.from({ length: 49 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = (2400 * nth) / 48;
      }
      return {
        lift: -into(drawing, bob).f,
        // The bottom of each foot, a hair below it, in the head: the bird stands on the head.
        onHead: feet.map((foot) => {
          const [x] = points(foot)[0];
          return inside(drawing, head, foot, x, 57);
        }),
        shoulder: slip(drawing, wave, wave.parentElement as unknown as SVGGraphicsElement, ...shoulder),
        turn: (Math.atan2(into(drawing, wave).b, into(drawing, wave).a) * 180) / Math.PI,
        content: content.map((one) => outline(drawing, one, true, 20)),
        frame: outline(drawing, frame, false, 20),
      };
    });
  });
  const lifts = found.map(({ lift }) => lift);
  expect(Math.max(...lifts), "the bird hops, in the drawing's units").toBeGreaterThan(1.5);
  for (const [nth, { lift, onHead, shoulder, content, frame }] of found.entries()) {
    if (lift < 0.01) expect(onHead, `the bird stands on the head at moment ${nth}`).toEqual([true, true]);
    expect(shoulder, `the frog's arm on its shoulder at moment ${nth}`).toBeLessThan(0.05);
    for (const box of content)
      expect(
        Math.max(frame.left - box.left, frame.top - box.top, box.right - frame.right, box.bottom - frame.bottom),
        `inside the frame's outer edge at moment ${nth}`,
      ).toBeLessThanOrEqual(0.05);
  }
  const turns = found.map(({ turn }) => turn);
  expect(Math.max(...turns) - Math.min(...turns), "the frog waves, in degrees").toBeGreaterThan(15);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["MISS", "YOU!"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the photo's strip says ${says.join(" ")}, each word on the strip under the picture, inside the frame`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const sign = page.locator(".thanks-turkey svg");
    await expect(sign.locator(".gt-caption text")).toHaveCount(2);
    const found = await sign.evaluate((drawing: SVGSVGElement) => {
      const { outline } = window as unknown as Kit;
      const sky = (drawing.querySelector(".gt-sky") as SVGGraphicsElement).getBBox();
      const frame = outline(drawing, drawing.querySelector(".gt-photo") as Element, false, 20);
      return {
        lines: [...drawing.querySelectorAll<SVGTextElement>(".gt-caption text")].map((line) => {
          const { x, y, width, height } = line.getBBox();
          return { says: line.textContent, left: x, top: y, right: x + width, bottom: y + height };
        }),
        window: sky.y + sky.height,
        frame,
        size: drawing.getBoundingClientRect().width,
      };
    });
    expect(found.lines.map(({ says }) => says)).toEqual([...says]);
    for (const line of found.lines) {
      expect(line.top, `${line.says} under the picture`).toBeGreaterThanOrEqual(found.window);
      expect(Math.max(found.frame.left - line.left, line.right - found.frame.right, line.bottom - found.frame.bottom), `${line.says} inside the frame`).toBeLessThanOrEqual(0);
    }
    expect(found.size, "the photo beside Thank you, in px").toBeGreaterThan(70);
    await close();
  });
}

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

test("in the email picture, the photo tips on its foot, and each move of a part happens about the point the drawing has for it: the bird hops on the head, the mouse pops up on the back, and the frog's arm waves on its shoulder; every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "get-together");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/get-together.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual([undefined, "gt-pic-bird", "gt-pic-mouse", "gt-pic-arm"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate((moves) => {
    const { points } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (part: SVGGraphicsElement) => (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
    const shoulder = points(drawing.querySelector(".gt-pic-arm path") as SVGPathElement)[0];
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
        // A move that turns names the joint it turns on; one that only moves names none.
        const turns = /rotate/.test(pose.transform ?? "");
        part.style.transform = "";
        return {
          part: move.part,
          pose: pose.transform,
          out: Math.max(...corners.flatMap(({ x, y }) => [-x, x - 64, -y, y - 64])),
          originOff: turns ? Math.hypot(ox - shoulder[0], oy - shoulder[1]) : 0,
        };
      }),
    );
  }, card?.motion.moves.filter(({ part }) => part) ?? []);
  for (const { part, pose, out, originOff } of found) {
    expect(out, `${part} inside the picture at ${pose}`).toBeLessThanOrEqual(0.5);
    expect(originOff, `${part} turns about the drawing's own point`).toBeLessThan(0.05);
  }
});

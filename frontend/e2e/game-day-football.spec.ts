import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { ownSizeOnly } from "./own-size";

// Game day, football: a corgi in a helmet runs the ball across in its mouth, a paw always on the ground, and once a
// pass it tosses the ball up and catches it; in the corner, an old TV shows a kick through the posts, "GOOD!", and the
// home score going up; beside "Thank you", a zebra referee blows its whistle with both arms up, and after a reply it
// stands behind a sideline sign that says what the reply means.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'game-day-football'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
});

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to its drawing's.
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`,
//   when both are drawn at this moment. A joined part that turns about the wrong point leaves its place.
// - `inside(drawing, shape, part, x, y)`: whether the point (x, y) of a part lies in the fill of `shape` at this moment.
// - `outline(drawing, inside)`: the box of everything in `inside` that shows, with half the stroke of each line, in the
//   drawing's units.
// - `middle(drawing, part)`: the middle of a part's own box, in the drawing's units, with its moves on it.
// - `points(path)`: the points a path's `d` names, in order.
// - `onScreen(drawing, x, y)`: where a point of a drawing is on the screen, read from the drawing's box and its view
//   box (Safari's getScreenCTM leaves out the page's moves of the element the drawing is in).
// - `onPage(drawing, x, y)`: where a point of a drawing is on the page with every move on it: the moves of the element
//   it is in, and the drawing's own (its CSS transform about its transform origin). `rest`: where the point would be
//   with none of the drawing's own moves, on the line it stands on.
// - `frames(n)`: a promise of n frames from now.
function kit() {
  const self = window as unknown as Record<string, unknown>;
  const into = (drawing: SVGSVGElement, part: SVGGraphicsElement) =>
    (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
  const seen = (element: Element, root: Element) => {
    let shows = 1;
    for (let one: Element | null = element; one && one !== root.parentElement; one = one.parentElement) shows *= Number(getComputedStyle(one).opacity);
    return shows > 0.02;
  };
  self.into = into;
  self.slip = (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => {
    const moved = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    const joined = new DOMPoint(x, y).matrixTransform(into(drawing, on));
    return Math.hypot(moved.x - joined.x, moved.y - joined.y);
  };
  self.inside = (drawing: SVGSVGElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => {
    const point = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    return shape.isPointInFill(point.matrixTransform(into(drawing, shape).inverse()));
  };
  self.outline = (drawing: SVGSVGElement, inside: Element) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of inside.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
      const style = getComputedStyle(shape);
      if (!seen(shape, drawing) || (style.fill === "none" && style.stroke === "none")) continue;
      const matrix = into(drawing, shape);
      const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(matrix.a, matrix.b)) / 2;
      const length = shape.getTotalLength();
      for (let step = 0; step <= 120; step++) {
        const { x, y } = shape.getPointAtLength((length * step) / 120).matrixTransform(matrix);
        [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
      }
    }
    return { left, top, right, bottom };
  };
  self.middle = (drawing: SVGSVGElement, part: SVGGraphicsElement) => {
    const { x, y, width, height } = part.getBBox();
    return new DOMPoint(x + width / 2, y + height / 2).matrixTransform(into(drawing, part));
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
  self.onScreen = (drawing: SVGSVGElement, x: number, y: number) => {
    const box = drawing.getBoundingClientRect();
    const view = drawing.viewBox.baseVal;
    const scale = Math.min(box.width / view.width, box.height / view.height);
    return {
      x: box.left + (box.width - view.width * scale) / 2 + (x - view.x) * scale,
      y: box.top + (box.height - view.height * scale) / 2 + (y - view.y) * scale,
    };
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
    // The drawing's box on the page is the box round its four turned corners; from it, where its untouched box is.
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
  slip: (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => number;
  inside: (drawing: SVGSVGElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => boolean;
  outline: (drawing: SVGSVGElement, inside: Element) => Box;
  middle: (drawing: SVGSVGElement, part: SVGGraphicsElement) => Point;
  points: (path: SVGPathElement) => [number, number][];
  onScreen: (drawing: SVGSVGElement, x: number, y: number) => Point;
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
    await expect(page.locator("svg.pumpkin .gdf-screen")).toBeAttached();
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

// The corgi at each of `times` (ms) of the pass, with every move of the page held there, and `count` frames (2 by
// default) for the drawing to set its legs by where the corgi is.
// - `paws`: in pixels on the page, where the bottom of each paw is (x and y), with the walker's moves and the drawing's
//   own on it; `ground`: where the line the paws stand on is, read from the paws as drawn, with none of the drawing's
//   own moves.
// In the drawing's units:
// - `legsOn`: whether each leg's top is in the body; `earsOn`: whether each ear's base is in the helmet or on the
//   head; `tailOn`: how far the tail's root has come off the body.
// - `ball`: the ball's middle, and how far it has moved off its place in the mouth; `helmetTop`: the top of the helmet.
// - `drawn`: where the corgi's ink reaches; `box`: where it is on the screen.
const corgiAt = (page: Page, times: number[], count = 2) =>
  page.evaluate(async ({ times, count }) => {
    const { into, slip, inside, outline, middle, points, onScreen, onPage, holdTheWalk } = window as unknown as Kit & HeldWalk;
    const walker = document.querySelector(".strutter") as HTMLElement;
    const corgi = walker.querySelector("svg") as SVGSVGElement;
    for (const move of document.getAnimations()) move.pause();
    const one = <T extends SVGGraphicsElement>(name: string) => corgi.querySelector(name) as T;
    const [body, head, ball, helmet, tail] = [one<SVGGeometryElement>(".gdf-body"), one<SVGGeometryElement>(".gdf-head"), one(".gdf-ball"), one<SVGGeometryElement>(".gdf-helmet"), one(".gdf-tail")];
    const paws = [...corgi.querySelectorAll<SVGEllipseElement>(".gdf-paw")].map((paw) => ({
      paw,
      x: paw.cx.baseVal.value,
      y: paw.cy.baseVal.value + paw.ry.baseVal.value,
    }));
    // Each leg's top: the two top corners of its first shape, as drawn.
    const legs = [...corgi.querySelectorAll<SVGGElement>(".gdf-step")].map((leg) => {
      const top = leg.querySelector("rect") as SVGRectElement;
      const [x, y, width, round] = [top.x.baseVal.value, top.y.baseVal.value, top.width.baseVal.value, top.rx.baseVal.value];
      return { leg, corners: [[x + round, y], [x + width - round, y]] };
    });
    const ears = [".gdf-ear-far", ".gdf-ear-near"].map((name) => {
      const part = one(name);
      const outline = points(part.querySelector("path") as SVGPathElement);
      return { part, base: [outline[0], outline[outline.length - 1]] };
    });
    const tailRoot = points(tail.querySelector("path") as SVGPathElement)[0];
    const { x: bx, y: by, width: bw, height: bh } = ball.getBBox();
    const inMouth = [bx + bw / 2, by + bh / 2] as const;
    const found = [];
    for (const time of times) {
      await holdTheWalk(time, count);
      const drawn = outline(corgi, corgi);
      const [from, to] = [onScreen(corgi, drawn.left, drawn.top), onScreen(corgi, drawn.right, drawn.bottom)];
      const at = middle(corgi, ball);
      found.push({
        time,
        paws: paws.map(({ paw, x, y }) => {
          const { x: px, y: py } = new DOMPoint(x, y).matrixTransform(into(corgi, paw));
          const { x: left, y: top } = onPage(corgi, px, py);
          return { x: left, y: top };
        }),
        ground: Math.max(...paws.map(({ x, y }) => onPage(corgi, x, y).rest.y)),
        legsOn: legs.flatMap(({ leg, corners }) => corners.map(([x, y]) => inside(corgi, body, leg, x, y))),
        earsOn: ears.flatMap(({ part, base }) => base.map(([x, y]) => inside(corgi, helmet, part, x, y) || inside(corgi, head, part, x, y))),
        tailOn: slip(corgi, tail, body, ...tailRoot),
        ball: { x: at.x, y: at.y, off: slip(corgi, ball, ball.parentElement as unknown as SVGGraphicsElement, ...inMouth) },
        helmetTop: new DOMPoint(0, helmet.getBBox().y).matrixTransform(into(corgi, helmet)).y,
        drawn,
        box: { left: from.x, right: to.x },
      });
    }
    return found;
  }, { times, count });

test("as the corgi runs, a paw is always on the ground line and none goes below it, it does not rock, its legs stay under its body, its ears in its helmet and its tail on its rump, the ball stays in its mouth, and all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .gdf-ball")).toBeAttached({ timeout: 15_000 });
  const moments = await corgiAt(
    page,
    Array.from({ length: 226 }, (_, nth) => Math.min(nth * 40, 8999)),
  );
  for (const { time, paws, ground, legsOn, earsOn, tailOn, drawn } of moments) {
    expect(Math.abs(Math.max(...paws.map(({ y }) => y)) - ground), `a paw on the ground line at ${time} ms`).toBeLessThan(0.5);
    for (const [nth, paw] of paws.entries()) expect(paw.y - ground, `paw ${nth} not below the ground at ${time} ms`).toBeLessThan(0.5);
    expect(legsOn, `each leg's top in the body at ${time} ms`).toEqual(legsOn.map(() => true));
    expect(earsOn, `each ear in the helmet at ${time} ms`).toEqual([true, true, true, true]);
    expect(tailOn, `the tail on its rump at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-drawn.left, -drawn.top, drawn.right - 110, drawn.bottom - 80), `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  const grounds = moments.map(({ ground }) => ground);
  expect(Math.max(...grounds) - Math.min(...grounds), "the ground line stays where it is").toBeLessThan(0.5);
  // It runs: each paw lifts off the ground and comes down again.
  for (const nth of moments[0].paws.keys()) {
    const lifts = moments.map(({ paws, ground }) => ground - paws[nth].y);
    expect(Math.max(...lifts), `paw ${nth} lifts`).toBeGreaterThan(2);
    expect(Math.min(...lifts), `paw ${nth} comes down`).toBeLessThan(0.5);
  }
  // Outside the toss, the ball is in its mouth.
  const held = moments.filter(({ time }) => time < 3600 || time > 5100);
  expect(Math.max(...held.map(({ ball }) => ball.off)), "the ball in its mouth outside the toss").toBeLessThan(1.2);
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, once in each pass, with the pass, the corgi tosses the ball up over its helmet and catches it in its mouth, while the corgi is on the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gdf-ball")).toBeAttached({ timeout: 15_000 });
    const starts = await page.evaluate(async () => {
      const walker = document.querySelector(".strutter") as HTMLElement;
      const strut = walker.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as Animation;
      const toss = (walker.querySelector("svg") as SVGSVGElement)
        .getAnimations({ subtree: true })
        .filter((move) => (move as CSSAnimation).animationName === "gdf-toss");
      await Promise.all([strut, ...toss].map((move) => move.ready));
      return toss.map((move) => Math.abs(Number(move.startTime) - Number(strut.startTime)));
    });
    expect(starts.length, "the toss runs").toBe(1);
    expect(starts[0], "the toss starts with the pass").toBeLessThan(1);
    // The legs are not read here: no frames for them.
    const moments = await corgiAt(
      page,
      Array.from({ length: 181 }, (_, nth) => Math.min(nth * 50, 8999)),
      0,
    );
    const up = moments.filter(({ ball }) => ball.off > 2);
    expect(up.length, "the ball is up a while").toBeGreaterThan(5);
    const runs = up.filter(({ time }, nth) => nth === 0 || time - up[nth - 1].time > 60).length;
    expect(runs, "it tosses the ball once in the pass").toBe(1);
    expect(Math.min(...up.map(({ ball, helmetTop }) => ball.y - helmetTop)), "the ball goes up over the helmet").toBeLessThan(-4);
    for (const { time, box } of up) expect(box.left >= 0 && box.right <= width, `the corgi is on the screen at ${time} ms`).toBe(true);
    for (const at of [moments[0], moments[moments.length - 1]]) expect(at.ball.off, "the ball in its mouth at the start and the end of the pass").toBeLessThan(0.01);
    await close();
  });
}

// A paw that is down stays where it is on the ground until it lifts: each run of moments in which a paw is down
// (`ground` less than 0.25 px from it) keeps it within 1.5 px on the page. The page's pass takes 9 s on every screen, so
// the corgi runs faster on a wider one.
const plantedRuns = (moments: { time: number; paws: Point[]; ground: number }[]) =>
  moments[0].paws.map((_, nth) => {
    const runs: { time: number; x: number }[][] = [];
    let run: { time: number; x: number }[] = [];
    for (const { time, paws, ground } of moments) {
      if (ground - paws[nth].y < 0.25) run.push({ time, x: paws[nth].x });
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
  test(`${width} wide, as the corgi runs across the bottom, a paw that is down stays put on the ground: the corgi does not skate`, async ({ browser, baseURL }) => {
    // Two frames at each of 81 moments.
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .gdf-ball")).toBeAttached({ timeout: 15_000 });
    // In the middle of the pass, where the corgi is on the screen: 0.8 s, a moment each 10 ms.
    const moments = await corgiAt(
      page,
      Array.from({ length: 81 }, (_, nth) => 4000 + nth * 10),
    );
    expect(moments[80].box.left - moments[0].box.left, "the corgi runs").toBeGreaterThan(width / 20);
    for (const [nth, runs] of plantedRuns(moments).entries()) {
      expect(runs.length, `paw ${nth} is put down`).toBeGreaterThan(0);
      for (const { from, to, slides } of runs) expect(slides, `${width} wide, paw ${nth}, down from ${from} to ${to} ms: how far it slides, in px`).toBeLessThan(1.5);
    }
    await close();
  });
}

// In the opening flight the corgi crosses the clouds in 2.4 s, at `min(300px, 62vw)` wide: faster than at the bottom,
// and at another size. Each move of the page goes on by the same time at each moment.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, in the opening flight, as the corgi runs across the clouds, a paw that is down stays put: the corgi does not skate`, async ({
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
      const { into, onPage, frames } = window as unknown as Kit;
      const corgi = crossing.querySelector(".mascot-art") as SVGSVGElement;
      const across = crossing.getAnimations().find((move) => (move as CSSAnimation).animationName === "cross-the-clouds") as Animation;
      for (const move of document.getAnimations()) move.pause();
      const moves = [...crossing.getAnimations(), ...corgi.getAnimations({ subtree: true })].map((move) => ({ move, from: Number(move.currentTime) }));
      const paws = [...corgi.querySelectorAll<SVGEllipseElement>(".gdf-paw")].map((paw) => ({ paw, x: paw.cx.baseVal.value, y: paw.cy.baseVal.value + paw.ry.baseVal.value }));
      // From 40% of the crossing, where the corgi is well on the screen: a moment each 4 ms.
      const start = 200 + 2400 * 0.4 - Number(across.currentTime);
      const found = [];
      for (let nth = 0; nth <= 80; nth++) {
        for (const { move, from } of moves) move.currentTime = from + start + nth * 4;
        await frames(2);
        found.push({
          time: Math.round(start + nth * 4),
          paws: paws.map(({ paw, x, y }) => {
            const { x: px, y: py } = new DOMPoint(x, y).matrixTransform(into(corgi, paw));
            const { x: left, y: top } = onPage(corgi, px, py);
            return { x: left, y: top };
          }),
          ground: Math.max(...paws.map(({ x, y }) => onPage(corgi, x, y).rest.y)),
          left: corgi.getBoundingClientRect().left,
        });
      }
      return found;
    });
    expect(moments[80].left - moments[0].left, "the corgi crosses").toBeGreaterThan(width / 20);
    for (const [nth, runs] of plantedRuns(moments).entries()) {
      expect(runs.length, `paw ${nth} is put down`).toBeGreaterThan(0);
      for (const { from, to, slides } of runs) expect(slides, `${width} wide, paw ${nth}, down from ${from} to ${to} ms: how far it slides, in px`).toBeLessThan(1.5);
    }
    await close();
  });
}

// With less motion the page shows no crosser at all (styles.css), so nothing of it is measured on the screen: its own
// moves are read from its styles.
test("with less motion, the corgi's legs and ball keep still, even when a pass is asked for", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await page.locator(".strutter").evaluate((walker) => ({
    ball: getComputedStyle(walker.querySelector(".gdf-ball") as Element).animationName,
    legs: [...walker.querySelectorAll(".gdf-step")].map((leg) => [getComputedStyle(leg).animationName, leg.getAttribute("transform")]),
    moves: walker.getAnimations({ subtree: true }).length,
  }));
  expect(still).toEqual({ ball: "none", legs: Array(4).fill(["none", null]), moves: 0 });
  await close();
});

// The corner, with its moves held at `share` of its 8 s turn (`null`: as the page shows it now), in its own units. The
// corner's own entry and sway are held still, so only its drawing moves.
const cornerAt = (page: Page, shares: (number | null)[]) =>
  page.evaluate((shares) => {
    const { into, slip, outline, middle, points } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => corner.querySelector(name) as T;
    const [antenna, kick, good, screen, post] = [one(".gdf-antenna"), one(".gdf-kick"), one(".gdf-good"), one<SVGRectElement>(".gdf-screen"), one<SVGPathElement>(".gdf-post")];
    // The antenna's root: where its first rod starts. The posts: the crossbar is the level line, the uprights the
    // lines that rise from its ends.
    const root = points(antenna.querySelector("path") as SVGPathElement)[0];
    const bar = points(post).filter(([, y], nth, all) => nth > 0 && all[nth - 1][1] === y)[0];
    const crossbarY = bar[1];
    const uprights = points(post).filter(([, y]) => y < crossbarY).map(([x]) => x);
    const area = { left: screen.x.baseVal.value, top: screen.y.baseVal.value, right: screen.x.baseVal.value + screen.width.baseVal.value, bottom: screen.y.baseVal.value + screen.height.baseVal.value };
    const shows = (element: Element) => Number(getComputedStyle(element).opacity);
    const score = (number: string) => [...corner.querySelectorAll("text")].find((text) => text.textContent === number) as SVGTextElement;
    const perUnit = corner.getBoundingClientRect().width / corner.viewBox.baseVal.width;
    return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 8000 * share;
        }
      const turned = into(corner, antenna);
      const ball = middle(corner, kick);
      const ballBox = outline(corner, kick);
      const banner = outline(corner, good);
      return {
        share,
        moves: moves.length,
        antennaRoot: slip(corner, antenna, antenna.parentElement as unknown as SVGGraphicsElement, ...root),
        antennaTurn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI,
        kick: { shows: shows(kick), x: ball.x, y: ball.y, box: ballBox, size: Math.max(ballBox.right - ballBox.left, ballBox.bottom - ballBox.top) * perUnit },
        crossbarY,
        uprights: [Math.min(...uprights), Math.max(...uprights)],
        good: { shows: shows(good), box: banner, height: (banner.bottom - banner.top) * perUnit },
        seven: shows(score("7")),
        ten: shows(score("10")),
        area,
        perUnit,
        box: outline(corner, corner),
      };
    });
  }, shares);

// What the corner shows on top at the middle of `part`, with its moves held at `share` of its turn: the class of the
// first shape from the top that the page paints there and that can be seen, or `part` when that shape is in it. A
// shape painted later is on top. The corner takes no pointer, so here it does, for the page to find its shapes.
const onTopAt = (page: Page, share: number, part: string) =>
  page.evaluate(
    ({ share, part }) => {
      const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
      corner.style.animation = "none";
      corner.style.pointerEvents = "auto";
      for (const move of corner.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = 8000 * share;
      }
      const seen = (element: Element) => {
        let shows = 1;
        for (let one: Element | null = element; one && one !== corner.parentElement; one = one.parentElement) shows *= Number(getComputedStyle(one).opacity);
        return shows > 0.02;
      };
      const { left, top, width, height } = (corner.querySelector(part) as Element).getBoundingClientRect();
      const first = document.elementsFromPoint(left + width / 2, top + height / 2).find((shape) => shape !== corner && corner.contains(shape) && seen(shape));
      return first?.closest(part) ? part : (first?.getAttribute("class") ?? first?.tagName ?? "nothing");
    },
    { share, part },
  );

// The kick and GOOD! show on top of the screen: at a moment in the middle of each.
async function kickAndGoodOnTop(page: Page, moments: Awaited<ReturnType<typeof cornerAt>>) {
  const kicked = moments.filter(({ kick }) => kick.shows > 0.98);
  const good = moments.filter(({ good }) => good.shows > 0.98);
  expect(await onTopAt(page, Number(kicked[Math.floor(kicked.length / 2)].share), ".gdf-kick"), "the kick is on top of the screen").toBe(".gdf-kick");
  expect(await onTopAt(page, Number(good[Math.floor(good.length / 2)].share), ".gdf-good"), "GOOD! is on top of the screen").toBe(".gdf-good");
}

test("with less motion, the corner keeps still: no kick and no GOOD! show, the antenna stands straight, and the score is 7 to 3", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const [still] = await cornerAt(page, [null]);
  expect({ moves: still.moves, kick: still.kick.shows, good: still.good.shows, seven: still.seven, ten: still.ten, antenna: still.antennaTurn }).toEqual({
    moves: 0,
    kick: 0,
    good: 0,
    seven: 1,
    ten: 0,
    antenna: 0,
  });
  await expect(page.locator("svg.pumpkin text")).toHaveText(["HOME", "7", "10", "AWAY", "3", "GOOD!"]);
  await close();
});

test("once a turn, a kick sails up the screen over the crossbar between the posts; GOOD! comes up only after it is through, and the home score goes from 7 to 10 and back by the turn's end; the antenna sways on its root; all inside the screen and the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  // Safari's engine takes up to 30 s to read 401 moments and each shape's outline.
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 401 }, (_, nth) => nth / 400),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { share, antennaRoot, kick, good, area, box } of moments) {
    expect(antennaRoot, `the antenna on its root at ${share}`).toBeLessThan(0.01);
    if (kick.shows > 0.02)
      expect(
        kick.box.left >= area.left && kick.box.right <= area.right && kick.box.top >= area.top && kick.box.bottom <= area.bottom,
        `the kick inside the screen at ${share}`,
      ).toBe(true);
    if (good.shows > 0.02)
      expect(good.box.left >= area.left && good.box.right <= area.right && good.box.top >= area.top && good.box.bottom <= area.bottom, `GOOD! inside the screen at ${share}`).toBe(true);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share}`).toBeLessThanOrEqual(0.05);
  }
  const kicked = moments.filter(({ kick }) => kick.shows > 0.5);
  const outs = kicked.filter(({ share }, nth) => nth === 0 || share - kicked[nth - 1].share > 0.01).length;
  expect(outs, "one kick a turn").toBe(1);
  // Through the posts: the first moment it is over the crossbar, it is between the uprights.
  const over = moments.find(({ kick, crossbarY }) => kick.shows > 0.5 && kick.y < crossbarY);
  expect(over, "the kick goes over the crossbar").toBeTruthy();
  const [left, right] = over?.uprights ?? [0, 0];
  expect(Number(over?.kick.x) > left && Number(over?.kick.x) < right, "between the uprights").toBe(true);
  expect(kicked[0].kick.y, "it starts below the crossbar").toBeGreaterThan(kicked[0].crossbarY);
  const goodFirst = moments.find(({ good }) => good.shows > 0.05);
  expect(Number(goodFirst?.share), "GOOD! comes up only after the kick is through").toBeGreaterThan(Number(over?.share));
  const ten = moments.filter(({ ten }) => ten > 0.5);
  expect(ten.length, "the score reads 10 a while").toBeGreaterThan(10);
  expect(ten[0].share, "the score goes up once the kick is good").toBeGreaterThanOrEqual(Number(over?.share));
  for (const { share, seven, ten } of moments) expect(seven + ten, `one home score at a time at ${share}`).toBeCloseTo(1, 5);
  const turns = moments.map(({ antennaTurn }) => antennaTurn);
  expect(Math.max(...turns) - Math.min(...turns), "the antenna sways").toBeGreaterThan(3);
  const [first, last] = [moments[0], moments[moments.length - 1]];
  expect({ kick: last.kick.shows, good: last.good.shows, seven: last.seven, antenna: last.antennaTurn.toFixed(2) }).toEqual({
    kick: first.kick.shows,
    good: first.good.shows,
    seven: first.seven,
    antenna: first.antennaTurn.toFixed(2),
  });
  await kickAndGoodOnTop(page, moments);
  await close();
});

// The phone's corner is 58 px wide, so the kick and GOOD! must be drawn large enough to read there.
for (const width of [320, 390]) {
  test(`${width} wide, the kick and GOOD! show on top of the screen, large enough to see in the corner, and the kick travels well up the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    const moments = await cornerAt(
      page,
      Array.from({ length: 401 }, (_, nth) => nth / 400),
    );
    const kicked = moments.filter(({ kick }) => kick.shows > 0.98);
    expect(kicked.length, "the kick shows a while").toBeGreaterThan(5);
    expect(Math.max(...kicked.map(({ kick }) => kick.size)), "the ball's size on the screen as it is kicked, in px").toBeGreaterThan(6);
    const travel = (Math.max(...kicked.map(({ kick }) => kick.y)) - Math.min(...kicked.map(({ kick }) => kick.y))) * kicked[0].perUnit;
    expect(travel, "how far the kick goes up the screen, in px").toBeGreaterThan(10);
    const good = moments.filter(({ good }) => good.shows > 0.98);
    expect(good.length, "GOOD! shows a while").toBeGreaterThan(5);
    expect(Math.max(...good.map(({ good }) => good.height)), "GOOD!'s banner height on the screen, in px").toBeGreaterThan(8);
    await kickAndGoodOnTop(page, moments);
    await close();
  });
}

test("the zebra beside Thank you waves both arms on its shoulders, twitches an ear on its head, blinks, and blows its whistle, and stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The drawing beside "Thank you", as the page draws it, beside the page's own (whose style it shares).
  const art = execFileSync(
    "bun",
    ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { zebraThanks } from "./src/themes/game-day-football/art"; process.stdout.write(renderToStaticMarkup(zebraThanks))'],
    { encoding: "utf8" },
  );
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-zebra" viewBox="0 0 64 64" width="128" height="128">${art}</svg>`);
  }, art);
  const moments = await page.locator("svg.the-zebra").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, inside, outline, points } = window as unknown as Kit;
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const [head, shoulders, ear, blink, tweet] = [one<SVGGeometryElement>(".gdf-head"), one<SVGGeometryElement>(".gdf-shoulders"), one(".gdf-twitch"), one(".gdf-blink"), one(".gdf-tweet")];
    const arms = [one(".gdf-arm-left"), one(".gdf-arm-right")].map((arm) => ({ arm, root: points(arm.querySelector("path") as SVGPathElement)[0] }));
    const earBase = (() => {
      const outline = points(ear.querySelector("path") as SVGPathElement);
      return [outline[0], outline[outline.length - 1]];
    })();
    const eyeMiddles = [...blink.querySelectorAll("circle")].slice(0, 2).map((eye) => [eye.cx.baseVal.value, eye.cy.baseVal.value] as [number, number]);
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    const turn = (part: SVGGraphicsElement) => (Math.atan2(into(drawing, part).b, into(drawing, part).a) * 180) / Math.PI;
    const moves = drawing.getAnimations({ subtree: true });
    return Array.from({ length: 193 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 25 * nth;
      }
      return {
        time: 25 * nth,
        armsOn: arms.map(({ arm, root }) => slip(drawing, arm, parent(arm), ...root)),
        armsFromShoulders: arms.map(({ arm, root }) => inside(drawing, shoulders, arm, ...root)),
        armTurns: arms.map(({ arm }) => turn(arm)),
        earOnHead: earBase.map(([x, y]) => inside(drawing, head, ear, x, y)),
        earTurn: turn(ear),
        eyesInPlace: Math.max(...eyeMiddles.map(([x, y]) => slip(drawing, blink, parent(blink), x, y))),
        eyesOpen: into(drawing, blink).d,
        tweet: Number(getComputedStyle(tweet).opacity),
        box: outline(drawing, drawing),
      };
    });
  });
  for (const { time, armsOn, armsFromShoulders, earOnHead, eyesInPlace, box } of moments) {
    for (const off of armsOn) expect(off, `each arm turns on its shoulder at ${time} ms`).toBeLessThan(0.05);
    expect(armsFromShoulders, `each arm comes out of the shoulders at ${time} ms`).toEqual([true, true]);
    expect(earOnHead, `the ear on its head at ${time} ms`).toEqual([true, true]);
    expect(eyesInPlace, `each eye closes on its middle at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  for (const side of [0, 1]) {
    const turns = moments.map(({ armTurns }) => armTurns[side]);
    expect(Math.max(...turns) - Math.min(...turns), `arm ${side} waves`).toBeGreaterThan(6);
  }
  expect(Math.max(...moments.map(({ earTurn }) => Math.abs(earTurn))), "the ear twitches").toBeGreaterThan(8);
  expect(Math.min(...moments.map(({ eyesOpen }) => eyesOpen)), "it blinks").toBeLessThan(0.3);
  expect(moments[0].eyesOpen).toBeCloseTo(1, 3);
  const tweets = moments.map(({ tweet }) => tweet);
  expect(Math.max(...tweets) > 0.9 && Math.min(...tweets) < 0.05, "the whistle's sound comes and goes").toBe(true);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU AT", "KICKOFF!"]],
  ["No", ["NEXT GAME,", "THEN!"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the zebra stands behind a sideline sign that says ${says.join(" ")}, each word inside the sign's border`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".gdf-sign")).toBeAttached();
    const { lines, edge, muzzle } = await drawing.evaluate((art) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...art.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        edge: box(art.querySelector(".gdf-sign-edge") as Element),
        muzzle: box(art.querySelector(".gdf-muzzle") as Element),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(edge.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(edge.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(edge.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(edge.bottom);
    }
    expect(muzzle.bottom, "the zebra's face is above the sign").toBeLessThanOrEqual(edge.top);
    await close();
  });
}

// Behind the sign the zebra is placed smaller, and its arms still wave. Each arm turns about its shoulder only if the
// point it turns about is given where the arm is drawn.
test("after a reply, with motion, the zebra behind the sign waves both arms on its shoulders, and the zebra itself stands upright and does not turn", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await reply(page, "Yes");
  const drawing = page.locator(".thanks-turkey.holds-sign svg");
  await expect(drawing.locator(".gdf-sign")).toBeAttached();
  const moments = await drawing.evaluate((drawing: SVGSVGElement) => {
    const { into, slip, inside, points } = window as unknown as Kit;
    const shoulders = drawing.querySelector(".gdf-shoulders") as SVGGeometryElement;
    const arms = [".gdf-arm-left", ".gdf-arm-right"].map((name) => {
      const arm = drawing.querySelector(name) as SVGGraphicsElement;
      return { arm, root: points(arm.querySelector("path") as SVGPathElement)[0] };
    });
    const turn = (part: SVGGraphicsElement) => (Math.atan2(into(drawing, part).b, into(drawing, part).a) * 180) / Math.PI;
    const moves = drawing.getAnimations({ subtree: true });
    return Array.from({ length: 97 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 25 * nth;
      }
      return {
        time: 25 * nth,
        armsOn: arms.map(({ arm, root }) => slip(drawing, arm, shoulders, ...root)),
        armsFromShoulders: arms.map(({ arm, root }) => inside(drawing, shoulders, arm, ...root)),
        armTurns: arms.map(({ arm }) => turn(arm)),
        zebraTurn: turn(shoulders),
      };
    });
  });
  for (const { time, armsOn, armsFromShoulders, zebraTurn } of moments) {
    for (const off of armsOn) expect(off, `each arm turns on its shoulder at ${time} ms`).toBeLessThan(0.05);
    expect(armsFromShoulders, `each arm comes out of the shoulders at ${time} ms`).toEqual([true, true]);
    expect(Math.abs(zebraTurn), `the zebra stands upright at ${time} ms`).toBeLessThan(0.01);
  }
  for (const side of [0, 1]) {
    const turns = moments.map(({ armTurns }) => armTurns[side]);
    expect(Math.max(...turns) - Math.min(...turns), `arm ${side} waves`).toBeGreaterThan(6);
  }
  await close();
});

// Every football: the falling ones, the one in the corgi's mouth (at the bottom, in the link's picture, and by the
// maker's line), and the kick on the TV. Each white stripe, with its round ends, lies inside the leather and off its
// dark edge.
test("on every football, the white stripes end inside the leather", async ({ page }) => {
  const drawings = JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        'import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/game-day-football/art"; const all = { bigFootball: art.bigFootball, smallFootball: art.smallFootball, small: art.small[0], corgi: art.corgi, tvCorner: art.tvCorner, kickoff: art.kickoff, littleCorgi: art.littleCorgi }; process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(all).map(([name, drawing]) => [name, renderToStaticMarkup(drawing)]))))',
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;
  await page.setContent(Object.entries(drawings).map(([name, art]) => `<svg data-name="${name}" viewBox="0 0 110 80" width="440" height="320">${art}</svg>`).join(""));
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate(() =>
    [...document.querySelectorAll<SVGPathElement>(".gdf-stripes")].map((stripes) => {
      const leather = stripes.parentElement?.querySelector(".gdf-leather") as SVGPathElement;
      const reach = Number(stripes.getAttribute("stroke-width")) / 2 + Number(leather.getAttribute("stroke-width")) / 2;
      const length = stripes.getTotalLength();
      let out = 0;
      for (let step = 0; step <= 40; step++) {
        const { x, y } = stripes.getPointAtLength((length * step) / 40);
        for (let way = 0; way < 16; way++) {
          const angle = (way * Math.PI) / 8;
          if (!leather.isPointInFill(new DOMPoint(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach))) out++;
        }
      }
      return { drawing: (stripes.closest("svg") as SVGSVGElement).dataset.name, out };
    }),
  );
  expect(found.map(({ drawing }) => drawing)).toEqual(["bigFootball", "smallFootball", "small", "corgi", "tvCorner", "kickoff", "littleCorgi"]);
  for (const { drawing, out } of found) expect(out, `${drawing}: points of a white stripe outside the leather or on its edge`).toBe(0);
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn.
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
        // The corner is drawn in front of what falls, so a bubble that passes into its box is hidden behind it. Its box
        // is read at rest: on a fresh page it is still dropping into place.
        const sign = document.querySelector("svg.pumpkin") as SVGSVGElement;
        sign.style.animation = "none";
        const corner = sign.getBoundingClientRect();
        sign.style.animation = "";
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
    expect(edges.map(({ says }) => says)).toEqual(["Pass the chips!"]);
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

test("in the email picture, each move turns about the point the drawing has for it: the corgi about its back paw on the ground, the tail on its root, the ear on its base, and the ball about its middle; every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "game-day-football");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/game-day-football.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual(["gdf-pic-corgi", "gdf-pic-tail", "gdf-pic-ball", "gdf-pic-ear"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate((moves) => {
    const { points } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (part: SVGGraphicsElement) => (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
    // The point the drawing itself has for each move, as drawn: the bottom of the back paw (the lowest of the paws on the
    // left), the tail's root (where its outline starts), the ear's base (the middle of the first and the last corner of
    // its outline), and the middle of the ball.
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const paws = [...drawing.querySelectorAll<SVGEllipseElement>(".gdf-pic-corgi .gdf-paw")];
    const back = paws.reduce((most, paw) => (paw.cx.baseVal.value < most.cx.baseVal.value ? paw : most));
    const ear = points(one(".gdf-pic-ear").querySelector("path") as SVGPathElement);
    const ballBox = one(".gdf-pic-ball").getBBox();
    const joints: Record<string, [number, number]> = {
      "gdf-pic-corgi": [back.cx.baseVal.value, back.cy.baseVal.value + back.ry.baseVal.value],
      "gdf-pic-tail": points(one(".gdf-pic-tail").querySelector("path") as SVGPathElement)[0],
      "gdf-pic-ear": [(ear[0][0] + ear[ear.length - 1][0]) / 2, (ear[0][1] + ear[ear.length - 1][1]) / 2],
      "gdf-pic-ball": [ballBox.x + ballBox.width / 2, ballBox.y + ballBox.height / 2],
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

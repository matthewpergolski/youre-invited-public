import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { openAsHost } from "./open-host";
import { ownSizeOnly } from "./own-size";
import { pickLook } from "./pick-look";

// The retirement: a tortoise in a sun hat rolls across in a deckchair on wheels and throws a paper plane ahead once a
// pass; in the corner, a "Gone fishing" sign sways over a pond where a fish jumps and something nibbles; beside "Thank
// you", the tortoise tips its sun hat.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'retirement'"], { env: onThisMachine(), stdio: "pipe" });
});

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to its drawing's.
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`,
//   when both are drawn at this moment. A joined part that turns about the wrong point leaves its place.
// - `outline(drawing, inside)`: the box of everything in `inside` that shows, with half the stroke of each line, in the
//   drawing's units.
// - `words(lines)`: each line of words that `lines` selects in the drawings, with how it reads against the shape it is drawn on: the last shape painted before it whose fill holds the middle of the line.
// - `frames(n)`: a promise of n frames from now.
// - `onScreen(drawing, x, y)`: where a point of a drawing is on the screen, read from the drawing's box and its view
//   box (Safari's getScreenCTM leaves out the page's moves of the element the drawing is in).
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
  const light = (colour: string) => {
    const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
      const value = Number(part) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  self.words = (lines: string) =>
    [...document.querySelectorAll<SVGTextElement>(lines)].map((line) => {
      const drawing = line.ownerSVGElement as SVGSVGElement;
      const { x, y, width, height } = line.getBBox();
      const middle = new DOMPoint(x + width / 2, y + height / 2).matrixTransform(into(drawing, line));
      const under = [...drawing.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")]
        .filter((shape) => shape.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING)
        .filter(
          (shape) =>
            getComputedStyle(shape).fill !== "none" && seen(shape, drawing) && shape.isPointInFill(middle.matrixTransform(into(drawing, shape).inverse())),
        )
        .at(-1);
      const ink = light(getComputedStyle(line).fill);
      const ground = under ? light(getComputedStyle(under).fill) : Number.NaN;
      return { words: line.textContent, on: under?.getAttribute("class") ?? under?.tagName, contrast: (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05) };
    });
  self.onScreen = (drawing: SVGSVGElement, x: number, y: number) => {
    const box = drawing.getBoundingClientRect();
    const view = drawing.viewBox.baseVal;
    const scale = Math.min(box.width / view.width, box.height / view.height);
    return {
      x: box.left + (box.width - view.width * scale) / 2 + (x - view.x) * scale,
      y: box.top + (box.height - view.height * scale) / 2 + (y - view.y) * scale,
    };
  };
  self.frames = (count: number) =>
    new Promise<void>((done) => {
      const next = (left: number) => (left ? requestAnimationFrame(() => next(left - 1)) : done());
      next(count);
    });
}
type Box = { left: number; top: number; right: number; bottom: number };
type Kit = {
  into: (drawing: SVGSVGElement, part: SVGGraphicsElement) => DOMMatrix;
  slip: (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => number;
  outline: (drawing: SVGSVGElement, inside: Element) => Box;
  words: (lines: string) => { words: string | null; on: string | undefined; contrast: number }[];
  frames: (count: number) => Promise<void>;
  onScreen: (drawing: SVGSVGElement, x: number, y: number) => { x: number; y: number };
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
    await expect(page.locator("svg.pumpkin .rt-sign")).toBeAttached();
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

// The chair at each of `times` (ms) of the pass, with every move of the page held there, and `frames` frames (3 by
// default) given to `Wheels` to turn the wheels. In screen pixels:
// - `wheels`: each wheel's middle, its radius, its turn in degrees, and the screen's point of the ground under it.
// - `ground`: where the drawing's ground line (y 70) is on the screen.
// In the drawing's units: `slips`, how far each joined part has come off its place (the neck in the shell, the feet at
// the hips, the shoulder, the flag on its pole), and `inHand`, how far the plane's tail is from the hand while it is
// held; `outside`, how far the chair's ink goes past its box.
const chairAt = (page: Page, times: number[], frames = 3) =>
  page.evaluate(
    async ({ times, count }) => {
    const { into, slip, outline, onScreen, holdTheWalk } = window as unknown as Kit & HeldWalk;
    const roller = document.querySelector(".strutter") as HTMLElement;
    const chair = roller.querySelector("svg") as SVGSVGElement;
    for (const move of document.getAnimations()) move.pause();
    const one = <T extends SVGGraphicsElement>(name: string) => chair.querySelector(name) as T;
    const [nod, kicks, arm, flag, plane] = [one(".rt-nod"), [...chair.querySelectorAll<SVGGElement>(".rt-kick")], one(".rt-throw"), one(".rt-flutter"), one(".rt-plane")];
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    const found = [];
    for (const time of times) {
      await holdTheWalk(time, count);
      const wheels = [...chair.querySelectorAll<SVGGElement>(".rt-wheel")].map((wheel) => {
        const rim = wheel.previousElementSibling as SVGCircleElement;
        const box = rim.getBoundingClientRect();
        const turn = Number(/rotate\(([-\d.]+)/.exec(wheel.getAttribute("transform") ?? "")?.[1] ?? Number.NaN);
        return {
          x: box.left + box.width / 2,
          bottom: box.bottom,
          r: box.height / 2,
          turn,
          ground: onScreen(chair, rim.cx.baseVal.value, 70).y,
          hub: slip(chair, wheel, parent(wheel), rim.cx.baseVal.value, rim.cy.baseVal.value),
        };
      });
      const thrown = Number(getComputedStyle(plane).opacity);
      const turned = into(chair, arm);
      const drawn = outline(chair, chair);
      const [from, to] = [onScreen(chair, drawn.left, drawn.top), onScreen(chair, drawn.right, drawn.bottom)];
      found.push({
        time,
        wheels,
        rocks: getComputedStyle(chair).animationName,
        slips: [
          slip(chair, nod, parent(nod), 56, 25),
          ...kicks.map((kick) => slip(chair, kick, parent(kick), 97, 40)),
          slip(chair, arm, parent(arm), 70, 28),
          slip(chair, flag, parent(flag), 27.6, -6),
          slip(chair, flag, parent(flag), 28.2, 2.6),
        ],
        armTurn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI,
        inHand: slip(chair, plane, arm, 84.5, 22),
        thrown,
        plane: plane.getBoundingClientRect(),
        drawn,
        box: { left: from.x, right: to.x },
      });
    }
    return found;
    },
    { times, count: frames },
  );

test("the deckchair rolls without rocking: each wheel turns about its own middle, stays on the ground, and turns as far as it rolls, so none skids", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  // Safari's engine takes more than 30 s to give the wheels their frames at 93 moments.
  test.slow();
  for (const width of [320, 390, 1280]) {
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .rt-wheel")).toHaveCount(4);
    const moments = await chairAt(
      page,
      Array.from({ length: 31 }, (_, nth) => 300 + nth * 280),
    );
    for (const { time, rocks, wheels } of moments) {
      expect(rocks, `the chair does not rock at ${time} ms`).toBe("none");
      for (const { bottom, ground, hub } of wheels) {
        expect(Math.abs(bottom - ground), `${width} wide, a wheel on the ground at ${time} ms`).toBeLessThan(0.5);
        expect(hub, `${width} wide, a wheel turns about its middle at ${time} ms`).toBeLessThan(0.01);
      }
    }
    // Rolling, not skidding: from one moment to the next, the ground a wheel's middle covers is the arc its rim turns.
    for (let nth = 1; nth < moments.length; nth++)
      for (const [which, now] of moments[nth].wheels.entries()) {
        const before = moments[nth - 1].wheels[which];
        const rolled = now.x - before.x;
        const turned = ((now.turn - before.turn) * Math.PI * now.r) / 180;
        expect(rolled, `${width} wide, the chair moves`).toBeGreaterThan(5);
        expect(Math.abs(turned - rolled), `${width} wide, wheel ${which} at ${moments[nth].time} ms: rolled ${rolled.toFixed(1)} px, turned ${turned.toFixed(1)} px`).toBeLessThan(0.5);
      }
    await close();
  }
});

test("as the chair rolls, the tortoise stays in it: its neck in its shell, its feet at its hips, its arm at its shoulder, the plane in its hand until it throws, the flag on its pole, and all of it inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .rt-plane")).toBeAttached();
  const moments = await chairAt(
    page,
    Array.from({ length: 226 }, (_, nth) => Math.min(nth * 40, 8999)),
  );
  for (const { time, slips, inHand, drawn, armTurn } of moments) {
    expect(Math.max(...slips), `the joined parts stay joined at ${time} ms`).toBeLessThan(0.3);
    if (time < 0.49 * 9000) expect(inHand, `the plane is in the hand at ${time} ms`).toBeLessThan(0.3);
    expect(Math.max(-drawn.left, -8 - drawn.top, drawn.right - 172, drawn.bottom - 72), `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
    expect(Math.abs(armTurn)).toBeLessThan(45);
  }
  const far = moments.filter(({ time }) => time > 0.53 * 9000 && time < 0.555 * 9000);
  expect(Math.min(...far.map(({ inHand }) => inHand)), "the plane leaves the hand").toBeGreaterThan(20);
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, the tortoise throws its paper plane once in each pass, with the pass, while the chair and the plane are on the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    // Safari's engine takes more than 30 s to give the page a frame at 181 moments.
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .rt-plane")).toBeAttached();
    const starts = await page.evaluate(async () => {
      const roller = document.querySelector(".strutter") as HTMLElement;
      const strut = roller.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as Animation;
      const throws = (roller.querySelector("svg") as SVGSVGElement)
        .getAnimations({ subtree: true })
        .filter((move) => /^rt-(throw|plane)$/.test((move as CSSAnimation).animationName));
      await Promise.all([strut, ...throws].map((move) => move.ready));
      return throws.map((move) => ({ name: (move as CSSAnimation).animationName, late: Math.abs(Number(move.startTime) - Number(strut.startTime)) }));
    });
    expect(starts.map(({ name }) => name).sort(), "the throw's two moves run").toEqual(["rt-plane", "rt-throw"]);
    for (const { name, late } of starts) expect(late, `${name} starts with the pass`).toBeLessThan(1);
    // One frame at each moment: the wheels are not read here.
    const moments = await chairAt(
      page,
      Array.from({ length: 181 }, (_, nth) => Math.min(nth * 50, 8999)),
      1,
    );
    const throwing = moments.filter(({ armTurn, inHand, thrown }) => Math.abs(armTurn) > 0.5 || (inHand > 0.3 && thrown > 0.02));
    expect(throwing.length, "the arm moves for a while").toBeGreaterThan(5);
    // The arm swings through straight in the middle of the throw, for a moment that one sample can catch.
    const runs = throwing.filter(({ time }, nth) => nth === 0 || time - throwing[nth - 1].time > 150).length;
    expect(runs, "one throw in the pass").toBe(1);
    for (const { time, box, plane, thrown } of throwing) {
      expect(box.left >= 0 && box.right <= width, `the chair is on the screen while it throws, at ${time} ms`).toBe(true);
      if (thrown > 0.02) expect(plane.left >= 0 && plane.right <= width, `the plane is on the screen at ${time} ms`).toBe(true);
    }
    for (const at of [moments[0], moments[moments.length - 1]]) {
      expect(Math.abs(at.armTurn)).toBeLessThan(0.5);
      expect(at.inHand).toBeLessThan(0.3);
      expect(at.thrown).toBeGreaterThan(0.99);
    }
    await close();
  });
}

// In the flight the chair is `min(300px, 62vw)` wide, so its wheels are smaller on the screen than at the bottom on a
// phone, and larger on a desktop: a turn made for the bottom's size skids here.
for (const width of [320, 1280]) {
  test(`${width} wide, in the opening flight, the chair rolls across the clouds: it does not rock, and each wheel turns as far as it rolls, so none skids`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width, true);
    const mascot = page.locator(".flight-mascot");
    await expect(mascot).toHaveClass(/rolls/);
    await page.waitForFunction(() => document.querySelector(".voyage")?.classList.contains("in-clouds"), null, { timeout: 20_000 });
    const crossing = await mascot.evaluate(async (crossing) => {
      const { frames } = window as unknown as Kit;
      const art = crossing.querySelector(".mascot-art") as SVGSVGElement;
      const wheels = [...crossing.querySelectorAll<SVGGElement>(".rt-wheel")];
      const turn = (wheel: SVGGElement) => Number(/rotate\(([-\d.]+)/.exec(wheel.getAttribute("transform") ?? "")?.[1] ?? Number.NaN);
      // The crossing waits 0.2 s before it starts, and the wheels turn from its start.
      const still = turn(wheels[0]);
      for (let tries = 0; tries < 200 && turn(wheels[0]) === still; tries++) await frames(1);
      const across = crossing.getAnimations().find((move) => (move as CSSAnimation).animationName === "cross-the-clouds") as Animation;
      for (const move of document.getAnimations()) move.pause();
      // The crossing held at `share` of its 2.4 s, and three frames for the wheels to turn.
      const at = async (share: number) => {
        across.currentTime = 200 + 2400 * share;
        await frames(3);
        return wheels.map((wheel) => {
          const box = (wheel.previousElementSibling as SVGCircleElement).getBoundingClientRect();
          return { x: box.left + box.width / 2, r: box.height / 2, turn: turn(wheel) };
        });
      };
      return { rocks: getComputedStyle(art).animationName, from: await at(0.25), to: await at(0.75) };
    });
    expect(crossing.rocks).toBe("none");
    expect(crossing.to).toHaveLength(4);
    for (const [which, to] of crossing.to.entries()) {
      const from = crossing.from[which];
      const rolled = to.x - from.x;
      const turned = ((to.turn - from.turn) * Math.PI * to.r) / 180;
      expect(rolled, "the chair crosses").toBeGreaterThan(width / 4);
      expect(Math.abs(turned - rolled), `wheel ${which}: rolled ${rolled.toFixed(1)} px, turned ${turned.toFixed(1)} px`).toBeLessThan(1);
    }
    await close();
  });
}

// Each read of a rim's box by the page, from its first moment: the wheels read their four rims once a frame while the
// chair moves.
function countsRimReads() {
  const self = window as unknown as { rimReads: number };
  self.rimReads = 0;
  const read = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.classList.contains("rt-rim")) self.rimReads++;
    return read.call(this);
  };
}

// How many times the page reads a rim's box in `count` frames, from two frames on: a frame asked for before may still
// come.
const rimReadsIn = (page: Page, count: number) =>
  page.evaluate(async (count) => {
    const self = window as unknown as Kit & { rimReads: number };
    await self.frames(2);
    const before = self.rimReads;
    await self.frames(count);
    return self.rimReads - before;
  }, count);

test("the wheels turn only while the chair moves: they stop reading the page when the pass ends, and when the host changes the look", async ({
  browser,
  baseURL,
}) => {
  // A pass of 9 s, and in host mode the next pass of the new look, 26 s after the first.
  test.setTimeout(120_000);
  const opened = async (link: string) => {
    const context = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
    await context.addInitScript(() => localStorage.setItem("flight", "seen"));
    await context.addInitScript(kit);
    await context.addInitScript(countsRimReads);
    const page = await context.newPage();
    if (link === "host") await openAsHost(page);
    else await page.goto(link);
    await expect(page.locator(".strutter.go .rt-wheel")).toHaveCount(4, { timeout: 15_000 });
    expect(await rimReadsIn(page, 30), "the wheels turn as the chair rolls").toBeGreaterThan(0);
    return { page, close: () => context.close() };
  };

  const guest = await opened(`/?k=${GUEST_CODE}`);
  await guest.page.waitForFunction(() => document.querySelector(".strutter")?.getAnimations().every((move) => move.playState === "finished"), null, {
    timeout: 15_000,
  });
  expect(await rimReadsIn(guest.page, 60), "after the pass").toBe(0);
  await guest.close();

  const host = await opened("host");
  const panel = host.page.locator('.hostpanel[aria-label="Event"]');
  await host.page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.locator(".event-rows button", { hasText: "Look" }).click();
  await pickLook(panel, "Anniversary");
  await expect(host.page.locator(".rt-wheel")).toHaveCount(0);
  expect(await rimReadsIn(host.page, 60), "after the look changed").toBe(0);
  // The crosser's place outlives the chair: the new look's next pass, 26 s after the first, turns no wheel that has gone.
  await host.page.evaluate(
    () =>
      new Promise<void>((done) =>
        document.querySelector(".strutter")?.addEventListener("animationstart", (event) => {
          if ((event as AnimationEvent).animationName === "strut") done();
        }),
      ),
  );
  expect(await rimReadsIn(host.page, 60), "in the new look's next pass").toBe(0);
  await host.close();
});

// The corner, with its moves held at `share` of its 7 s turn (`null`: as the page shows it now), in its own units. The
// corner's own sway is held still, so only its drawing moves.
const cornerAt = (page: Page, shares: (number | null)[]) =>
  page.evaluate((shares) => {
    const { into, slip, outline } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => corner.querySelector(name) as T;
    const [sway, line, float, fish] = [one(".rt-sway"), one<SVGPathElement>(".rt-line"), one(".rt-float"), one(".rt-fish")];
    return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 7000 * share;
        }
      const foot = line.getPointAtLength(line.getTotalLength()).matrixTransform(into(corner, line));
      const floatTop = new DOMPoint(59.5, 53.2).matrixTransform(into(corner, float));
      const signWords = [...corner.querySelectorAll<SVGTextElement>("text")].map((text) => text.getBoundingClientRect());
      const board = one(".rt-sign").getBoundingClientRect();
      return {
        share,
        moves: moves.length,
        hook: slip(corner, sway, sway.parentElement as unknown as SVGGraphicsElement, 34, 12.6),
        lineTop: slip(corner, line, line.parentElement as unknown as SVGGraphicsElement, 59.5, 38),
        lineOnFloat: Math.hypot(foot.x - floatTop.x, foot.y - floatTop.y),
        fish: Number(getComputedStyle(fish).opacity),
        fishBox: outline(corner, fish),
        splashes: [...corner.querySelectorAll<SVGEllipseElement>(".rt-splash")].map((splash) => ({
          shows: Number(getComputedStyle(splash).opacity),
          x: new DOMPoint(splash.cx.baseVal.value, splash.cy.baseVal.value).matrixTransform(into(corner, splash)).x,
        })),
        wordsOnBoard: signWords.every((text) => text.left >= board.left && text.right <= board.right && text.top >= board.top && text.bottom <= board.bottom),
        box: outline(corner, corner),
      };
    });
  }, shares);

test("with less motion, the corner keeps still: the sign hangs straight, the line meets the float, and no fish shows", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const [still] = await cornerAt(page, [null]);
  expect(still.moves).toBe(0);
  expect(still.fish).toBe(0);
  expect(still.lineOnFloat).toBeLessThan(0.3);
  expect(still.wordsOnBoard).toBe(true);
  await close();
});

test("the sign swings on its hook with its words on it, a fish jumps out of the pond and back once a turn, the line stays on the rod's tip and on the float as it dips, all inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 141 }, (_, nth) => nth / 140),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { share, hook, lineTop, lineOnFloat, wordsOnBoard, box, fish, fishBox } of moments) {
    expect(hook, `the sign on its hook at ${share}`).toBeLessThan(0.01);
    expect(lineTop, `the line on the rod's tip at ${share}`).toBeLessThan(0.01);
    expect(lineOnFloat, `the line on the float at ${share}`).toBeLessThan(0.3);
    expect(wordsOnBoard, `the words on the sign at ${share}`).toBe(true);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share}`).toBeLessThanOrEqual(0.05);
    if (fish > 0.05) expect(fishBox.right, `the fish clear of the line at ${share}`).toBeLessThan(58.6);
  }
  const jumps = moments.filter(({ fish }, nth) => fish > 0.5 && (nth === 0 || moments[nth - 1].fish <= 0.5)).length;
  expect(jumps, "one jump in the turn").toBe(1);
  expect(Math.min(...moments.filter(({ fish }) => fish > 0.5).map(({ fishBox }) => fishBox.top)), "the fish leaps up out of the water").toBeLessThan(50);
  // The water splashes where the fish leaves it and where the fish goes back in: near the fish's middle at the first
  // and the last moment it shows.
  const shown = moments.filter(({ fish }) => fish > 0.05);
  for (const [what, at] of [
    ["leaves the water", shown[0]],
    ["goes back in", shown[shown.length - 1]],
  ] as const) {
    const middle = (at.fishBox.left + at.fishBox.right) / 2;
    const near = moments
      .filter(({ share }) => Math.abs(Number(share) - Number(at.share)) <= 0.03)
      .flatMap(({ splashes }) => splashes.filter(({ shows }) => shows > 0.3));
    expect(near.length, `a splash shows as the fish ${what}`).toBeGreaterThan(0);
    for (const { x } of near) expect(Math.abs(x - middle), `the splash as the fish ${what} at x ${middle.toFixed(1)}, at x ${x.toFixed(1)}`).toBeLessThan(3);
  }
  expect(Math.max(...moments.map(({ lineOnFloat, share }) => (share !== null && share > 0.58 && share < 0.72 ? lineOnFloat : 0)))).toBeLessThan(0.3);
  await close();
});

test("the tortoise beside Thank you lifts its hat off its head and puts it back: the arm stays on its shoulder, the hat comes off its head, lands where it was, and stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The drawing beside "Thank you", as the page draws it, beside the page's own (whose style it shares).
  const art = execFileSync("bun", ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { tortoiseThanks } from "./src/themes/retirement/art"; process.stdout.write(renderToStaticMarkup(tortoiseThanks))'], {
    encoding: "utf8",
  });
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-tortoise" viewBox="0 0 64 64" width="128" height="128">${art}</svg>`);
  }, art);
  const moments = await page.locator("svg.the-tortoise").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, outline } = window as unknown as Kit;
    const tip = drawing.querySelector(".rt-tip") as SVGGElement;
    const moves = drawing.getAnimations({ subtree: true });
    return Array.from({ length: 101 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 50 * nth;
      }
      const lifted = new DOMPoint(32, 13).matrixTransform(into(drawing, tip));
      return {
        time: 50 * nth,
        shoulder: slip(drawing, tip, tip.parentElement as unknown as SVGGraphicsElement, 45, 35),
        off: Math.hypot(lifted.x - 32, lifted.y - 13),
        box: outline(drawing, drawing),
      };
    });
  });
  for (const { time, shoulder, box } of moments) {
    expect(shoulder, `the arm on its shoulder at ${time} ms`).toBeLessThan(0.01);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  expect(Math.max(...moments.map(({ off }) => off)), "the hat comes off its head").toBeGreaterThan(6);
  expect(moments[0].off).toBeLessThan(0.05);
  expect(moments[moments.length - 1].off).toBeLessThan(0.05);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the tortoise's sign says ${says.join(" ")}, each word on the sign, clear of its hands, held by its bottom edge`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".rt-sign")).toBeAttached();
    const { lines, sign, hands } = await drawing.evaluate((tortoise) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...tortoise.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        sign: box(tortoise.querySelector(".rt-sign") as Element),
        hands: [...tortoise.querySelectorAll(".rt-sign-hand")].map(box),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    expect(hands).toHaveLength(2);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(sign.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(sign.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(sign.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(sign.bottom);
      for (const hand of hands)
        expect(line.right < hand.left || line.left > hand.right || line.bottom < hand.top, `${line.words} clear of a hand`).toBe(true);
    }
    for (const hand of hands) expect(hand.top < sign.bottom && hand.bottom > sign.bottom, "each hand holds the sign's bottom edge").toBe(true);
    await close();
  });
}

for (const answer of ["Yes", "No"] as const) {
  test(`every word that any of the look's drawings shows, before and after a ${answer}, reads at 4.5 to 1 on what it is drawn on`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const words = (page: Page, lines: string) => page.evaluate((lines) => (window as unknown as Kit).words(lines), lines);
    const { page, close } = await aGuest(browser, baseURL, "no-preference", 390);
    await expect(page.locator(".leaf svg text").first()).toBeAttached();
    // The corner fades in as it drops into place: until it has, its words are on no shape that can be seen.
    await page
      .locator("svg.pumpkin")
      .evaluate((corner) =>
        Promise.all(
          corner
            .getAnimations()
            .filter((move) => (move as CSSAnimation).animationName === "settle")
            .map((move) => move.finished),
        ),
      );
    // A falling page is read where it stops: a leaf that turns on its side as it falls has no matrix to go back by.
    await page.evaluate(() => {
      for (const leaf of document.querySelectorAll<HTMLElement>(".leaf")) leaf.style.animation = "none";
    });
    const before = await words(page, ".leaf svg text, svg.pumpkin text, .strutter svg text, .mini-turkey svg text");
    expect(before.map(({ words }) => words)).toEqual(expect.arrayContaining(["GONE", "FISHING", "MON", "SAT"]));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await reply(page, answer);
    await expect(page.locator(".thanks-turkey.holds-sign svg .rt-sign")).toBeAttached();
    // With less motion, nothing falls: the words after the reply are the sign's.
    const after = await words(page, ".thanks-turkey svg text");
    expect(after.length).toBe(2);
    for (const { words, on, contrast } of [...before, ...after]) {
      expect(on, `${words} is drawn on a shape`).toBeTruthy();
      expect(contrast, `${words} reads at 4.5 to 1`).toBeGreaterThanOrEqual(4.5);
    }
    await close();
  });
}

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  ownSizeOnly();
  // With less motion nothing falls, and nothing is drawn.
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
    expect(edges.map(({ says }) => says)).toEqual(["Five more minutes!"]);
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

test("in the email picture, the alarm clock shakes on its feet, the hat tips down over its eyes about the back of its brim, and every pose stays inside the picture and never grows", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "retirement");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/retirement.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  const found = await page.evaluate((moves) => {
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (part: SVGGraphicsElement) => (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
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
        const pivot = new DOMPoint(ox, oy).matrixTransform(into);
        const grows = Math.hypot(into.a, into.b);
        part.style.transform = "";
        return {
          part: move.part,
          out: Math.max(...corners.flatMap(({ x, y }) => [-x, x - 64, -y, y - 64])),
          pivotStays: Math.hypot(pivot.x - ox, pivot.y - oy),
          pivotNear: Math.max(box.x - ox, ox - box.x - box.width, box.y - oy, oy - box.y - box.height, 0),
          grows,
        };
      }),
    );
  }, card?.motion.moves.filter(({ part }) => part) ?? []);
  for (const { part, out, pivotStays, pivotNear, grows } of found) {
    expect(out, `${part} inside the picture`).toBeLessThanOrEqual(0.5);
    expect(pivotStays, `${part} turns about its own point`).toBeLessThan(0.01);
    expect(pivotNear, `${part} turns about a point on itself`).toBeLessThan(1.5);
    expect(grows, `${part} is never drawn bigger than it is`).toBeLessThanOrEqual(1.0001);
  }
});

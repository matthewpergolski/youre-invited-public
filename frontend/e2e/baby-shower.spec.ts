import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// The baby shower: a stork flies across with a bundle in its beak, and a duckling in a bonnet peeks out of it and
// waves; in the corner, a crib mobile swings and plays a tune; beside "Thank you", the duckling shakes its rattle.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'baby-shower'"], { env: onThisMachine(), stdio: "pipe" });
});

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to its drawing's.
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`,
//   when both are drawn at this moment. A joined part that turns about the wrong point leaves its place.
// - `outline(drawing, inside)`: the box of everything in `inside` that shows, with half the stroke of each line, in the
//   drawing's units.
function kit() {
  const self = window as unknown as Record<string, unknown>;
  const into = (drawing: SVGSVGElement, part: SVGGraphicsElement) =>
    (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
  self.into = into;
  self.slip = (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => {
    const moved = new DOMPoint(x, y).matrixTransform(into(drawing, part));
    const joined = new DOMPoint(x, y).matrixTransform(into(drawing, on));
    return Math.hypot(moved.x - joined.x, moved.y - joined.y);
  };
  self.outline = (drawing: SVGSVGElement, inside: Element) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of inside.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
      let shows = 1;
      for (let part: Element | null = shape; part && part !== drawing; part = part.parentElement) shows *= Number(getComputedStyle(part).opacity);
      const style = getComputedStyle(shape);
      if (shows < 0.01 || (style.fill === "none" && style.stroke === "none")) continue;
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
}
type Box = { left: number; top: number; right: number; bottom: number };
type Kit = {
  into: (drawing: SVGSVGElement, part: SVGGraphicsElement) => DOMMatrix;
  slip: (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => number;
  outline: (drawing: SVGSVGElement, inside: Element) => Box;
};

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(kit);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .bb-mobile")).toBeAttached();
  return { page, close: () => context.close() };
}

// The mobile, with its moves stopped at `share` of 8 s, the length of its longest loop (`null`: as the page shows it
// now), in the corner's own units. The corner's own sway is held still, so only its drawing moves.
// - `slips`: how far each joint has come apart: the top string off the hook, the bar off the top string, each string
//   off the bar, and each thing that hangs off the foot of its string.
// - `leans`: how far each string that hangs from the bar leans from straight down, in degrees.
// - `notes`: how much each note shows, and how far it has risen.
const mobileAt = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const { into, slip, outline } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = 8000 * share;
      }
    const one = <T extends SVGGraphicsElement>(name: string) => corner.querySelector(name) as T;
    const hook = one<SVGPathElement>("path[d^='M31 4.6']");
    const top = one<SVGPathElement>(".bb-string-top");
    const bar = one<SVGPathElement>(".bb-bar");
    const strings = [...corner.querySelectorAll<SVGPathElement>(".bb-hang .bb-string")];
    const end = (path: SVGPathElement) => path.getPointAtLength(path.getTotalLength());
    const start = (path: SVGPathElement) => path.getPointAtLength(0);
    const slips = [
      slip(corner, top, hook, start(top).x, start(top).y),
      slip(corner, bar, top, end(top).x, end(top).y),
      ...strings.map((string) => slip(corner, string, bar, start(string).x, start(string).y)),
      ...strings.map((string) => {
        const hanging = string.parentElement?.querySelector("path:not(.bb-string), g") as SVGGraphicsElement;
        return slip(corner, hanging, string, end(string).x, end(string).y);
      }),
    ];
    // Each string's foot is on the thing that hangs from it.
    const onIt = strings.map((string) => {
      const thing = string.parentElement?.querySelector(":scope > path:not(.bb-string), :scope > g path") as SVGGeometryElement;
      const foot = end(string).matrixTransform(into(corner, string)).matrixTransform(into(corner, thing).inverse());
      return thing.isPointInFill(foot) || thing.isPointInStroke(foot);
    });
    const leans = strings.map((string) => {
      const matrix = into(corner, string);
      const [a, b] = [start(string).matrixTransform(matrix), end(string).matrixTransform(matrix)];
      return (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;
    });
    const notes = [...corner.querySelectorAll<SVGGElement>(".bb-note")].map((note) => ({
      shows: Number(getComputedStyle(note).opacity),
      risen: -into(corner, note).f,
    }));
    return { moves: moves.length, slips, onIt, leans, notes, box: outline(corner, corner) };
  }, share);

test("with less motion, the mobile keeps still: its strings hang straight down, and no note shows", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, leans, notes, onIt } = await mobileAt(page, null);
  expect(moves).toBe(0);
  expect(leans.map((lean) => Math.abs(lean) < 0.01)).toEqual([true, true, true]);
  expect(notes.map(({ shows }) => shows)).toEqual([0, 0]);
  expect(onIt).toEqual([true, true, true]);
  await close();
});

test("the mobile swings, and at every moment each thing hangs from its string, each string from the bar, and the bar from its hook; the strings hang near straight down; two notes rise now and then; all of it stays in the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  // Safari's engine takes more than 20 s to read every line of the mobile at 321 moments.
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const shares =[...Array.from({ length: 320 }, (_, nth) => nth / 320), 0.9999];
  const turn = [];
  for (const share of shares) turn.push({ share, ...(await mobileAt(page, share)) });
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  for (const { share, slips, onIt, leans, box } of turn) {
    expect(Math.max(...slips), `every joint holds at ${share}`).toBeLessThan(0.3);
    expect(onIt, `each string's foot on its thing at ${share}`).toEqual([true, true, true]);
    for (const lean of leans) expect(Math.abs(lean), `a string hangs near straight down at ${share}`).toBeLessThan(10);
    expect(box.left, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(box.right, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
    expect(box.top, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(box.bottom, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
  }
  // It swings: the strings lean one way and the other.
  const leans = turn.flatMap(({ leans }) => leans);
  expect(Math.max(...leans), "the strings lean one way").toBeGreaterThan(2);
  expect(Math.min(...leans), "and the other").toBeLessThan(-2);
  const notes = turn.flatMap(({ notes }) => notes).filter(({ shows }) => shows > 0.05);
  expect(notes.length, "notes show").toBeGreaterThan(20);
  expect(Math.max(...notes.map(({ shows }) => shows)), "a note shows fully").toBeGreaterThan(0.9);
  expect(Math.max(...notes.map(({ risen }) => risen)), "the notes rise").toBeGreaterThan(4);
  expect(last.notes.map(({ shows }) => shows < 0.05)).toEqual([true, true]);
  for (const side of [0, 1, 2]) expect(last.leans[side]).toBeCloseTo(first.leans[side], 0);
  await close();
});

// The stork at moments of its flight, in the drawing's own units. Every move of the drawing is stopped at each time.
const storkAt = (page: Page, times: number[]) =>
  page.evaluate((times) => {
    const { into, slip, outline } = window as unknown as Kit;
    const stork = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = stork.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => stork.querySelector(name) as T;
    const body = one<SVGEllipseElement>(".bb-stork-body");
    const beak = one<SVGPathElement>(".bb-beak");
    const knot = one<SVGCircleElement>(".bb-knot");
    const sling = one<SVGPathElement>(".bb-sling");
    const legs = one<SVGGElement>(".bb-legs path");
    const wings = [...stork.querySelectorAll<SVGPathElement>(".bb-wing")];
    const head = one<SVGCircleElement>(".bb-peek .bb-duck-head");
    const hand = one<SVGPathElement>(".bb-hi-wing");
    const inFill = (shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) =>
      shape.isPointInFill(new DOMPoint(x, y).matrixTransform(into(stork, part)).matrixTransform(into(stork, shape).inverse()));
    const { x: viewX, y: viewY, width, height } = stork.viewBox.baseVal;
    const [knotX, knotY] = [knot.cx.baseVal.value, knot.cy.baseVal.value];
    const headEdge = head.r.baseVal.value + Number.parseFloat(getComputedStyle(head).strokeWidth) / 2;
    // How far a point of a part lies outside the duckling's head, as drawn with its edge.
    const offHead = (part: SVGGraphicsElement, { x, y }: DOMPoint) => {
      const at = new DOMPoint(x, y).matrixTransform(into(stork, part)).matrixTransform(into(stork, head).inverse());
      return Math.max(0, Math.hypot(at.x - head.cx.baseVal.value, at.y - head.cy.baseVal.value) - headEdge);
    };
    return times.map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      const { left, top, right, bottom } = outline(stork, stork);
      const wingRoots = wings.map((wing) => wing.getPointAtLength(0));
      const hip = legs.getPointAtLength(0);
      const handRoot = hand.getPointAtLength(0);
      return {
        time,
        moves: moves.length,
        knotInBeak: inFill(beak, knot, knotX, knotY),
        // The bundle's knot stays where the beak holds it; each wing stays on its shoulder; the legs on the hips; the
        // duckling's wing on the duckling.
        slips: [
          slip(stork, sling, beak, knotX, knotY),
          ...wings.map((wing, nth) => slip(stork, wing, body, wingRoots[nth].x, wingRoots[nth].y)),
          slip(stork, legs, body, hip.x, hip.y),
          slip(stork, hand, head, handRoot.x, handRoot.y),
        ],
        shoulderOnBody: wings.every((wing, nth) => inFill(body, wing, wingRoots[nth].x, wingRoots[nth].y)),
        handOffHead: offHead(hand, handRoot),
        duckInBundle: inFill(sling, head, head.cx.baseVal.value, head.cy.baseVal.value),
        outside: Math.max(viewX - left, viewY - top, right - (viewX + width), bottom - (viewY + height)),
      };
    });
  }, times);

test("as the stork flies, the bundle's knot stays in its beak, its wings stay on their shoulders and its legs on its hips, the duckling stays in the bundle with its wing on, and it all stays inside its box", async ({
  browser,
  baseURL,
}) => {
  // Safari's engine takes more than 30 s to read every line of the stork at 226 moments.
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .bb-peek")).toBeAttached();
  // Every 40 ms over the pass: the wave, the swing of the bundle, and ten beats of the wings.
  const moments = await storkAt(
    page,
    Array.from({ length: 226 }, (_, nth) => Math.min(nth * 40, 8999)),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { time, knotInBeak, slips, shoulderOnBody, handOffHead, duckInBundle, outside } of moments) {
    expect({ time, knotInBeak, shoulderOnBody, duckInBundle }).toEqual({ time, knotInBeak: true, shoulderOnBody: true, duckInBundle: true });
    expect(Math.max(...slips), `the knot, the wings, the legs, and the duckling's wing stay joined at ${time} ms`).toBeLessThan(0.3);
    expect(handOffHead, `the duckling's wing grows from its head at ${time} ms`).toBeLessThan(0.3);
    expect(outside, `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, the duckling peeks out and waves once in each pass while the bundle is on the screen, a heart rises only then, and it ducks down again`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .bb-peek")).toBeAttached();
    const { starts, moments } = await page.evaluate(async () => {
      const { into } = window as unknown as Kit;
      const flier = document.querySelector(".strutter") as HTMLElement;
      const stork = flier.querySelector("svg") as SVGSVGElement;
      // The pop-out runs with each pass, not once from page load: it starts when the pass starts.
      const strut = flier.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as Animation;
      const popOut = stork.getAnimations({ subtree: true }).filter((move) => /^bb-(peek|hi|love)$/.test((move as CSSAnimation).animationName));
      await Promise.all([strut, ...popOut].map((move) => move.ready));
      const starts = popOut.map((move) => ({
        name: (move as CSSAnimation).animationName,
        late: Math.abs(Number(move.startTime) - Number(strut.startTime)),
      }));
      for (const move of document.getAnimations()) move.pause();
      // The pass and every move of the stork, held at one time of the pass.
      const moves = [...flier.getAnimations(), ...stork.getAnimations({ subtree: true })];
      const peek = stork.querySelector(".bb-peek") as SVGGElement;
      const hand = stork.querySelector(".bb-hi") as SVGGElement;
      const love = stork.querySelector(".bb-love") as SVGGElement;
      const sling = stork.querySelector(".bb-sling") as SVGPathElement;
      const moments = Array.from({ length: 301 }, (_, nth) => Math.min(nth * 30, 8999)).map((time) => {
        for (const move of moves) move.currentTime = time;
        const raised = -into(stork, peek.parentElement as unknown as SVGGraphicsElement).inverse().multiply(into(stork, peek)).f;
        const turned = into(stork, peek).inverse().multiply(into(stork, hand));
        const bundle = sling.getBoundingClientRect();
        const heart = love.getBoundingClientRect();
        return {
          time,
          raised,
          wave: (Math.atan2(turned.b, turned.a) * 180) / Math.PI,
          heart: Number(getComputedStyle(love).opacity),
          left: Math.min(bundle.left, heart.left),
          right: Math.max(bundle.right, heart.right),
        };
      });
      return { starts, moments };
    });
    expect(starts.map(({ name }) => name).sort(), "the pop-out's three moves run").toEqual(["bb-hi", "bb-love", "bb-peek"]);
    for (const { name, late } of starts) expect(late, `${name} starts with the pass`).toBeLessThan(1);
    const waving = moments.filter(({ wave }) => wave < -60);
    expect(waving.length, "the wing is up for a while").toBeGreaterThan(20);
    // It waves: the wing goes up, down a little, and up again.
    const ups = waving.filter(({ time }, nth) => nth === 0 || time - waving[nth - 1].time > 30).length;
    const swings = moments.filter(({ wave }, nth) => nth > 0 && wave < -90 && moments[nth - 1].wave >= -90).length;
    expect(ups, "one wave in the pass").toBe(1);
    expect(swings, "the wing goes up again and again").toBeGreaterThanOrEqual(2);
    expect(Math.max(...moments.map(({ raised }) => raised)), "the duckling pops up").toBeGreaterThan(3.5);
    expect(Math.max(...moments.map(({ heart }) => heart)), "a heart shows").toBeGreaterThan(0.9);
    for (const { time, heart, raised } of moments) if (heart > 0.05) expect(raised, `up while the heart shows, at ${time} ms`).toBeGreaterThan(3);
    for (const { time, wave, raised, heart, left, right } of moments)
      if (wave < -5 || raised > 0.2 || heart > 0.05) expect(left >= 0 && right <= width, `the bundle is on the screen while it waves, at ${time} ms`).toBe(true);
    for (const at of [moments[0], moments[moments.length - 1]]) {
      expect(Math.abs(at.wave)).toBeLessThan(0.5);
      expect(Math.abs(at.raised)).toBeLessThan(0.1);
      expect(at.heart).toBe(0);
    }
    await close();
  });
}

test("the duckling beside Thank you holds its rattle in its wing as it shakes it, the wing stays on its shoulder, and it all stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The same drawing as beside "Thank you", less its own style: the page's style, from the stork and the mobile, moves
  // it as it moves the one beside "Thank you".
  const card = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })).find(
    ({ key }: { key: string }) => key === "baby-shower",
  );
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-duckling" viewBox="0 0 64 64" width="128" height="128">${art}</svg>`);
  }, card.art);
  const moments = await page.evaluate(() => {
    const { into, slip, outline } = window as unknown as Kit;
    const duckling = document.querySelector("svg.the-duckling") as SVGSVGElement;
    const moves = duckling.getAnimations({ subtree: true });
    const wing = duckling.querySelector(".bb-rattle-wing") as SVGPathElement;
    const handle = duckling.querySelector(".bb-shake path") as SVGPathElement;
    const body = duckling.querySelector(".bb-duck-body") as SVGEllipseElement;
    const shake = duckling.querySelector(".bb-shake") as SVGGElement;
    const shoulder = wing.getPointAtLength(0);
    // Where the wing holds the handle: the handle's point that is in the wing at rest.
    const length = handle.getTotalLength();
    const grip = Array.from({ length: 101 }, (_, nth) => handle.getPointAtLength((length * nth) / 100)).find((point) => wing.isPointInFill(point)) as DOMPoint;
    return Array.from({ length: 81 }, (_, nth) => nth * 60).map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      const turned = into(duckling, shake);
      const held = grip.matrixTransform(into(duckling, handle)).matrixTransform(into(duckling, wing).inverse());
      return {
        time,
        moves: moves.length,
        turn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI,
        held: wing.isPointInFill(held),
        slip: slip(duckling, wing, body, shoulder.x, shoulder.y),
        shoulderOnBody: body.isPointInFill(shoulder.matrixTransform(into(duckling, wing)).matrixTransform(into(duckling, body).inverse())),
        box: outline(duckling, duckling),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  expect(Math.min(...moments.map(({ turn }) => turn)), "it shakes the rattle").toBeLessThan(-10);
  for (const { time, held, slip, shoulderOnBody, box } of moments) {
    expect({ time, held, shoulderOnBody }).toEqual({ time, held: true, shoulderOnBody: true });
    expect(slip, `the wing stays on its shoulder at ${time} ms`).toBeLessThan(0.3);
    expect(Math.min(box.left, box.top), `inside its box at ${time} ms`).toBeGreaterThanOrEqual(0);
    expect(Math.max(box.right, box.bottom), `inside its box at ${time} ms`).toBeLessThanOrEqual(64);
  }
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the duckling's sign says ${says.join(" ")}, each word on the sign, clear of its wings, and at 4.5 to 1 or more against the sign`, async ({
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
    await expect(drawing.locator(".bb-sign")).toBeAttached();
    const { lines, sign, wings } = await drawing.evaluate((duckling) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      const light = (colour: string) => {
        const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
          const value = Number(part) / 255;
          return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const card = light(getComputedStyle(duckling.querySelector(".bb-sign") as Element).fill);
      const contrast = (line: Element) => {
        const ink = light(getComputedStyle(line).fill);
        return (Math.max(ink, card) + 0.05) / (Math.min(ink, card) + 0.05);
      };
      return {
        lines: [...duckling.querySelectorAll("text")].map((line) => ({ words: line.textContent, contrast: contrast(line), ...box(line) })),
        sign: box(duckling.querySelector(".bb-sign") as Element),
        wings: [...duckling.querySelectorAll(".bb-sign-wing")].map(box),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    expect(wings).toHaveLength(2);
    for (const line of lines) {
      expect(line.contrast, `${line.words} reads at 4.5 to 1 or more on the sign`).toBeGreaterThanOrEqual(4.5);
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(sign.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(sign.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(sign.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(sign.bottom);
      for (const wing of wings)
        expect(line.right < wing.left || line.left > wing.right || line.bottom < wing.top, `${line.words} clear of a wing`).toBe(true);
    }
    for (const wing of wings) expect(wing.top < sign.bottom && wing.bottom > sign.bottom, "each wing holds the sign's bottom edge").toBe(true);
    await close();
  });
}

test("the falling stars twinkle: each grows and shrinks over its own loop", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawings as they fall.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const changes = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    drawings.flatMap((drawing) =>
      [...drawing.querySelectorAll<SVGGElement>(".bb-twinkle")].map((part) => {
        const [move] = part.getAnimations();
        if (!move) return 0;
        move.pause();
        const sizes = [0, 0.25, 0.5, 0.75].map((share) => {
          move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
          return part.getBoundingClientRect().width;
        });
        return Math.max(...sizes.map((size) => Math.abs(size / sizes[0] - 1)));
      }),
    ),
  );
  expect(changes.length, "stars fall").toBeGreaterThanOrEqual(4);
  for (const change of changes) expect(change, "a star changes size").toBeGreaterThan(0.1);
  await close();
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await expect(page.locator(".leaf svg.sprite")).not.toHaveCount(0);
  const outside = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    (drawings as SVGSVGElement[]).flatMap((drawing, nth) => {
      const { outline } = window as unknown as Kit;
      // A star is at its largest halfway through its twinkle.
      for (const move of drawing.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) / 2;
      }
      const { width, height } = drawing.viewBox.baseVal;
      const { left, top, right, bottom } = outline(drawing, drawing);
      const by = Math.max(-left, -top, right - width, bottom - height);
      return by > 0.05 ? [{ nth, by: Number(by.toFixed(2)) }] : [];
    }),
  );
  expect(outside).toEqual([]);
  await close();
});

test("in the email picture, the duckling shakes its rattle about its shoulder and keeps it in its wing, blinks about its eyes, and every pose stays inside the picture", async ({
  page,
}) => {
  // The picture and its moves as the email's picture maker gets them (tests/browser/preview.mjs).
  const card = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })).find(
    ({ key }: { key: string }) => key === "baby-shower",
  );
  await page.setContent(`<svg viewBox="0 0 64 64" width="256" height="256">${card.art}</svg>`);
  await page.evaluate(kit);
  expect(card.art).not.toContain("<style>");
  const poses = await page.evaluate((moves: { of: string; part?: string; origin?: string; poses?: { transform: string }[] }[]) => {
    const { into, outline } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const wing = drawing.querySelector(".bb-rattle-wing") as SVGPathElement;
    const handle = drawing.querySelector(".bb-shake path") as SVGPathElement;
    const eye = drawing.querySelector(".bb-blink circle") as SVGCircleElement;
    const shoulder = () => wing.getPointAtLength(0).matrixTransform(into(drawing, wing));
    const eyeAt = () => new DOMPoint(eye.cx.baseVal.value, eye.cy.baseVal.value).matrixTransform(into(drawing, eye));
    const length = handle.getTotalLength();
    const grip = Array.from({ length: 101 }, (_, nth) => handle.getPointAtLength((length * nth) / 100)).find((point) => wing.isPointInFill(point)) as DOMPoint;
    const [restShoulder, restEye] = [shoulder(), eyeAt()];
    return moves
      .filter(({ of, part }) => of === "drawing" && part)
      .flatMap(({ part, origin, poses }) =>
        [{ transform: "none" }, ...(poses ?? [])].map(({ transform }) => {
          const moved = drawing.querySelector(`.${part}`) as SVGGElement;
          Object.assign(moved.style, { transformBox: "view-box", transformOrigin: origin ?? "", transform });
          const held = grip.matrixTransform(into(drawing, handle)).matrixTransform(into(drawing, wing).inverse());
          const box = outline(drawing, moved);
          const result = {
            part,
            transform,
            shoulderMoves: Math.hypot(shoulder().x - restShoulder.x, shoulder().y - restShoulder.y),
            eyeMoves: Math.hypot(eyeAt().x - restEye.x, eyeAt().y - restEye.y),
            held: wing.isPointInFill(held),
            inside: box.left >= 0 && box.top >= 0 && box.right <= 64 && box.bottom <= 64,
          };
          moved.style.transform = "";
          return result;
        }),
      );
  }, card.motion.moves);
  expect(poses.map(({ part }) => part)).toEqual(expect.arrayContaining(["bb-shake", "bb-blink"]));
  expect(poses.some(({ part, transform }) => part === "bb-shake" && transform.includes("rotate(-1"))).toBe(true);
  for (const { part, transform, shoulderMoves, eyeMoves, held, inside } of poses) {
    expect(shoulderMoves, `the wing stays on its shoulder: ${part} at ${transform}`).toBeLessThan(0.1);
    expect(eyeMoves, `the eyes stay in their place: ${part} at ${transform}`).toBeLessThan(0.1);
    expect(held, `the rattle stays in its wing: ${part} at ${transform}`).toBe(true);
    expect(inside, `inside the picture: ${part} at ${transform}`).toBe(true);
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
        const mobile = document.querySelector("svg.pumpkin") as SVGSVGElement;
        mobile.style.animation = "none";
        const corner = mobile.getBoundingClientRect();
        mobile.style.animation = "";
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

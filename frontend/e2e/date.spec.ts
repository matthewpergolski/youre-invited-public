import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { openAsHost, openList } from "./open-host";
import { ownSizeOnly } from "./own-size";
import { pickLook } from "./pick-look";
import { dressedIn, type TimeOfDay } from "./themes";

// A date: two foxes ride by on a tandem bicycle, its wheels on the ground and turning as far as it rolls, each paw on
// its pedal; the front fox rings the bell once a pass, and the back fox's scarf flutters. In the corner, a café table
// for two: by day under an open striped umbrella whose fringe sways as the bicycle passes; in the evening the umbrella
// is folded and tied beside it, a lit string of lights hangs from two poles over it, and a candle stands on it. Beside
// "Thank you", the two foxes share one milkshake with two straws; after a reply, a chalkboard or a sign under a small
// rain umbrella says what the reply means. The server gives the event's time of day from its start and its town: the
// tests move the start to 1 pm (day) or 8 pm (evening) in Chicago, as the shared look tests do (`dressedIn`).

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'date'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
});

// The ground the wheels roll on, in the crosser's units, its box, and how far from a hub to the ground.
const GROUND = 98;
const BOX = 100;
const WHEEL = 13;

// The drawings that the page shows outside a page of its own, as the look's file makes them.
const drawingsOf = (names: string[]) =>
  JSON.parse(
    execFileSync(
      "bun",
      [
        "-e",
        `import { renderToStaticMarkup } from "react-dom/server"; import * as art from "./src/themes/date/art"; process.stdout.write(JSON.stringify(Object.fromEntries(${JSON.stringify(names)}.map((name) => [name, renderToStaticMarkup(art[name])]))))`,
      ],
      { encoding: "utf8" },
    ),
  ) as Record<string, string>;

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to its drawing's.
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`.
// - `inside(drawing, shape, part, x, y)`: whether the point (x, y) of a part lies in the fill of `shape` at this moment.
// - `outline(drawing, inside, strokes, steps)`: the box of everything in `inside` that shows, in the drawing's units,
//   with half the stroke of each line (none with `strokes` false), read at `steps` points along each.
// - `points(path)`: the points a path's `d` names, in order.
// - `onPage(drawing, x, y)`: where a point of a drawing is on the page with every move on it; `rest`: with none of the
//   drawing's own moves.
// - `shows(element, root)`: how much of it shows, its own opacity times each group's above it, up to `root`.
// - `holdTheCorner(time)`: holds every move of the corner that runs with the pass at `time` ms of it, as `holdTheWalk`
//   holds the walk.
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
  self.holdTheCorner = (time: number) => {
    for (const move of (document.querySelector("svg.pumpkin") as SVGSVGElement).getAnimations({ subtree: true })) {
      if (!["dt-fringe", "dt-glow"].includes((move as CSSAnimation).animationName)) continue;
      move.pause();
      move.currentTime = time;
    }
  };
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
    const shapes = inside.matches("path, circle, ellipse, rect") ? [inside] : [...inside.querySelectorAll("path, circle, ellipse, rect")];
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
  holdTheCorner: (time: number) => void;
};

const dress = (time: TimeOfDay | null) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", dressedIn("date", time)], { env: onThisMachine(), stdio: "pipe" });

// A guest of the event at `time` of day (by day unless a test says), in a browser of `width`, in a zone of its own when
// `zone` says one.
async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390, time: TimeOfDay = "day", zone?: string) {
  dress(time);
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 }, timezoneId: zone });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(kit);
  await context.addInitScript(heldWalk);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .dt-table-top")).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("data-time-of-day", time);
  if (motion === "no-preference") await expect(page.locator(".strutter.go")).toBeAttached();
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

// The bicycle at each of `times` (ms) of the pass, with every move of the page held there, and 2 frames for the drawing
// to set its wheels, cranks, and legs by where it is.
// - `left`: where the drawing's box starts on the page, in px; `perUnit`: px for each of its units; `rocks`: the turn
//   of the drawing itself, which a crosser that rolls does not have.
// - `wheels`: for each wheel, the bottom of its tyre and the ground line on the page, in px, and how far its spokes
//   have turned, in degrees.
// - `paws`: whether each pedal's middle is in its paw; `legs`: the length of each thigh and shin, and how far each hip
//   is from its place; `seated`: for each fox, whether the top of its saddle is in its body, and how far the bottom of
//   its body is from the saddle's top, in units.
// - `bell`, `rings`: how far the bell has turned, and how much of the rings shows; `bellOnPage`: where the bell is.
// - `fringe`: the tangent of the fringe's skew (by day); `glows`: for each bulb, how far its glow has grown, times how
//   much of it shows (in the evening); `drawn`: where the bicycle's ink reaches, in its units.
const rideAt = (page: Page, times: number[]) =>
  page.evaluate(
    async ({ times, GROUND }) => {
      const { into, shows, inside, outline, points, onPage, holdTheWalk, holdTheCorner } = window as unknown as Kit & HeldWalk;
      const walker = document.querySelector(".strutter") as HTMLElement;
      const bicycle = walker.querySelector("svg") as SVGSVGElement;
      const one = <T extends SVGGraphicsElement>(name: string, from: Element = bicycle) => from.querySelector(name) as T;
      const all = <T extends SVGGraphicsElement>(name: string) => [...bicycle.querySelectorAll<T>(name)];
      const turn = (part: SVGGraphicsElement) => {
        const m = into(part.parentElement as unknown as SVGGraphicsElement, part);
        return (Math.atan2(m.b, m.a) * 180) / Math.PI;
      };
      const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
      const fringe = corner.querySelector(".dt-fringe") as SVGGraphicsElement | null;
      const legs = all<SVGGElement>(".dt-leg").map((leg) => ({
        leg,
        rider: Number(leg.dataset.rider),
        late: Number(leg.dataset.late),
        path: leg.querySelector("path") as SVGPathElement,
        paw: one<SVGEllipseElement>(".dt-paw", leg),
      }));
      const cranks = all<SVGGElement>(".dt-crank");
      const found = [];
      for (const time of times) {
        await holdTheWalk(time, 2);
        holdTheCorner(time);
        const box = bicycle.getBoundingClientRect();
        const view = bicycle.viewBox.baseVal;
        found.push({
          time,
          going: walker.classList.contains("go"),
          left: box.left,
          perUnit: Math.min(box.width / view.width, box.height / view.height),
          rocks: getComputedStyle(bicycle).transform,
          wheels: all<SVGCircleElement>(".dt-tyre").map((tyre, nth) => {
            const outer = tyre.r.baseVal.value + Number.parseFloat(getComputedStyle(tyre).strokeWidth) / 2;
            const { x, y } = new DOMPoint(tyre.cx.baseVal.value, tyre.cy.baseVal.value + outer).matrixTransform(into(bicycle, tyre));
            return { bottom: onPage(bicycle, x, y).y, ground: onPage(bicycle, 0, GROUND).rest.y, turn: turn(all(".dt-spokes")[nth]) };
          }),
          paws: legs.map(({ rider, late, paw }) => {
            const crank = cranks.find((one) => Number(one.dataset.rider) === rider && Number(one.dataset.late) === late) as SVGGElement;
            const pedal = one<SVGCircleElement>(".dt-pedal", crank);
            return inside(bicycle, paw, pedal, pedal.cx.baseVal.value, pedal.cy.baseVal.value);
          }),
          legs: legs.map(({ rider, path }) => {
            const [hip, knee, ankle] = points(path);
            const saddle = one<SVGGeometryElement>(`.dt-saddle-${rider}`);
            const { x, y, width } = saddle.getBBox();
            return {
              thigh: Math.hypot(knee[0] - hip[0], knee[1] - hip[1]),
              shin: Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]),
              hipOnSaddle: Math.abs(hip[0] - (x + width / 2)) < width / 2 && Math.abs(hip[1] - y) < 1,
            };
          }),
          seated: all<SVGEllipseElement>(".dt-body").map((body, rider) => {
            const saddle = one<SVGGeometryElement>(`.dt-saddle-${rider}`);
            const { x, y, width } = saddle.getBBox();
            const lowest = outline(bicycle, body, false, 240).bottom;
            return { topInBody: inside(bicycle, body, saddle, x + width / 2, y + 0.3), bodyBottomOff: lowest - y };
          }),
          bell: turn(one(".dt-bell")),
          rings: shows(one(".dt-rings"), bicycle),
          bellOnPage: onPage(bicycle, 79.6, 57).x,
          fringe: fringe ? new DOMMatrix(getComputedStyle(fringe).transform === "none" ? undefined : getComputedStyle(fringe).transform).c : 0,
          glows: [...corner.querySelectorAll<SVGCircleElement>(".dt-glow")].map((glow) => {
            const { transform, opacity } = getComputedStyle(glow);
            return (transform === "none" ? 1 : new DOMMatrix(transform).a) * Number(opacity);
          }),
          drawn: outline(bicycle, bicycle, true, 40),
        });
      }
      return found;
    },
    { times, GROUND },
  );

test("as the foxes ride, both wheels stay on the ground line and the bicycle does not rock; each paw stays on its pedal, each leg keeps its length, and each fox sits on its saddle; all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await rideAt(
    page,
    Array.from({ length: 31 }, (_, nth) => 600 + nth * 250),
  );
  for (const { time, going, rocks, wheels, paws, legs, seated, drawn } of moments) {
    expect(going, `the pass is on at ${time} ms`).toBe(true);
    expect(rocks, `the bicycle does not rock at ${time} ms`).toBe("none");
    for (const [nth, { bottom, ground }] of wheels.entries()) expect(Math.abs(bottom - ground), `wheel ${nth} on the ground line at ${time} ms, in px`).toBeLessThan(0.5);
    expect(paws, `each paw on its pedal at ${time} ms`).toEqual([true, true, true, true]);
    for (const [nth, { thigh, shin, hipOnSaddle }] of legs.entries()) {
      expect(thigh, `leg ${nth}: the thigh keeps its length at ${time} ms`).toBeCloseTo(14, 1);
      expect(shin, `leg ${nth}: the shin keeps its length at ${time} ms`).toBeCloseTo(13.4, 1);
      expect(hipOnSaddle, `leg ${nth}: the hip is on its saddle at ${time} ms`).toBe(true);
    }
    for (const [rider, { topInBody, bodyBottomOff }] of seated.entries()) {
      expect(topInBody, `fox ${rider} sits on its saddle at ${time} ms`).toBe(true);
      expect(bodyBottomOff, `fox ${rider}: its body comes down onto the saddle, and not past it, at ${time} ms`).toBeGreaterThan(0);
      expect(bodyBottomOff, `fox ${rider}: its body comes down onto the saddle, and not past it, at ${time} ms`).toBeLessThan(2.6);
    }
    expect(Math.max(-drawn.left, -drawn.top, drawn.right - 100, drawn.bottom - 100), `inside its box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  const cranks = new Set(moments.map(({ wheels }) => wheels[0].turn.toFixed(0)));
  expect(cranks.size, "the wheels turn").toBeGreaterThan(10);
  await close();
});

// The wheel's turn from one moment to the next, in radians, the short way round.
const turned = (from: number, to: number) => ((((to - from + 540) % 360) - 180) * Math.PI) / 180;

for (const width of [320, 390, 1280]) {
  test(`${width} wide, the wheels turn as far as the bicycle rolls, so they do not skid; once in the pass, while the bicycle is on the screen, the front fox rings the bell; and the umbrella's fringe sways while the bicycle passes behind the corner`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
      const moments = await rideAt(
      page,
      Array.from({ length: 91 }, (_, nth) => nth * 100),
    );
    const corner = await page.locator("svg.pumpkin").evaluate((one) => {
      (one as SVGSVGElement).style.animation = "none";
      const { left, right } = one.getBoundingClientRect();
      return { left, right };
    });
    for (const [nth, now] of moments.entries()) {
      if (!nth) continue;
      const before = moments[nth - 1];
      const rolled = now.left - before.left;
      for (const wheel of [0, 1]) {
        const along = turned(before.wheels[wheel].turn, now.wheels[wheel].turn) * WHEEL * now.perUnit;
        expect(Math.abs(along - rolled), `${width} wide, wheel ${wheel} from ${before.time} to ${now.time} ms: how far it skids, in px`).toBeLessThan(
          Math.max(0.6, rolled * 0.03),
        );
      }
    }
    const ringing = moments.filter(({ rings }) => rings > 0.5);
    expect(ringing.length, "the bell rings").toBeGreaterThan(0);
    const runs = moments.filter(({ rings }, nth) => rings > 0.5 && !(moments[nth - 1]?.rings > 0.5));
    expect(runs.length, "once in the pass").toBe(1);
    for (const { time, bellOnPage } of ringing) {
      expect(bellOnPage, `the bell is on the screen as it rings at ${time} ms`).toBeGreaterThan(0);
      expect(bellOnPage, `the bell is on the screen as it rings at ${time} ms`).toBeLessThan(width);
    }
    expect(Math.max(...ringing.map(({ bell }) => Math.abs(bell))), "the bell shakes as it rings, in degrees").toBeGreaterThan(8);
    const swaying = moments.filter(({ fringe }) => Math.abs(fringe) > 0.02);
    expect(swaying.length, "the fringe sways").toBeGreaterThan(0);
    for (const { time, left, perUnit } of swaying) {
      expect(left + BOX * perUnit, `the bicycle is on the screen while the fringe sways, at ${time} ms`).toBeGreaterThan(0);
      expect(left, `the bicycle is on the screen while the fringe sways, at ${time} ms`).toBeLessThan(width);
    }
    const behind = swaying.filter(({ left, perUnit }) => left + BOX * perUnit > corner.left && left < corner.right);
    expect(behind.length, "the fringe sways while the bicycle is behind the corner").toBeGreaterThan(3);
    expect(moments.at(-1)?.fringe ?? 1, "and holds still at the end of the pass").toBeCloseTo(0, 5);
    await close();
  });
}

test("with less motion, the bicycle's wheels, cranks, and legs keep still, the bell does not ring, and the scarf hangs still, even when a pass is asked for", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const before = await page.locator(".strutter").evaluate((walker) => [...walker.querySelectorAll(".dt-spokes, .dt-crank, .dt-leg path")].map((part) => part.getAttribute("transform") ?? part.getAttribute("d")));
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  await page.waitForTimeout(300);
  const still = await page.locator(".strutter").evaluate((walker) => ({
    parts: [...walker.querySelectorAll(".dt-spokes, .dt-crank, .dt-leg path")].map((part) => part.getAttribute("transform") ?? part.getAttribute("d")),
    rings: getComputedStyle(walker.querySelector(".dt-rings") as Element).opacity,
    moves: walker.getAnimations({ subtree: true }).length,
  }));
  expect(still).toEqual({ parts: before, rings: "0", moves: 0 });
  await close();
});

test("the back fox's scarf flutters on its knot, and stays inside the box", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const { tandem: bicycle } = drawingsOf(["tandem"]);
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-bicycle" viewBox="0 0 100 100" width="200" height="200">${art}</svg>`);
  }, bicycle);
  const moments = await page.locator("svg.the-bicycle").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, outline } = window as unknown as Kit;
    const scarf = drawing.querySelector(".dt-scarf") as SVGGraphicsElement;
    const knot = drawing.querySelector(".dt-knot") as SVGCircleElement;
    const [x, y] = [knot.cx.baseVal.value, knot.cy.baseVal.value];
    const parent = scarf.parentElement as unknown as SVGGraphicsElement;
    const moves = scarf.getAnimations();
    return Array.from({ length: 19 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 40 * nth;
      }
      const m = into(parent, scarf);
      return { off: slip(drawing, scarf, parent, x, y), turn: (Math.atan2(m.b, m.a) * 180) / Math.PI, box: outline(drawing, scarf), moves: moves.length };
    });
  });
  expect(moments[0].moves).toBe(1);
  for (const { off, box } of moments) {
    expect(off, "the scarf turns on its knot").toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - BOX, box.bottom - BOX)).toBeLessThanOrEqual(0);
  }
  const turns = moments.map(({ turn }) => turn);
  expect(Math.max(...turns) - Math.min(...turns), "it flutters, in degrees").toBeGreaterThan(8);
  await close();
});

// Which corner the page draws: the open umbrella, or the folded umbrella and the bulbs that are lit.
const cornerShown = (page: Page) =>
  page.locator("svg.pumpkin").evaluate((corner) => ({
    open: corner.querySelectorAll(".dt-canopy").length,
    folded: corner.querySelectorAll(".dt-furled").length,
    lit: [...corner.querySelectorAll(".dt-bulb")].filter((bulb) => getComputedStyle(bulb).fill === "rgb(255, 213, 107)").length,
  }));
const CORNER = { day: { open: 1, folded: 0, lit: 0 }, evening: { open: 0, folded: 1, lit: 5 } } as const;
const AT = { day: "1 pm", evening: "8 pm" } as const;

for (const time of ["day", "evening"] as const) {
  test(`at ${AT[time]} in Chicago, the corner shows ${time === "day" ? "the open umbrella and no lit bulb" : "the folded umbrella and the lit bulbs"}; with less motion it keeps still, also in a pass`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    for (const motion of ["no-preference", "reduce"] as const) {
      const { page, close } = await aGuest(browser, baseURL, motion, 390, time);
      expect(await cornerShown(page), `${motion}: the ${time} corner`).toEqual(CORNER[time]);
      if (motion === "reduce") {
        await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
        const still = await page.locator("svg.pumpkin").evaluate((corner) => ({
          moves: corner.getAnimations({ subtree: true }).filter((move) => (move as CSSAnimation).animationName !== "settle").length,
          parts: [...corner.querySelectorAll(".dt-fringe, .dt-glow, .dt-flame")].map((part) => getComputedStyle(part).transform),
        }));
        expect(still.moves, "nothing in the corner moves").toBe(0);
        expect(new Set(still.parts), "each part as drawn").toEqual(new Set(["none"]));
      }
      await close();
    }
  });
}

test("in a browser in Tokyo, where a 1 pm Chicago event starts at 3 am, the corner still shows the day", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce", 390, "day", "Asia/Tokyo");
  expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe("Asia/Tokyo");
  expect(await cornerShown(page)).toEqual(CORNER.day);
  await close();
});

// What is painted at the point (x, y) of a drawing, from the top down: the class of each shape there that can be seen,
// or its tag. A corner takes no pointer, so here it does.
const onTopAt = (drawing: SVGSVGElement, x: number, y: number) => {
  const { shows } = window as unknown as Kit;
  drawing.style.pointerEvents = "auto";
  const at = new DOMPoint(x, y).matrixTransform(drawing.getScreenCTM() as DOMMatrix);
  return document
    .elementsFromPoint(at.x, at.y)
    .filter((shape) => shape !== drawing && drawing.contains(shape) && shows(shape, drawing) > 0.02)
    .map((shape) => shape.getAttribute("class") ?? shape.tagName);
};

// The corner as the page draws it, still, in its own units: where each part is, and what holds what.
const cornerParts = (page: Page) =>
  page.evaluate(() => {
    const { into, points } = window as unknown as Kit;
    const { onTopAt } = window as unknown as { onTopAt: (drawing: SVGSVGElement, x: number, y: number) => string[] };
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const perUnit = corner.getBoundingClientRect().width / 64;
    const box = (name: string) => {
      const part = corner.querySelector(name) as SVGGraphicsElement;
      const { x, y, width, height } = part.getBBox();
      const [a, b] = [new DOMPoint(x, y).matrixTransform(into(corner, part)), new DOMPoint(x + width, y + height).matrixTransform(into(corner, part))];
      return { left: a.x, top: a.y, right: b.x, bottom: b.y };
    };
    const table = box(".dt-table-top");
    const cups = [...corner.querySelectorAll<SVGGElement>(".dt-cup")].map((cup) => {
      const saucer = cup.querySelector("ellipse") as SVGEllipseElement;
      return saucer.cy.baseVal.value + saucer.ry.baseVal.value - table.top;
    });
    if (corner.querySelector(".dt-canopy")) {
      const poleLine = corner.querySelector(".dt-pole") as SVGPathElement;
      const pole = points(poleLine).map(([x, y]) => {
        const at = new DOMPoint(x, y).matrixTransform(into(corner, poleLine));
        return [at.x, at.y] as [number, number];
      });
      return {
        perUnit,
        table,
        cups,
        canopy: box(".dt-canopy"),
        pole: { top: pole[0], foot: pole.at(-1) as [number, number] },
        poleIntoTable: onTopAt(corner, pole[0][0], table.top + 0.9),
      };
    }
    const wire = corner.querySelector(".dt-wire") as SVGPathElement;
    const along = (count: number) => Array.from({ length: count + 1 }, (_, nth) => wire.getPointAtLength((wire.getTotalLength() * nth) / count));
    const candle = corner.querySelector(".dt-jar") as SVGRectElement;
    return {
      perUnit,
      table,
      cups,
      folded: box(".dt-furled"),
      wire: { start: [along(1)[0].x, along(1)[0].y], end: [along(1)[1].x, along(1)[1].y], low: Math.max(...along(40).map(({ y }) => y)) },
      poleTop: points(corner.querySelector(".dt-folded-pole") as SVGPathElement)[0],
      postTop: points(corner.querySelector(".dt-post") as SVGPathElement)[0],
      lights: [...corner.querySelectorAll<SVGGElement>(".dt-light")].map((light) => {
        const socket = light.querySelector("rect") as SVGRectElement;
        const bulb = light.querySelector(".dt-bulb") as SVGCircleElement;
        const [x, y] = [socket.x.baseVal.value + socket.width.baseVal.value / 2, socket.y.baseVal.value];
        return { onWire: Math.min(...along(200).map((at) => Math.hypot(at.x - x, at.y - y))), size: bulb.r.baseVal.value * 2 * perUnit };
      }),
      candleOff: candle.y.baseVal.value + candle.height.baseVal.value - table.top,
    };
  });
type DayParts = { perUnit: number; table: Box; cups: number[]; canopy: Box; pole: { top: [number, number]; foot: [number, number] }; poleIntoTable: string[] };
type EveningParts = {
  perUnit: number;
  table: Box;
  cups: number[];
  folded: Box;
  wire: { start: [number, number]; end: [number, number]; low: number };
  poleTop: [number, number];
  postTop: [number, number];
  lights: { onWire: number; size: number }[];
  candleOff: number;
};

// Each corner on the page at its real size on a phone, 58 px. By day: the table stands under the open canopy, which
// reaches past both ends of its top, and the umbrella's pole goes from the canopy down into the top. In the evening:
// the umbrella is folded beside the table, clear of its top; the string of lights hangs from the top of the folded
// umbrella's pole and from the top of the post, and sags over the table; each bulb hangs from the string; the candle
// stands on the table's top. At both times each cup stands on the top.
for (const width of [320, 390]) {
  for (const time of ["day", "evening"] as const) {
    test(`${width} wide, at ${AT[time]}, ${time === "day" ? "the table stands under the open umbrella" : "the folded umbrella stands beside the table, and the lit string of lights hangs from two poles over it"}; each part is large enough to see in the corner`, async ({
      browser,
      baseURL,
    }) => {
      ownSizeOnly();
      const { page, close } = await aGuest(browser, baseURL, "reduce", width, time);
      await page.addScriptTag({ content: `window.onTopAt = ${onTopAt.toString()}` });
      const found = await cornerParts(page);
      expect(found.perUnit * 64, "the corner's width, in px").toBeLessThan(70);
      expect((found.table.right - found.table.left) * found.perUnit, "the table's width, in px").toBeGreaterThan(20);
      for (const off of found.cups) expect(Math.abs(off), "a cup stands on the table's top").toBeLessThan(0.05);
      if (time === "day") {
        const { canopy, table, pole, poleIntoTable, perUnit } = found as DayParts;
        expect(canopy.left, "the canopy reaches past the table's left end").toBeLessThan(table.left);
        expect(canopy.right, "and past its right end").toBeGreaterThan(table.right);
        expect(canopy.bottom, "the canopy is over the table").toBeLessThan(table.top);
        expect(pole.top[1], "the pole starts in the canopy").toBeGreaterThanOrEqual(canopy.top);
        expect(pole.top[1], "the pole starts in the canopy").toBeLessThan(canopy.bottom);
        expect(pole.foot[1], "and goes down to the table's top").toBeGreaterThanOrEqual(table.top);
        expect(poleIntoTable.slice(0, 2), "into the top, which is painted over it").toEqual(["dt-table-top", "dt-pole"]);
        expect((canopy.right - canopy.left) * perUnit, "the open canopy's width, in px").toBeGreaterThan(40);
      } else {
        const { folded, table, wire, poleTop, postTop, lights, candleOff, perUnit } = found as EveningParts;
        expect(folded.right, "the folded umbrella stands beside the table, clear of its top").toBeLessThan(table.left);
        expect((folded.bottom - folded.top) * perUnit, "the folded umbrella's height, in px").toBeGreaterThan(18);
        expect(Math.hypot(wire.start[0] - poleTop[0], wire.start[1] - poleTop[1]), "the lights hang from the top of the folded umbrella's pole").toBeLessThan(1.2);
        expect(Math.hypot(wire.end[0] - postTop[0], wire.end[1] - postTop[1]), "and from the top of the post").toBeLessThan(1.2);
        expect(wire.low, "and sag over the table").toBeLessThan(table.top);
        expect(lights.length, "five bulbs").toBe(5);
        for (const { onWire, size } of lights) {
          expect(onWire, "each bulb hangs from the string").toBeLessThan(0.3);
          expect(size, "a bulb's size, in px").toBeGreaterThan(1.6);
        }
        expect(Math.abs(candleOff), "the candle stands on the table's top").toBeLessThan(0.05);
      }
      await close();
    });
  }
}

// In the evening, as the bicycle passes: each bulb glows brighter once, one after another from left to right, while
// the bicycle is on the screen, and is as it was at the end of the pass. The candle's flame flickers.
for (const width of [320, 390, 1280]) {
  test(`${width} wide, at 8 pm, the bulbs glow brighter one after another from left to right while the bicycle is on the screen, and settle; the flame flickers`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width, "evening");
    const moments = await rideAt(
      page,
      Array.from({ length: 91 }, (_, nth) => nth * 100),
    );
    const [first, last] = [moments[0], moments.at(-1) as (typeof moments)[number]];
    expect(first.glows.length, "five bulbs glow").toBe(5);
    const brightest = first.glows.map((_, nth) => {
      const most = Math.max(...moments.map(({ glows }) => glows[nth]));
      expect(most, `bulb ${nth} glows brighter`).toBeGreaterThan(first.glows[nth] * 1.6);
      return moments.findIndex(({ glows }) => glows[nth] === most);
    });
    for (let nth = 1; nth < brightest.length; nth++) expect(brightest[nth], `bulb ${nth} is brightest after bulb ${nth - 1}`).toBeGreaterThan(brightest[nth - 1]);
    for (const { time, glows, left, perUnit } of moments.filter(({ glows }, at) => glows.some((glow, nth) => glow > first.glows[nth] * 1.05))) {
      expect(left + BOX * perUnit, `the bicycle is on the screen while a bulb glows, at ${time} ms (${glows.map((glow) => glow.toFixed(1))})`).toBeGreaterThan(0);
      expect(left, `the bicycle is on the screen while a bulb glows, at ${time} ms`).toBeLessThan(width);
    }
    expect(last.glows.map((glow) => glow.toFixed(2)), "and settles as it was").toEqual(first.glows.map((glow) => glow.toFixed(2)));
    expect(await page.locator("svg.pumpkin .dt-flame").evaluate((flame) => flame.getAnimations().length), "the flame flickers").toBe(1);
    await close();
  });
}

// Host mode follows the draft's time of day before the save: the host's preview is the server's answer to the draft.
const eventPanel = (page: Page) => page.locator('.hostpanel[aria-label="Event"]');
async function editRow(page: Page, row: string) {
  const panel = eventPanel(page);
  if (!(await panel.isVisible())) await page.getByRole("button", { name: "Event", exact: true }).click();
  const edit = panel.getByRole("button", { name: "Edit" });
  if (await edit.isVisible()) await edit.click();
  await panel.getByRole("button", { name: new RegExp(`^${row} `) }).click();
}

test("in host mode, on an event at 8 pm, a draft that moves it to 1 pm shows the day corner before the save, Discard shows the evening one, and after a save a guest's next load shows the day one", async ({
  page,
  browser,
  baseURL,
}) => {
  dress("evening");
  await openAsHost(page);
  await expect.poll(() => cornerShown(page)).toEqual(CORNER.evening);
  await editRow(page, "When");
  const time = eventPanel(page).getByLabel("Time", { exact: true });
  await time.fill("13:00");
  await time.blur();
  await expect(page.locator(".card .when")).toContainText("at 1 pm Central");
  await expect.poll(() => cornerShown(page), { message: "the draft's day corner, before the save" }).toEqual(CORNER.day);
  await eventPanel(page).getByRole("button", { name: "Discard changes" }).click();
  await expect.poll(() => cornerShown(page), { message: "Discard: the saved evening corner" }).toEqual(CORNER.evening);
  await editRow(page, "When");
  await time.fill("13:00");
  await time.blur();
  await eventPanel(page).getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  const guest = await (await browser.newContext({ baseURL, viewport: page.viewportSize() })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(guest.locator("svg.pumpkin .dt-table-top")).toBeAttached();
  expect(await cornerShown(guest), "the guest's next load: the day corner").toEqual(CORNER.day);
  await guest.context().close();
});

test("in host mode, a draft that keeps 6 pm on the event's day and moves the town from Decatur to Amarillo, Texas, where the sun sets later, shows the day corner: the town counts", async ({
  page,
}) => {
  dress(null);
  await openAsHost(page);
  await expect.poll(() => cornerShown(page), { message: "6 pm in Decatur: the evening corner" }).toEqual(CORNER.evening);
  await editRow(page, "Place on the map");
  const box = eventPanel(page).getByLabel("Town or city");
  await box.fill("amarillo");
  await eventPanel(page).getByRole("list", { name: "Towns" }).getByRole("button", { name: "Amarillo, Texas" }).click();
  await expect(page.locator(".card .when")).toContainText("at 6 pm Central");
  await expect.poll(() => cornerShown(page), { message: "6 pm in Amarillo: the day corner" }).toEqual(CORNER.day);
});

test("in Practice, the Time field shows for Date and not for Thanksgiving; Evening, 9 pm draws the evening corner, and Day, 1 pm the day corner", async ({
  page,
}) => {
  await openList(page);
  await expect(page.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(page).toHaveURL(/\/practice$/);
  const bar = page.getByRole("region", { name: "Practice", exact: true });
  const more = bar.getByRole("button", { name: "More", exact: true });
  // In the bar's line from 1200 pixels; under that, in More, which a pick closes.
  const time = async () => {
    const field = bar.getByRole("combobox", { name: "Time", exact: true });
    if (!(await field.isVisible()) && (await more.getAttribute("aria-expanded")) !== "true") await more.click();
    return field;
  };
  await expect(page.locator(".card .when")).toContainText("at 6 pm");
  expect(await (await time()).count(), "no Time for Thanksgiving").toBe(0);
  if ((await more.getAttribute("aria-expanded")) === "true") await more.click();
  await pickLook(bar, "Date");
  await expect(await time()).toHaveValue("evening");
  await expect(page.locator(".card .when")).toContainText("at 9 pm");
  await expect.poll(() => cornerShown(page)).toEqual(CORNER.evening);
  await (await time()).selectOption({ label: "Day, 1 pm" });
  await expect(await time()).toHaveValue("day");
  await expect(page.locator(".card .when")).toContainText("at 1 pm");
  await expect.poll(() => cornerShown(page)).toEqual(CORNER.day);
});

// Drawn at the size it has beside "Thank you" (58 px).
test("beside Thank you, each straw goes from the milkshake into its fox's mouth, the foxes blink, and each tail swishes on its root; all of it stays inside the box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const { foxesThanks } = drawingsOf(["foxesThanks"]);
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-foxes" viewBox="0 0 64 64" width="58" height="58">${art}</svg>`);
  }, foxesThanks);
  const found = await page.locator("svg.the-foxes").evaluate((drawing: SVGSVGElement) => {
    const { into, inside, slip, outline, points } = window as unknown as Kit;
    const shake = drawing.querySelector(".dt-shake") as SVGGeometryElement;
    const glass = drawing.querySelector(".dt-glass") as SVGGeometryElement;
    const straws = ["left", "right"].map((side) => {
      const straw = drawing.querySelector(`.dt-straw-${side}`) as SVGGElement;
      const [low, high] = points(straw.querySelector("path") as SVGPathElement);
      const face = drawing.querySelector(`.dt-fox-${side} .dt-face`) as SVGGeometryElement;
      return {
        side,
        inShake: inside(drawing, shake, straw, ...low),
        behindGlass: glass.compareDocumentPosition(straw) & Node.DOCUMENT_POSITION_PRECEDING ? true : false,
        atMouth: inside(drawing, face, straw, ...high),
      };
    });
    const tails = [".dt-swish-left", ".dt-swish-right"].map((name) => drawing.querySelector(name) as SVGGraphicsElement);
    const roots = tails.map((tail) => points(tail.querySelector("path") as SVGPathElement)[0]);
    const blink = drawing.querySelector(".dt-blink") as SVGGraphicsElement;
    const moves = drawing.getAnimations({ subtree: true });
    const still = outline(drawing, drawing);
    const moments = Array.from({ length: 85 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 50 * nth;
      }
      return {
        time: 50 * nth,
        off: tails.map((tail, at) => slip(drawing, tail, tail.parentElement as unknown as SVGGraphicsElement, ...roots[at])),
        turns: tails.map((tail) => {
          const m = into(tail.parentElement as unknown as SVGGraphicsElement, tail);
          return (Math.atan2(m.b, m.a) * 180) / Math.PI;
        }),
        open: into(blink.parentElement as unknown as SVGGraphicsElement, blink).d,
        box: tails.map((tail) => outline(drawing, tail)),
      };
    });
    return { straws, still, moments };
  });
  for (const { side, inShake, behindGlass, atMouth } of found.straws) {
    expect(inShake, `the ${side} straw starts in the milkshake`).toBe(true);
    expect(behindGlass, `and goes into it behind the glass`).toBe(true);
    expect(atMouth, `and ends at the ${side} fox's mouth`).toBe(true);
  }
  expect(Math.max(-found.still.left, -found.still.top, found.still.right - 64, found.still.bottom - 64), "inside the box").toBeLessThanOrEqual(0.05);
  for (const { time, off, box } of found.moments) {
    for (const [nth, one] of off.entries()) expect(one, `tail ${nth} turns on its root at ${time} ms`).toBeLessThan(0.05);
    for (const one of box) expect(Math.max(-one.left, -one.top, one.right - 64, one.bottom - 64), `a tail inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  for (const nth of [0, 1]) {
    const turns = found.moments.map(({ turns }) => Math.abs(turns[nth]));
    expect(Math.max(...turns), `tail ${nth} swishes, in degrees`).toBeGreaterThan(6);
  }
  expect(Math.min(...found.moments.map(({ open }) => open)), "they blink").toBeLessThan(0.3);
  await close();
});

for (const [answer, says, board] of [
  ["Yes", ["IT'S A", "DATE!"], ".dt-chalkboard"],
  ["No", ["RAIN", "CHECK?"], ".dt-sign"],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the foxes stand behind a ${answer === "Yes" ? "café chalkboard" : "sign under a small rain umbrella"} that says ${says.join(" ")}, each word inside it, their faces above it`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(board)).toBeAttached();
    const found = await drawing.evaluate((art, board) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      const umbrella = art.querySelector(".dt-rain-umbrella");
      return {
        lines: [...art.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        board: box(art.querySelector(board) as Element),
        faces: [...art.querySelectorAll(".dt-face")].map(box),
        umbrella: umbrella ? box(umbrella) : null,
      };
    }, board);
    expect(found.lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of found.lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(found.board.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(found.board.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(found.board.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(found.board.bottom);
    }
    expect(found.faces.length).toBe(2);
    for (const face of found.faces) expect(face.bottom, "each fox's face is above the board").toBeLessThanOrEqual(found.board.top);
    if (answer === "No") {
      const umbrella = found.umbrella as Box;
      expect(umbrella.bottom, "the umbrella is over the sign").toBeLessThanOrEqual(found.board.top);
      expect(umbrella.left, "and over its middle").toBeLessThan((found.board.left + found.board.right) / 2);
      expect(umbrella.right, "and over its middle").toBeGreaterThan((found.board.left + found.board.right) / 2);
    } else expect(found.umbrella, "no umbrella after a Yes").toBeNull();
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

test("in the email picture, each move turns about the point the drawing has for it: each fox leans in about the foot of its body, the cherry hops from where it sits on the cream, and each tail swishes on its root; every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "date");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/date.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual(["dt-pic-lean-left", "dt-pic-lean-right", "dt-pic-cherry", "dt-pic-tail-left", "dt-pic-tail-right"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  await page.addScriptTag({ content: `(${kit.toString()})()` });
  const found = await page.evaluate((moves) => {
    const { points } = window as unknown as Kit;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (part: SVGGraphicsElement) => (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(part.getScreenCTM() as DOMMatrix);
    const cherry = drawing.querySelector(".dt-pic-cherry .dt-cherry") as SVGCircleElement;
    // The middle of the foot of each fox's body: where its chest meets the table.
    const foot = (side: string) => {
      const chest = points(drawing.querySelector(`.dt-pic-lean-${side} .dt-chest`) as SVGPathElement);
      const [first, last] = [chest[0], chest.at(-1) as [number, number]];
      return [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2] as [number, number];
    };
    const joints: Record<string, [number, number]> = {
      "dt-pic-lean-left": foot("left"),
      "dt-pic-lean-right": foot("right"),
      "dt-pic-cherry": [cherry.cx.baseVal.value, cherry.cy.baseVal.value],
      "dt-pic-tail-left": points(drawing.querySelector(".dt-pic-tail-left path") as SVGPathElement)[0],
      "dt-pic-tail-right": points(drawing.querySelector(".dt-pic-tail-right path") as SVGPathElement)[0],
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

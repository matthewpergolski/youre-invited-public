import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// The engagement party: a puppy trots across with the ring box in its mouth and balloons on its collar, and two
// glasses of pink lemonade in the corner lift and clink now and then.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'engagement'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .en-burst")).toBeAttached();
  return { page, close: () => context.close() };
}

type Box = { left: number; right: number; top: number; bottom: number };

// The glasses, with their moves stopped at `share` of their turn (`null`: as the page shows it now), in the corner's
// own units. The corner's own sway is held still, so only its drawing moves.
// - `gap`: how far apart the two rims are, edge to edge (below 0: one rim is in the other glass).
// - `tilts`: how far each glass leans, in degrees; `feet`: how high each glass's foot is.
// - `burst`: how much the burst of sparkles shows.
// - `fizz`: for each bubble that shows, whether it is in the lemonade of its own glass.
// - `box`: the box of everything the drawing shows, with half the stroke of each line.
const glasses = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    const toCorner = (element: SVGGraphicsElement) =>
      (corner.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const at = (element: SVGGraphicsElement, x: number, y: number) => new DOMPoint(x, y).matrixTransform(toCorner(element));
    const [left, right] = [...corner.querySelectorAll<SVGPathElement>(".en-cup .en-glass")];
    const corners = (glass: SVGPathElement) => {
      const { x, y, width, height } = glass.getBBox();
      return { topLeft: at(glass, x, y), topRight: at(glass, x + width, y), footLeft: at(glass, x + 1.5, y + height) };
    };
    const [one, two] = [corners(left), corners(right)];
    const half = Number.parseFloat(getComputedStyle(left).strokeWidth) / 2;
    const tilt = (glass: SVGPathElement) => {
      const m = toCorner(glass);
      return (Math.atan2(m.b, m.a) * 180) / Math.PI;
    };
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of corner.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
      const style = getComputedStyle(shape);
      let shows = 1;
      for (let part: Element | null = shape; part && part !== corner; part = part.parentElement) shows *= Number(getComputedStyle(part).opacity);
      if (shows < 0.01) continue;
      const into = toCorner(shape);
      const edge = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
      const length = shape.getTotalLength();
      for (let step = 0; step <= 120; step++) {
        const { x, y } = shape.getPointAtLength((length * step) / 120).matrixTransform(into);
        [minX, minY, maxX, maxY] = [Math.min(minX, x - edge), Math.min(minY, y - edge), Math.max(maxX, x + edge), Math.max(maxY, y + edge)];
      }
    }
    const burst = corner.querySelector(".en-burst") as SVGGElement;
    return {
      moves: moves.length,
      gap: two.topLeft.x - one.topRight.x - 2 * half,
      rimsLevel: Math.abs(two.topLeft.y - one.topRight.y),
      tilts: [tilt(left), tilt(right)],
      feet: [one.footLeft.y, two.footLeft.y],
      burst: Number(getComputedStyle(burst).opacity),
      fizz: [...corner.querySelectorAll<SVGCircleElement>(".en-fizz")]
        .filter((bubble) => Number(getComputedStyle(bubble).opacity) > 0.05)
        .map((bubble) => {
          const drink = bubble.closest(".en-cup")?.querySelector(".en-lemonade") as SVGPathElement;
          const middle = at(bubble, bubble.cx.baseVal.value, bubble.cy.baseVal.value).matrixTransform(toCorner(drink).inverse());
          return { inDrink: drink.isPointInFill(middle), risen: bubble.cy.baseVal.value - middle.y };
        }),
      box: { left: minX, top: minY, right: maxX, bottom: maxY } as Box,
    };
  }, share);

test("with less motion, the glasses keep still: upright on the tray, no fizz, and no burst", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, tilts, burst, fizz, gap } = await glasses(page, null);
  expect(moves).toBe(0);
  expect(tilts.map((tilt) => Math.abs(tilt) < 0.01)).toEqual([true, true]);
  expect(burst).toBe(0);
  expect(fizz).toEqual([]);
  expect(gap).toBeGreaterThan(10);
  await close();
});

test("the glasses lift and clink twice, rim to rim and never through each other, with a burst of sparkles only then; the lemonade fizzes inside its glass; all of it stays in the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 300 }, (_, nth) => nth / 300), 0.9999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await glasses(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  for (const { share, gap, box } of turn) {
    expect(gap, `the rims never pass into each other at ${share}`).toBeGreaterThan(-0.3);
    expect(box.left, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(box.right, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
    expect(box.top, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(box.bottom, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
  }
  // Two clinks: two runs of moments in which the rims touch, at the same height, with a moment apart between them.
  const touching = turn.map(({ gap, rimsLevel }) => gap < 0.3 && rimsLevel < 0.5);
  const clinks = touching.filter((now, nth) => now && !touching[nth - 1]).length;
  expect(clinks, "the glasses clink twice").toBe(2);
  // They are lifted off the tray as they clink.
  for (const { share, feet } of turn.filter((_, nth) => touching[nth]))
    for (const foot of feet) expect(foot, `lifted at ${share}`).toBeLessThan(first.feet[0] - 4);
  const bursting = turn.filter(({ burst }) => burst > 0.05);
  expect(Math.max(...bursting.map(({ burst }) => burst))).toBeGreaterThan(0.9);
  for (const { share, gap } of bursting) expect(gap, `the burst shows only as the rims meet, at ${share}`).toBeLessThan(2.5);
  const fizz = turn.flatMap(({ fizz }) => fizz);
  expect(fizz.length, "bubbles show").toBeGreaterThan(100);
  expect(fizz.every(({ inDrink }) => inDrink), "each bubble is in its own glass's lemonade").toBe(true);
  expect(Math.max(...fizz.map(({ risen }) => risen)), "the bubbles rise").toBeGreaterThan(10);
  expect(last.burst).toBe(0);
  for (const side of [0, 1]) {
    expect(last.tilts[side]).toBeCloseTo(first.tilts[side], 1);
    expect(last.feet[side]).toBeCloseTo(first.feet[side], 1);
  }
  await close();
});

// The puppy at one moment of its walk, in the drawing's own units. Every move of the drawing is stopped at `time`.
const puppyAt = (page: Page, times: number[]) =>
  page.evaluate((times) => {
    const puppy = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = puppy.getAnimations({ subtree: true });
    const toPuppy = (element: SVGGraphicsElement) => (puppy.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const at = (element: SVGGraphicsElement, x: number, y: number) => new DOMPoint(x, y).matrixTransform(toPuppy(element));
    const inFill = (shape: SVGGeometryElement, point: DOMPoint) => shape.isPointInFill(point.matrixTransform(toPuppy(shape).inverse()));
    const one = <T extends SVGGraphicsElement>(name: string) => puppy.querySelector(name) as T;
    const body = one<SVGEllipseElement>(".en-pup-body");
    const head = one<SVGCircleElement>(".en-pup-head");
    const jaw = one<SVGEllipseElement>(".en-jaw");
    const box = one<SVGRectElement>(".en-box");
    const lid = one<SVGGElement>(".en-lid");
    const lidEdge = lid.querySelector("rect") as SVGRectElement;
    const tail = one<SVGPathElement>(".en-tail path");
    const ear = one<SVGPathElement>(".en-ear path");
    const collar = one<SVGPathElement>(".en-collar path");
    const strings = [...puppy.querySelectorAll<SVGPathElement>(".en-string")];
    const shine = one<SVGGElement>(".en-shine");
    const { x: viewX, y: viewY, width, height } = puppy.viewBox.baseVal;
    return times.map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      const hinge = at(lidEdge, lidEdge.x.baseVal.value, lidEdge.y.baseVal.value + lidEdge.height.baseVal.value);
      const corner = at(box, box.x.baseVal.value, box.y.baseVal.value);
      const turned = toPuppy(lid);
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const shape of puppy.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
        const style = getComputedStyle(shape);
        const into = toPuppy(shape);
        const edge = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
        const length = shape.getTotalLength();
        for (let step = 0; step <= 100; step++) {
          const { x, y } = shape.getPointAtLength((length * step) / 100).matrixTransform(into);
          [left, top, right, bottom] = [Math.min(left, x - edge), Math.min(top, y - edge), Math.max(right, x + edge), Math.max(bottom, y + edge)];
        }
      }
      return {
        time,
        moves: moves.length,
        feet: [...puppy.querySelectorAll<SVGEllipseElement>(".en-foot")].map((foot) => {
          const low = at(foot, foot.cx.baseVal.value, foot.cy.baseVal.value + foot.ry.baseVal.value);
          return { x: low.x, y: low.y };
        }),
        hips: [...puppy.querySelectorAll<SVGRectElement>(".en-leg")].every((leg) =>
          inFill(body, at(leg, leg.x.baseVal.value + leg.width.baseVal.value / 2, leg.y.baseVal.value + 0.5)),
        ),
        boxInMouth: inFill(jaw, at(box, box.x.baseVal.value + 0.5, box.y.baseVal.value + box.height.baseVal.value / 2)),
        hingeOnBox: Math.hypot(hinge.x - corner.x, hinge.y - corner.y),
        lidTurn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI,
        shine: Number(getComputedStyle(shine).opacity),
        tailOnBody: inFill(body, tail.getPointAtLength(0).matrixTransform(toPuppy(tail))),
        earOnHead: inFill(head, ear.getPointAtLength(0).matrixTransform(toPuppy(ear))),
        stringsOnCollar: strings.every((string) => {
          const knot = string.getPointAtLength(0).matrixTransform(toPuppy(string));
          return collar.isPointInStroke(knot.matrixTransform(toPuppy(collar).inverse()));
        }),
        // How far the root of each part that turns has moved off the place on the puppy where it is joined: the tail's
        // on the body, the ear's on the head, and the strings' knot on the collar.
        slips: [
          [tail, body],
          [ear, head],
          ...strings.map((string) => [string, collar] as const),
        ].map(([part, on]) => {
          const root = (part as SVGPathElement).getPointAtLength(0);
          const moved = root.matrixTransform(toPuppy(part as SVGGraphicsElement));
          const joined = root.matrixTransform(toPuppy(on as SVGGraphicsElement));
          return Math.hypot(moved.x - joined.x, moved.y - joined.y);
        }),
        outside: Math.max(viewX - left, viewY - top, right - (viewX + width), bottom - (viewY + height)),
      };
    });
  }, times);

test("as the puppy trots, two feet are always on the ground and none slides, its hips stay on its legs, the ring box stays in its mouth, its tail, ear, and balloon strings stay on, and it all stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .en-lid")).toBeAttached();
  // Three turns of the balloons' sway, the longest loop, and the whole of the lid's pass: every 40 ms over 9.6 s.
  const moments = await puppyAt(
    page,
    Array.from({ length: 241 }, (_, nth) => Math.min(nth * 40, 9599)),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  expect(moments[0].feet).toHaveLength(4);
  const ground = 70;
  for (const { time, feet, hips, boxInMouth, hingeOnBox, tailOnBody, earOnHead, stringsOnCollar, slips, outside } of moments) {
    expect(feet.filter(({ y }) => Math.abs(y - ground) < 0.3).length, `two feet on the ground at ${time} ms`).toBeGreaterThanOrEqual(2);
    expect({ time, hips, boxInMouth, tailOnBody, earOnHead, stringsOnCollar }).toEqual({
      time,
      hips: true,
      boxInMouth: true,
      tailOnBody: true,
      earOnHead: true,
      stringsOnCollar: true,
    });
    expect(hingeOnBox, `the lid stays on its hinge at ${time} ms`).toBeLessThan(0.8);
    expect(Math.max(...slips), `the tail, the ear, and the strings stay where they are joined at ${time} ms`).toBeLessThan(0.3);
    expect(outside, `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  for (const side of [0, 1, 2, 3]) {
    const heights = moments.map(({ feet }) => ground - feet[side].y);
    const across = moments.map(({ feet }) => feet[side].x);
    // Each foot lifts, and comes down where it was: it does not slide along the ground.
    expect(Math.max(...heights), `foot ${side} lifts`).toBeGreaterThan(2);
    expect(Math.min(...heights), `foot ${side} comes down`).toBeLessThan(0.3);
    expect(Math.max(...across) - Math.min(...across), `foot ${side} stays in its place`).toBeLessThan(0.3);
  }
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, the ring box opens once in each pass while it is on the screen: the lid turns up about its hinge, the ring shines only while it is open, and the lid shuts again`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .en-lid")).toBeAttached();
    const moments = await page.evaluate(() => {
      const walker = document.querySelector(".strutter") as HTMLElement;
      const puppy = walker.querySelector("svg") as SVGSVGElement;
      for (const move of document.getAnimations()) move.pause();
      // The pass and every move of the puppy, held at one time of the pass.
      const moves = [...walker.getAnimations(), ...puppy.getAnimations({ subtree: true })];
      const lid = puppy.querySelector(".en-lid") as SVGGElement;
      const shine = puppy.querySelector(".en-shine") as SVGGElement;
      const box = puppy.querySelector(".en-box") as SVGRectElement;
      return Array.from({ length: 301 }, (_, nth) => Math.min(nth * 30, 8999)).map((time) => {
        for (const move of moves) move.currentTime = time;
        const turned = (puppy.getScreenCTM() as DOMMatrix).inverse().multiply(lid.getScreenCTM() as DOMMatrix);
        const { left, right } = box.getBoundingClientRect();
        return { time, lidTurn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI, shine: Number(getComputedStyle(shine).opacity), left, right };
      });
    });
    const open = moments.filter(({ lidTurn }) => lidTurn < -60);
    expect(open.length, "the lid stands open for a while").toBeGreaterThan(20);
    expect(Math.max(...moments.map(({ shine }) => shine)), "the ring shines").toBeGreaterThan(0.9);
    for (const { time, shine, lidTurn } of moments) if (shine > 0.05) expect(lidTurn, `open while the ring shines at ${time} ms`).toBeLessThan(-50);
    for (const { time, lidTurn, left, right } of moments)
      if (lidTurn < -5) expect(left >= 0 && right <= width, `the box is on the screen while it opens, at ${time} ms`).toBe(true);
    expect(Math.abs(moments[0].lidTurn)).toBeLessThan(0.5);
    expect(Math.abs(moments[moments.length - 1].lidTurn)).toBeLessThan(0.5);
    await close();
  });
}

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the otters' sign says ${says.join(" ")}, each word on the sign and clear of their paws`, async ({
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
    await expect(drawing.locator(".en-sign")).toBeAttached();
    const { lines, sign, paws } = await drawing.evaluate((otters) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...otters.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        sign: box(otters.querySelector(".en-sign") as Element),
        paws: [...otters.querySelectorAll(".en-sign-paw")].map(box),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    expect(paws).toHaveLength(2);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(sign.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(sign.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(sign.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(sign.bottom);
      for (const paw of paws)
        expect(line.right < paw.left || line.left > paw.right || line.bottom < paw.top, `${line.words} clear of a paw`).toBe(true);
    }
    for (const paw of paws) expect(paw.top < sign.bottom && paw.bottom > sign.bottom, "each paw holds the sign's bottom edge").toBe(true);
    await close();
  });
}

test("the falling bubbles wobble and the sparkles twinkle: each grows and shrinks over its own loop", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawings as they fall.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const changes = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    drawings.flatMap((drawing) =>
      [...drawing.querySelectorAll<SVGGElement>(".en-wobble, .en-twinkle")].map((part) => {
        const [move] = part.getAnimations();
        if (!move) return { part: part.getAttribute("class"), change: 0 };
        move.pause();
        const sizes = [0, 0.25, 0.5, 0.75].map((share) => {
          move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
          const { width, height } = part.getBoundingClientRect();
          return [width, height];
        });
        const change = Math.max(...sizes.flatMap(([width, height]) => [Math.abs(width / sizes[0][0] - 1), Math.abs(height / sizes[0][1] - 1)]));
        return { part: part.getAttribute("class"), change };
      }),
    ),
  );
  expect(new Set(changes.map(({ part }) => part))).toEqual(new Set(["en-wobble", "en-twinkle"]));
  for (const { part, change } of changes) expect(change, `${part} changes size`).toBeGreaterThan(0.03);
  await close();
});

test("the otter pup that floats down holds its bubble wand in its paw", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawing as it falls.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const held = await page.locator(".leaf:has(.speech) svg").evaluate((drawing) => {
    const paw = drawing.querySelector(".en-wand-paw") as SVGCircleElement;
    const wand = drawing.querySelector(".en-wand") as SVGPathElement;
    const end = wand.getPointAtLength(0).matrixTransform(wand.getCTM() as DOMMatrix);
    return paw.isPointInFill(end.matrixTransform((paw.getCTM() as DOMMatrix).inverse()));
  });
  expect(held).toBe(true);
  await close();
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await expect(page.locator(".leaf svg.sprite")).not.toHaveCount(0);
  const outside = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    (drawings as SVGSVGElement[]).flatMap((drawing, nth) => {
      // A bubble's wobble is at its widest a quarter of the way through its loop.
      for (const move of drawing.getAnimations({ subtree: true })) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) / 4;
      }
      const { width, height } = drawing.viewBox.baseVal;
      const toDrawing = (element: SVGGraphicsElement) =>
        (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const shape of drawing.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
        const style = getComputedStyle(shape);
        const into = toDrawing(shape);
        const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
        const length = shape.getTotalLength();
        for (let step = 0; step <= 200; step++) {
          const { x, y } = shape.getPointAtLength((length * step) / 200).matrixTransform(into);
          [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
        }
      }
      const by = Math.max(-left, -top, right - width, bottom - height);
      return by > 0.05 ? [{ nth, by: Number(by.toFixed(2)) }] : [];
    }),
  );
  expect(outside).toEqual([]);
  await close();
});

test("in the email picture, the otter waves about its shoulder, the heart rises between their heads, and every pose stays inside the picture", async ({
  page,
}) => {
  // The picture and its moves as the email's picture maker gets them (tests/browser/preview.mjs).
  const card = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })).find(
    ({ key }: { key: string }) => key === "engagement",
  );
  await page.setContent(`<svg viewBox="0 0 64 64" width="256" height="256">${card.art}</svg>`);
  const poses = await page.evaluate((moves: { of: string; part?: string; origin?: string; poses?: { transform: string }[] }[]) => {
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (element: SVGGraphicsElement) =>
      (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const arm = drawing.querySelector(".en-wave path") as SVGPathElement;
    const shoulder = () => arm.getPointAtLength(0).matrixTransform(toDrawing(arm));
    const heart = drawing.querySelector(".en-heart path") as SVGPathElement;
    const heads = [...drawing.querySelectorAll<SVGCircleElement>(".en-otter-head")];
    const atRest = shoulder();
    return moves
      .filter(({ of, part }) => of === "drawing" && part)
      .flatMap(({ part, origin, poses }) =>
        [{ transform: "none" }, ...(poses ?? [])].map(({ transform }) => {
          const moved = drawing.querySelector(`.${part}`) as SVGGElement;
          Object.assign(moved.style, { transformBox: "view-box", transformOrigin: origin ?? "", transform });
          const here = shoulder();
          const love = heart.getBBox();
          const [low, high] = [new DOMPoint(love.x, love.y + love.height), new DOMPoint(love.x + love.width, love.y)].map((point) =>
            point.matrixTransform(toDrawing(heart)),
          );
          const tops = heads.map((head) => head.cy.baseVal.value - head.r.baseVal.value);
          let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
          for (const shape of moved.querySelectorAll<SVGGeometryElement>("path, circle")) {
            const into = toDrawing(shape);
            const style = getComputedStyle(shape);
            const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
            const length = shape.getTotalLength();
            for (let step = 0; step <= 100; step++) {
              const { x, y } = shape.getPointAtLength((length * step) / 100).matrixTransform(into);
              [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
            }
          }
          moved.style.transform = "";
          return {
            part,
            transform,
            shoulderMoves: Math.hypot(here.x - atRest.x, here.y - atRest.y),
            heartBetween: low.x > 20 && high.x < 44 && low.y < Math.max(...tops) + 6 && high.y > 0,
            inside: left >= 0 && top >= 0 && right <= 64 && bottom <= 64,
          };
        }),
      );
  }, card.motion.moves);
  expect(poses.map(({ part }) => part)).toEqual(expect.arrayContaining(["en-wave", "en-heart"]));
  for (const { part, transform, shoulderMoves, heartBetween, inside } of poses) {
    expect(shoulderMoves, `the arm stays on its shoulder: ${part} at ${transform}`).toBeLessThan(0.1);
    expect(heartBetween, `the heart is between their heads: ${part} at ${transform}`).toBe(true);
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
        const glasses = document.querySelector("svg.pumpkin") as SVGSVGElement;
        glasses.style.animation = "none";
        const corner = glasses.getBoundingClientRect();
        glasses.style.animation = "";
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

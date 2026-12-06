import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// Father's Day: a papa bear walks across with his cub on his shoulders and their kite behind them, and a burger on the
// grill in the corner flips itself over now and then.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'fathers-day'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .fd-flip")).toBeAttached();
  return { page, close: () => context.close() };
}

// The grill, with its moves stopped at `share` of their turn (`null`: as the page shows it now), in the corner's own
// units. The corner's own sway is held still, so only the grill's drawing moves.
// - `burger`: the box of the burger that flips, and `over`: whether it is upside down.
// - `sizzle`: how much of the sizzle shows.
// - `glow`: how much the glow over the coals shows.
// - `puffs`: the box of each puff of smoke, how much of it shows, and how far it is through its own loop (0 to 1).
const grill = (page: Page, share: number | null) =>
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
    const boxOf = (element: SVGGraphicsElement) => {
      const box = element.getBBox();
      const corners = [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(toCorner(element)));
      return {
        left: Math.min(...corners.map(({ x }) => x)),
        right: Math.max(...corners.map(({ x }) => x)),
        top: Math.min(...corners.map(({ y }) => y)),
        bottom: Math.max(...corners.map(({ y }) => y)),
      };
    };
    const flip = corner.querySelector(".fd-flip") as SVGGElement;
    return {
      moves: moves.length,
      burger: boxOf(flip),
      over: toCorner(flip).d < 0,
      sizzle: Number(getComputedStyle(corner.querySelector(".fd-sizzle") as Element).opacity),
      glow: Number(getComputedStyle(corner.querySelector(".fd-glow") as Element).opacity),
      puffs: [...corner.querySelectorAll<SVGGElement>(".fd-puff")].map((puff) => ({
        ...boxOf(puff),
        shows: Number(getComputedStyle(puff).opacity),
        through: puff.getAnimations()[0]?.effect?.getComputedTiming().progress ?? null,
      })),
    };
  }, share);

test("with less motion, the grill keeps still: no smoke, no sizzle, and the burger lies on the grate", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const { moves, sizzle, puffs, over } = await grill(page, null);
  expect(moves).toBe(0);
  expect(sizzle).toBe(0);
  expect(over).toBe(false);
  expect(puffs.map(({ shows }) => shows)).toEqual([0, 0, 0]);
  await close();
});

test("the burger jumps, turns right over, and lands where it was, then sizzles; the coals glow; the smoke rises inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The last moment is just before the turn ends: at the end itself, the next turn has begun.
  const shares = [...Array.from({ length: 200 }, (_, nth) => nth / 200), 0.9999];
  const turn = await Promise.all(shares.map(async (share) => ({ share, ...(await grill(page, share)) })));
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  const rest = first.burger;
  const across = ({ left, right }: { left: number; right: number }) => (left + right) / 2;
  expect(Math.min(...turn.map(({ burger }) => burger.top))).toBeLessThan(rest.top - 10);
  for (const { share, burger } of turn) expect(Math.abs(across(burger) - across(rest)), `in its own place across at ${share}`).toBeLessThan(0.5);
  expect(turn.filter(({ over }) => over).length).toBeGreaterThan(2);
  for (const { share, burger, puffs } of turn) {
    for (const box of [burger, ...puffs]) {
      expect(box.left, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
      expect(box.right, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
      expect(box.top, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    }
  }
  // It sizzles only once it is down on the grate again.
  const sizzling = turn.filter(({ sizzle }) => sizzle > 0.05);
  expect(Math.max(...sizzling.map(({ sizzle }) => sizzle))).toBeGreaterThan(0.9);
  for (const { share, burger, over } of sizzling) {
    expect(over, `right way up at ${share}`).toBe(false);
    expect(Math.abs(burger.bottom - rest.bottom), `on the grate at ${share}`).toBeLessThan(2);
  }
  for (const nth of [0, 1, 2]) {
    expect(Math.max(...turn.map(({ puffs }) => puffs[nth].shows)), `puff ${nth}`).toBeGreaterThan(0.5);
    // A puff shows from 15% of its loop and is gone at 85%: by then it has risen.
    const middleAt = (through: number) => {
      const { top, bottom } = turn.reduce((near, one) =>
        Math.abs(Number(one.puffs[nth].through) - through) < Math.abs(Number(near.puffs[nth].through) - through) ? one : near,
      ).puffs[nth];
      return (top + bottom) / 2;
    };
    expect(middleAt(0.85), `puff ${nth} rises`).toBeLessThan(middleAt(0.15) - 5);
  }
  const glows = turn.map(({ glow }) => glow);
  expect(Math.max(...glows) - Math.min(...glows), "the coals glow brighter and dimmer").toBeGreaterThan(0.3);
  expect(last.sizzle).toBe(0);
  expect(last.over).toBe(false);
  expect(last.burger.bottom).toBeCloseTo(rest.bottom, 1);
  expect(last.burger.top).toBeCloseTo(rest.top, 1);
  await close();
});

test("as the bear walks, a foot is always on the ground and none slides, his hips stay on his legs, and the cub holds on: it sits on him, his paw holds its foot, its paw is on his head, and the kite's string stays in its paw", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const bears = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = bears.getAnimations({ subtree: true });
    const toBears = (element: SVGGraphicsElement) => (bears.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const at = (element: SVGGraphicsElement, x: number, y: number) => new DOMPoint(x, y).matrixTransform(toBears(element));
    const inFill = (shape: SVGGeometryElement, point: DOMPoint) => shape.isPointInFill(point.matrixTransform(toBears(shape).inverse()));
    const one = <T extends SVGGraphicsElement>(name: string) => bears.querySelector(name) as T;
    const body = one<SVGEllipseElement>(".fd-papa-body");
    const head = one<SVGCircleElement>(".fd-papa-head");
    const cub = one<SVGPathElement>(".fd-cub-body");
    const foot = one<SVGEllipseElement>(".fd-cub-foot");
    const paw = one<SVGCircleElement>(".fd-papa-paw");
    const headPaw = one<SVGCircleElement>(".fd-head-paw");
    const kitePaw = one<SVGCircleElement>(".fd-cub-paw");
    const string = one<SVGPathElement>(".fd-string");
    // Every move of the drawing at one time, over two turns of the steps: the kite's sway is the longest loop.
    return Array.from({ length: 49 }, (_, nth) => Math.min(nth * 50, 2399)).map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      const seat = cub.getBBox();
      return {
        moves: moves.length,
        feet: [...bears.querySelectorAll<SVGEllipseElement>(".fd-foot")].map((one) => {
          const low = at(one, one.cx.baseVal.value, one.cy.baseVal.value + one.ry.baseVal.value);
          return { x: low.x, y: low.y };
        }),
        hips: [...bears.querySelectorAll<SVGRectElement>(".fd-leg")].every((leg) =>
          inFill(body, at(leg, leg.x.baseVal.value + leg.width.baseVal.value / 2, leg.y.baseVal.value + 0.5)),
        ),
        seated: inFill(head, at(cub, seat.x + seat.width / 2, seat.y + seat.height - 0.5)),
        footHeld: inFill(paw, at(foot, foot.cx.baseVal.value, foot.cy.baseVal.value)),
        pawOnHead: inFill(head, at(headPaw, headPaw.cx.baseVal.value, headPaw.cy.baseVal.value + headPaw.r.baseVal.value * 0.6)),
        stringHeld: inFill(kitePaw, string.getPointAtLength(0).matrixTransform(toBears(string))),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  expect(moments[0].feet).toHaveLength(2);
  const ground = 65.5;
  for (const [nth, { feet, hips, seated, footHeld, pawOnHead, stringHeld }] of moments.entries()) {
    expect(Math.min(...feet.map(({ y }) => Math.abs(y - ground))), `a foot on the ground at moment ${nth}`).toBeLessThan(0.3);
    expect({ nth, hips, seated, footHeld, pawOnHead, stringHeld }).toEqual({ nth, hips: true, seated: true, footHeld: true, pawOnHead: true, stringHeld: true });
  }
  for (const side of [0, 1]) {
    const heights = moments.map(({ feet }) => ground - feet[side].y);
    const across = moments.map(({ feet }) => feet[side].x);
    // Each foot lifts, and comes down where it was: it does not slide along the ground.
    expect(Math.max(...heights), `foot ${side} lifts`).toBeGreaterThan(2);
    expect(Math.min(...heights), `foot ${side} comes down`).toBeLessThan(0.3);
    expect(Math.max(...across) - Math.min(...across), `foot ${side} stays in its place`).toBeLessThan(0.3);
  }
  await close();
});

test("the kite's tail hangs from its bottom point, and the kite, its string, and its tail stay inside the bears' box as it sways and the bear bobs", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  const moments = await page.evaluate(() => {
    const bears = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = bears.getAnimations({ subtree: true });
    const toBears = (element: SVGGraphicsElement) => (bears.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const edge = bears.querySelector(".fd-kite-edge") as SVGPathElement;
    const tail = bears.querySelector(".fd-tail path") as SVGPathElement;
    const lines = [...bears.querySelectorAll<SVGPathElement>(".fd-kite path")];
    // The kite's sway is the longest loop: one turn of it, and four of the bob.
    return Array.from({ length: 121 }, (_, nth) => Math.min(nth * 20, 2399)).map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      const own = edge.getBBox();
      const point = new DOMPoint(own.x + own.width / 2, own.y + own.height).matrixTransform(toBears(edge));
      const start = tail.getPointAtLength(0).matrixTransform(toBears(tail));
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const line of lines) {
        const style = getComputedStyle(line);
        const into = toBears(line);
        const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
        const length = line.getTotalLength();
        for (let step = 0; step <= 200; step++) {
          const { x, y } = line.getPointAtLength((length * step) / 200).matrixTransform(into);
          [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
        }
      }
      return { time, gap: Math.hypot(start.x - point.x, start.y - point.y), left, top, right, bottom };
    });
  });
  const box = { width: 200, height: 68 };
  for (const { time, gap, left, top, right, bottom } of moments) {
    expect(gap, `the tail starts at the kite's bottom point at ${time} ms`).toBeLessThan(0.5);
    expect(left, `inside the box at ${time} ms`).toBeGreaterThanOrEqual(0);
    expect(top, `inside the box at ${time} ms`).toBeGreaterThanOrEqual(0);
    expect(right, `inside the box at ${time} ms`).toBeLessThanOrEqual(box.width);
    expect(bottom, `inside the box at ${time} ms`).toBeLessThanOrEqual(box.height);
  }
  await close();
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the cub's sign says ${says.join(" ")}, each word on the sign and clear of its paws`, async ({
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
    await expect(drawing.locator(".fd-sign")).toBeAttached();
    const { lines, sign, paws } = await drawing.evaluate((bears) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...bears.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        sign: box(bears.querySelector(".fd-sign") as Element),
        paws: [...bears.querySelectorAll(".fd-sign-paw")].map(box),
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

test("the cub that floats down holds every cord of its handkerchief in its paws", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawing as it falls.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const held = await page.locator(".leaf:has(.speech) svg").evaluate((drawing) => {
    const paws = [...drawing.querySelectorAll<SVGCircleElement>(".fd-cord-paw")];
    return [...drawing.querySelectorAll<SVGPathElement>(".fd-cord")].map((cord) => {
      const end = cord.getPointAtLength(cord.getTotalLength()).matrixTransform(cord.getCTM() as DOMMatrix);
      return paws.some((paw) => paw.isPointInFill(end.matrixTransform((paw.getCTM() as DOMMatrix).inverse())));
    });
  });
  expect(held).toEqual([true, true, true, true]);
  await close();
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await expect(page.locator(".leaf svg.sprite")).not.toHaveCount(0);
  const outside = await page.locator(".leaf svg.sprite").evaluateAll((drawings) =>
    (drawings as SVGSVGElement[]).flatMap((drawing, nth) => {
      const { width, height } = drawing.viewBox.baseVal;
      const toDrawing = (element: SVGGraphicsElement) =>
        (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const shape of drawing.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
        const style = getComputedStyle(shape);
        const into = toDrawing(shape);
        const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
        let points: [number, number][];
        if (shape instanceof SVGCircleElement || shape instanceof SVGEllipseElement) {
          const { cx, cy } = shape;
          const [rx, ry] = shape instanceof SVGCircleElement ? [shape.r, shape.r] : [shape.rx, shape.ry];
          points = Array.from({ length: 72 }, (_, step) => [
            cx.baseVal.value + rx.baseVal.value * Math.cos((step * Math.PI) / 36),
            cy.baseVal.value + ry.baseVal.value * Math.sin((step * Math.PI) / 36),
          ]);
        } else if (shape instanceof SVGRectElement) {
          const { x, y, width: w, height: h } = shape.getBBox();
          points = [
            [x, y],
            [x + w, y],
            [x, y + h],
            [x + w, y + h],
          ];
        } else {
          const length = shape.getTotalLength();
          points = Array.from({ length: 201 }, (_, step) => {
            const { x, y } = shape.getPointAtLength((length * step) / 200);
            return [x, y];
          });
        }
        for (const [px, py] of points) {
          const { x, y } = new DOMPoint(px, py).matrixTransform(into);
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

test("in the email picture, the bear waves about his shoulder, and raises his mug on his paw, which keeps clear of the DAD on it", async ({
  page,
}) => {
  // The picture and its moves as the email's picture maker gets them (tests/browser/preview.mjs).
  const card = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })).find(
    ({ key }: { key: string }) => key === "fathers-day",
  );
  await page.setContent(`<svg viewBox="0 0 64 64" width="256" height="256">${card.art}</svg>`);
  const poses = await page.evaluate((moves: { of: string; part?: string; origin?: string; poses?: { transform: string }[] }[]) => {
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const toDrawing = (element: SVGGraphicsElement) =>
      (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
    const boxOf = (element: SVGGraphicsElement, around = 0) => {
      const box = element.getBBox();
      const corners = [
        [box.x - around, box.y - around],
        [box.x + box.width + around, box.y - around],
        [box.x - around, box.y + box.height + around],
        [box.x + box.width + around, box.y + box.height + around],
      ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(toDrawing(element)));
      return {
        left: Math.min(...corners.map(({ x }) => x)),
        right: Math.max(...corners.map(({ x }) => x)),
        top: Math.min(...corners.map(({ y }) => y)),
        bottom: Math.max(...corners.map(({ y }) => y)),
      };
    };
    const arm = drawing.querySelector(".fd-wave path") as SVGPathElement;
    const shoulder = () => arm.getPointAtLength(0).matrixTransform(toDrawing(arm));
    const mug = drawing.querySelector(".fd-mug") as SVGGElement;
    const dad = [...mug.querySelectorAll("text")].find((line) => line.textContent === "DAD") as SVGTextElement;
    const paw = mug.querySelector(".fd-papa-paw") as SVGCircleElement;
    const atRest = shoulder();
    return moves
      .filter(({ of, part }) => of === "drawing" && part)
      .flatMap(({ part, origin, poses }) =>
        [{ transform: "none" }, ...(poses ?? [])].map(({ transform }) => {
          const moved = drawing.querySelector(`.${part}`) as SVGGElement;
          Object.assign(moved.style, { transformBox: "view-box", transformOrigin: origin ?? "", transform });
          const words = boxOf(dad);
          const hand = boxOf(paw, Number.parseFloat(getComputedStyle(paw).strokeWidth) / 2);
          const here = shoulder();
          moved.style.transform = "";
          return {
            part,
            transform,
            shoulderMoves: Math.hypot(here.x - atRest.x, here.y - atRest.y),
            pawOnWords: hand.left < words.right && hand.right > words.left && hand.top < words.bottom && hand.bottom > words.top,
          };
        }),
      );
  }, card.motion.moves);
  expect(poses.map(({ part }) => part)).toEqual(expect.arrayContaining(["fd-wave", "fd-mug"]));
  for (const { part, transform, shoulderMoves, pawOnWords } of poses) {
    expect(shoulderMoves, `the arm stays on his shoulder: ${part} at ${transform}`).toBeLessThan(0.1);
    expect(pawOnWords, `the paw keeps clear of DAD: ${part} at ${transform}`).toBe(false);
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
        const grill = document.querySelector("svg.pumpkin") as SVGSVGElement;
        grill.style.animation = "none";
        const corner = grill.getBoundingClientRect();
        grill.style.animation = "";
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

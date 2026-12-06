import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// The housewarming: a snail walks across with its house on its back, and once a pass its door opens and a heart floats
// out; in the corner, a plant sits on a moving box, and a paw comes out of the box's handle hole to bat the trailing
// leaf; beside "Thank you", a cat sits in a box, and after a reply, behind a doormat that says what the reply means.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'housewarming'"], { env: onThisMachine(), stdio: "pipe" });
});

// What every measure here needs, put in the page before it loads.
// - `into(drawing, part)`: the matrix from a part's own units to its drawing's.
// - `slip(drawing, part, on, x, y)`: how far the point (x, y) of a part has moved off the place it is joined on `on`,
//   when both are drawn at this moment. A joined part that turns about the wrong point leaves its place.
// - `inside(drawing, shape, part, x, y)`: whether the point (x, y) of a part lies in the fill of `shape` at this moment.
// - `outline(drawing, inside)`: the box of everything in `inside` that shows, with half the stroke of each line, in the
//   drawing's units.
// - `onScreen(drawing, x, y)`: where a point of a drawing is on the screen, read from the drawing's box and its view
//   box (Safari's getScreenCTM leaves out the page's moves of the element the drawing is in).
// - `onPage(drawing, x, y)`: where a point of a drawing is on the page with every move on it: the moves of the element
//   it is in, and the drawing's own (its CSS transform about its transform origin). `rest`: where the point would be
//   with none of the drawing's own moves, on the line it stands on.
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
}
type Box = { left: number; top: number; right: number; bottom: number };
type Kit = {
  into: (drawing: SVGSVGElement, part: SVGGraphicsElement) => DOMMatrix;
  slip: (drawing: SVGSVGElement, part: SVGGraphicsElement, on: SVGGraphicsElement, x: number, y: number) => number;
  inside: (drawing: SVGSVGElement, shape: SVGGeometryElement, part: SVGGraphicsElement, x: number, y: number) => boolean;
  outline: (drawing: SVGSVGElement, inside: Element) => Box;
  onScreen: (drawing: SVGSVGElement, x: number, y: number) => { x: number; y: number };
  onPage: (drawing: SVGSVGElement, x: number, y: number) => { x: number; y: number; rest: { x: number; y: number } };
};

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(kit);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .hw-label")).toBeAttached();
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

// The snail at each of `times` (ms) of the pass, with every move of the page held there.
// - `sole`: in pixels on the page, how far each end of its sole (y 77) is off the ground line it stands on, with the
//   walker's moves and the drawing's own on it; `ground`: where that line is on the page.
// In the drawing's units:
// - `house`: how far each bottom corner of
//   the walls has come off its back; `stalks`: how far each eye stalk's root has come off the head, and how far each
//   has turned; `hinge`: how far the door's hinge has come off the wall.
// - `open`: how wide the door is drawn, against its width when shut; `heart`: how much the heart shows, its middle,
//   and whether that middle is in the doorway.
// - `puffs`: how much each puff of smoke shows, and its middle; `cap`: the chimney's cap.
// - `drawn`: where the snail's ink reaches; `box`: where it is on the screen.
const snailAt = (page: Page, times: number[]) =>
  page.evaluate((times) => {
    const { into, slip, inside, outline, onScreen, onPage } = window as unknown as Kit;
    const walker = document.querySelector(".strutter") as HTMLElement;
    const snail = walker.querySelector("svg") as SVGSVGElement;
    for (const move of document.getAnimations()) move.pause();
    const moves = [...walker.getAnimations(), ...snail.getAnimations({ subtree: true })];
    const one = <T extends SVGGraphicsElement>(name: string) => snail.querySelector(name) as T;
    const [body, walls, door, doorway, heart] = [one(".hw-body"), one(".hw-walls"), one(".hw-door"), one<SVGGeometryElement>(".hw-doorway"), one<SVGPathElement>(".hw-heart")];
    const puffs = [...snail.querySelectorAll<SVGCircleElement>(".hw-puff")];
    const cap = one(".hw-chimney-cap").getBBox();
    const stalks = [
      { part: one(".hw-stalk-far"), root: [103.5, 44.5] },
      { part: one(".hw-stalk-near"), root: [109.5, 44] },
    ];
    return times.map((time) => {
      for (const move of moves) move.currentTime = time;
      const { x, y, width, height } = heart.getBBox();
      const middle = new DOMPoint(x + width / 2, y + height / 2).matrixTransform(into(snail, heart));
      const drawn = outline(snail, snail);
      const [from, to] = [onScreen(snail, drawn.left, drawn.top), onScreen(snail, drawn.right, drawn.bottom)];
      return {
        time,
        sole: Math.max(...[9, 105].map((x) => onPage(snail, x, 77)).map(({ y, rest }) => Math.abs(y - rest.y))),
        ground: onPage(snail, 9, 77).rest.y,
        house: Math.max(slip(snail, walls, body, 34, 69.5), slip(snail, walls, body, 80, 69.5)),
        stalks: stalks.map(({ part, root: [rx, ry] }) => {
          const turned = into(snail, part);
          return { off: slip(snail, part, body, rx, ry), turn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI };
        }),
        hinge: Math.max(slip(snail, door, walls, 53, 69.5), slip(snail, door, walls, 53, 56.5)),
        open: into(snail, door).a,
        heart: { shows: Number(getComputedStyle(heart).opacity), y: middle.y, inDoorway: inside(snail, doorway, snail, middle.x, middle.y) },
        puffs: puffs.map((puff) => {
          const { x, y } = new DOMPoint(puff.cx.baseVal.value, puff.cy.baseVal.value).matrixTransform(into(snail, puff));
          return { shows: Number(getComputedStyle(puff).opacity), x, y, r: puff.r.baseVal.value };
        }),
        cap: { left: cap.x, right: cap.x + cap.width, top: cap.y },
        drawn,
        box: { left: from.x, right: to.x },
      };
    });
  }, times);

test("as the snail walks, its sole stays on the ground line and it does not rock, its house stays on its back, each eye stalk sways on its root on the head, the door stays on its hinge, each puff of smoke comes out of the chimney, and all of it stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await expect(page.locator(".strutter.go .hw-door")).toBeAttached({ timeout: 15_000 });
  const moments = await snailAt(
    page,
    Array.from({ length: 226 }, (_, nth) => Math.min(nth * 40, 8999)),
  );
  for (const { time, sole, house, stalks, hinge, drawn } of moments) {
    expect(sole, `the sole on the ground line at ${time} ms`).toBeLessThan(0.5);
    expect(house, `the house on its back at ${time} ms`).toBeLessThan(0.01);
    for (const { off } of stalks) expect(off, `each stalk on its root at ${time} ms`).toBeLessThan(0.05);
    expect(hinge, `the door on its hinge at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-drawn.left, -drawn.top, drawn.right - 120, drawn.bottom - 80), `inside the box at ${time} ms`).toBeLessThanOrEqual(0);
  }
  // Each puff, as it comes into sight, is over the chimney's cap and less than a puff's width above it.
  for (const nth of moments[0].puffs.keys()) {
    const comes = moments.filter(({ puffs }, at) => at > 0 && puffs[nth].shows > 0.05 && moments[at - 1].puffs[nth].shows <= 0.05);
    expect(comes.length, `puff ${nth} comes and goes`).toBeGreaterThan(1);
    for (const { time, puffs, cap } of comes) {
      const { x, y, r } = puffs[nth];
      expect(x >= cap.left && x <= cap.right && y <= cap.top && cap.top - y < 2 * r, `puff ${nth} comes out of the chimney at ${time} ms (${x.toFixed(1)}, ${y.toFixed(1)})`).toBe(true);
    }
  }
  const grounds = moments.map(({ ground }) => ground);
  expect(Math.max(...grounds) - Math.min(...grounds), "the ground line stays where it is").toBeLessThan(0.5);
  for (const side of [0, 1]) {
    const turns = moments.map(({ stalks }) => stalks[side].turn);
    expect(Math.max(...turns) - Math.min(...turns), `stalk ${side} sways`).toBeGreaterThan(6);
  }
  await close();
});

for (const width of [320, 390, 1280]) {
  test(`${width} wide, once in each pass, with the pass, the door swings open on its hinge and a heart floats out of the doorway and up past the eaves, while the snail is on the screen`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    test.slow();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    await expect(page.locator(".strutter.go .hw-door")).toBeAttached({ timeout: 15_000 });
    const starts = await page.evaluate(async () => {
      const walker = document.querySelector(".strutter") as HTMLElement;
      const strut = walker.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as Animation;
      const visit = (walker.querySelector("svg") as SVGSVGElement)
        .getAnimations({ subtree: true })
        .filter((move) => /^hw-(door|heart)$/.test((move as CSSAnimation).animationName));
      await Promise.all([strut, ...visit].map((move) => move.ready));
      return visit.map((move) => ({ name: (move as CSSAnimation).animationName, late: Math.abs(Number(move.startTime) - Number(strut.startTime)) }));
    });
    expect(starts.map(({ name }) => name).sort(), "the door's and the heart's moves run").toEqual(["hw-door", "hw-heart"]);
    for (const { name, late } of starts) expect(late, `${name} starts with the pass`).toBeLessThan(1);
    const moments = await snailAt(
      page,
      Array.from({ length: 181 }, (_, nth) => Math.min(nth * 50, 8999)),
    );
    const open = moments.filter(({ open }) => open < 0.5);
    expect(open.length, "the door stays open a moment").toBeGreaterThan(5);
    const runs = open.filter(({ time }, nth) => nth === 0 || time - open[nth - 1].time > 60).length;
    expect(runs, "the door opens once in the pass").toBe(1);
    const shown = moments.filter(({ heart }) => heart.shows > 0.05);
    expect(shown.length, "the heart shows a while").toBeGreaterThan(5);
    expect(shown[0].heart.inDoorway, "the heart comes out of the doorway").toBe(true);
    expect(shown[0].time, "the heart comes out while the door is open").toBeGreaterThanOrEqual(open[0].time);
    expect(Math.min(...shown.map(({ heart }) => heart.y)), "the heart floats up past the eaves").toBeLessThan(40);
    for (const { time, box } of [...open, ...shown])
      expect(box.left >= 0 && box.right <= width, `the snail is on the screen at ${time} ms`).toBe(true);
    for (const at of [moments[0], moments[moments.length - 1]]) {
      expect(at.open, "the door is shut at the start and the end of the pass").toBeCloseTo(1, 3);
      expect(at.heart.shows, "no heart shows at the start and the end of the pass").toBeLessThan(0.01);
    }
    await close();
  });
}

// With less motion the page shows no crosser at all (styles.css), so nothing of it is measured on the screen: its own
// moves are read from its styles.
test("with less motion, the snail's door stays shut and no heart shows, even when a pass is asked for", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await page.locator(".strutter").evaluate((walker) => {
    const [door, heart] = [walker.querySelector(".hw-door") as Element, walker.querySelector(".hw-heart") as Element];
    return {
      door: getComputedStyle(door).animationName,
      heart: getComputedStyle(heart).animationName,
      heartShows: Number(getComputedStyle(heart).opacity),
      moves: walker.getAnimations({ subtree: true }).length,
    };
  });
  expect(still).toEqual({ door: "none", heart: "none", heartShows: 0, moves: 0 });
  await close();
});

// The corner, with its moves held at `share` of its 8 s turn (`null`: as the page shows it now), in its own units. The
// corner's own entry and sway are held still, so only its drawing moves.
const cornerAt = (page: Page, shares: (number | null)[]) =>
  page.evaluate((shares) => {
    const { into, slip, inside, outline } = window as unknown as Kit;
    const corner = document.querySelector("svg.pumpkin") as SVGSVGElement;
    corner.style.animation = "none";
    const moves = corner.getAnimations({ subtree: true });
    const one = <T extends SVGGraphicsElement>(name: string) => corner.querySelector(name) as T;
    const [paw, vine, endLeaf, hole, label] = [one(".hw-paw"), one(".hw-vine"), one(".hw-end-leaf"), one<SVGGeometryElement>(".hw-hole"), one(".hw-label")];
    // The paw's root, where its arm starts, and its pad, as the drawing has them.
    const root = (paw.querySelector("path") as SVGPathElement).getPointAtLength(0);
    const pad = paw.querySelector("circle") as SVGCircleElement;
    const leaves = [
      { part: one(".hw-leaf-a"), root: [29, 22.5] },
      { part: one(".hw-leaf-b"), root: [30.5, 22] },
      { part: one(".hw-leaf-c"), root: [32, 22.5] },
    ];
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    return shares.map((share) => {
      if (share !== null)
        for (const move of moves) {
          move.pause();
          move.currentTime = 8000 * share;
        }
      const turned = into(corner, vine);
      const tip = new DOMPoint(pad.cx.baseVal.value, pad.cy.baseVal.value).matrixTransform(into(corner, paw));
      const leafBox = endLeaf.getBBox();
      const leafAt = into(corner, endLeaf);
      const leafCorners = [
        [leafBox.x, leafBox.y],
        [leafBox.x + leafBox.width, leafBox.y + leafBox.height],
      ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(leafAt));
      const near = Math.hypot(
        Math.max(Math.min(leafCorners[0].x, leafCorners[1].x) - tip.x, 0, tip.x - Math.max(leafCorners[0].x, leafCorners[1].x)),
        Math.max(Math.min(leafCorners[0].y, leafCorners[1].y) - tip.y, 0, tip.y - Math.max(leafCorners[0].y, leafCorners[1].y)),
      );
      const words = [...corner.querySelectorAll<SVGTextElement>("text")].map((text) => text.getBoundingClientRect());
      const board = label.getBoundingClientRect();
      return {
        share,
        moves: moves.length,
        paw: Number(getComputedStyle(paw).opacity),
        pawInHole: inside(corner, hole, paw, root.x, root.y),
        pawRoot: slip(corner, paw, parent(paw), root.x, root.y),
        pawToLeaf: near,
        pad: { x: tip.x, y: tip.y },
        pawBox: outline(corner, paw),
        perUnit: corner.getBoundingClientRect().width / corner.viewBox.baseVal.width,
        vineRoot: slip(corner, vine, parent(vine), 37, 24),
        vineTurn: (Math.atan2(turned.b, turned.a) * 180) / Math.PI,
        leafRoots: leaves.map(({ part, root: [x, y] }) => slip(corner, part, parent(part), x, y)),
        leafTurns: leaves.map(({ part }) => {
          const at = into(corner, part);
          return (Math.atan2(at.b, at.a) * 180) / Math.PI;
        }),
        wordsOnLabel: words.length > 0 && words.every((text) => text.left >= board.left && text.right <= board.right && text.top >= board.top && text.bottom <= board.bottom),
        box: outline(corner, corner),
      };
    });
  }, shares);

test("with less motion, the corner keeps still: no paw shows, the leaves stand straight, and FRAGILE is on its label", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  const [still] = await cornerAt(page, [null]);
  expect(still.moves).toBe(0);
  expect(still.paw).toBe(0);
  expect(still.vineTurn).toBe(0);
  expect(still.leafTurns).toEqual([0, 0, 0]);
  expect(still.wordsOnLabel).toBe(true);
  await close();
});

test("the plant's leaves sway on their stems at the pot; once a turn a paw comes out of the handle hole and bats the trailing leaf, and the vine swings on its root only after the paw reaches it; all inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const moments = await cornerAt(
    page,
    Array.from({ length: 161 }, (_, nth) => nth / 160),
  );
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { share, paw, pawInHole, pawRoot, vineRoot, leafRoots, wordsOnLabel, box } of moments) {
    expect(vineRoot, `the vine on its root at ${share}`).toBeLessThan(0.01);
    expect(pawRoot, `the paw turns about its root at ${share}`).toBeLessThan(0.05);
    expect(Math.max(...leafRoots), `each leaf on its stem at ${share}`).toBeLessThan(0.01);
    if (paw > 0.02) expect(pawInHole, `the paw comes out of the hole at ${share}`).toBe(true);
    expect(wordsOnLabel, `FRAGILE on its label at ${share}`).toBe(true);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the corner at ${share}`).toBeLessThanOrEqual(0.05);
  }
  for (const side of [0, 1, 2]) {
    const turns = moments.map(({ leafTurns }) => leafTurns[side]);
    expect(Math.max(...turns) - Math.min(...turns), `leaf ${side} sways`).toBeGreaterThan(2);
  }
  const outs = moments.filter(({ paw }, nth) => paw > 0.5 && (nth === 0 || moments[nth - 1].paw <= 0.5)).length;
  expect(outs, "the paw comes out once in the turn").toBe(1);
  const touch = moments.find(({ paw, pawToLeaf }) => paw > 0.5 && pawToLeaf < 0.5);
  expect(touch, "the paw reaches the trailing leaf").toBeTruthy();
  const swung = moments.find(({ vineTurn }) => Math.abs(vineTurn) > 0.5);
  expect(swung, "the vine swings").toBeTruthy();
  expect(Number(swung?.share), "the vine swings only after the paw reaches the leaf").toBeGreaterThan(Number(touch?.share));
  const [first, last] = [moments[0], moments[moments.length - 1]];
  expect({ paw: last.paw, vine: last.vineTurn, leaves: last.leafTurns.map((turn) => turn.toFixed(2)) }).toEqual({
    paw: first.paw,
    vine: first.vineTurn,
    leaves: first.leafTurns.map((turn) => turn.toFixed(2)),
  });
  await close();
});

// The phone's corner is 58 px wide, so the paw must be drawn large to read there.
for (const width of [320, 390]) {
  test(`${width} wide, the paw is large enough to see in the corner, and its bat carries its pad well across`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "no-preference", width);
    const out = (await cornerAt(
      page,
      Array.from({ length: 161 }, (_, nth) => nth / 160),
    )).filter(({ paw }) => paw > 0.98);
    expect(out.length, "the paw is out a while").toBeGreaterThan(5);
    const size = Math.max(...out.map(({ pawBox, perUnit }) => Math.max(pawBox.right - pawBox.left, pawBox.bottom - pawBox.top) * perUnit));
    expect(size, "the paw's size on the screen, in px").toBeGreaterThan(11);
    const bat = Math.max(...out.flatMap((one) => out.map((other) => Math.hypot(one.pad.x - other.pad.x, one.pad.y - other.pad.y) * one.perUnit)));
    expect(bat, "how far the pad moves in the bat, in px").toBeGreaterThan(5);
    await close();
  });
}

test("the cat beside Thank you blinks, twitches an ear on its head, and flicks its tail from behind the box, and stays inside its box", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  // The drawing beside "Thank you", as the page draws it, beside the page's own (whose style it shares).
  const art = execFileSync("bun", ["-e", 'import { renderToStaticMarkup } from "react-dom/server"; import { catThanks } from "./src/themes/housewarming/art"; process.stdout.write(renderToStaticMarkup(catThanks))'], {
    encoding: "utf8",
  });
  await page.evaluate((art) => {
    document.body.insertAdjacentHTML("beforeend", `<svg class="the-cat" viewBox="0 0 64 64" width="128" height="128">${art}</svg>`);
  }, art);
  const moments = await page.locator("svg.the-cat").evaluate((drawing: SVGSVGElement) => {
    const { into, slip, inside, outline } = window as unknown as Kit;
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const [head, front, tail, blink] = [one<SVGGeometryElement>(".hw-head"), one<SVGGeometryElement>(".hw-box-front"), one(".hw-tail"), one(".hw-blink")];
    const ears = [...drawing.querySelectorAll<SVGGElement>(".hw-ear")];
    // Each ear's base: the first and the last corner of its outline, where it meets the head.
    const bases = ears.map((ear) => {
      const corners = ((ear.querySelector("path") as SVGPathElement).getAttribute("d") ?? "").match(/-?[\d.]+/g)?.map(Number) ?? [];
      return [corners.slice(0, 2), corners.slice(-2)];
    });
    const tailRoot = (tail.querySelector("path") as SVGPathElement).getPointAtLength(0);
    const eyeMiddles = [...blink.querySelectorAll("circle")].slice(0, 2).map((eye) => [eye.cx.baseVal.value, eye.cy.baseVal.value]);
    const parent = (part: SVGGraphicsElement) => part.parentElement as unknown as SVGGraphicsElement;
    const moves = drawing.getAnimations({ subtree: true });
    return Array.from({ length: 201 }, (_, nth) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = 25 * nth;
      }
      return {
        time: 25 * nth,
        earsOnHead: ears.flatMap((ear, nth) => bases[nth].map(([x, y]) => inside(drawing, head, ear, x, y))),
        earTurn: Math.max(...ears.map((ear) => Math.abs((Math.atan2(into(drawing, ear).b, into(drawing, ear).a) * 180) / Math.PI))),
        tailBehindBox: inside(drawing, front, tail, tailRoot.x, tailRoot.y),
        // The eyes close on their own middles.
        eyesInPlace: Math.max(...eyeMiddles.map(([x, y]) => slip(drawing, blink, parent(blink), x, y))),
        tailTurn: (Math.atan2(into(drawing, tail).b, into(drawing, tail).a) * 180) / Math.PI,
        eyesOpen: into(drawing, blink).d,
        box: outline(drawing, drawing),
      };
    });
  });
  for (const { time, earsOnHead, tailBehindBox, eyesInPlace, box } of moments) {
    expect(earsOnHead, `each ear on its head at ${time} ms`).toEqual([true, true, true, true]);
    expect(tailBehindBox, `the tail's root behind the box at ${time} ms`).toBe(true);
    expect(eyesInPlace, `each eye closes on its middle at ${time} ms`).toBeLessThan(0.05);
    expect(Math.max(-box.left, -box.top, box.right - 64, box.bottom - 64), `inside the box at ${time} ms`).toBeLessThanOrEqual(0.05);
  }
  expect(Math.max(...moments.map(({ earTurn }) => earTurn)), "an ear twitches").toBeGreaterThan(8);
  const tail = moments.map(({ tailTurn }) => tailTurn);
  expect(Math.max(...tail) - Math.min(...tail), "the tail flicks").toBeGreaterThan(6);
  expect(Math.min(...moments.map(({ eyesOpen }) => eyesOpen)), "it blinks").toBeLessThan(0.3);
  expect(moments[0].eyesOpen).toBeCloseTo(1, 3);
  await close();
});

for (const [answer, says] of [
  ["Yes", ["COME ON", "IN!"]],
  ["No", ["VISIT", "SOON!"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the cat sits behind a doormat that says ${says.join(" ")}, each word inside the mat's border`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    const { page, close } = await aGuest(browser, baseURL, "reduce", 320);
    await reply(page, answer);
    const drawing = page.locator(".thanks-turkey.holds-sign svg");
    await expect(drawing.locator(".hw-mat")).toBeAttached();
    const { lines, edge, cat } = await drawing.evaluate((art) => {
      const box = (element: Element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return {
        lines: [...art.querySelectorAll("text")].map((line) => ({ words: line.textContent, ...box(line) })),
        edge: box(art.querySelector(".hw-mat-edge") as Element),
        cat: box(art.querySelector(".hw-head") as Element),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    for (const line of lines) {
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(edge.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(edge.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(edge.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(edge.bottom);
    }
    expect(cat.bottom, "the cat is above the mat").toBeLessThanOrEqual(edge.top);
    await close();
  });
}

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
    expect(edges.map(({ says }) => says)).toEqual(["Mind if I move in?"]);
    for (const { says, left, right, inCorner, onCard } of edges) {
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
      expect(inCorner, `${says} clear of the corner`).toBe(0);
      if (width > 1000) expect(onCard, `${says} clear of the card`).toBe(0);
    }
    await close();
  });
}

test("in the email picture, the snail stretches up with the tip of its tail on the ground, the eye stalks wave on their roots, the door swings on its hinge, the heart beats about its middle, and every pose stays inside the picture", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const cards = JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })) as {
    key: string;
    art: string;
    motion: { seconds: number; moves: { of: string; part?: string; origin?: string; start: number; end: number; poses: { transform?: string; opacity?: number }[] }[] };
  }[];
  const card = cards.find(({ key }) => key === "housewarming");
  expect(card).toBeTruthy();
  expect(readFileSync("../backend/events/open/themes/housewarming.gif").length, "the email's moving picture is under the mail's limit").toBeLessThan(1_000_000);
  expect(card?.motion.moves.map(({ part }) => part)).toEqual(["hw-pic-snail", "hw-pic-stalk-far", "hw-pic-stalk-near", "hw-pic-door", "hw-pic-heart"]);
  await page.setContent(`<svg viewBox="0 0 64 64" width="640" height="640">${card?.art}</svg>`);
  // Where each moved part is joined, in the picture's units: the tip of the snail's tail on the ground, each stalk's
  // root on the head, and the door's hinge.
  const joints: Record<string, [number, number][]> = {
    "hw-pic-snail": [[3.24, 57]],
    "hw-pic-stalk-far": [[55.89, 39.43]],
    "hw-pic-stalk-near": [[59.13, 39.16]],
    "hw-pic-door": [
      [28.62, 52.93],
      [28.62, 45.91],
    ],
    "hw-pic-heart": [],
  };
  const found = await page.evaluate(
    ({ moves, joints }) => {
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
          const slips = (joints[move.part as string] ?? []).map(([x, y]) => {
            const at = new DOMPoint(x, y).matrixTransform(into);
            return Math.hypot(at.x - x, at.y - y);
          });
          part.style.transform = "";
          return {
            part: move.part,
            out: Math.max(...corners.flatMap(({ x, y }) => [-x, x - 64, -y, y - 64])),
            pivotStays: Math.hypot(pivot.x - ox, pivot.y - oy),
            pivotNear: Math.max(box.x - ox, ox - box.x - box.width, box.y - oy, oy - box.y - box.height, 0),
            middle: Math.hypot(box.x + box.width / 2 - ox, box.y + box.height / 2 - oy) / Math.max(box.width, box.height),
            slip: Math.max(0, ...slips),
          };
        }),
      );
    },
    { moves: card?.motion.moves.filter(({ part }) => part) ?? [], joints },
  );
  for (const { part, out, pivotStays, pivotNear, slip, middle } of found) {
    expect(out, `${part} inside the picture`).toBeLessThanOrEqual(0.5);
    expect(pivotStays, `${part} turns about its own point`).toBeLessThan(0.01);
    expect(pivotNear, `${part} turns about a point on itself`).toBeLessThan(0.1);
    expect(slip, `${part} stays joined`).toBeLessThan(0.05);
    if (part === "hw-pic-heart") expect(middle, "the heart beats about its middle").toBeLessThan(0.1);
  }
});

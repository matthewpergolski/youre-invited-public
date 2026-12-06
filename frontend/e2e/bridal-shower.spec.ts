import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// The bridal shower: a bumblebee flies across with the bride's bouquet, a china teapot in the corner tips now and then and
// pours a cup of tea, and a bunny in a veil holds her teacup beside Thank you.

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'bridal-shower'"], { env: onThisMachine(), stdio: "pipe" });
});

async function aGuest(browser: Browser, baseURL: string | undefined, motion: "reduce" | "no-preference", width = 390) {
  const context = await browser.newContext({ baseURL, reducedMotion: motion, viewport: { width, height: 700 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("svg.pumpkin .bs-tip")).toBeAttached();
  return { page, close: () => context.close() };
}

// Shared by the measures below, put on the page once: where the drawn shapes inside `root` reach, in `drawing`'s units,
// the round ends of lines too. A shape that cannot be seen at this moment (its opacity, or a group's, near 0) is left out.
const MEASURE = () => {
  const toward = (drawing: SVGSVGElement, element: SVGGraphicsElement) =>
    (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
  const seen = (element: Element, root: Element) => {
    let shows = 1;
    for (let at: Element | null = element; at && at !== root.parentElement; at = at.parentElement) shows *= Number(getComputedStyle(at).opacity);
    return shows > 0.02;
  };
  const reach = (drawing: SVGSVGElement, root: Element) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const shape of root.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect")) {
      if (!seen(shape, root)) continue;
      const style = getComputedStyle(shape);
      const into = toward(drawing, shape);
      const half = style.stroke === "none" ? 0 : (Number.parseFloat(style.strokeWidth) * Math.hypot(into.a, into.b)) / 2;
      let points: [number, number][];
      if (shape instanceof SVGCircleElement || shape instanceof SVGEllipseElement) {
        const { cx, cy } = shape;
        const [rx, ry] = shape instanceof SVGCircleElement ? [shape.r, shape.r] : [shape.rx, shape.ry];
        points = Array.from({ length: 48 }, (_, step) => [
          cx.baseVal.value + rx.baseVal.value * Math.cos((step * Math.PI) / 24),
          cy.baseVal.value + ry.baseVal.value * Math.sin((step * Math.PI) / 24),
        ]);
      } else if (shape instanceof SVGRectElement) {
        const { x, y, width, height } = shape.getBBox();
        points = [
          [x, y],
          [x + width, y],
          [x, y + height],
          [x + width, y + height],
        ];
      } else {
        const length = shape.getTotalLength();
        points = Array.from({ length: 41 }, (_, step) => {
          const { x, y } = shape.getPointAtLength((length * step) / 40);
          return [x, y];
        });
      }
      for (const [px, py] of points) {
        const { x, y } = new DOMPoint(px, py).matrixTransform(into);
        [left, top, right, bottom] = [Math.min(left, x - half), Math.min(top, y - half), Math.max(right, x + half), Math.max(bottom, y + half)];
      }
    }
    return { left, top, right, bottom };
  };
  // A point of `element`'s own, in `drawing`'s units, and whether a point in `drawing`'s units is inside `shape`'s fill.
  const at = (drawing: SVGSVGElement, element: SVGGraphicsElement, x: number, y: number) =>
    new DOMPoint(x, y).matrixTransform(toward(drawing, element));
  const inFill = (drawing: SVGSVGElement, shape: SVGGeometryElement, point: DOMPoint) =>
    shape.isPointInFill(point.matrixTransform(toward(drawing, shape).inverse()));
  Object.assign(window, { measure: { toward, reach, at, inFill } });
};
type Box = { left: number; top: number; right: number; bottom: number };
type Measure = {
  toward: (drawing: SVGSVGElement, element: SVGGraphicsElement) => DOMMatrix;
  reach: (drawing: SVGSVGElement, root: Element) => Box;
  at: (drawing: SVGSVGElement, element: SVGGraphicsElement, x: number, y: number) => DOMPoint;
  inFill: (drawing: SVGSVGElement, shape: SVGGeometryElement, point: DOMPoint) => boolean;
};
const measuring = (page: Page) => page.evaluate(MEASURE);

// The corner, with its moves stopped at `share` of their 10 s turn (`null`: as the page shows it now), in its own units.
// The corner's own sway is held still, so only the teapot's drawing moves.
const corner = (page: Page, share: number | null) =>
  page.evaluate((share) => {
    const { toward, reach, at, inFill } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector("svg.pumpkin") as SVGSVGElement;
    drawing.style.animation = "none";
    const moves = drawing.getAnimations({ subtree: true });
    if (share !== null)
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * share;
      }
    const one = <T extends SVGGraphicsElement>(name: string) => drawing.querySelector(name) as T;
    const pot = one<SVGGElement>(".bs-tip");
    const turn = toward(drawing, pot);
    const tip = one<SVGEllipseElement>(".bs-spout-tip");
    const spoutTip = at(drawing, tip, tip.cx.baseVal.value, tip.cy.baseVal.value);
    const stream = one<SVGPathElement>(".bs-pour");
    const streamInto = toward(drawing, stream);
    // The part of the stream a guest sees: the points along it that fall on a dash of its stroke. Each end is read a hair
    // inside the path, so a dash that ends exactly there counts on the side it covers.
    const streamStyle = getComputedStyle(stream);
    const dashes = streamStyle.strokeDasharray === "none" ? [] : streamStyle.strokeDasharray.split(/[\s,]+/).map(Number.parseFloat);
    const pattern = dashes.length % 2 ? [...dashes, ...dashes] : dashes;
    const period = pattern.reduce((sum, dash) => sum + dash, 0);
    const scale = stream.pathLength.baseVal ? stream.pathLength.baseVal : stream.getTotalLength();
    const onDash = (along: number) => {
      if (!period) return true;
      const inside = Math.min(Math.max(along, 1e-6), 1 - 1e-6);
      let into = (((inside * scale + Number.parseFloat(streamStyle.strokeDashoffset)) % period) + period) % period;
      for (const [nth, dash] of pattern.entries()) {
        if (into < dash) return nth % 2 === 0;
        into -= dash;
      }
      return false;
    };
    const shown = Array.from({ length: 101 }, (_, step) => step / 100).filter(onDash);
    const streamPoint = (along: number) => stream.getPointAtLength(stream.getTotalLength() * along).matrixTransform(streamInto);
    const streamTop = streamPoint(shown[0] ?? 0);
    const streamFoot = streamPoint(shown[shown.length - 1] ?? 1);
    const lid = one<SVGGElement>(".bs-lid");
    const lidLift = -turn.inverse().multiply(toward(drawing, lid)).f;
    const steam = one<SVGPathElement>(".bs-steam");
    const steamStart = steam.getPointAtLength(0).matrixTransform(toward(drawing, steam));
    const spout = one<SVGPathElement>(".bs-spout");
    const cup = [one<SVGPathElement>(".bs-cup-body"), one<SVGEllipseElement>(".bs-tea")];
    const length = spout.getTotalLength();
    const spoutInCup = Array.from({ length: 121 }, (_, step) => spout.getPointAtLength((length * step) / 120).matrixTransform(toward(drawing, spout))).some(
      (point) => cup.some((shape) => inFill(drawing, shape, point)),
    );
    const heart = one<SVGGElement>(".bs-cup-heart");
    const heartBox = heart.getBBox();
    return {
      moves: moves.length,
      tipped: (Math.atan2(turn.b, turn.a) * 180) / Math.PI,
      spoutTip: { x: spoutTip.x, y: spoutTip.y },
      stream: Number(getComputedStyle(stream).opacity),
      whole: shown.length === 101,
      streamTop: { x: streamTop.x, y: streamTop.y },
      streamFoot: streamFoot.y,
      streamInTea: inFill(drawing, cup[1], streamFoot),
      lidLift,
      steam: Number(getComputedStyle(steam).opacity),
      steamStart: { x: steamStart.x, y: steamStart.y },
      heart: Number(getComputedStyle(heart).opacity),
      heartTop: at(drawing, heart, heartBox.x, heartBox.y).y,
      spoutInCup,
      reach: reach(drawing, drawing),
    };
  }, share);

test("with less motion, the teapot keeps still and upright: no tea pours, no steam, no heart", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "reduce");
  await measuring(page);
  const still = await corner(page, null);
  expect(still.moves).toBe(0);
  expect(Math.abs(still.tipped)).toBeLessThan(0.01);
  expect([still.stream, still.steam, still.heart]).toEqual([0, 0, 0]);
  await close();
});

test("the teapot tips and pours tea from its spout into the cup, never dips into it, sets down, and a heart of steam rises from the cup; the lid stays on the pot; all inside the corner, and the turn ends as it starts", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await measuring(page);
  // The last moment is just before the turn ends: at the end itself, the next turn has begun. The pour's start and end
  // last 200 ms each, so they are measured closer.
  const nearer = (from: number) => Array.from({ length: 30 }, (_, nth) => from + nth / 1000);
  const shares = [...new Set([...Array.from({ length: 200 }, (_, nth) => nth / 200), ...nearer(0.565), ...nearer(0.695), 0.9999])].sort((a, b) => a - b);
  const turn = [];
  for (const share of shares) turn.push({ share, ...(await corner(page, share)) });
  const [first] = turn;
  const last = turn[turn.length - 1];
  expect(first.moves).toBeGreaterThan(0);
  expect(Math.max(...turn.map(({ tipped }) => tipped)), "it tips forward").toBeGreaterThan(25);
  let landed = false;
  let footBefore = -Infinity;
  for (const { share, tipped, stream, whole, streamTop, streamFoot, spoutTip, streamInTea, lidLift, steam, steamStart, heart, spoutInCup, reach } of turn) {
    expect(spoutInCup, `the spout keeps out of the cup at ${share}`).toBe(false);
    expect(lidLift, `the lid stays on the pot at ${share}`).toBeLessThan(1.5);
    expect(reach.left, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(reach.top, `inside the corner at ${share}`).toBeGreaterThanOrEqual(0);
    expect(reach.right, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
    expect(reach.bottom, `inside the corner at ${share}`).toBeLessThanOrEqual(64);
    if (stream > 0.05) {
      expect(tipped, `tea pours only from a tipped pot, at ${share}`).toBeGreaterThan(25);
      // Tea falls: its foot never climbs back toward the spout, and once it lands in the cup it stays in the tea.
      expect(streamFoot, `the tea's foot never climbs, at ${share}`).toBeGreaterThan(footBefore - 0.05);
      footBefore = streamFoot;
      landed ||= streamInTea;
      if (landed) expect(streamInTea, `the tea stays in the cup until it is gone, at ${share}`).toBe(true);
    }
    if (stream > 0.05 && whole) {
      expect(Math.hypot(streamTop.x - spoutTip.x, streamTop.y - spoutTip.y), `the tea leaves the spout's tip at ${share}`).toBeLessThan(1.2);
      expect(streamInTea, `the tea lands in the cup at ${share}`).toBe(true);
    }
    if (steam > 0.05) {
      expect(Math.abs(tipped), `steam rises only from an upright pot, at ${share}`).toBeLessThan(0.5);
      expect(Math.abs(steamStart.x - spoutTip.x), `the steam rises over the spout at ${share}`).toBeLessThan(1.5);
      expect(steamStart.y, `the steam rises over the spout at ${share}`).toBeLessThan(spoutTip.y + 1);
      expect(steamStart.y, `the steam rises over the spout at ${share}`).toBeGreaterThan(spoutTip.y - 9);
    }
    if (heart > 0.05) expect(Math.abs(tipped), `the heart rises once the pot is down, at ${share}`).toBeLessThan(0.5);
  }
  expect(Math.max(...turn.map(({ stream }) => stream)), "the tea pours").toBeGreaterThan(0.95);
  expect(turn.some(({ stream, whole }) => stream > 0.95 && whole), "the whole stream pours").toBe(true);
  expect(Math.max(...turn.map(({ steam }) => steam)), "the spout steams").toBeGreaterThan(0.5);
  const hearts = turn.filter(({ heart }) => heart > 0.05);
  expect(Math.max(...hearts.map(({ heart }) => heart)), "the heart shows").toBeGreaterThan(0.9);
  expect(hearts[hearts.length - 1].heartTop, "the heart rises").toBeLessThan(hearts[0].heartTop - 5);
  // The heart comes after the pour.
  const lastPour = Math.max(...turn.filter(({ stream }) => stream > 0.05).map(({ share }) => share));
  expect(hearts[0].share).toBeGreaterThan(lastPour);
  expect({ tipped: Math.abs(last.tipped) < 0.01, stream: last.stream, steam: last.steam, heart: last.heart }).toEqual({
    tipped: true,
    stream: 0,
    steam: 0,
    heart: 0,
  });
  await close();
});

test("as the bee flies, its wings stay on its body, the bouquet's handle stays in its grip, and the bouquet, its ribbons, and the petals that drop stay inside the bee's box", async ({
  browser,
  baseURL,
}) => {
  // Many moments, each measured shape by shape: slow on a busy machine.
  ownSizeOnly();
  test.slow();
  const { page, close } = await aGuest(browser, baseURL, "no-preference", 1280);
  await measuring(page);
  const moments = await page.evaluate(() => {
    const { at, inFill, reach } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector(".strutter svg") as SVGSVGElement;
    const moves = drawing.getAnimations({ subtree: true });
    const body = drawing.querySelector(".bs-body") as SVGEllipseElement;
    const head = drawing.querySelector(".bs-head") as SVGCircleElement;
    const grip = drawing.querySelector(".bs-grip") as SVGCircleElement;
    const handle = drawing.querySelector(".bs-handle") as SVGPathElement;
    const wings = [...drawing.querySelectorAll<SVGEllipseElement>(".bs-wing")];
    // Over the longest loop, the petals' 2.4 s, at steps that fall between the wings' beats too.
    return Array.from({ length: 61 }, (_, nth) => nth * 39.7).map((time) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = time;
      }
      const top = handle.getBBox();
      const handleTop = at(drawing, handle, top.x + top.width / 2, top.y + 0.6);
      return {
        time,
        moves: moves.length,
        wingsOn: wings.map((wing) => {
          // A wing's root: the low end of its long side, a little in from its tip.
          const root = at(drawing, wing, wing.cx.baseVal.value, wing.cy.baseVal.value + wing.ry.baseVal.value * 0.8);
          return inFill(drawing, body, root) || inFill(drawing, head, root);
        }),
        held: inFill(drawing, grip, handleTop),
        reach: reach(drawing, drawing),
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(0);
  for (const { time, wingsOn, held, reach } of moments) {
    expect({ time, wingsOn, held }).toEqual({ time, wingsOn: [true, true], held: true });
    expect(reach.left, `inside the box at ${time} ms`).toBeGreaterThanOrEqual(0);
    expect(reach.top, `inside the box at ${time} ms`).toBeGreaterThanOrEqual(0);
    expect(reach.right, `inside the box at ${time} ms`).toBeLessThanOrEqual(300);
    expect(reach.bottom, `inside the box at ${time} ms`).toBeLessThanOrEqual(90);
  }
  await close();
});

// The bunny as the link's picture has it: the same drawing as beside Thank you and in the welcome.
const bunnyCard = () =>
  JSON.parse(execFileSync("bun", ["src/themes/preview-cards.tsx"], { encoding: "utf8" })).find(({ key }: { key: string }) => key === "bridal-shower");

test("the bunny's veil sways about the point where it hangs from her crown, and her ear twitches about its root on her head", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "no-preference" });
  const page = await context.newPage();
  await page.setContent(`<svg viewBox="0 0 64 64" width="256" height="256">${bunnyCard().art}</svg>`);
  await measuring(page);
  const moments = await page.evaluate(() => {
    const { at, inFill } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const moves = drawing.getAnimations({ subtree: true });
    const head = drawing.querySelector(".bs-bunny-head") as SVGCircleElement;
    const cloth = drawing.querySelector(".bs-veil-cloth") as SVGPathElement;
    const ear = drawing.querySelector(".bs-twitch path") as SVGPathElement;
    return Array.from({ length: 101 }, (_, nth) => nth / 100).map((share) => {
      for (const move of moves) {
        move.pause();
        move.currentTime = Number(move.effect?.getComputedTiming().duration) * Math.min(share, 0.9999);
      }
      const veilTop = cloth.getPointAtLength(0);
      const base = ear.getBBox();
      const hung = at(drawing, cloth, veilTop.x, veilTop.y);
      const root = at(drawing, ear, base.x + base.width / 2, base.y + base.height - 0.6);
      return {
        moves: moves.length,
        hung: { x: hung.x, y: hung.y, on: inFill(drawing, head, hung) },
        root: { x: root.x, y: root.y, on: inFill(drawing, head, root) },
        hem: at(drawing, cloth, 4.4, 60.6).x,
        tip: at(drawing, ear, base.x + base.width / 2, base.y).x,
      };
    });
  });
  expect(moments[0].moves).toBeGreaterThan(1);
  const [rest] = moments;
  for (const [nth, { hung, root }] of moments.entries()) {
    expect({ nth, veil: hung.on, ear: root.on }).toEqual({ nth, veil: true, ear: true });
    expect(Math.hypot(hung.x - rest.hung.x, hung.y - rest.hung.y), `the veil hangs from the same point at ${nth}`).toBeLessThan(0.3);
    expect(Math.hypot(root.x - rest.root.x, root.y - rest.root.y), `the ear keeps its root at ${nth}`).toBeLessThan(0.3);
  }
  // They do move: the veil's hem sways, and the ear's tip twitches.
  expect(Math.max(...moments.map(({ hem }) => Math.abs(hem - rest.hem)))).toBeGreaterThan(2);
  expect(Math.max(...moments.map(({ tip }) => Math.abs(tip - rest.tip)))).toBeGreaterThan(2);
  await context.close();
});

test("in the email picture, her soft ear flops about its root on her head, and her paws stay on her as she sips her tea", async ({ page }) => {
  // The picture and its moves as the email's picture maker gets them (tests/browser/preview.mjs).
  const card = bunnyCard();
  await page.setContent(`<svg viewBox="0 0 64 64" width="256" height="256">${card.art}</svg>`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await measuring(page);
  const poses = await page.evaluate((moves: { of: string; part?: string; origin?: string; poses?: { transform: string }[] }[]) => {
    const { at, inFill } = (window as unknown as { measure: Measure }).measure;
    const drawing = document.querySelector("svg") as SVGSVGElement;
    const head = drawing.querySelector(".bs-bunny-head") as SVGCircleElement;
    const ear = drawing.querySelector(".bs-flop path") as SVGPathElement;
    const body = drawing.querySelector(".bs-bunny-body") as SVGPathElement;
    const paws = [...drawing.querySelectorAll<SVGCircleElement>(".bs-paw")];
    return moves
      .filter(({ of, part }) => of === "drawing" && part)
      .flatMap(({ part, origin, poses }) =>
        [{ transform: "none" }, ...(poses ?? [])].map(({ transform }) => {
          const moved = drawing.querySelector(`.${part}`) as SVGGElement;
          Object.assign(moved.style, { transformBox: "view-box", transformOrigin: origin ?? "", transform });
          // The ear's root: the middle of its low end, where her crown covers it.
          const root = at(drawing, ear, 39.1, 18.9);
          const result = {
            part,
            transform,
            earOn: inFill(drawing, head, root) && Math.hypot(root.x - 39.1, root.y - 18.9) < 0.1,
            pawsOn: paws.every((paw) => inFill(drawing, body, at(drawing, paw, paw.cx.baseVal.value, paw.cy.baseVal.value))),
          };
          moved.style.transform = "";
          return result;
        }),
      );
  }, card.motion.moves);
  expect(poses.map(({ part }) => part)).toEqual(expect.arrayContaining(["bs-cup", "bs-flop"]));
  for (const { part, transform, earOn, pawsOn } of poses) expect({ part, transform, earOn, pawsOn }).toEqual({ part, transform, earOn: true, pawsOn: true });
});

for (const [answer, says] of [
  ["Yes", ["SEE YOU", "THERE!"]],
  ["No", ["WE'LL", "MISS YOU"]],
] as const) {
  test(`after a ${answer}, on a phone 320 wide, the bunny's card says ${says.join(" ")}, each word on the card, clear of her paws, and dark enough to read`, async ({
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
    await expect(drawing.locator(".bs-sign")).toBeAttached();
    const { lines, sign, paws } = await drawing.evaluate((bunny) => {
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
      const card = light(getComputedStyle(bunny.querySelector(".bs-sign") as Element).fill);
      return {
        lines: [...bunny.querySelectorAll("text")].map((line) => {
          const ink = light(getComputedStyle(line).fill);
          return { words: line.textContent, contrast: (Math.max(ink, card) + 0.05) / (Math.min(ink, card) + 0.05), ...box(line) };
        }),
        sign: box(bunny.querySelector(".bs-sign") as Element),
        paws: [...bunny.querySelectorAll(".bs-sign-paw")].map(box),
      };
    });
    expect(lines.map(({ words }) => words)).toEqual([...says]);
    expect(paws).toHaveLength(2);
    for (const line of lines) {
      expect(line.contrast, `${line.words} reads at 4.5 to 1 on the card`).toBeGreaterThanOrEqual(4.5);
      expect(line.left, line.words ?? "").toBeGreaterThanOrEqual(sign.left);
      expect(line.right, line.words ?? "").toBeLessThanOrEqual(sign.right);
      expect(line.top, line.words ?? "").toBeGreaterThanOrEqual(sign.top);
      expect(line.bottom, line.words ?? "").toBeLessThanOrEqual(sign.bottom);
      for (const paw of paws)
        expect(line.right < paw.left || line.left > paw.right || line.bottom < paw.top, `${line.words} clear of a paw`).toBe(true);
    }
    for (const paw of paws) expect(paw.top < sign.bottom && paw.bottom > sign.bottom, "each paw holds the card's bottom edge").toBe(true);
    await close();
  });
}

test("the ladybug that floats down holds the end of her parasol's handle", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn: this reads the drawing as it falls.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  const held = await page.locator(".leaf:has(.speech) svg").evaluate((drawing) => {
    const handle = drawing.querySelector(".bs-parasol-handle") as SVGPathElement;
    const hand = drawing.querySelector(".bs-hand") as SVGCircleElement;
    const end = handle.getPointAtLength(handle.getTotalLength());
    const canopyEnd = handle.getPointAtLength(0);
    const canopy = handle.nextElementSibling as SVGPathElement;
    return { inHand: hand.isPointInFill(end), underCanopy: canopy.isPointInFill(new DOMPoint(canopyEnd.x, canopyEnd.y - 0.6)) };
  });
  expect(held).toEqual({ inHand: true, underCanopy: true });
  await close();
});

test("every falling drawing stays inside its box, the round ends of its lines too, so the page does not cut it", async ({ browser, baseURL }) => {
  // With less motion nothing falls, and nothing is drawn.
  ownSizeOnly();
  const { page, close } = await aGuest(browser, baseURL, "no-preference");
  await measuring(page);
  await expect(page.locator(".leaf svg.sprite")).not.toHaveCount(0);
  const outside = await page.evaluate(() => {
    const { reach } = (window as unknown as { measure: Measure }).measure;
    return [...document.querySelectorAll<SVGSVGElement>(".leaf svg.sprite")].flatMap((drawing, nth) => {
      const { width, height } = drawing.viewBox.baseVal;
      const { left, top, right, bottom } = reach(drawing, drawing);
      const by = Math.max(-left, -top, right - width, bottom - height);
      return by > 0.05 ? [{ nth, by: Number(by.toFixed(2)) }] : [];
    });
  });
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
        const teapot = document.querySelector("svg.pumpkin") as SVGSVGElement;
        teapot.style.animation = "none";
        const corner = teapot.getBoundingClientRect();
        teapot.style.animation = "";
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

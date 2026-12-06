import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";
import { ownSizeOnly } from "./own-size";
import { cornerPassOf, KEYS } from "./themes";

// The corner makes room for a crosser that walks or rolls (`CornerPass`, "makes-room"): it slides up out of the way as
// the crosser comes near, and settles back once it has gone by. The crosser's drawing, its words, and the corner never
// overlap. Each pass is held at even times of its 9 s (`heldWalk`), so a slow machine reads the same frames as a fast one.

test.beforeEach(aFreshEvent);

const MAKES_ROOM = KEYS.filter((key) => cornerPassOf(key) === "makes-room");
// At the end of the page, where the card ends above the corner. Below 420 px the page leaves 8% of the screen's height
// under the card, so a 320 px phone must be tall for that: on a 320 by 568 phone the card's foot is over the corner
// even there, and the corner is out of the card's way, see-through, and makes no room (the last test here).
const SIZES = [
  { width: 320, height: 900 },
  { width: 390, height: 844 },
  { width: 1280, height: 760 },
];
const EVERY_50_MS = Array.from({ length: 181 }, (_, nth) => nth * 50);

type Box = { left: number; right: number; top: number; bottom: number };
type Moment = { time: number; corner: Box; drawing: Box; words: Box; moved: string; classes: string };

// Two boxes overlap when they share more than half a pixel each way.
const overlap = (one: Box, two: Box) =>
  one.left < two.right - 0.5 && two.left < one.right - 0.5 && one.top < two.bottom - 0.5 && two.top < one.bottom - 0.5;
const oneAboveTheOther = (one: Box, two: Box) => one.left < two.right && two.left < one.right;

async function aGuestAtTheFoot(browser: Browser, baseURL: string | undefined, key: string, viewport: { width: number; height: number }) {
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${key}'`], { env: onThisMachine(), stdio: "pipe" });
  const context = await browser.newContext({ baseURL, viewport, reducedMotion: "no-preference" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(heldWalk);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  return { page, close: () => context.close() };
}

// The pass, held at each of `times` (ms): where the corner, the crosser's drawing, and its words are drawn. The corner's
// own sway is held where it is, so that its box moves only when the corner moves. `start`: the corner's box before.
const passAt = (page: Page, times: number[]) =>
  page.evaluate(async (times) => {
    const { holdTheWalk } = window as unknown as HeldWalk;
    const corner = document.querySelector(".pumpkin") as Element;
    for (const move of corner.getAnimations()) move.pause();
    const box = (one: Element | null): Box => {
      const { left, right, top, bottom } = (one as Element).getBoundingClientRect();
      return { left, right, top, bottom };
    };
    const start = box(corner);
    const moments: Moment[] = [];
    for (const time of times) {
      await holdTheWalk(time, 2);
      moments.push({
        time,
        corner: box(corner),
        drawing: box(document.querySelector(".strutter svg")),
        words: box(document.querySelector(".strutter .speech")),
        moved: getComputedStyle(corner).translate,
        classes: corner.getAttribute("class") ?? "",
      });
    }
    return { start, moments };
  }, times);

// The pass ends: the corner is home again, in its place, and nothing is left on it.
const passEnds = async (page: Page) => {
  await page.locator(".strutter").evaluate((walker) => {
    for (const move of walker.getAnimations()) move.finish();
  });
  await expect(page.locator(".pumpkin")).not.toHaveClass(/making-room|settling/, { timeout: 3_000 });
  return page.locator(".pumpkin").evaluate((corner) => {
    const { left, right, top, bottom } = corner.getBoundingClientRect();
    return { box: { left, right, top, bottom }, moved: getComputedStyle(corner).translate };
  });
};

for (const key of MAKES_ROOM) {
  for (const size of SIZES) {
    test(`${key}, ${size.width} wide: the corner slides up out of the way as the crosser comes near, so that the crosser's drawing and words never overlap it, and settles back where it was`, async ({
      browser,
      baseURL,
    }) => {
      ownSizeOnly();
      test.slow();
      const { page, close } = await aGuestAtTheFoot(browser, baseURL, key, size);
      await expect(page.locator(".strutter.go")).toBeAttached({ timeout: 15_000 });
      const { start, moments } = await passAt(page, EVERY_50_MS);
      const under = moments.filter(({ drawing }) => oneAboveTheOther(drawing, start));
      expect(under.length, "the crosser passes the corner's place in the pass").toBeGreaterThan(3);
      const clashes = moments.filter(({ corner, drawing, words }) => overlap(corner, drawing) || overlap(corner, words));
      expect(clashes.map(({ time }) => `at ${time} ms`), "the corner overlaps the crosser").toEqual([]);
      expect(Math.max(...moments.map(({ corner }) => start.top - corner.top)), "how far the corner rises, in px").toBeGreaterThan(40);
      // The card stays off the corner's place while the corner is up: it does not turn see-through.
      expect(moments.filter(({ classes }) => classes.includes("away")).map(({ time }) => time)).toEqual([]);
      const end = await passEnds(page);
      expect(end.moved).toBe("none");
      for (const side of ["left", "right", "top", "bottom"] as const) expect(Math.abs(end.box[side] - start[side]), `the corner's ${side} edge is back, in px`).toBeLessThan(0.5);
      await close();
    });
  }
}

const [ONE_LOOK] = MAKES_ROOM;

test("with less motion the corner does not move, also when a pass is asked for; one that asks for less motion while the corner is up has it home at once", async ({
  browser,
  baseURL,
}) => {
  ownSizeOnly();
  const { page, close } = await aGuestAtTheFoot(browser, baseURL, ONE_LOOK, { width: 390, height: 844 });
  await expect(page.locator(".strutter.go")).toBeAttached({ timeout: 15_000 });
  const { start, moments } = await passAt(page, EVERY_50_MS);
  const up = moments.find(({ drawing }) => oneAboveTheOther(drawing, start));
  expect(up?.moved, "the corner is up while the crosser passes under it").not.toBe("none");
  await page.evaluate((time) => (window as unknown as HeldWalk).holdTheWalk(time, 2), up?.time ?? 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const now = await page.locator(".pumpkin").evaluate(async (corner) => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const { left, right, top, bottom } = corner.getBoundingClientRect();
    return { box: { left, right, top, bottom }, moved: getComputedStyle(corner).translate, classes: corner.getAttribute("class") };
  });
  expect(now.moved).toBe("none");
  expect(now.classes).toBe("pumpkin");
  // (Within a few px: with less motion it no longer sways, and its edges move with the sway.)
  expect(Math.abs(now.box.top - start.top), "the corner is home, in px").toBeLessThan(4);
  // A pass asked for with less motion: the crosser is not drawn, and the corner stays where it is.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.locator(".strutter").evaluate((walker) => walker.classList.add("go"));
  const still = await passAt(page, EVERY_50_MS.filter((time) => time % 500 === 0));
  expect(still.moments.filter(({ moved }) => moved !== "none").map(({ time }) => time)).toEqual([]);
  await close();
});

// Up, the corner is behind the card, as a lobbed corner is: where the card is over its way up, the card covers it, and
// the corner never covers the form. The screen is made just tall enough that the card ends a few px above the corner's
// place: the corner makes room, and rises into the card. (The corner takes no pointer; it takes one here, so that the
// browser says which of the two is in front.)
test("the corner, up, is behind the card: where it rises behind the card, the card is in front of it", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const { page, close } = await aGuestAtTheFoot(browser, baseURL, ONE_LOOK, { width: 390, height: 844 });
  // The corner's sway is held where it is, so that its box moves only when the screen does.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const move of (document.querySelector(".pumpkin") as Element).getAnimations()) move.pause();
  });
  // Read after two frames: the page lays out a new screen size a frame or so after the resize, and a read before that
  // sees part of the old size.
  const gap = () =>
    page.evaluate(async () => {
      for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
      return (document.querySelector(".pumpkin") as Element).getBoundingClientRect().top - (document.querySelector("main .card") as Element).getBoundingClientRect().bottom;
    });
  for (let round = 0; round < 4; round++) {
    const off = (await gap()) - 6;
    if (Math.abs(off) < 1.5) break;
    const { width, height } = page.viewportSize() ?? { width: 390, height: 844 };
    await page.setViewportSize({ width, height: Math.round(height - off) });
  }
  expect(Math.abs((await gap()) - 6), "the card ends 6 px above the corner's place, give or take 4 px").toBeLessThan(4);
  await expect(page.locator(".pumpkin")).not.toHaveClass(/away/);
  await expect(page.locator(".strutter.go")).toBeAttached({ timeout: 15_000 });
  // At each moment of the pass, held as in `passAt`: at the corner's highest, what is a quarter of the way down it.
  const inFront = await page.evaluate(async (times) => {
    const { holdTheWalk } = window as unknown as HeldWalk;
    const corner = document.querySelector(".pumpkin") as HTMLElement;
    for (const move of corner.getAnimations()) move.pause();
    let highest = { top: Number.POSITIVE_INFINITY, under: "", front: "" };
    for (const time of times) {
      await holdTheWalk(time, 2);
      const { left, width, top, height } = corner.getBoundingClientRect();
      if (!corner.classList.contains("making-room") || top >= highest.top) continue;
      const at = () => {
        const hit = document.elementFromPoint(left + width / 2, top + height / 4);
        return hit?.closest(".pumpkin") ? "the corner" : hit?.closest(".card") ? "the card" : `${hit?.tagName}.${hit?.className}`;
      };
      const under = at();
      corner.style.pointerEvents = "auto";
      const front = at();
      corner.style.removeProperty("pointer-events");
      highest = { top, under, front };
    }
    return highest;
  }, EVERY_50_MS);
  expect(inFront.top, "the corner rises").toBeLessThan(Number.POSITIVE_INFINITY);
  expect(inFront.under, "the card is where the corner is up").toBe("the card");
  expect(inFront.front, "what is in front where the two are").toBe("the card");
  await close();
});

// Where the card is over the corner: a screen so short that the first card reaches its foot, as a long form does on a
// phone; and a 320 by 568 phone at the end of the page.
for (const [what, viewport, toTheFoot] of [
  ["390 by 380, at the top", { width: 390, height: 380 }, false],
  ["320 by 568, at the end of the page", { width: 320, height: 568 }, true],
] as const) {
  test(`${what}: where the card is over the corner, the corner is out of the card's way already, and a pass moves it no more`, async ({
    browser,
    baseURL,
  }) => {
    ownSizeOnly();
    execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${ONE_LOOK}'`], { env: onThisMachine(), stdio: "pipe" });
    const context = await browser.newContext({ baseURL, viewport, reducedMotion: "no-preference" });
    await context.addInitScript(() => localStorage.setItem("flight", "seen"));
    await context.addInitScript(heldWalk);
    const page = await context.newPage();
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (toTheFoot) await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator(".pumpkin")).toHaveClass(/away/, { timeout: 3_000 });
    await expect(page.locator(".strutter.go")).toBeAttached({ timeout: 15_000 });
    const { start, moments } = await passAt(page, EVERY_50_MS);
    expect(moments.filter(({ drawing }) => oneAboveTheOther(drawing, start)).length, "the crosser passes the corner's place").toBeGreaterThan(3);
    expect(moments.filter(({ moved, classes }) => moved !== "none" || !classes.includes("away")).map(({ time }) => time)).toEqual([]);
    await context.close();
  });
}

// A yes in a walk starts the walk again (Scene.tsx: `go` off and on), and the browser sends the cancel of the walk
// before after the watch of the new walk has begun. That cancel is not the new walk's: the new walk still bumps its
// corner, or the corner still makes room. The pass is not held here: the order of the browser's own events is the point.
for (const [key, what, seen] of [
  ["thanksgiving", "still bumps the pumpkin", "flew"],
  ["fathers-day", "still has the corner make room", "roomed"],
] as const) {
  test(`${key}: the walk after a yes that starts during a walk ${what}`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    test.setTimeout(90_000);
    execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${key}'`], { env: onThisMachine(), stdio: "pipe" });
    const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 760 }, reducedMotion: "no-preference" });
    await context.addInitScript(() => {
      localStorage.setItem("flight", "seen");
      const seen = window as unknown as Seen;
      Object.assign(seen, { walk: [], flew: false, roomed: false });
      for (const kind of ["animationstart", "animationend", "animationcancel"])
        document.addEventListener(kind, (event) => {
          if ((event as AnimationEvent).animationName === "strut" && (event.target as Element).classList.contains("strutter")) seen.walk.push(kind.slice(9));
        });
      new MutationObserver(() => {
        if (document.querySelector(".pumpkin.fly")) seen.flew = true;
        if (document.querySelector(".pumpkin.making-room")) seen.roomed = true;
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
    });
    const page = await context.newPage();
    await page.clock.install({ time: new Date("2026-11-20T12:00:00") });
    await page.clock.pauseAt(new Date("2026-11-20T12:00:01"));
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel(/Who's coming/).fill("Two of us");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    // The first walk starts; the yes starts the walk again in the middle of it.
    await page.clock.runFor(1500);
    await page.clock.runFor(1750 + 1600);
    await page.clock.resume();
    const read = () => page.evaluate(() => (({ walk, flew, roomed }) => ({ walk, flew, roomed }))(window as unknown as Seen));
    await expect.poll(async () => (await read()).walk, { timeout: 20_000 }).toEqual(["start", "cancel", "start", "end"]);
    expect((await read())[seen], `the walk after the yes ${what}`).toBe(true);
    await context.close();
  });
}

type Seen = { walk: string[]; flew: boolean; roomed: boolean };

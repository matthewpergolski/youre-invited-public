import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { aSecondInvitationAndItsHostLink, guestHeaders, openAsHost } from "./open-host";
import { KEYS, rolls } from "./themes";

// The look's mascot greets the visitor once a visit: its crosser crosses the opening flight on a first open, and its
// "Thank you" art pops up beside the welcome's words on a later one. These tests ask for motion. They run over the
// generated list of looks, so a look added later is in them with no new test code.

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);

const wearing = (theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}'`], { env: onThisMachine(), stdio: "pipe" });

// The card comes this long after Earth shows (flight.ts: the way down, then the house), with the mascot or without it.
const CARD_AFTER_EARTH = 7400;

// What is under the crosser's middle, from the front back: the place of the crosser, the globe, and the clouds in that
// stack (-1 for none). The mascot, the globe, and the clouds take no pointer; they take one while this looks, so the
// browser names them.
type Under = { mascot: number; globe: number; clouds: number };

// What happened in the flight, by the page's own clock, kept from the page's first moment: when Earth showed, when
// the flight was in the clouds, when the clouds began to part (and what was under the crosser then, before they
// move), when the card came, and when the crossing began and ended (and whether the card had come at its end).
type Moments = {
  earth?: number;
  clouds?: number;
  parting?: number;
  underAtParting?: Under | null;
  card?: number;
  crossed?: number;
  crossedOut?: number;
  cardAtTheEnd?: boolean;
};
const watchTheFlight = () => {
  const moments: Moments = {};
  const underTheCrosser = (): Under | null => {
    const mascot = document.querySelector<HTMLElement>(".flight-mascot");
    if (!mascot) return null;
    const layers = [mascot, ...document.querySelectorAll<HTMLElement>(".globe, .clouds, .cloud")];
    for (const one of layers) one.style.pointerEvents = "auto";
    const at = mascot.getBoundingClientRect();
    const stack = document.elementsFromPoint(at.left + at.width / 2, at.top + at.height / 2);
    for (const one of layers) one.style.pointerEvents = "";
    const order = (selector: string) => stack.findIndex((one) => one.closest(selector));
    return { mascot: order(".flight-mascot"), globe: order(".globe"), clouds: order(".cloud") };
  };
  Object.assign(window, { moments, underTheCrosser });
  const now = () => performance.now();
  new MutationObserver(() => {
    const voyage = document.querySelector(".voyage");
    if (voyage?.classList.contains("show-earth")) moments.earth ??= now();
    if (voyage?.classList.contains("in-clouds")) moments.clouds ??= now();
    // In the same task that adds the class, so the clouds have not begun to slide apart.
    if (voyage?.classList.contains("show-house") && moments.parting === undefined) {
      moments.parting = now();
      moments.underAtParting = underTheCrosser();
    }
    if (voyage?.classList.contains("voyage-done")) moments.card ??= now();
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  // The crossing itself, not the float or the waddle of the picture inside it.
  const crossing = (event: Event) => (event.target as Element).classList?.contains("flight-mascot");
  document.addEventListener("animationstart", (event) => {
    if (crossing(event)) moments.crossed ??= now();
  });
  document.addEventListener("animationend", (event) => {
    if (!crossing(event)) return;
    moments.crossedOut ??= now();
    moments.cardAtTheEnd ??= Boolean(document.querySelector(".voyage-done"));
  });
};
const moments = (page: Page) => page.evaluate(() => (window as unknown as { moments: Moments }).moments);
const until = (page: Page, moment: keyof Moments, timeout = 20_000) =>
  page.waitForFunction((name) => (window as unknown as { moments: Moments }).moments[name] !== undefined, moment, { timeout });
const atLeast = (page: Page, at: number) => page.waitForFunction((at) => performance.now() >= at, at);

// How a crosser's picture moves while it crosses: the name of its animation, and how long one round takes.
// (The same words are in `midCrossing`: a function of this file does not reach the page.)
const moveOf = (art: Element) => `${getComputedStyle(art).animationName} ${getComputedStyle(art).animationDuration}`;

// Where the crosser is at the middle of its crossing: on the screen, and what is under it.
const midCrossing = (page: Page) =>
  page.evaluate(() => {
    const mascot = document.querySelector<HTMLElement>(".flight-mascot");
    if (!mascot) return null;
    const at = mascot.getBoundingClientRect();
    const bubble = mascot.querySelector(".speech") as HTMLElement;
    return {
      way: mascot.dataset.way,
      onScreen: at.left + at.width / 2 > 0 && at.left + at.width / 2 < innerWidth && at.top >= 0 && at.bottom <= innerHeight,
      ...(window as unknown as { underTheCrosser: () => Under }).underTheCrosser(),
      says: bubble.textContent,
      saying: Number(getComputedStyle(bubble).opacity) > 0.5,
      move: (({ animationName, animationDuration }) => `${animationName} ${animationDuration}`)(getComputedStyle(mascot.querySelector(".mascot-art") as Element)),
      // What the crosser at the bottom of the page says on its first walk.
      ownLine: document.querySelector(".strutter .speech")?.textContent,
    };
  });

for (const key of KEYS) {
  test(`${key}: the crosser crosses the flight once and says its line, in front of the globe or on the clouds as they part, and is gone before the card`, async ({
    page,
  }) => {
    test.setTimeout(45_000);
    wearing(key);
    await page.addInitScript(watchTheFlight);
    await page.goto(`/?k=${GUEST_CODE}`);
    await until(page, "crossed");
    const { earth, clouds, crossed } = await moments(page);
    await atLeast(page, (crossed as number) + 1200);
    const mid = await midCrossing(page);
    expect(mid).not.toBeNull();
    // A flier crosses as Earth shows, in front of the globe. A walker crosses in the clouds: it is on them, in front,
    // when they begin to part, and then walks out over the house as they slide apart.
    const began = mid?.way === "air" ? earth : clouds;
    expect(began).toBeDefined();
    expect((crossed as number) - (began as number)).toBeGreaterThanOrEqual(0);
    expect((crossed as number) - (began as number)).toBeLessThan(600);
    expect(mid?.onScreen).toBe(true);
    expect(mid?.mascot).toBe(0);
    if (mid?.way === "air") expect(mid.globe).toBeGreaterThan(0);
    else {
      await until(page, "parting");
      const { parting, underAtParting } = await moments(page);
      expect(crossed as number, "it walks before the clouds part").toBeLessThan(parting as number);
      expect(underAtParting?.mascot, "it is in front of the clouds").toBe(0);
      expect(underAtParting?.clouds, "it is on the clouds").toBeGreaterThan(0);
    }
    expect(mid?.says).toBeTruthy();
    expect(mid?.says).toBe(mid?.ownLine);
    expect(mid?.saying).toBe(true);
    // Once, and over before the card comes.
    await until(page, "crossedOut");
    const after = await moments(page);
    expect(after.cardAtTheEnd).toBe(false);
    expect((after.crossedOut as number) - (after.earth as number)).toBeLessThan(CARD_AFTER_EARTH);
    const gone = await page.locator(".flight-mascot").evaluate((mascot) => {
      const at = mascot.getBoundingClientRect();
      return at.left >= innerWidth || Number(getComputedStyle(mascot).opacity) === 0;
    });
    expect(gone).toBe(true);
    await page.mouse.click(40, 200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Its picture moves by its kind, in the flight and at the bottom of the page: a flier or a glider as it does at the
    // bottom, a walker with its waddle. One that rolls keeps its wheels on the ground, and does not rock.
    const atTheBottom = page.locator(".strutter.go .strutter-turkey");
    await expect(atTheBottom).toBeAttached({ timeout: 6000 });
    const bottom = await atTheBottom.evaluate(moveOf);
    if (rolls(key)) {
      expect(mid?.move, "it does not rock in the flight").toMatch(/^none /);
      expect(bottom, "it does not rock at the bottom").toMatch(/^none /);
    } else if (mid?.way === "air") {
      expect(mid.move).not.toMatch(/^none /);
      expect(bottom).toBe(mid.move);
    } else {
      expect(mid?.move, "it waddles on the clouds").toMatch(/^waddle /);
      expect(bottom, "it waddles at the bottom").toMatch(/^waddle /);
    }
  });
}

const manifest: Record<string, { file: string }> = JSON.parse(readFileSync("../backend/web_build/manifest.json", "utf8"));
const artOf = (occasion: string) => manifest[`src/themes/${occasion}/index.tsx`].file;

test("the card comes at the same moment with the crossing as with the art held back, and art that comes late does not cross", async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  wearing("christmas-santa");
  const flight = async (holdTheArt: boolean) => {
    const context = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
    const page = await context.newPage();
    await page.addInitScript(watchTheFlight);
    let release = () => {};
    const held = new Promise<void>((done) => {
      release = done;
    });
    if (holdTheArt)
      await page.route(`**/static/${artOf("christmas")}`, async (route) => {
        await held;
        await route.continue();
      });
    await page.goto(`/?k=${GUEST_CODE}`, { waitUntil: "commit" });
    await until(page, "earth");
    if (holdTheArt) {
      // The art comes once the way down has begun: too late for the crossing.
      const landed = page.waitForResponse(`**/static/${artOf("christmas")}`);
      release();
      await landed;
      await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", "0 0 256 72");
    }
    await until(page, "card");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const seen = await moments(page);
    expect(await page.locator(".flight-mascot").count()).toBe(holdTheArt ? 0 : 1);
    await context.close();
    return seen;
  };
  const withIt = await flight(false);
  const heldBack = await flight(true);
  expect(withIt.crossed).toBeDefined();
  expect(heldBack.crossed).toBeUndefined();
  for (const one of [withIt, heldBack]) {
    const took = (one.card as number) - (one.earth as number);
    expect(took).toBeGreaterThanOrEqual(CARD_AFTER_EARTH - 50);
    expect(took).toBeLessThan(CARD_AFTER_EARTH + 1000);
  }
});

// The welcome: "Welcome back" for a household that replied in this browser, and "You're in host mode".
// Whether the welcome runs. A page that had its flight also has `landed` on the body.
const arriving = (page: Page) => page.evaluate(() => document.body.classList.contains("arriving"));
const seenTheFlight = () => localStorage.setItem("flight:1", "seen");

// The mascot beside the welcome's words, once they show fully and the mascot and its bubble have popped up: neither its
// art nor its bubble meets the words' box, and both are on the screen. Its waddle has no end, so only the pop-ups count.
async function besideTheWords(page: Page) {
  await expect.poll(() => arriving(page)).toBe(true);
  await expect(page.locator(".welcome-mascot")).toBeVisible();
  await page.waitForFunction(() => {
    const words = document.querySelector(".encore") as Element;
    const mascot = document.querySelector(".welcome-mascot") as Element;
    const popUps = mascot.getAnimations({ subtree: true }).filter((one) => one.effect?.getTiming().iterations !== Infinity);
    return popUps.length > 0 && popUps.every((one) => one.playState === "finished") && Number(getComputedStyle(words).opacity) > 0.95;
  });
  return page.evaluate(() => {
    const words = (document.querySelector(".encore-words") as Element).getBoundingClientRect();
    const parts = [".welcome-mascot svg", ".welcome-mascot .speech"].map((one) => (document.querySelector(one) as Element).getBoundingClientRect());
    const meets = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return {
      title: document.getElementById("encore-title")?.textContent,
      says: document.querySelector(".welcome-mascot .speech")?.textContent,
      overTheWords: parts.some((part) => meets(part, words)),
      onScreen: parts.every((part) => part.left >= 0 && part.right <= innerWidth && part.top >= 0 && part.bottom <= innerHeight),
    };
  });
}

test("a household that comes back sees the mascot beside the welcome's words; it leaves with them, and a tap ends both", async ({ page }) => {
  await page.addInitScript(seenTheFlight);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByText("Can you make it?")).toBeVisible();
  // A new visitor has no welcome, so no mascot.
  await expect(page.locator(".welcome-mascot")).toBeHidden();
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const reply = { coming: true, household: "Birch", headcount: 2, names: "Two of us", dishes: ["rolls"], stamp };
  expect((await page.request.post("/api/reply", { data: reply, headers: await guestHeaders(page) })).status()).toBe(200);

  await page.reload();
  const seen = await besideTheWords(page);
  expect(seen).toMatchObject({ title: "Welcome back", says: "Goble! Goble!", overTheWords: false, onScreen: true });
  await expect.poll(() => arriving(page), { timeout: 6000 }).toBe(false);
  await expect(page.locator(".welcome-mascot")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();

  await page.reload();
  await besideTheWords(page);
  await page.mouse.click(5, 5);
  expect(await arriving(page)).toBe(false);
  await expect(page.locator(".welcome-mascot")).toBeHidden();
});

// Sizes between a phone and a desktop, where the words and the mascot just fit on one row: a tablet held upright, and a
// phone on its side.
const MIDDLE_SIZES = [
  { width: 820, height: 1180 },
  { width: 844, height: 390 },
];

for (const key of KEYS) {
  test(`${key}: the admin gets no flight, and host mode's welcome has the "Thank you" art beside its words, at this size and the middle ones`, async ({
    page,
  }) => {
    test.setTimeout(45_000);
    wearing(key);
    for (const size of [page.viewportSize(), ...MIDDLE_SIZES]) {
      if (size) await page.setViewportSize(size);
      await openAsHost(page);
      await expect(page.locator(".voyage")).toHaveCount(0);
      const seen = await besideTheWords(page);
      expect(seen, `${size?.width}x${size?.height}`).toMatchObject({ title: "You're in host mode", overTheWords: false, onScreen: true });
      expect(seen.says).toBeTruthy();
      await page.mouse.click(5, 5);
      expect(await arriving(page)).toBe(false);
      await expect(page.locator(".welcome-mascot")).toBeHidden();
    }
  });
}

test("the host of one invitation sees the crossing in the first opening, and then a welcome with no mascot: once a visit", async ({ page, baseURL }) => {
  test.setTimeout(45_000);
  const link = await aSecondInvitationAndItsHostLink(baseURL as string);
  await page.addInitScript(watchTheFlight);
  await page.goto(`/${link}`);
  await until(page, "crossed");
  await page.mouse.click(40, 200);
  await expect(page.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await expect.poll(() => arriving(page)).toBe(true);
  await expect(page.locator(".welcome-mascot")).toHaveCount(0);
  // The next visit has no flight, so its welcome greets.
  await page.reload();
  await expect.poll(() => arriving(page)).toBe(true);
  await expect(page.locator(".welcome-mascot")).toBeVisible();
});

test("less motion: no flight, so no crossing, and no welcome, so no mascot", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await page.goto("/?flight=1");
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await expect(page.locator(".voyage, .flight-mascot")).toHaveCount(0);
  await openAsHost(page);
  expect(await arriving(page)).toBe(false);
  await expect(page.locator(".welcome-mascot")).toBeHidden();
  await page.context().close();
});

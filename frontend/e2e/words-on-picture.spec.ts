import { execFileSync } from "node:child_process";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE } from "../playwright.config";
import { worstContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { KEYS } from "./themes";

// The words that lie on the host's picture, not on the card. A host can choose any picture, so each of these words
// must reach 4.5 to 1 at the worst place of its own box, on a nearly white picture and on a nearly black one.

test.beforeEach(aFreshEvent);

const LEAST = 4.5;
// The reveal's line, the darkest words the ground is measured with (styles.css, .words-on-picture).
const DARKEST_WORDS = "rgb(255, 226, 168)";
const PICTURES = { "nearly white": "#fdfdfd", "nearly black": "#030303" };
type Ground = keyof typeof PICTURES;
const GROUNDS = Object.keys(PICTURES) as Ground[];
const NARROWEST = { width: 320, height: 568 };
// As long as the host's box lets a name be: 120 characters.
const LONGEST_NAME = "The Great Big Family Harvest Supper and Pie Night, with Cider and Songs for Everyone at the Long Table, Under the Trees!";

async function anOpenPage(browser: Browser, baseURL: string | undefined, viewport: { width: number; height: number } | null, ground: Ground, flight = false) {
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", ...(viewport ? { viewport } : {}) });
  if (!flight) await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.route("**/api/photo**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="${PICTURES[ground]}"/></svg>`,
    }),
  );
  // The test holds the moment still: a clock it can stop, so that the moment's own timer does not end it.
  await page.clock.install();
  return page;
}

// Hold the moment where its words are fully shown: 40 of the 100 parts of the words' animation, in the reveal and in the arrival.
async function holdTheWords(page: Page, moment: "arriving" | "revealing") {
  await page.waitForFunction((name) => document.body.classList.contains(name), moment);
  await page.clock.pauseAt(Date.now() + 100);
  await page.evaluate(() => {
    for (const one of document.getAnimations()) {
      if (one instanceof CSSAnimation && one.animationName.startsWith("encore")) {
        one.pause();
        one.currentTime = Number(one.effect?.getComputedTiming().duration) * 0.4;
      }
    }
  });
}

async function expectTheWordsReadable(page: Page) {
  await expect(page.locator(".encore")).toHaveCSS("opacity", "1");
  for (const name of ["#encore-title", "#encore-line"]) {
    const words = page.locator(name);
    await expect(words).not.toBeEmpty();
    expect(await worstContrast(words), name).toBeGreaterThanOrEqual(LEAST);
  }
}

async function aHouseholdReplies(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Two of us");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
}

const wearing = (theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}'`], { env: onThisMachine(), stdio: "pipe" });

const named = (name: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set name = '${name}'`], { env: onThisMachine(), stdio: "pipe" });

async function theyComeBack(page: Page) {
  await aHouseholdReplies(page);
  await page.waitForFunction(() => document.body.classList.contains("revealing"));
  await page.mouse.click(5, 5);
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await page.reload();
  await holdTheWords(page, "arriving");
}

async function expectTheFlightsLastWordsReadable(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.locator(".voyage.show-house").waitFor({ state: "attached", timeout: 30_000 });
  await page.clock.pauseAt(Date.now() + 100);
  // The clouds part and the picture comes up, by the styles' own clock. Then only the picture is behind the words.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((one) => one.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY).map((one) => one.finished.catch(() => {}))));
  for (const name of [".voyage-label", ".skip-hint"]) expect(await worstContrast(page.locator(name)), name).toBeGreaterThanOrEqual(LEAST);
}

// A real spark, held at full strength in the middle of these words. Sparks fall at random, so a test cannot wait for one.
const aSparkOn = (words: Locator) =>
  words.evaluate((el) => {
    const box = document.getElementById("encore-fx") as HTMLElement;
    const spark = document.createElement("span");
    spark.className = "spark";
    const { left, top, width, height } = el.getBoundingClientRect();
    const place = box.getBoundingClientRect();
    Object.assign(spark.style, { animation: "none", opacity: "1", left: `${left + width / 2 - place.left}px`, top: `${top + height / 2 - place.top}px` });
    box.append(spark);
  });

// Each falling thing that speaks, held this far through its fall (0 to 1). A fall starts part way, with a negative delay.
const holdTheFalls = (page: Page, part: number) =>
  page.evaluate((through) => {
    for (const one of document.getAnimations()) {
      if (one instanceof CSSAnimation && one.animationName === "drift") {
        const { delay = 0, duration } = one.effect?.getComputedTiming() ?? {};
        const length = Number(duration);
        one.pause();
        one.currentTime = delay + length * (Math.ceil(-delay / length) + through);
      }
    }
  }, part);

for (const ground of GROUNDS) {
  test(`on a ${ground} picture, a reply's reveal can be read`, async ({ browser, baseURL, viewport }) => {
    const page = await anOpenPage(browser, baseURL, viewport, ground);
    await aHouseholdReplies(page);
    await holdTheWords(page, "revealing");
    await expect(page.locator("#encore-title")).toHaveText("See you at Harvest Supper!");
    await expectTheWordsReadable(page);
    await page.context().close();
  });

  test(`on a ${ground} picture, "Welcome back" can be read when a household comes back`, async ({ browser, baseURL, viewport }) => {
    const page = await anOpenPage(browser, baseURL, viewport, ground);
    await theyComeBack(page);
    await expect(page.locator("#encore-title")).toHaveText("Welcome back");
    await expectTheWordsReadable(page);
    await page.context().close();
  });

  for (const key of KEYS) {
    test(`on a ${ground} picture, in ${key}, "You're in host mode" can be read in both looks`, async ({ browser, baseURL, viewport }) => {
      wearing(key);
      const page = await anOpenPage(browser, baseURL, viewport, ground);
      for (const look of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: look });
        await page.goto(`/?host=${HOST_CODE}`);
        await page.getByRole("button", { name: /^Harvest Supper/ }).click();
        await holdTheWords(page, "arriving");
        await expect(page.locator("#encore-title")).toHaveText("You're in host mode");
        await expectTheWordsReadable(page);
        await page.clock.resume();
      }
      await page.context().close();
    });
  }

  test(`on a ${ground} picture, the flight's last words can be read`, async ({ browser, baseURL, viewport }) => {
    const page = await anOpenPage(browser, baseURL, viewport, ground, true);
    await expectTheFlightsLastWordsReadable(page);
    await page.context().close();
  });

  test(`on a ${ground} picture, 320 wide, a reply's reveal with the longest name can be read`, async ({ browser, baseURL }) => {
    named(LONGEST_NAME);
    const page = await anOpenPage(browser, baseURL, NARROWEST, ground);
    await aHouseholdReplies(page);
    await holdTheWords(page, "revealing");
    await expect(page.locator("#encore-title")).toContainText(LONGEST_NAME);
    await expectTheWordsReadable(page);
    await page.context().close();
  });

  test(`on a ${ground} picture, 320 wide, "Welcome back" can be read`, async ({ browser, baseURL }) => {
    const page = await anOpenPage(browser, baseURL, NARROWEST, ground);
    await theyComeBack(page);
    await expect(page.locator("#encore-title")).toHaveText("Welcome back");
    await expectTheWordsReadable(page);
    await page.context().close();
  });

  test(`on a ${ground} picture, 320 wide, the flight's last words can be read`, async ({ browser, baseURL }) => {
    const page = await anOpenPage(browser, baseURL, NARROWEST, ground, true);
    await expectTheFlightsLastWordsReadable(page);
    await page.context().close();
  });
}

test("a spark on the words passes behind their ground", async ({ browser, baseURL, viewport }) => {
  const page = await anOpenPage(browser, baseURL, viewport, "nearly black");
  await aHouseholdReplies(page);
  await holdTheWords(page, "revealing");
  await aSparkOn(page.locator("#encore-title"));
  await aSparkOn(page.locator("#encore-line"));
  await expectTheWordsReadable(page);
  await page.context().close();
});

test("each element with the words' ground is positioned with a z-index of its own, and its words are opaque and light", async ({ browser, baseURL, viewport }) => {
  const page = await anOpenPage(browser, baseURL, viewport, "nearly white", true);
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.locator(".voyage").waitFor({ state: "attached" });
  await expect(page.locator(".encore-words")).toHaveCount(1);
  const elements = await page.locator(".words-on-picture").evaluateAll((all, least) => {
    const part = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    const light = (colour: string) => {
      const [r, g, b, alpha = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number);
      return { alpha, light: 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b) };
    };
    return all.map((el) => {
      const { position, zIndex } = getComputedStyle(el);
      const colours = [el, ...el.querySelectorAll("*")].map((one) => light(getComputedStyle(one).color));
      return { name: el.className, position, zIndex, opaque: colours.every((one) => one.alpha === 1), lightEnough: colours.every((one) => one.light >= light(least).light) };
    });
  }, DARKEST_WORDS);
  for (const { name, position, zIndex, opaque, lightEnough } of elements) {
    expect(position, name).not.toBe("static");
    expect(zIndex, name).not.toBe("auto");
    expect(opaque, `${name}: opaque`).toBe(true);
    expect(lightEnough, `${name}: light enough`).toBe(true);
  }
  await page.context().close();
});

test("what a falling thing says has left the screen when its fall ends", async ({ browser, baseURL, viewport }) => {
  const page = await anOpenPage(browser, baseURL, viewport, "nearly white");
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await holdTheFalls(page, 0.9999);
  const edges = await page.locator(".leaf .speech").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top - innerHeight));
  expect(edges.length).toBeGreaterThan(0);
  // A bubble's shadow reaches this far above it.
  const SHADOW = 10;
  for (const below of edges) expect(below).toBeGreaterThanOrEqual(SHADOW);
  await page.context().close();
});

test("a long event name stays on the words' own ground, line after line", async ({ browser, baseURL, viewport }) => {
  named("The Great Big Family Harvest Supper and Pie Night");
  const page = await anOpenPage(browser, baseURL, viewport, "nearly white");
  await aHouseholdReplies(page);
  await holdTheWords(page, "revealing");
  await expect(page.locator("#encore-title")).toContainText("Pie Night");
  await expectTheWordsReadable(page);
  await page.context().close();
});

for (const key of KEYS) {
  for (const ground of GROUNDS) {
    test(`on a ${ground} picture, in ${key}, what a falling thing says can be read in the dark look, low on the screen`, async ({ browser, baseURL, viewport }) => {
      wearing(key);
      const page = await anOpenPage(browser, baseURL, viewport, ground);
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto(`/?k=${GUEST_CODE}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.addStyleTag({ content: ".page, .strutter, .pumpkin { visibility: hidden } .leaf { left: 40% !important }" });
      // Four parts in five of the way down, where the falling thing itself has faded the most.
      await holdTheFalls(page, 0.8);
      const bubbles = page.locator(".leaf .speech");
      for (let nth = 0; nth < (await bubbles.count()); nth++) {
        const bubble = bubbles.nth(nth);
        // Only this one: another that falls beside it is not behind its words.
        const shown = await bubble.evaluate((el) => {
          const own = el.closest(".leaf");
          for (const leaf of document.querySelectorAll<HTMLElement>(".leaf")) leaf.style.visibility = leaf === own ? "" : "hidden";
          let all = 1;
          for (let at: Element | null = el; at; at = at.parentElement) all *= Number(getComputedStyle(at).opacity);
          return all;
        });
        const says = await bubble.textContent();
        expect(shown, `how strongly "${says}" shows`).toBe(1);
        expect(await worstContrast(bubble), `"${says}"`).toBeGreaterThanOrEqual(LEAST);
      }
      await page.context().close();
    });
  }
}

test("a nearly white map under the flight's credit does not wash it out", async ({ browser, baseURL, viewport }) => {
  const page = await anOpenPage(browser, baseURL, viewport, "nearly white", true);
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.locator(".voyage.show-earth").waitFor({ state: "attached" });
  await page.clock.pauseAt(Date.now() + 100);
  await page.addStyleTag({ content: ".voyage { background: #fdfdfd !important } .stars, .earthmap, .globe { visibility: hidden } .imagery-credit { transition: none !important }" });
  expect(await worstContrast(page.locator(".imagery-credit"))).toBeGreaterThanOrEqual(LEAST);
  await page.context().close();
});

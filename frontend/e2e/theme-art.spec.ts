import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { COUNTS, DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost } from "./open-host";
import { lookButton, pickLook } from "./pick-look";
import { atEachTime, dressedIn, KEYS, nameOf, ONE_KEY_PER_OCCASION, occasionOf, OWN_LOOK, type TimeOfDay } from "./themes";

// A theme's art is a file of its own: the page fetches only the art it shows, and goes on without art it cannot get.

test.beforeEach(aFreshEvent);

const manifest: Record<string, { file: string; name?: string; imports?: string[] }> = JSON.parse(
  readFileSync("../backend/web_build/manifest.json", "utf8"),
);
const main = manifest["src/main.tsx"].file;
const artOf = (occasion: string) => manifest[`src/themes/${occasion}/index.tsx`].file;
// The one chunk that looks may share: the small shapes of src/drawing.tsx. A look that fetches any other shared chunk,
// such as another look's art, fetches a script this test does not expect.
const isDrawing = (key: string) => key.startsWith("_") && manifest[key].name === "drawing";
const sharedOf = (occasion: string) =>
  (manifest[`src/themes/${occasion}/index.tsx`].imports ?? []).filter(isDrawing).map((key) => manifest[key].file);
const SHARED = Object.keys(manifest)
  .filter(isDrawing)
  .map((key) => readFileSync(`../backend/web_build/${manifest[key].file}`, "utf8"));
// Whole words only: the key "easter" is not in "eastern", but it is in "easter-egg".
const LOOK_WORDS = [...new Set([...KEYS, ...KEYS.map(occasionOf)])].map((word) => new RegExp(`(?<!\\w)${word}(?!\\w)`));
const SANTA_BOX = "0 0 256 72";
const TURKEY_BOX = "0 0 64 64";

const wearing = (theme: string, time: TimeOfDay | null = null) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", dressedIn(theme, time)], { env: onThisMachine(), stdio: "pipe" });

const occasion = (page: Page) => page.evaluate(() => document.documentElement.dataset.occasion);
const crosserBox = (page: Page) => page.locator(".strutter-turkey").getAttribute("viewBox");

function assetsAsked(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const at = new URL(request.url()).pathname.indexOf("/static/assets/");
    if (at >= 0) asked.push(new URL(request.url()).pathname.slice(at + "/static/".length));
  });
  return asked;
}

// What the scene held at the moment it first came into the page, whenever that was.
const noteTheFirstScene = (page: Page) =>
  page.addInitScript(() => {
    const look = () => {
      const scene = document.querySelector(".scene");
      if (!scene) return false;
      Object.assign(window, {
        firstScene: {
          box: scene.querySelector(".strutter-turkey")?.getAttribute("viewBox") ?? null,
          corner: scene.querySelector(".pumpkin")?.childElementCount ?? 0,
          occasion: document.documentElement.dataset.occasion,
        },
      });
      return true;
    };
    const watch = new MutationObserver(() => {
      if (look()) watch.disconnect();
    });
    watch.observe(document, { childList: true, subtree: true });
  });
const firstScene = (page: Page) => page.evaluate(() => (window as unknown as { firstScene: unknown }).firstScene);

// When the page asked for the invitation, when the answer came, and when a thing first came into the page, by the
// page's own clock. Each is noted in the page, so a busy test machine moves them together.
const noteMoments = (on: Page | BrowserContext, selector: string) =>
  on.addInitScript((seek) => {
    const moments: Record<string, number> = {};
    Object.assign(window, { moments });
    const ask = window.fetch;
    window.fetch = (...args) => {
      if (String(args[0]) !== "/api/invite") return ask(...args);
      moments.asked = performance.now();
      return ask(...args).then((answer) => {
        moments.answered = performance.now();
        return answer;
      });
    };
    const watch = new MutationObserver(() => {
      if (!document.querySelector(seek)) return;
      moments.seen = performance.now();
      watch.disconnect();
    });
    watch.observe(document, { childList: true, subtree: true });
  }, selector);
const moments = (page: Page) => page.evaluate(() => (window as unknown as { moments: Record<string, number> }).moments);

// A hold on one theme's file: nothing comes until the test lets it.
async function holdArt(page: Page, occasion: string) {
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(`**/static/${artOf(occasion)}`, async (route) => {
    await held;
    await route.continue();
  });
  const landed = () => {
    const answer = page.waitForResponse(`**/static/${artOf(occasion)}`);
    release();
    return answer;
  };
  return { release, landed };
}
// A file that has landed has run by the next moments of the page's own clock.
const settle = (page: Page) => page.evaluate(() => new Promise((done) => setTimeout(done, 200)));

const eventPanel = (page: Page) => page.locator('.hostpanel[aria-label="Event"]');
async function pickTheme(page: Page, key: string) {
  await pickLook(eventPanel(page), nameOf(key));
}
async function openThePicker(page: Page) {
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.locator(".event-rows button", { hasText: "Look" }).click();
}

for (const { key, time, named } of atEachTime(ONE_KEY_PER_OCCASION)) {
  test(`a guest of ${key}${named} fetches the page's code and that theme's art, no other art, and no sound`, async ({ page }) => {
    wearing(key, time);
    const asked = assetsAsked(page);
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (time) await expect(page.locator("html"), "the page draws the event's time of day").toHaveAttribute("data-time-of-day", time);
    await expect(page.locator(".strutter-turkey > *").first()).toBeAttached();
    expect(await page.locator(`link[rel="modulepreload"][href$="${artOf(occasionOf(key))}"]`).count()).toBe(1);
    const scripts = asked.filter((one) => one.endsWith(".js"));
    expect(scripts.toSorted()).toEqual([main, artOf(occasionOf(key)), ...sharedOf(occasionOf(key))].toSorted());
    expect(asked.filter((one) => one.endsWith(".m4a"))).toEqual([]);
    // What this theme's crosser says lives in its own file, not in the code every guest fetches.
    const says = await page.locator(".strutter .speech").textContent();
    expect(says).toBeTruthy();
    expect(readFileSync(`../backend/web_build/${main}`, "utf8")).not.toContain(says);
    // A shared chunk holds shapes only: no look's words and no look's key, so a look's own art still loads only with it.
    for (const text of SHARED) {
      expect(text).not.toContain(says);
      for (const word of LOOK_WORDS) expect(text).not.toMatch(word);
    }
  });
}

test("slow art: the page waits for it, and the first scene is already the right theme's", async ({ page }) => {
  wearing("christmas-santa");
  await noteTheFirstScene(page);
  await page.route(`**/static/${artOf("christmas")}`, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await firstScene(page)).toEqual({ box: SANTA_BOX, corner: expect.any(Number), occasion: "christmas" });
  expect(((await firstScene(page)) as { corner: number }).corner).toBeGreaterThan(0);
});

test("art that is held back does not hold back the card: it comes first, and the art joins it", async ({ page }) => {
  wearing("christmas-santa");
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(`**/static/${artOf("christmas")}`, async (route) => {
    await held;
    await route.continue();
  });
  // Safari holds the page's load event for the art the head asked for, so the test does not wait for that event.
  await noteMoments(page, ".scene");
  await page.goto(`/?k=${GUEST_CODE}`, { waitUntil: "commit" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 8000 });
  expect(await page.locator(".strutter").count()).toBe(0);
  const { asked, seen } = await moments(page);
  expect(seen - asked).toBeGreaterThan(900);
  expect(seen - asked).toBeLessThan(2500);
  expect(await occasion(page)).toBe("christmas");
  release();
  await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", SANTA_BOX);
});

test("a first visit does not wait for art: the flight is over the page from the start, and the art joins under it", async ({ browser, baseURL }) => {
  wearing("christmas-santa");
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
  await noteMoments(context, ".voyage");
  const page = await context.newPage();
  const art = await holdArt(page, "christmas");
  await page.goto(`/?k=${GUEST_CODE}`, { waitUntil: "commit" });
  await expect(page.locator(".voyage")).toBeVisible();
  const { asked, seen } = await moments(page);
  expect(seen - asked).toBeLessThan(600);
  expect(await occasion(page)).toBe("christmas");
  await art.landed();
  await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", SANTA_BOX);
  await context.close();
});

test("a page the server refuses says so at once, with its art still held back, and shows no art when that comes", async ({ page }) => {
  wearing("christmas-santa");
  const art = await holdArt(page, "christmas");
  await page.route("**/api/invite", (route) => route.fulfill({ status: 403, json: { error: "This invitation has closed." } }));
  await noteMoments(page, '[role="alert"]');
  await page.goto(`/?k=${GUEST_CODE}`, { waitUntil: "commit" });
  await expect(page.getByRole("alert")).toHaveText("This invitation has closed.");
  const { answered, seen } = await moments(page);
  expect(seen - answered).toBeLessThan(500);
  await art.landed();
  await settle(page);
  expect(await page.locator(".scene").count()).toBe(0);
  await expect(page.getByRole("alert")).toHaveText("This invitation has closed.");
});

for (const [lost, answer] of [
  ["a lost network", { abort: true }],
  ["a file gone with a new deploy", { status: 404 }],
] as const) {
  test(`a guest whose art fails by ${lost} has the theme's colours and a card that works, with nothing of another theme`, async ({ page }) => {
    wearing("christmas-santa");
    const faults: string[] = [];
    page.on("pageerror", (fault) => faults.push(fault.message));
    await page.route(`${COUNTS}/**`, (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "window.counted = []; window.umami = { track: (name, data) => window.counted.push([name, data]) };",
      }),
    );
    await page.route(`**/static/${artOf("christmas")}`, (route) =>
      "abort" in answer ? route.abort() : route.fulfill({ status: answer.status, contentType: "text/html", body: "gone" }),
    );
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await occasion(page)).toBe("christmas");
    expect(await page.locator(".strutter").count()).toBe(0);

    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Two of us");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    expect(await page.locator(".mini-turkey").count()).toBe(0);
    expect(faults).toEqual([]);
    // The host can see it later: only the theme's occasion goes into the count.
    const counted = await page.evaluate(() => (window as unknown as { counted: [string, unknown][] }).counted);
    expect(counted).toContainEqual(["theme-art-failed", { occasion: "christmas" }]);
  });
}

test("the picker: the page keeps its look while the new art comes, then art and colours change together", async ({ page }) => {
  await openAsHost(page);
  await openThePicker(page);
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  const asked = assetsAsked(page);
  await page.route(`**/static/${artOf("christmas")}`, async (route) => {
    await held;
    await route.continue();
  });
  await pickTheme(page, "christmas-santa");
  await expect.poll(() => asked).toContain(artOf("christmas"));
  expect([await occasion(page), await crosserBox(page)]).toEqual([occasionOf(OWN_LOOK), TURKEY_BOX]);
  await expect(lookButton(eventPanel(page))).toHaveAccessibleName(`Look: ${nameOf("christmas-santa")}`);
  release();
  await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", SANTA_BOX);
  expect(await occasion(page)).toBe("christmas");
  // A theme of an occasion this page already has needs no second fetch.
  const before = asked.length;
  await pickTheme(page, "christmas-angel");
  await expect(page.locator(".strutter-turkey")).not.toHaveAttribute("viewBox", SANTA_BOX);
  expect(asked.length).toBe(before);
});

test("the picker in an old tab: a theme whose file has gone shows its colours and no art, and the panel goes on working", async ({ page }) => {
  const faults: string[] = [];
  page.on("pageerror", (fault) => faults.push(fault.message));
  await openAsHost(page);
  await openThePicker(page);
  await page.route(`**/static/${artOf("halloween")}`, (route) => route.fulfill({ status: 404, contentType: "text/html", body: "gone" }));
  await pickTheme(page, "halloween");
  await expect.poll(() => occasion(page)).toBe("halloween");
  await expect(page.locator(".strutter")).toHaveCount(0);
  await pickTheme(page, OWN_LOOK);
  await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", TURKEY_BOX);
  expect(await occasion(page)).toBe(occasionOf(OWN_LOOK));
  expect(faults).toEqual([]);
});

test("a reload clears a failed fetch: a host whose theme's file failed has the art again", async ({ page }) => {
  await openAsHost(page);
  await openThePicker(page);
  const file = `**/static/${artOf("halloween")}`;
  await page.route(file, (route) => route.fulfill({ status: 404, contentType: "text/html", body: "gone" }));
  await pickTheme(page, "halloween");
  await expect.poll(() => occasion(page)).toBe("halloween");
  await expect(page.locator(".strutter")).toHaveCount(0);
  await page.unroute(file);
  await page.reload();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await expect(page.locator(".strutter-turkey")).toBeAttached();
  expect(await occasion(page)).toBe("halloween");
});

for (const order of [
  ["christmas", "halloween"],
  ["halloween", "christmas"],
]) {
  test(`one theme, then another while the first still loads, with ${order[0]}'s art landing first: the page ends on the second`, async ({ page }) => {
    await openAsHost(page);
    await openThePicker(page);
    const holds = { christmas: await holdArt(page, "christmas"), halloween: await holdArt(page, "halloween") };
    const asked = assetsAsked(page);
    await pickTheme(page, "christmas-santa");
    await expect.poll(() => asked).toContain(artOf("christmas"));
    await pickTheme(page, "halloween");
    await expect.poll(() => asked).toContain(artOf("halloween"));
    const halloween = page.locator(".strutter.flies");
    await holds[order[0] as keyof typeof holds].landed();
    await settle(page);
    // The first theme's art is never worn: until the second's comes, the page keeps the look it had.
    expect(await occasion(page)).toBe(order[0] === "christmas" ? occasionOf(OWN_LOOK) : "halloween");
    await expect(halloween).toHaveCount(order[0] === "christmas" ? 0 : 1);
    await holds[order[1] as keyof typeof holds].landed();
    await settle(page);
    expect(await occasion(page)).toBe("halloween");
    await expect(halloween).toHaveCount(1);
    await expect(lookButton(eventPanel(page))).toHaveAccessibleName("Look: Halloween");
  });
}

test("Save while the new art is still on its way: the theme is saved, the page keeps its look, and the art then joins it", async ({ page }) => {
  await openAsHost(page);
  await openThePicker(page);
  const art = await holdArt(page, "christmas");
  await pickTheme(page, "christmas-santa");
  await page.locator('.hostpanel[aria-label="Event"]').getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  expect([await occasion(page), await crosserBox(page)]).toEqual([occasionOf(OWN_LOOK), TURKEY_BOX]);
  await art.landed();
  await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", SANTA_BOX);
  expect(await occasion(page)).toBe("christmas");
  expect((await (await page.request.get("/api/invite")).json()).event.theme).toBe("christmas-santa");
});

test("Discard while the new art is still on its way: nothing is saved, and the art that lands later changes nothing", async ({ page }) => {
  await openAsHost(page);
  await openThePicker(page);
  const art = await holdArt(page, "christmas");
  const asked = assetsAsked(page);
  await pickTheme(page, "christmas-santa");
  // Discard shows with the host's pick, before the server's answer; until that answer the page has not asked for the art.
  await expect.poll(() => asked, "the art is on its way before Discard").toContain(artOf("christmas"));
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Discard changes" }).click();
  await expect(panel.getByRole("button", { name: "Edit" })).toBeVisible();
  await art.landed();
  await settle(page);
  expect([await occasion(page), await crosserBox(page)]).toEqual([occasionOf(OWN_LOOK), TURKEY_BOX]);
  expect((await (await page.request.get("/api/invite")).json()).event.theme).toBe(OWN_LOOK);
});

test("a reload in a kept draft: the head asks for the draft's art, and the first scene is the draft's", async ({ page }) => {
  await openAsHost(page);
  await openThePicker(page);
  await pickTheme(page, "christmas-santa");
  await expect(page.locator(".strutter-turkey")).toHaveAttribute("viewBox", SANTA_BOX);
  await noteTheFirstScene(page);
  await page.route(`**/static/${artOf("christmas")}`, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  expect(await page.locator(`link[rel="modulepreload"][href$="${artOf("christmas")}"]`).count()).toBeGreaterThan(0);
  expect(await firstScene(page)).toMatchObject({ box: SANTA_BOX, occasion: "christmas" });
});

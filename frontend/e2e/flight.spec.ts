import { type Browser, expect, type Page, test } from "@playwright/test";
import { COUNTS, GUEST_CODE, HOST_CODE, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { openAsHost } from "./open-host";

// The flight: the opening of a first visit (slice 5, part C). These tests ask for motion.

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);

const flight = (page: Page) => page.locator(".voyage");
const place = (page: Page) => page.locator(".voyage-label").textContent();
// The made-up event's own mark: aFreshEvent keeps its id.
const seen = (page: Page) => page.evaluate(() => localStorage.getItem("flight:1"));

// Stand in for the counting tool, as counting.spec.ts does, and give the names of what was counted.
async function counted(page: Page) {
  const names: string[] = [];
  await page.route(`${COUNTS}/**`, async (route) => {
    const request = route.request();
    if (request.url() === `${COUNTS}/script.js`) {
      return route.fulfill({
        contentType: "text/javascript",
        body: `window.umami = { track: (name) => navigator.sendBeacon("${COUNTS}/api/send", JSON.stringify({ name })) };`,
      });
    }
    if (request.url().endsWith("/api/send")) names.push(JSON.parse(request.postData() ?? "{}").name);
    return route.fulfill({ status: 200, body: "ok" });
  });
  return names;
}

async function aNewBrowser(browser: Browser, baseURL: string | undefined, more: Record<string, unknown> = {}) {
  return (await browser.newContext({ baseURL, reducedMotion: "no-preference", ...more })).newPage();
}

test("a first visit opens with the flight, from the stars to the house, then the card; it is counted as watched", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const names = await counted(page);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  const began = Date.now();
  await page.goto(`/?k=${GUEST_CODE}`);
  // It lies over the whole page, and a tap would end it.
  await expect(flight(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip the opening" })).toBeVisible();
  expect(await place(page)).toBe("Somewhere above it all");
  const over = await page.evaluate(() => Boolean(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest(".voyage")));
  expect(over).toBe(true);
  // The three places, in order, as the way down goes on.
  const places = ["Somewhere above it all"];
  while (places.at(-1) !== "Decatur, Alabama" && Date.now() - began < 20_000) {
    const now = await place(page);
    if (now && now !== places.at(-1)) places.push(now);
    await page.waitForTimeout(100);
  }
  expect(places).toEqual(["Somewhere above it all", "Earth", "Decatur, Alabama"]);
  // Something is drawn on the map over the city: the pictures came, and are this site's own.
  const drawn = await page.locator(".earthmap").evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext("2d")?.getImageData(Math.floor(canvas.width / 2) - 20, Math.floor(canvas.height / 2) - 20, 40, 40).data ?? [];
    let lit = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) lit += 1;
    return lit;
  });
  expect(drawn).toBeGreaterThan(1000);
  // Through the clouds to the house, then the flight is over and the card is there.
  await expect(flight(page)).toHaveClass(/in-clouds/, { timeout: 10_000 });
  await expect(flight(page)).toHaveClass(/show-house/, { timeout: 10_000 });
  await expect(flight(page)).toHaveClass(/voyage-done/, { timeout: 10_000 });
  const took = Date.now() - began;
  expect(took).toBeGreaterThan(6500);
  expect(took).toBeLessThan(20_000);
  await expect(flight(page)).toBeHidden();
  await expect(page.getByText("Can you make it?")).toBeVisible();
  expect(await seen(page)).toBe("seen");
  // The card takes taps: the flight is out of the way.
  await page.getByText("Yes", { exact: true }).click();
  await expect(page.getByLabel("Last name")).toBeVisible();
  // Counted once, as watched.
  await expect.poll(() => names.filter((name) => name?.startsWith("flight-"))).toEqual(["flight-watched"]);
  // Every picture was this site's own: eight ground pictures of one size, Earth, and the house. Nothing was
  // asked of anyone else but the counting tool.
  const origin = new URL(page.url()).origin;
  const outside = asked.filter((address) => !address.startsWith(origin) && !address.startsWith(COUNTS) && !address.startsWith("data:"));
  expect(outside).toEqual([]);
  const ground = asked.filter((address) => address.includes("/api/map/")).map((address) => new URL(address).pathname);
  expect(ground.length).toBe(8);
  expect(new Set(ground.map((path) => path.split("/")[3])).size).toBe(1);
  expect(asked.some((address) => address.endsWith("/api/earth.jpg"))).toBe(true);
  expect(errors).toEqual([]);
});

test("a tap skips the flight, counted as skipped; a later visit goes straight to the card", async ({ page }) => {
  const names = await counted(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(flight(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.mouse.click(40, 200);
  await expect(flight(page)).toHaveClass(/voyage-done/);
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await expect.poll(() => names.filter((name) => name?.startsWith("flight-"))).toEqual(["flight-skipped"]);
  // The flight played, so this browser has seen it: the next visit has none.
  expect(await seen(page)).toBe("seen");
  await page.reload();
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await expect(flight(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(names.filter((name) => name?.startsWith("flight-"))).toEqual(["flight-skipped"]);
});

test("the turkey's first walk waits for the flight to end: none behind it, then one, soon", async ({ page }) => {
  // How often the turkey has started a walk on this page: its own movement, not the waddle of its picture.
  await page.addInitScript(() => {
    const seen = window as { walks?: number };
    document.addEventListener("animationstart", (event) => {
      if ((event.target as Element).classList?.contains("strutter")) seen.walks = (seen.walks ?? 0) + 1;
    });
  });
  const walks = () => page.evaluate(() => (window as { walks?: number }).walks ?? 0);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(flight(page)).toBeVisible();
  // Longer than the wait before a first walk: a walk behind the flight would be for no one.
  await page.waitForTimeout(2200);
  expect(await walks()).toBe(0);
  await page.mouse.click(40, 200);
  await expect(flight(page)).toHaveClass(/voyage-done/);
  // One walk follows, long before the next one that the clock brings (26 seconds), and it is not started twice.
  await expect.poll(walks, { timeout: 6_000 }).toBe(1);
  await page.waitForTimeout(2000);
  expect(await walks()).toBe(1);
});

test("the flight is not the card: the pumpkin in the corner is never faded nor sent away while it plays, nor after", async ({ page }) => {
  test.setTimeout(60_000);
  // Each class, filter, and strength the pumpkin has, frame by frame, from the page's first moment.
  await page.addInitScript(() => {
    const seen = window as { corner?: string[] };
    seen.corner = [];
    const look = () => {
      const corner = document.querySelector(".pumpkin");
      if (corner) {
        // Its strength from the end of its entry, which fades it in.
        const entering = corner.getAnimations().some((run) => (run as CSSAnimation).animationName === "settle" && run.playState === "running");
        const now = `${corner.getAttribute("class")} | ${getComputedStyle(corner).filter} | ${entering ? "entry" : getComputedStyle(corner).opacity}`;
        if (!seen.corner?.includes(now)) seen.corner?.push(now);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(flight(page)).toBeVisible();
  await expect(flight(page)).toHaveClass(/voyage-done/, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as { corner?: string[] }).corner)).toEqual(["pumpkin | drop-shadow(rgba(0, 0, 0, 0.35) 0px 8px 10px) | entry", "pumpkin | drop-shadow(rgba(0, 0, 0, 0.35) 0px 8px 10px) | 1"]);
});

test("a tap at once, on the stars, skips the flight too, and the next visit has none", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(flight(page)).toBeVisible();
  // Before the way down began. It is the person's own choice, so the flight does not come back.
  await page.mouse.click(40, 200);
  await expect(flight(page)).toHaveClass(/voyage-done/);
  expect(await seen(page)).toBe("seen");
  await page.reload();
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await expect(flight(page)).toHaveCount(0);
});

test("one opening, never two: when the card's data comes after the flight has ended, the host gets no arrival", async ({ browser, baseURL }) => {
  const host = await aNewBrowser(browser, baseURL);
  await openAsHost(host);
  // A slow line: the card's data takes longer than the flight that the host plays again, and skips.
  await host.route("**/api/invite", async (route) => {
    await new Promise((wait) => setTimeout(wait, 2500));
    await route.continue();
  });
  await host.goto("/?flight=1");
  await expect(flight(host)).toBeVisible();
  await host.mouse.click(40, 200);
  await expect(flight(host)).toHaveClass(/voyage-done/);
  const classes: string[] = [];
  const began = Date.now();
  while (Date.now() - began < 4500) {
    classes.push(await host.evaluate(() => document.body.className));
    await host.waitForTimeout(100);
  }
  await expect(host.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  expect(classes.filter((one) => one.includes("arriving"))).toEqual([]);
  await host.context().close();
});

test("the keyboard ends the flight; Watch the flight again plays it once more, and a refresh does not", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(flight(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Skip the opening" }).focus();
  await page.keyboard.press("Enter");
  await expect(flight(page)).toHaveClass(/voyage-done/);
  // Once it is over, it is not a button to reach.
  await expect(page.getByRole("button", { name: "Skip the opening" })).toHaveCount(0);
  await page.getByRole("button", { name: "Watch the flight again" }).click();
  await expect(flight(page)).toBeVisible();
  await expect(flight(page)).not.toHaveClass(/voyage-done/);
  // The ask is out of the address once the page is open.
  await expect.poll(() => new URL(page.url()).search).toBe("");
  await page.waitForTimeout(1200);
  await page.keyboard.press("Tab");
  await page.mouse.click(40, 200);
  await expect(flight(page)).toHaveClass(/voyage-done/);
  await page.reload();
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await expect(flight(page)).toHaveCount(0);
});

test("the flight's pictures are behind the link; a person who asked for less motion gets no flight", async ({ browser, baseURL }) => {
  const stranger = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  for (const path of ["/api/earth.jpg", "/api/map/m/8.jpg", "/api/map/l/14.jpg"]) expect((await stranger.request.get(path)).status(), path).toBe(403);
  await stranger.context().close();

  const still = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await still.goto(`/?k=${GUEST_CODE}`);
  await expect(still.getByText("Can you make it?")).toBeVisible();
  await expect(flight(still)).toHaveCount(0);
  await expect(still.getByRole("button", { name: "Watch the flight again" })).toBeHidden();
  // Asked for in the address all the same: still none.
  await still.goto("/?flight=1");
  await expect(still.getByText("Can you make it?")).toBeVisible();
  await expect(flight(still)).toHaveCount(0);
  for (const path of ["/api/earth.jpg", "/api/map/s/0.jpg"]) {
    const got = await still.request.get(path);
    expect([got.status(), got.headers()["content-type"], got.headers()["cache-control"]], path).toEqual([200, "image/jpeg", "no-store"]);
  }
  expect((await still.request.get("/api/map/m/1.jpg")).status()).toBe(404);
  await still.context().close();
});

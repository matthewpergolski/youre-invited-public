import { readFileSync } from "node:fs";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent } from "./fresh";
import { openAsHost, openList } from "./open-host";
import { ownSizeOnly } from "./own-size";

// A page with no invitation behind it wears no theme: the host's list and a stranger's locked page, and a page that is
// refused. Run at phone and desktop size, in each engine.

test.beforeEach(aFreshEvent);

const ENVELOPE = "✉️";
const tabOf = (page: Page) =>
  page.evaluate(() => decodeURIComponent((document.querySelector('link[rel="icon"]') as HTMLLinkElement).href).match(/font-size='90'>(.+?)</)?.[1]);

async function wearsNoTheme(page: Page) {
  await expect(page.locator("html")).not.toHaveAttribute("data-occasion", /.*/);
  await expect(page.locator("html")).not.toHaveAttribute("data-event-theme", /.*/);
  expect(await tabOf(page)).toBe(ENVELOPE);
  for (const art of [".scene", ".leaf", ".strutter", ".pumpkin", ".mini-turkey", ".speech", ".voyage"]) await expect(page.locator(art)).toHaveCount(0);
  await expect(page.getByText(/gob+le/i)).toHaveCount(0);
}

// The page's own code, and each theme's art, as the build named them.
const manifest: Record<string, { file: string }> = JSON.parse(readFileSync("../backend/web_build/manifest.json", "utf8"));
const MAIN = `/static/${manifest["src/main.tsx"].file}`;
const ART = Object.entries(manifest)
  .filter(([source]) => /^src\/themes\/[a-z-]+\/index\.tsx$/.test(source))
  .map(([, built]) => `/static/${built.file}`);

// With motion allowed, and no opening seen in this browser: the list's opening would play now, if it had one.
const aFirstVisit = { reducedMotion: "no-preference" } as const;

test("the host's list wears no theme on a first visit: no art, no shower, no flight, and only the page's own files", async ({ browser, baseURL, viewport }) => {
  const context = await browser.newContext({ ...aFirstVisit, baseURL, viewport });
  const page = await context.newPage();
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await openList(page);
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeVisible();
  await wearsNoTheme(page);
  await expect(page.getByRole("button", { name: "Watch the flight again" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Submit feedback" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Matt Pergolski" })).toBeVisible();
  expect(ART.length).toBeGreaterThan(1);
  await expect(page.locator('link[rel="modulepreload"]')).toHaveCount(0);
  expect(asked.filter((path) => /\.(mp3|m4a|ogg|wav)$|^\/api\/(photo|earth|map)/.test(path))).toEqual([]);
  expect(asked.filter((path) => path.endsWith(".js"))).toEqual([MAIN]);
  expect(asked.filter((path) => ART.includes(path))).toEqual([]);
  // The list has no opening, and uses up none of an invitation's.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith("flight")))).toEqual([]);
  await context.close();
});

test("an address that asks for the flight plays none on the list", async ({ browser, baseURL, viewport }) => {
  const context = await browser.newContext({ ...aFirstVisit, baseURL, viewport });
  const page = await context.newPage();
  await openList(page);
  await page.goto("/?flight=1");
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await wearsNoTheme(page);
  await expect(page).toHaveURL(/\/$/);
  await context.close();
});

test("a stranger's locked page wears no theme", async ({ browser, baseURL, viewport }) => {
  const context = await browser.newContext({ ...aFirstVisit, baseURL, viewport });
  const page = await context.newPage();
  const asked: string[] = [];
  page.on("request", (request) => request.url().startsWith("http") && asked.push(new URL(request.url()).pathname));
  const answer = await page.goto("/");
  expect(answer?.status()).toBe(403);
  await expect(page.getByText("Ask the host for yours.")).toBeVisible();
  await wearsNoTheme(page);
  expect(asked).toEqual(["/"]);
  await context.close();
});

for (const look of ["light", "dark"] as const) {
  test(`the list, its feedback form, the locked page, and a refused page can be read in the ${look} look`, async ({ browser, baseURL, viewport }) => {
    const context = await browser.newContext({ ...STILL, baseURL, viewport });
    await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    const page = await context.newPage();
    await openList(page);
    await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeVisible();
    expect(await lowContrast(page)).toEqual([]);
    await page.getByRole("button", { name: "Submit feedback" }).click();
    expect(await lowContrast(page)).toEqual([]);

    // The locked page has no script: it follows the device.
    const stranger = await browser.newContext({ ...STILL, baseURL, viewport, colorScheme: look });
    const locked = await stranger.newPage();
    await locked.goto("/");
    await expect(locked.getByText("Ask the host for yours.")).toBeVisible();
    expect(await lowContrast(locked)).toEqual([]);

    // A guest's page, whose invitation the server then refuses: it leaves its theme.
    const guest = await browser.newContext({ ...STILL, baseURL, viewport });
    await guest.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    const refused = await guest.newPage();
    await refused.route("**/api/invite", (route) => route.fulfill({ status: 403, json: { error: "This invitation opens from its link." } }));
    await refused.goto(`/?k=${GUEST_CODE}`);
    await expect(refused.getByRole("alert")).toHaveText("This invitation opens from its link.");
    await wearsNoTheme(refused);
    expect(await lowContrast(refused)).toEqual([]);

    await stranger.close();
    await guest.close();
    await context.close();
  });
}

// From the lowest button above the card's foot to the first link in the foot, and how tall each is.
const FOOT_CLEARANCE = 24;
const TALL_ENOUGH = 44;
const footOf = (page: Page) =>
  page.evaluate(() => {
    const foot = document.querySelector(".card-foot") as HTMLElement;
    const shown = (el: Element) => el.getBoundingClientRect().height > 0;
    const links = [...foot.querySelectorAll("button")].filter(shown);
    const card = foot.closest(".card") as HTMLElement;
    const above = [...card.querySelectorAll("button, input[type=submit]")].filter((el) => shown(el) && !foot.contains(el));
    return {
      names: links.map((el) => el.textContent),
      tall: links.map((el) => el.getBoundingClientRect().height),
      clear: links[0].getBoundingClientRect().top - Math.max(...above.map((el) => el.getBoundingClientRect().bottom)),
      above: above.map((el) => el.getBoundingClientRect().height),
    };
  });

for (const width of [320, 390]) {
  test.describe(`at ${width} wide, a thumb on a button does not land on a link in the card's foot`, () => {
    const check = async (page: Page, links: string[]) => {
      const foot = await footOf(page);
      expect(foot.names).toEqual(links);
      expect(foot.clear).toBeGreaterThanOrEqual(FOOT_CLEARANCE);
      for (const tall of foot.tall) expect(tall).toBeGreaterThanOrEqual(TALL_ENOUGH);
    };
    const opened = async (browser: Browser, baseURL?: string) => {
      const context = await browser.newContext({ ...aFirstVisit, baseURL, viewport: { width, height: 700 } });
      await context.addInitScript(() => localStorage.setItem("flight", "seen"));
      return { context, page: await context.newPage() };
    };

    test("the host's list: its own buttons are tall enough too", async ({ browser, baseURL }) => {
      ownSizeOnly();
      const { context, page } = await opened(browser, baseURL);
      await openList(page);
      await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeVisible();
      await check(page, ["Submit feedback"]);
      for (const name of ["+ New invitation", "Leave host mode"]) {
        const box = await page.getByRole("button", { name }).boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(TALL_ENOUGH);
      }
      await context.close();
    });

    test("a guest's form", async ({ browser, baseURL }) => {
      ownSizeOnly();
      const { context, page } = await opened(browser, baseURL);
      await page.goto(`/?k=${GUEST_CODE}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
      await check(page, ["Watch the flight again", "Submit feedback"]);
      await context.close();
    });

    test("a host's invitation", async ({ browser, baseURL }) => {
      ownSizeOnly();
      const { context, page } = await opened(browser, baseURL);
      await openAsHost(page);
      // The card comes up in a welcome: measure it once it has arrived.
      await page.waitForFunction(() => !document.body.classList.contains("arriving"));
      // The admin's way to its list is in the host bar, not again in the foot (spec 2026-11-27-small-marks, item 4).
      await check(page, ["Watch the flight again", "Submit feedback"]);
      await context.close();
    });
  });
}

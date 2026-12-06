import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost } from "./open-host";

// Whom an event is for (spec 2026-11-23-who-is-invited): the host picks Families, Friends, or Just one person in the
// Event panel. For one person, the guest is asked no number and no names, and the table is a table for two. For friends,
// the words name each guest. Families read as before.

test.beforeEach(aFreshEvent);
test.afterAll(aFreshEvent);

async function aGuest(browser: Browser, baseURL: string | undefined, viewport: { width: number; height: number } | null,
  motion: { reducedMotion: "reduce" | "no-preference" } = STILL,
) {
  const context = await browser.newContext({ ...motion, baseURL, viewport: viewport ?? { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  return page;
}

// The host's changes to the Event panel's picks, in one draft, saved.
async function pick(page: Page, picks: Record<string, string>) {
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  for (const [row, choice] of Object.entries(picks)) {
    await panel.locator(".event-rows button", { hasText: row }).click();
    await page.getByLabel(row).selectOption({ label: choice });
  }
  await panel.getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
}

const asked = (page: Page) => page.locator("[data-step]").evaluateAll((steps) => steps.map((step) => (step as HTMLElement).dataset.step));
const places = (page: Page) => page.locator(".table-top .plate").evaluateAll((all) => all.map((place) => place.getAttribute("aria-label")));
const help = (page: Page) => page.locator(".table-head .help");
const who = (page: Page) => page.locator("#table-who");
// Every word the page shows, for a check that no word says "family".
const shown = (page: Page) => page.locator("body").innerText();

test("just one person, with no food: a Yes by name alone, the thanks at a table for two, the same after a reload, and a No told maybe another time", async ({
  page,
  browser,
  baseURL,
  viewport,
}) => {
  const errors: string[] = [];
  await openAsHost(page);
  await pick(page, { Food: "No food", "Who's invited": "Just one person" });
  // The host's card: the host's own place at a table for two, and words for one guest.
  await expect(page.getByRole("heading", { name: "Just the two of us" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reply for your guest" })).toBeVisible();

  const guest = await aGuest(browser, baseURL, viewport);
  guest.on("pageerror", (error) => errors.push(error.message));
  await guest.getByText("Yes", { exact: true }).click();
  // The name, and nothing more: no number, no names, no dish.
  expect(await asked(guest)).toEqual(["household"]);
  await guest.getByLabel("Your name").fill("Rowan");
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Thank you" })).toBeVisible();
  const table = guest.locator(".table-top");
  await expect(guest.getByRole("heading", { name: "Just the two of us" })).toBeVisible();
  await expect(help(guest)).toHaveText("Yours glows blue. Tap a place to see who it is.");
  await expect(table).toHaveClass("table-top for-two");
  expect(await places(guest)).toEqual(["Alder. Show who it is.", "Rowan. Show who it is."]);
  await expect(who(guest)).toHaveText("");
  // A small table in the middle of the card, with both places side by side.
  const [board, card] = [await table.boundingBox(), await guest.locator(".thanks").boundingBox()];
  if (!board || !card) throw new Error("no table");
  expect(board.width).toBeLessThanOrEqual(241);
  expect(Math.abs(board.x - card.x - (card.x + card.width - board.x - board.width))).toBeLessThan(3);
  const [host, own] = [await guest.locator(".plate").nth(0).boundingBox(), await guest.locator(".plate").nth(1).boundingBox()];
  expect(Math.abs((host?.y ?? 0) - (own?.y ?? 99))).toBeLessThan(2);
  await guest.locator(".plate").nth(0).click();
  await expect(who(guest)).toHaveText("Alder: your host");
  await guest.locator(".plate").nth(1).click();
  await expect(who(guest)).toHaveText("Rowan: you");
  expect(await shown(guest)).not.toMatch(/famil/i);
  // Back after a reload: one person, at the same table.
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "Just the two of us" })).toBeVisible();
  await expect(guest.locator("#thanks-line")).toHaveText("It's a date! Looking forward to Harvest Supper.");
  expect(await places(guest)).toEqual(["Alder. Show who it is.", "Rowan. Show who it is."]);

  // Another browser says No, with motion, so the words over the house show: no family, no "this year", and no "We'll
  // miss you", a group's words.
  const no = await aGuest(browser, baseURL, viewport, { reducedMotion: "no-preference" });
  await no.getByText("No", { exact: true }).click();
  await no.getByLabel("Your name").fill("Birch");
  await no.getByRole("button", { name: "Reply", exact: true }).click();
  await no.waitForFunction(() => document.body.classList.contains("revealing"));
  await expect(no.locator("#encore-title")).toHaveText("Maybe another time");
  await expect(no.locator("#thanks-line")).toHaveText("We received your reply. Maybe another time.");
  await no.reload();
  await expect(no.locator("#thanks-line")).toHaveText("We have you down as not able to make it. Maybe another time.");
  expect(errors).toEqual([]);
});

test("friends with a dish and a plus-one: each guest by name; then Families brings the family words back", async ({ page, browser, baseURL, viewport }) => {
  const errors: string[] = [];
  await openAsHost(page);
  await pick(page, { "Who's invited": "Friends" });

  const guest = await aGuest(browser, baseURL, viewport);
  guest.on("pageerror", (error) => errors.push(error.message));
  await guest.getByText("Yes", { exact: true }).click();
  await guest.getByLabel("Your name").fill("Rowan");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.getByLabel("How many people, including you?").fill("2");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.getByLabel("Who's coming?").fill("Rowan and Sky");
  await guest.getByRole("button", { name: "Next" }).click();
  await expect(guest.getByText("What are you bringing?")).toBeVisible();
  await guest.locator('#dishes label:has(input[value="salad"])').click();
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "The dinner table so far" })).toBeVisible();
  await expect(help(guest)).toHaveText("Each plate is a dish, with the guest bringing it. Yours glow blue. Tap a dish to see who is coming.");
  await expect(guest.locator(".table-top")).toHaveClass("table-top");
  expect(await places(guest)).toEqual([
    "Roast chicken, Alder. Show who is coming.",
    "Gravy, Alder. Show who is coming.",
    "Salad, Rowan. Show who is coming.",
  ]);
  await guest.locator(".plate.mine").click();
  await expect(who(guest)).toHaveText("Rowan: Rowan and Sky");
  expect(await shown(guest)).not.toMatch(/famil/i);

  await pick(page, { "Who's invited": "Families" });
  await guest.reload();
  await expect(help(guest)).toHaveText("Each plate is a dish, with the family bringing it. Yours glow blue. Tap a dish to see who is coming.");
  expect(await places(guest)).toEqual([
    "Roast chicken, the Alder family. Show who is coming.",
    "Gravy, the Alder family. Show who is coming.",
    "Salad, the Rowan family. Show who is coming.",
  ]);
  expect(errors).toEqual([]);
});

// Each line the walker at the foot of the page says, in order, from the page's start. Put in the page before it loads.
function wordsOfTheWalk() {
  const said: string[] = [];
  (window as unknown as { walkerSaid: string[] }).walkerSaid = said;
  new MutationObserver(() => {
    const now = document.querySelector(".strutter .speech")?.textContent;
    if (now && said.at(-1) !== now) said.push(now);
  }).observe(document, { subtree: true, childList: true, characterData: true });
}
const walkerSaid = (page: Page) => page.evaluate(() => (window as unknown as { walkerSaid: string[] }).walkerSaid);

// The invitation's answer waits until the test lets it go: a slow phone network. Each ask after that goes at once.
async function holdTheInvitation(page: Page) {
  let letGo = () => {};
  const held = new Promise<void>((go) => {
    letGo = go;
  });
  let seen = () => {};
  const asked = new Promise<void>((done) => {
    seen = done;
  });
  await page.route("**/api/invite", async (route) => {
    seen();
    await held;
    await route.continue();
  });
  return { asked, letGo };
}

// The page says whom the invitation is for before the invitation answers (the server writes the gathering into the
// page's root): on a later visit, with no opening flight, the first walk can start before the answer.
for (const who of ["a guest", "the host"] as const) {
  test(`${who}, on a later visit to a get-together for one person, with a slow answer: the walker's first words are Saved you a seat!, never Room for one more!`, async ({
    browser,
    baseURL,
    viewport,
  }) => {
    execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'get-together', gathering = 'one'"], {
      env: onThisMachine(),
      stdio: "pipe",
    });
    const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: viewport ?? { width: 390, height: 844 } });
    await context.addInitScript(() => localStorage.setItem("flight", "seen"));
    await context.addInitScript(wordsOfTheWalk);
    const page = await context.newPage();
    if (who === "the host") await openAsHost(page);
    const invitation = await holdTheInvitation(page);
    await (who === "the host" ? page.reload() : page.goto(`/?k=${GUEST_CODE}`));
    await invitation.asked;
    // The first walk starts while the answer is held.
    await expect(page.locator(".strutter.go")).toBeAttached();
    invitation.letGo();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await expect(page.locator(".strutter .speech")).toHaveText("Saved you a seat!");
    expect(await walkerSaid(page)).toEqual(["Saved you a seat!"]);

    if (who === "the host") {
      // A kept draft for friends still wins over the saved gathering, once host mode has brought it back.
      const panel = page.locator('.hostpanel[aria-label="Event"]');
      await page.getByRole("button", { name: "Event", exact: true }).click();
      await panel.getByRole("button", { name: "Edit" }).click();
      await panel.locator(".event-rows button", { hasText: "Who's invited" }).click();
      await page.getByLabel("Who's invited").selectOption({ label: "Friends" });
      await panel.getByRole("button", { name: "Done" }).click();
      await expect(page.locator(".strutter .speech")).toHaveText("Room for one more!");
      await page.reload();
      await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
      await expect(page.locator(".strutter .speech")).toHaveText("Room for one more!");
    }
    await context.close();
  });
}

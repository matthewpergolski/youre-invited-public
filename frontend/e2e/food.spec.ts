import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost } from "./open-host";

// The food at an event: the host sets it in the Event panel, the table's title follows it, and with No food a guest is
// not asked what it brings, and each household that is coming has a mark on the table.

test.beforeEach(aFreshEvent);
test.afterAll(aFreshEvent);

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });

async function aGuest(browser: Browser, baseURL: string | undefined, viewport: { width: number; height: number } | null) {
  const context = await browser.newContext({ ...STILL, baseURL, viewport: viewport ?? { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  return page;
}

const asked = (page: Page) => page.locator("[data-step]").evaluateAll((steps) => steps.map((step) => (step as HTMLElement).dataset.step));
const places = (page: Page) => page.locator(".table-top .plate").evaluateAll((all) => all.map((place) => place.getAttribute("aria-label")));
const marks = (page: Page) => page.locator(".table-top .plate.mark svg").evaluateAll((all) => all.map((svg) => svg.innerHTML));

// Up to "Who's coming?", filled in. With food, Next goes on to the dishes; with no food, Reply is there.
async function aYes(page: Page, household: string, names: string) {
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill(household);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill(names);
}

async function setFood(page: Page, name: string) {
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.locator(".event-rows button", { hasText: "Food" }).click();
  await page.getByLabel("Food").selectOption({ label: name });
  await panel.getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
}

test("the host sets Brunch, then No food: a guest replies with no dish step, the thanks says who is coming with marks, a reload keeps them, and Dinner brings the dishes back", async ({
  page,
  browser,
  baseURL,
  viewport,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A household that replied with a dish while there was food.
  const birch = await aGuest(browser, baseURL, viewport);
  await aYes(birch, "Birch", "Karl and Ute");
  await birch.getByRole("button", { name: "Next" }).click();
  await birch.locator('#dishes label:has(input[value="salad"])').click();
  await birch.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(birch.getByRole("heading", { name: "The dinner table so far" })).toBeVisible();

  await openAsHost(page);
  await expect(page.getByRole("heading", { name: "The dinner table so far" })).toBeVisible();
  await setFood(page, "Brunch");
  await expect(page.getByRole("heading", { name: "The brunch table so far" })).toBeVisible();
  await setFood(page, "No food");
  await expect(page.getByRole("heading", { name: "Who's coming so far" })).toBeVisible();

  const guest = await aGuest(browser, baseURL, viewport);
  await aYes(guest, "Cedar", "Ann and Tom");
  // No dish step and no note for the cook: the reply goes now.
  expect(await asked(guest)).toEqual(["household", "headcount", "names"]);
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Who's coming so far" })).toBeVisible();
  // The host's place first, then its own, then Birch's: a mark each, and no dish, not the host's and not Birch's kept salad.
  expect(await places(guest)).toEqual([
    "The Alder family. Show who is coming.",
    "The Cedar family. Show who is coming.",
    "The Birch family. Show who is coming.",
  ]);
  const before = await marks(guest);
  expect(new Set(before).size).toBe(3);
  await expect(guest.locator(".table-top .what")).toHaveCount(0);
  // The welcome back after a reload: the same marks, in the same places.
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "Who's coming so far" })).toBeVisible();
  expect(await marks(guest)).toEqual(before);

  // Food back to Dinner: Birch's salad and the host's dishes are back; Cedar, which replied with no food, keeps its mark.
  await setFood(page, "Dinner");
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "The dinner table so far" })).toBeVisible();
  expect(await places(guest)).toEqual([
    "Roast chicken, the Alder family. Show who is coming.",
    "Gravy, the Alder family. Show who is coming.",
    "The Cedar family. Show who is coming.",
    "Salad, the Birch family. Show who is coming.",
  ]);
  expect(errors).toEqual([]);
});

test("the made-up Thanksgiving of the fixture reads as before: Dinner, the dish step, and the dinner table", async ({ page }) => {
  sql("truncate events_reply cascade; delete from events_dish; delete from events_question");
  execFileSync("uv", ["run", "python", "manage.py", "loaddata", "thanksgiving_dinner"], {
    cwd: "../backend",
    env: { ...onThisMachine(), DATABASE_URL: `postgresql:///${DATABASE}` },
    stdio: "pipe",
  });
  // Its link, and dates that stay ahead of the day the test runs: the food is what is checked.
  sql(`update events_event set guest_code = '${GUEST_CODE}', starts_at = '2099-11-27 19:00+00', reply_by = '2099-11-01', last_day = '2099-11-27' where id = 1`);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thanksgiving");
  const invite = await (await page.request.get("/api/invite")).json();
  expect([invite.event.meal, invite.event.gathering]).toEqual(["dinner", "families"]);
  await aYes(page, "Zztest", "Ann");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator("#dishes")).toBeVisible();
  await page.locator("#dishes label:not(.taken)").first().click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "The dinner table so far" })).toBeVisible();
  await expect(page.locator(".table-top .plate.host")).toHaveCount(4);
  await expect(page.locator(".table-top .plate.mark")).toHaveCount(0);
});

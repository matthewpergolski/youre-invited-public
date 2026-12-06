import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";

// A guest's open tab shows the event as it is now: the day the host moved it to, once a reply comes back, and Today
// on the event's day, for a tab left open past midnight (spec 2026-11-25-fresh-card).

test.beforeEach(aFreshEvent);

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });

async function open(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
}

test("a guest who replies in a tab opened before the host moved the day reads the new day on the thanks", async ({ page }) => {
  sql("update events_event set time_zone = 'America/Chicago', starts_at = '2031-10-03 18:00 America/Chicago'");
  await open(page);
  await expect(page.locator(".when")).toContainText("Friday, October 3, 2031, at 6 pm");
  // The host moves the event to the Monday after, while the guest's tab is open.
  sql("update events_event set starts_at = '2031-10-06 18:00 America/Chicago', reply_by = reply_by + 3, last_day = last_day + 3");
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await expect(page.locator(".when")).toContainText("Monday, October 6, 2031, at 6 pm");
});

test("a Yes sent from that old tab gives Google's calendar the new day", async ({ page }) => {
  sql("update events_event set time_zone = 'America/Chicago', starts_at = '2031-10-03 18:00 America/Chicago'");
  await open(page);
  sql("update events_event set starts_at = '2031-10-06 18:00 America/Chicago', reply_by = reply_by + 3, last_day = last_day + 3");
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Ash and Bo");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="salad"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await expect(page.locator(".when")).toContainText("Monday, October 6, 2031, at 6 pm");
  await expect(page.getByRole("link", { name: "Google" })).toHaveAttribute("href", /dates=20311006T/);
});

test("a guest's page left open past midnight says Today on the event's day, not Tomorrow", async ({ page }) => {
  sql("update events_event set time_zone = 'America/Chicago', starts_at = '2031-10-03 18:00 America/Chicago', reply_by = '2031-10-03', last_day = '2031-10-04'");
  // Two minutes before midnight, the evening before the event, in the event's own time zone.
  await page.clock.install({ time: new Date("2031-10-03T04:58:00Z") });
  await open(page);
  await expect(page.locator(".when .countdown")).toHaveText("Tomorrow");
  await page.clock.runFor("03:00");
  await expect(page.locator(".reply-days")).toHaveText("Last day to reply");
  await expect(page.locator(".when .countdown")).toHaveText("Today");
});

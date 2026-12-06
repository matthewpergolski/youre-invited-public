import { expect, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { openAsHost } from "./open-host";

// Leave feedback: guest and host doors, and the Links list.

test.beforeEach(aFreshEvent);

async function openGuest(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
}

async function openHost(page: Page) {
  await openAsHost(page);
}

test("a guest sends a note and sees status; Links lists it for the host", async ({ page, browser, baseURL }) => {
  await openGuest(page);
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await page.getByLabel("Your note").fill("The reply button was hard to find.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent. Thank you." })).toBeVisible();

  const host = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await openHost(host);
  await host.getByRole("button", { name: "Links", exact: true }).click();
  const row = host.locator(".feedback-row").first();
  await expect(row).toContainText("The reply button was hard to find.");
  await expect(row).toContainText("a guest");
  await host.context().close();
});

test("the host sends from the page foot with a panel open and sees that panel on the Links row", async ({ page }) => {
  await openHost(page);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await expect(page.locator(".feedback-foot .feedback-form")).toBeVisible();
  await page.getByLabel("Your note").fill("Menu could use a search.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent. Thank you." })).toBeVisible();

  await page.getByRole("button", { name: "Links", exact: true }).click();
  const row = page.locator(".feedback-row").first();
  await expect(row).toContainText("Menu could use a search.");
  await expect(row).toContainText("host mode");
  await expect(row).toContainText("· menu ·");
});

test("Links lists notes newest first", async ({ page }) => {
  await openHost(page);
  for (const [panel, text] of [
    ["Event", "First note"],
    ["Questions", "Second note"],
  ] as const) {
    await page.getByRole("button", { name: panel, exact: true }).click();
    await page.getByRole("button", { name: "Submit feedback" }).click();
    await page.getByLabel("Your note").fill(text);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sent. Thank you." })).toBeVisible();
  }
  await page.getByRole("button", { name: "Links", exact: true }).click();
  const bodies = await page.locator(".feedback-body").allTextContents();
  expect(bodies).toEqual(["Second note", "First note"]);
});

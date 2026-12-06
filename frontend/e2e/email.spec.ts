import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { GUEST_CODE, MAIL_FOLDER, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { guestHeaders, openAsHost } from "./open-host";

// The email to the host about a reply. The mail server is a stand-in: a folder on this machine that each
// email is written to. Nothing is sent to anyone.

test.beforeEach(aFreshEvent);

// The subject of each email the stand-in took, in order.
const subjects = () =>
  existsSync(MAIL_FOLDER)
    ? readdirSync(MAIL_FOLDER)
        .filter((name) => name.endsWith(".eml"))
        .sort()
        .map((name) => /^Subject: (.*)$/m.exec(readFileSync(join(MAIL_FOLDER, name), "utf8"))?.[1])
    : [];

async function openReplies(page: Page) {
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
}

async function aGuestReplies(browser: Browser, baseURL: string | undefined, reply: Record<string, unknown>) {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...reply, stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await page.context().close();
}
const YES = { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"] };

test("the host turns the email on with a test email, a guest's reply sends one, and off stops it", async ({ page, browser, baseURL }) => {
  await openReplies(page);
  const box = page.getByLabel("Email me when a family replies");
  const note = page.locator(".email-note");
  // The switch is at the foot of Replies, off, with the address mostly hidden.
  await expect(box).not.toBeChecked();
  await expect(page.locator(".email-switch")).toContainText("To h•••@example.com.");
  await expect(page.locator(".email-switch")).not.toContainText("host@example.com");
  // No email for a reply while it is off.
  await aGuestReplies(browser, baseURL, { ...YES, household: "Cedar", dishes: ["rolls"] });
  expect(subjects()).toEqual([]);
  // On: a test email goes first, and then the switch is on.
  await box.click();
  await expect(note).toHaveText("The test email went. The switch is on.");
  await expect(box).toBeChecked();
  expect(subjects()).toEqual(["[local] Test: Harvest Supper: a new reply, coming (4)"]);
  // A guest's reply sends one email. A check's reply (a name that starts with "Zztest") sends none.
  await aGuestReplies(browser, baseURL, YES);
  await aGuestReplies(browser, baseURL, { ...YES, household: "Zztest", dishes: ["dessert"] });
  expect(subjects().slice(1)).toEqual(["[local] Harvest Supper: a new reply, coming (2)"]);
  // The switch stays on after a reload, and "Send a test email" sends one more.
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(box).toBeChecked();
  await page.getByRole("button", { name: "Send a test email" }).click();
  await expect(note).toHaveText("The test email went.");
  expect(subjects().length).toBe(3);
  // Off: at once, and a reply sends none.
  await box.click();
  await expect(box).not.toBeChecked();
  await aGuestReplies(browser, baseURL, { ...YES, household: "Maple", dishes: ["drinks"] });
  expect(subjects().length).toBe(3);
  // The foot of the panel does not make the page wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("a mail server that refuses keeps the switch off and says why; the guest is never told", async ({ page, browser, baseURL }) => {
  mkdirSync(MAIL_FOLDER, { recursive: true });
  writeFileSync(join(MAIL_FOLDER, "refuses"), "");
  await openReplies(page);
  const box = page.getByLabel("Email me when a family replies");
  await box.click();
  await expect(page.locator(".email-note")).toHaveText("The mail server refused the user name or the password. The switch stays off.");
  await expect(box).not.toBeChecked();
  await page.getByRole("button", { name: "Send a test email" }).click();
  await expect(page.locator(".email-note")).toHaveText("The mail server refused the user name or the password.");
  // A guest's reply is saved all the same, with no word of mail.
  await aGuestReplies(browser, baseURL, YES);
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".household-row .household-name")).toHaveText(["Birch"]);
});

test("the help page for the mail settings opens for the host, and not for a guest", async ({ page, browser, baseURL }) => {
  await openReplies(page);
  const help = page.getByRole("link", { name: "How to set up the email" });
  await expect(help).toHaveAttribute("href", "/host/email-setup");
  expect((await page.request.get("/host/email-setup")).status()).toBe(200);
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  expect((await guest.request.get("/host/email-setup")).status()).toBe(403);
  await guest.context().close();
});

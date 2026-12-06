import { readFile } from "node:fs/promises";
import { type Browser, type Page, expect, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { guestHeaders, openAsHost } from "./open-host";

// The reminder picture the host sends: from Links for every guest, and from Replies for one household that is coming.
// A phone shares the picture with its sheet; a computer's browser downloads it and copies the message. The sheet and
// the clipboard are stand-ins that keep what they were given. The tests compare a link as a yes or no, so that a
// failure prints no code.

test.beforeEach(aFreshEvent);

const LINE = "Harvest Supper is almost here! We can't wait to see you.";
const DOWNLOADED = "The picture is downloaded. Send it from your phone or your email.";
const DOWNLOADED_AND_COPIED = "The picture is downloaded, and the message with the link is copied. Paste it with the picture.";

type Sent = { files: { name: string; type: string; size: number; head: string }[]; text?: string };

// `files`: the browser can share a file, as a phone's can. Without, it has no `canShare`, as a computer's may not.
const aBrowser = (page: Page, files: boolean) =>
  page.addInitScript((files) => {
    const sent: unknown[] = [];
    const copied: string[] = [];
    Object.assign(window, { sent, copied });
    Object.defineProperty(Navigator.prototype, "canShare", {
      configurable: true,
      value: files ? (data: ShareData) => Boolean(data.files?.length) : undefined,
    });
    Object.defineProperty(Navigator.prototype, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        const shared = await Promise.all(
          (data.files ?? []).map(async (file) => ({
            name: file.name,
            type: file.type,
            size: file.size,
            head: new TextDecoder().decode((await file.arrayBuffer()).slice(0, 6)),
          })),
        );
        sent.push({ files: shared, ...(data.text === undefined ? {} : { text: data.text }) });
      },
    });
    Object.defineProperty(Navigator.prototype, "clipboard", {
      configurable: true,
      get: () => ({ writeText: async (text: string) => void copied.push(text) }),
    });
  }, files);
const sentToTheSheet = (page: Page) => page.evaluate(() => (window as unknown as { sent: Sent[] }).sent);
const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied: string[] }).copied);
const guestLink = (page: Page) => `${new URL(page.url()).origin}/?k=${GUEST_CODE}`;
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function aGuestReplies(browser: Browser, baseURL: string | undefined, reply: Record<string, unknown>) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...reply, stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await context.close();
}

async function openLinks(page: Page, files: boolean) {
  await aBrowser(page, files);
  await openAsHost(page);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  return page.locator('.hostpanel[aria-label="Links"]');
}

test("Links: Send a reminder shares the moving picture alone, or with the line and the guest link", async ({ page }) => {
  const panel = await openLinks(page, true);
  const send = panel.getByRole("button", { name: "Send a reminder" });
  await expect(send).toHaveAttribute("aria-expanded", "false");
  await send.click();
  await expect(send).toHaveAttribute("aria-expanded", "true");
  const choices = panel.getByRole("group", { name: "The reminder" });
  expect(await noSideScroll(page), "the choices stay in the page's width").toBe(true);
  await choices.getByRole("button", { name: "Picture only" }).click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(1);
  const [alone] = await sentToTheSheet(page);
  expect(alone.text).toBeUndefined();
  expect(alone.files).toHaveLength(1);
  expect(alone.files[0]).toMatchObject({ name: "reminder.gif", type: "image/gif", head: "GIF89a" });
  expect(alone.files[0].size).toBeLessThanOrEqual(1_000_000);
  await expect(choices).toHaveCount(0);

  await send.click();
  await choices.getByRole("button", { name: "Picture and message" }).click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(2);
  const withMessage = (await sentToTheSheet(page))[1];
  expect(withMessage.files.map((file) => file.head)).toEqual(["GIF89a"]);
  expect(withMessage.text === `${LINE} ${guestLink(page)}`, "the message is the line and the guest link").toBe(true);
  await expect(panel.getByRole("status").filter({ hasText: /\S/ })).toHaveCount(0);
});

test("Links: where the browser cannot share a file, the picture downloads, and the message is copied", async ({ page }) => {
  const panel = await openLinks(page, false);
  await panel.getByRole("button", { name: "Send a reminder" }).click();
  const choices = panel.getByRole("group", { name: "The reminder" });
  const [alone] = await Promise.all([page.waitForEvent("download"), choices.getByRole("button", { name: "Picture only" }).click()]);
  await expect(panel.getByRole("status").filter({ hasText: /\S/ })).toHaveText(DOWNLOADED);
  expect(alone.suggestedFilename()).toBe("reminder.gif");
  const bytes = await readFile(await alone.path());
  expect(bytes.subarray(0, 6).toString()).toBe("GIF89a");
  expect(await copied(page)).toEqual([]);

  const [withMessage] = await Promise.all([page.waitForEvent("download"), choices.getByRole("button", { name: "Picture and message" }).click()]);
  expect(withMessage.suggestedFilename()).toBe("reminder.gif");
  await expect(panel.getByRole("status").filter({ hasText: /\S/ })).toHaveText(DOWNLOADED_AND_COPIED);
  const [message] = await copied(page);
  expect(message === `${LINE} ${guestLink(page)}`, "the clipboard has the line and the guest link").toBe(true);
  expect(await sentToTheSheet(page)).toEqual([]);
});

test("Replies: a household that is coming has its own reminder, and one that is not has none", async ({ page, browser, baseURL }) => {
  await aGuestReplies(browser, baseURL, { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"], food_note: "No nuts" });
  await aGuestReplies(browser, baseURL, { coming: false, household: "Rowan" });
  await aBrowser(page, true);
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Replies"]');
  await panel.getByRole("button", { name: "Open all" }).click();
  await expect(panel.getByRole("button", { name: "Send the Rowan family their reminder" })).toHaveCount(0);
  const theirs = panel.getByRole("button", { name: "Send the Birch family their reminder" });
  await expect(theirs).toHaveText("Send their reminder");
  const [asked] = await Promise.all([page.waitForResponse((answer) => answer.url().includes("/api/host/reminder.gif?key=")), theirs.click()]);
  expect([asked.status(), asked.headers()["cache-control"]]).toEqual([200, "private, no-store"]);
  expect(await noSideScroll(page), "the choices stay in the page's width").toBe(true);
  await panel.getByRole("button", { name: "Picture and message, for the Birch family" }).click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(1);
  const [sent] = await sentToTheSheet(page);
  expect(sent.files[0]).toMatchObject({ type: "image/gif", head: "GIF89a" });
  expect(sent.text === `${LINE} ${guestLink(page)}`, "the message is the line and the guest link").toBe(true);
});

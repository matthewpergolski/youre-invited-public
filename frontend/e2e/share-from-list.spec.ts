import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openList } from "./open-host";

// A host shares one invitation's guest link from the list. These tests compare a link as a yes or no, so that a failure prints no code.

test.beforeEach(aFreshEvent);

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });
const share = (page: Page, name = "Harvest Supper") => page.getByRole("button", { name: `Share with guests, ${name}` });
const row = (page: Page, name = "Harvest Supper") => page.getByRole("button", { name: new RegExp(`^${name}`) });
const noSheet = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined }));
const aSheet = (page: Page) =>
  page.addInitScript(() => {
    const sent: ShareData[] = [];
    Object.assign(window, { sent });
    Object.defineProperty(Navigator.prototype, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        sent.push(data);
      },
    });
  });
const sentToTheSheet = (page: Page) => page.evaluate(() => (window as unknown as { sent: ShareData[] }).sent);

async function aGuestOpens(browser: Browser, baseURL: string | undefined, link: string) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(link);
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  await context.close();
  return title;
}

function aSecondInvitation(name: string, change = "") {
  sql(
    `insert into events_event (name, theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, dates_set, guest_code)
     select '${name}', theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, true, 'made-up-second-code' from events_event where id = 1`,
  );
  if (change) sql(`update events_event set ${change} where name = '${name}'`);
}

test("the share sheet gets this invitation's words and its own guest link, and the host stays on the list", async ({ page, browser, baseURL }) => {
  aSecondInvitation("Winter Tea");
  await aSheet(page);
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") posts.push(new URL(request.url()).pathname);
  });
  await openList(page);
  const before = page.url();
  await share(page, "Winter Tea").click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(1);
  const [sent] = await sentToTheSheet(page);
  expect(sent.title).toBe("Winter Tea");
  expect(sent.text?.startsWith("You're invited to Winter Tea")).toBe(true);
  expect(sent.url?.endsWith("?k=made-up-second-code"), "the sheet got the second invitation's link").toBe(true);
  expect(sent.url?.includes("host="), "the sheet got a host link").toBe(false);
  expect(posts).toEqual([]);
  expect(page.url()).toBe(before);
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  expect(await aGuestOpens(browser, baseURL, sent.url ?? "")).toBe("Winter Tea");
  const context = await browser.newContext({ javaScriptEnabled: false });
  const card = await (await (await context.newPage()).goto(`${baseURL}/?k=made-up-second-code`))?.text();
  await context.close();
  expect(card?.includes('property="og:title" content="Winter Tea'), "the shared link has the invitation's card").toBe(true);
});

test("with no share sheet, Share copies the message, says Copied, and the page never shows the link", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome's engine lets a test read the clipboard.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await noSheet(page);
  await openList(page);
  await share(page).click();
  await expect(page.getByRole("listitem").getByRole("status")).toHaveText("Copied. Paste it where you like.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.startsWith("You're invited to Harvest Supper"), "the message's words come first").toBe(true);
  expect(copied.endsWith(`/?k=${GUEST_CODE}`), "the guest link comes last").toBe(true);
  expect((await page.locator("body").innerHTML()).includes(GUEST_CODE), "the page shows the link").toBe(false);
  await expect(row(page)).toBeVisible();
});

test("when no way to send works, the host hears where to go", async ({ page }) => {
  await noSheet(page);
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
  });
  await openList(page);
  await share(page).click();
  await expect(page.getByRole("listitem").getByRole("status")).toHaveText("This browser did not copy the link. Open the invitation, then go to Links.");
});

test("a closed row and a row with no dates have no Share, and the rest still do", async ({ page }) => {
  aSecondInvitation("Winter Tea", "last_day = '2001-01-02', reply_by = '2001-01-01', starts_at = '2001-01-02 12:00+00'");
  await openList(page);
  await page.getByRole("button", { name: "Earlier (1)" }).click();
  await expect(row(page, "Winter Tea")).toContainText("Over");
  await expect(share(page, "Winter Tea")).toHaveCount(0);
  await expect(share(page)).toBeVisible();
  sql("update events_event set dates_set = false where name = 'Winter Tea'");
  await page.reload();
  // A draft is never over: it is under Coming up, so no tap opens Earlier first.
  await expect(page.getByRole("button", { name: /^Earlier/ })).toHaveCount(0);
  await expect(row(page, "Winter Tea")).toContainText("Not shared yet");
  await expect(share(page, "Winter Tea")).toHaveCount(0);
});

test("a new copy has no Share until the host uses its dates in Links", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "+ New invitation" }).click();
  await page.getByRole("button", { name: "Copy Harvest Supper" }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
  sql("update events_event set name = 'Winter Tea' where id <> 1");
  await page.locator(".way-back").getByRole("button", { name: "Your invitations" }).click();
  await expect(row(page, "Winter Tea")).toContainText("Not shared yet");
  await expect(share(page, "Winter Tea")).toHaveCount(0);
  await row(page, "Winter Tea").click();
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await page.getByRole("button", { name: "Use these dates" }).click();
  await expect(page.getByRole("group", { name: /^This invitation/ }).getByRole("group", { name: "Guest link" })).toBeVisible();
  await page.locator(".way-back").getByRole("button", { name: "Your invitations" }).click();
  await expect(share(page, "Winter Tea")).toBeVisible();
});

test("a guest and a stranger get no code from the list", async ({ browser, baseURL }) => {
  for (const link of [`/?k=${GUEST_CODE}`, "/robots.txt"]) {
    const context = await browser.newContext({ ...STILL, baseURL });
    const page = await context.newPage();
    await page.goto(link);
    const answer = await page.request.get("/api/host/invitations");
    expect(answer.status(), link.includes("?k=") ? "a guest" : "a stranger").toBe(403);
    expect((await answer.text()).includes(GUEST_CODE), "a refusal holds the code").toBe(false);
    await context.close();
  }
});

for (const width of [320, 390]) {
  test(`at ${width} pixels wide, each Share sits closer to its own row than to the next row`, async ({ page }) => {
    aSecondInvitation("Winter Tea");
    await page.setViewportSize({ width, height: 800 });
    await openList(page);
    const box = async (control: ReturnType<typeof row>) => {
      const got = await control.boundingBox();
      if (!got) throw new Error("a control is not on the screen");
      return got;
    };
    type Box = Awaited<ReturnType<typeof box>>;
    const apart = (one: Box, other: Box) =>
      Math.hypot(
        Math.max(0, other.x - (one.x + one.width), one.x - (other.x + other.width)),
        Math.max(0, other.y - (one.y + one.height), one.y - (other.y + other.height)),
      );
    await expect(page.locator(".invitation-name")).toHaveCount(2);
    const [first, second] = await page.locator(".invitation-name").allTextContents();
    const firstShare = await box(share(page, first));
    const toOwn = apart(firstShare, await box(row(page, first)));
    const toNext = apart(firstShare, await box(row(page, second)));
    expect(toNext, `Share is ${toOwn}px from its row and ${toNext}px from the next`).toBeGreaterThanOrEqual(3 * toOwn);
  });
}

test("the longest name at the narrowest phone: two sibling controls, 44 pixels high, nothing cut off, and a keyboard is enough", async ({ page, browserName }) => {
  const longest = "W".repeat(120);
  sql(`update events_event set name = '${longest}' where id = 1`);
  await noSheet(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await openList(page);
  const choose = row(page, "W");
  const button = share(page, longest);
  await expect(button).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "the page scrolls sideways").toBe(true);
  for (const control of [choose, button]) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    expect(await control.evaluate((shown) => shown.scrollWidth <= shown.clientWidth), "a control's text is cut off").toBe(true);
  }
  expect(await button.evaluate((shown) => shown.parentElement?.closest("button") === null), "one button inside another").toBe(true);
  expect(await lowContrast(page)).toEqual([]);
  await choose.focus();
  // Safari's Tab passes over buttons unless the person turned that off; Option-Tab reaches them.
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button).toBeFocused();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
});

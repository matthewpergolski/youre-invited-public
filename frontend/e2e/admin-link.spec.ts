import { type Page, expect, test } from "@playwright/test";
import { HOST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent } from "./fresh";
import { openAsHost } from "./open-host";

// The admin link opens every invitation. The admin can now send it from Links, after a question. These tests compare
// a link as a yes or no, so that a failure prints no code.

test.beforeEach(aFreshEvent);

const ASK = "This link opens every invitation, with every guest's reply. Share it?";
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
const share = (page: Page) => page.getByRole("button", { name: "Share the admin link" });
const tab = (page: Page, browserName: string) => page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");

async function openLinks(page: Page) {
  await aSheet(page);
  await openAsHost(page);
  await page.getByRole("button", { name: "Links", exact: true }).click();
}

test("the admin shares the admin link only after the question: Keep it sends nothing, Share it sends the link", async ({ page, browserName }) => {
  await openLinks(page);
  await share(page).focus();
  await page.keyboard.press("Enter");
  const question = page.getByRole("group", { name: ASK });
  await expect(question.getByText(ASK)).toBeFocused();
  await tab(page, browserName);
  await expect(question.getByRole("button", { name: "Share it" })).toBeFocused();
  await tab(page, browserName);
  await expect(question.getByRole("button", { name: "Keep it" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(share(page)).toBeFocused();
  await expect(question).toHaveCount(0);
  expect(await sentToTheSheet(page)).toEqual([]);

  await share(page).click();
  await page.getByRole("button", { name: "Share it" }).click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(1);
  const [sent] = await sentToTheSheet(page);
  expect(sent.url === `${new URL(page.url()).origin}/?host=${HOST_CODE}`, "the sheet got the admin link").toBe(true);
  expect([sent.title, sent.text]).toEqual(["Admin link", "This link opens every invitation, with every guest's reply. Keep it to yourself."]);
  await expect(share(page)).toBeFocused();
});

// While Share asks, the card keeps its Copy, and the question is under it, as wide as it.
test("while Share asks, the admin link's card keeps its Copy, and the question takes the card's width under it", async ({ page }) => {
  await openLinks(page);
  await share(page).click();
  const boxOf = async (shown: ReturnType<Page["getByRole"]>) => {
    const box = await shown.boundingBox();
    if (!box) throw new Error("not shown");
    return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height };
  };
  const card = page.getByRole("group", { name: "Admin link" });
  const copy = await boxOf(card.getByRole("button", { name: "Copy link: this site's admin link" }));
  const question = await boxOf(card.getByRole("group", { name: ASK }));
  expect(question.top).toBeGreaterThanOrEqual(copy.bottom);
  expect([Math.round(question.left - copy.left), Math.round(question.right - copy.right)]).toEqual([0, 0]);
});

test("the admin link's preview is the neutral card, with no invitation's name", async ({ browser, baseURL }) => {
  const fetcher = await browser.newContext({ javaScriptEnabled: false });
  const card = (await (await (await fetcher.newPage()).goto(`/?host=${HOST_CODE}`))?.text()) ?? "";
  await fetcher.close();
  const tagOf = (name: string) => new RegExp(`<meta property="${name}" content="([^"]*)">`).exec(card)?.[1]?.replace(/&#x27;|&#39;/g, "'");
  expect([tagOf("og:title"), tagOf("og:image")]).toEqual(["You're invited", `${baseURL}/preview.png`]);
  expect(card.includes("Harvest Supper"), "the card names an invitation").toBe(false);
});

test("the host of one invitation sees no admin link, and no way to share it", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  const { invitations } = await (await page.request.get("/api/host/invitations")).json();
  const id = invitations.find((row: { name: string }) => row.name === "Harvest Supper").id;
  const { link } = await (await page.request.post("/api/host/host-link", { data: { id } })).json();
  const context = await browser.newContext({ ...STILL, baseURL });
  const host = await context.newPage();
  await host.goto(link);
  await expect(host.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  await host.getByRole("button", { name: "Links", exact: true }).click();
  await expect(host.getByRole("region", { name: "Links" })).toBeVisible();
  await expect(host.getByRole("group", { name: "Admin link" })).toHaveCount(0);
  await expect(share(host)).toHaveCount(0);
  await context.close();
});

for (const look of ["light", "dark"] as const) {
  test(`at 320 pixels wide in the ${look} look, the admin link's Share and its question are 44 pixels high and readable`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: look });
    await page.setViewportSize({ width: 320, height: 640 });
    await openLinks(page);
    const fits = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "the page scrolls sideways").toBe(true);
      expect(await lowContrast(page)).toEqual([]);
    };
    const pressable = async (control: ReturnType<Page["getByRole"]>) => {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
      expect(await control.evaluate((shown) => shown.scrollWidth <= shown.clientWidth), "a control's text is cut off").toBe(true);
    };
    await pressable(share(page));
    await fits();
    await share(page).click();
    await pressable(page.getByRole("button", { name: "Share it" }));
    await pressable(page.getByRole("button", { name: "Keep it" }));
    await fits();
  });
}

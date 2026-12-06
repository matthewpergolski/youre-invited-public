import { expect, test } from "@playwright/test";
import { COUNTS, GUEST_CODE } from "../playwright.config";
import { aFreshEvent } from "./fresh";

test.beforeEach(aFreshEvent);

const tagOf = (html: string, name: string) => new RegExp(`<meta property="${name}" content="([^"]*)">`).exec(html)?.[1];

test("a fetcher that runs no script stays on the card; it names the event and holds no code", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const seen: string[] = [];
  page.on("request", (request) => seen.push(request.url()));
  const answer = await page.goto(`/?k=${GUEST_CODE}`);
  const html = await answer?.text();
  expect(answer?.status()).toBe(200);
  expect(tagOf(html ?? "", "og:title")).toBe("Harvest Supper · Friday, October 3");
  expect(tagOf(html ?? "", "og:image")).toBe(`${baseURL}/preview/thanksgiving.png`);
  expect(html).not.toContain(GUEST_CODE);
  expect(seen).toEqual([`${baseURL}/?k=${GUEST_CODE}`]);
  await expect(page.getByRole("link", { name: "Open your invitation" })).toBeVisible();
  const picture = await context.request.get(`${baseURL}/preview/thanksgiving.png`);
  expect([picture.status(), picture.headers()["content-type"]]).toEqual([200, "image/png"]);
  await context.close();
});

test("the page a guest waits on is the night of the page that follows, on any device", async ({ browser }) => {
  for (const colorScheme of ["dark", "light"] as const) {
    const context = await browser.newContext({ javaScriptEnabled: false, colorScheme });
    const page = await context.newPage();
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.locator("html")).toHaveCSS("background-color", "rgb(7, 8, 12)");
    await context.close();
  }
});

for (const [size, viewport] of [["a phone", { width: 390, height: 844 }], ["a desktop", { width: 1280, height: 800 }]] as const) {
  test(`on ${size}, a person lands on the invitation; the code leaves the address and the history`, async ({ page, baseURL }) => {
    await page.setViewportSize(viewport);
    await page.goto("/robots.txt");
    const before = await page.evaluate(() => history.length);
    const seen: string[] = [];
    page.on("request", (request) => seen.push(request.url()));
    await page.evaluate((code) => {
      location.href = `/?k=${code}`;
    }, GUEST_CODE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(before + 1);
    await page.goBack();
    await expect(page).toHaveURL(`${baseURL}/robots.txt`);
    await page.goForward();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    const addresses = seen.filter((url) => /^https?:/.test(url));
    // The page a guest waits on asks for nothing: the next address is the invitation's.
    expect(addresses.slice(0, 2)).toEqual([`${baseURL}/?k=${GUEST_CODE}`, `${baseURL}/`]);
    // The invitation's one outside address is the site's counting tool, which a site's setting names. No address but the first holds the code.
    expect(addresses.filter((url) => !url.startsWith(`${baseURL}/`) && !url.startsWith(`${COUNTS}/`))).toEqual([]);
    expect(addresses.filter((url) => url.includes(GUEST_CODE))).toEqual([`${baseURL}/?k=${GUEST_CODE}`]);
  });
}

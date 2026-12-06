import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { type Browser, test as base, expect, type Page, type Route } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../../playwright.config";
import { onThisMachine } from "../fresh";
import { maskPrivate, privacyGuard } from "../narrate";
import { hostHeaders, openAsHost, openList } from "../open-host";

// What a bug hunt's tests share: each way in, a look and a theme, answers that come late or fail, and the picture of
// a find. A find's test (`e2e/hunt/<slug>.spec.ts`) imports `test` from here. Its page is masked as a story's is (the
// plain night in place of the photo, no maker's line), and when it fails its picture is taken, unless the screen shows
// what a picture must not (the privacy guard of the recordings).

export const test = base.extend<{ findPicture: undefined }>({
  findPicture: [
    async ({ page }, use, testInfo) => {
      await maskPrivate(page);
      const guard = privacyGuard(page);
      await use(undefined);
      if (testInfo.status === testInfo.expectedStatus || page.isClosed()) return;
      const seen = await guard().catch(() => ["a screen that could not be read"]);
      if (seen.length) writeFileSync(testInfo.outputPath("no-picture.txt"), `No picture: the screen showed ${seen.join(", ")}.\n`);
      else await page.screenshot({ path: testInfo.outputPath("find.png") }).catch(() => {});
    },
    { auto: true },
  ],
});
export { expect };

export const VISITORS = [
  "guest",
  "guest who says yes",
  "admin's list",
  "admin in an invitation",
  "host of one invitation",
  "stranger",
] as const;
export type Visitor = (typeof VISITORS)[number];
export type Look = "light" | "dark";

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });

// Every invitation wears this theme. A theme is a key of e2e/themes.ts.
export const wearing = (theme: string) => sql(`update events_event set theme = '${theme}'`);

// The look is the device's choice, kept in the browser: set it before the page opens.
export const inLook = (page: Page, look: Look) => page.addInitScript((chosen) => localStorage.setItem("look", chosen), look);

export async function openGuest(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

// The host of one invitation, in a browser of their own: the admin asks for that invitation's host link first.
// `before` gets the new page before it opens, so a listener hears its load.
export async function openHostOfOne(
  browser: Browser,
  baseURL: string | undefined,
  look: Look,
  before?: (page: Page) => void,
  invitation = 1,
): Promise<Page> {
  const admin = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await openAsHost(admin);
  const { link } = await (
    await admin.request.post("/api/host/host-link", { data: { id: invitation }, headers: await hostHeaders(admin) })
  ).json();
  await admin.context().close();
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  before?.(page);
  await inLook(page, look);
  await page.goto(link);
  await expect(page.locator(".host-title")).toBeVisible();
  return page;
}

// Opens `page` as this visitor. The host of one invitation is a page of its own: use the one this gives back.
// `before` gets the page that will open, before it opens.
export async function openAs(
  visitor: Visitor,
  page: Page,
  browser: Browser,
  baseURL: string | undefined,
  look: Look,
  before?: (page: Page) => void,
): Promise<Page> {
  if (visitor === "host of one invitation") return openHostOfOne(browser, baseURL, look, before);
  before?.(page);
  await inLook(page, look);
  if (visitor === "guest" || visitor === "guest who says yes") await openGuest(page);
  if (visitor === "guest who says yes") await page.getByText("Yes", { exact: true }).click();
  if (visitor === "admin's list") await openList(page);
  if (visitor === "admin in an invitation") await openAsHost(page);
  if (visitor === "stranger") {
    // The locked page has no script: it follows the device.
    await page.emulateMedia({ colorScheme: look });
    await page.goto("/");
    await expect(page.getByText("Ask the host for yours.")).toBeVisible();
  }
  return page;
}

// Each answer to an address that matches `path` (a glob, as `page.route` takes it) comes this much later.
export const slowAnswers = (page: Page, path: string, late: number) =>
  page.route(path, async (route: Route) => {
    await new Promise((wait) => setTimeout(wait, late));
    await route.continue().catch(() => {});
  });

// Each answer to `path` fails: the server's error, or no answer at all ("offline").
export const failAnswers = (page: Page, path: string, how: number | "offline" = 500) =>
  page.route(path, (route: Route) =>
    how === "offline" ? route.abort("internetdisconnected") : route.fulfill({ status: how, json: { error: "A made-up failure." } }),
  );

// The next answer to `path` waits until the test lets it go: `asked` once the page has asked.
export async function holdAnswer(page: Page, path: string) {
  let letGo = () => {};
  const held = new Promise<void>((go) => {
    letGo = go;
  });
  let seen = () => {};
  const asked = new Promise<void>((done) => {
    seen = done;
  });
  await page.route(
    path,
    async (route: Route) => {
      seen();
      await held;
      await route.continue().catch(() => {});
    },
    { times: 1 },
  );
  return { asked, letGo };
}

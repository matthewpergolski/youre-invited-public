import { execFileSync } from "node:child_process";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, HOST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost, openList } from "./open-host";

// The host link of one invitation: the admin shares it, and the person it goes to sees and changes that invitation
// alone. These tests compare a link as a yes or no, so that a failure prints no code.

test.beforeEach(() => {
  aFreshEvent();
  sql(
    `insert into events_event (name, theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, dates_set, guest_code)
     select 'Winter Tea', 'christmas-santa', starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, true, 'made-up-winter-code' from events_event where id = 1`,
  );
});

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" }).toString();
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
const links = (page: Page) => page.getByRole("button", { name: "Links", exact: true });
const thisSite = (page: Page) => page.getByRole("group", { name: /^This invitation/ });
// A link's card, by its name, and the link it holds: the card shows it masked, and keeps it whole as its value.
const cardIn = (where: Locator | Page, name: string) => where.getByRole("group", { name });
const linkIn = async (card: Locator) => (await card.locator("data").getAttribute("value")) ?? "";
// Each card's main button, as its left edge and width, one line a card: cards that line up give the same line.
const mainPlaces = (where: Locator) =>
  where
    .locator(".link-main:visible")
    .evaluateAll((all) => all.map((one) => [Math.round(one.getBoundingClientRect().left), Math.round(one.getBoundingClientRect().width)].join()));

// The admin shares Winter Tea's host link from its Links panel; the share sheet gets it.
async function shareFromLinks(page: Page): Promise<string> {
  await aSheet(page);
  await openAsHost(page, /^Winter Tea/);
  await links(page).click();
  await page.getByRole("button", { name: "Share the host link" }).click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(1);
  const [sent] = await sentToTheSheet(page);
  return sent.url ?? "";
}

// The person the link went to, in a browser of their own.
async function theHostOf(browser: Browser, baseURL: string | undefined, link: string) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(link);
  return page;
}

test("the admin shares an invitation's host link from Links, and it opens that invitation alone", async ({ page, browser, baseURL }) => {
  const link = await shareFromLinks(page);
  expect(link.includes("?host="), "the sheet got a host link").toBe(true);
  expect(link.endsWith(`?host=${HOST_CODE}`), "the sheet got the admin link").toBe(false);
  const [sent] = await sentToTheSheet(page);
  expect([sent.title, sent.text]).toEqual(["Host link: Winter Tea", "This link opens Winter Tea in host mode, and no other invitation. Keep it to yourself."]);
  expect((await linkIn(cardIn(thisSite(page), "Host link"))) === link, "the host link's card holds the link it shared").toBe(true);
  await expect(cardIn(page.getByRole("group", { name: "Only for you" }), "Admin link")).toBeVisible();
  // The host link card's main button lines up with the guest link's and the admin link's.
  const adminMains = await mainPlaces(page.getByRole("region", { name: "Links" }));
  expect(adminMains).toHaveLength(3);
  expect(new Set(adminMains).size).toBe(1);

  const host = await theHostOf(browser, baseURL, link);
  await expect(host.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  expect(new URL(host.url()).search, "the code stays in the address").toBe("");
  await expect(host.locator(".way-back")).toHaveCount(0);
  await links(host).click();
  // The host of one invitation has no site to tell apart: the part is "Your links".
  expect((await linkIn(cardIn(host.getByRole("group", { name: "Your links" }), "Your host link"))) === link, "the host's own card holds its link").toBe(true);
  // The guest link's and the host link's main buttons line up.
  const hostMains = await mainPlaces(host.getByRole("group", { name: "Your links" }));
  expect(hostMains).toHaveLength(2);
  expect(new Set(hostMains).size).toBe(1);
  await expect(cardIn(host, "Admin link")).toHaveCount(0);
  await expect(host.getByRole("button", { name: "Share the host link" })).toHaveCount(0);
  expect((await host.content()).includes(HOST_CODE), "the page holds the admin's code").toBe(false);
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(host.getByRole("region", { name: "Replies" })).toBeVisible();
  await expect(host.getByRole("checkbox", { name: "Email me when a family replies" })).toHaveCount(0);
  await expect(host.getByRole("button", { name: "Send a test email" })).toHaveCount(0);
  await expect(host.getByRole("link", { name: "How to set up the email" })).toHaveCount(0);
  await host.context().close();
});

test("the server refuses the host of one invitation the list, a choice, a new invitation, and every other invitation", async ({ page, browser, baseURL }) => {
  const host = await theHostOf(browser, baseURL, await shareFromLinks(page));
  await expect(host.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  const own = await (await host.request.get("/api/host")).json();
  const origin = new URL(host.url()).origin;
  const before = sql("select id, name, host_headcount from events_event order by id");
  expect((await host.request.get("/api/host/invitations")).status()).toBe(403);
  for (const [path, data, tab] of [
    ["/api/host/select", { id: 1 }, own.id],
    ["/api/host/deselect", {}, own.id],
    ["/api/host/invitations", { from: "copy", id: own.id }, own.id],
    ["/api/host/host-link/new", { id: own.id }, own.id],
    ["/api/host/email", { on: true }, own.id],
    ["/api/host/email/test", {}, own.id],
    ["/api/host/own", { headcount: 9 }, 1],
  ] as const) {
    const answer = await host.request.post(path, { data, headers: { Origin: origin, "X-Hosting-Event": String(tab) } });
    expect(answer.status(), path).toBe(403);
    expect(await answer.json(), path).toEqual({ error: "This invitation opens from its link." });
  }
  expect(sql("select id, name, host_headcount from events_event order by id")).toBe(before);
  expect((await host.request.get("/host/email-setup")).status()).toBe(403);
  await host.context().close();
});

test("the host of one invitation changes it, and a tab still guards a change", async ({ page, browser, baseURL }) => {
  const host = await theHostOf(browser, baseURL, await shareFromLinks(page));
  const own = await (await host.request.get("/api/host")).json();
  const origin = new URL(host.url()).origin;
  const changed = await host.request.post("/api/host/own", { data: { headcount: 4 }, headers: { Origin: origin, "X-Hosting-Event": String(own.id) } });
  expect(changed.status()).toBe(200);
  expect(sql(`select host_headcount from events_event where id = ${own.id}`)).toContain("4");
  const noTab = await host.request.post("/api/host/own", { data: { headcount: 5 }, headers: { Origin: origin } });
  expect(noTab.status()).toBe(409);
  expect(sql(`select host_headcount from events_event where id = ${own.id}`)).toContain("4");
  await host.context().close();
});

// The opening: these browsers ask for motion. A browser that asks for less gets no opening.
const WINTER_GUEST = "/?k=made-up-winter-code";
// The words over the house last a moment only: each page keeps what they said, and whether the opening was over then.
async function inMotion(browser: Browser, baseURL: string | undefined, viewport: { width: number; height: number } | null) {
  const page = await (await browser.newContext({ baseURL, viewport, reducedMotion: "no-preference" })).newPage();
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    new MutationObserver(() => {
      const words = document.getElementById("encore-title")?.textContent;
      const over = document.querySelector(".voyage")?.classList.contains("voyage-done") ?? true;
      if (words && said.at(-1) !== words) said.push(`${words}${over ? "" : " (under the opening)"}`);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  return page;
}
const theOpening = (page: Page) => page.locator(".voyage");
const welcomes = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);
const marksKept = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith("flight"))
      .map((key) => key.replace(/\d+$/, "<id>"))
      .sort(),
  );

async function opensWithItsOpening(page: Page, link: string) {
  await page.goto(link);
  await expect(theOpening(page), "it opens with its opening").toBeVisible();
  await page.mouse.click(40, 200);
  await expect(theOpening(page)).toHaveClass(/voyage-done/);
}

async function opensInHostModeAfterItsOpening(page: Page, link: string) {
  await opensWithItsOpening(page, link);
  await expect(page.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await expect.poll(() => welcomes(page), "host mode's welcome comes after the opening").toEqual(["You're in host mode"]);
}

async function opensInHostModeWithNoOpening(page: Page, link: string) {
  await page.goto(link);
  await expect(page.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await expect.poll(() => welcomes(page)).toEqual(["You're in host mode"]);
  await expect(theOpening(page), "it has shown its opening before").toHaveCount(0);
}

test("the host of one invitation sees its opening once, then host mode's welcome; the guest's opening is still there for the guest view", async ({ page, browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  const link = await shareFromLinks(page);
  const host = await inMotion(browser, baseURL, viewport);

  await opensInHostModeAfterItsOpening(host, link);
  await opensInHostModeWithNoOpening(host, link);
  await opensInHostModeWithNoOpening(host, "/");

  await links(host).click();
  // The host of one invitation reads no site name and no version: they are the admin's.
  await expect(host.getByRole("group", { name: "Your links" })).toBeVisible();
  await expect(host.locator(".host-version-row")).toHaveCount(0);
  await host.getByRole("button", { name: "See it as a guest" }).click();
  await host.getByRole("button", { name: "Leave host mode" }).click();
  await expect(theOpening(host), "the guest view opens with its opening").toBeVisible();
  await expect(host.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await host.mouse.click(40, 200);
  await expect(theOpening(host)).toHaveClass(/voyage-done/);
  expect(await marksKept(host)).toEqual(["flight-host:<id>", "flight:<id>"]);
  await host.context().close();
});

test("the host of one invitation, in a browser that saw the guest's opening, still sees it once as the host; the admin never sees it", async ({ page, browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  const link = await shareFromLinks(page);
  const host = await inMotion(browser, baseURL, viewport);
  await opensWithItsOpening(host, WINTER_GUEST);
  await expect(host.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");

  await opensInHostModeAfterItsOpening(host, link);
  await opensInHostModeWithNoOpening(host, link);
  await host.context().close();

  const admin = await inMotion(browser, baseURL, viewport);
  await openAsHost(admin, /^Winter Tea/);
  await expect(admin.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await expect.poll(() => welcomes(admin)).toEqual(["You're in host mode"]);
  await expect(theOpening(admin)).toHaveCount(0);
  await admin.reload();
  await expect(admin.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await expect(theOpening(admin)).toHaveCount(0);
  expect(await marksKept(admin)).toEqual([]);
  await admin.context().close();
});

test("the admin keeps the list and every invitation after a host link is shared", async ({ page }) => {
  await shareFromLinks(page);
  await page.locator(".way-back").getByRole("button", { name: "Your invitations" }).click();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  expect((await page.request.get("/host/email-setup")).status()).toBe(200);
});

test("a new host link asks first, then the old one opens nothing, and the new one opens the invitation", async ({ page, browser, baseURL }) => {
  const old = await shareFromLinks(page);
  const before = await theHostOf(browser, baseURL, old);
  await expect(before.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await page.getByRole("button", { name: "Make a new host link" }).click();
  const question = page.getByRole("group", { name: /^Make a new host link\? The old one stops working at once/ });
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Keep the old link" }).click();
  await expect(page.getByRole("button", { name: "Make a new host link" })).toBeFocused();
  await before.reload();
  await expect(before.locator(".host-title")).toHaveText("Host mode · Winter Tea");

  await page.getByRole("button", { name: "Make a new host link" }).click();
  await page.getByRole("button", { name: "Make the new link" }).click();
  await expect(page.getByRole("region", { name: "Links" }).getByRole("status").filter({ hasText: /\S/ })).toHaveText("A new host link is made. The old one no longer opens this invitation.");
  const fresh = await linkIn(cardIn(thisSite(page), "Host link"));
  expect(fresh === old, "the link stayed the same").toBe(false);

  await before.reload();
  await expect(before.getByText("This invitation opens from its link.")).toBeVisible();
  await before.goto(old);
  await expect(before.getByText("This link does not open an invitation now. It may be closed, or part of the link may be missing. Open the link from the host's message again, or ask the host for yours.")).toBeVisible();
  await before.goto(fresh);
  await expect(before.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await before.context().close();
});

test("the list's Share with its host sends that row's own host link, and the link's preview shows that invitation", async ({ page, browser, baseURL }) => {
  await aSheet(page);
  await openList(page);
  await page.getByRole("button", { name: "Share with its host, Winter Tea" }).click();
  await expect.poll(async () => (await sentToTheSheet(page)).length).toBe(1);
  const [sent] = await sentToTheSheet(page);
  expect(sent.url?.includes("?host="), "the sheet got a host link").toBe(true);
  expect(sent.url?.endsWith(`?host=${HOST_CODE}`), "the sheet got the admin link").toBe(false);
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  const fetcher = await browser.newContext({ javaScriptEnabled: false });
  const card = await (await (await fetcher.newPage()).goto(sent.url ?? ""))?.text();
  await fetcher.close();
  expect(card?.includes('property="og:title" content="Winter Tea'), "the host link has the invitation's card").toBe(true);
  expect(card?.includes("/preview/christmas-santa.png"), "the host link has the theme's picture").toBe(true);
  const host = await theHostOf(browser, baseURL, sent.url ?? "");
  await expect(host.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await host.context().close();
});

for (const look of ["light", "dark"] as const) {
  test(`at 320 pixels wide in the ${look} look, the host link's controls are 44 pixels high, readable, and a keyboard is enough`, async ({ page, browserName }) => {
    await page.emulateMedia({ colorScheme: look });
    await page.setViewportSize({ width: 320, height: 640 });
    await shareFromLinks(page);
    const again = page.getByRole("button", { name: "Make a new host link" });
    for (const control of [page.getByRole("button", { name: "Share the host link" }), again]) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "the page scrolls sideways").toBe(true);
    expect(await lowContrast(page)).toEqual([]);
    await page.getByRole("button", { name: "Share the host link" }).focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(page.getByRole("button", { name: "Copy link: this invitation's host link" })).toBeFocused();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(again).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#host-link-ask")).toBeFocused();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(page.getByRole("button", { name: "Make the new link" })).toBeFocused();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await page.keyboard.press("Enter");
    await expect(again).toBeFocused();
    expect(await lowContrast(page)).toEqual([]);
  });
}

test("on a phone, a new host link that fails says so in an alert in sight, beside its button", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the screen's height matters at phone size");
  await shareFromLinks(page);
  await page.route("**/api/host/host-link/new", (route) => route.abort());
  await page.getByRole("button", { name: "Make a new host link" }).click();
  await page.getByRole("button", { name: "Make the new link" }).click();
  const alert = page.getByRole("region", { name: "Links" }).getByRole("alert").filter({ hasText: /\S/ });
  await expect(alert).toHaveText("Something went wrong. Please try again.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Make a new host link" })).toBeFocused();
});

test("on a phone, a Copy at the foot of the window that fails scrolls its alert, under it, into sight", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the screen's height matters at phone size");
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "clipboard", {
      configurable: true,
      get: () => ({
        writeText: async () => {
          throw new DOMException("The clipboard is off.", "NotAllowedError");
        },
      }),
    }),
  );
  await openAsHost(page, /^Winter Tea/);
  await links(page).click();
  const copy = page.getByRole("button", { name: "Copy link: this site's admin link" });
  // The Copy sits at the window's foot, so its note, under it, starts out of sight.
  await copy.evaluate((button) => button.scrollIntoView({ block: "end" }));
  await copy.click();
  const alert = page.getByRole("region", { name: "Links" }).getByRole("alert").filter({ hasText: /\S/ });
  await expect(alert).toHaveText("This browser did not copy it. The link is below: select it, then copy it.");
  await expect(alert).toBeInViewport({ ratio: 1 });
  // The box under it too, to a part of a pixel: a scroll goes by whole pixels.
  await expect(page.getByRole("textbox", { name: "The admin link, to copy by hand" })).toBeInViewport({ ratio: 0.99 });
});

// A screen reader can say nothing of a live region that comes into the accessibility tree already filled. So each note
// line of Links is in the tree, empty, before its words come, and the words go into one of those lines.
test("each note line in Links is in the accessibility tree before its words come, and its words go into that line", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "clipboard", { configurable: true, get: () => ({ writeText: async () => {} }) }),
  );
  await openAsHost(page, /^Winter Tea/);
  await links(page).click();
  const panel = page.getByRole("region", { name: "Links" });
  await expect(panel.getByRole("button", { name: "Copy message" })).toBeVisible();
  // A folded card's lines come into the tree when the fold opens, before any control in it can give them words.
  await panel.getByText("The other site: prod").click();
  for (const role of ["status", "alert"] as const) {
    const lines = await panel.locator(`[role=${role}]`).count();
    expect(lines, `the ${role} lines in the page`).toBeGreaterThan(1);
    await expect(panel.getByRole(role), `the ${role} lines in the accessibility tree`).toHaveCount(lines);
  }
  await panel.locator("[role=status], [role=alert]").evaluateAll((all) => Object.assign(window, { linesBefore: new Set(all) }));
  await panel.getByRole("button", { name: "Copy message" }).click();
  const said = panel.getByRole("status").filter({ hasText: /\S/ });
  await expect(said).toHaveText("Copied. Paste it where you like.");
  expect(await said.evaluate((line) => (window as unknown as { linesBefore: Set<Element> }).linesBefore.has(line)), "a line from before the tap").toBe(true);
});

// Links' buttons and links, as their words and heights.
const heights = (page: Page) =>
  page
    .getByRole("region", { name: "Links" })
    .locator("button:visible, a:visible")
    .evaluateAll((all) => all.map((one) => `${one.textContent}: ${one.getBoundingClientRect().height >= 44 ? "44 or more" : Math.round(one.getBoundingClientRect().height)}`));

test("every button and link in Links is 44 pixels high, at its size and at 320 pixels wide", async ({ page }) => {
  await aSheet(page);
  await openAsHost(page, /^Winter Tea/);
  await links(page).click();
  await page.getByRole("button", { name: "Share the host link" }).click();
  await expect(page.getByRole("button", { name: "Make a new host link" })).toBeVisible();
  for (const width of [0, 320]) {
    if (width) await page.setViewportSize({ width, height: 640 });
    const found = await heights(page);
    expect(found.length).toBeGreaterThan(10);
    expect(found.filter((line) => !line.endsWith("44 or more"))).toEqual([]);
  }
});

// The rows of the ways to send the message: how many on each line, from the top.
const sendLines = (page: Page) =>
  page.locator(".send-ways > *").evaluateAll((all) => {
    const lines = new Map<number, number>();
    for (const one of all) {
      const top = Math.round(one.getBoundingClientRect().top);
      lines.set(top, (lines.get(top) ?? 0) + 1);
    }
    return [...lines.values()];
  });

test("Share, Email, Text, and Copy go on one line where they fit, else two by two, never one alone", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the test sets each width itself");
  await aSheet(page);
  await openAsHost(page, /^Winter Tea/);
  await links(page).click();
  await expect(page.getByRole("button", { name: "Share message" })).toHaveText("Share");
  for (const width of [390, 320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const lines = await sendLines(page);
    if (width === 1280) expect(lines).toEqual([4]);
    else expect(lines.length === 1 || lines.every((count) => count === 2), `${width} px: ${lines.join(" + ")}`).toBe(true);
  }
});

test("a question's words take the focus with no ring after a tap, and with the site's ring from the keyboard", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the ring is the same at each size");
  await shareFromLinks(page);
  const question = page.locator("#host-link-ask");
  const ring = () => question.evaluate((words) => `${getComputedStyle(words).outlineStyle} ${getComputedStyle(words).outlineWidth}`);
  await page.getByRole("button", { name: "Make a new host link" }).click();
  await expect(question).toBeFocused();
  expect(await ring()).toMatch(/^none /);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Make a new host link" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toBeFocused();
  expect(await ring()).toBe("solid 2px");
});

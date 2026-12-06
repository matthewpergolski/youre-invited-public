import { execFileSync } from "node:child_process";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { worstContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost, openList } from "./open-host";
import { anotherInvitation, HARVEST, hostLinkOf, opens, SPRING, WINTER } from "./opened";
import { layoutProblems } from "./page-checks";
import { KEYS } from "./themes";

// The way to Your invitations shows once on a page, as the card's first line, in the same words and look for a guest,
// the host of one, the admin, and the practice page (spec 2026-11-29-one-way-back). A guest and the host of one go to
// this browser's list; the admin goes to the admin's list.

test.beforeEach(aFreshEvent);

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });
const link = (page: Page) => page.locator(".way-back").getByRole("link", { name: "Your invitations", exact: true });
// Every way to the list on the page, a link or a button, wherever it is.
const everyWay = (page: Page) => page.getByRole("link", { name: /Your invitations/ }).or(page.getByRole("button", { name: /Your invitations/ }));
const button = (page: Page) => page.locator(".way-back").getByRole("button", { name: "Your invitations", exact: true });

// Copies of Harvest Supper, each with a made-up guest code, so that the admin's list holds `count` invitations.
function invitationsOnTheList(count: number) {
  sql(
    `insert into events_event (name, theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, dates_set, guest_code)
     select 'Copy ' || n, theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, true, 'made-up-copy-code-' || n
     from events_event, generate_series(2, ${count}) as n where id = 1`,
  );
}

async function hostOfOneWithTwoMore(page: Page, baseURL: string) {
  await anotherInvitation(baseURL, "Winter Tea", "christmas-santa", WINTER);
  await anotherInvitation(baseURL, "Spring Picnic", "easter-spring", SPRING);
  await opens(page, WINTER, "Winter Tea");
  await opens(page, SPRING, "Spring Picnic");
  await page.goto(`/${await hostLinkOf(baseURL, HARVEST)}`);
  await expect(page.locator(".host-title")).toContainText("Harvest Supper");
}

// The one way on the card, wherever it is, and what a person sees of it: its words, where it sits from the card's top
// left corner, its size, and the look of its words. A link or a button: the admin's way has no address.
async function seenWay(page: Page) {
  const card = page.locator("section.card");
  const way = card.getByRole("link", { name: /^Your invitations/ }).or(card.getByRole("button", { name: /^Your invitations/ }));
  await expect(way).toHaveCount(1);
  return way.evaluate((el) => {
    const from = (el.closest("section.card") as HTMLElement).getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const words = [...el.querySelectorAll("*"), el].find((one) => one.childElementCount === 0 && one.textContent?.trim()) ?? el;
    const look = getComputedStyle(el);
    const type = getComputedStyle(words);
    return {
      words: el.textContent?.trim(),
      left: Math.round(box.left - from.left),
      top: Math.round(box.top - from.top),
      width: Math.round(box.width),
      height: Math.round(box.height),
      colour: look.color,
      ground: look.backgroundColor,
      border: look.borderTopWidth,
      font: `${type.fontFamily} ${type.fontSize} ${type.fontWeight} ${type.fontStyle}`,
      letters: `${type.letterSpacing} ${type.textTransform}`,
      line: type.textDecorationLine,
    };
  });
}

test("a guest, the host of one, the admin, and the practice page each find the one way to Your invitations at the same place on the card, in the same words and look", async ({
  page,
  baseURL,
}) => {
  await anotherInvitation(baseURL ?? "", "Winter Tea", "christmas-santa", WINTER);
  await opens(page, WINTER, "Winter Tea");
  await opens(page, GUEST_CODE, "Harvest Supper");
  const guest = await seenWay(page);
  await page.goto(`/${await hostLinkOf(baseURL ?? "", HARVEST)}`);
  await expect(page.locator(".host-title")).toContainText("Harvest Supper");
  expect(await seenWay(page), "the host of one").toEqual(guest);
  await openAsHost(page);
  expect(await seenWay(page), "the admin").toEqual(guest);
  await openList(page);
  // The rows push the Practice link down as they come: it is in its place once "New invitation" is enabled.
  await expect(page.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice Party");
  expect(await seenWay(page), "the practice page").toEqual(guest);
});

test("a guest and the same browser as the host of one each find one link, the card's first line, to this browser's list", async ({ page, baseURL }) => {
  await anotherInvitation(baseURL ?? "", "Winter Tea", "christmas-santa", WINTER);
  await opens(page, WINTER, "Winter Tea");
  await opens(page, GUEST_CODE, "Harvest Supper");
  await expect(link(page)).toBeVisible();
  await expect(everyWay(page)).toHaveCount(1);
  await page.goto(`/${await hostLinkOf(baseURL ?? "", HARVEST)}`);
  await expect(page.locator(".host-title")).toContainText("Harvest Supper");
  await expect(link(page)).toBeVisible();
  await expect(everyWay(page)).toHaveCount(1);
  await expect(page.locator(".hostbar").getByText("Your invitations")).toHaveCount(0);
  await link(page).click();
  await expect(page).toHaveURL(/\/invitations$/);
  await expect(page.locator(".opened-tile .invitation-name")).toHaveText(["Harvest Supper", "Winter Tea"]);
});

test("the host of one with two more invitations goes to the list of all three", async ({ page, baseURL }) => {
  await hostOfOneWithTwoMore(page, baseURL ?? "");
  await link(page).click();
  await expect(page).toHaveURL(/\/invitations$/);
  await expect(page.locator(".opened-tile")).toHaveCount(3);
});

test("the admin always has the way, once, also with one invitation on the list, and it goes to that list", async ({ page }) => {
  await openAsHost(page);
  await expect(button(page)).toBeVisible();
  await expect(everyWay(page)).toHaveCount(1);
  invitationsOnTheList(3);
  await page.reload();
  await button(page).click();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(page.locator(".admin-tile")).toHaveCount(3);
  await expect(page.getByText("Host mode", { exact: true })).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
});

test("when the admin's way fails, refused or offline, the admin sees why under it, and stays", async ({ page, context }) => {
  await openAsHost(page);
  await page.evaluate(() => Object.assign(window, { stayed: true }));
  const why = page.locator(".way-back").getByRole("alert").filter({ hasText: "Your invitations did not open. Check your connection, then try again." });
  await page.route("**/api/host/deselect", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  for (const tap of ["first", "again"]) {
    await button(page).click();
    await expect(why, `${tap} tap`).toBeInViewport();
  }
  await page.unroute("**/api/host/deselect");
  await context.setOffline(true);
  await button(page).click();
  await expect(why).toBeInViewport();
  await context.setOffline(false);
  expect(await page.evaluate(() => "stayed" in window)).toBe(true);
  await expect(page.locator(".host-title")).toContainText("Harvest Supper");
});

test("the admin's way is a button with no address of its own: a middle click opens no tab", async ({ page, context }) => {
  await openAsHost(page);
  await expect(page.getByRole("link", { name: /Your invitations/ })).toHaveCount(0);
  const opened = context.waitForEvent("page", { timeout: 1500 }).catch(() => null);
  await button(page).click({ button: "middle" });
  expect(await opened).toBeNull();
  await expect(page.locator(".host-title")).toContainText("Harvest Supper");
});

for (const who of ["admin", "host of one"] as const) {
  test(`the ${who}'s way keeps a draft of the Event panel, with no leave-page prompt, and it comes back`, async ({ page, baseURL }) => {
    if (who === "admin") await openAsHost(page);
    else await hostOfOneWithTwoMore(page, baseURL ?? "");
    const prompts: string[] = [];
    page.on("dialog", (dialog) => {
      prompts.push(dialog.type());
      dialog.accept();
    });
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    await page.getByRole("button", { name: "Event", exact: true }).click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.getByRole("button", { name: /^Name / }).click();
    const box = panel.getByLabel("Name", { exact: true });
    await box.fill("Autumn Feast");
    await box.blur();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
    await (who === "admin" ? button(page) : link(page)).click();
    if (who === "admin") {
      await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
      await page.getByRole("button", { name: /^Harvest Supper/ }).click();
    } else {
      await expect(page).toHaveURL(/\/invitations$/);
      await page.locator(".opened-tile").filter({ hasText: "Harvest Supper" }).getByRole("button").first().click();
    }
    await expect(page.locator(".host-title")).toContainText("Harvest Supper");
    await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back. They change: Name.");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
    expect(prompts).toEqual([]);
  });
}

test("a guest's card and host mode's keep a sound layout with the way, at 320 pixels and with text at 200%, and the way stays on one line", async ({
  page,
  baseURL,
}) => {
  await anotherInvitation(baseURL ?? "", "Winter Tea", "christmas-santa", WINTER);
  await opens(page, WINTER, "Winter Tea");
  await opens(page, GUEST_CODE, "Harvest Supper");
  expect(await layoutProblems(page), "a guest").toEqual([]);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%"));
  expect(await lines(link(page).getByText("Your invitations")), "a guest").toBe(1);
  await page.goto(`/${await hostLinkOf(baseURL ?? "", HARVEST)}`);
  await expect(page.locator(".host-title")).toContainText("Harvest Supper");
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  expect(await layoutProblems(page), "the host of one").toEqual([]);
});

async function lines(text: Locator) {
  return text.evaluate((el) => {
    const words = document.createRange();
    words.selectNodeContents(el);
    return new Set([...words.getClientRects()].map((box) => Math.round(box.top))).size;
  });
}

// Each look in turn on Harvest Supper, light or dark: the lowest contrast of each way on the screen, below 4.5 to 1.
async function faintWays(browser: Browser, baseURL: string | undefined, look: "light" | "dark", open: (page: Page) => Promise<void>, ways: (page: Page) => Locator[]) {
  const context = await browser.newContext({ ...STILL, baseURL });
  await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
  const page = await context.newPage();
  await open(page);
  const low: string[] = [];
  for (const key of KEYS) {
    sql(`update events_event set theme = '${key}' where id = 1`);
    await page.reload();
    for (const way of ways(page)) {
      await expect(way).toBeVisible();
      await way.scrollIntoViewIfNeeded();
      await page.evaluate(() => Promise.all(document.getAnimations().map((one) => (one.effect?.getComputedTiming().iterations === Number.POSITIVE_INFINITY ? null : one.finished.catch(() => {})))));
      const ratio = await worstContrast(way);
      if (ratio < 4.5) low.push(`${ratio.toFixed(2)} ${key} ${await way.evaluate((el) => el.className || el.parentElement?.className)}`);
    }
  }
  await context.close();
  return low;
}

for (const look of ["light", "dark"] as const) {
  test(`the way can be read in every look, in the ${look} look, as a guest and in host mode`, async ({ browser, baseURL }) => {
    test.slow();
    await anotherInvitation(baseURL ?? "", "Winter Tea", "christmas-santa", WINTER);
    const asGuest = async (page: Page) => {
      await opens(page, WINTER, "Winter Tea");
      await opens(page, GUEST_CODE, "Harvest Supper");
    };
    expect(await faintWays(browser, baseURL, look, asGuest, (page) => [link(page)])).toEqual([]);
    expect(await faintWays(browser, baseURL, look, (page) => openAsHost(page), (page) => [button(page)])).toEqual([]);
  });
}

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, expect, type Locator, type Page, test, type ViewportSize } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE, MAIL_FOLDER, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { taken } from "./mail-folder";
import { openList } from "./open-host";
import { pageChecks } from "./page-checks";

// The admin hides an invitation from the list, brings it back, and deletes a hidden one for good by its typed name
// (spec 2026-11-24-hide-and-delete). A guest and the host of the invitation, each in a browser of their own, see what
// a hide and a delete do to their links. Made-up data only, and no email leaves this machine (the mail folder).

test.beforeEach(aFreshEvent);

const CLOSED = "Harvest Supper is no longer open. Ask the host if you have a question.";
const OPENS_NOTHING = "This link does not open an invitation now. It may be closed, or part of the link may be missing. Open the link from the host's message again, or ask the host for yours.";
const HIDDEN_SAYS = "Harvest Supper is hidden. Guests and its host link cannot open it now.";

const sql = (command: string) => execFileSync("psql", ["--quiet", "--tuples-only", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" }).toString().trim();
const said = (page: Page) => page.getByRole("status").filter({ hasText: /hidden\.|is back\.|is deleted\./ });

// A guest who replied No, in a browser of their own.
async function aGuestWhoReplied(browser: Browser, baseURL: string | undefined, viewport: ViewportSize | null) {
  const page = await (await browser.newContext({ ...STILL, baseURL, viewport })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  return page;
}

// The invitation's own host, by the link the admin shares, in a browser of their own.
async function itsHost(browser: Browser, baseURL: string | undefined, viewport: ViewportSize | null) {
  const page = await (await browser.newContext({ ...STILL, baseURL, viewport })).newPage();
  await page.goto(`/?host=${HOST_CODE}`);
  const shared = await page.request.post("/api/host/host-link", { data: { id: 1 }, headers: { Origin: new URL(page.url()).origin } });
  const link = new URL((await shared.json()).link);
  await page.context().clearCookies();
  await page.goto(link.pathname + link.search);
  await expect(page.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  return page;
}

async function hideHarvest(page: Page) {
  await page.getByRole("button", { name: "Hide Harvest Supper" }).click();
  await expect(said(page)).toHaveText(`${HIDDEN_SAYS} Undo`);
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toHaveCount(0);
}

async function openDelete(page: Page) {
  const toggle = page.getByRole("button", { name: "Hidden (1)" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Delete Harvest Supper for good" }).click();
  const group = page.getByRole("group", { name: "Delete Harvest Supper for good" });
  await expect(group).toBeVisible();
  // One "Delete for good" at a time: the row's first one is gone while the group asks.
  await expect(page.getByRole("button", { name: "Delete Harvest Supper for good" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Delete/ })).toHaveText(["Delete for good"]);
  return group;
}

// Whether the button's ground is the look's colour of what is refused: the colour of a danger.
const onDanger = (button: Locator) =>
  button.evaluate((one) => {
    const probe = document.createElement("i");
    probe.style.color = "var(--bad)";
    one.append(probe);
    const bad = getComputedStyle(probe).color;
    probe.remove();
    return getComputedStyle(one).backgroundColor === bad;
  });

test("a hide closes the guest's link and the host's at once, and Undo opens both again", async ({ page, browser, baseURL, viewport }) => {
  const guest = await aGuestWhoReplied(browser, baseURL, viewport);
  const host = await itsHost(browser, baseURL, viewport);
  const checks = pageChecks(page);
  await openList(page);
  await hideHarvest(page);
  expect(await checks.problems({ rings: false })).toEqual([]);

  for (const closed of [guest, host]) {
    const answer = await closed.reload();
    expect(answer?.status()).toBe(410);
    await expect(closed.getByText(CLOSED)).toBeVisible();
  }

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(said(page)).toHaveText("Harvest Supper is back.");
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeFocused();
  await guest.reload();
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await host.reload();
  await expect(host.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  await guest.context().close();
  await host.context().close();
});

test("Bring back from Hidden shows the tile again", async ({ page }) => {
  await openList(page);
  await hideHarvest(page);
  const toggle = page.getByRole("button", { name: "Hidden (1)" });
  await toggle.click();
  await expect(page.getByRole("listitem").filter({ hasText: "Hidden" }).filter({ hasText: "No replies" })).toBeVisible();
  await page.getByRole("button", { name: "Bring back Harvest Supper" }).click();
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeFocused();
  await expect(toggle).toHaveCount(0);
});

test("a delete from Hidden takes the typed name, says why when it is refused, and after it the guest's link opens nothing", async ({ page, browser, baseURL, viewport }) => {
  const guest = await aGuestWhoReplied(browser, baseURL, viewport);
  const checks = pageChecks(page);
  await openList(page);
  await hideHarvest(page);
  const group = await openDelete(page);
  await expect(group).toContainText("This deletes Harvest Supper and its 1 reply. Its guest link and host link stop working. This cannot be undone.");
  await expect(group).toContainText("First, the site emails you a copy: the replies as a spreadsheet file, and the picture.");
  const box = group.getByRole("textbox", { name: "Type Harvest Supper to confirm" });
  await expect(box).toBeFocused();
  expect(await box.evaluate((input) => Number.parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
  const go = group.getByRole("button", { name: "Delete for good" });
  await box.fill("Harvest");
  await expect(go).toBeDisabled();
  expect(await onDanger(go)).toBe(false);
  await box.fill(" harvest supper ");
  await expect(go).toBeEnabled();
  expect(await onDanger(go)).toBe(true);
  expect(await checks.problems({ rings: false })).toEqual([]);

  // The mail server refuses: the copy did not go, and nothing is deleted.
  mkdirSync(MAIL_FOLDER, { recursive: true });
  writeFileSync(join(MAIL_FOLDER, "refuses"), "");
  await go.click();
  await expect(group.getByRole("alert")).toHaveText("The copy did not go. Nothing was deleted. Try again later.");
  // The pressed button was off while the delete ran: the focus goes back to the box, not to the top of the page.
  await expect(box).toBeFocused();
  rmSync(join(MAIL_FOLDER, "refuses"));
  expect(sql("select count(*) from events_event where id = 1")).toBe("1");

  // Another tab of the admin's brings it back: this tab's delete is refused, and the row stays.
  await page.request.post("/api/host/invitations/show", { data: { id: 1 }, headers: { Origin: new URL(page.url()).origin } });
  await go.click();
  await expect(group.getByRole("alert")).toHaveText("Hide it first. Then delete it from Hidden.");
  await page.request.post("/api/host/invitations/hide", { data: { id: 1 }, headers: { Origin: new URL(page.url()).origin } });

  await go.click();
  await expect(said(page)).toHaveText("Harvest Supper is deleted. The copy went to your email.");
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeFocused();
  await expect(page.getByRole("button", { name: /^Hidden/ })).toHaveCount(0);
  expect(sql("select count(*) from events_event where id = 1")).toBe("0");
  expect(sql("select count(*) from events_reply where event_id = 1")).toBe("0");
  const copies = taken();
  expect(copies.map((one) => [one.to, one.subject.replace(/^\[\w+\] /, "")])).toEqual([["host@example.com", "The copy of Harvest Supper, before its delete"]]);

  const byLink = await (await browser.newContext({ ...STILL, baseURL, viewport })).newPage();
  expect((await byLink.goto(`/?k=${GUEST_CODE}`))?.status()).toBe(403);
  await expect(byLink.getByText(OPENS_NOTHING)).toBeVisible();
  expect((await guest.reload())?.status()).toBe(403);
  await expect(guest.getByText("This invitation opens from its link. Open the host's message and tap the link again. If it still does not open, ask the host for yours.")).toBeVisible();
  await byLink.context().close();
  await guest.context().close();
});

test("after the last invitation is deleted, the admin link still opens the empty list in a new browser, where a new invitation starts", async ({ page, browser, baseURL, viewport }) => {
  await openList(page);
  await hideHarvest(page);
  const group = await openDelete(page);
  await group.getByRole("textbox").fill("Harvest Supper");
  await group.getByRole("button", { name: "Delete for good" }).click();
  await expect(said(page)).toHaveText("Harvest Supper is deleted.");
  expect(sql("select count(*) from events_event")).toBe("0");

  const fresh = await (await browser.newContext({ ...STILL, baseURL, viewport })).newPage();
  await openList(fresh);
  await expect(fresh.locator(".admin-tiles li")).toHaveCount(0);
  await expect(fresh.getByRole("button", { name: /^Hidden/ })).toHaveCount(0);
  await fresh.getByRole("button", { name: "+ New invitation" }).click();
  await fresh.getByRole("button", { name: "No menu, for any occasion" }).click();
  await expect(fresh.getByText("Host mode", { exact: true })).toBeVisible();
  expect(sql("select count(*) from events_event")).toBe("1");
  await fresh.context().close();
});

for (const look of ["light", "dark"] as const) {
  test(`the hidden list, the delete group, the closed page, and the page of a link that opens nothing can be read in the ${look} look`, async ({ browser, baseURL, viewport }) => {
    sql("insert into events_reply (event_id, household, household_key, coming, headcount, names, other, other_detail, food_note, created_at, updated_at) values (1, 'Rowan', 'rowan', false, 0, '', false, '', '', now(), now())");
    const context = await browser.newContext({ ...STILL, baseURL, viewport });
    await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    const page = await context.newPage();
    await openList(page);
    await hideHarvest(page);
    expect(await lowContrast(page)).toEqual([]);
    const group = await openDelete(page);
    await group.getByRole("textbox").fill("Harvest Supper");
    mkdirSync(MAIL_FOLDER, { recursive: true });
    writeFileSync(join(MAIL_FOLDER, "refuses"), "");
    await group.getByRole("button", { name: "Delete for good" }).click();
    await expect(group.getByRole("alert")).toBeVisible();
    rmSync(join(MAIL_FOLDER, "refuses"));
    // The typed name still matches: the danger style is on, and its words can be read.
    expect(await onDanger(group.getByRole("button", { name: "Delete for good" }))).toBe(true);
    expect(await lowContrast(page)).toEqual([]);

    // These two pages have no script: they follow the device.
    const device = await browser.newContext({ ...STILL, baseURL, viewport, colorScheme: look });
    const closed = await device.newPage();
    await closed.goto(`/?k=${GUEST_CODE}`);
    await expect(closed.getByText(CLOSED)).toBeVisible();
    expect(await lowContrast(closed)).toEqual([]);
    await closed.goto("/?k=made-up-code-that-opens-nothing");
    await expect(closed.getByText(OPENS_NOTHING)).toBeVisible();
    expect(await lowContrast(closed)).toEqual([]);
    await device.close();
    await context.close();
  });
}

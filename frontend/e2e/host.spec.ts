import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE, OTHER, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, openAsHost, openList } from "./open-host";
import { ownSizeOnly } from "./own-size";
import { pickLook } from "./pick-look";

// Host mode, as the host goes through it. Ported from today's browser test of the host (tests/browser/host.mjs)
// for the bar, Links, Replies, the invited list, reply for a family, view as a family, delete, and leave.
// The menu is tested below; the questions have a file of their own (questions.spec.ts).

const LOCKED = "This invitation opens from its link.";
// A link whose code opens no invitation (spec 2026-11-24-hide-and-delete, item 8).
const OPENS_NOTHING = "This link does not open an invitation now. It may be closed, or part of the link may be missing. Open the link from the host's message again, or ask the host for yours.";

test.beforeEach(aFreshEvent);


// A guest on a phone of its own, who replies through the data address as the page does.
async function aGuestReplies(browser: Browser, baseURL: string | undefined, reply: Record<string, unknown>) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  // With the mark of the questions, as the page sends it.
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...reply, stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  return page;
}
const YES = { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"], food_note: "No nuts" };
const rows = (page: Page) => page.locator(".household-row").evaluateAll((all) => all.map((row) => row.textContent));
// Only the five panel buttons (direct children of the bar). "Submit feedback" lives at the page foot.
const pressed = (page: Page) => page.locator(".host-panel").evaluateAll((all) => all.map((button) => [button.textContent, button.getAttribute("aria-expanded")]));

test("the host link opens host mode: the bar, the host's card, and no code left in the address", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openAsHost(page);
  expect(new URL(page.url()).search).toBe("");
  await expect(page.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  await expect(page.locator(".host-site")).toHaveText("local");
  await expect(page.locator(".host-version")).toHaveText(/^v\d+\.\d+\.\d+ · local$/);
  expect(await pressed(page)).toEqual([
    ["Event", "false"],
    ["Links", "false"],
    ["Replies", "false"],
    ["Menu", "false"],
    ["Questions", "false"],
  ]);
  // The five panel buttons are inside the bar, in one row or in two (a test of its own has the rows). The
  // title has a line to itself.
  const boxes = await page.locator(".host-panel").evaluateAll((all) => all.map((button) => button.getBoundingClientRect()).map((box) => ({ top: Math.round(box.top), right: box.right })));
  const bar = await page.locator(".hostbar").boundingBox();
  expect(new Set(boxes.map((box) => box.top)).size).toBeLessThanOrEqual(2);
  expect(boxes.length).toBe(5);
  await expect(page.locator(".hostbar .feedback-open")).toHaveCount(0);
  await expect(page.locator(".feedback-foot .feedback-open")).toHaveText("Submit feedback");
  expect(bar && boxes.every((box) => box.right <= bar.x + bar.width)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  // The host's card: the table, with the host's own plates in the ring, and its three buttons.
  expect(await page.locator(".plate").evaluateAll((all) => all.map((plate) => plate.className))).toEqual(["plate host mine", "plate host mine"]);
  await expect(page.getByRole("button", { name: "Reply for a family" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Practice run" })).toBeVisible();
  await page.getByRole("button", { name: "View as a family" }).click();
  await expect(page.getByText("No family has replied or been invited yet.")).toBeVisible();
  // A panel's button is filled exactly while its panel is open: tap to open, tap again to close.
  for (const [button, panel] of [
    ["Event", "Event"],
    ["Links", "Links"],
    ["Replies", "Replies"],
    ["Menu", "Menu"],
    ["Questions", "Questions"],
  ]) {
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.locator(`.hostpanel[aria-label="${panel}"]`)).toBeVisible();
    expect((await pressed(page)).filter(([, open]) => open === "true").map(([name]) => name)).toEqual([button]);
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.locator(".hostpanel")).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  expect(errors).toEqual([]);
});

test("a wrong host code is locked, and a guest gets no host mode and no host data", async ({ page, browser, baseURL }) => {
  const wrong = await page.goto(`/?host=${HOST_CODE}x`);
  expect(wrong?.status()).toBe(403);
  await expect(page.locator("body")).toContainText(OPENS_NOTHING);
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByText("Can you make it?")).toBeVisible();
  await expect(guest.getByText("Host mode")).toHaveCount(0);
  for (const [how, path] of [
    ["get", "/api/host"],
    ["post", "/api/host/reply"],
    ["post", "/api/host/delete"],
    ["post", "/api/host/invited"],
    ["post", "/api/host/menu"],
    ["post", "/api/host/leave"],
  ] as const) {
    const answer = how === "get" ? await guest.request.get(path) : await guest.request.post(path, { data: {} });
    expect([answer.status(), await answer.json()], path).toEqual([403, { error: LOCKED }]);
  }
  await guest.context().close();
});

test("Links only sends: the message with the guest link, this site's admin link, the other site's two, and no household", async ({ page, browserName, context }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  const origin = new URL(page.url()).origin;
  const guestLink = `${origin}/?k=${GUEST_CODE}`;
  const words = "You're invited to Harvest Supper at the Alder home in Maple Grove on Friday, October 3, 2031, at 6 pm Central. Kindly reply here by September 20:";
  const message = `${words} ${guestLink}`;
  // The message on the screen shows the guest link masked. What it sends holds the whole link.
  await expect(page.locator(".send-text")).toHaveText(`${words} ${new URL(origin).host}/?k=••••`);
  // Each part is a group with its name, and each link a card in it. Before its first share, this invitation's host
  // link card has no link: its first share makes it.
  const here = page.getByRole("group", { name: "This invitation · local" });
  const mine = page.getByRole("group", { name: "Only for you" });
  const there = page.getByRole("group", { name: "The other site: prod" });
  const linkIn = async (card: Locator) => (await card.locator("data").getAttribute("value")) ?? "";
  expect(await linkIn(here.getByRole("group", { name: "Guest link" }))).toBe(guestLink);
  expect((await linkIn(mine.getByRole("group", { name: "Admin link" }))) === `${origin}/?host=${HOST_CODE}`, "the admin link's card holds the admin link").toBe(true);
  await expect(here.getByRole("group", { name: "Host link" }).locator("data")).toHaveCount(0);
  // With no note yet, Links has no Feedback part.
  await expect(page.locator(".hostpanel .links-title")).toHaveText(["Send the invitation", "This invitation · local", "Only for you", "The other site: prod"]);
  await expect(page.locator(".hostpanel").getByText("Feedback", { exact: true })).toHaveCount(0);
  // The other site's two links are folded under its name, on a site that was given them.
  await expect(there.getByRole("group", { name: "Guest link" })).toBeHidden();
  await page.getByText("The other site: prod").click();
  expect([await linkIn(there.getByRole("group", { name: "Guest link" })), await linkIn(there.getByRole("group", { name: "Admin link" }))]).toEqual([OTHER.guest, OTHER.host]);
  // No link's code is in the words the panel shows.
  const shown = await page.locator(".hostpanel").innerText();
  expect([GUEST_CODE, HOST_CODE, "made-up-other"].some((code) => shown.includes(code)), "a code is on the screen").toBe(false);
  // Every card's main button has the same place and width.
  const mains = await page.locator(".hostpanel .link-main").evaluateAll((all) => all.map((one) => `${Math.round(one.getBoundingClientRect().left)},${Math.round(one.getBoundingClientRect().width)}`));
  expect(mains).toHaveLength(5);
  expect(new Set(mains).size).toBe(1);
  // The message to send holds this site's guest link, never the other site's.
  expect(await page.getByRole("link", { name: "Email" }).getAttribute("href")).not.toContain("other.example");
  // The other site's two links open in another tab. This site's admin link has no Open: a second tab of host mode
  // would move the selection under this one. This site's guest card has "See it as a guest": it stays in this tab, and
  // asks before it ends host mode.
  expect(await page.locator(".hostpanel a.quiet").evaluateAll((all) => all.map((link) => [(link as HTMLAnchorElement).href, (link as HTMLAnchorElement).target]))).toEqual([
    [OTHER.guest, "_blank"],
    [OTHER.host, "_blank"],
  ]);
  await expect(page.getByRole("button", { name: "See it as a guest" })).toHaveText("See it as a guest");
  // Email and Text message open the device's app with the message filled in.
  expect(await page.getByRole("link", { name: "Email" }).getAttribute("href")).toBe(`mailto:?subject=Harvest%20Supper&body=${encodeURIComponent(message)}`);
  expect(await page.getByRole("link", { name: "Text message" }).getAttribute("href")).toBe(`sms:?&body=${encodeURIComponent(message)}`);
  // No list of households is in Links, and no box: a phone would zoom in on one with small text.
  await expect(page.locator(".hostpanel .household-row")).toHaveCount(0);
  await expect(page.locator(".hostpanel input")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  if (browserName === "chromium") {
    // Copy puts the text on the clipboard, says so, and the button goes back to its own word.
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy message" }).click();
    await expect(page.getByRole("status").filter({ hasText: /\S/ })).toHaveText("Copied. Paste it where you like.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(message);
    await page.getByRole("button", { name: "Copy link: this site's admin link" }).click();
    await expect(page.getByRole("status").filter({ hasText: /\S/ })).toHaveText("Copied. Keep it to yourself.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${origin}/?host=${HOST_CODE}`);
    await expect(page.getByRole("button", { name: "Copy message" })).toBeVisible({ timeout: 4000 });
  }
});

test("Replies is one list of households: invited or not, replied or not, with Edit for the invited list", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".tiles li")).toHaveText(["0 replied", "0 coming", "0 not coming", "0 people"]);
  await expect(page.getByText(/No family is on your list/)).toBeVisible();
  // The list opens read only. Edit shows the box; Enter adds.
  await expect(page.getByLabel("Last names of the families you invited")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit" }).click();
  const box = page.getByLabel("Last names of the families you invited");
  await box.fill("Cedar, Birch, Maple");
  await box.press("Enter");
  await expect(page.locator(".household-row")).toHaveCount(3);
  await expect(box).toHaveValue("");
  // A name is not added twice, however it is typed. A name that is not one is refused, and stays in the box.
  await box.fill(" BIRCH ");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(box).toHaveValue("");
  await expect(page.locator(".household-row")).toHaveCount(3);
  await box.fill("--");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.locator('.hostpanel [role="status"]')).toHaveText('"--" is not a name.');
  await box.fill("");
  // A household moves one place at a time, by arrows a screen reader can name. The ends cannot go further.
  await expect(page.getByRole("button", { name: "Move Cedar up" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Move Maple down" })).toBeDisabled();
  await page.getByRole("button", { name: "Move Maple up" }).click();
  await expect(page.locator(".household-name")).toHaveText(["Cedar", "Maple", "Birch"]);
  await page.getByRole("button", { name: "Move Cedar down" }).click();
  await expect(page.locator(".household-name")).toHaveText(["Maple", "Cedar", "Birch"]);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /^Move/ })).toHaveCount(0);

  // Two guests reply: one on the list, one not. The list gates nothing.
  await (await aGuestReplies(browser, baseURL, YES)).context().close();
  await (await aGuestReplies(browser, baseURL, { coming: false, household: "Rowan" })).context().close();
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // The order is the host's, and it was saved.
  expect(await rows(page)).toEqual(["MapleNo reply yet", "CedarNo reply yet", "BirchComing, 2", "RowanNot coming"]);
  // The replies at a glance: four tiles, how many invited have not replied, and the open dishes as chips.
  await expect(page.locator(".tiles li")).toHaveText(["2 replied", "1 coming", "1 not coming", "2 people"]);
  // The three tiles of families are dark and alike. The people at the table are light, with an edge, and not
  // amber: amber means "yours".
  const colours = await page.locator(".tiles li").evaluateAll((all) => all.map((tile) => `${getComputedStyle(tile).backgroundImage} ${getComputedStyle(tile).backgroundColor}`));
  expect(new Set(colours.slice(0, 3)).size).toBe(1);
  expect(colours[3]).not.toBe(colours[0]);
  expect(colours[3]).not.toContain("232, 177, 90");
  expect(await page.locator(".tiles .people").evaluate((tile) => getComputedStyle(tile).borderTopWidth)).toBe("1px");
  // Four in one row on a wide screen; two over two on a phone, where "not coming" would break in a quarter of the row.
  const rowsOfTiles = new Set(await page.locator(".tiles li").evaluateAll((all) => all.map((tile) => Math.round(tile.getBoundingClientRect().top)))).size;
  expect(rowsOfTiles).toBe((page.viewportSize()?.width ?? 0) >= 700 ? 1 : 2);
  await expect(page.locator(".invited-line")).toHaveText("3 invited. 2 still to reply.");
  // Replies is who is coming: each family is a card, closed at first; a tap on its line opens its whole reply.
  // Nothing of the menu is here.
  const birchCard = page.locator(".households > li", { has: page.locator(".household-name", { hasText: "Birch" }) });
  await expect(page.locator(".household-reply")).toHaveCount(0);
  await birchCard.getByRole("button", { name: /^Birch/ }).click();
  expect(await birchCard.locator(".household-reply > div").evaluateAll((all) => all.map((line) => `${line.querySelector("dt")?.textContent}: ${line.querySelector("dd")?.textContent}`))).toEqual([
    "Names: Karl and Ute",
    "Bringing: Salad",
    "Allergies: No nuts",
    `Replied: ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })}`,
  ]);
  await birchCard.getByRole("button", { name: /^Birch/ }).click();
  await expect(page.locator(".household-reply")).toHaveCount(0);
  // Open all, and Close all.
  await page.getByRole("button", { name: "Open all" }).click();
  await expect(page.locator(".household-reply")).toHaveCount(2);
  await page.getByRole("button", { name: "Close all" }).click();
  await expect(page.locator(".household-reply")).toHaveCount(0);
  // A tile shows only its families; a second tap, all of them. "Still to reply" shows the invited with no reply.
  const names = page.locator(".households .household-name");
  await page.getByRole("button", { name: "1 coming", exact: true }).click();
  await expect(names).toHaveText(["Birch"]);
  await expect(page.locator(".showing")).toHaveText("Showing 1 coming. Show all");
  await expect(page.locator(".own-household")).toHaveCount(0);
  await page.getByRole("button", { name: "1 coming", exact: true }).click();
  await expect(names).toHaveText(["Maple", "Cedar", "Birch", "Rowan"]);
  await page.getByRole("button", { name: "2 still to reply" }).click();
  await expect(names).toHaveText(["Maple", "Cedar"]);
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(names).toHaveCount(4);
  // One card across at every width (spec 2026-11-27-replies-rows, item 6): the second under the first.
  const tops = await page.locator(".households > li").evaluateAll((all) => all.slice(0, 2).map((card) => Math.round(card.getBoundingClientRect().top)));
  expect(tops[1]).toBeGreaterThan(tops[0]);
  await expect(page.locator(".hostpanel")).not.toContainText("Still open");
  await expect(page.locator(".hostpanel progress")).toHaveCount(0);
  // The dishes nobody brings yet are counted in Menu, beside its title.
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.locator(".open-count")).toHaveText("5 of 8 still open");
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // Edit: the arrows and Remove are a row at each card's foot, from its left, under the name.
  await page.getByRole("button", { name: "Edit" }).click();
  const maple = page.locator(".households > li").first();
  const [cardAt, nameAt, editAt] = await Promise.all(
    [maple, maple.locator(".household-name"), maple.locator(".household-edit")].map((one) => one.boundingBox()),
  );
  expect((editAt?.x ?? 0) - (cardAt?.x ?? 0)).toBeLessThan(20);
  expect(editAt?.y ?? 0).toBeGreaterThan((nameAt?.y ?? 0) + (nameAt?.height ?? 0) - 1);
  // Remove takes a household off the list; its reply stays.
  await page.getByRole("button", { name: "Remove Birch from your list" }).click();
  await expect(page.locator(".household-row").nth(2)).toHaveText("BirchComing, 2");
  await page.getByRole("button", { name: /^Birch/ }).click();
  await expect(page.locator(".households > li").nth(2).locator(".household-off")).toHaveText("Not on your list.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("the host replies for a family, views the card as a family, and deletes a reply", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  // Reply for a family: the empty form. A save shows that family's thanks, and the host is tied to no reply.
  await page.getByRole("button", { name: "Reply for a family" }).click();
  await expect(page.locator("[data-step]")).toHaveCount(0);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Tom, Ann, Lee");
  await page.getByRole("button", { name: "Next" }).click();
  // The dish a guest has is crossed out for the host too.
  // The host's own two are crossed out with the host family's name, and the salad with the Birch family's.
  await expect(page.locator("#dishes label.taken")).toHaveText(["Roast chickenAlder", "GravyAlder", "SaladBirch"]);
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("You are seeing what the Rowan family sees.");
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. Looking forward to Harvest Supper.");
  await page.getByRole("button", { name: "Back to the table" }).click();
  expect(await page.locator(".plate").evaluateAll((all) => all.map((plate) => `${plate.querySelector(".who")?.textContent}: ${plate.querySelector(".what")?.textContent}`))).toEqual([
    "Alder: Roast chicken",
    "Alder: Gravy",
    "Birch: Salad",
    "Rowan: Rolls and butter",
  ]);
  expect((await (await page.request.get("/api/invite")).json()).reply).toBeNull();

  // View as a family: the card as that family sees it on a return visit. Nothing is saved.
  await page.getByRole("button", { name: "View as a family" }).click();
  await expect(page.locator(".host-family")).toHaveText(["Birch", "Rowan"]);
  await page.locator(".host-family", { hasText: "Birch" }).click();
  await expect(page.getByRole("status")).toHaveText("You are seeing what the Birch family sees.");
  await expect(page.locator("#thanks-line")).toHaveText("We have you down. Looking forward to Harvest Supper.");
  await expect(page.locator(".plate.mine .who")).toHaveText(["Birch"]);
  await page.getByRole("button", { name: "Change your reply" }).click();
  await expect(page.getByLabel("Last name")).toHaveValue("Birch");
  await page.getByRole("button", { name: "Keep my reply as it is" }).click();
  await expect(page.getByRole("status")).toHaveText("You are seeing what the Birch family sees.");

  // View in Replies: the family's view is in the card, under the panel. The page goes to it, on a phone too.
  await page.getByRole("button", { name: "Back to the table" }).click();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await page.getByRole("button", { name: /^Birch/ }).click();
  await page.getByRole("button", { name: "See what the Birch family sees" }).click();
  const whose = page.getByText("You are seeing what the Birch family sees.");
  await expect(whose).toBeFocused();
  await expect(whose).toBeInViewport();

  // Delete asks first, removes the reply, and frees its dish. The family on view is gone: back to the table.
  // Replies is still open, with Birch's card.
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("Delete the Birch reply?");
    dialog.accept();
  });
  await page.getByRole("button", { name: "Delete the Birch reply" }).click();
  await expect(page.locator(".household-row")).toHaveText(["RowanComing, 3"]);
  await expect(page.getByRole("group", { name: "Host tools" }).getByRole("button", { name: "Reply for a family" })).toBeVisible();
  // The salad is free again: Menu counts it among the dishes nobody brings.
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.locator(".open-count")).toHaveText("5 of 8 still open");
  await expect(page.locator(".menu-card", { hasText: "Salad" }).locator(".menu-by")).toHaveCount(0);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // The guest whose reply is gone sees the form again.
  await birch.goto("/");
  await expect(birch.getByText("Can you make it?")).toBeVisible();
  await birch.context().close();
});

// The host, 2026-10-18: "it only let me see the families who replied, it should also include who was invited".
test("an invited family not replied yet: viewed, it is the form it gets and nothing is saved; replied for, with its name in the form; then it is with the replied", async ({ page, browser, baseURL }) => {
  await (await aGuestReplies(browser, baseURL, YES)).context().close();
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Last names of the families you invited").fill("Cedar");
  await page.getByLabel("Last names of the families you invited").press("Enter");
  await page.getByRole("button", { name: "Done" }).click();
  // From the card's list: the families that replied, then the invited ones, marked.
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await page.getByRole("button", { name: "View as a family" }).click();
  await expect(page.locator(".host-family")).toHaveText(["Birch", "Cedar not replied yet"]);
  await page.locator(".host-family", { hasText: "Cedar" }).click();
  const whose = page.getByText("The Cedar family has not replied yet. This is the form they get. Nothing you do here is saved.");
  await expect(whose).toBeFocused();
  await expect(whose).toBeInViewport();
  await expect(page.getByText("Can you make it?")).toBeVisible();
  // A reply in this form saves nothing.
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Cedar");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Practice run. Nothing is saved, and no one else sees it.");
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the table" }).click();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".household-row")).toHaveText(["CedarNo reply yet", "BirchComing, 2"]);
  // In Replies, its row opens to Reply for them: the real form, with its name in it.
  await page.getByRole("button", { name: /^Cedar/ }).click();
  await page.getByRole("button", { name: "Reply for the Cedar family" }).click();
  await page.getByText("No", { exact: true }).click();
  await expect(page.getByLabel("Last name")).toHaveValue("Cedar");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByText("You are seeing what the Cedar family sees.")).toBeVisible();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".household-row")).toHaveText(["CedarNot coming", "BirchComing, 2"]);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await page.getByRole("button", { name: "Back to the table" }).click();
  await page.getByRole("button", { name: "View as a family" }).click();
  await expect(page.locator(".host-family")).toHaveText(["Cedar", "Birch"]);
});

// The host, 2026-10-23: the host's reply never replaces a household's by its name.
test("Reply for a family with a last name that has a reply asks: View their reply opens it; another household of that name replies as its own", async ({ page, browser, baseURL }) => {
  await (await aGuestReplies(browser, baseURL, YES)).context().close();
  await openAsHost(page);
  const replyAs = async (name: string) => {
    await page.getByRole("button", { name: "Reply for a family" }).click();
    await page.getByText("No", { exact: true }).click();
    await page.getByLabel("Last name").fill(name);
    await page.getByRole("button", { name: "Reply", exact: true }).click();
  };
  await replyAs("birch");
  await expect(page.locator(".taken-ask")).toHaveText("The Birch family (Karl and Ute) has a reply already. Is this that family?");
  await page.getByRole("button", { name: "View their reply" }).click();
  await expect(page.getByText("You are seeing what the Birch family sees.")).toBeVisible();
  await expect(page.locator("#thanks-line")).toHaveText("We have you down. Looking forward to Harvest Supper.");
  // Another Birch household: its first names make it its own reply. The first one is as it was.
  await page.getByRole("button", { name: "Back to the table" }).click();
  await replyAs("Birch");
  await page.getByRole("button", { name: "No, another Birch family" }).click();
  await page.getByLabel("Their first names, to tell them apart").fill("Tom");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByText("You are seeing what the Birch (Tom) family sees.")).toBeVisible();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // The host made no list: no row is marked as off it.
  expect(await rows(page)).toEqual(["BirchComing, 2", "Birch (Tom)Not coming"]);
});

test("the Other card has the plus, and says what each family brings", async ({ page, browser, baseURL }) => {
  // Four families bring a thing of their own. One typed as much as the box takes (100 characters), and one nothing.
  const long = "Sparkling apple cider, two kinds of cheese, crackers, olives, and a very large bowl of mixed nuts ok";
  await aGuestReplies(browser, baseURL, { ...YES, dishes: ["other"], other_detail: long });
  await aGuestReplies(browser, baseURL, { ...YES, household: "Cedar", dishes: ["rolls", "other"] });
  await aGuestReplies(browser, baseURL, { ...YES, household: "Maple", dishes: ["other"], other_detail: "Beer" });
  await aGuestReplies(browser, baseURL, { ...YES, household: "Rowan", dishes: ["other"], other_detail: "Flowers for the table" });
  await openAsHost(page);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const other = page.locator(".menu-card", { has: page.locator(".menu-dish", { hasText: /^Other$/ }) });
  await expect(other.locator(".menu-by")).toHaveText(["Birch", "Cedar", "Maple", "Rowan"]);
  await expect(other.locator(".menu-what")).toHaveText([long, "Beer", "Flowers for the table"]);
  await expect(other.getByRole("img", { name: "several families may bring it" })).toBeVisible();
  // Each name and each line of words is inside the card, whole: nothing is cut off at a side or at the foot, and
  // none is on another. The name is a mark of one line, however long the words under it are.
  const [card, boxes] = [await other.boundingBox(), await other.locator(".menu-by, .menu-what").evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map((box) => [box.left, box.right, box.top, box.bottom]))];
  expect(boxes.every(([left, right, top, bottom]) => card !== null && left >= card.x && right <= card.x + card.width && top >= card.y && bottom <= card.y + card.height)).toBe(true);
  expect(boxes.every(([, , top], at) => at === 0 || top >= boxes[at - 1][3])).toBe(true);
  expect((await other.locator(".menu-by").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height))).every((height) => height < 24)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  // With Edit it still says so, and it is still not a dish to change.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(other.locator(".menu-by")).toHaveText(["Birch", "Cedar", "Maple", "Rowan"]);
  await expect(other.locator(".menu-what")).toHaveText([long, "Beer", "Flowers for the table"]);
  expect(await other.evaluate((card) => card.tagName)).toBe("DIV");
});

test("the host changes the menu behind Edit, each change is saved at once, and guests get the menu as it is", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  // Each card as its name, then its marks: "yours", the households, and "+" for several families.
  const cards = () =>
    page.locator(".menu-card").evaluateAll((all) =>
      all.map((card) =>
        [
          card.querySelector(".menu-dish")?.textContent,
          ...[...card.querySelectorAll(".menu-yours, .menu-by")].map((mark) => mark.textContent),
          card.querySelector(".menu-several") ? "+" : "",
        ]
          .filter(Boolean)
          .join(" | "),
      ),
    );
  const card = (name: string) => page.locator(".menu-card", { has: page.locator(".menu-dish", { hasText: new RegExp(`^${name}$`) }) });
  const drawingOf = (name: string) => card(name).locator("svg").innerHTML();
  const controls = page.locator(".menu-controls");
  const note = controls.locator('[role="status"]');
  // The panel opens read only: a card for each dish in order, with one mark at most, and Other last.
  expect(await cards()).toEqual([
    "Roast chicken | yours",
    "Gravy | yours",
    "Mashed potatoes",
    "Salad | Birch",
    "Rolls and butter",
    "Pumpkin pie",
    "Another dessert | +",
    "Drinks | +",
    "Other | +",
  ]);
  await expect(page.locator(".hostpanel input")).toHaveCount(0);
  // Only the card that names a household is a button: a tap shows the names, and changes nothing.
  await expect(page.locator("button.menu-card .menu-dish")).toHaveText(["Salad"]);
  // Three cards in a row. What the marks mean is one row of items; on a phone it wraps between items, never
  // inside one, and it is not a line for each item with empty space beside it.
  const tops = await page.locator(".menu-card").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
  expect([tops[0] === tops[2], tops[2] === tops[3]]).toEqual([true, false]);
  const legend = await page.locator(".menu-legend li").evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map((box) => ({ top: Math.round(box.top), height: Math.round(box.height) })));
  expect(legend.length).toBe(4);
  // Two rows where there is room for it (a desktop); three at most on a phone.
  expect(new Set(legend.map((item) => item.top)).size).toBe((page.viewportSize()?.width ?? 0) > 700 ? 2 : 3);
  expect(legend.every((item) => item.height < 30)).toBe(true);

  await page.getByRole("button", { name: "Edit" }).click();
  // Add a dish, from the last card: it goes to the end, before Other. Enter adds too.
  await card("Add a dish").click();
  await page.getByLabel("A new dish").fill("Apple pie");
  await page.getByLabel("A new dish").press("Enter");
  await expect(page.locator(".menu-card")).toHaveCount(11);
  expect((await cards()).slice(-3)).toEqual(["Apple pie", "Add a dish", "Other | +"]);
  await expect(page.getByLabel("A new dish")).toHaveValue("");
  // A name that another dish has is refused, and nothing changes.
  await page.getByLabel("A new dish").fill("salad");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(note).toHaveText('Two dishes are named "salad".');
  await expect(page.locator(".menu-card")).toHaveCount(11);

  // A tap on a dish opens its controls under its row: Salad is the first card of the second row.
  await card("Salad").click();
  await expect(controls).toHaveCount(1);
  expect(await controls.evaluate((one) => one.previousElementSibling?.querySelector(".menu-dish")?.textContent)).toBe("Pumpkin pie");
  const [row, opened, below] = [await card("Salad").boundingBox(), await controls.boundingBox(), await card("Another dessert").boundingBox()];
  expect(row && opened && below && opened.y >= row.y + row.height && below.y >= opened.y + opened.height).toBe(true);
  // A dish a household brings says why it cannot leave the menu, and the switch is off.
  await expect(note).toHaveText("The Birch family is bringing Salad. Change or delete their reply first.");
  await expect(page.getByRole("checkbox", { name: "On this menu, Salad" })).toBeDisabled();
  // Rename: saved when the host leaves the box. The household that brings it still brings it.
  await page.getByLabel("Name", { exact: true }).fill("Green salad");
  await page.getByLabel("Name", { exact: true }).blur();
  await expect(card("Green salad")).toContainText("Birch");
  await expect(note).toHaveText("The Birch family is bringing Green salad. Change or delete their reply first.");
  // The host cannot take a dish that a household brings.
  await page.getByLabel("We are bringing it").click();
  await expect(note).toHaveText("Green salad is already taken by the Birch family.");
  await expect(page.getByLabel("We are bringing it")).not.toBeChecked();

  // The page has a drawing for every picture the server names: no two of the thirteen are the same.
  const pictures = page.getByRole("button", { name: /^Picture: / });
  await expect(pictures).toHaveCount(13);
  expect(new Set(await pictures.evaluateAll((all) => all.map((one) => one.innerHTML))).size).toBe(13);
  // A dish's picture follows its present name: a renamed dish does not keep the picture of its first name.
  await card("Rolls and butter").click();
  const [rolls, covered] = [await drawingOf("Rolls and butter"), await drawingOf("Other")];
  expect(rolls).not.toBe(covered);
  await page.getByLabel("Name", { exact: true }).fill("Brussels sprouts");
  await page.getByLabel("Name", { exact: true }).blur();
  await expect(card("Brussels sprouts")).toBeVisible();
  await expect.poll(() => drawingOf("Brussels sprouts")).toBe(covered);
  // The host picks a picture, and can give the choice back to the name.
  await expect(page.getByRole("button", { name: "Follow the name" })).toHaveCount(0);
  await page.getByRole("button", { name: "Picture: corn" }).click();
  await expect(page.getByRole("button", { name: "Picture: corn" })).toHaveAttribute("aria-pressed", "true");
  expect(await drawingOf("Brussels sprouts")).toBe(await page.getByRole("button", { name: "Picture: corn" }).locator("svg").innerHTML());
  await page.getByRole("button", { name: "Follow the name" }).click();
  await expect.poll(() => drawingOf("Brussels sprouts")).toBe(covered);
  // The switches: a dish for several families gets the plus; a dish of the host's own is amber.
  await controls.getByLabel("Several families may bring it").click();
  await expect(card("Brussels sprouts").getByLabel("several families may bring it")).toBeVisible();
  await card("Pumpkin pie").click();
  await page.getByLabel("We are bringing it").click();
  await expect(card("Pumpkin pie")).toHaveClass(/yours/);
  // The arrows: one place at a time, by names a screen reader can say. The ends cannot go further.
  await card("Roast chicken").click();
  await expect(page.getByRole("button", { name: "Move Roast chicken one place back" })).toBeDisabled();
  await card("Apple pie").click();
  await expect(page.getByRole("button", { name: "Move Apple pie one place forward" })).toBeDisabled();
  await page.getByRole("button", { name: "Move Apple pie one place back" }).click();
  await expect.poll(async () => (await cards()).slice(-4)).toEqual(["Apple pie", "Drinks | +", "Add a dish", "Other | +"]);
  // A dish nobody brings can leave the menu. The card stays, dimmed, and its controls stay open.
  await card("Mashed potatoes").click();
  await page.getByRole("checkbox", { name: "On this menu, Mashed potatoes" }).click();
  await expect(card("Mashed potatoes")).toHaveClass(/off-menu/);
  await expect(page.locator(".menu-card")).toHaveCount(11);
  await expect(controls).toHaveCount(1);
  // Done keeps its shape beside the panel's title: one line of text, wider than it is high.
  const done = await page.getByRole("button", { name: "Done" }).boundingBox();
  expect(done && done.width > done.height * 1.5).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".hostpanel input")).toHaveCount(0);
  await expect(page.locator("button.menu-card .menu-dish")).toHaveText(["Green salad"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // Every change was saved at once: a guest who comes now gets the menu as it is. The form's list is the whole
  // menu in the host's order; the dishes that are the host's own are marked, and a guest may pick the others.
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  const listed = (await (await guest.request.get("/api/invite")).json()).dishes as { label: string; host: boolean }[];
  expect(listed.filter((dish) => !dish.host).map((dish) => dish.label)).toEqual(["Green salad", "Brussels sprouts", "Another dessert", "Apple pie", "Drinks", "Other"]);
  const offered = listed.map((dish) => dish.label);
  expect(offered.length).toBeGreaterThan(6);
  // The household that had the dish sees its new name on its plate.
  await birch.goto("/");
  await expect(birch.locator(".plate.mine .what")).toHaveText(["Green salad"]);
  // The form the host uses to reply for a family has the menu as it is now, with no reload.
  await page.getByRole("button", { name: "Reply for a family" }).click();
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("1");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Tom");
  await page.getByRole("button", { name: "Next" }).click();
  expect(await page.locator("#dishes .dish-name").allTextContents()).toEqual(offered);
  // Each of the host's own is crossed out in the form, and is not to be picked.
  const crossed = await page.locator("#dishes label.taken:has(input:disabled) .dish-name").allTextContents();
  for (const own of listed.filter((dish) => dish.host)) expect(crossed, own.label).toContain(own.label);
  await guest.context().close();
  await birch.context().close();
});

test("the host sets how many people the host's own household is, and the people at the table are the guests and it", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const own = page.locator(".own-household");
  // Until it is set: the guests alone, and a line that says so.
  await expect(own).toHaveText("Alderyour own householdnot set");
  await expect(page.locator(".tiles .people")).toHaveText("2 people");
  await expect(page.locator(".at-table")).toHaveText("2 guests. Your own household is not counted yet: Edit the guest list to set it.");
  // The own household is over the list, and is not a row of it.
  await expect(page.locator(".households .household-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Edit" }).click();
  const box = page.getByLabel("How many people your own household is");
  // A number out of range is refused in words, and nothing changes.
  await box.fill("150");
  await box.press("Enter");
  await expect(page.locator('.hostpanel [role="status"]')).toHaveText("Please type a number of people from 1 to 99.");
  await expect(page.locator(".tiles .people")).toHaveText("2 people");
  await box.fill("4");
  await box.blur();
  await expect(page.locator(".tiles .people")).toHaveText("6 people");
  await expect(page.locator(".at-table")).toHaveText("2 guests, and 4 of your own household.");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(own).toHaveText("Alderyour own household4 people");
  // It stays after a reload, and the box does not make the page wider than the screen.
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".tiles .people")).toHaveText("6 people");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  // A guest does not get the number: the dinner table has the host's dishes, and no count.
  await birch.reload();
  await expect(birch.locator("body")).not.toContainText("your own household");
  // An empty box takes the number away.
  await page.getByRole("button", { name: "Edit" }).click();
  await box.fill("");
  await box.blur();
  await expect(page.locator(".tiles .people")).toHaveText("2 people");
  await birch.context().close();
});

test("a reply with the host's own name is not refused, and Replies warns that the household may be counted twice", async ({ page, browser, baseURL }) => {
  // A relative with the host's last name replies: a real guest, for all the site can tell.
  const relative = await aGuestReplies(browser, baseURL, { ...YES, household: "Alder", headcount: 3 });
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // The host's own number is not set: the household is counted once, and nothing warns.
  await expect(page.locator(".own-twice")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit" }).click();
  const box = page.getByLabel("How many people your own household is");
  await box.fill("4");
  await box.blur();
  // Now it may be counted twice. The warning stands under the total, and nothing is taken out of the count.
  await expect(page.locator(".hostpanel").getByRole("alert")).toHaveText(
    "The Alder reply (3 people) has your own household's name. If it is your own household, it is counted twice: take your own number away, or delete that reply.",
  );
  await expect(page.locator(".tiles .people")).toHaveText("7 people");
  // Taking the host's own number away ends the warning.
  await box.fill("");
  await box.blur();
  await expect(page.locator(".own-twice")).toHaveCount(0);
  await expect(page.locator(".tiles .people")).toHaveText("3 people");
  await relative.context().close();
});

// The host types in a box of the Event panel and leaves it: that is what saves it.
async function typeAndLeave(panel: Locator, label: string, value: string) {
  const box = panel.getByLabel(label, { exact: true });
  await box.fill(value);
  await box.blur();
}

// A row of the Event panel with Edit on: a button that says the row's name, and then what the event holds.
const eventRow = (panel: Locator | Page, name: string) => panel.getByRole("button", { name: new RegExp(`^${name} `) });
// The host taps a row, and it opens: after the changes of the row that was open.
async function openRow(panel: Locator | Page, name: string) {
  await eventRow(panel, name).click();
  await expect(eventRow(panel, name)).toHaveAttribute("aria-expanded", "true");
}
// What a row says: its name, and what the event holds. In the order of the panel, from 0.
const rowSays = (panel: Locator | Page, nth: number) => panel.locator(".event-rows .question-words").nth(nth);

test("the host changes the event in the Event panel: each change goes into a draft as its box is left, the card follows, and guests and the message follow at Save", async ({ page, browser, baseURL }) => {
  await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const changed = panel.locator(".menu-hint [role=status]");
  const bar = page.getByRole("group", { name: "Your changes" });
  // The event as rows, in the words a guest reads.
  await expect(rowSays(panel, 0)).toHaveText("Name Harvest Supper");
  await expect(panel.getByText("Friday, October 3, 2031, at 6 pm Central")).toBeVisible();
  // Edit turns into Done, as in the other panels. The rows stay, and none is open.
  await panel.getByRole("button", { name: "Edit" }).click();
  await expect(panel.getByRole("button", { name: "Done" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: /Save|Cancel/ })).toHaveCount(0);
  await expect(panel.getByText("Tap a row to change it. Guests see your changes when you save them.")).toBeVisible();
  await expect(panel.locator(".event-rows > li")).toHaveCount(12);
  await expect(panel.locator(".event-rows input:not([hidden]), .event-rows select")).toHaveCount(0);
  await openRow(panel, "When");
  // One family has replied: the site does not tell it of a change, and says so.
  await expect(panel.getByText("1 family has replied. Tell them of a change of day, time, or place.")).toBeVisible();
  // A day years back: the last day, moved with it, would be past. Refused at the day, with what to do.
  await typeAndLeave(panel, "Day", "2025-10-10");
  await expect(panel.getByRole("alert")).toHaveText("The last day would be past. Pick a later day, or change the last day first.");
  await expect(panel.getByLabel("Day", { exact: true })).toHaveAttribute("aria-invalid", "true");
  // The box keeps the host's day, the cursor is not pulled back into it, and nothing is taken.
  await expect(panel.getByLabel("Day", { exact: true })).toHaveValue("2025-10-10");
  await expect(panel.getByLabel("Day", { exact: true })).not.toBeFocused();
  await expect(page.locator(".card .when")).toContainText("Friday, October 3, 2031, at 6 pm Central");
  await expect(rowSays(panel, 1)).toHaveText("When Friday, October 3, 2031, at 6 pm Central");
  // A week later, past the invitation's last day: reply by and the last day move a week too, and the row says so.
  await typeAndLeave(panel, "Day", "2031-10-10");
  await expect(panel.locator(".event-followed")).toHaveText("Reply by and the last day moved with it: September 27 and October 11.");
  await expect(changed).toHaveText("Changed.");
  await expect(rowSays(panel, 6)).toHaveText("Reply by · changed September 27, 2031");
  await expect(rowSays(panel, 7)).toHaveText("Last day of the invitation · changed October 11, 2031");
  await expect(panel.getByText("Guests still see the saved version.")).toBeVisible();
  // The host's own card follows at once, while the row is open; so does the row's own line.
  await expect(page.locator(".card .when")).toContainText("Friday, October 10, 2031, at 6 pm Central");
  await expect(rowSays(panel, 1)).toHaveText("When · changed Friday, October 10, 2031, at 6 pm Central");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  // The zone goes into the draft when it is picked.
  await typeAndLeave(panel, "Time", "13:30");
  await panel.getByLabel("Time zone").selectOption({ label: "Eastern" });
  await expect(panel.locator(".event-reads")).toHaveText("Guests will read: Friday, October 10, 2031, at 1:30 pm Eastern");
  await expect(page.locator(".card .when")).toContainText("Friday, October 10, 2031, at 1:30 pm Eastern");
  // Enter in a box sends it.
  await openRow(panel, "Name");
  await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
  await panel.getByLabel("Name", { exact: true }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await openRow(panel, "Reply by");
  await typeAndLeave(panel, "Reply by", "2031-10-01");
  // The host is still in this box when Done is tapped: its words go into the draft too.
  await openRow(panel, "Where");
  await panel.getByLabel("Where").fill("At the Birch barn in Oak Hollow.");
  await panel.getByRole("button", { name: "Done" }).click();
  // The panel closes on the card as the draft has it, with the bar over it. The box that held the cursor is gone:
  // the cursor is on the bar, in Safari too.
  await expect(page.locator(".hostpanel")).toHaveCount(0);
  await expect(bar).toBeFocused();
  await expect(page.getByText("At the Birch barn in Oak Hollow.")).toBeVisible();
  // Nothing is saved yet: a guest sees the event as it was, and the message is the one before.
  const before = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await before.goto(`/?k=${GUEST_CODE}`);
  await expect(before.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await before.context().close();
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await expect(page.locator(".send-text")).toContainText("You're invited to Harvest Supper");
  // Save: all of it at once.
  await bar.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(rowSays(panel, 0)).toHaveText("Name Autumn Feast");
  await expect(rowSays(panel, 1)).toHaveText("When Friday, October 10, 2031, at 1:30 pm Eastern");
  await expect(rowSays(panel, 2)).toHaveText("Where At the Birch barn in Oak Hollow.");
  await expect(panel.locator(".event-rows button")).toHaveCount(0);
  // The message the host sends.
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await expect(page.locator(".send-text")).toContainText("You're invited to Autumn Feast at the Birch barn in Oak Hollow on Friday, October 10, 2031, at 1:30 pm Eastern. Kindly reply here by October 1:");
  // A guest who opens the link now.
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(guest.getByText("At the Birch barn in Oak Hollow.")).toBeVisible();
  await expect(guest.getByText("Kindly reply by October 1.")).toBeVisible();
  await guest.context().close();
});

// The host, 2026-10-18: "if I change the other dates first then it errors out and it's a mess". The other dates
// follow the day.
test("the day moves to Christmas Eve in one step: reply by and the last day follow it, and a guest sees the new days after Save", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "When");
  // Eighty-two days on, past both of the old dates: no refusal.
  await typeAndLeave(panel, "Day", "2031-12-24");
  await expect(panel.locator(".event-followed")).toHaveText("Reply by and the last day moved with it: December 11 and December 25.");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".card .when")).toContainText("Wednesday, December 24, 2031, at 6 pm Central");
  await panel.getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  // The saved event has the three new days: the last day too, which a guest does not read.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(rowSays(panel, 6)).toHaveText("Reply by December 11, 2031");
  await expect(rowSays(panel, 7)).toHaveText("Last day of the invitation December 25, 2031");
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.locator(".card .when")).toContainText("Wednesday, December 24, 2031, at 6 pm Central");
  await expect(guest.getByText("Kindly reply by December 11.")).toBeVisible();
  await guest.context().close();
});

test("a tap on another row of the Event panel sends what the open row's box holds; a day that is refused at that tap keeps its row open, and the second tap opens the other row", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  // The box is not left by hand: Safari keeps the cursor in a box when a button is tapped.
  await openRow(panel, "Name");
  await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
  await openRow(panel, "Host");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(rowSays(panel, 0)).toHaveText("Name · changed Autumn Feast");
  // One row is open at a time.
  await expect(panel.locator(".event-rows [aria-expanded=true]")).toHaveCount(1);
  await expect(panel.getByLabel("Name", { exact: true })).toHaveCount(0);
  // A tap on the open row closes it.
  await eventRow(panel, "Host").click();
  await expect(panel.locator(".event-rows [aria-expanded=true]")).toHaveCount(0);
  // A day that would take the last day into the past, and a tap on the row that would put it right. The host has
  // not read the reason yet: the row of the day stays open with it, and the other row does not open.
  await openRow(panel, "When");
  await panel.getByLabel("Day", { exact: true }).fill("2025-10-10");
  await eventRow(panel, "Last day of the invitation").click();
  await expect(panel.getByRole("alert")).toHaveText("The last day would be past. Pick a later day, or change the last day first.");
  await expect(eventRow(panel, "When")).toHaveAttribute("aria-expanded", "true");
  await expect(eventRow(panel, "Last day of the invitation")).toHaveAttribute("aria-expanded", "false");
  await expect(panel.getByLabel("Day", { exact: true })).toHaveValue("2025-10-10");
  // The second tap is the way out.
  await openRow(panel, "Last day of the invitation");
  await expect(eventRow(panel, "When")).toHaveAttribute("aria-expanded", "false");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".card .when")).toContainText("Friday, October 3, 2031, at 6 pm Central");
});

// The server's answers to the Event panel's changes wait until the test lets them go, so that the test sets the
// order of a tap and an answer. The route stays: an answer that was let go is not lost on its way.
async function holdAnswers(page: Page) {
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  let sent = 0;
  await page.route("**/api/host/event/try", async (route) => {
    sent += 1;
    await held;
    await route.continue();
  });
  return { letGo, sent: () => sent };
}

test("the first change in the Event panel: the panel says so as the host makes it, and its answer moves no row under the host's next tap", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Who's invited");
  const pick = panel.getByLabel("Who's invited", { exact: true });
  const food = eventRow(panel, "Food");
  await food.scrollIntoViewIfNeeded();
  const answers = await holdAnswers(page);
  // A tap on a list puts the cursor in it; selectOption alone does not.
  await pick.focus();
  await pick.selectOption({ label: "Just one person" });
  // The words come in above the rows with the pick, before the answer.
  await expect(panel.getByText("Guests still see the saved version.")).toBeVisible();
  const aimed = await food.boundingBox();
  if (!aimed) throw new Error("the Food row has no box");
  // The host's finger is on its way to Food when the answer lands.
  answers.letGo();
  await expect(panel.getByRole("status")).toHaveText("Changed.");
  await expect(pick).toBeFocused();
  const after = await food.boundingBox();
  expect(Math.abs((after?.y ?? Number.POSITIVE_INFINITY) - aimed.y)).toBeLessThan(4);
  await page.mouse.click(aimed.x + aimed.width / 2, aimed.y + aimed.height / 2);
  await expect(panel.getByLabel("Food", { exact: true })).toBeVisible();
});

test("a pick of Who's invited keeps the open row where it was: the row it adds or takes away above, and the words that come, scroll the page as much", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Who's invited");
  const pick = panel.getByLabel("Who's invited", { exact: true });
  // The row in the middle of the screen, with page above it to scroll back to.
  await pick.evaluate((box) => window.scrollTo(0, box.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2));
  const top = async () => (await pick.boundingBox())?.y ?? Number.NaN;
  for (const label of ["Just one person", "Families"]) {
    const before = await top();
    await pick.focus();
    await pick.selectOption({ label });
    expect(Math.abs((await top()) - before), label).toBeLessThan(2);
    await expect(panel.getByRole("status")).toHaveText("Changed.");
    expect(Math.abs((await top()) - before), `${label}, after the answer`).toBeLessThan(2);
  }
});

test("the draft's only change put back: the words go as the host puts it back, and its answer moves no row under the host's next tap", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Who's invited");
  const pick = panel.getByLabel("Who's invited", { exact: true });
  const food = eventRow(panel, "Food");
  const said = panel.getByRole("status");
  const words = panel.getByText("Guests still see the saved version.");
  await food.scrollIntoViewIfNeeded();
  await pick.focus();
  await pick.selectOption({ label: "Just one person" });
  await expect(said).toHaveText("Changed.");
  await expect(words).toBeVisible();
  const answers = await holdAnswers(page);
  await pick.selectOption({ label: "Families" });
  // The draft has nothing now: the words go with the pick, before the answer.
  await expect.poll(answers.sent).toBe(1);
  await expect(said).toHaveText("");
  await expect(words).toHaveCount(0);
  const aimed = await food.boundingBox();
  if (!aimed) throw new Error("the Food row has no box");
  answers.letGo();
  await expect(said).toHaveText("Changed.");
  await expect(words).toHaveCount(0);
  const after = await food.boundingBox();
  expect(Math.abs((after?.y ?? Number.POSITIVE_INFINITY) - aimed.y)).toBeLessThan(4);
  await page.mouse.click(aimed.x + aimed.width / 2, aimed.y + aimed.height / 2);
  await expect(panel.getByLabel("Food", { exact: true })).toBeVisible();
});

test("Discard changes before the first change's answer: the cursor goes to Edit, and the next draft's first change leaves it in its box", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const edit = panel.getByRole("button", { name: "Edit" });
  await edit.click();
  await openRow(panel, "Where");
  const where = panel.getByLabel("Where", { exact: true });
  const answers = await holdAnswers(page);
  await where.fill("At the Birch barn in Oak Hollow.");
  await where.press("Enter");
  await expect.poll(answers.sent).toBe(1);
  await panel.getByRole("button", { name: "Discard changes" }).click();
  await expect(edit).toBeFocused();
  // The late answer belongs to the draft that ended.
  const late = page.waitForResponse("**/api/host/event/try");
  answers.letGo();
  await late;
  await edit.click();
  await openRow(panel, "Where");
  await where.fill("At the Birch barn in Oak Hollow.");
  await where.press("Enter");
  await expect(panel.getByRole("status")).toHaveText("Changed.");
  await expect(panel.getByText("Guests still see the saved version.")).toBeVisible();
  await expect(where).toBeFocused();
});

test("with Edit, a row of the Event panel and its boxes look as a question's do: the row's edge, the labels, and one height for words, a day, a time, and the zone list", async ({ page }) => {
  await openAsHost(page);
  const look = (what: Locator, ...names: string[]) =>
    what.evaluate((one, wanted) => {
      const style = getComputedStyle(one);
      return wanted.map((name) => style.getPropertyValue(name));
    }, names);
  const EDGE = ["border-top-width", "border-top-style", "border-top-color", "border-radius", "background-color"];
  const LABEL = ["font-size", "text-transform", "letter-spacing", "color"];
  const BOX = ["height", "font-size", "border-radius", "border-top-color", "background-color", "padding-left"];
  // A question, open.
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  let panel = page.locator(".hostpanel");
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.locator("button.question-line").nth(1).click();
  const question = {
    closed: await look(panel.locator(".question").first(), ...EDGE),
    open: await look(panel.locator(".question:has(> [aria-expanded=true])"), ...EDGE, "box-shadow"),
    label: await look(panel.locator(".menu-controls label").first(), ...LABEL),
    words: await look(panel.locator(".menu-controls input[type=text]"), ...BOX),
    line: await look(panel.locator("button.question-line").first(), "padding-top", "padding-left", "font-size"),
  };
  // The Event panel, with When open and then Name.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "When");
  expect(await look(panel.locator(".question").first(), ...EDGE)).toEqual(question.closed);
  expect(await look(panel.locator(".question:has(> [aria-expanded=true])"), ...EDGE, "box-shadow")).toEqual(question.open);
  expect(await look(eventRow(panel, "Name"), "padding-top", "padding-left", "font-size")).toEqual(question.line);
  // A row's name is in the small capitals of a label; so is each label of the open row.
  expect(await look(eventRow(panel, "Name").locator(".menu-label"), ...LABEL)).toEqual(question.label);
  for (const name of ["Day", "Time", "Time zone"]) {
    expect(await look(panel.locator(".menu-controls label", { hasText: new RegExp(`^${name}$`) }), ...LABEL)).toEqual(question.label);
    // A day, a time, and the zone list: the box of a question's words, in this browser.
    expect(await look(panel.getByLabel(name, { exact: true }), ...BOX)).toEqual(question.words);
  }
  await openRow(panel, "Name");
  expect(await look(panel.getByLabel("Name", { exact: true }), ...BOX)).toEqual(question.words);
});

test("the host types in a box of the Event panel and taps another tab: the words go into the draft and the card follows; a refusal is said in host mode", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  // No Done, and the box is not left by hand: Safari keeps the cursor in a box when a button is tapped.
  await openRow(page, "Name");
  await page.getByLabel("Name", { exact: true }).fill("Autumn Feast");
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
  // The message is the event in use until the draft is saved.
  await expect(page.locator(".send-text")).toContainText("You're invited to Harvest Supper at the Alder home");
  // The panel opens again on the draft, still editing.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(rowSays(page, 0)).toHaveText("Name · changed Autumn Feast");
  // A change that the server refuses after the panel is gone: host mode says which box and why, above the panels.
  await openRow(page, "When");
  await page.getByLabel("Day", { exact: true }).fill("2025-10-10");
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await expect(page.locator(".error[role=alert]")).toHaveText("Day was not changed. The last day would be past. Pick a later day, or change the last day first.");
  await expect(page.locator(".card .when")).toContainText("Friday, October 3, 2031, at 6 pm Central");
  // The next change that is taken takes the words away.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await openRow(page, "Host");
  await typeAndLeave(page.locator(".hostpanel"), "Host", "Bea Alder");
  await expect(page.locator(".hostpanel .menu-hint [role=status]")).toHaveText("Changed.");
  await expect(page.locator(".error[role=alert]")).toHaveCount(0);
});

test("the host taps Done and then another tab before the change's answer comes: that tab stays open", async ({ page, browserName }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await openRow(page, "Where");
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/api/host/event/try", async (route) => {
    await held;
    await route.continue();
  });
  await typeAndLeave(page.locator(".hostpanel"), "Where", "At the Birch barn.");
  await page.getByRole("button", { name: "Done" }).click();
  const replies = page.getByRole("button", { name: "Replies", exact: true });
  await replies.click();
  letGo();
  await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
  await expect(page.locator(".card")).toContainText("At the Birch barn.");
  await expect(replies).toHaveAttribute("aria-expanded", "true");
  // Safari does not focus a button on a click.
  if (browserName === "chromium") await expect(replies).toBeFocused();
});

test("two of the host's tabs each save a draft, one after the other, and the second does not put the first one's change back", async ({ page, browser, baseURL }) => {
  const other = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  for (const tab of [page, other]) {
    await openAsHost(tab);
    await tab.getByRole("button", { name: "Event", exact: true }).click();
    await tab.getByRole("button", { name: "Edit" }).click();
    await openRow(tab, "Name");
  }
  // The first tab changes the name, and saves it.
  await typeAndLeave(page.locator(".hostpanel"), "Name", "Autumn Feast");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  // The second tab's box still holds the old name. It changes only the place: a change names its own box alone.
  await expect(other.getByLabel("Name", { exact: true })).toHaveValue("Harvest Supper");
  await openRow(other, "Where");
  await typeAndLeave(other.locator(".hostpanel"), "Where", "At the Birch barn in Oak Hollow.");
  // Its draft is the event as it is now, with its own place: the first tab's name.
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await other.getByRole("button", { name: "Done" }).click();
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await other.getByRole("button", { name: "Event", exact: true }).click();
  await expect(rowSays(other, 0)).toHaveText("Name Autumn Feast");
  await expect(rowSays(other, 2)).toHaveText("Where At the Birch barn in Oak Hollow.");
  // A guest gets both.
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(guest.getByText("At the Birch barn in Oak Hollow.")).toBeVisible();
  await guest.context().close();
  await other.context().close();
});

test("Edit and Done are one button in one place in Event, Menu, and Questions", async ({ page }) => {
  await openAsHost(page);
  // Where the button's right edge and its top are, from the panel's own corner; with Edit, and then with Done.
  const places: number[][] = [];
  for (const name of ["Event", "Menu", "Questions"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const place = () =>
      page.locator(".hostpanel .edit[aria-pressed]").evaluate((button) => {
        const [at, panel] = [button.getBoundingClientRect(), (button.closest(".hostpanel") as Element).getBoundingClientRect()];
        return [Math.round(panel.right - at.right), Math.round(at.top - panel.top), Math.round(at.height)];
      });
    const edit = await place();
    await page.locator(".hostpanel").getByRole("button", { name: "Edit" }).click();
    await expect(page.locator(".hostpanel .edit[aria-pressed]")).toHaveText("Done");
    expect(await place()).toEqual(edit);
    places.push(edit);
    await page.locator(".hostpanel").getByRole("button", { name: "Done" }).click();
    // Done closes the Event panel on the card; in the other panels it ends Edit.
    if (name === "Event") await expect(page.locator(".hostpanel")).toHaveCount(0);
    else await expect(page.locator(".hostpanel .edit[aria-pressed]")).toHaveText("Edit");
  }
  expect(places[1]).toEqual(places[0]);
  expect(places[2]).toEqual(places[0]);
});

test("the bar's five buttons: one row on a desktop, three over two on the narrowest phone, each word on one line; the Event panel's rows and boxes are inside the panel", async ({ browser, baseURL }) => {
  ownSizeOnly();
  type Box = { left: number; right: number; top: number; height: number };
  const edges = (on: Page, what: string): Promise<Box[]> =>
    on.locator(what).evaluateAll((all) =>
      all.map((one) => {
        const at = one.getBoundingClientRect();
        return { left: at.left, right: at.right, top: Math.round(at.top), height: Math.round(at.height) };
      }),
    );
  // The rows of buttons, as how many are in each; with every button inside the bar and one line high.
  const rows = async (on: Page) => {
    const [[bar], buttons] = [await edges(on, ".hostbar"), await edges(on, ".host-panel")];
    for (const button of buttons) {
      expect(button.left).toBeGreaterThanOrEqual(bar.left);
      expect(button.right).toBeLessThanOrEqual(bar.right);
      expect(button.height).toBe(buttons[0].height);
    }
    const tops = [...new Set(buttons.map((one) => one.top))];
    return tops.map((top) => buttons.filter((one) => one.top === top).length);
  };
  const wide = await (await browser.newContext({ ...STILL, baseURL, viewport: { width: 1280, height: 800 } })).newPage();
  await openAsHost(wide);
  expect(await rows(wide)).toEqual([5]);
  await wide.context().close();

  const context = await browser.newContext({ ...STILL, baseURL, viewport: { width: 320, height: 568 }, hasTouch: true });
  const page = await context.newPage();
  await openAsHost(page);
  expect(await rows(page)).toEqual([3, 2]);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  // The rows, and the boxes that the host sees in an open one: the file box of "Choose a picture" is behind its
  // button, with no size.
  const BOXES = ".event-rows > li, .event-rows .menu-controls input:not([hidden]), .event-rows .menu-controls select";
  const TYPED = ".event-rows .menu-controls input:not([hidden]), .event-rows .menu-controls select";
  const [panel] = await edges(page, ".hostpanel");
  for (const [row, boxes] of [["When", 3], ["Where", 1], ["Picture", 0]] as const) {
    await openRow(page, row);
    await expect(page.locator(TYPED)).toHaveCount(boxes);
    for (const box of await edges(page, BOXES)) {
      expect(box.left).toBeGreaterThanOrEqual(panel.left);
      expect(box.right).toBeLessThanOrEqual(panel.right);
    }
    // 16px or more in each box: a phone does not zoom in on it.
    const sizes = await page.locator(TYPED).evaluateAll((all) => all.map((one) => Number.parseFloat(getComputedStyle(one).fontSize)));
    expect(Math.min(16, ...sizes)).toBeGreaterThanOrEqual(16);
  }
  // The page did not grow sideways for a row.
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await context.close();
});

test("on a phone, a practice run that the host starts from the foot of the card opens at the top of the form", async ({ browser, baseURL }) => {
  await aGuestReplies(browser, baseURL, YES);
  const context = await browser.newContext({ ...STILL, baseURL, viewport: { width: 390, height: 664 }, hasTouch: true });
  const page = await context.newPage();
  await openAsHost(page);
  // The button is at the foot of the host's own card: the host has scrolled down to it.
  const start = page.getByRole("button", { name: "Practice run" });
  await start.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await start.tap();
  await expect(page.getByText("Practice run. Nothing is saved, and no one else sees it.")).toBeVisible();
  // The form is short, and the page keeps room to scroll under it: it must not stay where the card was left.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByText("Can you make it?")).toBeInViewport();
  await context.close();
});

test("a practice run: the host goes through the guest's form, sees what a guest would get, and nothing is saved", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  const before = await (await page.request.get("/api/host")).json();
  await page.getByRole("button", { name: "Practice run" }).click();
  const banner = page.getByText("Practice run. Nothing is saved, and no one else sees it.");
  await expect(banner).toBeVisible();
  // The form a guest gets: the same questions, and the dishes with what is taken.
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Zztest");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Three of us");
  await page.getByRole("button", { name: "Next" }).click();
  // Salad is the Birch family's: it is crossed out here too, as for a guest.
  await expect(page.locator('#dishes label.taken:has(input[value="salad"])')).toBeVisible();
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  // What a guest would get: the thanks, and the table with the practice family's own plate. The banner stays.
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await expect(banner).toBeVisible();
  await expect(page.locator(".plate.mine .what")).toHaveText(["Rolls and butter"]);
  await expect(page.locator(".plate.mine .who")).toHaveText(["Zztest"]);
  // Nothing is saved: the host's view is as it was, and the real guest's table has no practice plate.
  expect(await (await page.request.get("/api/host")).json()).toEqual(before);
  await birch.reload();
  await expect(birch.locator(".plate .who")).not.toContainText(["Zztest"]);
  // Back to the table ends the practice run: the plate is gone.
  await page.getByRole("button", { name: "Back to the table" }).click();
  await expect(banner).toHaveCount(0);
  await expect(page.locator(".plate .who")).toHaveText(["Alder", "Alder", "Birch"]);
  // A reload in the middle of a practice run ends it too.
  await page.getByRole("button", { name: "Practice run" }).click();
  await expect(banner).toBeVisible();
  await page.reload();
  await expect(page.getByText("Host mode")).toBeVisible();
  await expect(banner).toHaveCount(0);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".household-row .household-name")).toHaveText(["Birch"]);
  await birch.context().close();
});

test("see it as a guest ends host mode in this browser, and shows the invitation as a guest gets it", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  const asGuest = page.getByRole("button", { name: "See it as a guest" });
  // The admin comes back by the admin link.
  const question = page.getByRole("group", { name: /^This leaves host mode in this browser\. To come back, open your admin link again\./ });
  // A tap only asks. Stay, and Escape, keep host mode, and the focus goes back to the button.
  await asGuest.click();
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Stay" }).click();
  await expect(question).toHaveCount(0);
  await expect(asGuest).toBeFocused();
  await asGuest.click();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(asGuest).toBeFocused();
  // A click on the question's empty part, right of its buttons, takes the focus off it. Escape is still Stay.
  await asGuest.click();
  const room = await question.boundingBox();
  await question.click({ position: { x: (room?.width ?? 0) - 4, y: (room?.height ?? 0) - 4 } });
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(asGuest).toBeFocused();
  await expect(page.locator(".hostbar")).toBeVisible();
  expect((await page.request.get("/api/host")).status()).toBe(200);
  await asGuest.click();
  await question.getByRole("button", { name: "Leave host mode" }).click();
  // The guest's page: the form, no bar, and no code left in the address.
  await expect(page.getByText("Can you make it?")).toBeVisible();
  await expect(page.locator(".hostbar")).toHaveCount(0);
  expect(new URL(page.url()).search).toBe("");
  expect((await page.request.get("/api/host")).status()).toBe(403);
  // The host link brings host mode back.
  await openAsHost(page);
  await expect(page.locator(".hostbar")).toBeVisible();
});

test("the tiles' numbers stand on one line at the top, and each word in the middle of the space under its number", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies" }).click();
  // On a phone "Not coming" takes two lines, and every tile is as tall as it.
  const tiles = await page.locator(".tiles li").evaluateAll((all) =>
    all.map((tile) => {
      const [number, word] = [tile.querySelector("b"), tile.querySelector("span")] as Element[];
      const words = document.createRange();
      words.selectNodeContents(word);
      const [top, under, text, room] = [tile.getBoundingClientRect().top, number.getBoundingClientRect().bottom, words.getBoundingClientRect(), word.getBoundingClientRect()];
      // Where the number starts; the space over the words (from the number) and under them (to the foot of their room).
      return [number.getBoundingClientRect().top - top, text.top - under, room.bottom - text.bottom];
    }),
  );
  expect(tiles.length).toBe(4);
  for (const [numberTop, over, under] of tiles) {
    expect(Math.abs(numberTop - tiles[0][0])).toBeLessThanOrEqual(1);
    expect(Math.abs(over - under)).toBeLessThanOrEqual(3);
  }
});

// The UX review of 2026-11-25, items 1, 13, and 10.
const setEvent = (columns: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set ${columns} where id=1`], { env: onThisMachine(), stdio: "pipe" });
const replies = (page: Page) => page.locator('.hostpanel[aria-label="Replies"]');

test("with no food, each tile has a word of its own: the fourth says people", async ({ page }) => {
  setEvent("meal='none'");
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".tiles li span")).toHaveText(["replied", "coming", "not coming", "people"]);
  await expect(page.locator(".tiles .people")).toHaveAttribute("aria-label", "0 people coming");
});

// The UX pass of 2026-11-27, group 3: a head that fits one guest, and Friends' words.
test("a host of just one person sees that one guest: no tiles, no count, no own row, no household or family word", async ({ page, browser, baseURL }) => {
  setEvent("meal='none', gathering='one'");
  await (await aGuestReplies(browser, baseURL, { coming: true, household: "Rowan" })).context().close();
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // The guest is in the list: no button over it, also after the reply (review 1 of #277).
  await expect(replies(page).locator(".household-row")).toHaveCount(1);
  await expect(replies(page).getByRole("button", { name: "Reply for your guest" })).toHaveCount(0);
  await expect(replies(page).locator(".tiles, .at-table, .own-household, .invited-line")).toHaveCount(0);
  await expect(replies(page).getByRole("button", { name: "Open all" })).toHaveCount(0);
  await expect(replies(page).getByRole("checkbox", { name: "Email me when they reply" })).toBeVisible();
  await replies(page).getByRole("button", { name: "Edit" }).click();
  await expect(replies(page).getByLabel("Your guest's name")).toBeVisible();
  await expect(replies(page).getByLabel("How many of you are coming")).toHaveCount(0);
  expect(await replies(page).innerText()).not.toMatch(/household|famil|not set|Edit to add yourself/i);
  // Event: the host is one row, with the name at the table under it.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const event = page.locator('.hostpanel[aria-label="Event"]');
  await expect(event.locator(".menu-label")).not.toContainText(["Your name at the table"]);
  await expect(event.locator(".event-rows > li").filter({ hasText: /^Host/ })).toHaveText("Host Ann AlderAt the table: Alder");
});

test("a host of friends reads no household word anywhere in host mode, in words or in a control's name", async ({ page, browser, baseURL }) => {
  setEvent("gathering='friends', host_headcount=2");
  await (await aGuestReplies(browser, baseURL, { ...YES, household: "Alder" })).context().close();
  await openAsHost(page);
  // Every word on the page, and every name and hint a control has.
  const words = () =>
    page.evaluate(() =>
      [
        document.body.innerText,
        ...[...document.querySelectorAll("[aria-label], [placeholder], [title]")].flatMap((one) =>
          ["aria-label", "placeholder", "title"].map((name) => one.getAttribute(name) ?? ""),
        ),
      ].join("\n"),
    );
  expect(await words()).not.toMatch(/household/i);
  for (const name of await page.locator(".host-panel").allTextContents()) {
    await page.getByRole("button", { name, exact: true }).click();
    const panel = page.locator(".hostpanel");
    await expect(panel).toHaveCount(1);
    expect([name, await words()]).not.toEqual([name, expect.stringMatching(/household/i)]);
    const edit = panel.getByRole("button", { name: "Edit", exact: true });
    if (await edit.count()) {
      await edit.click();
      // Event: open each row that has help to read.
      for (const row of name === "Event" ? ["Your name at the table", "Who's invited"] : [])
        await panel.getByRole("button", { name: new RegExp(`^${row} `) }).click();
      expect([name, "Edit", await words()]).not.toEqual([name, "Edit", expect.stringMatching(/household/i)]);
    }
    await page.reload();
    await expect(page.locator(".host-panel").first()).toBeVisible();
  }
  // The server's warning of a count twice, too.
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(replies(page).getByRole("alert")).toHaveText(
    "The Alder reply (2 people) has your own name. If it is you, you are counted twice: take your own number away, or delete that reply.",
  );
});

test("the host's tools at the card's foot are outlined buttons a finger tall; Reply for a family in Replies opens the form, the cursor in it", async ({ page }) => {
  await openAsHost(page);
  const tools = page.getByRole("group", { name: "Host tools" }).getByRole("button");
  await expect(tools).toHaveText(["Reply for a family", "View as a family", "Practice run"]);
  for (const box of await tools.evaluateAll((all) => all.map((button) => button.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44);
  expect(await tools.first().evaluate((button) => getComputedStyle(button).fontStyle)).toBe("normal");
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const inPanel = replies(page).getByRole("button", { name: "Reply for a family" });
  expect((await inPanel.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await inPanel.click();
  await expect(replies(page)).toHaveCount(0);
  const yes = page.getByRole("radio", { name: "Yes" });
  await expect(yes).toBeFocused();
  await expect(page.locator("#reply-form")).toBeInViewport();
});

test("each Reply for a family, in Replies and in the Host tools, brings the page to the form, the cursor on its first field", async ({ page }) => {
  // A short window (a phone held sideways): the form is out of view under the panel or above the foot.
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 390, height: 420 });
  await openAsHost(page);
  // The form's top is at the window's top, or the page is as far down as it goes: the form is the end of the card.
  const atTheForm = () =>
    page.locator("#reply-form").evaluate((form) => {
      const top = form.getBoundingClientRect().top;
      return top >= -1 && (top <= 20 || window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 1);
    });
  const yes = page.getByRole("radio", { name: "Yes" });
  const tools = page.getByRole("group", { name: "Host tools" });
  for (const from of ["Replies", "Host tools"]) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    if (from === "Replies") {
      await page.getByRole("button", { name: "Replies", exact: true }).click();
      await replies(page).getByRole("button", { name: "Reply for a family" }).click();
    } else await tools.getByRole("button", { name: "Reply for a family" }).click();
    await expect(yes, `${from}: the cursor on the first field`).toBeFocused();
    await expect.poll(atTheForm, { message: `${from}: the page at the form` }).toBe(true);
    await page.getByRole("button", { name: "Back to the table" }).click();
  }
});

test("a panel's first line starts at the same height in Event, Links, Menu, and Questions", async ({ page }) => {
  await openAsHost(page);
  const tops: number[] = [];
  for (const panel of ["Event", "Links", "Menu", "Questions"]) {
    await page.getByRole("button", { name: panel, exact: true }).click();
    // From the panel's edge to the top of its first line of words.
    tops.push(
      await page.locator(".hostpanel").evaluate((one) => {
        const title = one.querySelector(".links-title") as HTMLElement;
        return Math.round(title.getBoundingClientRect().top - one.getBoundingClientRect().top);
      }),
    );
    await page.getByRole("button", { name: panel, exact: true }).click();
  }
  // Menu and Questions have an Edit button beside the title, which is a little taller than a line of words: a
  // few pixels, not the space of a line.
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(6);
});

test("in Menu, a tap on the count shows only the dishes that nobody brings yet", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const count = page.getByRole("button", { name: "5 of 8 still open: show only these" });
  await expect(count).toHaveText("5 of 8 still open");
  const names = () => page.locator(".menu-card .menu-dish").allTextContents();
  expect((await names()).length).toBe(9);
  await count.click();
  // On, the same button says what the next tap does.
  const all = page.getByRole("button", { name: "Show all dishes" });
  await expect(all).toHaveClass("open-count");
  // The host's two, the salad that the Birch family brings, and "Other" are gone from view.
  expect(await names()).toEqual(["Mashed potatoes", "Rolls and butter", "Pumpkin pie", "Another dessert", "Drinks"]);
  await expect(page.locator(".hostpanel .menu-hint")).toHaveText("Only the dishes that nobody brings yet.");
  // The title, the count, and Edit stay on one line beside each other, on a phone too.
  const row = await page.locator(".households-head").evaluate((one) => [...one.querySelectorAll(".open-count, .edit")].map((part) => Math.round(part.getBoundingClientRect().top + part.getBoundingClientRect().height / 2)));
  expect(Math.abs(row[0] - row[1])).toBeLessThanOrEqual(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await all.click();
  expect((await names()).length).toBe(9);
  await birch.context().close();
});

// How a word that is a button looks: its colour, slant, weight, and line under it. Not its size: Menu's count is
// small, so that the title, the count, and Edit share one line on a phone.
const linkLook = (word: Locator) =>
  word.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.color, style.fontStyle, style.fontWeight, style.textDecorationLine, style.textUnderlineOffset, style.backgroundColor].join(" | ");
  });

test("Menu's count is a link as Replies' Open all is: the same colour, slant, and line; on, its words change to Show all dishes in the same look", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const openAll = page.getByRole("button", { name: "Open all" });
  const theLink = await linkLook(openAll);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const count = page.getByRole("button", { name: "5 of 8 still open: show only these" });
  expect(await linkLook(count)).toBe(theLink);
  // On, its words say so, in the same look: a line from 1 px to 2 px was hard to see (review of #276), and bold would be
  // wider, and move the count under the title.
  await count.click();
  const all = page.getByRole("button", { name: "Show all dishes" });
  await expect(all).toHaveText("Show all dishes");
  expect(await linkLook(all)).toBe(theLink);
  await birch.context().close();
});

// What a mark is drawn as: its ground, its edge, and the colour of its words.
const markLook = (mark: Locator) =>
  mark.evaluate((el) => {
    const style = getComputedStyle(el);
    return { ground: style.backgroundColor, edge: style.borderTopStyle === "none" ? "0px" : style.borderTopWidth, words: style.color };
  });
const CLEAR = "rgba(0, 0, 0, 0)";

test("each mark says one thing: a reply is a filled pill, the host's own number plain words, and a question's setting an outlined tag", async ({ page, browser, baseURL }) => {
  const birch = await aGuestReplies(browser, baseURL, YES);
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("How many people your own household is").fill("2");
  await page.getByLabel("How many people your own household is").blur();
  await expect(page.locator(".tiles .people")).toHaveText("4 people");
  await page.getByRole("button", { name: "Done" }).click();
  const coming = await markLook(page.locator(".households").getByText("Coming, 2", { exact: true }));
  const own = await markLook(page.locator(".own-household").getByText("2 people", { exact: true }));
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  const required = await markLook(page.locator(".questions li", { hasText: "Can you make it?" }).getByText("required", { exact: true }));
  // The reply alone is filled: green, with no edge.
  expect(coming.ground).not.toBe(CLEAR);
  expect(coming.edge).toBe("0px");
  // The host's own number is words on the row, with no ground and no edge.
  expect(own).toMatchObject({ ground: CLEAR, edge: "0px" });
  // A question's setting has an edge and no ground.
  expect(required.ground).toBe(CLEAR);
  expect(required.edge).not.toBe("0px");
  await birch.context().close();
});

// The colours of a picture at some points, as the page's own browser reads it from this site. A point is a part
// of the picture's width and of its height.
async function coloursOf(page: Page, address: string, points: Array<[number, number]>) {
  return page.evaluate(
    async ([address, points]) => {
      const picture = new Image();
      // By an address that this page has not asked for before: a page keeps a picture that it has loaded, also
      // one that no cache may keep. (That is why the page itself asks by the picture's mark after a change.)
      // An address that this browser made for a picture of its own ("blob:") is read as it is.
      picture.src = address.startsWith("blob:") ? address : `${address}?asked=${Math.random()}`;
      await picture.decode();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [picture.naturalWidth, picture.naturalHeight];
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.drawImage(picture, 0, 0);
      const colours = (points as Array<[number, number]>).map(([x, y]) => Array.from(ctx.getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1).data.slice(0, 3)));
      return { size: [canvas.width, canvas.height], colours };
    },
    [address, points] as const,
  );
}

// A made-up picture, drawn in the page: a pale sky over a green lawn, and on the lawn a white plate with black
// marks. The plate is from 0.4375 to 0.5625 of the width, and from 0.667 to 0.75 of the height.
const aYard = (page: Page) =>
  page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1600, 1200];
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = "rgb(207, 227, 245)";
    ctx.fillRect(0, 0, 1600, 600);
    ctx.fillStyle = "rgb(63, 122, 58)";
    ctx.fillRect(0, 600, 1600, 600);
    ctx.fillStyle = "rgb(255, 255, 255)";
    ctx.fillRect(700, 800, 200, 100);
    ctx.fillStyle = "rgb(0, 0, 0)";
    for (const left of [730, 780, 830]) ctx.fillRect(left, 820, 25, 60);
    const made = await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob as Blob), "image/png"));
    return Array.from(new Uint8Array(await made.arrayBuffer()));
  });

test("the host puts a picture of their own behind the card, with the evening look and a hidden spot; the page and a guest's browser show it after Save; the built-in one comes back the same way", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  const drawn = await aYard(page);
  const [sky, plate, mark, lawn]: Array<[number, number]> = [
    [0.5, 0.02],
    [0.55, 0.7],
    [0.4625, 0.7],
    [0.3, 0.7],
  ];
  const builtIn = await coloursOf(page, "/api/photo", [sky, plate]);

  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await expect(rowSays(panel, 11)).toHaveText("Picture The built-in picture");
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(drawn) });
  // The reminder is there before anything is sent.
  await expect(panel.getByText("Guests see this picture. Check for a house number, a licence plate, a face.")).toBeVisible();
  await expect(panel.getByRole("img", { name: "The picture as guests will see it" })).toBeVisible();
  await expect(panel.getByRole("img", { name: /the part of the picture behind the card/ })).toHaveCount(2);
  // The picture and the two frames are inside the open row, on a phone too, each frame in its own shape.
  const row = (await panel.locator(".question:has(> [aria-expanded=true])").boundingBox()) as { x: number; width: number };
  const drawings = await panel.locator(".picture-editor canvas").evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map((at) => ({ left: at.left, right: at.right, shape: at.width / at.height })));
  expect(drawings).toHaveLength(3);
  for (const one of drawings) {
    expect(one.left).toBeGreaterThanOrEqual(row.x);
    expect(one.right).toBeLessThanOrEqual(row.x + row.width);
  }
  expect(Math.abs(drawings[1].shape - 78 / 169)).toBeLessThan(0.02);
  expect(Math.abs(drawings[2].shape - 192 / 120)).toBeLessThan(0.03);
  // Done does not put a chosen picture into the draft, as it does a box, and does not drop it without a word
  // either. The same for a tap on another row: the Picture row stays open.
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel.getByRole("alert")).toHaveText('Tap "Try it on the page" to put this picture in your changes, or "Not this one".');
  await expect(panel.getByRole("button", { name: "Done" })).toBeVisible();
  await eventRow(panel, "Name").click();
  await expect(panel.getByRole("alert")).toHaveText('Tap "Try it on the page" to put this picture in your changes, or "Not this one".');
  await expect(eventRow(panel, "Picture")).toHaveAttribute("aria-expanded", "true");
  await expect(eventRow(panel, "Name")).toHaveAttribute("aria-expanded", "false");
  await panel.getByLabel("Evening look").check();
  // A spot over the plate, by the keyboard: a little wider and higher than the plate, and down to it.
  await panel.getByRole("button", { name: "Hide a spot" }).click();
  const spot = panel.getByRole("button", { name: /^Hidden spot 1/ });
  await spot.focus();
  for (const [key, times] of [["Shift+ArrowRight", 2], ["Shift+ArrowDown", 4], ["ArrowLeft", 1], ["ArrowDown", 19]] as const) for (let n = 0; n < times; n += 1) await spot.press(key);
  // A second spot, moved by the mouse and sized by its corner; then taken away again.
  await panel.getByRole("button", { name: "Hide a spot" }).click();
  const second = panel.getByRole("button", { name: /^Hidden spot 2/ });
  const whole = (await panel.locator(".picture-whole").boundingBox()) as { width: number; height: number };
  const place = async () => {
    const at = (await second.boundingBox()) as { x: number; y: number; width: number; height: number };
    return { ...at, middle: [at.x + at.width / 2, at.y + at.height / 2] as const };
  };
  const before = await place();
  await page.mouse.move(...before.middle);
  await page.mouse.down();
  await page.mouse.move(before.middle[0] - whole.width * 0.2, before.middle[1] - whole.height * 0.2, { steps: 4 });
  await page.mouse.up();
  const after = await place();
  // To within two points: a browser places a box on whole points.
  const near = (one: number, other: number) => expect(Math.abs(one - other)).toBeLessThanOrEqual(2);
  near(before.x - after.x, whole.width * 0.2);
  near(before.y - after.y, whole.height * 0.2);
  near(after.width, before.width);
  // The mouse reaches only what is in the window: the spot may have gone up past its top edge.
  await panel.locator(".picture-whole").scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector(".picture-whole")?.scrollIntoView({ block: "center" }));
  const sized = await place();
  const corner = (await second.locator(".spot-corner").boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + corner.width / 2 + whole.width * 0.1, corner.y + corner.height / 2, { steps: 4 });
  await page.mouse.up();
  near((await place()).width - sized.width, whole.width * 0.1);
  await panel.getByRole("button", { name: "Remove spot 2" }).click();
  await expect(panel.getByRole("button", { name: /^Hidden spot/ })).toHaveCount(1);
  // The spot is inside the picture, and the page did not grow sideways for it.
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(rowSays(panel, 11)).toHaveText("Picture Your own picture");
  await expect(panel.locator(".event-rows img")).toHaveAttribute("src", /api\/photo\?v=[0-9a-f]{12}/);

  // The host's own page shows it behind the card with no reload: it asks again, by the new picture's mark.
  await expect(page.locator(".bg")).toHaveCSS("background-image", /api\/photo\?v=[0-9a-f]{12}/);
  // What is kept: the picture's own size; the sky in evening blue; and where the plate was, the lawn around it.
  const kept = await coloursOf(page, "/api/photo", [sky, plate, mark, lawn]);
  expect(kept.size).toEqual([1600, 1200]);
  const [top, wasWhite, wasBlack, beside] = kept.colours;
  // The pale sky (207, 227, 245) times the evening's (0.2, 0.25, 0.48) at the top: about (41, 57, 118).
  expect(top[0]).toBeLessThan(70);
  expect(top[2]).toBeGreaterThan(top[0] + 40);
  for (const was of [wasWhite, wasBlack]) for (const part of [0, 1, 2]) expect(Math.abs(was[part] - beside[part])).toBeLessThan(20);
  // The built-in picture is another one.
  expect(kept.colours.slice(0, 2)).not.toEqual(builtIn.colours);

  // A guest's browser gets the same picture, at the plain address.
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await coloursOf(guest, "/api/photo", [sky, plate, mark, lawn])).toEqual(kept);

  // The built-in picture is a change of the draft too: the host's page shows it at once, and a guest's next load
  // after Save.
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  await panel.getByRole("button", { name: "Use the built-in picture" }).click();
  await expect(panel.getByText("The built-in picture is in your changes.")).toBeVisible();
  await expect(rowSays(panel, 11)).toHaveText("Picture · changed The built-in picture");
  await expect(page.locator(".bg")).toHaveCSS("background-image", /api\/photo\?v=built-in/);
  expect(await coloursOf(guest, "/api/photo", [sky, plate, mark, lawn])).toEqual(kept);
  await panel.getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(rowSays(panel, 11)).toHaveText("Picture The built-in picture");
  expect(await coloursOf(guest, "/api/photo", [sky, plate])).toEqual(builtIn);
  await guest.context().close();
});

test("the host downloads the picture in use: the built-in one, then the host's own, each as guests get it and named for the event", async ({ page }) => {
  // A browser with no share sheet for files, as a computer's: the link downloads.
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "canShare");
  });
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  const link = panel.getByRole("link", { name: "Download this picture" });
  await expect(panel.getByText("Save Image puts it in Photos.")).toHaveCount(0);
  // The row's buttons and the link stay in the page's width, on a phone too.
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  const download = async () => {
    const [got] = await Promise.all([page.waitForEvent("download"), link.click()]);
    const bytes = await readFile(await got.path());
    const sent = await (await page.request.get("/api/photo")).body();
    return { name: got.suggestedFilename(), same: Buffer.compare(bytes, sent) === 0, size: bytes.length };
  };
  const builtIn = await download();
  expect(builtIn).toMatchObject({ name: "harvest-supper-picture.jpg", same: true });

  // A picture of the host's own: the link gives it, as the server keeps it.
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  // While a chosen picture is open, it is not the picture in use: no link. Nor while the draft has it.
  await expect(link).toHaveCount(0);
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await openRow(panel, "Picture");
  await expect(panel.getByRole("button", { name: "Try it on the page" })).toBeVisible();
  await expect(link).toHaveCount(0);
  // Saved: the link gives the host's own picture.
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  const own = await download();
  expect(own).toMatchObject({ name: "harvest-supper-picture.jpg", same: true });
  expect(own.size).not.toBe(builtIn.size);
});

test("on a phone that can share a picture, the link hands the picture in use to the share sheet, named for the event", async ({ page }) => {
  // A phone's share sheet, as a stand-in that keeps the file it was given: a test browser has no sheet of its own.
  await page.addInitScript(() => {
    const coarse = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => (query === "(pointer: coarse)" ? ({ matches: true } as MediaQueryList) : coarse(query));
    Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(Navigator.prototype, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        const [file] = data.files ?? [];
        (window as unknown as { shared: unknown }).shared = { name: file.name, type: file.type, bytes: Array.from(new Uint8Array(await file.arrayBuffer())) };
      },
    });
  });
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  await expect(panel.getByText("Save Image puts it in Photos.")).toBeVisible();
  let downloads = 0;
  page.on("download", () => {
    downloads += 1;
  });
  await panel.getByRole("link", { name: "Download this picture" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared?: unknown }).shared !== undefined)).toBe(true);
  const shared = (await page.evaluate(() => (window as unknown as { shared: { name: string; type: string; bytes: number[] } }).shared)) as { name: string; type: string; bytes: number[] };
  const sent = await (await page.request.get("/api/photo")).body();
  expect([shared.name, shared.type]).toEqual(["harvest-supper-picture.jpg", "image/jpeg"]);
  expect(Buffer.compare(Buffer.from(shared.bytes), sent)).toBe(0);
  expect(downloads).toBe(0);
});

test("a picture in the draft: only this browser shows it, a practice run keeps it, Keep editing opens its editor as it was, a Save that fails keeps it, and Save keeps it for guests", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  let sent = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/host/event/use")) sent += 1;
  });
  const sky: [number, number] = [0.5, 0.02];
  const builtIn = await coloursOf(page, "/api/photo", [sky]);
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  // The address of the picture behind the card, as the page shows it now.
  // (A soft glow is drawn over the picture, in the same rule: the picture is the address in it.)
  const behind = () => page.locator(".bg").evaluate((one) => /url\("?([^")]+)"?\)/.exec(getComputedStyle(one).backgroundImage)?.[1] ?? "");
  const bar = page.getByRole("group", { name: "Your changes" });
  const panel = page.locator('.hostpanel[aria-label="Event"]');

  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  await panel.getByLabel("Evening look").check();
  await panel.getByRole("button", { name: "Hide a spot" }).click();
  await panel.getByRole("button", { name: /^Hidden spot 1/ }).press("ArrowRight");
  const spotAt = () => panel.getByRole("button", { name: /^Hidden spot 1/ }).evaluate((one) => (one as HTMLElement).style.left);
  const placed = await spotAt();
  await panel.getByRole("button", { name: "Try it on the page" }).click();

  // The panel closes, and the bar over the card says what this is. Nothing was sent.
  await expect(page.locator(".hostpanel")).toHaveCount(0);
  await expect(bar).toContainText("Guests still see the saved version.");
  // The button that was pressed is gone: the cursor is on the bar, which a screen reader says with its words.
  await expect(bar).toBeFocused();
  await expect(bar).toHaveAccessibleDescription("Guests still see the saved version. Save to show them this one.");
  expect(await behind()).toMatch(/^blob:/);
  // What the page shows is the picture as it would be sent: the pale sky is evening blue.
  const tried = await coloursOf(page, await behind(), [sky]);
  expect(tried.size).toEqual([1600, 1200]);
  expect(tried.colours[0][0]).toBeLessThan(70);
  expect(tried.colours[0][2]).toBeGreaterThan(tried.colours[0][0] + 40);
  expect(sent).toBe(0);
  // A guest's browser still gets the built-in picture.
  expect(await coloursOf(guest, "/api/photo", [sky])).toEqual(builtIn);

  // A practice run, from the form to what a guest would get: the bar and the picture stay through it.
  await page.getByRole("button", { name: "Practice run" }).click();
  await expect(page.getByText("Practice run. Nothing is saved, and no one else sees it.")).toBeVisible();
  await expect(bar).toBeVisible();
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Zztest");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Three of us");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await expect(bar).toBeVisible();
  expect(await behind()).toMatch(/^blob:/);

  // Keep editing: the panel opens on the draft, and the picture's editor opens as the host left it. The page
  // still shows the draft's picture.
  await bar.getByRole("button", { name: "Keep editing" }).click();
  await expect(bar).toHaveCount(0);
  await expect(rowSays(panel, 11)).toHaveText("Picture · changed A picture you chose");
  await openRow(panel, "Picture");
  await expect(panel.getByLabel("Evening look")).toBeChecked();
  expect(await spotAt()).toBe(placed);
  expect(await behind()).toMatch(/^blob:/);

  // Into the draft again. The line breaks when the host saves: the bar says so, and the picture stays.
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(bar).toBeVisible();
  await page.route("**/api/host/event/use", (route) => route.abort());
  await bar.getByRole("button", { name: "Save changes" }).click();
  await expect(bar.getByRole("alert")).toHaveText("Something went wrong. Please try again.");
  expect(await behind()).toMatch(/^blob:/);
  await page.unroute("**/api/host/event/use");

  // Saved: the bar goes, the page says so and asks for the kept picture by its mark, and a guest's browser gets it.
  await bar.getByRole("button", { name: "Save changes" }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeFocused();
  await expect(page.locator(".bg")).toHaveCSS("background-image", /api\/photo\?v=[0-9a-f]{12}/);
  const kept = await coloursOf(guest, "/api/photo", [sky]);
  expect(kept.size).toEqual([1600, 1200]);
  expect(kept.colours[0][0]).toBeLessThan(70);
  expect(kept.colours[0][2]).toBeGreaterThan(kept.colours[0][0] + 40);
  await guest.context().close();
});

test("a draft with a picture comes back after a reload in the same tab, and the bar says so; a new tab starts with no draft", async ({ page }) => {
  await openAsHost(page);
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const bar = page.getByRole("group", { name: "Your changes" });
  const behind = () => page.locator(".bg").evaluate((one) => /url\("?([^")]+)"?\)/.exec(getComputedStyle(one).backgroundImage)?.[1] ?? "");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Name");
  await typeAndLeave(panel, "Name", "Autumn Feast");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  await panel.getByLabel("Evening look").check();
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(bar).toBeVisible();
  const sky: [number, number] = [0.5, 0.02];
  const evening = await coloursOf(page, await behind(), [sky]);
  // Another picture in its place, with no evening look: the last one chosen is the one kept.
  await bar.getByRole("button", { name: "Keep editing" }).click();
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(bar).toBeVisible();
  const before = await coloursOf(page, await behind(), [sky]);
  expect(before).not.toEqual(evening);
  // A computer asks before a reload with changes: the test says yes.
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByText("Host mode")).toBeVisible();
  await expect(bar).toContainText("Your unsaved changes are back. They change: Name, Picture. Guests still see the saved version.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect.poll(behind).toMatch(/^blob:/);
  expect(await coloursOf(page, await behind(), [sky])).toEqual(before);
  await bar.getByRole("button", { name: "Keep editing" }).click();
  await expect(rowSays(panel, 0)).toHaveText("Name · changed Autumn Feast");
  await expect(rowSays(panel, 11)).toHaveText("Picture · changed A picture you chose");
  // Another tab of the same browser starts with no draft.
  const other = await page.context().newPage();
  await openAsHost(other);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(other.getByRole("group", { name: "Your changes" })).toHaveCount(0);
  await other.close();
  // Discard: a reload after it brings nothing back.
  await page.getByRole("button", { name: "Discard changes" }).click();
  await page.reload();
  await expect(page.getByText("Host mode")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(bar).toHaveCount(0);
});

// A draft with a name and a chosen picture, kept in this tab.
async function aKeptDraftWithAPicture(page: Page) {
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Name");
  await typeAndLeave(panel, "Name", "Autumn Feast");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("event-draft:")).map((key) => JSON.parse(sessionStorage.getItem(key) as string).chosen))).toEqual([true]);
  page.on("dialog", (dialog) => dialog.accept());
}
const whatTheTabKeeps = (page: Page) =>
  page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("event-draft:")).map((key) => JSON.parse(sessionStorage.getItem(key) as string).tried));
const pictureSlots = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<IDBValidKey[]>((done) => {
        const opening = indexedDB.open("event-draft", 1);
        opening.onupgradeneeded = () => opening.result.createObjectStore("picture");
        opening.onsuccess = () => {
          const asked = opening.result.transaction("picture").objectStore("picture").getAllKeys();
          asked.onsuccess = () => {
            opening.result.close();
            done(asked.result);
          };
        };
      }),
  );
const aSavedEventThatIsPast = () =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set reply_by='2020-01-01', starts_at='2020-01-02 18:00+00', last_day='2020-01-03' where id=1"], { env: onThisMachine(), stdio: "pipe" });
const savedName = () =>
  execFileSync("psql", ["--quiet", "-At", DATABASE, "--command", "select name from events_event where id=1"], { env: onThisMachine(), encoding: "utf8" }).trim();
// The words go into the tab at the next page load, once, before the page's own code. The page open now forgets its
// empty draft a moment after its look ends, and in Safari's engine that can come after words written from here.
const keepWords = (page: Page, tried: object, id = 1) =>
  page.addInitScript(
    ([key, kept]) => {
      if (sessionStorage.getItem("words-from-the-test")) return;
      sessionStorage.setItem("words-from-the-test", "in");
      sessionStorage.setItem(key as string, JSON.stringify({ tried: kept, builtIn: false, chosen: false }));
    },
    [`event-draft:${id}`, tried],
  );
const pictureBehind = (page: Page) => page.locator(".bg").evaluate((one) => /url\("?([^")]+)"?\)/.exec(getComputedStyle(one).backgroundImage)?.[1] ?? "");

test("a draft that cannot come back on one reload comes back on the next, words and picture; until then the host is told, and cannot overwrite it", async ({ page }) => {
  await openAsHost(page);
  await aKeptDraftWithAPicture(page);
  const told = page.getByRole("alert").filter({ hasText: "Your unsaved changes could not be brought back." });

  await page.route("**/api/host/event/try", (route) => route.abort());
  await page.reload();
  await expect(told).toContainText("They are still kept in this tab.");
  expect(await whatTheTabKeeps(page)).toEqual([{ name: "Autumn Feast" }]);

  // The Event panel shows the event in use, and offers no way to start a draft over the kept one.
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(told).toBeVisible();
  expect(await whatTheTabKeeps(page)).toEqual([{ name: "Autumn Feast" }]);

  await page.unroute("**/api/host/event/try");
  await page.reload();
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect.poll(() => pictureBehind(page)).toMatch(/^blob:/);
  await expect(told).toHaveCount(0);
});

test("a restore that never gets an answer: after the time limit the page says so, wears the saved theme, and a late answer changes nothing", async ({ page }) => {
  test.setTimeout(60_000);
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast", theme: "christmas-santa" });
  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route("**/api/host/event/try", async (route) => {
    await answered;
    await route.continue().catch(() => {});
  });
  await page.reload();
  await expect(page.getByText("Host mode", { exact: false }).first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-occasion", "christmas");
  const told = page.getByRole("group", { name: "Your kept changes" }).getByRole("alert");
  await expect(told).toContainText("Check your connection, then try again.", { timeout: 20_000 });
  await expect(page.locator("html")).toHaveAttribute("data-occasion", "thanksgiving");
  answer();
  await page.waitForTimeout(300);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(told).toBeVisible();
  expect(await whatTheTabKeeps(page)).toEqual([{ name: "Autumn Feast", theme: "christmas-santa" }]);
});

test("Try again brings a held draft back in place, words and picture", async ({ page }) => {
  await openAsHost(page);
  await aKeptDraftWithAPicture(page);
  await page.route("**/api/host/event/try", (route) => route.abort());
  await page.reload();
  const held = page.getByRole("group", { name: "Your kept changes" });
  const again = held.getByRole("button", { name: "Try again" });
  expect((await again.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => {
    (window as unknown as { samePage: boolean }).samePage = true;
  });
  await page.unroute("**/api/host/event/try");
  await again.click();
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect.poll(() => pictureBehind(page)).toMatch(/^blob:/);
  await expect(held).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(true);
});

test("a saved last day in the past: the server's words are said, the host changes that day and saves, and the kept draft comes back", async ({ page }) => {
  const saved: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/host/event/use")) saved.push(request.postData() ?? "");
  });
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  aSavedEventThatIsPast();
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const held = page.getByRole("group", { name: "Your kept changes" });
  const said = held.getByRole("alert");
  await expect(said).toContainText("Last day of the invitation: That day is past");
  await expect(said).toContainText("discard");
  await expect(said).not.toContainText("connection");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Last day of the invitation");
  await typeAndLeave(panel, "Last day of the invitation", "2031-11-28");
  await panel.getByRole("button", { name: "Done" }).click();
  expect(await whatTheTabKeeps(page)).toEqual([{ name: "Autumn Feast" }]);
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back. They change: Name.");
  await expect(page.getByText("Your fix is saved. Guests see it at their next visit. Your kept changes are not saved.")).toBeVisible();
  await expect(held).toHaveCount(0);
  expect(saved.length).toBe(1);
  expect(saved[0]).not.toContain("Autumn Feast");
  expect(savedName()).toBe("Harvest Supper");
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([{ name: "Autumn Feast" }]);
});

test("Discard them with a fix open: the fix takes the kept draft's place, and a refused Save of a fix leaves both as they were", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  aSavedEventThatIsPast();
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const note = page.getByRole("group", { name: "Your kept changes" });
  const changes = page.getByRole("group", { name: "Your changes" });
  await expect(note.getByRole("alert")).toContainText("That day is past");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Last day of the invitation");
  await typeAndLeave(panel, "Last day of the invitation", "2031-11-28");
  await panel.getByRole("button", { name: "Done" }).click();
  await page.route("**/api/host/event/use", (route) => route.fulfill({ status: 500, body: "{}" }));
  await changes.getByRole("button", { name: "Save changes" }).click();
  await expect(changes.getByRole("alert")).toBeVisible();
  await expect(note).toBeVisible();
  expect(await whatTheTabKeeps(page)).toEqual([{ name: "Autumn Feast" }]);
  await page.unroute("**/api/host/event/use");
  await note.getByRole("button", { name: "Discard them" }).click();
  await expect(note).toHaveCount(0);
  await expect(page.getByText("Your kept changes are discarded.")).toBeVisible();
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([{ last_day: "2031-11-28" }]);
  await changes.getByRole("button", { name: "Save changes" }).click();
  await expect(changes).toHaveCount(0);
  expect(savedName()).toBe("Harvest Supper");
});

test("a stale tab's kept draft: the page says the server's words, and following them brings the draft back", async ({ page, context }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await openList(page);
  await page.getByRole("button", { name: "+ New invitation" }).click();
  await page.getByRole("button", { name: "Copy Harvest Supper" }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  // A new invitation has no name yet: its row says only that.
  await panel.getByRole("button", { name: /^Name( |$)/ }).click();
  await typeAndLeave(panel, "Name", "Christmas Eve");
  await panel.getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Name");
  await typeAndLeave(panel, "Name", "Christmas Dinner");
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([{ name: "Christmas Dinner" }]);

  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route("**/api/host/event/try", async (route) => {
    await answered;
    await route.continue();
  });
  await page.reload();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");
  const other = await context.newPage();
  await openAsHost(other);
  answer();
  const said = page.getByRole("group", { name: "Your kept changes" }).getByRole("alert");
  await expect(said).toContainText("This tab was showing Christmas Eve");
  await expect(said).toContainText("Tap Your invitations and choose Christmas Eve again.");
  await expect(said).not.toContainText("connection");

  await page.locator(".way-back").getByRole("button", { name: "Your invitations" }).click();
  await page.getByRole("button", { name: /^Christmas Eve/ }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Christmas Dinner");
});

test("a kept change refused while the Event panel is open: the panel shows the reason, and the words stay in its box", async ({ page }) => {
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast", reply_by: "2099-01-01" });
  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route("**/api/host/event/try", async (route) => {
    await answered;
    await route.continue();
  });
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(panel).toBeVisible();
  answer();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(panel.getByText("The day to reply by is after the event.")).toBeVisible();
  await expect(panel.getByLabel("Reply by")).toHaveValue("2099-01-01");
});

test("a picture that fails to decode once stays kept: a picture-only draft comes back on Try again", async ({ page }) => {
  await openAsHost(page);
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
  await expect.poll(() => pictureSlots(page)).toEqual(["1"]);
  page.on("dialog", (dialog) => dialog.accept());

  await page.addInitScript(() => {
    if (sessionStorage.getItem("fail-decode")) {
      sessionStorage.removeItem("fail-decode");
      const real = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = () => Promise.reject(new Error("no memory"));
      (window as unknown as { decodes: () => void }).decodes = () => {
        HTMLImageElement.prototype.decode = real;
      };
    }
  });
  await page.evaluate(() => sessionStorage.setItem("fail-decode", "1"));
  await page.reload();
  const held = page.getByRole("group", { name: "Your kept changes" });
  await expect(held.getByRole("alert")).toContainText("Your picture could not be read");
  expect(await pictureSlots(page)).toEqual(["1"]);
  await page.evaluate(() => (window as unknown as { decodes: () => void }).decodes());
  await held.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back.");
  await expect.poll(() => pictureBehind(page)).toMatch(/^blob:/);
});

test("the host can give up a draft that cannot come back: Discard forgets it, and Edit is there again", async ({ page }) => {
  await openAsHost(page);
  await aKeptDraftWithAPicture(page);
  await page.route("**/api/host/event/try", (route) => route.abort());
  await page.reload();
  expect(await pictureSlots(page)).toEqual(["1"]);
  const discard = page.getByRole("group", { name: "Your kept changes" }).getByRole("button", { name: "Discard them" });
  expect((await discard.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await discard.click();
  await expect(page.getByRole("status").filter({ hasText: "Your kept changes are discarded." })).toBeFocused();
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([]);
  await expect.poll(() => pictureSlots(page)).toEqual([]);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(page.locator('.hostpanel[aria-label="Event"]').getByRole("button", { name: "Edit" })).toBeVisible();
  await page.unroute("**/api/host/event/try");
  await page.reload();
  await expect(page.getByText("Host mode")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(page.getByRole("group", { name: "Your changes" })).toHaveCount(0);
});

// A route that holds each request to `path` until the test lets it go, by its number.
async function holdRequests(page: Page, path: string) {
  const held: Array<() => void> = [];
  await page.route(path, async (route) => {
    await new Promise<void>((go) => held.push(go));
    await route.continue();
  });
  return held;
}

test("Discard them during Try again ends that attempt for good: past the time limit no note comes, and the late answer brings nothing back", async ({ page }) => {
  test.slow();
  page.on("dialog", (dialog) => dialog.accept());
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  await page.route("**/api/host/event/try", (route) => route.abort());
  await page.reload();
  const note = page.getByRole("group", { name: "Your kept changes" });
  await expect(note.getByRole("alert")).toContainText("Check your connection");
  await page.unroute("**/api/host/event/try");
  const answers = await holdRequests(page, "**/api/host/event/try");
  await note.getByRole("button", { name: "Try again" }).click();
  await expect(note.getByRole("status")).toHaveText("Trying again…");
  await note.getByRole("button", { name: "Discard them" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your kept changes are discarded." })).toBeFocused();
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([]);
  await page.waitForTimeout(16_000);
  await expect(note).toHaveCount(0);
  for (const answer of answers) answer();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(page.getByRole("group", { name: "Your changes" })).toHaveCount(0);
  expect(await whatTheTabKeeps(page)).toEqual([]);
});

test("Discard them after the Save of a fix: the fix stays saved, and the kept draft does not come back", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  aSavedEventThatIsPast();
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const note = page.getByRole("group", { name: "Your kept changes" });
  await expect(note.getByRole("alert")).toContainText("That day is past");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Last day of the invitation");
  await typeAndLeave(panel, "Last day of the invitation", "2031-11-28");
  await panel.getByRole("button", { name: "Done" }).click();
  const answers = await holdRequests(page, "**/api/host/event/try");
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(note.getByRole("status")).toHaveText("Trying again…");
  await note.getByRole("button", { name: "Discard them" }).click();
  await expect(note).toHaveCount(0);
  for (const answer of answers) answer();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await whatTheTabKeeps(page)).toEqual([]);
});

test("Discard them when the host's data did not come: the page says so, the cursor goes there, and Try again loads host mode", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  await page.route("**/api/host", (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.reload();
  const note = page.getByRole("group", { name: "Your kept changes" });
  await expect(note.getByRole("alert")).toContainText("Host mode did not load");
  await note.getByRole("button", { name: "Discard them" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your kept changes are discarded." })).toBeFocused();
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([]);
  await page.unroute("**/api/host");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(page.getByRole("group", { name: "Your changes" })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Your kept changes are discarded." })).toBeFocused();
});

test("Discard them during a slow load: the late answer loads host mode with no draft, and no note says it is still kept", async ({ page }) => {
  test.slow();
  page.on("dialog", (dialog) => dialog.accept());
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  const answers = await holdRequests(page, "**/api/host");
  await page.reload();
  const note = page.getByRole("group", { name: "Your kept changes" });
  await expect(note.getByRole("status")).toContainText("still kept", { timeout: 20_000 });
  await note.getByRole("button", { name: "Discard them" }).click();
  await expect.poll(() => whatTheTabKeeps(page)).toEqual([]);
  await expect(page.getByText(/still kept/)).toHaveCount(0);
  answers[0]();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(page.getByRole("group", { name: "Your changes" })).toHaveCount(0);
  await expect(page.getByText(/still kept/)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Your kept changes are discarded." })).toBeFocused();
  expect(await whatTheTabKeeps(page)).toEqual([]);
});

test("a slow load with no draft says no fault; Try again keeps the first read, whose late answer loads host mode", async ({ page }) => {
  test.slow();
  await openAsHost(page);
  const answers = await holdRequests(page, "**/api/host");
  await page.reload();
  const note = page.getByRole("group", { name: "Loading host mode" });
  await expect(note.getByRole("status")).toContainText("Host mode is taking long to load. This page keeps waiting.", { timeout: 20_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await note.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => answers.length).toBe(2);
  answers[0]();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await expect(note).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Host mode loaded." })).toBeFocused();
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(page.locator('.hostpanel[aria-label="Event"]').getByRole("button", { name: "Edit" })).toBeVisible();
  answers[1]();
});

test("Try again's read fails while the first read is still on its way: the page keeps waiting and blames nothing, and the first answer loads host mode", async ({ page }) => {
  test.slow();
  await openAsHost(page);
  const first: Array<() => void> = [];
  let reads = 0;
  await page.route("**/api/host", async (route) => {
    reads += 1;
    if (reads > 1) return route.fulfill({ status: 503, body: "{}" });
    await new Promise<void>((go) => first.push(go));
    await route.continue();
  });
  await page.reload();
  const note = page.getByRole("group", { name: "Loading host mode" });
  await expect(note.getByRole("status")).toContainText("Host mode is taking long to load.", { timeout: 20_000 });
  await note.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => reads).toBe(2);
  await expect(note.getByRole("status")).toHaveText("Host mode is taking long to load. This page keeps waiting. You can also try again.");
  await page.waitForTimeout(500);
  await expect(page.getByText(/did not load/)).toHaveCount(0);
  first[0]();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await expect(page.getByText(/did not load/)).toHaveCount(0);
});

test("a draft that came back and ended empty says nothing more of what came back: a new draft's bar does not say so", async ({ page }) => {
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const bar = page.getByRole("group", { name: "Your changes" });
  await expect(bar).toContainText("Your unsaved changes are back. They change: Name.");
  await bar.getByRole("button", { name: "Keep editing" }).click();
  await openRow(panel, "Name");
  await typeAndLeave(panel, "Name", "Harvest Supper");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(bar).toHaveCount(0);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Where");
  await typeAndLeave(panel, "Where", "At the Birch home.");
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(bar).toContainText("Guests still see the saved version.");
  await expect(bar).not.toContainText("Your unsaved changes are back");
});

test("a kept change that another device has saved since is no change: the bar names only the fields that still differ", async ({ page }) => {
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast", place_line: "At the Birch home." });
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set name='Autumn Feast' where id=1"], { env: onThisMachine(), stdio: "pipe" });
  await page.reload();
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back. They change: Where. Guests still see");
});

test("a kept field that the host sets back to the saved one is named no more: Name goes from the bar, Where stays", async ({ page }) => {
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast", place_line: "At the Birch home." });
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const bar = page.getByRole("group", { name: "Your changes" });
  await expect(bar).toContainText("Your unsaved changes are back. They change: Name, Where.");
  await bar.getByRole("button", { name: "Keep editing" }).click();
  await openRow(panel, "Name");
  await typeAndLeave(panel, "Name", "Harvest Supper");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(bar).toContainText("Your unsaved changes are back. They change: Where. Guests still see");
});

test("a slow load with a kept draft says it is kept, and the late answer brings it back whole", async ({ page }) => {
  test.slow();
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  const answers = await holdRequests(page, "**/api/host");
  await page.reload();
  const note = page.getByRole("group", { name: "Your kept changes" });
  await expect(note.getByRole("status")).toContainText("Your unsaved changes are still kept in this tab.", { timeout: 20_000 });
  answers[0]();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("They change: Name.");
  await expect(note).toHaveCount(0);
});

test("a fix that changes a field the kept draft also holds: the bar names that field when the kept draft comes back", async ({ page }) => {
  await openAsHost(page);
  await keepWords(page, { name: "Autumn Feast" });
  aSavedEventThatIsPast();
  await page.reload();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await expect(page.getByRole("group", { name: "Your kept changes" }).getByRole("alert")).toContainText("That day is past");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Last day of the invitation");
  await typeAndLeave(panel, "Last day of the invitation", "2031-11-28");
  await openRow(panel, "Name");
  await typeAndLeave(panel, "Name", "Typed In The Fix");
  await panel.getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("They change: Name.");
});

test("another tab with no draft leaves the kept picture alone, also while the draft cannot come back", async ({ page }) => {
  await openAsHost(page);
  await aKeptDraftWithAPicture(page);
  await page.route("**/api/host/event/try", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Your unsaved changes could not be brought back.")).toBeVisible();

  const other = await page.context().newPage();
  await openAsHost(other);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(other.getByRole("group", { name: "Your changes" })).toHaveCount(0);
  // What the other tab would take from the database happens after it loads, and nothing on its page shows it.
  await other.waitForTimeout(500);
  // A draft of its own, with no picture, leaves the kept picture alone too.
  const otherPanel = other.locator('.hostpanel[aria-label="Event"]');
  await other.getByRole("button", { name: "Event", exact: true }).click();
  await otherPanel.getByRole("button", { name: "Edit" }).click();
  await openRow(otherPanel, "Name");
  await typeAndLeave(otherPanel, "Name", "Winter Feast");
  await expect.poll(() => whatTheTabKeeps(other)).toEqual([{ name: "Winter Feast" }]);
  await other.waitForTimeout(500);
  await other.close();

  await page.unroute("**/api/host/event/try");
  await page.reload();
  await expect(page.getByRole("group", { name: "Your changes" })).toContainText("Your unsaved changes are back.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect.poll(() => pictureBehind(page)).toMatch(/^blob:/);
});

test("the draft of the event: each change is checked as a saved one, the card and a practice run show them, a guest does not, and Save saves them all; Discard saves nothing", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith("/api/host/event") && !request.url().endsWith("/try")) saves += 1;
  });
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  const guestSees = async () => {
    await guest.goto(`/?k=${GUEST_CODE}`);
    await expect(guest.getByRole("heading", { level: 1 })).toBeVisible();
    return [await guest.getByRole("heading", { level: 1 }).textContent(), await guest.locator(".card .when").textContent()];
  };
  const asItIs = await guestSees();
  expect(asItIs[0]).toBe("Harvest Supper");
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const line = page.getByRole("group", { name: "Your changes" });

  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await expect(panel.getByText("Tap a row to change it. Guests see your changes when you save them.")).toBeVisible();
  // A change of the draft is checked as a saved one: the same refusal, at the same box.
  await openRow(panel, "When");
  await typeAndLeave(panel, "Day", "2025-10-10");
  await expect(panel.getByRole("alert")).toHaveText("The last day would be past. Pick a later day, or change the last day first.");
  await typeAndLeave(panel, "Day", "2031-10-10");
  await expect(panel.locator(".menu-hint [role=status]")).toHaveText("Changed.");
  await expect(page.locator(".card .when")).toContainText("Friday, October 10, 2031, at 6 pm Central");
  await openRow(panel, "Name");
  await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
  await panel.getByLabel("Name", { exact: true }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(rowSays(panel, 0)).toHaveText("Name · changed Autumn Feast");
  // Nothing is saved: a guest sees the event as it is.
  expect(saves).toBe(0);
  expect(await guestSees()).toEqual(asItIs);

  // The panel closes; the bar stays over the card, through a practice run.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(line).toContainText("Guests still see the saved version.");
  await page.getByRole("button", { name: "Practice run" }).click();
  await expect(line).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await expect(page.locator(".card .when")).toContainText("Friday, October 10, 2031");
  // The bar and its buttons are inside the page's width, on a phone too.
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  // Keep editing opens the panel on the draft, ready to change it.
  await line.getByRole("button", { name: "Keep editing" }).click();
  await expect(rowSays(panel, 0)).toHaveText("Name · changed Autumn Feast");
  await expect(eventRow(panel, "Name")).toBeVisible();
  await page.getByRole("button", { name: "Event", exact: true }).click();

  // Save saves all of them at once.
  await line.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await expect(line).toHaveCount(0);
  expect(saves).toBe(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  const used = await guestSees();
  expect(used[0]).toBe("Autumn Feast");
  expect(used[1]).toContain("Friday, October 10, 2031, at 6 pm Central");

  // A new draft, discarded: nothing is saved, and the card is the event in use again.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Name");
  await panel.getByLabel("Name", { exact: true }).fill("Winter Feast");
  await panel.getByLabel("Name", { exact: true }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Feast");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await line.getByRole("button", { name: "Discard" }).click();
  await expect(line).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  expect(saves).toBe(1);
  expect(await guestSees()).toEqual(used);
  await guest.context().close();
});

test("in a draft, words typed in a box that is not left are saved when the host closes the panel and taps Save at once", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Name");
  // Typed, and not left: no Enter, no tap elsewhere in the panel.
  await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await guest.context().close();
});

test("in a draft, the panel has its own way out: Discard changes saves nothing, Done closes it on the bar, and Edit with nothing changed ends quietly", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith("/api/host/event") && !request.url().endsWith("/try")) saves += 1;
  });
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const bar = page.getByRole("group", { name: "Your changes" });
  const heading = page.getByRole("heading", { level: 1 });
  const changeTheName = async () => {
    await panel.getByRole("button", { name: "Edit" }).click();
    await openRow(panel, "Name");
    await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
    await panel.getByLabel("Name", { exact: true }).press("Enter");
    await expect(heading).toHaveText("Autumn Feast");
  };
  await page.getByRole("button", { name: "Event", exact: true }).click();

  // Nothing changed: Done closes the panel, and no bar asks to save nothing.
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".hostpanel")).toHaveCount(0);
  await expect(bar).toHaveCount(0);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Edit" })).toBeVisible();

  // Discard changes in the panel: the event as it is, and the panel as before Edit.
  await changeTheName();
  await panel.getByRole("button", { name: "Discard changes" }).click();
  await expect(heading).toHaveText("Harvest Supper");
  await expect(panel.getByRole("button", { name: "Edit" })).toBeFocused();
  await expect(rowSays(panel, 0)).toHaveText("Name Harvest Supper");

  // Done with a change: the card with the bar, and the cursor on it.
  await changeTheName();
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".hostpanel")).toHaveCount(0);
  await expect(bar).toBeFocused();
  await expect(heading).toHaveText("Autumn Feast");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await bar.getByRole("button", { name: "Discard" }).click();
  await expect(heading).toHaveText("Harvest Supper");

  expect(saves).toBe(0);
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await guest.context().close();
});

test("in a draft, a chosen picture is one of the changes: shown on the page, taken out by Not this one, and saved with the words", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  const sky: [number, number] = [0.5, 0.02];
  const builtIn = await coloursOf(page, "/api/photo", [sky]);
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  const behind = () => page.locator(".bg").evaluate((one) => /url\("?([^")]+)"?\)/.exec(getComputedStyle(one).backgroundImage)?.[1] ?? "");
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const line = page.getByRole("group", { name: "Your changes" });
  // The Picture row is open after "Not this one": it is opened only when it is not.
  const choose = async () => {
    if ((await eventRow(panel, "Picture").getAttribute("aria-expanded")) !== "true") await openRow(panel, "Picture");
    await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
    // The picture is saved with the draft, not from its editor; and while it is open, the picture in use is not
    // downloaded here.
    await expect(panel.getByRole("button", { name: "Try it on the page" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Use this picture" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: "Download this picture" })).toHaveCount(0);
    await panel.getByLabel("Evening look").check();
    await panel.getByRole("button", { name: "Try it on the page" }).click();
  };

  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Name");
  await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
  await panel.getByLabel("Name", { exact: true }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  await choose();
  // The panel closes on the bar, and the page shows the draft's picture behind the card.
  await expect(page.locator(".hostpanel")).toHaveCount(0);
  await expect(line).toBeFocused();
  expect(await behind()).toMatch(/^blob:/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  expect(await coloursOf(guest, "/api/photo", [sky])).toEqual(builtIn);

  // Keep editing: the row says so, and its editor opens with the picture as it was left. Not this one takes it out.
  await line.getByRole("button", { name: "Keep editing" }).click();
  await expect(rowSays(panel, 11)).toHaveText("Picture · changed A picture you chose");
  await openRow(panel, "Picture");
  await expect(panel.getByLabel("Evening look")).toBeChecked();
  await panel.getByRole("button", { name: "Not this one" }).click();
  await expect(rowSays(panel, 11)).toHaveText("Picture The built-in picture");
  await expect.poll(behind).toMatch(/v=built-in/);

  // Chosen again, and saved with the name.
  await choose();
  await line.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await expect(page.locator(".bg")).toHaveCSS("background-image", /api\/photo\?v=[0-9a-f]{12}/);
  await guest.reload();
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Autumn Feast");
  const kept = await coloursOf(guest, "/api/photo", [sky]);
  expect(kept.colours[0][0]).toBeLessThan(70);
  await guest.context().close();
});

test("a file that is not a picture is said to be so in the Event panel, and nothing is sent", async ({ page }) => {
  await openAsHost(page);
  let sent = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/host/event/use")) sent += 1;
  });
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Picture");
  await panel.locator('input[type="file"]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a picture") });
  await expect(panel.getByRole("alert")).toHaveText("This browser cannot read that picture. Try a JPEG or a PNG.");
  await expect(panel.getByRole("button", { name: "Try it on the page" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Not this one" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  expect(sent).toBe(0);
});

test("an open row of one box says its name once, on the row: the box's own label is for a screen reader; When keeps its three", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  // Whether a box's label takes a place on the screen that an eye can read.
  const inSight = (field: string) =>
    panel.locator(`label[for="event-${field}"]`).evaluate((label) => {
      const box = label.getBoundingClientRect();
      return box.width > 1 && box.height > 1;
    });
  for (const [row, field] of [
    ["Name", "name"],
    ["Reply by", "reply_by"],
    ["Host", "host_name"],
    ["Food", "meal"],
  ]) {
    await openRow(panel, row);
    // A screen reader still hears the row's word for the box.
    await expect(panel.getByLabel(row, { exact: true })).toBeVisible();
    expect(await inSight(field), row).toBe(false);
  }
  await openRow(panel, "Look");
  await expect(panel.getByRole("button", { name: "Look: Thanksgiving" })).toBeVisible();
  expect(await inSight("theme")).toBe(false);
  // When has three boxes under one row: each box keeps its own name in sight.
  await openRow(panel, "When");
  for (const field of ["day", "time", "time_zone"]) expect(await inSight(field), field).toBe(true);
});

test("Done in the Event panel with nothing changed closes the panel, and the keyboard is on the Event button that opened it", async ({ page }) => {
  await openAsHost(page);
  const event = page.getByRole("button", { name: "Event", exact: true });
  await event.click();
  await page.getByRole("button", { name: "Edit" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Done" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);
  // With a change, the cursor goes to the line that says there are changes. With none, it goes back where the host
  // came from: a keyboard or screen reader user would else start again from the top of the page.
  await expect(event).toBeFocused();
  await expect(event).toHaveAttribute("aria-expanded", "false");
});

// The look names in this place that break inside a word: each name's lines, as the page draws them, read against its
// words. A line may start only where a word starts.
const namesBrokenInAWord = (where: Locator, selector: string) =>
  where.locator(selector).evaluateAll((names) =>
    names.flatMap((name) => {
      const words = name.firstChild;
      if (!words || words.nodeType !== Node.TEXT_NODE) return [];
      const text = words.textContent ?? "";
      const range = document.createRange();
      const lines: string[] = [""];
      let top: number | null = null;
      for (let at = 0; at < text.length; at++) {
        range.setStart(words, at);
        range.setEnd(words, at + 1);
        const box = range.getClientRects()[0];
        if (box && text[at] !== " ") {
          if (top !== null && box.top > top + 2) lines.push("");
          top = box.top;
        }
        lines[lines.length - 1] += text[at];
      }
      const broken = lines.slice(1).some((line, nth) => !lines[nth].endsWith(" ") && !line.startsWith(" "));
      return broken ? [lines.join("|")] : [];
    }),
  );

for (const width of [320, 360]) {
  test(`at ${width} pixels, the Event panel's look picker breaks no look's name inside a word`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openAsHost(page);
    await page.getByRole("button", { name: "Event", exact: true }).click();
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    await panel.getByRole("button", { name: "Edit" }).click();
    await openRow(panel, "Look");
    await panel.getByRole("button", { name: /^Look: / }).click();
    expect(await namesBrokenInAWord(panel, ".look-open-name, .look-row-name"), "the button and the short list").toEqual([]);
    await panel.getByRole("menuitem", { name: /^All looks/ }).click();
    const dialog = panel.getByRole("dialog", { name: "Choose a look" });
    await expect(dialog.locator(".look-card").first()).toBeVisible();
    expect(await namesBrokenInAWord(dialog, ".look-card-name"), "every look").toEqual([]);
    // And each name stays inside its card.
    const outside = await dialog.locator(".look-card").evaluateAll((cards) =>
      cards.filter((card) => card.scrollWidth > card.clientWidth + 1).map((card) => card.textContent),
    );
    expect(outside).toEqual([]);
  });
}

// The look names that run past the box that holds them: the right edge of the name's words against its box's.
const namesPastTheirBox = (where: Locator, selector: string, box: string) =>
  where.locator(selector).evaluateAll(
    (names, holder) =>
      names.flatMap((name) => {
        const range = document.createRange();
        range.selectNodeContents(name);
        const words = range.getBoundingClientRect();
        const around = name.closest(holder)?.getBoundingClientRect();
        return around && words.right > around.right + 1 ? [`${name.textContent}: ${words.right} > ${around.right}`] : [];
      }),
    box,
  );

for (const width of [1280, 760]) {
  test(`at ${width} pixels with a 24 px text size, no look's name in the Event panel's picker runs past its box`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAsHost(page);
    await page.addStyleTag({ content: "html { font-size: 24px }" });
    await page.getByRole("button", { name: "Event", exact: true }).click();
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    await panel.getByRole("button", { name: "Edit" }).click();
    await openRow(panel, "Look");
    await panel.getByRole("button", { name: /^Look: / }).click();
    expect(await namesPastTheirBox(panel, ".look-open-name", ".look-open"), "the button").toEqual([]);
    expect(await namesPastTheirBox(panel, ".look-row-name", ".look-row, [role=menuitem]"), "the short list").toEqual([]);
    await panel.getByRole("menuitem", { name: /^All looks/ }).click();
    const dialog = panel.getByRole("dialog", { name: "Choose a look" });
    await expect(dialog.locator(".look-card").first()).toBeVisible();
    expect(await namesPastTheirBox(dialog, ".look-card-name", ".look-card"), "every look").toEqual([]);
  });
}

test("the host picks a theme in the Event draft: only the host's page wears it, it comes back after a reload, Discard takes it off, and Save gives it to guests", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  const line = page.getByRole("group", { name: "Your changes" });
  const looks = (on: Page) =>
    on.evaluate(() => [document.documentElement.dataset.occasion, getComputedStyle(document.querySelector(".card") as Element).backgroundColor]);
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  const guestLooks = async () => {
    await guest.goto(`/?k=${GUEST_CODE}`);
    await expect(guest.getByRole("heading", { level: 1 })).toBeVisible();
    return [...(await looks(guest)), await guest.locator(".strutter .speech").textContent()];
  };
  const thanksgiving = await looks(page);
  expect(thanksgiving[0]).toBe("thanksgiving");
  const asItIs = await guestLooks();

  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Look");
  await pickLook(panel, "Christmas: Santa's sleigh");
  await expect(page.locator(".strutter")).toHaveClass(/wide/);
  await expect(page.locator("html")).toHaveAttribute("data-occasion", "christmas");
  const christmas = await looks(page);
  expect(christmas[1]).not.toBe(thanksgiving[1]);
  await expect(page.locator(".strutter .speech")).toHaveText("Ho! Ho! Ho!");
  // A guest sees nothing of it.
  expect(await guestLooks()).toEqual(asItIs);

  // The draft comes back after a reload in this tab, theme and all; and the page is in Christmas's colours from
  // its first paint, never Thanksgiving's while the draft comes back.
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { occasions: string[] }).occasions = seen;
    new MutationObserver(() => seen.push(document.documentElement.dataset.occasion ?? "none")).observe(document, {
      attributes: true,
      attributeFilter: ["data-occasion"],
      subtree: true,
    });
  });
  await page.reload();
  await expect(line).toContainText("Guests still see the saved version.");
  await expect.poll(async () => (await looks(page))[0]).toBe("christmas");
  const occasions = await page.evaluate(() => (window as unknown as { occasions: string[] }).occasions);
  expect(occasions.length).toBeGreaterThan(0);
  expect(occasions.filter((one) => one !== "christmas")).toEqual([]);

  // Discard: the host's page is Thanksgiving again.
  await line.getByRole("button", { name: "Discard" }).click();
  await expect(line).toHaveCount(0);
  await expect.poll(() => looks(page)).toEqual(thanksgiving);

  // The angel this time, saved: a guest's page wears it.
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await openRow(panel, "Look");
  await pickLook(panel, "Christmas: the angel");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await line.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  expect(await guestLooks()).toEqual([...christmas, "Hark! The herald angels sing"]);
  await guest.context().close();
});

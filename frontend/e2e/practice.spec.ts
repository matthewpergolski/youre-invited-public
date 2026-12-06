import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { worstContrast } from "./contrast";
import { expectTidyDishGrid } from "./dish-grid";
import { aFreshEvent, onThisMachine } from "./fresh";
import { taken } from "./mail-folder";
import { aSecondInvitationAndItsHostLink, openAsHost, openList } from "./open-host";
import { pageChecks } from "./page-checks";
import { LOOK_GROUPS } from "../src/themes/theme";
import { lookButton, pickLook } from "./pick-look";
import { groupOf, KEYS } from "./themes";

// The admin's practice invitation: the guest's whole path with made-up data, in any look, and nothing saved or sent.

test.beforeEach(aFreshEvent);

const PRACTICE = "Practice Party";
const LOCKED = "This invitation opens from its link. Open the host's message and tap the link again. If it still does not open, ask the host for yours.";

// Every row of every table of the app, as one text: two that are the same say that nothing was written.
function everything(): string {
  const sql = (command: string) =>
    execFileSync("psql", ["--quiet", "--tuples-only", "--no-align", DATABASE, "--command", command], { env: onThisMachine(), encoding: "utf8" });
  const tables = sql("select tablename from pg_tables where schemaname = 'public' order by tablename").trim().split("\n");
  return tables.map((table) => `${table}: ${sql(`select coalesce(string_agg(row::text, '|' order by row::text), '') from "${table}" row`)}`).join("\n");
}

// Each request the page sends that is not a read: its method and its address.
function writesOf(page: Page) {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return writes;
}

async function openPractice(page: Page) {
  await openList(page);
  // The list draws its heading and the Practice link first, then its rows: they push the link down. A click on the
  // link before then can land on a row, which opens that invitation and stays on "/". "New invitation" is enabled once the rows are in.
  await expect(page.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(page).toHaveURL(/\/practice$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRACTICE);
}

// The admin's way back, the card's first line, as a guest's is.
const wayBack = (page: Page) => page.locator(".way-back").getByRole("button", { name: "Your invitations" });
// Exactly: the card is a region too, named by the invitation, Practice Party.
const bar = (page: Page) => page.getByRole("region", { name: "Practice", exact: true });
const thanks = (page: Page) => page.getByRole("heading", { name: "Thank you" });
// A control of the bar: in its line, or in More, which opens first. More holds the visit and the guest's settings at
// every width, and under 1200 pixels also the food, the time, the email, and Start over.
async function control(page: Page, role: "button" | "switch" | "radio" | "combobox", name: string) {
  const found = bar(page).getByRole(role, { name, exact: true });
  if (await found.isVisible()) return found;
  await bar(page).getByRole("button", { name: "More", exact: true }).click();
  return found;
}
// More lies over the top of the card: it closes before a test presses the card's own buttons.
async function closeMore(page: Page) {
  const more = bar(page).getByRole("button", { name: "More", exact: true });
  if ((await more.count()) && (await more.getAttribute("aria-expanded")) === "true") await more.click();
}

async function toTheDishes(page: Page, household: string) {
  await page.getByText("Yes", { exact: true }).first().click();
  await page.getByLabel("Last name").fill(household);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Ash and Bo");
  await page.getByRole("button", { name: "Next" }).click();
}

async function aYes(page: Page, household: string) {
  await toTheDishes(page, household);
  await page.getByText("Mashed potatoes", { exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Reply" }).click();
  await expect(thanks(page)).toBeVisible();
}

async function aNo(page: Page, household: string) {
  await page.getByText("No", { exact: true }).first().click();
  await page.getByLabel("Last name").fill(household);
  await page.getByRole("button", { name: "Reply" }).click();
  await expect(thanks(page)).toBeVisible();
}

test("the admin opens Practice from the list, and the page has no problem a person would meet", async ({ page }) => {
  const checks = pageChecks(page);
  await openPractice(page);
  await expect(page.getByText("Can you make it?")).toBeVisible();
  expect(await checks.problems()).toEqual([]);
});

// The admin's list, and not host mode of an invitation.
async function onTheList(page: Page) {
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(page.getByText("Host mode", { exact: true })).toBeHidden();
}

test("Your invitations, the card's first line as a guest's, takes the admin back to the list, also when another tab has an invitation open", async ({
  page,
  context,
}) => {
  await openPractice(page);
  await wayBack(page).click();
  await onTheList(page);

  await openPractice(page);
  // Another tab opens an invitation in host mode: `/` would now show it, until the choice ends.
  const other = await context.newPage();
  await openAsHost(other);
  await other.close();
  await wayBack(page).click();
  await onTheList(page);
});

test("the keyboard alone goes back: Your invitations is the first stop of Tab in the card, and Enter opens the list", async ({ page, browserName }) => {
  await openPractice(page);
  // From the bar's last stop, More, the next is the card's first. Safari on a Mac reaches buttons with Option+Tab: Tab
  // alone goes only from box to box.
  await bar(page).getByRole("button", { name: "More", exact: true }).focus();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(wayBack(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await onTheList(page);
});

test("a stranger, a guest, and the host of one invitation get the wrong-link page", async ({ browser, baseURL }) => {
  const hostLink = await aSecondInvitationAndItsHostLink(baseURL as string);
  for (const [who, link] of [
    ["a stranger", null],
    ["a guest", `/?k=${GUEST_CODE}`],
    ["the host of one", `/${hostLink}`],
  ] as const) {
    const context = await browser.newContext({ baseURL, ...STILL });
    const page = await context.newPage();
    if (link) await page.goto(link);
    const answer = await page.goto("/practice");
    expect(answer?.status(), who).toBe(403);
    await expect(page.getByText(LOCKED), who).toBeVisible();
    await context.close();
  }
});

test("a Yes and a No play through in three looks, and nothing is saved, sent, or kept in a cookie", async ({ page, context }) => {
  await openPractice(page);
  const before = { rows: everything(), cookies: await context.cookies() };
  const writes = writesOf(page);
  for (const [look, name] of [
    ["thanksgiving", "Thanksgiving"],
    ["wedding", "Wedding"],
    ["halloween", "Halloween"],
  ]) {
    await pickLook(bar(page), name);
    await expect(page.locator("html")).toHaveAttribute("data-occasion", look);
    await aYes(page, "Rowan");
    await expect(page.getByText("Rowan").first()).toBeVisible();
    await (await control(page, "button", "Start over")).click();
    await aNo(page, "Hazel");
    await expect(page.getByText("We'll miss you this year.").first(), name).toBeVisible();
    await (await control(page, "button", "Reopen")).click();
    await expect(page.getByText("We have you down as not able to make it.", { exact: false })).toBeVisible();
    await (await control(page, "button", "Start over")).click();
    await expect(page.getByText("Can you make it?")).toBeVisible();
  }
  expect(writes).toEqual([]);
  expect(await context.cookies()).toEqual(before.cookies);
  expect(everything()).toBe(before.rows);
  expect(taken()).toEqual([]);
  // A reload starts the practice fresh.
  await page.reload();
  await expect(page.getByText("Can you make it?")).toBeVisible();
});

test("No food, in looks from the look picker: no dish step, each family has the look's mark, and a new look keeps the food", async ({ page }) => {
  await openPractice(page);
  await pickLook(bar(page), "Halloween", { from: "short list" });
  await (await control(page, "combobox", "Food")).selectOption({ label: "No food" });
  // A pick from Food closes More when Food is in it (under 1200 pixels), so that the card shows the change.
  await expect(bar(page).getByRole("group", { name: "More" })).toBeHidden();
  await page.getByText("Yes", { exact: true }).first().click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Ash and Bo");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("button", { name: "Reply" })).toBeVisible();
  await expect(page.getByText("What is your family bringing?")).toHaveCount(0);
  await page.getByRole("button", { name: "Reply" }).click();
  await expect(thanks(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who's coming so far" })).toBeVisible();
  await expect(page.getByText("Mashed potatoes", { exact: true })).toHaveCount(0);
  const marks = page.locator(".table-top .plate.mark svg");
  await expect(marks.first()).toBeVisible();
  const halloween = await marks.evaluateAll((all) => all.map((svg) => svg.innerHTML));
  // Another look, from every look: its own marks, on the same table, and the food is still No food.
  await pickLook(bar(page), "Birthday", { from: "every look" });
  await expect(page.locator("html")).toHaveAttribute("data-occasion", "birthday");
  await expect(page.getByRole("heading", { name: "Who's coming so far" })).toBeVisible();
  const birthday = await marks.evaluateAll((all) => all.map((svg) => svg.innerHTML));
  expect(birthday).toHaveLength(halloween.length);
  expect(birthday).not.toEqual(halloween);
  await expect(await control(page, "combobox", "Food")).toHaveValue("none");
  await closeMore(page);
});

// Who's invited, from More, where it is at every width: a pick closes More.
async function invitedAre(page: Page, label: string) {
  await (await control(page, "combobox", "Who's invited")).selectOption({ label });
  await expect(bar(page).getByRole("group", { name: "More" })).toBeHidden();
}
const places = (page: Page) => page.locator(".table-top .plate");

test("Who's invited: one person with No food sets a table for two and says It's a date! on return; friends bring a dish; families again; nothing is saved", async ({
  page,
  context,
}) => {
  await openPractice(page);
  const before = { rows: everything(), cookies: await context.cookies() };
  const writes = writesOf(page);

  await (await control(page, "combobox", "Food")).selectOption({ label: "No food" });
  await closeMore(page);
  await invitedAre(page, "Just one person");
  await page.getByText("Yes", { exact: true }).first().click();
  await page.getByLabel("Your name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("button", { name: "Reply" })).toBeVisible();
  await expect(page.getByLabel("How many people, including you?")).toHaveCount(0);
  await expect(page.getByLabel("Who's coming?")).toHaveCount(0);
  await page.getByRole("button", { name: "Reply" }).click();
  await expect(thanks(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Just the two of us" })).toBeVisible();
  await expect(page.locator(".table-top.for-two")).toBeVisible();
  await expect(places(page)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Linden. Show who it is." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rowan. Show who it is." })).toBeVisible();
  await (await control(page, "button", "Reopen")).click();
  await expect(page.getByText("It's a date! Looking forward to Practice Party.")).toBeVisible();

  await (await control(page, "button", "Start over")).click();
  await (await control(page, "combobox", "Food")).selectOption({ label: "Dinner" });
  await closeMore(page);
  await invitedAre(page, "Friends");
  await page.getByText("Yes", { exact: true }).first().click();
  await page.getByLabel("Your name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Rowan and Sky");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("What are you bringing?")).toBeVisible();
  await page.getByText("Mashed potatoes", { exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Reply" }).click();
  await expect(thanks(page)).toBeVisible();
  await expect(page.getByText("Each plate is a dish, with the guest bringing it. Yours glow blue.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mashed potatoes, Rowan. Show who is coming." })).toBeVisible();

  await invitedAre(page, "Families");
  await expect(page.getByText("Each plate is a dish, with the family bringing it. Yours glow blue.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mashed potatoes, the Rowan family. Show who is coming." })).toBeVisible();
  await (await control(page, "button", "Start over")).click();
  await page.getByText("Yes", { exact: true }).first().click();
  await expect(page.getByLabel("Last name")).toBeVisible();

  expect(writes).toEqual([]);
  expect(await context.cookies()).toEqual(before.cookies);
  expect(everything()).toBe(before.rows);
  expect(taken()).toEqual([]);
});

test("Who's invited is in More at 320, 390, 1,199, and 1,200 pixels, whole, with its help, and the page does not go sideways", async ({ page }) => {
  await openPractice(page);
  for (const width of [320, 390, 1199, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    const list = bar(page).getByRole("combobox", { name: "Who's invited" });
    await expect(list, `${width}px, out of the line`).toBeHidden();
    await bar(page).getByRole("button", { name: "More", exact: true }).click();
    const more = bar(page).getByRole("group", { name: "More" });
    await expect(list).toBeVisible();
    await list.scrollIntoViewIfNeeded();
    await expect(list).toHaveAccessibleDescription(
      "Families: guests reply by last name, for their whole family. Friends: guests reply by their own name. Just one person: a date or a one-on-one; the table shows just the two of you.",
    );
    await list.selectOption({ label: "Just one person" });
    await bar(page).getByRole("button", { name: "More", exact: true }).click();
    await list.scrollIntoViewIfNeeded();
    const shown = await more.evaluate((box) => {
      const inside = (part: Element) => {
        const at = part.getBoundingClientRect();
        const room = box.getBoundingClientRect();
        return at.width > 0 && at.left >= room.left && at.right <= room.right;
      };
      const list = box.querySelector<HTMLSelectElement>(".practice-field-list:has(option[value='one'])") as HTMLSelectElement;
      const row = list.closest(".practice-field") as HTMLElement;
      const help = document.getElementById(list.getAttribute("aria-describedby") ?? "") as HTMLElement;
      // The list's own words: the room inside its padding holds the chosen choice.
      const own = getComputedStyle(list);
      const ruler = document.createElement("span");
      ruler.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${own.font}`;
      ruler.textContent = list.options[list.selectedIndex].text;
      document.body.append(ruler);
      const words = ruler.getBoundingClientRect().width;
      ruler.remove();
      const room = list.getBoundingClientRect().width - parseFloat(own.paddingLeft) - parseFloat(own.paddingRight);
      return {
        row: inside(row) && inside(list),
        help: inside(help) && help.scrollWidth <= help.clientWidth,
        whole: room >= words,
        sideways: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(shown, `${width}px`).toEqual({ row: true, help: true, whole: true, sideways: false });
    await list.selectOption({ label: "Families" });
  }
});

test("See the email shows the chosen look's moving picture, and sends nothing", async ({ page }) => {
  await openPractice(page);
  await pickLook(bar(page), "Wedding");
  await (await control(page, "button", "See the email")).click();
  const dialog = page.getByRole("dialog", { name: "The reply email, in Wedding" });
  await expect(dialog).toBeVisible();
  const picture = dialog.frameLocator("iframe").locator("img");
  await expect(picture).toHaveAttribute("src", /\/preview\/wedding\.gif/);
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  await expect(dialog.frameLocator("iframe").getByRole("heading", { name: PRACTICE })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(taken()).toEqual([]);
});

// Every word the bar and More show, as they stand, at 4.5 to 1 or more. A list's value has no box of words to measure: its
// colours are the look button's.
async function lowWords(page: Page, scheme: string, selector: string) {
  const low: string[] = [];
  for (const words of await page.locator(selector).all())
    // Words for a screen reader only sit in a box of 1 px: there is nothing to see.
    if ((await words.isVisible()) && ((await words.boundingBox())?.width ?? 0) > 1) {
      await words.scrollIntoViewIfNeeded();
      const ratio = await worstContrast(words);
      if (ratio < 4.5) low.push(`${scheme}: ${ratio.toFixed(2)} ${await words.textContent()}`);
    }
  return low;
}
const BAR_WORDS = [
  ".practice-mark",
  ".look-open-label",
  ".look-open-name",
  ".practice-field-name",
  ".practice-button:not(:has(.practice-two-lines))",
  ".practice-two-lines > span",
  ".practice-more-words",
  ".practice-more-note",
  ".practice-more-group > legend",
  ".practice-two-lines small",
  ".practice-field-help",
  ".practice-toggle > span:first-child",
  ".practice-scheme label",
  ".practice-more-row > span",
].join(", ");
const MENU_WORDS = ".look-row-name, .look-menu-words";
const DIALOG_WORDS = ".look-dialog h2, .look-group, .look-count, .look-card-name, .look-showing, .look-none";

test("the bar, More, its short list, and every look read at 4.5 to 1 in the light and the dark look", async ({ page }) => {
  await openPractice(page);
  // Date: its Time field shows too.
  await pickLook(bar(page), "Date");
  const low: string[] = [];
  for (const scheme of ["light", "dark"]) {
    await (await control(page, "radio", scheme === "dark" ? "Dark" : "Light")).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
    // More is open, from the pick of light or dark: its words and the line's are measured together.
    await expect(bar(page).getByRole("group", { name: "More" })).toBeVisible();
    low.push(...(await lowWords(page, scheme, BAR_WORDS)));
    await closeMore(page);
    await lookButton(bar(page)).click();
    low.push(...(await lowWords(page, scheme, MENU_WORDS)));
    await bar(page).getByRole("menuitem", { name: /^All looks/ }).click();
    const dialog = page.getByRole("dialog", { name: "Choose a look" });
    await expect(dialog.locator(".look-card svg").first()).toBeVisible();
    low.push(...(await lowWords(page, scheme, DIALOG_WORDS)));
    await dialog.getByRole("searchbox", { name: "Find a look" }).fill("pirates");
    low.push(...(await lowWords(page, scheme, DIALOG_WORDS)));
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
  expect(low).toEqual([]);
});

test("the keyboard alone works the bar and the look picker, and each focus ring can be seen", async ({ page, browserName }) => {
  // Safari on a Mac reaches buttons with Option+Tab: Tab alone goes only from box to box.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await openPractice(page);
  const look = lookButton(bar(page));
  await look.focus();
  // The short list: Down opens it on the look that shows; the arrows move; Enter picks; Escape closes.
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Thanksgiving" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Christmas: Santa's sleigh" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-occasion", "christmas");
  await expect(look).toBeFocused();
  await expect(look).toHaveAccessibleName("Look: Christmas: Santa's sleigh");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(look).toBeFocused();
  // Every look: End reaches All looks; the dialog keeps the focus; the arrows go through the cards; Escape closes.
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Choose a look" });
  const phone = (page.viewportSize()?.width ?? 0) <= 720;
  const now = dialog.getByRole("button", { name: "Christmas: Santa's sleigh" });
  if (phone) await expect(now).toBeFocused();
  else {
    await expect(dialog.getByRole("searchbox", { name: "Find a look" })).toBeFocused();
    await page.keyboard.press(tab);
    await page.keyboard.press(tab);
    await expect(now).toBeFocused();
  }
  await expect(now).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("button", { name: "Christmas: the angel" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const below = await page.evaluate(() => document.activeElement?.textContent);
  expect(below).not.toContain("Christmas: the angel");
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press(tab);
    expect(await dialog.evaluate((box) => box.contains(document.activeElement)), "the focus stays in the dialog").toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(look).toBeFocused();
  await expect(look).toHaveAccessibleName("Look: Christmas: Santa's sleigh");
  // A switch, by Space and by Enter.
  const less = await control(page, "switch", "Less motion");
  const was = await less.getAttribute("aria-checked");
  await less.focus();
  await page.keyboard.press("Space");
  await expect(less).not.toHaveAttribute("aria-checked", was as string);
  await page.keyboard.press("Enter");
  await expect(less).toHaveAttribute("aria-checked", was as string);
  // Light or dark, by the arrow keys.
  const light = await control(page, "radio", "Light");
  await light.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(bar(page).getByRole("radio", { name: "Dark" })).toBeChecked();
  await closeMore(page);
  // And the focus ring of each control can be seen.
  expect((await pageChecks(page).problems()).filter((problem) => problem.startsWith("faint focus ring"))).toEqual([]);
});

test("a look picked from every look, by its search, shows at once", async ({ page }) => {
  await openPractice(page);
  await lookButton(bar(page)).click();
  await bar(page).getByRole("menuitem", { name: `All looks (${KEYS.length})`, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a look" });
  for (const [group, heading] of Object.entries(LOOK_GROUPS))
    await expect(dialog.getByRole("heading", { name: `${heading} ${KEYS.filter((key) => groupOf(key) === group).length}` })).toBeVisible();
  await dialog.getByRole("searchbox", { name: "Find a look" }).fill("game");
  await expect(dialog.getByRole("status")).toHaveText("3 looks match");
  await dialog.getByRole("button", { name: "Game day: basketball" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-occasion", "game-day-basketball");
  await expect(lookButton(bar(page))).toHaveAccessibleName("Look: Game day: basketball");
  // A look that is not a common one now sits first in the short list, checked.
  await lookButton(bar(page)).click();
  await expect(page.getByRole("menuitemradio").first()).toHaveAccessibleName("Game day: basketball");
  await expect(page.getByRole("menuitemradio", { checked: true })).toHaveAccessibleName("Game day: basketball");
});

// The bar stays at the top of the screen as the page scrolls, so the page's scroll cannot bring up a row under the
// screen's foot: the short list scrolls in itself.
test("on a short phone the short list's last row, every look, scrolls into view and opens, in Practice and in the Event panel", async ({ page }) => {
  const everyLook = async (where: Locator) => {
    await lookButton(where).click();
    const all = where.getByRole("menuitem", { name: `All looks (${KEYS.length})`, exact: true });
    await all.scrollIntoViewIfNeeded();
    // Nine tenths: a part of a pixel can stay under the list's edge.
    await expect(all).toBeInViewport({ ratio: 0.9 });
    const foot = await where.getByRole("menu").evaluate((list) => list.getBoundingClientRect().bottom - window.innerHeight);
    expect(foot, "the list's foot under the screen's foot").toBeLessThanOrEqual(0);
    await all.click();
    const dialog = page.getByRole("dialog", { name: "Choose a look" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  };
  for (const { large, ...viewport } of [
    { width: 320, height: 460 },
    { width: 320, height: 568 },
    { width: 375, height: 553 },
    { width: 320, height: 460, large: true },
  ]) {
    await page.setViewportSize(viewport);
    await openPractice(page);
    // As a browser's own text size of 200% does it (page-checks.ts): the bar grows, and the list starts lower.
    if (large) await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await everyLook(bar(page));
  }
  await page.setViewportSize({ width: 320, height: 460 });
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.getByRole("button", { name: /^Look/ }).first().click();
  await everyLook(panel);
});

test("On a narrow computer window or a tablet, the short list opens under the look's own button", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("desktop"), "a window wider than a phone");
  await openPractice(page);
  for (const width of [600, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(bar(page).getByRole("button", { name: "More", exact: true })).toBeVisible();
    await lookButton(bar(page)).click();
    const menu = bar(page).getByRole("menu", { name: "Look" });
    await expect(menu).toBeVisible();
    const button = await lookButton(bar(page)).boundingBox();
    const list = await menu.boundingBox();
    expect(Math.round(list?.x ?? -1), `${width}px, the list's left`).toBe(Math.round(button?.x ?? 0));
    const gap = (list?.y ?? 0) - ((button?.y ?? 0) + (button?.height ?? 0));
    expect(gap >= 0 && gap <= 12, `${width}px, the list ${gap}px under its button`).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
});

// Where a card's marks lie: its words bubble, its "Showing", its name, and its picture.
const marksOf = (card: Locator) =>
  card.evaluate((element) => {
    const box = (selector: string) => {
      const found = element.querySelector(selector);
      if (!found) return null;
      const { left, top, right, bottom, height } = found.getBoundingClientRect();
      return { left, top, right, bottom, height };
    };
    const says = element.querySelector<HTMLElement>(".look-says");
    return {
      says: box(".look-says"),
      // Every word shows: nothing runs past the bubble, and nothing is cut with "...".
      whole: says
        ? says.scrollWidth <= says.clientWidth && says.scrollHeight <= says.clientHeight && getComputedStyle(says).textOverflow !== "ellipsis"
        : false,
      shown: says ? getComputedStyle(says).opacity !== "0" : false,
      showing: box(".look-showing"),
      name: box(".look-card-name"),
      art: box(".look-card-art"),
    };
  });
type Box = { left: number; top: number; right: number; bottom: number; height: number };
const overlap = (one: Box | null, two: Box | null) =>
  !!one && !!two && one.left < two.right && two.left < one.right && one.top < two.bottom && two.top < one.bottom;

test("a card's words bubble never lies over its Showing mark or its name, and its words are whole, at 320 and 1280 pixels", async ({ page }, info) => {
  await openPractice(page);
  await lookButton(bar(page)).click();
  await bar(page).getByRole("menuitem", { name: /^All looks/ }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a look" });
  await expect(dialog.locator(".look-card svg").first()).toBeVisible();
  for (const width of info.project.name.endsWith("phone") ? [320] : [1280]) {
    await page.setViewportSize({ width, height: 800 });
    // The card of the look that shows, under the pointer and with the focus: its marks do not lie one over the other.
    const now = dialog.getByRole("button", { name: "Thanksgiving" });
    await now.hover();
    const hovered = await marksOf(now);
    expect(hovered.showing, `${width}px: the Showing mark`).not.toBeNull();
    expect(hovered.shown && overlap(hovered.says, hovered.showing), `${width}px, pointer: words over Showing`).toBe(false);
    await now.focus();
    const focused = await marksOf(now);
    expect(focused.shown && overlap(focused.says, focused.showing), `${width}px, focus: words over Showing`).toBe(false);
    // Every other card: the words whole, inside the picture, clear of the name, and not over the whole mascot.
    for (const card of await dialog.locator(".look-card:not([aria-current])").all()) {
      await card.scrollIntoViewIfNeeded();
      await card.hover();
      const marks = await marksOf(card);
      const name = await card.locator(".look-card-name").textContent();
      expect(marks.shown, `${width}px, ${name}: the words show under the pointer`).toBe(true);
      expect(marks.whole, `${width}px, ${name}: the words whole`).toBe(true);
      const [says, art] = [marks.says as Box, marks.art as Box];
      expect(says.top >= art.top && says.bottom <= art.bottom + 0.5, `${width}px, ${name}: the words inside the picture`).toBe(true);
      expect(overlap(marks.says, marks.name), `${width}px, ${name}: words over the name`).toBe(false);
      expect(says.height, `${width}px, ${name}: words over the whole mascot`).toBeLessThan(art.height * 0.75);
    }
  }
});

test("Less motion stills the scene at once, and full motion brings it back", async ({ page }) => {
  await openPractice(page);
  const leaf = page.locator(".leaf").first();
  // The tests run as for a person who asked for less motion: nothing falls.
  await expect(leaf).toBeHidden();
  await (await control(page, "switch", "Less motion")).click();
  await expect(leaf).toBeVisible();
  await (await control(page, "switch", "Less motion")).click();
  await expect(leaf).toBeHidden();
});

test("Dark and Sound in practice are saved nowhere: a reload starts it fresh, and a real invitation keeps its own", async ({ page }) => {
  const stored = () => page.evaluate(() => ({ look: localStorage.getItem("look"), sound: localStorage.getItem("sound") }));
  // The admin's own choices, saved by a real invitation's own buttons.
  await openAsHost(page);
  await page.getByRole("button", { name: "Switch to the dark look" }).click();
  await page.getByRole("button", { name: "Switch to the light look" }).click();
  await page.getByRole("button", { name: "Switch the sound off" }).click();
  await page.getByRole("button", { name: "Switch the sound on" }).click();
  expect(await stored()).toEqual({ look: "light", sound: "on" });

  await openPractice(page);
  const dark = await control(page, "radio", "Dark");
  const sound = await control(page, "switch", "Sound");
  await dark.check();
  await sound.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(sound).toHaveAttribute("aria-checked", "false");
  await closeMore(page);
  // The card's own buttons follow the bar, and save nothing either.
  await page.getByRole("button", { name: "Switch the sound on" }).click();
  await expect(await control(page, "switch", "Sound")).toHaveAttribute("aria-checked", "true");
  await closeMore(page);
  await page.getByRole("button", { name: "Switch the sound off" }).click();
  expect(await stored()).toEqual({ look: "light", sound: "on" });

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRACTICE);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(await control(page, "radio", "Dark")).not.toBeChecked();
  await expect(await control(page, "switch", "Sound")).toHaveAttribute("aria-checked", "true");

  await openAsHost(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch the sound off" })).toBeVisible();
  expect(await stored()).toEqual({ look: "light", sound: "on" });
});

test("On a computer of 1200 pixels, the bar holds every look's name, the food, and the time whole, and no control lies over another; at 1199 it is narrow", async ({
  page,
}, info) => {
  test.skip(!info.project.name.endsWith("desktop"), "the computer's bar");
  await openPractice(page);
  await page.setViewportSize({ width: 1199, height: 800 });
  await expect(bar(page).getByRole("combobox", { name: "Food" })).toBeHidden();
  await expect(bar(page).getByRole("button", { name: "Start over" })).toBeHidden();
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(bar(page).getByRole("combobox", { name: "Food" })).toBeVisible();
  await expect(bar(page).getByRole("group", { name: "More" })).toBeHidden();
  await bar(page).getByRole("combobox", { name: "Food" }).selectOption({ label: "No food" });
  await lookButton(bar(page)).click();
  await bar(page).getByRole("menuitem", { name: /^All looks/ }).click();
  const names = await page.locator(".look-card-name").allTextContents();
  await page.keyboard.press("Escape");
  expect(names).toHaveLength(KEYS.length);
  for (const name of names) {
    await pickLook(bar(page), name, { from: "every look" });
    const shown = await bar(page).evaluate((element) => {
      const parts = [...element.querySelectorAll<HTMLElement>(":scope > *")].filter((part) => part.getBoundingClientRect().width > 0);
      const over = parts.slice(1).filter((part, at) => part.getBoundingClientRect().left < parts[at].getBoundingClientRect().right);
      const name = element.querySelector(".look-open-name") as HTMLElement;
      // A list never reports its text as cut (scrollWidth equals clientWidth), so measure it: the room inside the list's
      // padding must hold its widest option, set in a hidden span with the list's own font. A list in More, shut, is not in the line.
      const lists = [...element.querySelectorAll<HTMLSelectElement>(".practice-field-list")].filter((list) => list.getBoundingClientRect().width > 0);
      const fields = lists.map((list) => {
        const own = getComputedStyle(list);
        const ruler = document.createElement("span");
        ruler.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${own.font};letter-spacing:${own.letterSpacing}`;
        element.append(ruler);
        const widest = Math.max(...[...list.options].map((option) => ((ruler.textContent = option.text), ruler.getBoundingClientRect().width)));
        ruler.remove();
        const room = list.getBoundingClientRect().width - parseFloat(own.paddingLeft) - parseFloat(own.paddingRight);
        return room < widest ? `${list.labels?.[0]?.textContent}: ${room}px holds ${widest}px` : "";
      });
      // A part squeezed under its contents' width lets them spill over the next part, though the two boxes do not meet.
      const spilled = parts.filter((part) => part.scrollWidth > part.clientWidth + 1).map((part) => `${part.className} spills`);
      return {
        over: over.map((part) => part.textContent),
        cut: [name.scrollWidth > name.clientWidth ? name.textContent : "", ...fields, ...spilled].filter(Boolean),
        sideways: element.scrollWidth > element.clientWidth || document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(shown, name).toEqual({ over: [], cut: [], sideways: false });
  }
});

test("On a phone of 320 and of 390 pixels, every look's name reads whole in the bar, and the bar is one line", async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the phone's bar");
  await openPractice(page);
  await lookButton(bar(page)).click();
  await bar(page).getByRole("menuitem", { name: /^All looks/ }).click();
  const names = await page.locator(".look-card-name").allTextContents();
  await page.keyboard.press("Escape");
  expect(names).toHaveLength(KEYS.length);
  for (const name of names) {
    await pickLook(bar(page), name, { from: "every look" });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const shown = await bar(page).evaluate((element) => {
        const name = element.querySelector(".look-open-name") as HTMLElement;
        const box = name.getBoundingClientRect();
        const buttons = [...element.querySelectorAll<HTMLElement>(":scope > button, :scope > div > button, :scope > .look-picker > button")];
        return {
          // A line that the clamp hides: more than half a line of words under the box.
          cut: name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight + Number.parseFloat(getComputedStyle(name).lineHeight) / 2,
          inside: box.right <= element.clientWidth && box.width > 0,
          sideways: element.scrollWidth > element.clientWidth || document.documentElement.scrollWidth > window.innerWidth,
          height: element.getBoundingClientRect().height,
          small: buttons.filter((button) => button.getBoundingClientRect().height < 44 || button.getBoundingClientRect().width < 44).length,
        };
      });
      const at = `${width}px, ${name}`;
      expect(shown.cut, at).toBe(false);
      expect(shown.inside, at).toBe(true);
      expect(shown.sideways, at).toBe(false);
      expect(shown.height, at).toBeLessThanOrEqual(60);
      expect(shown.small, at).toBe(0);
    }
  }
  // The short list, open: it lies in the window with the chosen look's check mark, and the page does not go sideways.
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await lookButton(bar(page)).click();
    const menu = bar(page).getByRole("menu", { name: "Look" });
    await expect(menu).toBeVisible();
    const open = await menu.evaluate((list) => {
      const box = list.getBoundingClientRect();
      const check = list.querySelector(".look-check")?.getBoundingClientRect();
      return {
        inside: box.left >= 0 && box.right <= window.innerWidth,
        check: check !== undefined && check.left >= 0 && check.right <= window.innerWidth,
        sideways: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(open, `${width}px, the short list open`).toEqual({ inside: true, check: true, sideways: false });
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
  // More, at the narrowest: every control in it is in the window, and none sends the page sideways.
  await page.setViewportSize({ width: 320, height: 800 });
  await bar(page).getByRole("button", { name: "More", exact: true }).click();
  const more = bar(page).getByRole("group", { name: "More" });
  await expect(more).toBeVisible();
  const box = await more.boundingBox();
  expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 320).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Every look, at the narrowest, fills the screen and does not send it sideways.
  await lookButton(bar(page)).click();
  await bar(page).getByRole("menuitem", { name: /^All looks/ }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a look" });
  expect(await dialog.evaluate((box) => [box.getBoundingClientRect().width, box.scrollWidth <= box.clientWidth])).toEqual([320, true]);
});

// The practice menu has its longest dish taken by its longest last name: that tile is four lines. Nine dishes come
// before Other, so Other shares the last row two across (a phone) and is alone on it three across (a computer).
test("On the dish step, the dishes' rows are one height, and Other alone on its row is as tall as its own words", async ({ page }, info) => {
  await openPractice(page);
  await toTheDishes(page, "Rowan");
  const threeAcross = !info.project.name.endsWith("phone");
  for (const state of ["light", "Other picked, its box open", "dark"]) {
    if (state === "dark") {
      await (await control(page, "radio", "Dark")).check();
      await closeMore(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    }
    if (state.startsWith("Other")) {
      await page.getByText("Other", { exact: true }).click();
      await expect(page.getByLabel("What are you bringing?")).toBeVisible();
    }
    await expectTidyDishGrid(page, state, threeAcross);
  }
});

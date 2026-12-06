import { type Browser, expect, type Locator, type Page, type Route, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { worstContrast } from "./contrast";
import { expectTidyDishGrid } from "./dish-grid";
import { aFreshEvent } from "./fresh";
import { guestHeaders } from "./open-host";
import { ownSizeOnly } from "./own-size";

// The reply path, as a guest goes through it. Ported from today's browser tests of the guest's side
// (tests/browser/flow.mjs and families.mjs); the flight, the reveal, and the dark look come in a later slice.

// The host's own dishes: in the list where the host put them, crossed out, with the host family's name.
const HOSTS = ["Roast chicken (Alder)", "Gravy (Alder)"];
const HOST_PLATES = ["Alder: Roast chicken", "Alder: Gravy"];

test.beforeEach(aFreshEvent);

async function open(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
}

// A new phone: its own cookies, nothing shared with the others.
async function phone(browser: Browser, baseURL: string | undefined, size = { width: 390, height: 844 }) {
  const context = await browser.newContext({ ...STILL, baseURL, viewport: size });
  const page = await context.newPage();
  await open(page);
  return page;
}

const asked = (page: Page) => page.locator("[data-step]").evaluateAll((steps) => steps.map((step) => (step as HTMLElement).dataset.step));
const dish = (page: Page, key: string) => page.locator(`#dishes label:has(input[value="${key}"])`);
const plates = (page: Page) => page.locator(".plate").evaluateAll((all) => all.map((plate) => `${plate.querySelector(".who")?.textContent}: ${plate.querySelector(".what")?.textContent}`));
const crossedOut = (page: Page) =>
  page.locator("#dishes label.taken").evaluateAll((all) => all.map((label) => `${label.querySelector(".dish-name")?.textContent} (${label.querySelector(".taken-by")?.textContent})`));
// The dishes that stay open and already have a household: "Drinks: so far: Maple".
const soFar = (page: Page) =>
  page
    .locator("#dishes label:not(.taken)")
    .evaluateAll((all) => all.filter((label) => label.querySelector(".taken-by")?.textContent).map((label) => `${label.querySelector(".dish-name")?.textContent}: ${label.querySelector(".taken-by")?.textContent}`));

// Answer every question up to the dishes, and stop there.
async function sayYes(page: Page, household: string, count: number, names: string) {
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill(household);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill(String(count));
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill(names);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator("#dishes")).toBeVisible();
}

async function reply(page: Page) {
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
}

test("a No needs only the last name; then a change to Yes goes one question at a time, to the thanks and the dinner table", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await expect(page.getByText("Can you make it?")).toBeVisible();
  expect(await asked(page)).toEqual([]);

  // --- a No needs only the last name ---
  await page.getByText("No", { exact: true }).click();
  expect(await asked(page)).toEqual(["household"]);
  await expect(page.getByLabel("Last name")).toBeFocused();
  await expect(page.getByRole("button", { name: "Reply", exact: true })).toHaveCount(0);
  await page.getByLabel("Last name").fill("Rowan");
  await reply(page);
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. We'll miss you this year.");
  // No dinner table and no calendar link for a household that is not coming.
  await expect(page.locator(".table-top, #calendar-line")).toHaveCount(0);

  // --- change to Yes: one question at a time ---
  await page.getByRole("button", { name: "Change your reply" }).click();
  await expect(page.getByLabel("Last name")).toHaveValue("Rowan");
  await page.getByText("Yes", { exact: true }).click();
  expect(await asked(page)).toEqual(["household"]);
  // Next with a blank box says what is missing. A box that is full says so.
  await page.getByLabel("Last name").fill("");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator("#msg-household")).toHaveText("Please type your last name.");
  await page.getByLabel("Last name").fill("x".repeat(70));
  await expect(page.getByLabel("Last name")).toHaveValue("x".repeat(60));
  await expect(page.locator("#msg-household")).toHaveText("That is the limit: 60 characters.");
  await page.getByLabel("Last name").fill("Rowan");
  await expect(page.locator("#msg-household")).toHaveText("");
  await page.getByRole("button", { name: "Next" }).click();
  expect(await asked(page)).toEqual(["household", "headcount"]);
  // An empty headcount does not move on, and says why.
  await page.getByRole("button", { name: "Next" }).click();
  expect(await asked(page)).toEqual(["household", "headcount"]);
  await expect(page.locator("#msg-headcount")).toHaveText("Please type how many are coming, as a number.");
  await expect(page.getByLabel("How many people, including you?")).toHaveClass(/needs/);
  await page.getByLabel("How many people, including you?").fill("2");
  await page.keyboard.press("Enter"); // Enter moves on, as Next does
  expect(await asked(page)).toEqual(["household", "headcount", "names"]);
  await expect(page.getByLabel("Who's coming?")).toBeFocused();
  await page.getByLabel("Who's coming?").fill("Karl and Ute");
  await page.getByRole("button", { name: "Next" }).click();
  expect(await asked(page)).toEqual(["household", "headcount", "names", "dishes"]);
  // The list is the whole menu in the host's order. No line of words above it names the host's dishes: they are
  // in the list, crossed out, with the host family's name, and cannot be picked.
  await expect(page.locator("#host-line")).toHaveCount(0);
  await expect(page.getByText("family has:")).toHaveCount(0);
  expect(await page.locator("#dishes .dish-name").allTextContents()).toEqual(["Roast chicken", "Gravy", "Mashed potatoes", "Salad", "Rolls and butter", "Pumpkin pie", "Another dessert", "Drinks", "Other"]);
  // With no other reply yet, only the host's two have a name under them.
  expect(await page.locator("#dishes .taken-by").allTextContents()).toEqual(["Alder", "Alder", "", "", "", "", "", "", ""]);
  expect(await crossedOut(page)).toEqual(HOSTS);
  await expect(dish(page, "gravy").locator("input")).toBeDisabled();
  // A tap on a host's dish picks nothing: no Reply comes up.
  await dish(page, "gravy").click({ force: true });
  await expect(dish(page, "gravy").locator("input")).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Reply", exact: true })).toHaveCount(0);
  await dish(page, "pumpkin pie").click();
  await dish(page, "rolls").click();
  // Other: no text box until Other is picked.
  await expect(page.getByLabel("What are you bringing?")).toHaveCount(0);
  await dish(page, "other").click();
  await page.getByLabel("What are you bringing?").fill("Glazed ham");
  // A dish brings in the allergies and Reply.
  expect(await asked(page)).toEqual(["household", "headcount", "names", "dishes", "food_note"]);
  await reply(page);

  // --- the thanks and the dinner table ---
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. Looking forward to Harvest Supper.");
  // The thanks says back the reply in words, under its own heading.
  const yourReply = page.getByRole("list", { name: "Your reply" }).getByRole("listitem");
  const said = ["The Rowan family · 2 coming", "Karl and Ute", "Bringing: Rolls and butter, Pumpkin pie, Other: Glazed ham"];
  await expect(yourReply).toHaveText(said);
  // The thanks takes the focus, so a screen reader says the reply is in; and the page comes back up to it.
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeInViewport();
  await expect(page.locator(".table-head")).toHaveText(
    "The dinner table so farEach plate is a dish, with the family bringing it. Yours glow blue. Tap a dish to see who is coming.",
  );
  expect(await plates(page)).toEqual([...HOST_PLATES, "Rowan: Rolls and butter", "Rowan: Pumpkin pie", "Rowan: Glazed ham"]);
  await expect(page.locator(".plate").first()).toHaveAttribute("aria-label", "Roast chicken, the Alder family. Show who is coming.");
  // Only this household's plates have the blue ring. (With motion on, the ring also glows: scene.spec.ts.)
  const glowing = await page.locator(".plate").evaluateAll((all) => all.filter((plate) => getComputedStyle(plate.querySelector("svg") as Element).boxShadow.includes("94, 230, 242")).map((plate) => plate.querySelector(".who")?.textContent));
  expect(glowing).toEqual(["Rowan", "Rowan", "Rowan"]);
  // The line under the table says nothing until a tap: the hint is in the help line over it.
  await expect(page.locator("#table-who")).toHaveText("");
  await page.locator(".plate.mine").first().click();
  await expect(page.locator("#table-who")).toHaveText("Rowan: Karl and Ute");
  await page.locator(".plate.host").first().click();
  await expect(page.locator("#table-who")).toHaveText("Alder: your hosts");
  // The calendar: Apple and Outlook get the same file, and Google gets a link with the same times. No address in either.
  const links = page.locator("#calendar-line a");
  expect(await links.allTextContents()).toEqual(["Apple", "Google", "Outlook"]);
  expect(await links.nth(0).getAttribute("href")).toBe(await links.nth(2).getAttribute("href"));
  expect(await links.nth(1).getAttribute("href")).toContain("dates=20311003T230000Z%2F20311004T020000Z");
  // The entry says what the household brings and how many come: the menu's words only, not "Other"'s own.
  const google = new URL((await links.nth(1).getAttribute("href")) as string);
  expect(google.searchParams.get("details")).toBe("You're bringing: Rolls and butter, Pumpkin pie · 2 coming");
  // The three are buttons, each big enough to tap, side by side in one row.
  await expect(page.getByRole("group", { name: "Add it to your calendar" })).toBeVisible();
  const boxes = await links.evaluateAll((all) => all.map((link) => link.getBoundingClientRect()));
  expect(boxes.map((box) => box.height >= 44)).toEqual([true, true, true]);
  expect(new Set(boxes.map((box) => Math.round(box.top))).size).toBe(1);
  // On the narrowest phone, with normal text and with text at 200%: three in a row, or one under the other, never two
  // and one. Each keeps its name and its 44 px.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: size?.height ?? 800 });
  for (const text of ["100%", "200%"]) {
    await page.evaluate((text) => (document.documentElement.style.fontSize = text), text);
    const group = page.getByRole("group", { name: "Add it to your calendar" });
    for (const name of ["Apple", "Google", "Outlook"]) await expect(group.getByRole("link", { name, exact: true })).toBeVisible();
    const narrow = await links.evaluateAll((all) => all.map((link) => link.getBoundingClientRect()));
    expect(narrow.map((box) => box.height >= 44), `44 px tall, text at ${text}`).toEqual([true, true, true]);
    expect([1, 3], `rows at 320 px, text at ${text}`).toContain(new Set(narrow.map((box) => Math.round(box.top))).size);
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  if (size) await page.setViewportSize(size);
  const file =await page.request.get((await links.nth(0).getAttribute("href")) as string);
  expect([file.headers()["content-type"], (await file.text()).includes("DTSTART:20311003T230000Z")]).toEqual(["text/calendar; charset=utf-8", true]);

  // --- a return visit ---
  await page.goto("/");
  await expect(page.locator("#thanks-line")).toHaveText("We have you down. Looking forward to Harvest Supper.");
  await expect(yourReply).toHaveText(said);
  await expect(page.locator(".plate")).toHaveCount(5);
  await page.getByRole("button", { name: "Change your reply" }).click();
  await expect(page.getByLabel("Last name")).toHaveValue("Rowan");
  await expect(page.getByLabel("How many people, including you?")).toHaveValue("2");
  await expect(page.getByLabel("Who's coming?")).toHaveValue("Karl and Ute");
  // Its own dishes are ticked, can be changed, and are not crossed out. The note under Other counts it too, as you.
  expect(await page.locator("#dishes input:checked").evaluateAll((all) => all.map((box) => [(box as HTMLInputElement).value, (box as HTMLInputElement).disabled]))).toEqual([
    ["rolls", false],
    ["pumpkin pie", false],
    ["other", false],
  ]);
  expect(await crossedOut(page)).toEqual(HOSTS);
  await expect(dish(page, "other").locator(".taken-by")).toHaveText("so far: Glazed ham (you)");
  // The way out of a change that is not wanted: nothing is saved, and the thanks comes back.
  await dish(page, "rolls").click();
  await page.getByRole("button", { name: "Keep my reply as it is" }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect((await (await page.request.get("/api/invite")).json()).reply.dishes).toEqual(["rolls", "pumpkin pie", "other"]);
  // A dish it drops leaves the dinner table.
  await page.getByRole("button", { name: "Change your reply" }).click();
  await dish(page, "pumpkin pie").click();
  await reply(page);
  expect((await plates(page)).filter((plate) => plate.startsWith("Rowan"))).toEqual(["Rowan: Rolls and butter", "Rowan: Glazed ham"]);
  await expect(yourReply).toHaveText([said[0], said[1], "Bringing: Rolls and butter, Other: Glazed ham"]);

  expect(errors).toEqual([]);
});

test("another household sees who has each dish, cannot take one that is taken, and cannot change a reply that is not its own", async ({ page, browser, baseURL }) => {
  await open(page);
  await sayYes(page, "Rowan", 2, "Karl and Ute");
  await dish(page, "rolls").click();
  await dish(page, "other").click();
  await page.getByLabel("What are you bringing?").fill("Glazed ham");
  await reply(page);

  const other = await phone(browser, baseURL);
  // A stranger to the first reply: no thanks, and the form.
  await expect(other.getByText("Can you make it?")).toBeVisible();
  await sayYes(other, "Someone", 1, "Sam");
  expect(await crossedOut(other)).toEqual([...HOSTS, "Rolls and butter (Rowan)"]);
  expect(await soFar(other)).toEqual(["Other: so far: Glazed ham (Rowan)"]);
  // A crossed-out dish cannot be picked.
  await dish(other, "rolls").click({ force: true });
  await expect(other.locator("#dishes input:checked")).toHaveCount(0);

  // A second browser that types the first household's name is asked whether it is that household, with the names
  // the table shows. "Yes, that's us" says what to do, in plain words, and nothing changes.
  await other.getByLabel("Last name").fill(" ROWAN ");
  await dish(other, "salad").click();
  await other.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(other.locator(".taken-ask")).toHaveText("A Rowan family (Karl and Ute) has already replied from another phone or computer. Is that you?");
  await other.getByRole("button", { name: "Yes, that's us" }).click();
  await expect(other.locator("#msg-household")).toHaveText("The Rowan family has already replied. To change that reply, use the phone or computer that sent it, or ask Ann Alder.");
  await expect(other.getByRole("heading", { name: "Thank you" })).toHaveCount(0);
  await page.goto("/");
  await expect(page.locator("#thanks-line")).toHaveText("We have you down. Looking forward to Harvest Supper.");
  await other.context().close();
});

// The host, 2026-10-23: "I invited two sets of [one surname], how would I know which said yes?"
test("two households with one last name: the second says it is another, adds its first names, and both are at the table", async ({ page, browser, baseURL }) => {
  await open(page);
  await sayYes(page, "Rowan", 2, "Karl and Ute");
  await dish(page, "rolls").click();
  await reply(page);

  const other = await phone(browser, baseURL);
  await sayYes(other, "Rowan", 2, "Tom and Ann");
  await dish(other, "salad").click();
  await other.getByRole("button", { name: "Reply", exact: true }).click();
  await other.getByRole("button", { name: "No, we're another Rowan family" }).click();
  const first = other.getByLabel("Your first names, so Ann Alder can tell you apart");
  await expect(first).toBeFocused();
  // The first names are needed.
  await other.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(other.locator("#msg-household")).toHaveText("Please type your first names.");
  await first.fill("Tom and Ann");
  await reply(other);
  // Its own plate comes first on its thanks, as for any household.
  expect(await plates(other)).toEqual([...HOST_PLATES, "Rowan (Tom and Ann): Salad", "Rowan: Rolls and butter"]);
  // Each phone keeps its own reply.
  await other.reload();
  await expect(other.locator("#thanks-line")).toHaveText("We have you down. Looking forward to Harvest Supper.");
  await other.getByRole("button", { name: "Change your reply" }).click();
  await expect(other.getByLabel("Last name")).toHaveValue("Rowan (Tom and Ann)");
  await other.context().close();
});

test("a mistake is said where the guest is: a number of people out of range at Next, and a dish taken meanwhile beside Reply and at the dishes", async ({ page, browser, baseURL }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Birchwood");
  await page.getByRole("button", { name: "Next" }).click();
  const people = page.getByLabel("How many people, including you?");
  await people.fill("123");
  await page.getByRole("button", { name: "Next" }).click();
  // Refused at Next, under its box, in view: the form does not move on.
  await expect(page.locator("#msg-headcount")).toHaveText("Please type a number from 1 to 99.");
  await expect(page.locator("#msg-headcount")).toBeInViewport();
  await expect(page.getByLabel("Who's coming?")).toHaveCount(0);
  await people.fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Karl, Ute and Mina");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="salad"])').click();
  // Meanwhile another household, on a phone of its own, takes the salad.
  const other = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await other.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await other.request.get("/api/invite")).json();
  const taken = await other.request.post("/api/reply", { data: { coming: true, household: "Rowan", headcount: 2, names: "Tom and Ann", dishes: ["salad"], stamp }, headers: await guestHeaders(other) });
  expect(taken.status()).toBe(200);
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  const words = "Salad is already taken by the Rowan family. Please pick something else.";
  await expect(page.locator(".reply-error")).toHaveText(words);
  // The form goes back to the dishes: the words are under them, and in view.
  await expect(page.locator("#msg-dishes")).toHaveText(words);
  await expect(page.locator("#msg-dishes")).toBeInViewport();
  // Nothing is said at the form's top, out of view.
  expect(await page.locator("#reply-form").evaluate((form) => form.firstElementChild?.classList.contains("error"))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await other.context().close();
});

test("four households on four phones: each sees what the others bring", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const HOUSEHOLDS = [
    { name: "Birch", count: 4, names: "Anna, Ben, Cal, Dee", dishes: ["mashed potatoes"], plates: ["Birch: Mashed potatoes"] },
    { name: "Rowan", count: 2, names: "Karl and Ute", dishes: ["rolls", "salad"], plates: ["Rowan: Salad", "Rowan: Rolls and butter"] },
    { name: "Maple", count: 5, names: "Eva, Finn, Gus, Hal, Ida", dishes: ["pumpkin pie", "drinks"], plates: ["Maple: Pumpkin pie", "Maple: Drinks"] },
    { name: "Cedar", count: 3, names: "Jo, Kit, Lou", dishes: ["dessert", "drinks"], plates: ["Cedar: Another dessert", "Cedar: Drinks"] },
  ];
  const OPEN = ["Another dessert", "Drinks"]; // dishes several households may bring
  const MENU = ["Mashed potatoes", "Salad", "Rolls and butter", "Pumpkin pie"]; // in the order the form lists them
  const claimed: Record<string, string> = {};
  const phones: Page[] = [];
  const earlier: typeof HOUSEHOLDS = [];

  for (const household of HOUSEHOLDS) {
    // The last household answers on a short screen, as a phone has while its keyboard is up. The dish
    // question is then longer than the screen, and its first line must not scroll off the top.
    const short = household === HOUSEHOLDS.at(-1);
    const one = await phone(browser, baseURL, short ? { width: 390, height: 480 } : undefined);
    phones.push(one);
    await sayYes(one, household.name, household.count, household.names);
    if (short) {
      await expect(one.locator("#dish-label")).toBeInViewport();
      await one.setViewportSize({ width: 390, height: 844 });
    }
    // Before it picks, each household sees the host and every household that replied earlier.
    const open = OPEN.filter((label) => earlier.some((before) => before.plates.includes(`${before.name}: ${label}`))).map(
      (label) => `${label}: so far: ${earlier.filter((before) => before.plates.includes(`${before.name}: ${label}`)).map((before) => before.name).join(", ")}`,
    );
    expect((await soFar(one)).sort(), `${household.name} sees who has an open dish so far`).toEqual(open.sort());
    expect(await crossedOut(one), `${household.name} finds the earlier dishes crossed out`).toEqual([...HOSTS, ...MENU.filter((label) => label in claimed).map((label) => `${label} (${claimed[label]})`)]);
    for (const key of household.dishes) await dish(one, key).click();
    for (const plate of household.plates) {
      const label = plate.split(": ")[1];
      if (!OPEN.includes(label)) claimed[label] = household.name;
    }
    await reply(one);
    earlier.push(household);
    // The host's plates first, then this household's own, then the households before it.
    expect(await plates(one), `${household.name}'s dinner table`).toEqual([...HOST_PLATES, ...household.plates, ...earlier.filter((before) => before !== household).flatMap((before) => before.plates)]);
  }

  // The first household comes back later: everyone is on the table now, and only its own dish is marked as its own.
  await phones[0].goto("/");
  await expect(phones[0].locator(".plate")).toHaveCount(9);
  expect(await plates(phones[0])).toEqual([...HOST_PLATES, ...HOUSEHOLDS.flatMap((household) => household.plates)]);
  expect(await phones[0].locator(".plate.mine .who").allTextContents()).toEqual(["Birch"]);
  await phones[0].locator(".plate", { hasText: "Maple" }).first().click();
  await expect(phones[0].locator("#table-who")).toHaveText("Maple: Eva, Finn, Gus, Hal, Ida");
  for (const one of phones) await one.context().close();
});

test("on a phone, the card starts near the top, and a question's box has the cursor inside the tap that opened it", async ({ page }, info) => {
  await open(page);
  const size = page.viewportSize() ?? { width: 0, height: 0 };
  // The card is at the top, as on today's site, and not in the middle: the first boxes are then high on the
  // screen, and the page has room to scroll below the card.
  const top = await page.locator(".card").evaluate((card) => Math.round(card.getBoundingClientRect().top));
  expect(top).toBeGreaterThanOrEqual(Math.floor(size.height * (info.project.name.endsWith("phone") ? 0.04 : 0.07)) - 1);
  expect(top).toBeLessThanOrEqual(Math.ceil(size.height * 0.07) + 1);

  // An iPhone brings its keyboard up only for a cursor that is set inside the tap. So the box must have the
  // cursor before the tap's own script ends, not a moment later.
  const during = await page.evaluate(() => {
    document.querySelector<HTMLInputElement>('input[name="coming"][value="yes"]')?.click();
    return document.activeElement?.id;
  });
  expect(during).toBe("last_name");
  await page.getByLabel("Last name").fill("Rowan");
  const next = await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-step="household"] .next')?.click();
    return document.activeElement?.id;
  });
  expect(next).toBe("headcount");
  // Enter moves on the same way.
  await page.getByLabel("How many people, including you?").fill("2");
  const entered = await page.evaluate(() => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    return document.activeElement?.id;
  });
  expect(entered).toBe("names");
});

test("the locked page's line stays in the middle of the screen", async ({ page }) => {
  // The page's own notice, when the data is refused: open the page as a guest, then lose the cookie.
  await open(page);
  await page.context().clearCookies();
  await page.route("**/api/invite", (route) => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "This invitation opens from its link." }) }));
  await page.goto(`/?k=${GUEST_CODE}`);
  const notice = page.getByRole("alert");
  await expect(notice).toHaveText("This invitation opens from its link.");
  const [middle, height] = await notice.evaluate((line) => [line.getBoundingClientRect().top + line.getBoundingClientRect().height / 2, window.innerHeight]);
  expect(Math.abs(middle - height / 2)).toBeLessThan(height * 0.1);
});

test("on a touch screen, the page has room to move a box above the keyboard for as long as the reply form is on it", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const context = await browser.newContext({ ...STILL, baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await open(page);
  // The rule is for a screen that is touched. An engine that does not report one here cannot check it.
  test.skip(!(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches)), "this engine does not report a touch screen");
  // The page can scroll by more than the height a keyboard takes.
  const room = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  // The room is there before a box has the cursor, and it does not come and go with the cursor: a page that
  // loses it between two boxes is pulled back up.
  expect(await room()).toBeGreaterThan(844 * 0.3);
  await page.getByText("Yes", { exact: true }).tap();
  await expect(page.getByLabel("Last name")).toBeFocused();
  const withTheCursor = await room();
  await page.getByLabel("Last name").blur();
  expect(await room()).toBe(withTheCursor);
  await context.close();
});

test("on a touch screen, every box of the form can be moved to the part of the screen above a keyboard", async ({ browser, baseURL }) => {
  // An iPhone with Safari's bars: 664 of the screen's 844 are the page's. Its keyboard, with the bars over it,
  // covers the lowest 380 of those while a guest types.
  ownSizeOnly();
  const [SCREEN, KEYBOARD] = [664, 380];
  const context = await browser.newContext({ ...STILL, baseURL, viewport: { width: 390, height: SCREEN }, hasTouch: true });
  const page = await context.newPage();
  await open(page);
  test.skip(!(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches)), "this engine does not report a touch screen");
  // The page must be able to scroll far enough to put the box that has the cursor in the middle of what is
  // left above the keyboard. This is how far it can scroll, less how far it must: never under zero.
  const spare = () =>
    page.evaluate(
      ([screen, keyboard]) => {
        const rect = (document.activeElement as HTMLElement).getBoundingClientRect();
        const must = rect.top + window.scrollY + rect.height / 2 - (screen - keyboard) / 2;
        return Math.round(document.documentElement.scrollHeight - window.innerHeight - must);
      },
      [SCREEN, KEYBOARD],
    );
  await page.getByText("Yes", { exact: true }).tap();
  for (const [label, answer] of [
    ["Last name", "Birch"],
    ["How many people, including you?", "2"],
    ["Who's coming?", "Karl and Ute"],
  ]) {
    await expect(page.getByLabel(label)).toBeFocused();
    expect(await spare(), label).toBeGreaterThanOrEqual(0);
    await page.getByLabel(label).fill(answer);
    await page.getByRole("button", { name: "Next" }).tap();
  }
  // A dish brings in the lowest box of the form: the note for the cook, near the foot of the card. The guest
  // taps it.
  await page.locator('#dishes label:has(input[value="salad"])').tap();
  const note = page.locator('[data-step="food_note"] input');
  await note.tap();
  await expect(note).toBeFocused();
  expect(await spare(), "the note for the cook").toBeGreaterThanOrEqual(0);
  await context.close();
});

// The made-up event has eight dishes before Other: Other is alone on the last row two across (a phone), and shares it
// three across (a computer). The longest last name a reply can have takes a dish, so that tile is tall.
test("On the guest's dish step, the dishes' rows are one height, and Other alone on its row is as tall as its own words", async ({ page }, info) => {
  await open(page);
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const long = { coming: true, household: "Featherstonehaugh-Montgomery-Abernathy", headcount: 2, names: "Tom and Ann", dishes: ["mashed potatoes"], stamp };
  expect((await page.request.post("/api/reply", { data: long, headers: await guestHeaders(page) })).status()).toBe(200);
  await page.context().clearCookies();
  await open(page);
  await sayYes(page, "Rowan", 2, "Ash and Bo");
  expect(await crossedOut(page)).toContain("Mashed potatoes (Featherstonehaugh-Montgomery-Abernathy)");
  const twoAcross = info.project.name.endsWith("phone");
  await expectTidyDishGrid(page, "light", twoAcross);
  await page.getByText("Other", { exact: true }).click();
  await expect(page.getByLabel("What are you bringing?")).toBeVisible();
  await expectTidyDishGrid(page, "Other picked, its box open", twoAcross);
});

// What a chosen pill draws before its word: a check mark, or nothing.
const mark = (label: Locator) => label.evaluate((el) => {
  const before = getComputedStyle(el, "::before");
  return before.content !== "none" && Number.parseFloat(before.width) > 0;
});

test("Yes and No are at least 44 px tall, and the one that is chosen has a check mark before its word", async ({ page }) => {
  await open(page);
  const group = page.getByRole("radiogroup", { name: "Can you make it?" });
  const [yes, no] = [group.locator("label", { hasText: "Yes" }), group.locator("label", { hasText: "No" })];
  expect(await group.locator("label").evaluateAll((all) => all.map((label) => label.getBoundingClientRect().height >= 44))).toEqual([true, true]);
  expect([await mark(yes), await mark(no)]).toEqual([false, false]);
  await yes.click();
  expect([await mark(yes), await mark(no)]).toEqual([true, false]);
  // The mark is drawn, not written: the answer's name is still its word alone.
  await expect(page.getByRole("radio", { name: "Yes", exact: true })).toBeChecked();
  await page.getByText("No", { exact: true }).click();
  expect([await mark(yes), await mark(no)]).toEqual([false, true]);
});

// How a control is drawn: its ground, and the ring inside its edge.
const drawn = (control: Locator) =>
  control.evaluate((el) => {
    const style = getComputedStyle(el);
    return { ground: style.backgroundColor, ring: style.boxShadow };
  });

for (const look of ["light", "dark"] as const) {
  test(`a chosen Yes is not drawn as Next, in the ${look} look: a pale ground with a ring, and words that can be read`, async ({ page }) => {
    await page.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    await open(page);
    const yes = page.getByRole("radiogroup", { name: "Can you make it?" }).locator("label", { hasText: "Yes" });
    await yes.click();
    const [chosen, next] = [await drawn(yes), await drawn(page.getByRole("button", { name: "Next" }))];
    expect(chosen.ground).not.toBe(next.ground);
    // Pale, not filled: a filled amber with the ring kept is still drawn as Next (review of #276).
    const alpha = Number(/^rgba\(.*, ([\d.]+)\)$/.exec(chosen.ground)?.[1] ?? 1);
    expect(alpha, chosen.ground).toBeLessThan(0.5);
    expect(chosen.ring).not.toBe("none");
    expect(next.ring).toBe("none");
    expect(await worstContrast(yes)).toBeGreaterThanOrEqual(4.5);
  });
}

test("Who's coming? reads back twelve names and a long last name in full: the box grows with them, up to four lines, then scrolls", async ({ page }, info) => {
  await open(page);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("12");
  await page.getByRole("button", { name: "Next" }).click();
  const box = page.getByLabel("Who's coming?");
  await expect(box).toBeFocused();
  // The box's lines: its height inside its padding, in lines of its words; and whether every word is in sight.
  const shape = () =>
    box.evaluate((el) => {
      const style = getComputedStyle(el);
      const inside = el.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
      return { lines: Math.round(inside / Number.parseFloat(style.lineHeight)), whole: el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1, scrolls: style.overflowY };
    });
  await box.fill("Anna");
  expect(await shape()).toMatchObject({ lines: 1, whole: true });
  const twelve = "Anna, Ben, Clara, David, Emma, Felix, Greta, Hugo, Ida, Jonas, Klara and Lukas Wolfeschlegelsteinhausenberger";
  await box.fill(twelve);
  await expect(box).toHaveValue(twelve);
  const grown = await shape();
  expect(grown.whole, "every name in sight").toBe(true);
  expect(grown.lines).toBeGreaterThan(1);
  expect(grown.lines).toBeLessThanOrEqual(4);
  // At the most the box takes, a phone's box stops at four lines, and scrolls.
  await box.fill("Anna Wolfeschlegelsteinhausenberger, ".repeat(6).slice(0, 200));
  const full = await shape();
  expect(full.lines).toBeLessThanOrEqual(4);
  if (info.project.name.endsWith("phone")) expect(full).toEqual({ lines: 4, whole: false, scrolls: "auto" });
  // Enter moves on, as in a box of one line, and adds no new line.
  await box.fill(twelve);
  await page.keyboard.press("Enter");
  await expect(page.locator("#dishes")).toBeVisible();
  await expect(box).toHaveValue(twelve);
});

test("a reply that fails with no question to point at gives the focus back to Reply, which is on again; Enter tries again", async ({ page }) => {
  await open(page);
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  const fail = (route: Route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "A made-up failure." }) });
  await page.route("**/api/reply", fail);
  const button = page.getByRole("button", { name: "Reply", exact: true });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "A made-up failure." })).toBeVisible();
  await expect(button).toBeFocused();
  await expect(button).toBeEnabled();
  await page.unroute("**/api/reply", fail);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
});

import { type Browser, expect, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";

// The menu with real groups. The made-up event starts with every dish in "Any occasion", so each test moves
// dishes into other groups through the same select a host uses. Both sizes run every test (playwright.config.ts).

const FULL_BY_ONE = 'A menu can show at most 20 dishes besides "Other". Hide 1 dish first, then try again.';

test.beforeEach(aFreshEvent);

async function openTheMenu(page: Page) {
  await openAsHost(page);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
}

const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const card = (page: Page, name: string) => page.locator(".menu-card", { has: page.locator(".menu-dish", { hasText: new RegExp(`^${name}$`) }) });
const dishesIn = (page: Page, name: string) => group(page, name).locator(".menu-dish").allTextContents();
const headings = (page: Page) => page.locator(".menu-group-name").allTextContents();

// With Edit on: the dish moves to the group, and its controls close again.
async function moveToGroup(page: Page, dish: string, groupLabel: string) {
  await card(page, dish).click();
  await page.getByRole("combobox", { name: `Group for ${dish}` }).selectOption({ label: groupLabel });
  await expect(group(page, groupLabel).locator(".menu-dish", { hasText: new RegExp(`^${dish}$`) })).toBeVisible();
  await card(page, dish).click();
}

async function aGuestPage(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  return page;
}

async function guestDishes(page: Page) {
  const { dishes } = await (await page.request.get("/api/invite")).json();
  return (dishes as { key: string }[]).map((dish) => dish.key);
}

async function aGuestBrings(page: Page, dishes: string[]) {
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const reply = { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes, food_note: "", stamp };
  const sent = await page.request.post("/api/reply", { data: reply, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
}

test("the group select moves a dish under another heading, and the third group reads Any occasion", async ({ page }) => {
  await openTheMenu(page);
  expect(await headings(page)).toEqual(["Any occasion"]);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Show the Any occasion dishes" })).toBeVisible();
  await moveToGroup(page, "Drinks", "Christmas");
  await moveToGroup(page, "Pumpkin pie", "Thanksgiving");
  expect(await headings(page)).toEqual(["Any occasion", "Christmas", "Thanksgiving"]);
  expect(await dishesIn(page, "Christmas")).toEqual(["Drinks"]);
  expect(await dishesIn(page, "Thanksgiving")).toEqual(["Pumpkin pie"]);
  expect(await dishesIn(page, "Any occasion")).not.toContain("Drinks");
  // The heading stays after a reload: the group is saved, and each dish stands under it.
  await page.reload();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  expect(await headings(page)).toEqual(["Any occasion", "Christmas", "Thanksgiving"]);
  expect(await dishesIn(page, "Christmas")).toEqual(["Drinks"]);
});

test("a group's buttons hide and show its dishes for guests", async ({ page, browser, baseURL }) => {
  const guest = await aGuestPage(browser, baseURL);
  await openTheMenu(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await moveToGroup(page, "Drinks", "Christmas");
  await moveToGroup(page, "Rolls and butter", "Christmas");
  expect(await guestDishes(guest)).toContain("drinks");

  await page.getByRole("button", { name: "Hide the Christmas dishes" }).click();
  await expect(card(page, "Drinks")).toHaveClass(/off-menu/);
  await expect(card(page, "Rolls and butter")).toHaveClass(/off-menu/);
  expect(await guestDishes(guest)).not.toContain("drinks");
  expect(await guestDishes(guest)).not.toContain("rolls");
  await expect(group(page, "Any occasion").locator(".off-menu")).toHaveCount(0);

  await page.getByRole("button", { name: "Show the Christmas dishes" }).click();
  await expect(group(page, "Christmas").locator(".off-menu")).toHaveCount(0);
  expect(await guestDishes(guest)).toContain("drinks");
  await guest.context().close();
});

test("hiding a group leaves a dish a family brings on the menu, and the panel names it and says why", async ({ page, browser, baseURL }) => {
  const guest = await aGuestPage(browser, baseURL);
  await aGuestBrings(guest, ["salad"]);
  await openTheMenu(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await moveToGroup(page, "Salad", "Christmas");
  await moveToGroup(page, "Rolls and butter", "Christmas");

  await page.getByRole("button", { name: "Hide the Christmas dishes" }).click();
  await expect(group(page, "Christmas").getByRole("status")).toHaveText(
    "Still on the menu, because a family is bringing it: Salad (Birch). To hide a dish, change or delete that family's reply first.",
  );
  await expect(card(page, "Rolls and butter")).toHaveClass(/off-menu/);
  await expect(card(page, "Salad")).not.toHaveClass(/off-menu/);
  // The guest's reply still reads, and the guest still sees the dish.
  expect(await guestDishes(guest)).toContain("salad");
  const { reply } = await (await guest.request.get("/api/invite")).json();
  expect(reply.dishes).toEqual(["salad"]);
  await guest.context().close();
});

test("after a dish changes group, the keyboard stays on the same control, for each next step", async ({ page }) => {
  await openTheMenu(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await card(page, "Drinks").click();
  const select = page.getByRole("combobox", { name: "Group for Drinks" });
  for (const groupLabel of ["Christmas", "Thanksgiving", "Any occasion"]) {
    await select.focus();
    await select.selectOption({ label: groupLabel });
    await expect(group(page, groupLabel).locator(".menu-dish", { hasText: /^Drinks$/ })).toBeVisible();
    await expect(select).toBeFocused();
    await expect(select).toBeEnabled();
    await expect(select).toHaveValue(groupLabel === "Any occasion" ? "any" : groupLabel.toLowerCase());
  }
});

test("a group's arrows move the whole block, and stop at either end", async ({ page }) => {
  await openTheMenu(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await moveToGroup(page, "Drinks", "Christmas");
  await moveToGroup(page, "Another dessert", "Christmas");
  expect(await headings(page)).toEqual(["Any occasion", "Christmas"]);
  await expect(page.getByRole("button", { name: "Move Christmas one place forward" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Move Any occasion one place back" })).toBeDisabled();

  await page.getByRole("button", { name: "Move Christmas one place back" }).click();
  await expect.poll(() => headings(page)).toEqual(["Christmas", "Any occasion"]);
  // The order inside the block is kept, and the cards are drawn in the new order.
  expect(await dishesIn(page, "Christmas")).toEqual(["Drinks", "Another dessert"]);
  expect((await page.locator(".menu-dish").allTextContents()).slice(0, 2)).toEqual(["Drinks", "Another dessert"]);
  await expect(page.getByRole("button", { name: "Move Christmas one place back" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Move Any occasion one place forward" })).toBeDisabled();
});

test("outside Edit, a hidden dish says so in words, the legend explains it, and a hidden host dish still says it is yours", async ({ page }) => {
  await openTheMenu(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await card(page, "Gravy").click();
  await page.getByRole("checkbox", { name: "On this menu, Gravy" }).click();
  await expect(card(page, "Gravy")).toHaveClass(/off-menu/);
  await card(page, "Salad").click();
  await page.getByRole("checkbox", { name: "On this menu, Salad" }).click();
  await expect(card(page, "Salad")).toHaveClass(/off-menu/);
  await page.getByRole("button", { name: "Done" }).click();

  await expect(card(page, "Salad").locator(".menu-hidden")).toHaveText("hidden");
  await expect(card(page, "Gravy").locator(".menu-hidden")).toHaveText("hidden");
  await expect(card(page, "Rolls and butter").locator(".menu-hidden")).toHaveCount(0);
  await expect(page.locator(".menu-legend")).toContainText("hidden from guests");
  // The words are real text, so a screen reader says them with the dish's name.
  expect(await card(page, "Salad").evaluate((one) => one.textContent)).toBe("Saladhidden");

  // A sighted host reads it: the word has a real size on the hidden card. On a host dish that is on the menu, the
  // amber says it, and the word is for a screen reader only.
  const widthOfYours = async (name: string) => (await card(page, name).locator(".menu-yours").boundingBox())?.width ?? 0;
  expect(await widthOfYours("Gravy")).toBeGreaterThan(10);
  expect(await widthOfYours("Roast chicken")).toBeLessThanOrEqual(1);
  const lookOf = (name: string) =>
    card(page, name).evaluate((one) => {
      const style = getComputedStyle(one);
      return [style.backgroundColor, style.borderTopStyle];
    });
  expect(await lookOf("Gravy")).toEqual(["rgba(0, 0, 0, 0)", "dashed"]);
  expect((await lookOf("Roast chicken"))[0]).not.toBe("rgba(0, 0, 0, 0)");

  for (const look of ["dark", "light"]) {
    await page.getByRole("button", { name: `Switch to the ${look} look` }).click();
    expect((await lowContrast(page)).filter((line) => /menu-hidden|menu-yours/.test(line))).toEqual([]);
  }
});

test("Other and the add card stand apart from the last group, and the groups fit the page", async ({ page }) => {
  await openTheMenu(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await moveToGroup(page, "Drinks", "Christmas");
  for (const name of ["Christmas", "Any occasion"]) {
    await expect(group(page, name).locator(".menu-dish", { hasText: /^Other$/ })).toHaveCount(0);
    await expect(group(page, name).locator(".menu-dish", { hasText: /^Add a dish$/ })).toHaveCount(0);
  }
  // Below the last group's own box, and under a line that closes it.
  const last = await group(page, "Christmas").boundingBox();
  const rest = await page.locator(".menu-rest").boundingBox();
  expect(last && rest && rest.y >= last.y + last.height).toBe(true);
  await expect(page.locator(".menu-rest .menu-card")).toHaveCount(2);
  expect(await page.locator(".menu-rest").evaluate((one) => getComputedStyle(one).borderTopStyle)).toBe("solid");

  // A group's buttons wrap inside the panel; nothing makes the page scroll sideways.
  const panel = await page.locator(".hostpanel").boundingBox();
  const buttons = await page.locator(".menu-group .menu-acts button").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().right));
  expect(panel && buttons.length > 0 && buttons.every((right) => right <= panel.x + panel.width)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(group(page, "Christmas").locator(".menu-dish", { hasText: /^Other$/ })).toHaveCount(0);
  await expect(page.locator(".menu-rest .menu-dish")).toHaveText("Other");
});

test("the panel says what to do at the limit, and a hidden dish leaves room", async ({ page }) => {
  await openTheMenu(page);
  const headers = await hostHeaders(page);
  for (let number = 0; number < 12; number += 1) {
    const added = await page.request.post("/api/host/menu", { data: { change: "add", label: `Dish ${number}` }, headers });
    expect(added.status()).toBe(200);
  }
  await page.reload();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await card(page, "Add a dish").click();
  await page.getByLabel("A new dish").fill("One more");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".menu-controls").getByRole("status")).toHaveText(FULL_BY_ONE);

  await card(page, "Rolls and butter").click();
  await page.getByRole("checkbox", { name: "On this menu, Rolls and butter" }).click();
  await expect(card(page, "Rolls and butter")).toHaveClass(/off-menu/);
  await card(page, "Add a dish").click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(card(page, "One more")).toBeVisible();
});

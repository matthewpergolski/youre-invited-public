import { execFileSync } from "node:child_process";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, openAsHost } from "./open-host";
import { settled } from "./contrast";
import { layoutProblems } from "./page-checks";

// Long names and long words, where they meet a narrow box: a family's name in Menu, on the table, and in Replies; a dish
// of one long word in the dish grid; and the Replies tiles with text at 200% (spec 2026-11-25-long-names).

test.beforeEach(aFreshEvent);

// Made up, 36 letters: the long name of the design review of 2026-11-25.
const LONG = "Vanderhoeven-Oppenheimer-Castellanos";

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });

// A family replies from this tab, as the page sends it. Given a count in place of dishes, it brings the first that are open.
async function replyFrom(page: Page, household: string, dishes: string[] | number) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const invite = await (await page.request.get("/api/invite")).json();
  const open = (invite.dishes as { key: string; host: boolean }[]).filter((dish) => !dish.host && dish.key !== "other").map((dish) => dish.key);
  const brings = typeof dishes === "number" ? open.slice(0, dishes) : dishes;
  const reply = { coming: true, household, headcount: 2, names: "Karl and Ute", dishes: brings, food_note: "", stamp: invite.stamp };
  const sent = await page.request.post("/api/reply", { data: reply, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  return brings;
}

// A family replies from a phone of its own.
async function aFamilyReplies(browser: Browser, baseURL: string | undefined, household: string, dishes: string[] | number) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const brings = await replyFrom(await context.newPage(), household, dishes);
  await context.close();
  return brings;
}

async function openPanel(page: Page, panel: string) {
  await openAsHost(page);
  await page.getByRole("button", { name: panel, exact: true }).click();
  await expect(page.locator(".hostpanel")).toBeVisible();
}

// How many lines a box's words take.
const lines = (box: Locator) =>
  box.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].filter((line) => line.width > 0).map((line) => Math.round(line.top))).size;
  });

test("in Menu, each family that brings a dish has its own mark: one line, the whole name in its text and its title", async ({ page, browser, baseURL }) => {
  sql("update events_dish set shared = true where key = 'salad'");
  await aFamilyReplies(browser, baseURL, LONG, ["salad"]);
  await aFamilyReplies(browser, baseURL, "Birch", ["salad"]);
  await openPanel(page, "Menu");
  const marks = page.locator(".menu-card", { has: page.locator(".menu-dish", { hasText: /^Salad$/ }) }).locator(".menu-by");
  await expect(marks).toHaveText([LONG, "Birch"]);
  // At the test's own size and at 320 px: one line, and the mark as tall as its line (a box that clips can shrink).
  for (const width of [page.viewportSize()?.width ?? 0, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const mark of await marks.all()) {
      const name = await mark.textContent();
      await expect(mark).toHaveAttribute("title", name ?? "");
      expect(await lines(mark), `${name} is one line at ${width} px`).toBe(1);
      expect(await mark.evaluate((el) => el.scrollHeight - el.clientHeight), `${name} shows its line at ${width} px`).toBeLessThanOrEqual(0);
    }
  }
  // A name wider than its card ends in "…": the mark is no wider than the card, and its words go on past it.
  const long = await marks.first().evaluate((mark) => {
    const card = (mark.closest(".menu-card") as HTMLElement).getBoundingClientRect();
    const box = mark.getBoundingClientRect();
    return { inside: box.left >= card.left && box.right <= card.right, cut: mark.scrollWidth > mark.clientWidth, ends: getComputedStyle(mark).textOverflow };
  });
  expect(long.inside).toBe(true);
  if (long.cut) expect(long.ends).toBe("ellipsis");
  expect(await layoutProblems(page)).toEqual([]);
});

// Fact f-20261126-e531 (#263's review): a mark's title shows on hover only, and a phone has none. A tap or a key on the
// card shows each whole name under its row (spec 2026-11-26-menu-names).
test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  test("in Menu, a tap or a key on a card with a cut name shows each whole name under its row, at 390 and 320 px with text at 200%", async ({ page, browser, baseURL }) => {
    sql("update events_dish set shared = true where key = 'salad'");
    await aFamilyReplies(browser, baseURL, LONG, ["salad"]);
    // Made up, 35 letters with no hyphen: a name with no place to break.
    const ONE_WORD = "Wolfeschlegelsteinhausenbergerdorff";
    await aFamilyReplies(browser, baseURL, ONE_WORD, ["salad"]);
    await openPanel(page, "Menu");
    const own = page.viewportSize();
    const card = page.locator(".menu-card", { has: page.locator(".menu-dish", { hasText: /^Salad$/ }) });
    const names = page.locator(".menu-names");
    // The names sit right under the card's row: no card of the grid between them and the card, none over them, and the
    // rows above them full (a row with a gap in it: the cards after the names left the card's row).
    const underItsRow = () =>
      names.evaluate((box) => {
        const grid = box.parentElement as HTMLElement;
        const here = box.getBoundingClientRect();
        const tapped = grid.querySelector('.menu-card[aria-expanded="true"]') as HTMLElement;
        const gap = here.top - tapped.getBoundingClientRect().bottom;
        const cards = [...grid.querySelectorAll(".menu-card")].map((one) => one.getBoundingClientRect());
        const clear = cards.every((it) => it.bottom <= here.top || it.top >= here.bottom);
        const above = cards.filter((it) => it.bottom <= here.top).length;
        const columns = new Set(cards.map((it) => Math.round(it.left))).size;
        return gap >= 0 && gap <= 16 && clear && (above % columns === 0 || above === cards.length);
      });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      // The mark cuts the long name: its title alone holds the rest, and a finger cannot hover.
      expect(await card.locator(".menu-by").first().evaluate((mark) => mark.scrollWidth > mark.clientWidth), `cut at ${width} px`).toBe(true);
      // The card is the target: 44 px or more each way.
      const box = await card.boundingBox();
      expect(box && box.width >= 44 && box.height >= 44, `the card's size at ${width} px`).toBe(true);
      // A tap shows each whole name, in plain words: no name is cut, and nothing goes past the panel or the page.
      await card.tap();
      await expect(card).toHaveAttribute("aria-expanded", "true");
      await expect(names.locator("li")).toHaveText([LONG, ONE_WORD]);
      for (const name of await names.locator("li").all()) {
        expect(await name.evaluate((li) => li.scrollWidth - li.clientWidth), `a name shows whole at ${width} px`).toBeLessThanOrEqual(0);
      }
      const inside = await names.evaluate((box) => {
        const panel = (box.closest(".hostpanel") as HTMLElement).getBoundingClientRect();
        const here = box.getBoundingClientRect();
        return here.left >= panel.left && here.right <= panel.right;
      });
      expect(inside, `the names stay inside the panel at ${width} px`).toBe(true);
      expect(await underItsRow(), `the names are under the card's row at ${width} px`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBe(0);
      // A second tap closes them.
      await card.tap();
      await expect(names).toHaveCount(0);
      // The keyboard does the same, and the focus stays on the card.
      await card.focus();
      await page.keyboard.press("Enter");
      await expect(names.locator("li")).toHaveText([LONG, ONE_WORD]);
      await expect(card).toBeFocused();
      // Chrome makes no click from a Space whose press a new layout interrupts: let the open names settle first.
      await settled(page);
      await page.keyboard.press("Space");
      await expect(names).toHaveCount(0);
      await expect(card).toBeFocused();
    }
    // The layout check with the names open, from the test's own size: it tries 320 px and text at 200% itself. Words are
    // measured faint at the test's own text size only: at 200% the check reads the "+" on a shared dish's plate as 1.0 in
    // Chrome now and then, before any tap and on dev's panel too, though its colours are the same at each size.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    if (own) await page.setViewportSize(own);
    await card.tap();
    await expect(names.locator("li")).toHaveText([LONG, ONE_WORD]);
    expect(await underItsRow(), "the names are under the card's row at the test's own size").toBe(true);
    expect(await layoutProblems(page)).toEqual([]);
  });
});

test("on the dinner table, a long family name with four dishes is one line on each plate, and the plate keeps the whole name", async ({ page, browser, baseURL }) => {
  expect(await replyFrom(page, LONG, 4)).toHaveLength(4);
  await page.reload();
  const plates = page.locator(".plate", { has: page.locator(".who", { hasText: LONG }) });
  await expect(plates).toHaveCount(4);
  for (const plate of await plates.all()) {
    expect(await lines(plate.locator(".who"))).toBe(1);
    await expect(plate).toHaveAccessibleName(new RegExp(LONG));
  }
  // A plate is no wider for the long name than a plate with a short one.
  await aFamilyReplies(browser, baseURL, "Birch", ["other"]);
  await page.reload();
  const widths = await page.locator(".plate:not(.mark)").evaluateAll((all) => all.map((plate) => plate.getBoundingClientRect().width));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  expect(await layoutProblems(page)).toEqual([]);
  await plates.first().click();
  await expect(page.locator("#table-who")).toContainText(LONG);
});

test("in Replies, a long name keeps its arrow on the name's first line, open and closed", async ({ page, browser, baseURL }) => {
  await aFamilyReplies(browser, baseURL, LONG, 1);
  await openPanel(page, "Replies");
  const row = page.locator("button.household-row", { has: page.locator(".household-name", { hasText: LONG }) });
  const arrowOnFirstLine = () =>
    row.evaluate((button) => {
      const name = button.querySelector(".household-name") as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(name);
      const first = [...range.getClientRects()].filter((line) => line.width > 0)[0];
      const arrow = (button.querySelector(".question-arrow") as HTMLElement).getBoundingClientRect();
      const middle = (arrow.top + arrow.bottom) / 2;
      return middle >= first.top && middle <= first.bottom;
    });
  expect(await arrowOnFirstLine()).toBe(true);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  expect(await arrowOnFirstLine()).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
});

// The hunt's find long-dish-name-at-320 (2026-11-25): a 24-letter word is wider than half the grid on a phone.
test("a dish with a long one-word name, such as Schwarzwälderkirschtorte, fits the dish grid: no sideways scroll, and no broken word that could fit", async ({ page }) => {
  // The host names a dish with one long word: Black Forest cake, in German, 24 letters.
  sql("update events_dish set label = 'Schwarzwälderkirschtorte' where key = 'salad'");
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Karl and Ute");
  await page.getByRole("button", { name: "Next" }).click();
  const dish = page.locator("#dishes .dish-name", { hasText: "Schwarzwälderkirschtorte" });
  await expect(dish).toBeVisible();
  // At the test's own size, and at 320 px, the word fits a tile of its own: whole, on one line.
  for (const width of [page.viewportSize()?.width ?? 0, 320]) {
    await page.setViewportSize({ width, height: 700 });
    // The grid takes its new count in the frame after the room's new width.
    await expect.poll(() => lines(dish), `${width} px`).toBe(1);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBe(0);
  }
  // The layout check at 320 px and with text at 200% (#251): a word wider than the whole grid may break, no other.
  expect(await layoutProblems(page)).toEqual([]);
});

// Fact f-20261126-b9e3 (#256's review): at 320 px with text at 200%, two tiles side by side are wider than the panel.
test("the Replies tiles fit the panel at 320 px with text at 200%: each tile and each word inside, in their order", async ({ page }) => {
  await openPanel(page, "Replies");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const shown = await page.locator(".hostpanel").evaluate((panel) => {
    const room = panel.getBoundingClientRect();
    return [...panel.querySelectorAll(".tiles li")].map((tile) => {
      const box = tile.getBoundingClientRect();
      const word = tile.querySelector("span") as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(word);
      const ink = range.getBoundingClientRect();
      return {
        word: word.textContent,
        inside: box.left >= room.left - 0.5 && box.right <= room.right + 0.5,
        wordInside: ink.left >= box.left - 0.5 && ink.right <= box.right + 0.5,
        top: Math.round(box.top),
        left: Math.round(box.left),
      };
    });
  });
  expect(shown.filter((tile) => !tile.inside || !tile.wordInside).map((tile) => tile.word)).toEqual([]);
  // Read row by row, the tiles keep the order of the four: replied, coming, not coming, people.
  const order = [...shown].sort((a, b) => a.top - b.top || a.left - b.left).map((tile) => tile.word);
  expect(order).toEqual(shown.map((tile) => tile.word));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

// The thanks says back the reply in words (spec 2026-12-03-reply-in-words). The longest a reply can be: a 60-letter
// name, 200 letters of names, five dishes with "Other" in its own words, and a note for the cook.
for (const look of ["light", "dark"] as const) {
  test(`in the ${look} look, the longest reply reads back whole under Your reply, each line wrapped and none cut`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: look });
    const household = `${LONG}-Featherstonehaugh-Ross`.slice(0, 60);
    const names = "Alexandrina, Bartholomew, Constantine, Dorothea, Evangeline, Ferdinand, Gwendolyn, Hieronymus, Isadora, Jedediah, Konstantin, Leopoldina, Maximiliana, Nathaniel, Ottoline and Persephone-Rose".slice(0, 200);
    const other = "Grandmother's cranberry and orange relish with toasted pecans";
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const invite = await (await page.request.get("/api/invite")).json();
    const menu = invite.dishes as { key: string; label: string; host: boolean }[];
    const four = menu.filter((dish) => !dish.host && dish.key !== "other").slice(0, 4);
    const reply = { coming: true, household, headcount: 12, names, dishes: [...four.map((dish) => dish.key), "other"], other_detail: other, food_note: "No nuts at all, please, and no shellfish", stamp: invite.stamp };
    const sent = await page.request.post("/api/reply", { data: reply, headers: await guestHeaders(page) });
    expect(sent.status()).toBe(200);
    await page.reload();
    const said = page.getByRole("list", { name: "Your reply" }).getByRole("listitem");
    await expect(said).toHaveText([
      `The ${household} family · 12 coming`,
      names,
      `Bringing: ${four.map((dish) => dish.label).join(", ")}, Other: ${other}`,
      "For the cook: No nuts at all, please, and no shellfish",
    ]);
    // At the test's size and at 320 px with text at 200%: every line inside the card, all its words shown.
    const size = page.viewportSize() ?? { width: 390, height: 844 };
    for (const [width, text] of [[size.width, "100%"], [320, "200%"]] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate((text) => (document.documentElement.style.fontSize = text), text);
      const card = await page.locator(".card").evaluate((el) => el.getBoundingClientRect());
      for (const line of await said.all()) {
        const box = await line.evaluate((el) => ({ ...el.getBoundingClientRect().toJSON(), cut: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight }));
        expect(box.cut, `${await line.textContent()} is cut at ${width} px, text ${text}`).toBe(false);
        expect(box.left >= card.left && box.right <= card.right, `inside the card at ${width} px, text ${text}`).toBe(true);
      }
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    await page.setViewportSize(size);
    expect(await layoutProblems(page)).toEqual([]);
  });
}

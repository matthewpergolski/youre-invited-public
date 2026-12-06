import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";
import { layoutProblems } from "./page-checks";

// The guest list in Replies, judged as one list with every kind of row in it (spec 2026-11-27-replies-rows): each
// household is one row alike, a tap opens it, and nothing in the list is a filled button.

test.beforeEach(aFreshEvent);

// Made up, 36 letters: the long name of the design review of 2026-11-25.
const LONG = "Vanderhoeven-Oppenheimer-Castellanos";
// Made up: one word of 30 letters, with no hyphen to break at. Closed, its row cuts it; open, it must show whole.
const ONE_WORD = "Wolfeschlegelsteinhausenberger";
// Made up, 11 letters: a word that fits an open row at 320 px with text at 200%, but not beside the arrow.
const MIDDLE = "Whittington";

// A household replies from a phone of its own, as the page sends it.
async function aGuestReplies(browser: Browser, baseURL: string | undefined, reply: Record<string, unknown>) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...reply, stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await context.close();
}

// Every state in one list: not replied, coming, not coming, a long name that is not on the list, the host's own
// household with its number, and two long one-word names on the list: one that fits a row, one that is wider.
async function everyKindOfRow(page: Page, browser: Browser, baseURL: string | undefined) {
  await aGuestReplies(browser, baseURL, { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"], food_note: "" });
  await aGuestReplies(browser, baseURL, { coming: false, household: "Maple" });
  await aGuestReplies(browser, baseURL, { coming: true, household: LONG, headcount: 3, names: "Ana, Bo, Cy", dishes: ["rolls"], food_note: "" });
  await openAsHost(page);
  const headers = await hostHeaders(page);
  for (const data of [{ add: `Cedar, Birch, Maple, ${MIDDLE}, ${ONE_WORD}` }]) expect((await page.request.post("/api/host/invited", { data, headers })).ok()).toBe(true);
  expect((await page.request.post("/api/host/own", { data: { headcount: 2 }, headers })).ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".households > li")).toHaveCount(6);
}

// The closed rows whose pill is not on the name's line: the row has two lines.
const twoLines = (page: Page) =>
  page.locator(".households > li").evaluateAll((all) =>
    all
      .filter((row) => {
        const name = (row.querySelector(".household-name") as HTMLElement).getBoundingClientRect();
        const pill = (row.querySelector(".household-status") as HTMLElement).getBoundingClientRect();
        const middle = (pill.top + pill.bottom) / 2;
        return middle < name.top || middle > name.bottom;
      })
      .map((row) => row.querySelector(".household-name")?.textContent),
  );

const heights = (page: Page) =>
  page.locator(".households > li").evaluateAll((all) => all.map((row) => Math.round(row.getBoundingClientRect().height)));

test("every household is one row alike: a button that says whether it is open, one height while closed, at 390 and 320 px", async ({ page, browser, baseURL }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the phone sizes");
  await everyKindOfRow(page, browser, baseURL);
  const rows = page.locator(".households > li > button.household-row");
  await expect(rows).toHaveCount(6);
  for (const row of await rows.all()) await expect(row).toHaveAttribute("aria-expanded", "false");
  // The long name ends in "…" on its one line; a screen reader has it whole.
  await expect(page.getByRole("button", { name: new RegExp(`^${LONG}`) })).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await twoLines(page), `one line each at ${width} px`).toEqual([]);
    expect(new Set(await heights(page)).size, `one height at ${width} px`).toBe(1);
    expect(await layoutProblems(page)).toEqual([]);
  }
  // Open, the long name shows whole.
  const long = page.getByRole("button", { name: new RegExp(`^${LONG}`) });
  await long.click();
  await expect(long).toHaveAttribute("aria-expanded", "true");
  const cut = await long.locator(".household-name").evaluate((name) => name.scrollWidth > name.clientWidth);
  expect(cut).toBe(false);
  await expect(page.locator(".household-off")).toHaveText("Not on your list.");
  expect(await layoutProblems(page)).toEqual([]);
});

test("no button in the list is filled: every row open, each button has no ground of its own", async ({ page, browser, baseURL }) => {
  await everyKindOfRow(page, browser, baseURL);
  for (const row of await page.locator(".households > li > button.household-row").all()) await row.click();
  await expect(page.getByRole("button", { name: "Reply for the Cedar family" })).toHaveText("Reply for them");
  await expect(page.getByRole("button", { name: "See what the Birch family sees" })).toHaveText("See what they see");
  await expect(page.getByRole("button", { name: "Send the Birch family their reminder" })).toHaveText("Send their reminder");
  await expect(page.getByRole("button", { name: "Delete the Birch reply" })).toHaveText("Delete their reply");
  const grounds = await page.locator(".households button").evaluateAll((all) =>
    all.map((button) => {
      const style = getComputedStyle(button);
      const clear = style.backgroundImage === "none" && /^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor);
      return clear ? "" : `${button.textContent}: ${style.backgroundColor} ${style.backgroundImage}`;
    }),
  );
  expect(grounds.filter(Boolean)).toEqual([]);
  // Each button a finger can find: 44 px high at least.
  const short = await page
    .locator(".households li > :not(.household-row) button, .households .household-delete")
    .evaluateAll((all) => all.filter((button) => button.getBoundingClientRect().height < 44).map((button) => button.textContent));
  expect(short).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
});

// The developer's pick (2026-11-27, after review 2): one column at every width, as on a phone.
test("at 1280 px the list is one column, and the closed rows have one height", async ({ page, browser, baseURL }, info) => {
  test.skip(!info.project.name.endsWith("desktop"), "the computer size");
  await everyKindOfRow(page, browser, baseURL);
  const boxes = await page.locator(".households > li").evaluateAll((all) =>
    all.map((row) => {
      const box = row.getBoundingClientRect();
      const list = (row.parentElement as HTMLElement).getBoundingClientRect();
      return { left: Math.round(box.left - list.left), width: Math.round(box.width - list.width), height: Math.round(box.height) };
    }),
  );
  expect(await twoLines(page)).toEqual([]);
  // Each row is as wide as the list, one under the other.
  expect(boxes.map(({ left, width }) => [left, width])).toEqual(boxes.map(() => [0, 0]));
  expect(new Set(boxes.map(({ height }) => height)).size).toBe(1);
  expect(await layoutProblems(page)).toEqual([]);
});

// The open long name: cut or not, and how many lines it takes.
const lines = (page: Page, name: string) =>
  page
    .getByRole("button", { name: new RegExp(`^${name}`) })
    .locator(".household-name")
    .evaluate((name) => {
      const text = document.createRange();
      text.selectNodeContents(name);
      return { cut: name.scrollWidth > name.clientWidth, lines: new Set([...text.getClientRects()].map((box) => Math.round(box.top))).size };
    });

// The rows whose name, pill, or arrow runs out of the row's own room: their names.
const outOfRow = (page: Page) =>
  page.locator(".households > li").evaluateAll((all) =>
    all
      .filter((row) => {
        const box = row.getBoundingClientRect();
        const style = getComputedStyle(row);
        const left = box.left + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft);
        const right = box.right - Number.parseFloat(style.borderRightWidth) - Number.parseFloat(style.paddingRight);
        return [...row.querySelectorAll(".household-name, .household-status, .question-arrow")].some((part) => {
          const shown = part.getBoundingClientRect();
          return shown.left < left - 1 || shown.right > right + 1;
        });
      })
      .map((row) => row.querySelector(".household-name")?.textContent),
  );

test("an open row shows a long one-word name whole: on one line where it fits, broken only where it is wider than the row", async ({
  page,
  browser,
  baseURL,
}, info) => {
  await everyKindOfRow(page, browser, baseURL);
  const sizes = info.project.name.endsWith("phone") ? [390, 320] : [1280];
  for (const width of sizes) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of [ONE_WORD, MIDDLE]) {
      const button = page.getByRole("button", { name: new RegExp(`^${name}`) });
      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true");
    }
    expect(await lines(page, MIDDLE), `${MIDDLE} at ${width} px`).toEqual({ cut: false, lines: 1 });
    // The 30-letter word fits a row of the 1280 px list; at 390 and 320 px it is wider than the row and breaks there.
    expect((await lines(page, ONE_WORD)).cut, `${ONE_WORD} at ${width} px`).toBe(false);
    if (width === 1280) expect((await lines(page, ONE_WORD)).lines).toBe(1);
    expect(await outOfRow(page), `in the row at ${width} px`).toEqual([]);
    // Here too the layout check looks at 320 px with text at 200%: both names in one list, open.
    expect(await layoutProblems(page)).toEqual([]);
    for (const name of [ONE_WORD, MIDDLE]) await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  }
  // At 320 px with text at 200% (review 2 at d921d20): the 11-letter name has no room beside the arrow, and fits the
  // row. It stays whole, and the arrow stays in the row.
  if (!info.project.name.endsWith("phone")) return;
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  for (const name of [ONE_WORD, MIDDLE]) await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  expect(await lines(page, MIDDLE)).toEqual({ cut: false, lines: 1 });
  expect((await lines(page, ONE_WORD)).cut).toBe(false);
  expect(await outOfRow(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("Reply for them, on a household not replied yet, opens the real form with its name, and the reply is saved", async ({ page, browser, baseURL }) => {
  await everyKindOfRow(page, browser, baseURL);
  await page.getByRole("button", { name: /^Cedar/ }).click();
  // Open, the row is its one way on: the pill already says "No reply yet", and no line says it again.
  await expect(page.locator(".households > li").filter({ hasText: /^Cedar/ })).toHaveText("CedarNo reply yetReply for them");
  await page.getByRole("button", { name: "Reply for the Cedar family" }).click();
  // The panel closes, and the card holds the real form: no practice line.
  await expect(page.locator('.hostpanel[aria-label="Replies"]')).toHaveCount(0);
  await expect(page.getByText(/Nothing you do here is saved|Practice run\./)).toHaveCount(0);
  await page.getByText("No", { exact: true }).click();
  await expect(page.getByLabel("Last name")).toHaveValue("Cedar");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByText("You are seeing what the Cedar family sees.")).toBeVisible();
  const host = await (await page.request.get("/api/host")).json();
  const cedar = host.households.find((row: { household: string }) => row.household === "Cedar");
  expect(cedar.reply?.coming).toBe(false);
});

// Each closed row at 320 px with text at 200% (reviews of #275 and #276): the pill keeps its words on one line, under
// the name where the name leaves it no room, so a row is at most two lines, the name's and the pill's. With Edit on,
// Remove keeps its word whole.
test("at 320 px with text at 200%, each pill is one line, a closed row at most two lines, and Edit's Remove a whole word", async ({ page, browser, baseURL }, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the phone size");
  await everyKindOfRow(page, browser, baseURL);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const rows = await page.locator(".households > li").evaluateAll((all) =>
    all.map((row) => {
      const pill = row.querySelector(".household-status") as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(pill);
      const pillLines = new Set([...range.getClientRects()].filter((line) => line.width > 0).map((line) => Math.round(line.top))).size;
      const [name, button] = [row.querySelector(".household-name") as HTMLElement, row.querySelector("button.household-row") as HTMLElement];
      const room = name.getBoundingClientRect().height + pill.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(name.parentElement as HTMLElement).rowGap);
      return { pill: `${pill.textContent}: ${pillLines}`, fits: button.getBoundingClientRect().height <= room + 1 };
    }),
  );
  expect(rows.map(({ pill }) => pill)).toEqual(["No reply yet: 1", "Coming, 2: 1", "Not coming: 1", "No reply yet: 1", "No reply yet: 1", "Coming, 3: 1"]);
  expect(rows.map(({ fits }) => fits)).toEqual(rows.map(() => true));
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Cedar from your list" })).toBeVisible();
  expect(await layoutProblems(page)).toEqual([]);
});

// How a row looks: its arrow on the name's first line or not, its pill's lines, and whether the row is two lines, the
// name's and the pill's, at most.
const looks = (page: Page, names: string[]) =>
  page.locator(".households > li").evaluateAll(
    (all, names) =>
      all
        .filter((row) => names.includes(row.querySelector(".household-name")?.textContent ?? ""))
        .map((row) => {
          const button = row.querySelector("button.household-row") as HTMLElement;
          const [name, pill] = [row.querySelector(".household-name") as HTMLElement, row.querySelector(".household-status") as HTMLElement];
          const linesOf = (part: HTMLElement) => {
            const range = document.createRange();
            range.selectNodeContents(part);
            return [...range.getClientRects()].filter((line) => line.width > 0);
          };
          const first = linesOf(name)[0];
          const arrow = (button.querySelector(".question-arrow") as HTMLElement).getBoundingClientRect();
          const middle = (arrow.top + arrow.bottom) / 2;
          const beside = middle >= first.top && middle <= first.bottom;
          const pillLines = new Set(linesOf(pill).map((line) => Math.round(line.top))).size;
          const room = name.getBoundingClientRect().height + pill.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(name.parentElement as HTMLElement).rowGap);
          const twoLines = button.getBoundingClientRect().height <= room + 1;
          return `${name.textContent}: ${beside ? "arrow beside the name" : "arrow under"}, pill ${pillLines} line, ${twoLines ? "two lines at most" : "taller"}`;
        }),
    names,
  );

// The phone's text size is set before the page opens, as a person sets it: Chrome does not ask a container query
// again when the text size changes on an open page.
const aTinyScreenWithLargeText = async (page: Page) => {
  await page.setViewportSize({ width: 320, height: 844 });
  // The page's <html> comes after the script starts: set its text size as it comes, before the first layout.
  await page.addInitScript(() => {
    new MutationObserver((_, watch) => {
      if (!document.documentElement) return;
      document.documentElement.style.fontSize = "200%";
      watch.disconnect();
    }).observe(document, { childList: true });
  });
};

const textAt200 = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);

const look = (name: string) => `${name}: arrow beside the name, pill 1 line, two lines at most`;

// Review 1 of #277: a pill on one line set the least width of an open row's name, and pushed the arrow under the pill.
// At 320 px with text at 200%, a short name keeps its arrow on its line, open as closed, in each gathering.
for (const gathering of ["families", "friends"]) {
  test(`for ${gathering}, at 320 px with text at 200%, a short name keeps its arrow on its line and its pill one line, closed and open`, async ({
    page,
    browser,
    baseURL,
  }, info) => {
    test.skip(!info.project.name.endsWith("phone"), "the phone size");
    execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set gathering = '${gathering}' where id = 1`], { env: onThisMachine(), stdio: "pipe" });
    await aTinyScreenWithLargeText(page);
    await everyKindOfRow(page, browser, baseURL);
    expect(await textAt200(page)).toBe("32px");
    const short = ["Cedar", "Birch", "Maple"];
    expect(await looks(page, short)).toEqual(short.map(look));
    for (const name of short) await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    for (const name of short) await expect(page.getByRole("button", { name: new RegExp(`^${name}`) })).toHaveAttribute("aria-expanded", "true");
    expect(await looks(page, short)).toEqual(short.map(look));
    expect(await outOfRow(page)).toEqual([]);
  });
}

test("for just one person, at 320 px with text at 200%, the guest's row keeps its arrow on the name's line and its pill one line, closed and open, before and after the reply", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(!info.project.name.endsWith("phone"), "the phone size");
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set meal = 'none', gathering = 'one' where id = 1"], { env: onThisMachine(), stdio: "pipe" });
  await aTinyScreenWithLargeText(page);
  await openAsHost(page);
  expect((await page.request.post("/api/host/invited", { data: { add: "Sam" }, headers: await hostHeaders(page) })).ok()).toBe(true);
  for (const replied of [false, true]) {
    if (replied) await aGuestReplies(browser, baseURL, { coming: true, household: "Sam" });
    await page.reload();
    await page.getByRole("button", { name: "Replies", exact: true }).click();
    expect(await textAt200(page)).toBe("32px");
    const sam = page.locator("button.household-row", { hasText: /^Sam/ });
    expect(await looks(page, ["Sam"]), replied ? "replied, closed" : "no reply, closed").toEqual([look("Sam")]);
    await sam.click();
    await expect(sam).toHaveAttribute("aria-expanded", "true");
    expect(await looks(page, ["Sam"]), replied ? "replied, open" : "no reply, open").toEqual([look("Sam")]);
  }
});

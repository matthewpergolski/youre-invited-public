import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";

// The top of Replies at phone size (spec 2026-11-27-replies-head): the four tile words each on one line, Edit and
// Open all on one row, and the host of one invitation's confirm button, outlined until the address is valid. Every row
// state is in one list, as the design pass of 2026-11-27 asks: coming, not coming, no reply yet, off the list, the
// host's own household, and a long name. All names are made up.

test.beforeEach(aFreshEvent);

const LONG = "Vanderhoeven-Oppenheimer";

async function aFamilyReplies(browser: Browser, baseURL: string | undefined, household: string, coming: boolean, headcount = 2, dish = 0) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const invite = await (await page.request.get("/api/invite")).json();
  // A family that is coming brings one dish: each its own, as one dish goes to one family.
  const open = (invite.dishes as { key: string; host: boolean }[]).filter((one) => !one.host && one.key !== "other").map((one) => one.key);
  const reply = coming
    ? { coming, household, headcount, names: "Karl and Ute", dishes: [open[dish]], food_note: "", stamp: invite.stamp }
    : { coming, household, stamp: invite.stamp };
  const sent = await page.request.post("/api/reply", { data: reply, headers: await guestHeaders(page) });
  expect(sent.status(), await sent.text()).toBe(200);
  await context.close();
}

// Six invited, four replies (one off the list), and the host's own household of two.
async function everyRowState(page: Page, browser: Browser, baseURL: string | undefined) {
  await openAsHost(page);
  const headers = await hostHeaders(page);
  expect((await page.request.post("/api/host/invited", { data: { add: `Birch, Cedar, Maple, Rowan, Willow, ${LONG}` }, headers })).ok()).toBe(true);
  expect((await page.request.post("/api/host/own", { data: { headcount: 2 }, headers })).ok()).toBe(true);
  await aFamilyReplies(browser, baseURL, "Birch", true, 2);
  await aFamilyReplies(browser, baseURL, "Maple", false);
  await aFamilyReplies(browser, baseURL, "Rowan", true, 4, 1);
  await aFamilyReplies(browser, baseURL, "Hawthorne", true, 3, 2);
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".hostpanel")).toBeVisible();
}

// How many lines a box's words take.
const lines = (box: Locator) =>
  box.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].filter((line) => line.width > 0).map((line) => Math.round(line.top))).size;
  });

// The middle of a box, top to bottom.
const middle = async (box: Locator) => {
  const at = await box.boundingBox();
  return at ? at.y + at.height / 2 : Number.NaN;
};

// Where each of the head's parts is: the title's, Open all's, and Edit's boxes, the head's box, and the title's lines.
async function theHead(page: Page) {
  const panel = page.locator(".hostpanel");
  const title = panel.locator(".households-head > .links-title");
  const [titleBox, openBox, editBox, head] = [
    await title.boundingBox(),
    await panel.getByRole("button", { name: "Open all" }).boundingBox(),
    await panel.getByRole("button", { name: "Edit", exact: true }).boundingBox(),
    await panel.locator(".households-head").boundingBox(),
  ];
  if (!titleBox || !openBox || !editBox || !head) throw new Error("The guest list's head is not on the page.");
  return { title: titleBox, open: openBox, edit: editBox, head, titleLines: await lines(title) };
}

const mid = (box: { y: number; height: number }) => box.y + box.height / 2;

test("at 390 and 320 px each tile word is one line, the title is one line, and Open all and Edit share the row under it, at its end", async ({ page, browser, baseURL }) => {
  await everyRowState(page, browser, baseURL);
  const panel = page.locator(".hostpanel");
  await expect(panel.locator(".tiles li")).toHaveText(["4 replied", "3 coming", "1 not coming", "11 people"]);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const word of await panel.locator(".tiles li span").all()) {
      expect(await lines(word), `"${await word.textContent()}" at ${width} px`).toBe(1);
    }
    // One rule at both phone sizes: the title has its row, and the pair the row under it.
    const { title, open, edit, head, titleLines } = await theHead(page);
    expect(titleLines, `the title's lines at ${width} px`).toBe(1);
    expect(open.y, `Open all under the title at ${width} px`).toBeGreaterThanOrEqual(title.y + title.height);
    expect(Math.abs(mid(edit) - mid(open)), `Edit and Open all on one row at ${width} px`).toBeLessThan(2);
    // Open all comes before Edit, and both are at the end of the row.
    expect(open.x + open.width).toBeLessThanOrEqual(edit.x);
    expect(Math.abs(edit.x + edit.width - (head.x + head.width))).toBeLessThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }
});

test("on desktop the title, Open all, and Edit are one row, the pair at its end", async ({ page, browser, baseURL }) => {
  await everyRowState(page, browser, baseURL);
  await page.setViewportSize({ width: 1280, height: 760 });
  const { title, open, edit, head, titleLines } = await theHead(page);
  expect(titleLines).toBe(1);
  // Beside the title: the middle of each is within the title's line.
  for (const [name, box] of [["Open all", open], ["Edit", edit]] as const) {
    expect(mid(box), `${name} beside the title`).toBeGreaterThan(title.y);
    expect(mid(box), `${name} beside the title`).toBeLessThan(title.y + title.height);
  }
  expect(open.x + open.width).toBeLessThanOrEqual(edit.x);
  expect(Math.abs(edit.x + edit.width - (head.x + head.width))).toBeLessThan(1);
});

// The panel clips what goes past its edge, so the page does not scroll: each control's own box must be inside.
test("at 320 px with text at 200% the title, Open all, and Edit are inside the head", async ({ page, browser, baseURL }) => {
  await everyRowState(page, browser, baseURL);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const { title, open, edit, head } = await theHead(page);
  for (const [name, box] of [["the title", title], ["Open all", open], ["Edit", edit]] as const) {
    expect(box.x, `${name}'s left`).toBeGreaterThanOrEqual(head.x - 0.5);
    expect(box.x + box.width, `${name}'s right`).toBeLessThanOrEqual(head.x + head.width + 0.5);
  }
});

// The tile words are one line each, so a pair of tiles is as wide as two such words: with a larger text size a pair
// goes to one column before a tile runs past the panel. The panel clips, so the page does not scroll: each tile's own
// box must be inside the panel's.
test("at phone widths with text up to 200% every tile is inside the panel, and its word one line", async ({ page, browser, baseURL }) => {
  await everyRowState(page, browser, baseURL);
  const panel = page.locator(".hostpanel");
  await expect(panel.locator(".tiles li")).toHaveText(["4 replied", "3 coming", "1 not coming", "11 people"]);
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["100%", "125%", "150%", "175%", "200%"]) {
      await page.evaluate((chosen) => {
        document.documentElement.style.fontSize = chosen;
      }, size);
      const edge = await panel.boundingBox();
      if (!edge) throw new Error("The Replies panel is not on the page.");
      for (const tile of await panel.locator(".tiles li").all()) {
        const box = await tile.boundingBox();
        const where = `"${await tile.textContent()}" at ${width} px, text ${size}`;
        expect(box, where).not.toBeNull();
        if (!box) continue;
        expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(edge.x - 0.5);
        expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
        expect(await lines(tile.locator("span")), `${where}: its word`).toBe(1);
      }
    }
  }
});

// With no reply yet there is no Open all: Edit alone has room beside the title, as in Menu and Questions, and does not
// take a row of its own (review of #273).
test("with no reply yet, Edit sits beside the title at 390 and 320 px, at the end of its row", async ({ page }) => {
  await openAsHost(page);
  const headers = await hostHeaders(page);
  expect((await page.request.post("/api/host/invited", { data: { add: "Birch, Cedar" }, headers })).ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const panel = page.locator(".hostpanel");
  await expect(panel.getByRole("button", { name: "Open all" })).toHaveCount(0);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const [title, edit, head] = [
      await panel.locator(".households-head > .links-title").boundingBox(),
      await panel.getByRole("button", { name: "Edit", exact: true }).boundingBox(),
      await panel.locator(".households-head").boundingBox(),
    ];
    if (!title || !edit || !head) throw new Error("The guest list's head is not on the page.");
    expect(mid(edit), `Edit beside the title at ${width} px`).toBeGreaterThan(title.y);
    expect(mid(edit), `Edit beside the title at ${width} px`).toBeLessThan(title.y + title.height);
    expect(Math.abs(edit.x + edit.width - (head.x + head.width))).toBeLessThan(1);
  }
});

// A finger needs 44 px: Open all and Edit are that high, and the count reaches 22 px above and below the middle of its
// words, without a taller line.
test("Open all, Edit, and the count are 44 px targets, at phone and desktop size", async ({ page, browser, baseURL }) => {
  await everyRowState(page, browser, baseURL);
  const panel = page.locator(".hostpanel");
  const count = panel.getByRole("button", { name: "3 still to reply" });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const { open, edit } = await theHead(page);
    expect(open.height, `Open all at ${width} px`).toBeGreaterThanOrEqual(44);
    expect(edit.height, `Edit at ${width} px`).toBeGreaterThanOrEqual(44);
    await count.scrollIntoViewIfNeeded();
    const reached = await count.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      return [-21, 21].map((by) => {
        const hit = document.elementFromPoint(x, y + by);
        return !!hit && (hit === el || el.contains(hit));
      });
    });
    expect(reached, `the count 21 px above and below its middle at ${width} px`).toEqual([true, true]);
  }
});

test("the invited line gives the count still to reply, as the button that shows them, and no chip of each name", async ({ page, browser, baseURL }) => {
  await everyRowState(page, browser, baseURL);
  const line = page.locator(".invited-line");
  await expect(line).toHaveText("6 invited. 3 still to reply.");
  await expect(line.locator(".name-chip")).toHaveCount(0);
  await line.getByRole("button", { name: "3 still to reply" }).click();
  await expect(page.locator(".households .household-name")).toHaveText(["Cedar", "Willow", LONG]);
  await expect(line.getByRole("button", { name: "3 still to reply" })).toHaveAttribute("aria-pressed", "true");
});

// The host of one invitation: the admin shares the host link, and the host opens it in a browser of their own.
async function theHostOfOne(admin: Page, browser: Browser, baseURL: string | undefined, look?: "light" | "dark"): Promise<Page> {
  await openAsHost(admin);
  const shared = await admin.request.post("/api/host/host-link", { data: { id: 1 }, headers: await hostHeaders(admin) });
  const context = await browser.newContext({ ...STILL, baseURL });
  if (look) await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
  const host = await context.newPage();
  await host.goto((await shared.json()).link);
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  return host;
}

const look = (button: Locator) =>
  button.evaluate((el) => {
    const style = getComputedStyle(el);
    return { ground: style.backgroundColor, edge: style.borderTopWidth, faded: Number(style.opacity) < 1 };
  });

test("the host of one's confirm button is outlined until the address is valid, then filled, and one line at 320 px", async ({ page, browser, baseURL }) => {
  const host = await theHostOfOne(page, browser, baseURL);
  const box = host.getByLabel("Your email address");
  const send = host.getByRole("button", { name: "Send the confirm email" });
  await host.setViewportSize({ width: 320, height: 844 });
  const outlined = { ground: "rgba(0, 0, 0, 0)", edge: "1px", faded: false };
  // Empty, half typed, and with no name before the @: outlined, and not greyed out.
  for (const typed of ["", "aunt", "aunt@", "@family.example"]) {
    await box.fill(typed);
    expect(await look(send), `"${typed}"`).toEqual(outlined);
    expect(await lines(send), `"${typed}" one line`).toBe(1);
  }
  // A valid address: the amber button, the one to press.
  await box.fill("aunt@family.example");
  // The amber comes in over 0.2 s: wait for a ground with no see-through part.
  await expect.poll(async () => (await look(send)).ground).toMatch(/^rgb\(/);
  expect((await look(send)).faded).toBe(false);
  expect(await lines(send)).toBe(1);
  expect(await host.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await host.context().close();
});

test("in the light and the dark look, the confirm button's words can be read, outlined and filled, and the button is 44 px high", async ({ page, browser, baseURL }) => {
  const heights: Record<string, number | undefined> = {};
  for (const chosen of ["light", "dark"] as const) {
    const host = await theHostOfOne(page, browser, baseURL, chosen);
    const box = host.getByLabel("Your email address");
    const send = host.getByRole("button", { name: "Send the confirm email" });
    for (const typed of ["", "aunt@"]) {
      await box.fill(typed);
      expect(await lowContrast(host), `${chosen}, outlined, "${typed}"`).toEqual([]);
      heights[`${chosen}, outlined, "${typed}"`] = (await send.boundingBox())?.height;
    }
    await box.fill("aunt@family.example");
    await expect.poll(async () => (await look(send)).ground).toMatch(/^rgb\(/);
    expect(await lowContrast(host), `${chosen}, filled`).toEqual([]);
    heights[`${chosen}, filled`] = (await send.boundingBox())?.height;
    await host.context().close();
  }
  for (const [state, height] of Object.entries(heights)) expect(height, state).toBeGreaterThanOrEqual(44);
});

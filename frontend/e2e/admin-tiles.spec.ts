import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { ringContrast, worstContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, openList } from "./open-host";
import { ownSizeOnly } from "./own-size";
import { pageChecks } from "./page-checks";
import { KEYS } from "./themes";

// The admin's list as picture tiles: each invitation in its own look, with its state on the picture's corner and its
// replies counted by the server.

test.beforeEach(aFreshEvent);

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });
const tiles = (page: Page) => page.locator(".admin-tile");

let made = 0;
function anInvitation(name: string, change = "") {
  made += 1;
  sql(
    `insert into events_event (name, theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, dates_set, guest_code)
     select '${name}', theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, true, 'made-up-tile-code-${made}' from events_event where id = 1`,
  );
  if (change) sql(`update events_event set ${change} where name = '${name}'`);
}
const CLOSED = "starts_at = '2020-03-01 18:00+00', reply_by = '2020-02-20', last_day = '2020-03-02'";
// Earlier starts folded while something is coming up: its button opens it.
const openEarlier = (page: Page) => page.getByRole("button", { name: /^Earlier \(\d+\)$/, expanded: false }).click();

async function aGuestReplies(browser: Browser, baseURL: string | undefined, coming: boolean, household: string) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  const { stamp, dishes } = await (await page.request.get("/api/invite")).json();
  const open = dishes.filter((dish: { host: boolean; key: string; taken?: unknown }) => !dish.host && dish.key !== "other");
  const dish = open[household.length % open.length].key;
  const body = coming ? { coming, household, headcount: 3, names: "Karl", dishes: [dish], stamp } : { coming, household, stamp };
  const sent = await page.request.post("/api/reply", { data: body, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await context.close();
}

test("each tile wears its look and says its state; the counts are the server's and only that invitation's", async ({ page, browser, baseURL }) => {
  anInvitation("Winter Tea", "theme = 'christmas-santa'");
  anInvitation("Spring Brunch", `theme = 'easter-spring', ${CLOSED}`);
  anInvitation("", "theme = 'birthday', dates_set = false");
  await openList(page);
  await openEarlier(page);
  await expect(tiles(page)).toHaveCount(4);
  const supper = page.getByRole("button", { name: /^Harvest Supper/ });
  await expect(supper).toContainText("Open");
  await expect(supper).toContainText("0 replied");
  await expect(page.getByRole("button", { name: /^Spring Brunch/ })).toContainText("Over");
  const draft = page.getByRole("button", { name: /^New invitation/ });
  await expect(draft).toContainText("Not shared yet");
  await expect(draft).not.toContainText(/coming|replied/);
  const pictures = await tiles(page)
    .locator("img")
    .evaluateAll((all) => all.map((picture) => [(picture as HTMLImageElement).getAttribute("src"), (picture as HTMLImageElement).naturalWidth > 0]));
  expect(pictures).toEqual([
    ["/preview/thanksgiving.png", true],
    ["/preview/christmas-santa.png", true],
    ["/preview/birthday.png", true],
    ["/preview/easter-spring.png", true],
  ]);

  await aGuestReplies(browser, baseURL, true, "Birch");
  await aGuestReplies(browser, baseURL, true, "Cedar");
  await aGuestReplies(browser, baseURL, false, "Dogwood");
  await openList(page);
  await expect(supper).toContainText("3 replied · 2 coming · 6 people");
  await expect(page.getByRole("button", { name: /^Winter Tea/ })).toContainText("0 replied");
});

// Spec 2026-11-28-past-events. Made up: one invitation over last year, one over the year before, one hidden.
const LAST_YEAR = "starts_at = '2025-11-27 20:00+00', reply_by = '2025-11-20', last_day = '2025-11-28'";
const LONG = "The Very Long Annual Harvest Supper and Pie Night at Grandma Josephines";
const namesIn = (page: Page, part: string) => page.getByRole("list", { name: part }).locator(".admin-choose .invitation-name");

test("the invitations still on are under Coming up, soonest first, and the ones over under a folded Earlier, newest first", async ({ page }) => {
  anInvitation("Winter Tea", "theme = 'christmas-santa', starts_at = starts_at + interval '30 days', last_day = last_day + 30");
  anInvitation("Spring Brunch", `theme = 'easter-spring', ${CLOSED}`);
  anInvitation(LONG, LAST_YEAR);
  anInvitation("Fall Picnic", `${LAST_YEAR}, hidden_at = now()`);
  // A draft whose dates were never set is never over, whatever its stand-in last day.
  anInvitation("Garden Party", `dates_set = false, ${CLOSED}`);
  await openList(page);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Coming up", "Earlier (2)"]);
  await expect(namesIn(page, "Coming up")).toHaveText(["Garden Party", "Harvest Supper", "Winter Tea"]);
  await expect(page.getByRole("button", { name: /^Garden Party/ })).toContainText("Not shared yet");
  await expect(page.getByRole("list", { name: "Earlier" })).toHaveCount(0);
  const earlierButton = page.getByRole("button", { name: "Earlier (2)" });
  await expect(earlierButton).toHaveAttribute("aria-expanded", "false");
  expect((await earlierButton.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await earlierButton.press("Enter");
  await expect(earlierButton).toHaveAttribute("aria-expanded", "true");
  await expect(earlierButton).toBeFocused();
  await expect(namesIn(page, "Earlier")).toHaveText([LONG, "Spring Brunch"]);
  await expect(page.getByRole("list", { name: "Earlier" }).locator(".admin-mark")).toHaveText(["Over", "Over"]);
  await expect(page.getByText("Nothing coming up.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hidden (1)" })).toBeVisible();
  await expect(page.locator(".admin-tile").filter({ hasText: "Fall Picnic" })).toHaveCount(0);
  // Coming up is on top, then Earlier, then Hidden.
  const tops = await Promise.all(
    [page.getByRole("heading", { name: "Coming up" }), page.getByRole("heading", { name: "Earlier" }), page.getByRole("button", { name: "Hidden (1)" })].map(
      async (part) => (await part.boundingBox())?.y ?? Number.NaN,
    ),
  );
  expect(tops).toEqual([...tops].sort((one, other) => one - other));
});

test("with every invitation over, the list says nothing is coming up, over Earlier, and shows no empty Coming up", async ({ page }) => {
  sql(`update events_event set ${CLOSED} where id = 1`);
  anInvitation(LONG, LAST_YEAR);
  await openList(page);
  await expect(page.getByText("Nothing coming up.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Earlier (2)"]);
  // With nothing coming up, Earlier starts open: folded, the list would show nothing.
  await expect(page.getByRole("button", { name: "Earlier (2)" })).toHaveAttribute("aria-expanded", "true");
  await expect(namesIn(page, "Earlier")).toHaveText([LONG, "Harvest Supper"]);
  const [said, earlier] = [await page.getByText("Nothing coming up.").boundingBox(), await page.getByRole("heading", { name: "Earlier" }).boundingBox()];
  expect((said?.y ?? Number.NaN) < (earlier?.y ?? Number.NaN)).toBe(true);
});

test("one column on a phone; two or three across on a computer", async ({ page }, info) => {
  for (const name of ["Winter Tea", "Spring Brunch", "Fourth on the Porch", "Halloween Night", "Easter Lunch"]) anInvitation(name);
  await openList(page);
  await expect(tiles(page)).toHaveCount(6);
  const columns = new Set(await tiles(page).evaluateAll((all) => all.map((tile) => Math.round(tile.getBoundingClientRect().left))));
  if (info.project.name.endsWith("phone")) expect(columns.size).toBe(1);
  else expect(columns.size).toBeGreaterThanOrEqual(2);
});

// Hide closes both links in one tap, so it must not look like a third share: a quiet word at the row's end, apart from
// the two buttons that say who gets the link.
test("Hide is a quiet word at the row's end, apart from Share with guests and Share with its host, and as tall as a thumb", async ({ page }) => {
  await openList(page);
  const share = page.getByRole("button", { name: "Share with guests, Harvest Supper" });
  const send = page.getByRole("button", { name: "Share with its host, Harvest Supper" });
  const hide = page.getByRole("button", { name: "Hide Harvest Supper" });
  const look = (button: typeof hide) =>
    button.evaluate((one) => {
      const style = getComputedStyle(one);
      const row = one.closest(".admin-actions") as HTMLElement;
      const end = row.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(row).paddingRight);
      const box = one.getBoundingClientRect();
      return { ground: style.backgroundColor, edge: style.borderTopColor, line: style.textDecorationLine, box, atEnd: Math.abs(box.right - end) < 1 };
    });
  const [shared, sent, hid] = [await look(share), await look(send), await look(hide)];
  expect([hid.ground, hid.edge]).toEqual(["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)"]);
  expect(shared.ground).not.toBe("rgba(0, 0, 0, 0)");
  expect(sent.ground).toBe(shared.ground);
  expect(hid.line).toBe("underline");
  expect(hid.atEnd).toBe(true);
  expect(hid.box.height).toBeGreaterThanOrEqual(44);
  // Apart: on a line of its own under the two, or beside them with the row's free room between.
  const under = hid.box.top >= Math.max(shared.box.bottom, sent.box.bottom);
  const beside = hid.box.left - Math.max(shared.box.right, sent.box.right) >= 16;
  expect(under || beside, JSON.stringify({ shared: shared.box, sent: sent.box, hide: hid.box })).toBe(true);
});

// A label broken inside a button looks unfinished (the review of #257): when the two do not fit side by side, one goes
// under the other, each the full width.
test("each share button keeps its words on one line, on a tile of a list of three", async ({ page }) => {
  for (const name of ["Winter Tea", "Spring Brunch"]) anInvitation(name);
  await openList(page);
  const shares = page.locator(".admin-shares .invitation-share");
  await expect(shares).toHaveCount(6);
  const lines = await shares.evaluateAll((all) =>
    all.map((button) => {
      const words = document.createRange();
      words.selectNodeContents(button);
      return { words: button.getAttribute("aria-label"), lines: new Set([...words.getClientRects()].map((box) => Math.round(box.top))).size };
    }),
  );
  expect(lines.filter((one) => one.lines !== 1)).toEqual([]);
});

test("the longest name and the largest numbers fit the narrowest phone, in both looks", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const long = "Winter Tea at the Lakeside Cabin with the Whole Extended Family and Friends";
  anInvitation(long, "theme = 'christmas-santa'");
  const reply = (at: number, coming: boolean, headcount: number) =>
    `(1, 'H${at}', 'h${at}', ${coming}, ${headcount}, '', false, '', '', now(), now())`;
  const rows = [
    ...Array.from({ length: 33 }, (_, at) => reply(at, true, at < 32 ? 30 : 39)),
    ...Array.from({ length: 99 }, (_, at) => reply(100 + at, false, 0)),
    ...Array.from({ length: 99 }, (_, at) => reply(200 + at, true, 0)),
  ];
  sql(`insert into events_reply (event_id, household, household_key, coming, headcount, names, other, other_detail, food_note, created_at, updated_at) values ${rows.join(", ")}`);
  for (const look of ["light", "dark"]) {
    const context = await browser.newContext({ ...STILL, baseURL, viewport: { width: 320, height: 640 } });
    await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    const page = await context.newPage();
    const checks = pageChecks(page);
    await openList(page);
    const supper = page.getByRole("button", { name: /^Harvest Supper/ });
    await expect(supper).toContainText("231 replied · 132 coming · 999 people");
    await expect(supper).toContainText("99 families gave no number");
    await expect(page.getByRole("button", { name: new RegExp(`^${long}`) })).toContainText("0 replied");
    const lines = await tiles(page).evaluateAll((all) =>
      all.flatMap((tile) =>
        // Each part of the counts by itself: a line may wrap between the parts, never inside one.
        [...tile.querySelectorAll(".counts-part, .admin-no-number")].map((line) => {
          const edge = tile.getBoundingClientRect();
          const words = document.createRange();
          words.selectNodeContents(line);
          const boxes = [...words.getClientRects()];
          return {
            words: line.textContent,
            inside: boxes.every((box) => box.left >= edge.left && box.right <= edge.right),
            lines: new Set(boxes.map((box) => Math.round(box.top))).size,
          };
        }),
      ),
    );
    expect(lines).toEqual([
      { words: "231 replied ·", inside: true, lines: 1 },
      { words: "132 coming ·", inside: true, lines: 1 },
      { words: "999 people", inside: true, lines: 1 },
      { words: "99 families gave no number", inside: true, lines: 1 },
      { words: "0 replied", inside: true, lines: 1 },
    ]);
    expect(await checks.problems({ rings: false })).toEqual([]);
    await context.close();
  }
});

for (const look of ["light", "dark"] as const) {
  test(`the words on every look's picture can be read, and a tile's focus ring can be seen, in the ${look} look`, async ({ browser, baseURL, viewport }) => {
    for (const key of KEYS) {
      anInvitation(`Open ${key}`, `theme = '${key}'`);
      anInvitation(`Closed ${key}`, `theme = '${key}', ${CLOSED}`);
      anInvitation(`Draft ${key}`, `theme = '${key}', dates_set = false`);
    }
    const context = await browser.newContext({ ...STILL, baseURL, viewport });
    await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    const page = await context.newPage();
    await openList(page);
    await openEarlier(page);
    const marks = page.locator(".admin-mark");
    await expect(marks).toHaveCount(KEYS.length * 3 + 1);
    const low: string[] = [];
    for (const mark of await marks.all()) {
      await mark.scrollIntoViewIfNeeded();
      await expect(mark.locator("xpath=preceding::img[1]")).toHaveJSProperty("complete", true);
      const ratio = await worstContrast(mark);
      if (ratio < 4.5) low.push(`${ratio.toFixed(2)} ${await mark.textContent()} on ${await mark.locator("xpath=preceding::img[1]").getAttribute("src")}`);
    }
    expect(low).toEqual([]);
    const ring = await ringContrast(page.getByRole("button", { name: /^Harvest Supper/ }));
    expect(ring.shown && ring.changed > 0 && ring.median >= 3, JSON.stringify(ring)).toBe(true);
    await context.close();
  });
}

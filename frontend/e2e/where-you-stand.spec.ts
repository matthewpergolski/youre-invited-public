import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { hostHeaders, openAsHost } from "./open-host";

// The host's strip (Standing.tsx) and its one next step, walked to the end in a real browser: the step must finish the
// job it names, also for a host who keeps what is there.

test.beforeEach(aFreshEvent);

const sql = (command: string) =>
  execFileSync("psql", ["--quiet", "--tuples-only", "--no-align", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" })
    .toString()
    .trim();
const line = (page: Page) => page.getByRole("region", { name: "Where you stand" }).getByRole("status");

// A new invitation starts with dates the host did not pick (`invites.placeholder_dates`): its guest link stays locked.
// `setUp`: a change to the page before the host taps "Finish it", such as the text size.
async function datesNotSet(page: Page, setUp = async () => {}) {
  sql("update events_event set dates_set = false");
  await openAsHost(page);
  await setUp();
  await expect(line(page)).toHaveText("Not ready yet. Give it a date.");
  await page.getByRole("button", { name: "Finish it" }).click();
  const event = page.getByRole("region", { name: "Event" });
  await expect(event.getByLabel("Day")).toBeFocused();
  return event;
}

test("with only the dates missing, Finish it ends with the dates set, for a host who keeps the date that is there", async ({ page }) => {
  const event = await datesNotSet(page);
  await expect(event.getByText(/^No date is set yet, so guests cannot open the invitation\./)).toBeVisible();
  await event.getByRole("button", { name: "Use these dates" }).click();
  await expect(event.getByText(/^No date is set yet, so guests cannot open the invitation\./)).toHaveCount(0);
  // "These dates are kept." answers the tap, and goes with the row: When, another row, then When again, without it.
  const kept = event.getByText("These dates are kept.");
  await expect(kept).toBeFocused();
  await event.getByRole("button", { name: /^Name/ }).click();
  await expect(event.getByLabel("Name")).toBeVisible();
  await event.getByRole("button", { name: /^When/ }).click();
  await expect(event.getByLabel("Day")).toBeVisible();
  await expect(kept).toHaveCount(0);
  await event.getByRole("button", { name: "Done", exact: true }).click();
  await expect(line(page)).toHaveText(/^Replies are open\./);
  expect(sql("select dates_set from events_event")).toBe("t");
});

// The host leaves the Day box by Enter, or by a tap on the next box: the new day goes into the draft.
for (const [how, leave] of [
  ["presses Enter", (event: Locator) => event.getByLabel("Day").press("Enter")],
  ["taps the next box", (event: Locator) => event.getByLabel("Time", { exact: true }).click()],
] as const) {
  test(`with only the dates missing, Finish it ends with the dates set, for a host who picks a new day and ${how}`, async ({ page }) => {
    const event = await datesNotSet(page);
    const day = sql("select to_char((starts_at at time zone time_zone)::date + 1, 'YYYY-MM-DD') from events_event");
    await event.getByLabel("Day").fill(day);
    // "Use these dates" would keep the dates in use, not the new day: it goes, and Save changes is the way.
    await expect(event.getByRole("button", { name: "Use these dates" })).toHaveCount(0);
    await expect(event.getByText(/^No date is set yet/)).toHaveCount(0);
    // Still gone once the new day is in the draft, and no longer only typed.
    await leave(event);
    await expect(event.getByText("Changed.", { exact: true })).toBeVisible();
    await expect(event.getByRole("button", { name: "Use these dates" })).toHaveCount(0);
    await expect(event.getByText(/^No date is set yet/)).toHaveCount(0);
    await event.getByRole("button", { name: "Done", exact: true }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(line(page)).toHaveText(/^Replies are open\./);
    expect(sql("select dates_set from events_event")).toBe("t");
    expect(sql("select to_char((starts_at at time zone time_zone)::date, 'YYYY-MM-DD') from events_event")).toBe(day);
  });
}

test("at 320 px with text at 200%, the host sees that the dates are kept, under the Day box", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const event = await datesNotSet(page, () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    }),
  );
  await event.getByRole("button", { name: "Use these dates" }).click();
  const kept = event.getByRole("group", { name: "When" }).getByText("These dates are kept.");
  await expect(kept).toBeFocused();
  await expect(kept).toBeInViewport();
});

test("Use these dates in the When row is as tall as a finger needs, as in Links", async ({ page }) => {
  const event = await datesNotSet(page);
  const keep = event.getByRole("button", { name: "Use these dates" });
  for (const width of [page.viewportSize()?.width ?? 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    expect((await keep.boundingBox())?.height, `at ${width} px`).toBeGreaterThanOrEqual(44);
  }
});

test("at 320 px with text at 200%, the counts line wraps between its parts, never inside one", async ({ page }) => {
  sql(
    "insert into events_reply (event_id, household, household_key, coming, headcount, names, other, other_detail, food_note, created_at, updated_at) values (1, 'Rowan', 'rowan', true, 2, '', false, '', '', now(), now())",
  );
  await openAsHost(page);
  for (const add of ["Whittington", "Abernathy"]) {
    const added = await page.request.post("/api/host/invited", { data: { add }, headers: await hostHeaders(page) });
    expect(added.ok()).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.reload();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const counts = page.getByRole("region", { name: "Where you stand" }).locator(".standing-counts");
  await expect(counts).toHaveText("1 replied · 1 coming · 2 people · 2 still to reply");
  const lines = await counts.locator(".counts-part").evaluateAll((parts) =>
    parts.map((part) => {
      const words = document.createRange();
      words.selectNodeContents(part);
      return [part.textContent, new Set([...words.getClientRects()].map((box) => Math.round(box.top))).size];
    }),
  );
  expect(lines).toEqual([
    ["1 replied ·", 1],
    ["1 coming ·", 1],
    ["2 people ·", 1],
    ["2 still to reply", 1],
  ]);
  // The parts did wrap: the line is more than one line high.
  expect(new Set(await counts.locator(".counts-part").evaluateAll((parts) => parts.map((part) => Math.round(part.getBoundingClientRect().top)))).size).toBeGreaterThan(1);
});

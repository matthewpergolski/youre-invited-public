import { expect, type Page, test } from "@playwright/test";
import { GUEST_CODE } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { openAsHost } from "./open-host";

// The flight's place: the host picks the town in the Event panel, Save fetches its pictures once (here from the
// stand-in for NASA and the USGS: MAP_STAND_IN, playwright.config.ts), and guests' flight goes down to it.

test.beforeEach(aFreshEvent);

const panel = (page: Page) => page.locator('.hostpanel[aria-label="Event"]');
const townRow = (page: Page) => panel(page).getByRole("button", { name: /^Place on the map / });

test("the host picks a town, saves, its map pictures are fetched, and a guest's flight goes down to it", async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(townRow(page)).toHaveCount(0);
  await expect(panel(page).locator(".question-words").nth(3)).toHaveText("Place on the map Decatur, Alabama");
  await panel(page).getByRole("button", { name: "Edit" }).click();
  await townRow(page).click();
  const box = panel(page).getByLabel("Town or city");
  await expect(box).toBeVisible();
  // A box on a phone has text of 16px or more, or the phone zooms the page in.
  expect(await box.evaluate((input) => Number.parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
  await box.fill("wausau");
  const towns = panel(page).getByRole("list", { name: "Towns" });
  await expect(towns.getByRole("button").first()).toHaveText("Wausau, Wisconsin");
  await towns.getByRole("button", { name: "Wausau, Wisconsin" }).click();
  await expect(townRow(page)).toHaveText(/^Place on the map · changed Wausau, Wisconsin/);
  await panel(page).getByRole("button", { name: "Done" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await expect(page.getByText("Map pictures ready.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(panel(page).locator(".question-words").nth(3)).toHaveText("Place on the map Wausau, Wisconsin");

  // A guest's first visit, with motion: the flight asks for the town's pictures, gets them, and names the town.
  const guest = await (await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: page.viewportSize() })).newPage();
  const pictures: [string, number][] = [];
  guest.on("response", (response) => {
    if (response.url().includes("/api/map/")) pictures.push([new URL(response.url()).pathname, response.status()]);
  });
  await guest.goto(`/?k=${GUEST_CODE}`);
  const label = guest.locator(".voyage-label");
  await expect(label).toHaveText("Wausau, Wisconsin", { timeout: 20_000 });
  expect(pictures).toHaveLength(8);
  // A town the host picked has two sizes: a phone gets the small ones, a desktop the medium ones.
  const size = (page.viewportSize()?.width ?? 0) < 600 ? "s" : "m";
  expect(pictures.every(([path, status]) => path.startsWith(`/api/map/${size}/`) && status === 200)).toBe(true);
  await expect(guest.locator(".voyage")).toHaveClass(/voyage-done/, { timeout: 15_000 });
  await guest.context().close();
});

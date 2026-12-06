import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { worstContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost } from "./open-host";
import { ONE_KEY_PER_OCCASION, occasionOf } from "./themes";

// The small words on a tile: under each number of the countdown, and under each number of the replies. A tile is a
// gradient, which the card's contrast test leaves out, so each word is measured here against every pixel of its own
// box on the screen, in each occasion's colours and in both looks.

test.beforeEach(aFreshEvent);

const LEAST = 4.5;

const wearing = (theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}'`], { env: onThisMachine(), stdio: "pipe" });

async function lowLabels(labels: Locator, where: string): Promise<string[]> {
  const low: string[] = [];
  for (const label of await labels.all()) {
    await label.scrollIntoViewIfNeeded();
    const ratio = await worstContrast(label);
    if (ratio < LEAST) low.push(`${ratio.toFixed(2)}  ${where} "${await label.textContent()}"`);
  }
  return low;
}

async function lowOnTheTiles(page: Page, look: string): Promise<string[]> {
  const countdown = page.getByRole("timer").locator(".bigcount-tiles span");
  await expect(countdown).toHaveCount(4);
  const low = await lowLabels(countdown, `the countdown, ${look}`);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const replies = page.getByRole("group", { name: "The replies so far" }).locator("span");
  await expect(replies).toHaveCount(4);
  low.push(...(await lowLabels(replies, `the replies, ${look}`)));
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  return low;
}

for (const key of ONE_KEY_PER_OCCASION) {
  const occasion = occasionOf(key);

  test(`in ${occasion}'s colours every word on a tile is readable in both looks`, async ({ page }) => {
    wearing(key);
    await openAsHost(page);
    await expect(page.locator("html")).toHaveAttribute("data-occasion", occasion);
    const low = await lowOnTheTiles(page, "light");
    await page.getByRole("button", { name: "Switch to the dark look" }).click();
    low.push(...(await lowOnTheTiles(page, "dark")));
    expect(low).toEqual([]);
  });
}

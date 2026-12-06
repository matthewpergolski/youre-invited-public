import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";

// The event's time of day is the server's, from the event's start and its town: a guest whose browser is in another
// zone gets the same answer. Here the browser is in Tokyo, 14 hours ahead of Chicago, where its 1 pm is evening.

test.beforeEach(aFreshEvent);

const startAt = (utc: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set starts_at = '${utc}'`], { env: onThisMachine(), stdio: "pipe" });

for (const [chicago, utc, time] of [
  ["1 pm", "2031-10-03 18:00:00+00", "day"],
  ["8 pm", "2031-10-04 01:00:00+00", "evening"],
] as const) {
  test(`a browser in Tokyo gets the time of day of a ${chicago} Chicago event in Decatur: ${time}`, async ({ browser, baseURL, viewport }) => {
    startAt(utc);
    const context = await browser.newContext({ baseURL, viewport, timezoneId: "Asia/Tokyo" });
    const page = await context.newPage();
    const invite = page.waitForResponse((answer) => new URL(answer.url()).pathname === "/api/invite");
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe("Asia/Tokyo");
    await expect(page.getByText(`at ${chicago} Central`)).toBeVisible();
    expect((await (await invite).json()).event.time_of_day).toBe(time);
    await expect(page.locator("html")).toHaveAttribute("data-time-of-day", time);
    await context.close();
  });
}

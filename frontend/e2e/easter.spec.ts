import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
});

async function aGuestOnTheSunrise(page: Page) {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'easter-sunrise'"], { env: onThisMachine(), stdio: "pipe" });
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.locator(".made-by-row .speech")).toHaveText(["Peace be with you", "Rejoice!"]);
}

test("on the sunrise, the cross's corner, the lamb, and the dove do not move", async ({ page }) => {
  await aGuestOnTheSunrise(page);
  const seen = await page.evaluate(async () => {
    const still = [".pumpkin", ".made-by-row .mini-turkey:first-child svg", ".made-by-row .mini-turkey:last-child svg"].map((name) => document.querySelector(name) as Element);
    const samples: string[][] = [];
    for (let nth = 0; nth < 15; nth++) {
      samples.push(still.map((one) => getComputedStyle(one).transform));
      await new Promise((done) => setTimeout(done, 200));
    }
    return still.map((_, at) => [...new Set(samples.map((sample) => sample[at]))]);
  });
  expect(seen.map((transforms) => transforms.length)).toEqual([1, 1, 1]);
});

test("on the sunrise, the lamb and the dove have an outline that reads on the cream card", async ({ page }) => {
  await aGuestOnTheSunrise(page);
  const outlines = await page.locator(".made-by-row .mini-turkey svg").evaluateAll((all) => {
    const light = (colour: string) => {
      const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map(Number).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const card = light(getComputedStyle(document.querySelector(".card") as Element).backgroundColor);
    return all.map((art) => {
      const line = light(getComputedStyle(art.querySelector("path") as Element).stroke);
      return (Math.max(line, card) + 0.05) / (Math.min(line, card) + 0.05);
    });
  });
  for (const ratio of outlines) expect(ratio).toBeGreaterThanOrEqual(3);
});

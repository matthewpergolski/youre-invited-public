import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { openAsHost } from "./open-host";
import { ownSizeOnly } from "./own-size";

test.beforeEach(aFreshEvent);
test.beforeEach(() => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'vacation'"], { env: onThisMachine(), stdio: "pipe" });
});

test("in the light look, each amber label reads at 4.5 to 1 at its top, where its tile is lightest behind it", async ({ page }) => {
  await openAsHost(page);
  await expect(page.getByRole("timer", { name: "Time until Harvest Supper" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
  const labels = await page.locator(".bigcount-pair > div").evaluateAll((tiles) => {
    const parts = (colour: string) => (colour.match(/[\d.]+/g) ?? []).map(Number);
    const light = ([r, g, b]: number[]) => {
      const [x, y, z] = [r, g, b].map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    return tiles.map((tile) => {
      const label = tile.querySelector("span") as Element;
      const [box, words] = [tile.getBoundingClientRect(), label.getBoundingClientRect()];
      const along = (words.top - box.top) / box.height;
      const [top, bottom] = (getComputedStyle(tile).backgroundImage.match(/rgb\([^)]*\)/g) ?? []).map(parts);
      const behind = top.map((value, at) => value + (bottom[at] - value) * along);
      const [one, two] = [light(parts(getComputedStyle(label).color)), light(behind)];
      return { name: label.textContent, ratio: (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05) };
    });
  });
  expect(labels).toHaveLength(4);
  for (const { name, ratio } of labels) expect(ratio, name ?? "a label").toBeGreaterThanOrEqual(4.5);
});

for (const width of [320, 390]) {
  test(`on a phone ${width} wide, what a falling thing says stays on the screen through its whole fall`, async ({ browser, baseURL }) => {
    ownSizeOnly();
    const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: { width, height: 700 } });
    await context.addInitScript(() => localStorage.setItem("flight", "seen"));
    const page = await context.newPage();
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".leaf .speech", { hasText: "Looking bright!" })).toHaveCount(1);
    const edges = await page.locator(".leaf:has(.speech)").evaluateAll((leaves) =>
      leaves.map((leaf) => {
        const fall = leaf.getAnimations().find((one) => (one as CSSAnimation).animationName === "drift") as Animation;
        const { delay = 0, duration } = fall.effect?.getComputedTiming() ?? {};
        const length = Number(duration);
        // A fall starts part way through, with a negative delay: a time below zero would show nothing.
        const turns = Math.ceil(-delay / length);
        fall.pause();
        const says = leaf.querySelector(".speech") as Element;
        const places = Array.from({ length: 21 }, (_, nth) => {
          fall.currentTime = delay + length * (turns + nth / 20);
          const at = says.getBoundingClientRect();
          return [at.left, at.right];
        });
        const lefts = places.map(([left]) => left);
        return { says: says.textContent, moved: new Set(lefts).size > 1, left: Math.min(...lefts), right: Math.max(...places.map(([, right]) => right)) };
      }),
    );
    for (const { says, moved, left, right } of edges) {
      expect(moved, says ?? "a bubble").toBe(true);
      expect(left, says ?? "a bubble").toBeGreaterThanOrEqual(0);
      expect(right, says ?? "a bubble").toBeLessThanOrEqual(width);
    }
    await context.close();
  });
}

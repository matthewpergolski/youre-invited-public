import { expect, type Page, test } from "@playwright/test";
import { GUEST_CODE } from "../playwright.config";
import { aFreshEvent } from "./fresh";

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
});

const sign = (page: Page) => page.locator(".strutter text").allTextContents();
// A restart in the frame a walk began would take the place of that walk's start, so it waits two frames.
const anotherWalk = (page: Page) =>
  page.evaluate(async () => {
    const aFrame = () => new Promise(requestAnimationFrame);
    await aFrame();
    await aFrame();
    const walker = document.querySelector(".strutter") as Element;
    walker.classList.remove("go");
    void (walker as HTMLElement).offsetWidth;
    walker.classList.add("go");
  });
const stayedInside = (page: Page) =>
  page.locator(".strutter svg > g").evaluate((drawing) => {
    const { x, y, width, height } = (drawing as SVGGElement).getBBox();
    return x >= -1.5 && y >= -1.5 && x + width <= 65.5 && y + height <= 65.5;
  });

async function open(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".strutter.go")).toBeAttached();
}

// The sign beside "Thank you" can be read: each line is on the screen, nothing is over it, and its letters are large enough.
const signSeen = (page: Page, words: string) =>
  page.evaluate((words) => {
    const lines = [...document.querySelectorAll<SVGTextElement>(".thanks-turkey text")];
    if (lines.map((line) => line.textContent).join(" ") !== words) return "another sign";
    for (const line of lines) {
      const { left, right, top, bottom } = line.getBoundingClientRect();
      if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return "off the screen";
      const across = [left + 1, (left + right) / 2, right - 1];
      if (across.some((x) => !document.elementFromPoint(x, (top + bottom) / 2)?.closest(".thanks-turkey"))) return "covered";
      const scale = line.getScreenCTM() as DOMMatrix;
      if (Number(line.getAttribute("font-size")) * Math.hypot(scale.a, scale.b) < 9) return "too small";
    }
    return "seen";
  }, words);

async function reply(page: Page, answer: "Yes" | "No") {
  await page.getByText(answer, { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  if (answer === "Yes") {
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Two of us");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
  }
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
}

test('each walk is a new disguise, drawn inside its box, and the first says "Goble! Goble!"', async ({ page }) => {
  await open(page);
  await expect(page.locator(".strutter .speech")).toHaveText("Goble! Goble!");
  expect((await sign(page)).join(" ")).toBe("NOT A TURKEY");
  expect(await stayedInside(page)).toBe(true);
  await anotherWalk(page);
  await expect(page.locator(".strutter text").last()).toHaveText("PUMPKIN");
  expect(await stayedInside(page)).toBe(true);
  await anotherWalk(page);
  await expect(page.locator(".strutter text").last()).toHaveText("MOO.");
  expect(await stayedInside(page)).toBe(true);
});

test("after a yes he walks as himself with a pie and says his two sayings in turn, and a guest who reloads gets the pie first", async ({ page }) => {
  await open(page);
  await reply(page, "Yes");
  await expect(page.locator(".strutter text")).toHaveText(["TRY THE", "PIE"], { timeout: 8000 });
  expect(await stayedInside(page)).toBe(true);
  await page.reload();
  await expect(page.locator(".strutter text")).toHaveText(["TRY THE", "PIE"], { timeout: 8000 });
  const says = page.locator(".thanks-head .thanks-turkey .speech");
  await expect(says).toHaveText("Goble! Goble!");
  await expect(says).toHaveText("Gobble! Gobble!", { timeout: 5000 });
});

for (const [answer, words] of [
  ["Yes", "TRY THE PIE"],
  ["No", "SAVED YOU A SLICE"],
] as const) {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [1280, 760],
  ]) {
    test(`at ${width} wide, after a ${answer}, the card does not hide "${words}"`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page);
      await reply(page, answer);
      await expect.poll(() => signSeen(page, words), { timeout: 8000 }).toBe("seen");
      await expect(page.locator(".thanks-head .speech")).toHaveText(/Gob+le! Gob+le!/);
      await expect(page.locator(".thanks-head h2")).toBeVisible();
    });
  }
}

test("after a no he saves the guest a slice on his next walk", async ({ page }) => {
  await open(page);
  await reply(page, "No");
  await anotherWalk(page);
  await expect(page.locator(".strutter text")).toHaveText(["SAVED YOU", "A SLICE"]);
  expect(await stayedInside(page)).toBe(true);
});

test("the small one behind the pumpkin looks out, and is not on the pumpkin when it is knocked away", async ({ page }) => {
  await open(page);
  const small = page.locator(".pumpkin .thanksgiving-small");
  await expect(small).toBeVisible();
  expect(await small.locator(".thanksgiving-peek").evaluate((peek) => peek.getAnimations().length)).toBe(1);
  await page.evaluate(() => document.querySelector(".pumpkin")?.classList.add("fly"));
  await expect(small).toBeHidden();
  await page.evaluate(() => document.querySelector(".pumpkin")?.classList.replace("fly", "home"));
  await expect(small).toBeVisible();
});

test("for a person who asked for less motion, the corner holds still, feathers and all, and no one crosses", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, reducedMotion: "reduce" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.locator(".pumpkin").evaluate((corner) => corner.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(page.locator(".pumpkin .thanksgiving-small ellipse").first()).toBeVisible();
  await expect(page.locator(".strutter")).toBeHidden();
  await context.close();
});

test("on the narrowest phone, each sign is on the walker and large enough to read", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: { width: 320, height: 640 } });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await open(page);
  for (const last of ["TURKEY", "PUMPKIN", "MOO."]) {
    await expect(page.locator(".strutter text").last()).toHaveText(last);
    const fits = await page.locator(".strutter svg").evaluate((svg) => {
      const box = svg.getBoundingClientRect();
      return [...svg.querySelectorAll("text")].map((line) => {
        const { left, right, top, bottom } = line.getBoundingClientRect();
        const scale = line.getScreenCTM() as DOMMatrix;
        return {
          inside: left >= box.left - 2 && right <= box.right + 2 && top >= box.top - 2 && bottom <= box.bottom + 2,
          letters: Number(line.getAttribute("font-size")) * Math.hypot(scale.a, scale.b),
        };
      });
    });
    for (const line of fits) {
      expect(line.inside, last).toBe(true);
      expect(line.letters, last).toBeGreaterThanOrEqual(7.5);
    }
    await anotherWalk(page);
  }
  await context.close();
});

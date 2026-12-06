import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";

// Santa's theme: Santa crosses in his sleigh, and beside "Thank you" he checks the guest on his list.

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);
test.beforeEach(async ({ context }) => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'christmas-santa'"], { env: onThisMachine(), stdio: "pipe" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(heldWalk);
});

async function open(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The first crossing starts 1.5 s after the page shows (FIRST_WALK); a busy machine needs more than the default 5 s.
  await expect(page.locator(".strutter.go")).toBeAttached({ timeout: 15000 });
}

// The sleigh held still in the middle of the window, so that what a person sees there can be measured. The hold stays
// on across the page's 26 s restart, so the checks after it measure the held sleigh.
const holdTheSleigh = (page: Page) =>
  page.evaluate(async () => {
    const { holdTheWalk } = window as unknown as HeldWalk;
    const sleigh = document.querySelector(".strutter") as HTMLElement;
    for (const move of document.getAnimations()) move.pause();
    const strut = sleigh.getAnimations().find((move) => (move as CSSAnimation).animationName === "strut") as CSSAnimation;
    const length = Number(strut.effect?.getComputedTiming().duration);
    const step = async (at: number) => {
      await holdTheWalk(0, 0, { strut: at });
      const { left, right } = sleigh.getBoundingClientRect();
      return (left + right) / 2;
    };
    // The walk is straight and even: two moments give the moment when the sleigh is at the middle.
    const [early, late] = [await step(0), await step(length)];
    await holdTheWalk(0, 1, { strut: (length * (innerWidth / 2 - early)) / (late - early) });
  });

// Each face in `where` (Santa's, or a reindeer's): how many eyes lie on it, and how many of those a person can see. An
// eye a person can see is on the screen, 2.5 px or more across, and nothing is drawn over its middle: no shape, and no
// box with a ground of its own (the page's clear layers paint nothing).
const faces = (page: Page, where: string, who: "santa" | "reindeer" = "santa") =>
  page.evaluate(([where, who]) => {
    const root = document.querySelector(where) as HTMLElement;
    const paints = (over: Element) => {
      if (over instanceof SVGGeometryElement) return true;
      const { backgroundColor, backgroundImage } = getComputedStyle(over);
      return backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor);
    };
    // The sleigh lets the pointer through; a hit test needs it to take the pointer, for this one look.
    const before = root.style.pointerEvents;
    root.style.pointerEvents = "auto";
    const found = [...root.querySelectorAll<SVGGraphicsElement>(`.${who}-face`)].map((face) => {
      const head = face.getBoundingClientRect();
      const eyes = [...(face.ownerSVGElement ?? root).querySelectorAll<SVGGraphicsElement>(`.${who}-eye`)].filter((eye) => {
        const { left, right, top, bottom } = eye.getBoundingClientRect();
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        return x > head.left && x < head.right && y > head.top && y < head.bottom;
      });
      const seen = eyes.filter((eye) => {
        const { left, right, top, bottom, width, height } = eye.getBoundingClientRect();
        if (width < 2.5 || height < 2.5 || left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return false;
        const there = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2);
        const at = there.findIndex((one) => one.closest(`.${who}-eye`) === eye);
        return at >= 0 && !there.slice(0, at).some(paints);
      });
      return { eyes: eyes.length, seen: seen.length };
    });
    root.style.pointerEvents = before;
    return found;
  }, [where, who] as const);

// The list beside "Thank you" can be read: each line is on the screen, nothing is over it, and its letters are 9 px or more.
const listRead = (page: Page) =>
  page.evaluate(() => {
    const lines = [...document.querySelectorAll<SVGTextElement>(".thanks-turkey text")];
    for (const line of lines) {
      const { left, right, top, bottom } = line.getBoundingClientRect();
      if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return "off the screen";
      const across = [left + 1, (left + right) / 2, right - 1];
      if (across.some((x) => !document.elementFromPoint(x, (top + bottom) / 2)?.closest(".thanks-turkey"))) return "covered";
      const scale = line.getScreenCTM() as DOMMatrix;
      if (Number(line.getAttribute("font-size")) * Math.hypot(scale.a, scale.b) < 9) return "too small";
    }
    return lines.length ? "read" : "no list";
  });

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

for (const look of ["light", "dark"] as const) {
  test(`in the ${look} look, Santa in the sleigh has two eyes that a person can see, and each reindeer its one`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: look });
    await open(page);
    await expect(page.locator(".strutter .speech")).toHaveText("Ho! Ho! Ho!");
    await holdTheSleigh(page);
    expect(await faces(page, ".strutter")).toEqual([{ eyes: 2, seen: 2 }]);
    // A reindeer is seen from the side, the way the sleigh goes: one eye is all of its face that a person sees.
    expect(await faces(page, ".strutter", "reindeer")).toEqual([1, 2, 3].map(() => ({ eyes: 1, seen: 1 })));
  });
}

for (const [answer, words] of [
  ["Yes", "NICE"],
  ["No", "STILL NICE"],
] as const) {
  test(`after a ${answer}, Santa beside "Thank you" has two eyes a person can see, and his list says "${words}" in letters a person can read`, async ({ page }) => {
    await open(page);
    await reply(page, answer);
    const santa = page.locator(".thanks-head .thanks-turkey");
    await expect(santa.locator(".speech")).toHaveText("Ho! Ho! Ho!");
    await expect.poll(() => faces(page, ".thanks-head .thanks-turkey"), { timeout: 8000 }).toEqual([{ eyes: 2, seen: 2 }]);
    await expect(santa.locator("svg text")).toHaveText(words.split(" "));
    // The card dips away and comes back after a reply: the list is read once the card is home.
    await expect.poll(() => listRead(page), { timeout: 8000 }).toBe("read");
  });
}

// Only the sleigh glides. Every other wide crosser keeps the motion it had: one that walks rocks from side to side,
// and one that flies floats.
for (const [look, motion] of [
  ["christmas-santa", "glide"],
  ["easter-spring", "waddle"],
  ["easter-sunrise", "float"],
  ["birthday", "float"],
  ["halloween", "float"],
  ["independence-day", "float"],
  ["vacation", "float"],
] as const) {
  test(`the ${look} crosser moves with ${motion}`, async ({ page }) => {
    execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${look}'`], { env: onThisMachine(), stdio: "pipe" });
    await open(page);
    await expect.poll(() => page.locator(".strutter.go .strutter-turkey").evaluate((art) => getComputedStyle(art).animationName)).toBe(motion);
  });
}

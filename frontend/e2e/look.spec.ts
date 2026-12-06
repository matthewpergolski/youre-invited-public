import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, openAsHost } from "./open-host";
import { ownSizeOnly } from "./own-size";
import { KEYS, ONE_KEY_PER_OCCASION, occasionOf, OWN_LOOK, tabOf } from "./themes";

// The dark look, the countdown, the maker's line, and the turkey on the thanks (slice 5, part A).

test.beforeEach(aFreshEvent);

const CREAM = "rgb(246, 239, 226)";
const DARK = "rgb(30, 21, 16)";
const look = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const card = (page: Page) => page.locator(".card").evaluate((el) => getComputedStyle(el).backgroundColor);
// No text on the card is below 4.5 to 1, in either look. (In today's app the maker's line is, on the cream card.)
const QUIET: string[] = [];

async function aGuestReplies(browser: Browser, baseURL: string | undefined, reply: Record<string, unknown>) {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...reply, stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await page.context().close();
}
const YES = { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"], food_note: "No nuts" };

test("the look button changes the look at once, the choice is remembered, and the first look follows the device", async ({ browser, baseURL }) => {
  // A device set to light: the cream card.
  const light = await (await browser.newContext({ ...STILL, baseURL, colorScheme: "light" })).newPage();
  await light.goto(`/?k=${GUEST_CODE}`);
  const button = light.getByRole("button", { name: "Switch to the dark look" });
  await expect(button).toBeVisible();
  expect([await look(light), await card(light)]).toEqual(["light", CREAM]);
  // A tap changes it at once; nothing reloads.
  await button.click();
  expect([await look(light), await card(light)]).toEqual(["dark", DARK]);
  await expect(light.getByRole("button", { name: "Switch to the light look" })).toBeVisible();
  // The choice is remembered on the device.
  await light.reload();
  await expect(light.getByRole("heading", { level: 1 })).toBeVisible();
  expect([await look(light), await card(light)]).toEqual(["dark", DARK]);
  await light.context().close();

  // A device set to dark opens the card dark, with no choice made.
  const dark = await (await browser.newContext({ ...STILL, baseURL, colorScheme: "dark" })).newPage();
  await dark.goto(`/?k=${GUEST_CODE}`);
  await expect(dark.getByRole("button", { name: "Switch to the light look" })).toBeVisible();
  expect([await look(dark), await card(dark)]).toEqual(["dark", DARK]);
  // Until a choice is made the card follows the device, also while the page is open.
  await dark.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => look(dark)).toBe("light");
  await expect(dark.getByRole("button", { name: "Switch to the dark look" })).toBeVisible();
  // A choice wins over the device from then on.
  await dark.getByRole("button", { name: "Switch to the dark look" }).click();
  await dark.emulateMedia({ colorScheme: "dark" });
  await dark.emulateMedia({ colorScheme: "light" });
  expect(await look(dark)).toBe("dark");
  await dark.context().close();
});

test("the page is in the right look before its own code runs", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ ...STILL, baseURL, colorScheme: "dark" })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  // The script that sets the look is in the head, before the styles and before the page's code.
  const html = await (await page.request.get("/")).text();
  const [script, styles, code] = [html.indexOf('localStorage.getItem("look")'), html.indexOf('rel="stylesheet"'), html.indexOf('type="module"')];
  expect(script).toBeGreaterThan(0);
  expect(script).toBeLessThan(styles);
  expect(script).toBeLessThan(code);
  // With the page's own code kept away, the look is set all the same: nothing is drawn in the wrong look first.
  await page.route("**/*.js", (route) => route.abort());
  await page.reload();
  expect(await look(page)).toBe("dark");
  await expect(page.locator("#root")).toBeEmpty();
  await page.context().close();
});

test("the look is right from the first moment whatever the browser has: a saved value that is no look, no storage, no way to ask the device", async ({ browser, baseURL }) => {
  // The script in the head has no timer and waits for nothing: it runs where it stands.
  const first = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await first.goto(`/?k=${GUEST_CODE}`);
  const html = await (await first.request.get("/")).text();
  const script = html.slice(html.indexOf("<script>"), html.indexOf("</script>"));
  expect(script).toContain('localStorage.getItem("look")');
  for (const later of ["setTimeout", "requestAnimationFrame", "addEventListener", "async", "then("]) expect(script).not.toContain(later);
  await first.context().close();

  const cases: [string, "light" | "dark", () => void, string][] = [
    ["a saved value that is no look, on a dark device", "dark", () => localStorage.setItem("look", "purple"), "dark"],
    ["a saved light look on a dark device", "dark", () => localStorage.setItem("look", "light"), "light"],
    [
      "storage that throws, on a dark device",
      "dark",
      () => {
        Storage.prototype.getItem = () => {
          throw new Error("no storage");
        };
      },
      "dark",
    ],
    [
      "a browser that cannot be asked for the device's look",
      "dark",
      () => {
        // @ts-expect-error: taken away on purpose
        window.matchMedia = undefined;
      },
      "light",
    ],
  ];
  for (const [what, device, prepare, expected] of cases) {
    const context = await browser.newContext({ ...STILL, baseURL, colorScheme: device });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/?k=${GUEST_CODE}`);
    // The page draws after its art comes, which can be after the load event. Leaving sooner cuts off its first request.
    await expect(page.getByRole("heading", { level: 1 }), what).toBeVisible();
    await context.addInitScript(prepare);
    // Seen as soon as the document is there, with the page's own code still on its way.
    await page.goto("/", { waitUntil: "commit" });
    await page.waitForFunction(() => document.documentElement.dataset.theme !== undefined);
    expect(await look(page), what).toBe(expected);
    await expect(page.getByRole("heading", { level: 1 }), what).toHaveText("Harvest Supper");
    expect([await look(page), errors], what).toEqual([expected, []]);
    await context.close();
  }
});

test("a guest's card is readable in both looks: the form, the thanks with its countdown, and the foot", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  // The small label of the days to go is beside the date (the made-up supper is years away).
  await expect(page.locator(".when .countdown")).toHaveText(/^\d+ days to go$/);
  // The whole form, every question open.
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Two of us");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator("#dishes")).toBeVisible();
  expect(await lowContrast(page)).toEqual(QUIET);
  await page.getByRole("button", { name: "Switch to the dark look" }).click();
  expect(await lowContrast(page)).toEqual([]);

  // The thanks: the turkey beside "Thank you", the large countdown in place of the small label, the foot.
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  // The turkey takes turns: "Goble! Goble!" first, then "Gobble! Gobble!".
  const says = page.locator(".thanks-head .thanks-turkey .speech");
  await expect(says).toHaveText("Goble! Goble!");
  await expect(says).toHaveText("Gobble! Gobble!", { timeout: 5000 });
  const timer = page.getByRole("timer", { name: "Time until Harvest Supper" });
  await expect(timer.locator(".bigcount-lead")).toHaveText("It starts in");
  // One of a thing has its word without the s, so each word is matched in both forms.
  await expect(timer.locator(".bigcount-tiles span")).toHaveText([/^days?$/, /^hours?$/, /^minutes?$/, /^seconds?$/]);
  await expect(page.locator(".when .countdown")).toBeHidden();
  // The made-up supper is years away: a number of days with four digits stays on one line, inside its tile.
  await expect(timer.locator(".bigcount-tiles b").first()).toHaveText(/^\d{4}$/);
  for (const number of await timer.locator(".bigcount-tiles b").all()) {
    const lines = await number.evaluate((b) => {
      const words = document.createRange();
      words.selectNodeContents(b);
      return { lines: words.getClientRects().length, inside: b.scrollWidth <= b.clientWidth };
    });
    expect(lines).toEqual({ lines: 1, inside: true });
  }
  // It ticks: the seconds change.
  const seconds = timer.locator(".bigcount-tiles b").last();
  const first = await seconds.textContent();
  await expect.poll(() => seconds.textContent(), { timeout: 4000 }).not.toBe(first);
  // The countdown is above the dinner table.
  const [count, table] = [await timer.boundingBox(), await page.locator(".table-top").boundingBox()];
  expect(count && table && count.y + count.height <= table.y).toBe(true);
  // The foot of the card: the maker's line, to his site in a new tab, between two turkeys.
  const maker = page.getByRole("link", { name: "Matt Pergolski" });
  await expect(maker).toHaveAttribute("href", "https://pergolski.vercel.app/");
  await expect(maker).toHaveAttribute("target", "_blank");
  await expect(page.locator(".made-by-row .speech")).toHaveText(["Goble! Goble!", "gobble gobble"]);
  expect(await lowContrast(page)).toEqual([]);
  await page.getByRole("button", { name: "Switch to the light look" }).click();
  expect(await lowContrast(page)).toEqual(QUIET);

  // A household that is not coming has no countdown: the small label is back.
  await page.getByRole("button", { name: "Change your reply" }).click();
  await page.getByText("No", { exact: true }).click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. We'll miss you this year.");
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(page.locator(".when .countdown")).toBeVisible();
});

test("a family still to reply sees the days left beside the day to reply by, amber in the last three; no line of the day to reply by after its reply; and both in a practice run", async ({ page }) => {
  // Two days before the made-up supper's day to reply by, September 20, 2031.
  await page.clock.setFixedTime(new Date("2031-09-18T15:00:00Z"));
  await page.goto(`/?k=${GUEST_CODE}`);
  const left = page.locator(".reply-by .reply-days");
  await expect(page.locator(".reply-by")).toHaveText("Kindly reply by September 20. 2 days left to reply");
  await expect(left).toHaveClass(/\bsoon\b/);
  expect(await lowContrast(page)).toEqual(QUIET);
  await page.getByRole("button", { name: "Switch to the dark look" }).click();
  expect(await lowContrast(page)).toEqual([]);
  // On the smallest phone too, the label stays whole and the page does not scroll sideways.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await left.evaluate((label) => label.getClientRects().length)).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  // The family replies: its thanks has no line of the day to reply by, and neither has the form when it changes its reply.
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. We'll miss you this year.");
  await expect(page.locator(".reply-by")).toHaveCount(0);
  await page.getByRole("button", { name: "Change your reply" }).click();
  await expect(page.getByText("No", { exact: true })).toBeVisible();
  await expect(page.locator(".reply-by")).toHaveCount(0);
  // The host's own card keeps the line, with no label; a practice run starts as a family still to reply.
  await openAsHost(page);
  await expect(page.locator(".reply-by")).toHaveText("Kindly reply by September 20.");
  await expect(left).toHaveCount(0);
  await page.getByRole("button", { name: "Practice run" }).click();
  await expect(left).toHaveText("2 days left to reply");
});

// One test per look: each layout check takes two pictures of each half screen, and both looks in one test ran close
// to its time limit on a busy computer.
for (const dark of [false, true]) {
  const named = dark ? "dark" : "cream";
  test(`host mode is readable in the ${named} look: the host's card with its countdown, and each panel`, async ({ page, browser, baseURL }) => {
    await aGuestReplies(browser, baseURL, { ...YES, dishes: ["salad", "other"], other_detail: "Sparkling cider" });
    await openAsHost(page);
    // The host's own card has the countdown above the dinner table, and the look button.
    await expect(page.getByRole("timer", { name: "Time until Harvest Supper" })).toBeVisible();
    if (dark) await page.getByRole("button", { name: "Switch to the dark look" }).click();
    expect(await look(page)).toBe(dark ? "dark" : "light");
    const quiet = dark ? [] : QUIET;
    expect(await lowContrast(page), `the host's card, ${named}`).toEqual(quiet);
    for (const panel of ["Replies", "Menu", "Questions", "Links"]) {
      await page.getByRole("button", { name: panel, exact: true }).click();
      await expect(page.locator(".hostpanel")).toBeVisible();
      expect(await lowContrast(page), `${panel}, ${named}`).toEqual(quiet);
      // With Edit, where the panel has one.
      const edit = page.locator(".hostpanel").getByRole("button", { name: "Edit", exact: true });
      if (await edit.count()) {
        await edit.first().click();
        expect(await lowContrast(page), `${panel} with Edit, ${named}`).toEqual(quiet);
        await page.locator(".hostpanel").getByRole("button", { name: "Done", exact: true }).first().click();
      }
      await page.getByRole("button", { name: panel, exact: true }).click();
    }
  });
}

test("in host mode's dark look, a practice run's line, what a turkey says, and the bar are dark with cream words", async ({ page, browser, baseURL }) => {
  await aGuestReplies(browser, baseURL, { ...YES, dishes: ["salad", "other"], other_detail: "Sparkling cider" });
  await openAsHost(page);
  await page.getByRole("button", { name: "Switch to the dark look" }).click();
  // A practice run's line, and what a turkey says, are dark with cream words. Neither is a pale box on the dark card.
  await page.getByRole("button", { name: "Practice run" }).click();
  const grounds = await page.locator(".viewing-as, .made-by-row .speech").evaluateAll((all) =>
    all.map((one) => [getComputedStyle(one).backgroundColor, getComputedStyle(one).color]),
  );
  expect(grounds).toEqual([
    ["rgb(58, 39, 24)", CREAM],
    ["rgb(75, 48, 27)", CREAM],
    ["rgb(75, 48, 27)", CREAM],
  ]);
  await page.getByRole("button", { name: "Back to the table" }).click();
  // The bar keeps its dark ground in the dark look, with cream words on it.
  const bar = await page.locator(".hostbar").evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
  expect(bar).toEqual(["rgb(58, 39, 24)", CREAM]);
});

// The event wears a theme, as if the host had saved it. Only in this machine's test database.
const wearing = (theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}'`], { env: onThisMachine(), stdio: "pipe" });

// What the mascot beside "Thank you" says, for a theme with one saying. Any other theme: that it says something.
const THANKS_SAYS: Record<string, string> = { "christmas-santa": "Ho! Ho! Ho!" };

for (const key of ONE_KEY_PER_OCCASION) {
  const occasion = occasionOf(key);

  test(`in ${occasion}'s colours a guest's card is readable in both looks: the form, the thanks, and the foot`, async ({ page }) => {
    wearing(key);
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await expect(page.locator("html")).toHaveAttribute("data-occasion", occasion);
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Two of us");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.locator("#dishes")).toBeVisible();
    expect(await lowContrast(page), "the form, light").toEqual([]);
    // Readable in Thanksgiving's colours would prove nothing: the occasion's own must have reached the page.
    if (key !== OWN_LOOK) expect(await card(page)).not.toBe(CREAM);
    await page.getByRole("button", { name: "Switch to the dark look" }).click();
    expect(await lowContrast(page), "the form, dark").toEqual([]);
    if (key !== OWN_LOOK) expect(await card(page)).not.toBe(DARK);
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    await expect(page.locator(".thanks-head .thanks-turkey .speech")).toHaveText(THANKS_SAYS[key] ?? /\S/);
    // A tap on its own plate makes the plate, and its glow, larger: the dish's name under it is still read.
    await page.locator(".plate.mine").click();
    await expect(page.locator(".plate.mine.picked")).toHaveCount(1);
    expect(await lowContrast(page), "the thanks, dark").toEqual([]);
    await page.getByRole("button", { name: "Switch to the light look" }).click();
    expect(await lowContrast(page), "the thanks, light").toEqual([]);
  });

  // One test per look, as for host mode above.
  for (const dark of [false, true]) {
    const named = dark ? "dark" : "light";
    test(`in ${occasion}'s colours host mode is readable in the ${named} look: the host's card, and each panel`, async ({ page }) => {
      wearing(key);
      await openAsHost(page);
      if (dark) await page.getByRole("button", { name: "Switch to the dark look" }).click();
      expect(await lowContrast(page), `the host's card, ${named}`).toEqual([]);
      for (const panel of ["Event", "Replies", "Menu", "Questions", "Links"]) {
        await page.getByRole("button", { name: panel, exact: true }).click();
        await expect(page.locator(".hostpanel")).toBeVisible();
        expect(await lowContrast(page), `${panel}, ${named}`).toEqual([]);
        await page.getByRole("button", { name: panel, exact: true }).click();
      }
    });
  }
}

// The table at 320 px, with normal text and with text at 200%. A tap on a household's own plate makes the plate, and its
// glow, larger. The dish's name under it stays readable in both looks.
test("at 320 px, after a tap on its own plate, the dish's name under it is readable in both looks, also with text at 200%", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const page = await (await browser.newContext({ ...STILL, baseURL, viewport: { width: 320, height: 800 } })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...YES, household: "Rowan", dishes: ["rolls"], stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await page.reload();
  await page.locator(".plate.mine").click();
  await expect(page.locator(".plate.mine.picked")).toHaveCount(1);
  for (const text of ["100%", "200%"]) {
    await page.evaluate((text) => (document.documentElement.style.fontSize = text), text);
    expect(await lowContrast(page), `light, text at ${text}`).toEqual([]);
    await page.getByRole("button", { name: "Switch to the dark look" }).click();
    expect(await lowContrast(page), `dark, text at ${text}`).toEqual([]);
    await page.getByRole("button", { name: "Switch to the light look" }).click();
  }
  await page.context().close();
});

for (const key of KEYS) {
  test(`a ${key} invitation is in its colours and has its tab before the page's own code runs`, async ({ browser, baseURL }) => {
    wearing(key);
    const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const cardColour = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--card"));
    const itsCard = await cardColour();
    // With the page's own code kept away, the server's page alone sets the colours and the tab.
    await page.route("**/*.js", (route) => route.abort());
    await page.reload();
    expect(await cardColour()).toBe(itsCard);
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe(occasionOf(key));
    expect(decodeURIComponent(await page.locator('link[rel="icon"]').evaluate((link: HTMLLinkElement) => link.href))).toContain(tabOf(key));
    await page.context().close();
  });
}

const showerOver = async (browser: Browser, baseURL: string | undefined) => {
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?host=${HOST_CODE}`);
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await page.locator(".shower").first().waitFor({ state: "attached" });
  // Read while the shower falls, once the page knows its occasion.
  await page.waitForFunction(() => document.documentElement.dataset.occasion !== undefined);
  const pieces = await page.locator(".shower").evaluateAll((all) =>
    all.map((one) => [getComputedStyle(one).backgroundColor, getComputedStyle(one).borderTopRightRadius]),
  );
  await context.close();
  return { colours: [...new Set(pieces.map(([colour]) => colour))].sort(), corners: [...new Set(pieces.map(([, corner]) => corner))] };
};

test("in Christmas, the shower over the house as the host's page opens is round flakes in Christmas's colours; in Thanksgiving, leaves", async ({ browser, baseURL }) => {
  const shower = () => showerOver(browser, baseURL);
  const leaves = await shower();
  expect(leaves).toEqual({
    colours: ["rgb(138, 46, 22)", "rgb(168, 67, 30)", "rgb(201, 132, 46)", "rgb(217, 164, 65)", "rgb(232, 177, 90)"],
    corners: ["0px"],
  });
  wearing("christmas-santa");
  const flakes = await shower();
  expect(flakes).toEqual({
    colours: ["rgb(184, 31, 41)", "rgb(217, 165, 58)", "rgb(255, 255, 255)", "rgb(47, 107, 58)", "rgb(232, 240, 248)"].sort(),
    corners: ["50%"],
  });
});

for (const key of ONE_KEY_PER_OCCASION.filter((one) => one !== OWN_LOOK)) {
  test(`in ${occasionOf(key)}, the shower over the house is not Thanksgiving's`, async ({ browser, baseURL }) => {
    const leaves = await showerOver(browser, baseURL);
    wearing(key);
    const own = await showerOver(browser, baseURL);
    expect(own.colours.length).toBeGreaterThanOrEqual(3);
    expect(own.colours).not.toEqual(leaves.colours);
  });
}

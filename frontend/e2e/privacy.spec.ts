import { expect, test } from "@playwright/test";
import { GUEST_CODE, HOST_CODE } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { demo, madeUpPhoto, maskPrivate, type Opening, privacyGuard, wherePrivate } from "./narrate";
import { openAsHost } from "./open-host";

// What stops a recording: the page as it is, without the mask, and each thing that must never be in a video.

test.beforeEach(aFreshEvent);

const OPENING = { tldr: "A check of the story tool.", who: "It is for the tests.", how: ["Nobody watches this."] } satisfies Opening;

test("with the mask off, the guard stops at the maker's line and the house photo", async ({ page }) => {
  const seen = privacyGuard(page);
  const photo = page.waitForResponse((response) => response.url().includes("/api/photo"));
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await photo;
  expect(await seen()).toEqual(["a real name", "the house photo"]);
});

test("with the mask on, the guard finds nothing on a guest's page, and the maker's line and photo are gone", async ({ page }) => {
  await maskPrivate(page);
  const seen = privacyGuard(page);
  const photo = page.waitForResponse((response) => response.url().includes("/api/photo"));
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect((await photo).status()).toBe(404);
  await expect(page.locator(".made-by")).toBeHidden();
  expect(await seen()).toEqual([]);
});

test("with the mask on, the guard finds nothing on a page laid out before its stylesheet has come", async ({ page, browserName }) => {
  test.skip(browserName === "chromium", "Chrome's engine runs the page's code only after the stylesheet has come.");
  await maskPrivate(page);
  const seen = privacyGuard(page);
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(/\.css$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/?k=${GUEST_CODE}`, { waitUntil: "commit" });
  await page.locator(".made-by").waitFor({ state: "attached" });
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].some((link) => !link.sheet))).toBe(true);
  expect(await page.locator(".made-by").evaluate((line) => line.checkVisibility({ visibilityProperty: true }))).toBe(false);
  expect(await seen()).toEqual([]);
  release();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await seen()).toEqual([]);
});

test("a stop says where each private thing sits, and never its words", async ({ page }) => {
  await maskPrivate(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await page.getByLabel("Your note").fill("Thanks from the Pergolski family");
  const where = await wherePrivate(page, "A note from Matt.");
  expect(where).toEqual(expect.arrayContaining(["a real name in the caption", "a real name on the screen at p.made-by, hidden"]));
  expect(where.some((place) => place.startsWith("a real name in a field at textarea"))).toBe(true);
  expect(where.join("\n")).not.toMatch(/pergolski|matt\b/i);
});

test("a picture the story made itself is not the house photo: the page gets the story's own bytes, at the address it asks by", async ({ page }) => {
  await maskPrivate(page);
  const seen = privacyGuard(page);
  const made = Buffer.from("a picture the story made");
  await madeUpPhoto(page, "/api/photo?v=built-in", made);
  const photo = page.waitForResponse((response) => response.url().includes("/api/photo"));
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  const answer = await photo;
  expect(answer.status()).toBe(200);
  expect(await page.evaluate(() => fetch("/api/photo?v=built-in").then((got) => got.text()))).toBe(made.toString());
  expect(await seen()).toEqual([]);
});

test("a caption, a field, and a placeholder are read too", async ({ page }) => {
  await maskPrivate(page);
  const seen = privacyGuard(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await seen("A note from Matt.")).toEqual(["a real name"]);
  expect(await seen(`Open ?k=${"another-code"}`)).toEqual(["a link code"]);
  expect(await seen(`The host's code is ${HOST_CODE}.`)).toEqual(["a host code"]);
  expect(await seen(`Open /email/confirm?code=1793000000-${"a".repeat(43)}`)).toEqual(["a confirm code"]);
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await page.getByLabel("Your note").fill("Thanks from the Pergolski family");
  expect(await seen()).toEqual(["a real name"]);
  await page.getByLabel("Your note").fill("");
  await page.getByLabel("Your note").evaluate((field) => field.setAttribute("placeholder", "https://example.test/?host=abc"));
  expect(await seen()).toEqual(["a host code"]);
});

test("each form of a real name, the real town, and a plain street stop a caption; a date and a count do not", async ({ page }) => {
  await maskPrivate(page);
  const seen = privacyGuard(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  for (const name of ["the Pergolskis", "matthewpergolski", "Matthews", "Mathew", "matt"]) expect(await seen(name), name).toEqual(["a real name"]);
  expect(await seen("Supper in Decatur.")).toEqual(["the real town"]);
  const streets = ["Come to 123 Main Street.", "4500 N Oak Ave", "7 Old Mill Road", "123 W 5th St", "N1234 County Road K", "W5678 Birch Trail", "N12W34567 Elm Rd", "123 main street", "88 OAK AVENUE", "9 w 5th st", "1234 Broadway", "45 Town Square"];
  for (const street of streets) expect(await seen(street), street).toEqual(["a street address"]);
  const plains = ["October 3, 2031 at 6 pm", "3 of 8 still open", "2 people, 1 place to sit", "A matter of taste", "2 guests on the road", "5 guests hit the road", "3 ways to help", "12 Guests", "2031 Harvest Supper", "8 Main dishes", "N95 Masks for 2 people", "4 drive in", "3 st", "1 place", "2 on the road", "5 cars share one road", "3 good place settings"];
  for (const plain of plains) expect(await seen(plain), plain).toEqual([]);
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await page.getByLabel("Your note").fill("We live at 12 Elm Court.");
  expect(await seen()).toEqual(["a street address"]);
});

test("the Links panel stops a recording under another name too", async ({ page }) => {
  await maskPrivate(page);
  const seen = privacyGuard(page);
  await openAsHost(page);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await page.locator(".hostpanel").evaluate((panel) => panel.setAttribute("aria-label", "Sending"));
  expect(await seen()).toContain("the Links panel");
});

test("the Links panel stops a recording", async ({ page }) => {
  await maskPrivate(page);
  const seen = privacyGuard(page);
  await openAsHost(page);
  expect(await seen()).toEqual([]);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  expect(await seen()).toContain("the Links panel");
});

demo("in a story, the maker's line stops the next caption", OPENING, async ({ page, say }) => {
  const line = page.locator(".made-by");
  await line.evaluate((shown) => shown.style.removeProperty("visibility"));
  await expect(say("The invitation.")).rejects.toThrow(/privacy guard.*a real name\..* Where: a real name on the screen at p\.made-by\.$/);
  await line.evaluate((hidden) => hidden.style.setProperty("visibility", "hidden", "important"));
  await say("The invitation.");
});

demo(
  "a host's story sees each panel but Links with nothing private, in a made-up town",
  OPENING,
  async ({ page, say }) => {
    await expect(page.getByText("Host mode")).toBeVisible();
    for (const panel of ["Replies", "Menu", "Questions", "Event"]) {
      await page.getByRole("button", { name: panel, exact: true }).click();
      await say(`The ${panel} panel.`);
    }
    await expect(page.locator(".hostpanel")).toContainText("Maple Grove, Anywhere");
    await page.getByRole("button", { name: "Replies", exact: true }).click();
    await expect(page.locator(".hostpanel")).toContainText("Birch");
    await say("The Replies panel again.");
  },
  { as: "host" },
);

demo(
  "a story turns from the host to a guest on one page",
  OPENING,
  async ({ page, say, asGuest }) => {
    await expect(page.getByText("Host mode")).toBeVisible();
    await say("The host.");
    await asGuest();
    await expect(page.getByText("Host mode")).toHaveCount(0);
    await expect(page.getByText("Can you make it?")).toBeVisible();
    await say("A guest.");
  },
  { as: "host" },
);

demo("in a story, a caption that would cover the page stops the story", OPENING, async ({ say }) => {
  await expect(say("A very long caption. ".repeat(6))).rejects.toThrow(/at most 110 characters/);
});

test("an opening's words pass the same guard as a caption", () => {
  const story = async () => {};
  expect(() => demo("x", { ...OPENING, tldr: "Matt can hide a dish." }, story)).toThrow(/privacy guard.*a real name/);
  expect(() => demo("x", { ...OPENING, who: "It is for people in Decatur." }, story)).toThrow(/privacy guard.*the real town/);
  expect(() => demo("x", { ...OPENING, how: ["Dinner is at 12 Elm Street."] }, story)).toThrow(/privacy guard.*a street address/);
  expect(() => demo("x", { ...OPENING, how: ["Open it with ?k=abc."] }, story)).toThrow(/privacy guard.*a link code/);
});

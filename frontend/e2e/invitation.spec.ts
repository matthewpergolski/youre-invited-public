import { expect, test } from "@playwright/test";
import { COUNTS, GUEST_CODE } from "../playwright.config";
import { aFreshEvent } from "./fresh";

const LOCKED = "This invitation opens from its link. Open the host's message and tap the link again. If it still does not open, ask the host for yours.";
// A link whose code opens no invitation (spec 2026-11-24-hide-and-delete, item 8).
const OPENS_NOTHING = "This link does not open an invitation now. It may be closed, or part of the link may be missing. Open the link from the host's message again, or ask the host for yours.";
const CARD = ["You're invited", "Harvest Supper", "Friday, October 3, 2031, at 6 pm Central", "At the Alder home in Maple Grove.", "Kindly reply by September 20."];

test.beforeEach(aFreshEvent);

test("without the link, the page is locked and the data is refused", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(403);
  await expect(page.locator("body")).toHaveText(LOCKED);
  const data = await page.request.get("/api/invite");
  expect([data.status(), await data.json()]).toEqual([403, { error: "This invitation opens from its link." }]);
});

test("a wrong code is locked too, in the words of a link that opens nothing", async ({ page }) => {
  const response = await page.goto(`/?k=${GUEST_CODE}x`);
  expect(response?.status()).toBe(403);
  await expect(page.locator("body")).toHaveText(OPENS_NOTHING);
});

test("the guest link shows the event's card, with no code left in the address", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(new URL(page.url()).search).toBe("");
  // The event's own lines. Beside the date is the card's small label of the days to go, and beside the day to
  // reply by the days left to reply (look.spec.ts tests both).
  const lines = await page.locator(".card header > *:not(.rule)").evaluateAll((all) =>
    all.map((one) => {
      const copy = one.cloneNode(true) as HTMLElement;
      for (const own of copy.querySelectorAll(".countdown, .reply-days, .look-button")) own.remove();
      return (copy.textContent ?? "").trim();
    }),
  );
  expect(lines).toEqual(CARD);
  // The card keeps a gutter. The rest of its fit is layout.spec.ts.
  const fit = await page.evaluate(() => {
    const card = document.querySelector(".card")?.getBoundingClientRect();
    return { left: card?.left ?? 0, right: window.innerWidth - (card?.right ?? 0) };
  });
  expect(fit.left).toBeGreaterThanOrEqual(15);
  expect(fit.right).toBeGreaterThanOrEqual(15);
  expect(errors).toEqual([]);
});

test("a later visit from the same browser opens without the link", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
});

test("the app's code is reachable without the link, and holds nothing of the event", async ({ page, playwright }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const all = await page.evaluate(() => [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[rel=stylesheet]")].map((el) => ("src" in el ? el.src : el.href)));
  // The app's own files. The one file from another address is the counting tool's script, which a guest's page adds.
  const files = all.filter((file) => new URL(file).origin === new URL(page.url()).origin);
  expect(files.length).toBeGreaterThanOrEqual(2);
  expect(all.filter((file) => !files.includes(file))).toEqual([`${COUNTS}/script.js`]);
  // A stranger: no cookie at all.
  const stranger = await playwright.request.newContext();
  for (const file of files) {
    const got = await stranger.get(file);
    expect(got.status(), file).toBe(200);
    const text = await got.text();
    for (const word of ["Harvest Supper", "Alder", "Maple Grove", GUEST_CODE]) expect(text.includes(word), `${word} in ${file}`).toBe(false);
  }
  await stranger.dispose();
});

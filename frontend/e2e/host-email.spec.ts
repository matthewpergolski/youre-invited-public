import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { confirmLink, taken } from "./mail-folder";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";

// The reply email for the host of one invitation. The mail server is a stand-in folder: nothing is sent to anyone,
// and every address here is made up. A test compares a link as a yes or no, so that a failure prints no code.

const AUNT = "aunt@family.example";
const UNCLE = "uncle@family.example";
const AN_HOUR_LATER = "A confirm email went out recently. Try again in an hour.";

test.beforeEach(aFreshEvent);

async function aBrowser(browser: Browser, baseURL: string | undefined): Promise<Page> {
  return (await browser.newContext({ ...STILL, baseURL })).newPage();
}

// The admin shares Harvest Supper's host link; the host opens it in a browser of their own, at Replies.
async function theHost(admin: Page, browser: Browser, baseURL: string | undefined): Promise<Page> {
  await openAsHost(admin);
  const shared = await admin.request.post("/api/host/host-link", { data: { id: 1 }, headers: await hostHeaders(admin) });
  const host = await aBrowser(browser, baseURL);
  await host.goto((await shared.json()).link);
  await expect(host.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  return host;
}

async function save(host: Page, address: string) {
  await host.getByLabel("Your email address").fill(address);
  await host.getByRole("button", { name: "Send the confirm email" }).click();
  await expect(host.locator(".host-email .email-note")).toHaveText("The confirm email went. Open it, and press Confirm.");
}

// One confirm email an hour: the test moves Harvest Supper's last confirm emails an hour back, as if the hour went by.
function anHourPasses() {
  const back = "array_to_string(array(select (moment::bigint - 3600)::text from unnest(string_to_array(reply_to_asked, ' ')) moment), ' ')";
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set reply_to_asked = ${back} where id = 1`], {
    env: onThisMachine(),
    stdio: "pipe",
  });
}

// The owner of the address opens the confirm email's link in a browser that has no cookie of this site.
async function confirm(browser: Browser, baseURL: string | undefined, to: string): Promise<Page> {
  const owner = await aBrowser(browser, baseURL);
  await owner.goto(confirmLink(to));
  await expect(owner.getByRole("status")).toHaveText(`Send the replies to Harvest Supper to ${to[0]}•••@family.example?`);
  await owner.getByRole("button", { name: "Yes, send them here" }).click();
  await expect(owner.getByRole("status")).toHaveText("Replies to Harvest Supper now come to you.");
  await expect(owner.getByRole("button", { name: "Stop these emails" })).toBeVisible();
  await expect(owner.getByRole("button", { name: "No, this was not me" })).toHaveCount(0);
  expect(await owner.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), "the page fits the screen").toBe(false);
  return owner;
}

async function aGuestReplies(browser: Browser, baseURL: string | undefined, household: string) {
  const guest = await aBrowser(browser, baseURL);
  await guest.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await guest.request.get("/api/invite")).json();
  const reply = { coming: true, household, headcount: 2, names: "Karl and Ute", dishes: ["drinks"], stamp };
  expect((await guest.request.post("/api/reply", { data: reply, headers: await guestHeaders(guest) })).status()).toBe(200);
  await guest.context().close();
}

const subjectsTo = (to: string) => taken().filter((email) => email.to === to).map((email) => email.subject);

test("the host sets an address, its owner confirms it, a reply comes there; a change and a stop tell the old one", async ({ page, browser, baseURL }) => {
  const host = await theHost(page, browser, baseURL);
  const part = host.getByRole("group", { name: "Email me when a family replies" });
  await expect(part).toBeVisible();
  await expect(host.getByRole("checkbox", { name: "Email me when a family replies" })).toHaveCount(0);

  // Set: one confirm email goes, and nothing else until it is confirmed.
  await save(host, AUNT);
  await expect(part).toContainText("A confirm email went to a•••@family.example.");
  await expect(part).not.toContainText(AUNT);
  expect(subjectsTo(AUNT)).toEqual(["[local] Confirm that reply emails come here"]);
  await aGuestReplies(browser, baseURL, "Birch");
  expect(subjectsTo(AUNT).length).toBe(1);

  // Confirm, then a reply comes to the address.
  await confirm(browser, baseURL, AUNT);
  await host.reload();
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(part).toContainText("Each reply comes to a•••@family.example.");
  await aGuestReplies(browser, baseURL, "Cedar");
  expect(subjectsTo(AUNT).at(-1)).toBe("[local] Harvest Supper: a new reply, coming (2)");
  expect(taken().find((email) => email.to === AUNT && email.subject.includes("new reply"))?.text).toContain("Name: Cedar");

  // The admin sees it in Links, masked.
  await page.reload();
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await expect(page.getByText("Each reply also goes to this invitation's host, at a•••@family.example.")).toBeVisible();
  // A new host link keeps the address: its question says so, beside a way to stop it.
  await page.getByRole("button", { name: "Make a new host link" }).click();
  const question = page.getByRole("group", { name: /^Make a new host link\?/ });
  await expect(question.getByText("Replies to this invitation also go to a•••@family.example.")).toBeVisible();
  await expect(question.getByRole("button", { name: "Stop the host's emails" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), "Links fits the screen").toBe(false);
  await question.getByRole("button", { name: "Keep the old link" }).click();

  // Change: within the hour of the last confirm email it is refused, and nothing is sent.
  await part.getByRole("button", { name: "Change the address" }).click();
  await host.getByLabel("Your email address").fill(UNCLE);
  await host.getByRole("button", { name: "Send the confirm email" }).click();
  await expect(host.locator(".host-email .email-note")).toHaveText(AN_HOUR_LATER);
  expect(subjectsTo(UNCLE)).toEqual([]);
  // An hour later, the new address gets a confirm email, and the old one a line.
  anHourPasses();
  await save(host, UNCLE);
  expect(subjectsTo(AUNT).at(-1)).toBe("[local] Replies to Harvest Supper no longer come here.");
  expect(subjectsTo(UNCLE)).toEqual(["[local] Confirm that reply emails come here"]);
  await confirm(browser, baseURL, UNCLE);

  // The admin stops it from Links: the address is told, and the host sees the box again.
  await page.reload();
  await page.getByRole("button", { name: "Links", exact: true }).click();
  await page.getByRole("button", { name: "Stop the host's emails" }).click();
  await expect(page.getByText("The host's emails are stopped. That address gets no more.")).toBeVisible();
  expect(subjectsTo(UNCLE).at(-1)).toBe("[local] Replies to Harvest Supper no longer come here.");
  await host.reload();
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(host.getByLabel("Your email address")).toBeVisible();
  const before = taken().length;
  await aGuestReplies(browser, baseURL, "Maple");
  expect(taken().length).toBe(before);
  expect(await host.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), "host mode fits the screen").toBe(false);
});

test("the host stops the emails from Replies, and the owner can stop them from the confirm page", async ({ page, browser, baseURL }) => {
  const host = await theHost(page, browser, baseURL);
  await save(host, AUNT);
  const owner = await confirm(browser, baseURL, AUNT);
  await owner.getByRole("button", { name: "Stop these emails" }).click();
  await expect(owner.getByRole("status")).toHaveText("Done. Nothing more about Harvest Supper comes to this address.");
  await host.reload();
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  // A stop does not start the limit again: the next confirm email waits for the hour.
  await host.getByLabel("Your email address").fill(AUNT);
  await host.getByRole("button", { name: "Send the confirm email" }).click();
  await expect(host.locator(".host-email .email-note")).toHaveText(AN_HOUR_LATER);
  anHourPasses();
  await save(host, AUNT);
  const used = confirmLink(AUNT);
  await confirm(browser, baseURL, AUNT);
  await host.reload();
  await host.getByRole("button", { name: "Replies", exact: true }).click();
  await host.getByRole("button", { name: "Stop the emails" }).click();
  await expect(host.locator(".host-email .email-note")).toHaveText("No more emails go to that address.");
  expect(subjectsTo(AUNT).at(-1)).toBe("[local] Replies to Harvest Supper no longer come here.");
  // A used link confirms nothing again.
  await owner.goto(used);
  await expect(owner.getByRole("status")).toHaveText("This link does not work.");
});

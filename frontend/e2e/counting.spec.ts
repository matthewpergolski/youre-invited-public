import { expect, type Page, test } from "@playwright/test";
import { COUNTS, GUEST_CODE, NUMBERS, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";

// Counting visits. Umami is a stand-in here: the test answers for its address, gives the page a script that
// sends what Umami's would (a page view when it loads, then each count), and keeps every request made to it.
// Nothing leaves this machine.

test.beforeEach(aFreshEvent);

const SCRIPT = `
  const site = document.currentScript.dataset.websiteId;
  const noSearch = document.currentScript.dataset.excludeSearch;
  window.umami = { track: (name, data) => navigator.sendBeacon("${COUNTS}/api/send", JSON.stringify({ name, data, url: location.href })) };
  navigator.sendBeacon("${COUNTS}/api/send", JSON.stringify({ name: "(page view)", url: location.href, site, noSearch }));
`;
type Sent = { name: string; data?: Record<string, string>; url: string; site?: string; noSearch?: string };

// Stand in for the counting tool on this page. `blocked`: as an ad blocker does it. Gives every request to it.
async function standIn(page: Page, { blocked = false } = {}) {
  const requests: { address: string; body: string; headers: string }[] = [];
  await page.route(`${COUNTS}/**`, async (route) => {
    const request = route.request();
    requests.push({ address: request.url(), body: request.postData() ?? "", headers: JSON.stringify(await request.allHeaders()) });
    if (blocked) return route.abort();
    if (request.url() === `${COUNTS}/script.js`) return route.fulfill({ contentType: "text/javascript", body: SCRIPT });
    return route.fulfill({ status: 200, body: "ok", headers: { "Access-Control-Allow-Origin": "*" } });
  });
  const counts = () => requests.filter((one) => one.address.endsWith("/api/send")).map((one) => JSON.parse(one.body) as Sent);
  const named = () => counts().map((one) => (one.data ? `${one.name} ${JSON.stringify(one.data)}` : one.name));
  return { requests, counts, named };
}

test("a guest's visit is counted: the page view, a reply started, a reply sent, a plate, a calendar link; and no count holds the code or what was typed", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const umami = await standIn(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  // The script loads after the code is out of the address, with this site's id, and is told to leave out a query.
  await expect.poll(umami.named).toEqual(["(page view)"]);
  const view = umami.counts()[0];
  expect([new URL(view.url).pathname, new URL(view.url).search, view.site, view.noSearch]).toEqual(["/", "", "made-up-site-id", "true"]);
  await expect(page.locator(`script[src="${COUNTS}/script.js"]`)).toHaveCount(1);

  // The first answer to the first question starts a reply: counted once, whatever is tapped after.
  await page.getByText("Yes", { exact: true }).click();
  await page.getByText("No", { exact: true }).click();
  await page.getByText("Yes", { exact: true }).click();
  await expect.poll(umami.named).toEqual(["(page view)", "reply-started"]);

  await page.getByLabel("Last name").fill("Birchwood");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Karl, Ute and Mina");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="other"])').click();
  await page.getByLabel("What are you bringing?").fill("Glazed ham");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await expect.poll(umami.named).toEqual(["(page view)", "reply-started", 'reply-sent {"answer":"coming"}']);

  // A tap on a plate, and one on a calendar link. The link works as before; here it is kept from leaving the page.
  await page.locator(".plate").first().click();
  const google = page.locator("#calendar-line a", { hasText: "Google" });
  await google.evaluate((link) => link.addEventListener("click", (event) => event.preventDefault()));
  await google.click();
  await expect.poll(umami.named).toEqual(["(page view)", "reply-started", 'reply-sent {"answer":"coming"}', "plate-tapped", 'calendar-tapped {"kind":"google"}']);

  // A changed reply is sent again. A reply is started once for each load of the page.
  await page.getByRole("button", { name: "Change your reply" }).click();
  await page.getByText("No", { exact: true }).click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. We'll miss you this year.");
  await expect.poll(umami.named).toEqual([
    "(page view)",
    "reply-started",
    'reply-sent {"answer":"coming"}',
    "plate-tapped",
    'calendar-tapped {"kind":"google"}',
    'reply-sent {"answer":"not coming"}',
  ]);

  // Nothing that went to the counting tool holds the link's code, a name, a number of people, or a dish: not in
  // an address, not in a body, and not in a header (the page it came from is not named with a query).
  const all = umami.requests.map((one) => `${one.address} ${one.body} ${one.headers}`).join("\n");
  for (const secret of [GUEST_CODE, "k=", "Birchwood", "Karl", "Mina", "Glazed", "ham", "Alder"]) expect(all).not.toContain(secret);
  expect(errors).toEqual([]);
});

test("host mode is never counted, and the Links panel has the link to the numbers", async ({ page }) => {
  const umami = await standIn(page);
  await openAsHost(page);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  const link = page.getByRole("link", { name: "Analytics" });
  await expect(link).toHaveAttribute("href", NUMBERS);
  await expect(link).toHaveAttribute("target", "_blank");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.getByRole("button", { name: "Links", exact: true }).click();
  // A tap on a plate of the host's own table is not counted.
  await page.locator(".plate").first().click();
  // A practice run is the guest's whole visit in host mode, to the thanks, a plate, and a calendar link: not counted.
  await page.getByRole("button", { name: "Practice run" }).click();
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Two of us");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await page.locator(".plate").first().click();
  const google = page.locator("#calendar-line a", { hasText: "Google" });
  await google.evaluate((link) => link.addEventListener("click", (event) => event.preventDefault()));
  await google.click();
  // "View as a family" shows a family its thanks, in host mode: not counted.
  await page.getByRole("button", { name: "Back to the table" }).click();
  await page.getByRole("button", { name: "View as a family" }).click();
  await expect(page.getByText("No family has replied or been invited yet.")).toBeVisible();
  // No script from the counting tool, and no request to it at all.
  await expect(page.locator(`script[src^="${COUNTS}"]`)).toHaveCount(0);
  expect(umami.requests).toEqual([]);
});

test("a blocked script changes nothing a guest sees, and the locked page loads no script", async ({ page, browser, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const umami = await standIn(page, { blocked: true });
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. We'll miss you this year.");
  // The script was asked for once and refused; no count followed, and the page had no error.
  expect(umami.requests.map((one) => one.address)).toEqual([`${COUNTS}/script.js`]);
  expect(errors).toEqual([]);

  // A visit with no link: the locked page, and nothing of the counting tool.
  const stranger = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  const asked = await standIn(stranger);
  const answer = await stranger.goto("/");
  expect(answer?.status()).toBe(403);
  await expect(stranger.locator("script")).toHaveCount(0);
  expect(asked.requests).toEqual([]);
  await stranger.context().close();
});

test("answers that the server refuses are counted too, as answers", async ({ page, browser, baseURL }) => {
  // The host asks one question of its own, which may be passed.
  const host = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await openAsHost(host);
  const headers = await hostHeaders(host);
  const ask = async (words: string) =>
    expect((await host.request.post("/api/host/questions", { data: { change: "add", words, kind: "text", choices: [] }, headers })).status()).toBe(200);
  await ask("What do you drink");
  // A guest replies and passes it, so the thanks asks it again.
  const umami = await standIn(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await page.request.get("/api/invite")).json();
  expect((await page.request.post("/api/reply", { data: { coming: true, household: "Birchwood", headcount: 2, names: "Karl", dishes: ["salad"], stamp }, headers: await guestHeaders(page) })).status()).toBe(200);
  await page.reload();
  const card = page.locator(".answers-card");
  await expect(card.getByRole("heading")).toHaveText("One more question");
  // The host adds another question while that page is open: the page's questions are old now.
  await ask("Will you stay over?");
  await card.getByRole("textbox").fill("Mulled cider");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveCount(1);
  await expect.poll(() => umami.named().filter((name) => name.startsWith("reply-not-saved"))).toEqual(['reply-not-saved {"status":"409","what":"answers"}']);
  const all = umami.requests.map((one) => `${one.address} ${one.body} ${one.headers}`).join("\n");
  for (const secret of ["Birchwood", "Mulled", "cider", "drink"]) expect(all).not.toContain(secret);
  await host.context().close();
});

test("a reply that is refused, and one that gets no answer, are counted by the kind of answer alone", async ({ page, browser, baseURL }) => {
  const umami = await standIn(page);
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Birchwood");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Karl, Ute and Mina");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="salad"])').click();
  // Meanwhile another household, on a phone of its own, takes the salad.
  const other = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await other.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await other.request.get("/api/invite")).json();
  const taken = await other.request.post("/api/reply", { data: { coming: true, household: "Rowan", headcount: 2, names: "Tom and Ann", dishes: ["salad"], stamp }, headers: await guestHeaders(other) });
  expect(taken.status()).toBe(200);
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator(".error")).toContainText("Salad is already taken");
  await expect.poll(umami.named).toEqual(["(page view)", "reply-started", 'reply-not-saved {"status":"409","what":"reply"}']);

  // The site does not answer at all: counted too, as no answer.
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.route("**/api/reply", (route) => route.abort());
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(umami.named).toEqual([
    "(page view)",
    "reply-started",
    'reply-not-saved {"status":"409","what":"reply"}',
    'reply-not-saved {"status":"0","what":"reply"}',
  ]);
  // No count holds the code, a name, a dish, or the server's words.
  const all = umami.requests.map((one) => `${one.address} ${one.body} ${one.headers}`).join("\n");
  for (const secret of [GUEST_CODE, "k=", "Birchwood", "Karl", "Mina", "Rowan", "Salad", "salad", "already taken"]) expect(all).not.toContain(secret);
  await other.context().close();
});

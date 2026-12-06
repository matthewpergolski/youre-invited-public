import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE, STILL } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost, openList } from "./open-host";
import { pickLook } from "./pick-look";
import { nameOf, occasionOf, tabOf } from "./themes";

// Several invitations on one site: the list, a new one from a copy or a checklist, and the one thing that must never
// happen: a tab that shows one invitation writing to another. Real tabs of one browser share the selection's cookie.

test.beforeEach(aFreshEvent);

const eventPanel = (page: Page) => page.getByRole("region", { name: "Event" }).or(page.locator('section[aria-label="Event"]'));
const panelButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
// This invitation's guest link: its card shows it masked, and keeps it whole as its value.
const guestLinkHere = (page: Page) => page.getByRole("group", { name: /^This invitation/ }).getByRole("group", { name: "Guest link" }).locator("data");
const saveLine = (page: Page) => page.getByRole("group", { name: "Your changes" });

async function fillRow(page: Page, row: string, label: string, value: string) {
  const panel = eventPanel(page);
  await panel.getByRole("button", { name: new RegExp(`^${row}( |$)`) }).click();
  const box = panel.getByLabel(label, { exact: true });
  await box.fill(value);
  await box.blur();
  await expect(panel.getByRole("alert")).toHaveCount(0);
}

async function startEditing(page: Page) {
  await panelButton(page, "Event").click();
  await eventPanel(page).getByRole("button", { name: "Edit" }).click();
}

async function aCopyNamed(page: Page, name: string) {
  await openList(page);
  await page.getByRole("button", { name: "+ New invitation" }).click();
  await page.getByRole("button", { name: "Copy Harvest Supper" }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
  await startEditing(page);
  await fillRow(page, "Name", "Name", name);
  await eventPanel(page).getByRole("button", { name: "Done" }).click();
  await saveLine(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".host-title")).toHaveText(`Host mode · ${name}`);
}

async function shareable(page: Page): Promise<string> {
  await panelButton(page, "Links").click();
  await page.getByRole("button", { name: "Use these dates" }).click();
  const link = guestLinkHere(page);
  await expect(link).toBeVisible();
  const value = (await link.getAttribute("value")) ?? "";
  await panelButton(page, "Links").click();
  return value;
}

async function aGuestReplies(browser: Browser, baseURL: string | undefined, link: string, household: string) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await page.goto(link);
  const { stamp, dishes } = await (await page.request.get("/api/invite")).json();
  const open = dishes.find((dish: { host: boolean; key: string }) => !dish.host && dish.key !== "other").key;
  const sent = await page.request.post("/api/reply", { data: { coming: true, household, headcount: 2, names: "Karl", dishes: [open], stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await context.close();
}

// What one invitation holds, read from a browser of its own so that this reading moves no selection in the tabs.
async function holds(browser: Browser, baseURL: string | undefined, name: string) {
  const context = await browser.newContext({ ...STILL, baseURL });
  const page = await context.newPage();
  await openAsHost(page, new RegExp(`^${name}`));
  const host = await (await page.request.get("/api/host")).json();
  await context.close();
  return { replied: host.totals.replied, name: host.event.name, place: host.event.place_line };
}

test("a new invitation from a theme's checklist: leave a dish out, fill it in, and its guest link opens", async ({ page, browser, baseURL }) => {
  await openList(page);
  await page.getByRole("button", { name: "+ New invitation" }).click();
  const start = page.getByRole("button", { name: "Start with the Christmas menu" });
  await start.click();
  const list = page.getByRole("group", { name: "The Christmas menu" });
  await expect(list.locator("legend")).toBeFocused();
  await expect(list.getByRole("checkbox")).toHaveCount(8);
  await expect(list.getByRole("checkbox", { name: "Ham (you bring it)" })).toBeChecked();
  await expect(page.getByRole("status")).toHaveText("8 of 8 dishes kept");
  // One column, and a whole row answers a tap.
  const rows = await list.locator("label").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().left)));
  expect(new Set(rows).size).toBe(1);
  const row = (await list.locator("label").first().boundingBox()) as { width: number; height: number };
  expect(row.height).toBeGreaterThanOrEqual(44);
  expect(row.width).toBeGreaterThan(((await list.boundingBox()) as { width: number }).width * 0.95);
  // Back returns the focus to the button that opened the list; nothing was made.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(start).toBeFocused();
  await start.click();
  await list.getByRole("checkbox", { name: /^Eggnog/ }).click();
  await expect(page.getByRole("status")).toHaveText("7 of 8 dishes kept");
  await page.getByRole("button", { name: "Start with 7 dishes" }).click();

  await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
  await panelButton(page, "Menu").click();
  await expect(page.locator(".menu-dish", { hasText: "Ham" })).toBeVisible();
  await expect(page.locator(".menu-dish", { hasText: "Eggnog" })).toHaveCount(0);
  await panelButton(page, "Links").click();
  await expect(page.getByText("Set the name and dates before you share this link.")).toBeVisible();
  await expect(guestLinkHere(page)).toHaveCount(0);

  // Each box goes into the draft by itself, whichever comes first, and Save takes them all.
  await startEditing(page);
  await fillRow(page, "Where", "Where", "At the Alder home in Maple Grove.");
  await fillRow(page, "Name", "Name", "Christmas Eve");
  await fillRow(page, "Host", "Host", "Ann Alder");
  await fillRow(page, "Host's family name", "Host's family name", "Alder");
  await eventPanel(page).getByRole("button", { name: /^When / }).click();
  const day = eventPanel(page).getByLabel("Day", { exact: true });
  const later = new Date(`${await day.inputValue()}T12:00:00Z`);
  later.setUTCDate(later.getUTCDate() + 2);
  await day.fill(later.toISOString().slice(0, 10));
  await day.blur();
  await expect(eventPanel(page).getByRole("alert")).toHaveCount(0);
  await eventPanel(page).getByRole("button", { name: "Done" }).click();
  await saveLine(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");

  await panelButton(page, "Links").click();
  const link = (await guestLinkHere(page).getAttribute("value")) ?? "";
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Christmas Eve");
  await guest.context().close();
});

test("Use these dates opens the link once the name is saved, and not before", async ({ page, browser, baseURL }) => {
  await openList(page);
  await page.getByRole("button", { name: "+ New invitation" }).click();
  await page.getByRole("button", { name: "Copy Harvest Supper" }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
  await panelButton(page, "Links").click();
  await page.getByRole("button", { name: "Use these dates" }).click();
  await expect(page.getByText("Set the name before you share this link.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use these dates" })).toHaveCount(0);
  await expect(guestLinkHere(page)).toHaveCount(0);
  await startEditing(page);
  await fillRow(page, "Name", "Name", "Christmas Eve");
  await eventPanel(page).getByRole("button", { name: "Done" }).click();
  await saveLine(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");
  await panelButton(page, "Links").click();
  const link = (await guestLinkHere(page).getAttribute("value")) ?? "";
  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Christmas Eve");
  await guest.context().close();
});

test("a tab that another tab moved the selection under writes nothing, says so, and gets its draft back", async ({ page, context, browser, baseURL }) => {
  await aCopyNamed(page, "Christmas Eve");
  const link = await shareable(page);
  await aGuestReplies(browser, baseURL, link, "Birch");
  await aGuestReplies(browser, baseURL, `/?k=${GUEST_CODE}`, "Birch");
  await page.reload();

  // Tab A has a draft of Christmas Eve, and its Replies open.
  await startEditing(page);
  await fillRow(page, "Where", "Where", "At the Birch barn.");
  await eventPanel(page).getByRole("button", { name: "Done" }).click();
  await panelButton(page, "Replies").click();
  await page.getByRole("button", { name: /^Birch/ }).click();

  // Tab B opens Harvest Supper from the list, in the same browser.
  const tabB = await context.newPage();
  await openAsHost(tabB);

  const stale = "This tab was showing Christmas Eve, but another tab opened a different invitation. Nothing was saved. Tap Your invitations and choose Christmas Eve again.";
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete the Birch reply" }).click();
  await expect(page.getByRole("alert").filter({ hasText: stale })).toBeVisible();
  await saveLine(page).getByRole("button", { name: "Save changes" }).click();
  await expect(saveLine(page).getByRole("alert")).toHaveText(stale);
  // The panels did not swap, and the bar still names what this tab shows.
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");
  await expect(page.getByRole("button", { name: "Delete the Birch reply" })).toBeVisible();

  expect(await holds(browser, baseURL, "Harvest Supper")).toEqual({ replied: 1, name: "Harvest Supper", place: "At the Alder home in Maple Grove." });
  expect(await holds(browser, baseURL, "Christmas Eve")).toEqual({ replied: 1, name: "Christmas Eve", place: "At the Alder home in Maple Grove." });

  // The way back: the list, then the same invitation. The page loads again, with the draft.
  await page.locator(".way-back").getByRole("button", { name: "Your invitations" }).click();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await page.getByRole("button", { name: /^Christmas Eve/ }).click();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Christmas Eve");
  await expect(saveLine(page)).toContainText("Your unsaved changes are back.");
  await saveLine(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
  expect(await holds(browser, baseURL, "Christmas Eve")).toEqual({ replied: 1, name: "Christmas Eve", place: "At the Birch barn." });
  expect((await holds(browser, baseURL, "Harvest Supper")).place).toBe("At the Alder home in Maple Grove.");
  // Tab B now shows what is no longer selected, and is refused in its turn.
  await panelButton(tabB, "Replies").click();
  tabB.once("dialog", (dialog) => dialog.accept());
  await tabB.getByRole("button", { name: /^Birch/ }).click();
  await tabB.getByRole("button", { name: "Delete the Birch reply" }).click();
  await expect(tabB.getByRole("alert").filter({ hasText: "This tab was showing Harvest Supper" })).toBeVisible();
  expect((await holds(browser, baseURL, "Harvest Supper")).replied).toBe(1);
});

test("a Save that waits for a change while another tab switches writes to neither invitation", async ({ page, context, browser, baseURL }) => {
  await aCopyNamed(page, "Christmas Eve");
  await startEditing(page);
  await fillRow(page, "Name", "Name", "Christmas Night");
  await eventPanel(page).getByRole("button", { name: /^Where / }).click();
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/api/host/event/try", async (route) => {
    await held;
    await route.continue();
  });
  await eventPanel(page).getByLabel("Where", { exact: true }).fill("At the Birch barn.");
  await eventPanel(page).getByLabel("Where", { exact: true }).blur();
  await panelButton(page, "Links").click();
  await saveLine(page).getByRole("button", { name: "Save changes" }).click();

  const tabB = await context.newPage();
  await openAsHost(tabB);
  letGo();
  await expect(saveLine(page).getByRole("alert")).toContainText("Nothing was saved.");
  expect(await holds(browser, baseURL, "Harvest Supper")).toEqual({ replied: 0, name: "Harvest Supper", place: "At the Alder home in Maple Grove." });
  expect(await holds(browser, baseURL, "Christmas Eve")).toEqual({ replied: 0, name: "Christmas Eve", place: "At the Alder home in Maple Grove." });
});

test("the host link always opens on the list, and a selection ends with it", async ({ page }) => {
  await openAsHost(page);
  expect((await page.request.get("/api/host")).status()).toBe(200);
  await openList(page);
  expect((await page.request.get("/api/host")).status()).toBe(403);
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeVisible();
});

test("this site's admin link can be copied and has no Open; the other site's links, folded, still open", async ({ page }) => {
  await openAsHost(page);
  await panelButton(page, "Links").click();
  await expect(page.getByRole("button", { name: "Copy link: this site's admin link" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open this site's admin link" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open the other site's admin link" })).toBeHidden();
  await page.getByText("The other site: prod").click();
  await expect(page.getByRole("link", { name: "Open the other site's admin link" })).toBeVisible();
});

test("the picture is behind the card right after a tap on a row", async ({ page }) => {
  const asked: number[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname === "/api/photo") asked.push(response.status());
  });
  await openList(page);
  // An answer of 403 for this address would be kept by Safari's engine: the picture would stay blank after the tap.
  expect(asked).toEqual([]);
  const photo = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/photo");
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  expect((await photo).status()).toBe(200);
  await expect(page.locator(".host-title")).toBeVisible();
  expect(await page.locator(".bg").evaluate((scene) => getComputedStyle(scene).backgroundImage)).toContain("/api/photo");
  expect(asked.every((status) => status === 200)).toBe(true);
});

test("two rows with no name yet are told apart, are not shared yet, and cannot be copied", async ({ page }) => {
  for (let number = 0; number < 2; number += 1) {
    await openList(page);
    await page.getByRole("button", { name: "+ New invitation" }).click();
    await page.getByRole("button", { name: "Copy Harvest Supper" }).click();
    await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
  }
  await openList(page);
  await expect(page.getByRole("button", { name: /^New invitation 1 .*Not shared yet/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^New invitation 2 .*Not shared yet/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Harvest Supper .*Open/ })).toBeVisible();
  await page.getByRole("button", { name: "+ New invitation" }).click();
  await expect(page.getByRole("button", { name: /^Copy/ })).toHaveText(["Copy Harvest Supper"]);
});

for (const look of ["light", "dark"] as const) {
  test(`the list and the checklist can be read in the ${look} look`, async ({ browser, baseURL, viewport }) => {
    const context = await browser.newContext({ ...STILL, baseURL, viewport });
    await context.addInitScript((chosen) => localStorage.setItem("look", chosen), look);
    const page = await context.newPage();
    await openList(page);
    await page.getByRole("button", { name: "+ New invitation" }).click();
    expect(await lowContrast(page)).toEqual([]);
    await page.getByRole("button", { name: "Start with the Christmas menu" }).click();
    await expect(page.getByRole("group", { name: "The Christmas menu" })).toBeVisible();
    expect(await lowContrast(page)).toEqual([]);
    await context.close();
  });
}

// One colour, as the host's own picture behind the card.
async function keepPictureOf(page: Page, colour: string) {
  const headers = await hostHeaders(page);
  const status = await page.evaluate(
    async ({ colour, headers }) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 400, height: 400 });
      const paint = canvas.getContext("2d") as CanvasRenderingContext2D;
      paint.fillStyle = colour;
      paint.fillRect(0, 0, 400, 400);
      const picture = await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob as Blob), "image/jpeg"));
      const form = new FormData();
      form.append("picture", picture, "picture.jpg");
      return (await fetch("/api/host/picture", { method: "POST", body: form, headers })).status;
    },
    { colour, headers },
  );
  expect(status).toBe(200);
}

// What the top left corner of the window shows, the picture being all one colour there: more red, or more blue.
async function cornerIs(page: Page): Promise<"red" | "blue"> {
  const shot = (await page.screenshot({ clip: { x: 0, y: 0, width: 4, height: 4 } })).toString("base64");
  const [red, , blue] = await page.evaluate(async (png) => {
    const image = Object.assign(new Image(), { src: `data:image/png;base64,${png}` });
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: 4, height: 4 });
    const paint = canvas.getContext("2d") as CanvasRenderingContext2D;
    paint.drawImage(image, 0, 0);
    return [...paint.getImageData(1, 1, 1, 1).data];
  }, shot);
  return red > blue ? "red" : "blue";
}

test("two invitations with their own pictures, opened by one guest's browser: each card has its own picture behind it", async ({ page, browser, baseURL }) => {
  await aCopyNamed(page, "Winter Tea");
  const winter = await shareable(page);
  await keepPictureOf(page, "#0000ff");
  await openAsHost(page);
  await keepPictureOf(page, "#ff0000");

  const guest = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  const asked: number[] = [];
  guest.on("response", (response) => {
    if (new URL(response.url()).pathname === "/api/photo") asked.push(response.status());
  });
  const opens = async (link: string, name: string, colour: "red" | "blue") => {
    await guest.goto(link);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect.poll(() => cornerIs(guest), { message: `${name}'s picture` }).toBe(colour);
  };
  await opens(`/?k=${GUEST_CODE}`, "Harvest Supper", "red");
  // A guest's first load asks once.
  expect(asked).toEqual([200]);
  await opens(winter, "Winter Tea", "blue");
  await opens(`/?k=${GUEST_CODE}`, "Harvest Supper", "red");
  await guest.context().close();
});

test("a family that replies to two invitations on one phone keeps both replies, and a name in any alphabet is carried", async ({ page, browser, baseURL }) => {
  await aCopyNamed(page, "Winter Tea");
  const winter = await shareable(page);
  const phone = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  const replies = async (link: string, name: string, headcount: number) => {
    await phone.goto(link);
    await expect(phone.getByRole("heading", { level: 1 })).toHaveText(name);
    const { stamp, dishes } = await (await phone.request.get("/api/invite")).json();
    const open = dishes.find((dish: { host: boolean; key: string }) => !dish.host && dish.key !== "other").key;
    const sent = await phone.request.post("/api/reply", {
      data: { coming: true, household: "Łukasz 龍", headcount, names: "Karl", dishes: [open], stamp },
      headers: await guestHeaders(phone),
    });
    expect(sent.status()).toBe(200);
  };
  await replies(`/?k=${GUEST_CODE}`, "Harvest Supper", 2);
  await replies(winter, "Winter Tea", 4);
  for (const [link, name, headcount] of [[`/?k=${GUEST_CODE}`, "Harvest Supper", 2], [winter, "Winter Tea", 4]] as const) {
    await phone.goto(link);
    await expect(phone.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(phone.getByRole("button", { name: "Change your reply" })).toBeVisible();
    expect((await (await phone.request.get("/api/invite")).json()).reply.headcount).toBe(headcount);
  }
  await phone.context().close();
});

test("a page load during which another tab moves the selection shows one invitation in the card, the bar, and the panels", async ({ page, context }) => {
  await aCopyNamed(page, "Winter Tea");
  await openList(page);
  let letGo = () => {};
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  let first = true;
  await page.route("**/api/host", async (route) => {
    if (first) {
      first = false;
      await held;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");

  const tabB = await context.newPage();
  await openAsHost(tabB, /^Winter Tea/);
  letGo();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Winter Tea");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await page.getByRole("button", { name: "Event", exact: true }).click();
  await expect(eventPanel(page)).toContainText("Winter Tea");
});

test("the way back to the list is large enough to tap, a page load starts at its title, and Save on a draft says guests cannot see it", async ({ page }) => {
  await aCopyNamed(page, "Winter Tea");
  await expect(page.getByText("Saved. Guests cannot see this invitation yet. Links says what it still needs before you can share it.")).toBeVisible();
  await page.reload();
  await expect(page.locator(".host-title")).toBeFocused();
  const back = (await page.locator(".way-back button").boundingBox()) as { height: number };
  expect(back.height).toBeGreaterThanOrEqual(44);
  await page.locator(".way-back button").click();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeFocused();
  await page.getByRole("button", { name: "+ New invitation" }).click();
  await expect(page.locator(".invitation-new .links-title")).toBeFocused();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "+ New invitation" })).toBeFocused();
});

// Every row a guest's page can write, by the invitation it belongs to.
function whatIsKept(): string {
  const read = `select 'reply', e.name, r.household, r.coming, r.headcount from events_reply r join events_event e on e.id = r.event_id
    union all select 'note', e.name, n.body, null, null from events_feedback n join events_event e on e.id = n.event_id
    union all select 'answer', e.name, a.value, null, null from events_answer a join events_reply r on r.id = a.reply_id join events_event e on e.id = r.event_id
    order by 1, 2`;
  return execFileSync("psql", ["--quiet", "--tuples-only", "--no-align", DATABASE, "--command", read], { env: onThisMachine(), encoding: "utf8" }).trim();
}

test("a family with two links in one browser: the tab that still shows the first invitation writes to neither, and says to open that link again", async ({ page, browser, baseURL, viewport }) => {
  const elsewhere = (name: string) => `This page shows ${name}, but another invitation was opened in this browser after it. Nothing was changed. Open your link to ${name}, then try again.`;
  const says = (tab: Page, where: string, name: string) => expect(tab.getByRole("alert").and(tab.locator(where))).toHaveText(elsewhere(name));
  const repliesYes = async (tab: Page, headcount: number) => {
    await tab.getByText("Yes", { exact: true }).click();
    await tab.getByLabel("Last name").fill("Birch");
    await tab.getByRole("button", { name: "Next" }).click();
    await tab.getByLabel("How many people, including you?").fill(String(headcount));
    await tab.getByRole("button", { name: "Next" }).click();
    await tab.getByLabel("Who's coming?").fill("Karl");
    await tab.getByRole("button", { name: "Next" }).click();
    await tab.locator('#dishes label:has(input[value="salad"])').click();
    await tab.getByRole("button", { name: "Skip" }).click();
    await tab.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(tab.getByRole("heading", { name: "Thank you" })).toBeVisible();
  };
  const changesToNo = async (tab: Page) => {
    await tab.getByRole("button", { name: "Change your reply" }).click();
    await tab.getByText("No", { exact: true }).first().click();
    const answered = tab.waitForResponse("**/api/reply");
    await tab.getByRole("button", { name: "Reply", exact: true }).click();
    return (await answered).status();
  };

  // Each asks one more question, so that a tab has answers to send. A copy keeps it: the two marks of the questions are one.
  await openAsHost(page);
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "+ Add a question" }).click();
  await page.locator(".menu-controls").getByLabel("A new question").fill("Will you stay over?");
  await page.locator(".menu-controls").getByLabel("A new question").press("Enter");
  await expect(page.getByText("Will you stay over?")).toBeVisible();
  await aCopyNamed(page, "Winter Tea");
  const winterLink = await shareable(page);

  const family = await browser.newContext({ ...STILL, baseURL, viewport });
  const harvest = await family.newPage();
  await harvest.goto(`/?k=${GUEST_CODE}`);
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await repliesYes(harvest, 2);

  const winter = await family.newPage();
  await winter.goto(winterLink);
  await expect(winter.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await repliesYes(winter, 5);
  const before = whatIsKept();
  expect(before).toBe("reply|Harvest Supper|Birch|t|2\nreply|Winter Tea|Birch|t|5");

  await harvest.bringToFront();
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  const card = harvest.locator(".answers-card");
  await card.getByRole("radiogroup", { name: "Will you stay over?" }).getByText("No").click();
  await card.getByRole("button", { name: "Save" }).click();
  await says(harvest, ".answers-card .step-msg", "Harvest Supper");
  expect(whatIsKept()).toBe(before);

  await harvest.getByRole("button", { name: "Submit feedback" }).click();
  await harvest.getByLabel("Your note").fill("A note from the old tab.");
  await harvest.getByRole("button", { name: "Send", exact: true }).click();
  await says(harvest, ".feedback-alert", "Harvest Supper");
  expect(whatIsKept()).toBe(before);

  // The form keeps what was typed, and a second tap is refused as the first was.
  const refused = await changesToNo(harvest);
  expect(whatIsKept()).toBe(before);
  expect(refused).toBe(409);
  await says(harvest, ".reply-error", "Harvest Supper");
  await harvest.getByRole("button", { name: "Reply", exact: true }).click();
  await says(harvest, ".reply-error", "Harvest Supper");
  await expect(harvest.getByRole("heading", { name: "Thank you" })).toHaveCount(0);
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(whatIsKept()).toBe(before);
  expect(await harvest.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // What the words say to do works: the link opens Harvest Supper, and the change lands there alone.
  await harvest.goto(`/?k=${GUEST_CODE}`);
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await changesToNo(harvest)).toBe(200);
  await expect(harvest.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect(whatIsKept()).toBe("reply|Harvest Supper|Birch|f|0\nreply|Winter Tea|Birch|t|5");

  // Now the other tab is the old one, and it names its own invitation.
  await winter.bringToFront();
  expect(await changesToNo(winter)).toBe(409);
  await says(winter, ".reply-error", "Winter Tea");
  expect(whatIsKept()).toBe("reply|Harvest Supper|Birch|f|0\nreply|Winter Tea|Birch|t|5");
  await family.close();
});

// What a calendar link of a tab gets in that browser: the answer's status, and the name in its entry.
async function entryOf(tab: Page, kind: "Apple" | "Outlook") {
  const answer = await tab.request.get((await tab.locator("#calendar-line a", { hasText: kind }).getAttribute("href")) as string);
  return [answer.status(), (await answer.text()).match(/^SUMMARY:(.*)\r$/m)?.[1] ?? null];
}
const googleNames = async (tab: Page) => new URL((await tab.locator("#calendar-line a", { hasText: "Google" }).getAttribute("href")) as string).searchParams.get("text");

test("a family with two links in one browser: each tab's calendar links name the invitation that tab shows, and never the other", async ({ page, browser, baseURL, viewport }) => {
  await aCopyNamed(page, "Winter Tea");
  const winterLink = await shareable(page);
  const family = await browser.newContext({ ...STILL, baseURL, viewport });
  const comes = async (link: string, name: string) => {
    const tab = await family.newPage();
    await tab.goto(link);
    await expect(tab.getByRole("heading", { level: 1 })).toHaveText(name);
    const { stamp, dishes } = await (await tab.request.get("/api/invite")).json();
    const open = dishes.find((dish: { host: boolean; key: string }) => !dish.host && dish.key !== "other").key;
    const sent = await tab.request.post("/api/reply", { data: { coming: true, household: "Birch", headcount: 2, names: "Karl", dishes: [open], stamp }, headers: await guestHeaders(tab) });
    expect(sent.status()).toBe(200);
    await tab.reload();
    await expect(tab.locator("#calendar-line")).toBeVisible();
    return tab;
  };
  const harvest = await comes(`/?k=${GUEST_CODE}`, "Harvest Supper");
  const winter = await comes(winterLink, "Winter Tea");

  // The tab that shows Winter Tea, which the cookie names now: a tap on Apple gets its file.
  const download = winter.waitForEvent("download");
  await winter.locator("#calendar-line a", { hasText: "Apple" }).click();
  expect((await readFile((await (await download).path()) as string, "utf8")).match(/^SUMMARY:(.*)\r$/m)?.[1]).toBe("Winter Tea");
  expect([await entryOf(winter, "Apple"), await entryOf(winter, "Outlook"), await googleNames(winter)]).toEqual([[200, "Winter Tea"], [200, "Winter Tea"], "Winter Tea"]);

  // The older tab still shows Harvest Supper. No link of it gets Winter Tea: the file says the page is out of date.
  await harvest.bringToFront();
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  const named = [await entryOf(harvest, "Apple"), await entryOf(harvest, "Outlook"), await googleNames(harvest)];
  console.log(`the older tab's links name: ${JSON.stringify(named)}`);
  expect(named).toEqual([[409, null], [409, null], "Harvest Supper"]);
  await harvest.locator("#calendar-line a", { hasText: "Apple" }).click();
  await expect(harvest.getByText("This tab is out of date. Open the link for this invitation again, then add it to your calendar.")).toBeVisible();
  expect(await harvest.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // A reload of that tab shows the invitation the cookie names, and its links name that one.
  await harvest.goto("/");
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  expect([await entryOf(harvest, "Apple"), await googleNames(harvest)]).toEqual([[200, "Winter Tea"], "Winter Tea"]);
  // The link of Harvest Supper makes it the cookie's again, and its links get its own file.
  await harvest.goto(`/?k=${GUEST_CODE}`);
  await expect(harvest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect([await entryOf(harvest, "Apple"), await entryOf(harvest, "Outlook"), await googleNames(harvest)]).toEqual([[200, "Harvest Supper"], [200, "Harvest Supper"], "Harvest Supper"]);
  await family.close();
});

test("the host's practice reply names the invitation its tab shows, after another tab chose another; See it as a guest names its own", async ({ page }) => {
  await aCopyNamed(page, "Winter Tea");
  await shareable(page);
  await openAsHost(page);
  await page.getByRole("button", { name: "Practice run" }).click();
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill("Zztest");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("3");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Three of us");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect([await entryOf(page, "Apple"), await entryOf(page, "Outlook"), await googleNames(page)]).toEqual([[200, "Harvest Supper"], [200, "Harvest Supper"], "Harvest Supper"]);

  const other = await page.context().newPage();
  await openAsHost(other, /^Winter Tea/);
  await page.bringToFront();
  const named = [await entryOf(page, "Apple"), await entryOf(page, "Outlook"), await googleNames(page)];
  console.log(`the host's older tab's links name: ${JSON.stringify(named)}`);
  expect(named).toEqual([[409, null], [409, null], "Harvest Supper"]);

  // See it as a guest, from the tab that shows Winter Tea: a guest's page, whose links name Winter Tea.
  await other.getByRole("button", { name: "Links", exact: true }).click();
  await other.getByRole("button", { name: "See it as a guest" }).click();
  await other.getByRole("button", { name: "Leave host mode" }).click();
  await expect(other.getByText("Can you make it?")).toBeVisible();
  await expect(other.locator(".hostbar")).toHaveCount(0);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  const { stamp, dishes } = await (await other.request.get("/api/invite")).json();
  const open = dishes.find((dish: { host: boolean; key: string }) => !dish.host && dish.key !== "other").key;
  const sent = await other.request.post("/api/reply", { data: { coming: true, household: "Zztest", headcount: 2, names: "Karl", dishes: [open], stamp }, headers: await guestHeaders(other) });
  expect(sent.status()).toBe(200);
  await other.reload();
  expect([await entryOf(other, "Apple"), await entryOf(other, "Outlook"), await googleNames(other)]).toEqual([[200, "Winter Tea"], [200, "Winter Tea"], "Winter Tea"]);
});

// Every state of the tab's icon and the page's colours, from the moment the head is read. A person sees each of them.
const watchWhatItWears = (on: Page | BrowserContext) =>
  on.addInitScript(() => {
    const worn: string[][] = [];
    const said: string[] = [];
    Object.assign(window, { worn, said });
    new MutationObserver(() => {
      const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      // Nothing can be painted before the body: the head's script has run by then.
      if (!icon || !document.body) return;
      const says = document.querySelector(".strutter .speech")?.textContent;
      if (says && said.at(-1) !== says) said.push(says);
      const state = [document.documentElement.dataset.occasion ?? "no occasion", decodeURIComponent(icon.href).match(/font-size='90'>(.+?)</)?.[1] ?? ""];
      if (worn.at(-1)?.join() !== state.join()) worn.push(state);
    }).observe(document, { attributes: true, attributeFilter: ["data-occasion", "href"], childList: true, subtree: true });
  });
const everythingItWore = (page: Page) => page.evaluate(() => (window as unknown as { worn: string[][] }).worn);
const everythingItSaid = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);
const onlyTheThemeOf = (key: string) => [[occasionOf(key), tabOf(key)]];
const THE_LIST = [["no occasion", "✉️"]];
const wearingIn = (name: string, theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}' where name = '${name}'`], { env: onThisMachine(), stdio: "pipe" });
const openFromTheList = async (page: Page, name: string) => {
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.locator(".host-title")).toHaveText(`Host mode · ${name}`);
};
const backToTheList = async (page: Page) => {
  await page.locator(".way-back").getByRole("button", { name: "Your invitations" }).click();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
};

test("the host's list wears the envelope and no invitation's colours, in a new browser and after an invitation was open", async ({ page }) => {
  await watchWhatItWears(page);
  wearingIn("Harvest Supper", "christmas-santa");
  await openList(page);
  expect(await everythingItWore(page)).toEqual(THE_LIST);
  const cardColour = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--card"));
  const itsOwn = await cardColour();

  await openFromTheList(page, "Harvest Supper");
  expect(await cardColour()).not.toBe(itsOwn);
  await backToTheList(page);
  expect(await everythingItWore(page)).toEqual(THE_LIST);
  expect(await cardColour()).toBe(itsOwn);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  expect(await everythingItWore(page)).toEqual(THE_LIST);
});

test("an invitation opened from the list wears its own theme from its first paint, never the one open before it", async ({ page }) => {
  await aCopyNamed(page, "Beach Week");
  wearingIn("Harvest Supper", "christmas-santa");
  wearingIn("Beach Week", "vacation");
  await watchWhatItWears(page);
  await backToTheList(page);

  await openFromTheList(page, "Harvest Supper");
  await expect(page.locator(".strutter .speech")).toHaveText("Ho! Ho! Ho!");
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("christmas-santa"));
  await backToTheList(page);
  await openFromTheList(page, "Beach Week");
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("vacation"));
  await page.reload();
  await expect(page.locator(".host-title")).toHaveText("Host mode · Beach Week");
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("vacation"));
});

test("a guest with two invitations in one browser sees each in its own theme from its first paint", async ({ page, browser, baseURL }) => {
  await aCopyNamed(page, "Beach Week");
  const beach = await shareable(page);
  wearingIn("Harvest Supper", "christmas-santa");
  wearingIn("Beach Week", "vacation");
  const context = await browser.newContext({ ...STILL, baseURL });
  await watchWhatItWears(context);
  const guest = await context.newPage();

  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await everythingItWore(guest)).toEqual(onlyTheThemeOf("christmas-santa"));
  await guest.goto(beach);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Beach Week");
  expect(await everythingItWore(guest)).toEqual(onlyTheThemeOf("vacation"));
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await everythingItWore(guest)).toEqual(onlyTheThemeOf("christmas-santa"));
  await context.close();
});

test("a stranger's locked page has the envelope and no colours, also in a browser that showed an invitation before", async ({ browser, baseURL }) => {
  wearingIn("Harvest Supper", "christmas-santa");
  const context = await browser.newContext({ ...STILL, baseURL });
  await watchWhatItWears(context);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await context.clearCookies();
  await page.goto("/");
  await expect(page.getByText("Ask the host for yours.")).toBeVisible();
  expect(await everythingItWore(page)).toEqual(THE_LIST);
  await context.close();
});

test("a first visit's flight happens in the invitation's theme from its first paint, and lands on the invitation's picture", async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  wearingIn("Harvest Supper", "christmas-santa");
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference" });
  await watchWhatItWears(context);
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.locator(".voyage")).toBeVisible();
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("christmas-santa"));
  const photo = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--photo"));
  expect(await photo()).toBe("url(/api/photo?v=built-in)");
  await page.getByRole("button", { name: "Skip the opening" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(page.locator(".voyage")).toHaveClass(/voyage-done/);
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("christmas-santa"));
  expect(await photo()).toBe("url(/api/photo?v=built-in)");
  const shown = await page.request.get("/api/photo?v=built-in");
  expect(shown.status()).toBe(200);
  await context.close();
});

// The opening: one for each invitation. These browsers ask for motion: a browser that asks for less gets no flight.
const inMotion = (browser: Browser, baseURL: string | undefined, viewport: { width: number; height: number } | null) =>
  browser.newContext({ baseURL, viewport, reducedMotion: "no-preference" });
const theOpening = (page: Page) => page.locator(".voyage");
const skipTheOpening = async (page: Page) => {
  await page.mouse.click(40, 200);
  await expect(theOpening(page)).toHaveClass(/voyage-done/);
};
const opensWithItsOpening = async (page: Page, link: string, name: string) => {
  await page.goto(link);
  await expect(theOpening(page), `${name} opens with its opening`).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await skipTheOpening(page);
};
const opensOnItsCard = async (page: Page, link: string, name: string) => {
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(theOpening(page), `${name} has shown its opening before`).toHaveCount(0);
};
const harvest = `/?k=${GUEST_CODE}`;

test("a guest's first visit to each invitation plays that invitation's opening once, and Watch the flight again still works", async ({ page, browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  await aCopyNamed(page, "Winter Tea");
  const winter = await shareable(page);
  const context = await inMotion(browser, baseURL, viewport);
  const guest = await context.newPage();

  await opensWithItsOpening(guest, harvest, "Harvest Supper");
  await opensOnItsCard(guest, harvest, "Harvest Supper");
  await opensWithItsOpening(guest, winter, "Winter Tea");
  await opensOnItsCard(guest, winter, "Winter Tea");
  await opensOnItsCard(guest, harvest, "Harvest Supper");

  await opensOnItsCard(guest, winter, "Winter Tea");
  await guest.getByRole("button", { name: "Watch the flight again" }).click();
  await expect(theOpening(guest)).toBeVisible();
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await skipTheOpening(guest);
  await guest.reload();
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await expect(theOpening(guest)).toHaveCount(0);

  // What stays in the browser is an id for each invitation, and no name.
  const kept = await guest.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("flight")));
  expect(kept.map(([key, value]) => [key.replace(/\d+$/, "<id>"), value])).toEqual([["flight:<id>", "seen"], ["flight:<id>", "seen"]]);
  await context.close();
});

test("a guest who saw the opening before each invitation had its own: not again for the first invitation, and once for a new one", async ({ page, browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  await aCopyNamed(page, "Winter Tea");
  const winter = await shareable(page);
  const context = await inMotion(browser, baseURL, viewport);
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const guest = await context.newPage();

  await opensOnItsCard(guest, harvest, "Harvest Supper");
  await opensWithItsOpening(guest, winter, "Winter Tea");
  await opensOnItsCard(guest, winter, "Winter Tea");
  await opensOnItsCard(guest, harvest, "Harvest Supper");
  await context.close();
});

test("a browser that keeps nothing plays each opening each time, and the card still comes", async ({ page, browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  await aCopyNamed(page, "Winter Tea");
  const winter = await shareable(page);
  const context = await inMotion(browser, baseURL, viewport);
  await context.addInitScript(() => {
    const refuse = () => {
      throw new DOMException("This window keeps nothing.", "QuotaExceededError");
    };
    Storage.prototype.setItem = refuse;
    Storage.prototype.getItem = refuse;
  });
  const guest = await context.newPage();
  const errors: string[] = [];
  guest.on("pageerror", (error) => errors.push(error.message));

  for (const [link, name] of [[harvest, "Harvest Supper"], [winter, "Winter Tea"], [harvest, "Harvest Supper"]]) {
    await opensWithItsOpening(guest, link, name);
    await expect(guest.getByText("Can you make it?")).toBeVisible();
  }
  expect(errors).toEqual([]);
  await context.close();
});

test("a host: no opening on the list, then the welcome of host mode on each invitation; none of it counts as a guest's opening", async ({ browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  const context = await inMotion(browser, baseURL, viewport);
  const host = await context.newPage();

  await host.goto(`/?host=${HOST_CODE}`);
  await expect(host.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(theOpening(host)).toHaveCount(0);
  await host.reload();
  await expect(host.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(theOpening(host)).toHaveCount(0);

  await host.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(host.locator(".host-title")).toHaveText("Host mode · Harvest Supper");
  await expect(theOpening(host)).toHaveCount(0);
  await expect(host.locator("#encore-title")).toHaveText("You're in host mode");

  // The same browser, as a guest: the host's visit used up nothing.
  await context.clearCookies();
  await opensWithItsOpening(host, harvest, "Harvest Supper");
  await opensOnItsCard(host, harvest, "Harvest Supper");
  await context.close();
});

test("See it as a guest is a true guest view: the first press plays the invitation's opening and writes its mark", async ({ browser, baseURL, viewport }) => {
  test.setTimeout(60_000);
  const context = await inMotion(browser, baseURL, viewport);
  const host = await context.newPage();

  await host.goto(`/?host=${HOST_CODE}`);
  await expect(host.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(theOpening(host)).toHaveCount(0);
  await host.getByRole("button", { name: /^Harvest Supper/ }).click();
  await host.getByRole("button", { name: "Links", exact: true }).click();
  await host.getByRole("button", { name: "See it as a guest" }).click();
  await host.getByRole("button", { name: "Leave host mode" }).click();
  await expect(theOpening(host)).toBeVisible();
  await expect(host.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await skipTheOpening(host);

  await opensOnItsCard(host, harvest, "Harvest Supper");
  await context.close();
});

// A kept draft of another theme. The server's answer on the draft waits, as on a slow phone: the page must not show
// the saved theme, or another invitation's, while it waits.
const theDraftWaits = (page: Page) =>
  page.route("**/api/host/event/try", async (route) => {
    await new Promise((done) => setTimeout(done, 800));
    await route.continue();
  });
const keepADraftIn = async (page: Page, theme: string) => {
  await startEditing(page);
  const panel = eventPanel(page);
  await panel.getByRole("button", { name: /^Look( |$)/ }).click();
  await pickLook(panel, nameOf(theme));
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("event-draft:")).map((key) => JSON.parse(sessionStorage.getItem(key) as string).tried.theme))).toContain(theme);
};
const theDraftIsBack = (page: Page) => expect(saveLine(page)).toContainText("Your unsaved changes are back");

test("a reload in a kept draft wears the draft's theme and art from its first paint, never the saved one, however long the draft takes", async ({ page }) => {
  await openAsHost(page);
  await keepADraftIn(page, "christmas-santa");
  await watchWhatItWears(page);
  await theDraftWaits(page);
  await page.reload();
  await expect(page.locator(".strutter .speech")).toHaveText("Ho! Ho! Ho!");
  await theDraftIsBack(page);
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("christmas-santa"));
  expect(await everythingItSaid(page)).toEqual(["Ho! Ho! Ho!"]);
});

test("a kept draft opened from the list wears its theme from its first paint; an invitation with none keeps its own, and the list its envelope", async ({ page }) => {
  await aCopyNamed(page, "Beach Week");
  wearingIn("Beach Week", "vacation");
  await backToTheList(page);
  await openFromTheList(page, "Harvest Supper");
  await keepADraftIn(page, "christmas-santa");
  await watchWhatItWears(page);
  await theDraftWaits(page);

  await backToTheList(page);
  expect(await everythingItWore(page)).toEqual(THE_LIST);
  await openFromTheList(page, "Beach Week");
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("vacation"));
  await backToTheList(page);
  await openFromTheList(page, "Harvest Supper");
  await theDraftIsBack(page);
  expect(await everythingItWore(page)).toEqual(onlyTheThemeOf("christmas-santa"));
  expect(await everythingItSaid(page)).toEqual(["Ho! Ho! Ho!"]);
});

test("a kept draft that cannot be brought back goes to the saved theme", async ({ page }) => {
  await openAsHost(page);
  await keepADraftIn(page, "christmas-santa");
  await watchWhatItWears(page);
  await page.route("**/api/host/event/try", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Your unsaved changes could not be brought back.")).toBeVisible();
  await expect.poll(() => everythingItWore(page)).toEqual([...onlyTheThemeOf("christmas-santa"), ...onlyTheThemeOf("thanksgiving")]);
});

test("the head's script takes only a theme it knows: anything else in the tab's storage leaves the server's theme", async ({ page }) => {
  await openAsHost(page);
  const { id } = await (await page.request.get("/api/host")).json();
  await page.route("**/*.js", (route) => route.abort());
  for (const kept of ["not json", "null", "5", '{"tried":"christmas-santa"}', '{"tried":{"theme":"no-such-theme"}}', '{"tried":{"theme":"constructor"}}', '{"tried":{"theme":"__proto__"}}', '{"tried":{"theme":["christmas-santa"]}}']) {
    await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [`event-draft:${id}`, kept]);
    await page.reload();
    const worn = await page.evaluate(() => [document.documentElement.dataset.occasion, document.documentElement.dataset.eventTheme, decodeURIComponent((document.querySelector('link[rel="icon"]') as HTMLLinkElement).href).match(/font-size='90'>(.+?)</)?.[1]]);
    expect([kept, ...worn]).toEqual([kept, "thanksgiving", "thanksgiving", tabOf("thanksgiving")]);
  }
});

test("a guest's page reads no kept draft: the same words in the tab's storage leave the server's theme", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  const { id } = await (await page.request.get("/api/host")).json();
  const context = await browser.newContext({ ...STILL, baseURL });
  await watchWhatItWears(context);
  const guest = await context.newPage();
  await guest.goto(`/?k=${GUEST_CODE}`);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await guest.evaluate((key) => sessionStorage.setItem(key, '{"tried":{"theme":"christmas-santa"}}'), `event-draft:${id}`);
  await guest.reload();
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  expect(await everythingItWore(guest)).toEqual(onlyTheThemeOf("thanksgiving"));
  await context.close();
});

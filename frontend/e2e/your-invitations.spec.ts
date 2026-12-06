import { expect, type Page, test } from "@playwright/test";
import { GUEST_CODE } from "../playwright.config";
import { lowContrast } from "./contrast";
import { aFreshEvent } from "./fresh";
import { anotherInvitation, HARVEST, hostLinkOf, isOver, opens, replies, SPRING, threeOpened, WINTER } from "./opened";

// A guest's own Your invitations: one browser opens three invitations by their links, and then has all three with no
// link, each in its own look and with its own reply; a tile opens one, and Remove takes one off this browser's list.

test.beforeEach(aFreshEvent);

const tiles = (page: Page) => page.locator(".opened-tile");
const tileNames = (page: Page) => tiles(page).locator(".invitation-name");

test("three links in one browser: all three show on Your invitations, in their looks and with their replies", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  await page.getByRole("link", { name: "Your invitations" }).click();
  await expect(page).toHaveURL(/\/invitations$/);
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-occasion");
  await expect(tileNames(page)).toHaveText(["Spring Picnic", "Winter Tea", "Harvest Supper"]);
  await expect(tiles(page).nth(0)).toContainText("Not replied yet");
  await expect(tiles(page).nth(1)).toContainText("You can't make it");
  await expect(tiles(page).nth(2)).toContainText("You replied: coming (3)");
  const pictures = tiles(page).locator("img");
  expect(await pictures.evaluateAll((all) => all.map((picture) => (picture as HTMLImageElement).getAttribute("src")))).toEqual([
    "/preview/easter-spring.png",
    "/preview/christmas-santa.png",
    "/preview/thanksgiving.png",
  ]);
  await expect.poll(() => pictures.evaluateAll((all) => all.every((picture) => (picture as HTMLImageElement).naturalWidth > 0))).toBe(true);
  expect(await page.locator("body").innerText()).not.toMatch(/\?k=|made-up-code|Birch|Ada/);
  expect(await lowContrast(page)).toEqual([]);
});

test("a tile opens its invitation, which becomes the one the bare address shows", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  await page.goto("/invitations");
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
});

test("Remove from this list takes one off, keeps its reply, and the rest stay", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Remove Winter Tea from this list" }).click();
  await expect(page.getByRole("status")).toHaveText("Winter Tea is off this list. Your reply stays.");
  await expect(tileNames(page)).toHaveText(["Spring Picnic", "Harvest Supper"]);
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeFocused();
  await page.reload();
  await expect(tileNames(page)).toHaveText(["Spring Picnic", "Harvest Supper"]);
  await opens(page, WINTER, "Winter Tea");
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
});

test("each tile is one card with an edge, and its Remove is inside it, at its foot", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  await page.goto("/invitations");
  const tile = tiles(page).filter({ hasText: "Winter Tea" });
  const remove = tile.getByRole("button", { name: "Remove Winter Tea from this list" });
  expect(await tile.evaluate((el) => getComputedStyle(el).borderTopStyle)).not.toBe("none");
  const [card, button, open] = [await tile.boundingBox(), await remove.boundingBox(), await tile.getByRole("button", { name: /^Winter Tea/ }).boundingBox()];
  if (!card || !button || !open) throw new Error("a tile, its Remove, or its open button is not on the screen");
  expect(button.x).toBeGreaterThanOrEqual(card.x);
  expect(button.y).toBeGreaterThanOrEqual(open.y + open.height - 1);
  expect(button.x + button.width).toBeLessThanOrEqual(card.x + card.width);
  expect(button.y + button.height).toBeLessThanOrEqual(card.y + card.height);
  expect(button.height).toBeGreaterThanOrEqual(44);
});

// At 320 px with text at 200% "Remove from this list" takes more than one line: each ends at the tile's right, where the
// button is, not ragged (review of #276).
test("at 320 px with text at 200%, each line of Remove ends at its right edge", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  await page.goto("/invitations");
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const remove = tiles(page).filter({ hasText: "Winter Tea" }).getByRole("button", { name: "Remove Winter Tea from this list" });
  const ends = await remove.evaluate((button) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    const inside = button.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(button).paddingRight);
    return [...range.getClientRects()].filter((line) => line.width > 0).map((line) => Math.round(inside - line.right));
  });
  expect(ends.length).toBeGreaterThan(1);
  expect(ends.every((gap) => Math.abs(gap) <= 1), `${ends}`).toBe(true);
});

test("a browser with one invitation sees no change, and an empty browser gets the locked page", async ({ page, browser }) => {
  await opens(page, GUEST_CODE, "Harvest Supper");
  await expect(page.getByRole("link", { name: /Your invitations/ })).toHaveCount(0);
  const empty = await browser.newContext();
  const stranger = await empty.newPage();
  for (const address of ["/", "/invitations"]) {
    const answer = await stranger.goto(address);
    expect(answer?.status()).toBe(403);
    await expect(stranger.getByText("This invitation opens from its link. Open the host's message and tap the link again. If it still does not open, ask the host for yours.")).toBeVisible();
  }
  await empty.close();
});

test("with every invitation removed, the browser is a stranger's again", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  await page.goto("/invitations");
  for (const name of ["Spring Picnic", "Winter Tea", "Harvest Supper"])
    await page.getByRole("button", { name: `Remove ${name} from this list` }).click();
  await expect(page.getByText("This invitation opens from its link. Open the host's message and tap the link again. If it still does not open, ask the host for yours.")).toBeVisible();
});

test("an invitation that is over gives way to the list, its tile shows its own page, and that page links back", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  isOver("Spring Picnic");
  await page.goto("/");
  await expect(page).toHaveURL(/\/invitations$/);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Coming up", "Earlier (1)"]);
  await expect(page.getByRole("list", { name: "Coming up" }).locator(".invitation-name")).toHaveText(["Winter Tea", "Harvest Supper"]);
  await expect(page.getByRole("list", { name: "Earlier" })).toHaveCount(0);
  await page.getByRole("button", { name: "Earlier (1)" }).click();
  await expect(page.getByRole("list", { name: "Earlier" }).locator(".opened-tile")).toHaveText([/^Spring Picnic.*Over/]);
  await page.getByRole("button", { name: /^Spring Picnic/ }).click();
  await expect(page.getByText("Spring Picnic has come and gone. Thank you for being part of it.")).toBeVisible();
  expect(await lowContrast(page)).toEqual([]);
  await page.getByRole("link", { name: "Your invitations" }).click();
  await expect(page).toHaveURL(/\/invitations$/);
  // The choice is not kept: a new page load starts with Earlier folded again.
  await expect(tileNames(page)).toHaveText(["Winter Tea", "Harvest Supper"]);
  await expect(page.getByRole("button", { name: "Earlier (1)" })).toHaveAttribute("aria-expanded", "false");
});

test("with every invitation over, the list says nothing is coming up, over Earlier in the order they were opened", async ({ page, baseURL }) => {
  await threeOpened(page, baseURL);
  for (const name of ["Spring Picnic", "Winter Tea", "Harvest Supper"]) isOver(name);
  await page.goto("/invitations");
  await expect(page.getByText("Nothing coming up.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Earlier (3)"]);
  // With nothing coming up, Earlier starts open: folded, the list would show nothing.
  await expect(page.getByRole("button", { name: "Earlier (3)" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("list", { name: "Earlier" }).locator(".invitation-name")).toHaveText(["Spring Picnic", "Winter Tea", "Harvest Supper"]);
  expect(await lowContrast(page)).toEqual([]);
});

// A browser from before the list holds the guest cookie of the invitation it opened, and no list. Another invitation's
// link, open or over, must not lose it: it stays on the list with its reply. The cookie of the app before, and prod's,
// which holds no id, are in the server's tests (test_your_invitations.py).
for (const other of [
  { link: WINTER, name: "Winter Tea", over: false },
  { link: SPRING, name: "Spring Picnic", over: true },
]) {
  test(`a guest cookie from before the list stays on it when the link of an invitation that is ${other.over ? "over" : "open"} opens`, async ({ page, baseURL }) => {
    await anotherInvitation(baseURL ?? "", other.name, "christmas-santa", other.link);
    if (other.over) isOver(other.name);
    await opens(page, GUEST_CODE, "Harvest Supper");
    await replies(page, { coming: true, household: "Birch", headcount: 3, names: "Ada, Ben and Cy", dishes: ["salad"] });
    await page.context().clearCookies({ name: "invited" });
    // A page, not page.request: WebKit's request client keeps a cookie that an answer deletes.
    await page.goto(`/?k=${other.link}`);
    if (other.over) {
      await expect(page.getByText(`${other.name} has come and gone. Thank you for being part of it.`)).toBeVisible();
      await page.getByRole("link", { name: "Your invitations" }).click();
    } else {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(other.name);
      await page.getByRole("link", { name: "Your invitations" }).click();
    }
    await expect(page).toHaveURL(/\/invitations$/);
    // One that is over is under Earlier, below Harvest Supper.
    if (other.over) await page.getByRole("button", { name: "Earlier (1)" }).click();
    await expect(tileNames(page)).toHaveText(other.over ? ["Harvest Supper", other.name] : [other.name, "Harvest Supper"]);
    await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toContainText("You replied: coming (3)");
    await page.getByRole("button", { name: /^Harvest Supper/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  });
}

// One browser hosts Harvest Supper by its own host link, and is a guest of Winter Tea and Spring Picnic.
const hostMode = (page: Page) => page.getByText("Host mode", { exact: true });

async function hostsBy(page: Page, link: string, name: string) {
  await page.goto(`/${link}`);
  await expect(hostMode(page)).toBeVisible();
  await expect(page.locator(".host-title")).toContainText(name);
}

async function hostAndGuest(page: Page, baseURL: string, order: ("host" | "winter" | "spring")[]) {
  await anotherInvitation(baseURL, "Winter Tea", "christmas-santa", WINTER);
  await anotherInvitation(baseURL, "Spring Picnic", "easter-spring", SPRING);
  const link = await hostLinkOf(baseURL, HARVEST);
  for (const step of order) {
    if (step === "host") await hostsBy(page, link, "Harvest Supper");
    else await opens(page, step === "winter" ? WINTER : SPRING, step === "winter" ? "Winter Tea" : "Spring Picnic");
  }
  return link;
}

for (const order of [
  ["host", "winter", "spring"],
  ["winter", "spring", "host"],
] as ("host" | "winter" | "spring")[][]) {
  test(`a host link and two guest links (${order.join(", ")}) are all on Your invitations, and each opens from it`, async ({ page, baseURL }) => {
    await hostAndGuest(page, baseURL ?? "", order);
    await page.goto("/invitations");
    const names = { host: "Harvest Supper", winter: "Winter Tea", spring: "Spring Picnic" };
    await expect(tileNames(page)).toHaveText([...order].reverse().map((step) => names[step]));
    await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toContainText("You host this");
    await expect(page.getByRole("button", { name: /^Winter Tea/ })).toContainText("Not replied yet");
    expect(await page.locator("body").innerText()).not.toMatch(/\?k=|\?host=|made-up-code|made-up-host/);
    expect(await lowContrast(page)).toEqual([]);
    await page.getByRole("button", { name: /^Winter Tea/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
    await expect(hostMode(page)).toBeHidden();
    await page.getByRole("link", { name: "Your invitations" }).click();
    await page.getByRole("button", { name: /^Harvest Supper/ }).click();
    await expect(hostMode(page)).toBeVisible();
    await expect(page.locator(".host-title")).toContainText("Harvest Supper");
  });
}

test("a guest link of another invitation, opened in host mode of one, puts host mode away, and the reply goes to it as a guest's", async ({ page, baseURL }) => {
  await hostAndGuest(page, baseURL ?? "", ["host"]);
  await page.goto(`/?k=${WINTER}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await expect(hostMode(page)).toBeHidden();
  expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain("hosting-one");
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await page.goto("/invitations");
  await expect(page.getByRole("button", { name: /^Winter Tea/ })).toContainText("You can't make it");
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toContainText("You host this");
});

test("a guest link of another invitation that is over, opened in host mode of one, puts host mode away as an open one's does", async ({ page, baseURL }) => {
  await hostAndGuest(page, baseURL ?? "", ["host"]);
  isOver("Winter Tea");
  // A page, not page.request: WebKit's request client keeps a cookie that an answer deletes.
  await page.goto(`/?k=${WINTER}`);
  await expect(page.getByText("Winter Tea has come and gone. Thank you for being part of it.")).toBeVisible();
  expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain("hosting-one");
  await page.getByRole("link", { name: "Your invitations" }).click();
  await page.getByRole("button", { name: "Earlier (1)" }).click();
  await expect(tileNames(page)).toHaveText(["Harvest Supper", "Winter Tea"]);
  await expect(page.getByRole("button", { name: /^Winter Tea/ })).toContainText("Over");
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toContainText("You host this");
  // The bare address gives way to the list, as for any browser whose open invitation is over: host mode stays away.
  await page.goto("/");
  await expect(page).toHaveURL(/\/invitations$/);
  await expect(hostMode(page)).toBeHidden();
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(hostMode(page)).toBeVisible();
});

test("the round trip: host mode, the list, a guest page, the list, and host mode again", async ({ page, baseURL }) => {
  await hostAndGuest(page, baseURL ?? "", ["winter", "host"]);
  const toList = page.locator(".way-back").getByRole("link", { name: "Your invitations" });
  await toList.click();
  await expect(page).toHaveURL(/\/invitations$/);
  await page.getByRole("button", { name: /^Winter Tea/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await page.getByRole("link", { name: "Your invitations" }).click();
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(hostMode(page)).toBeVisible();
  await expect(toList).toBeVisible();
});

test("the host of one invitation alone on the list has no way to a list", async ({ page, baseURL }) => {
  await hostsBy(page, await hostLinkOf(baseURL ?? "", HARVEST), "Harvest Supper");
  await expect(page.locator(".way-back")).toHaveCount(0);
});

test("Remove of a hosted tile ends its host mode, and its host link brings it back", async ({ page, baseURL }) => {
  const link = await hostAndGuest(page, baseURL ?? "", ["winter", "host"]);
  await page.goto("/invitations");
  await page.getByRole("button", { name: "Remove Harvest Supper from this list" }).click();
  await expect(page.getByRole("status")).toHaveText("Harvest Supper is off this list. Its host link brings host mode back.");
  await expect(tileNames(page)).toHaveText(["Winter Tea"]);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
  await expect(hostMode(page)).toBeHidden();
  await hostsBy(page, link, "Harvest Supper");
});

test("See it as a guest turns the hosted tile into a guest tile", async ({ page, baseURL }) => {
  await hostAndGuest(page, baseURL ?? "", ["host", "winter"]);
  await page.goto("/invitations");
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(hostMode(page)).toBeVisible();
  await page.getByRole("button", { name: "Links" }).click();
  await page.getByRole("button", { name: "See it as a guest" }).click();
  await page.getByRole("button", { name: "Leave host mode" }).click();
  // Only the guest page has the reply choices. Host mode has none, and neither has the blank page of the guest link,
  // which goes on to the bare address by itself.
  await expect(page.getByText("Yes", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  await expect(hostMode(page)).toBeHidden();
  await page.goto("/invitations");
  await expect(page.getByRole("button", { name: /^Harvest Supper/ })).not.toContainText("You host this");
});

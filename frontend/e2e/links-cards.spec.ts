import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { LINKS_SWEEP, linksEdges, linksLayoutProblems, linksProblemsAtEverySize } from "./links-layout";
import { hostHeaders, openAsHost } from "./open-host";

// The Links panel as one card for each link, judged as a whole at 320, 390, and 1280 px, and at 200% text at 320 px:
// no box cuts a link, no button sits alone at the end of a line, and no link's code is on the screen. The test sets
// each size itself, so it runs once in each engine, at the phone setup.

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name.endsWith("-desktop"), "the test sets each size itself");
  aFreshEvent();
});

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });
const links = (page: Page) => page.getByRole("button", { name: "Links", exact: true });

// Harvest Supper with its own host link made, and a host's address that gets each reply: every part of the admin's
// host link card is there.
async function everyRowState(page: Page): Promise<string> {
  await openAsHost(page);
  const { link } = await (await page.request.post("/api/host/host-link", { data: { id: 1 }, headers: await hostHeaders(page) })).json();
  sql("update events_event set reply_to = 'aunt@family.example', reply_to_confirmed = now() where id = 1");
  await page.reload();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await links(page).click();
  return link;
}

async function theHostOfOne(browser: Browser, baseURL: string | undefined, link: string): Promise<Page> {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(link);
  await expect(page.locator(".host-title")).toBeVisible();
  await links(page).click();
  return page;
}

test("the admin's Links fits every size: each link a card, the other site folded and open, and each question open", async ({ page }) => {
  await everyRowState(page);
  expect(await linksProblemsAtEverySize(page)).toEqual([]);
  await page.getByText("The other site: prod").click();
  await expect(page.getByRole("group", { name: "The other site: prod" }).getByRole("button", { name: "Copy link: the other site's admin link" })).toBeVisible();
  expect(await linksProblemsAtEverySize(page)).toEqual([]);
  for (const [opener, close] of [
    ["Share the admin link", "Keep it"],
    ["Make a new host link", "Keep the old link"],
    ["See it as a guest", "Stay"],
  ] as const) {
    await page.getByRole("button", { name: opener }).click();
    expect(await linksProblemsAtEverySize(page, { resting: false }), opener).toEqual([]);
    await page.getByRole("button", { name: close }).click();
  }
});

test("before its first share, the admin's host link card fits every size", async ({ page }) => {
  await openAsHost(page);
  await links(page).click();
  await expect(page.getByRole("button", { name: "Share the host link" })).toBeVisible();
  expect(await linksProblemsAtEverySize(page)).toEqual([]);
});

test("the host of one invitation's Links fits every size, with its question open too", async ({ page, browser, baseURL }) => {
  const host = await theHostOfOne(browser, baseURL, await everyRowState(page));
  await expect(host.getByRole("group", { name: "Your links" })).toBeVisible();
  expect(await linksProblemsAtEverySize(host)).toEqual([]);
  await host.getByRole("button", { name: "See it as a guest" }).click();
  expect(await linksProblemsAtEverySize(host, { resting: false })).toEqual([]);
  await host.context().close();
});

test("a Copy the browser refuses shows the whole link in a box to select, and the box fits every width and text size", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", {
      configurable: true,
      get: () => ({ writeText: () => Promise.reject(new Error("no clipboard")) }),
    });
  });
  await everyRowState(page);
  const guest = page.getByRole("group", { name: "Guest link" });
  await guest.getByRole("button", { name: "Copy link: this site's guest link" }).click();
  await expect(guest.getByRole("alert")).toHaveText("This browser did not copy it. The link is below: select it, then copy it.");
  const box = guest.getByRole("textbox", { name: "The guest link, to copy by hand" });
  await expect(box).toBeFocused();
  const whole = await box.evaluate((field: HTMLTextAreaElement) => [field.selectionStart, field.selectionEnd, field.value.length, field.value.includes("?k=")]);
  expect(whole[0] === 0 && whole[1] === whole[2] && whole[3] === true, "the whole link is selected").toBe(true);
  expect(await copyByHand(page, async () => {}, "command"), "a copy from the box is the browser's own").toMatch(/^browser: /);
  const everySize = [...LINKS_SWEEP, ...(await linksEdges(page))];
  expect(await linksProblemsAtEverySize(page, { resting: false, sizes: everySize })).toEqual([]);
  // The message's box, opened at the phone's size, then judged at each other size: it is as tall as its words at each.
  await page.getByRole("button", { name: "Copy message" }).click();
  await expect(page.getByRole("textbox", { name: "The message, to copy by hand" })).toBeFocused();
  expect(await linksProblemsAtEverySize(page, { resting: false, sizes: everySize }), "the message's box").toEqual([]);
});

// A copy by hand as a person makes one: a selection, then Ctrl+C or Cmd+C, or the browser's own Copy command. The
// browser sends the copy to where the selection starts, which can be outside the panel's masked lines. What the
// clipboard gets, or "browser: " and the selection's text when the page left the copy to the browser.
async function copyByHand(page: Page, select: () => Promise<unknown>, how: "keys" | "command"): Promise<string> {
  await select();
  await page.evaluate(() => {
    const got = new Promise<string>((resolve) =>
      window.addEventListener(
        "copy",
        (event) => resolve(event.defaultPrevented ? (event.clipboardData?.getData("text/plain") ?? "") : `browser: ${document.getSelection()}`),
        { once: true },
      ),
    );
    Object.assign(window, { copied: got });
  });
  if (how === "keys") await page.keyboard.press("ControlOrMeta+c");
  else await page.evaluate(() => document.execCommand("copy"));
  return page.evaluate(() => (window as unknown as { copied: Promise<string> }).copied);
}

// A selection from the start of one element's words to the end of another's.
const selectFrom = (page: Page, from: string, to: string) =>
  page.evaluate(
    ([from, to]) => {
      const [start, end] = [document.querySelector(from), document.querySelector(to)] as Element[];
      document.getSelection()?.setBaseAndExtent(start, 0, end, end.childNodes.length);
    },
    [from, to],
  );

test("a copy by hand that takes in a masked link copies the whole link, wherever the selection starts", async ({ page, browserName }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: () => Promise.resolve() }));
  const hostLink = await everyRowState(page);
  const guest = (await page.locator("#guest-link-name ~ .link-masked data").getAttribute("value")) ?? "";
  const admin = (await page.locator("#admin-link-name ~ .link-masked data").getAttribute("value")) ?? "";
  const message = (await page.locator(".send-text").innerText()).split(" ").slice(0, 3).join(" ");
  expect(guest).toContain("?k=");
  const says = page.locator("#guest-link-name ~ .link-says");
  const line = page.locator("#guest-link-name ~ .link-masked");
  for (const how of ["keys", "command"] as const) {
    // From the guest card's words through its masked line: a drag with the mouse in Safari's engine. In Chrome's, the
    // test's mouse drag leaves only a caret here (measured), so the page makes the same selection.
    const drag = async () => {
      if (browserName === "chromium") return selectFrom(page, "#guest-link-name ~ .link-says", "#guest-link-name ~ .link-masked");
      await line.scrollIntoViewIfNeeded();
      const [from, to] = [await says.boundingBox(), await line.boundingBox()];
      if (!from || !to) throw new Error("no card to drag across");
      await page.mouse.move(from.x + 1, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width - 1, to.y + to.height / 2, { steps: 8 });
      await page.mouse.up();
    };
    const card = await copyByHand(page, drag, how);
    expect(card, `${how}: from the card's words`).toMatch(/^For your guests\./);
    expect(card, `${how}: from the card's words`).toContain(guest);
    expect(card, `${how}: from the card's words`).not.toContain("••••");

    const titled = await copyByHand(page, () => selectFrom(page, ".links-title", ".send-text"), how);
    expect(titled, `${how}: from the panel's title`).toMatch(/^send the invitation\s+/i);
    expect(titled, `${how}: from the panel's title`).toContain(`${message}`);
    expect(titled, `${how}: from the panel's title`).toContain(guest);
    expect(titled, `${how}: from the panel's title`).not.toContain("••••");

    const all = await copyByHand(
      page,
      async () => {
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.press("ControlOrMeta+a");
      },
      how,
    );
    expect(all, `${how}: Select All`).toContain(guest);
    expect(all, `${how}: Select All`).toContain(hostLink);
    expect(all, `${how}: Select All`).toContain(admin);
    expect(all, `${how}: Select All`).not.toContain("••••");

    // Words only, with no part of a mask: the browser copies them as they are.
    const words = await copyByHand(page, () => selectFrom(page, ".links-title", ".links-title"), how);
    expect(words.toLowerCase(), `${how}: the title only`).toBe("browser: send the invitation");
  }
  // The copy changes nothing on the screen: the selection is as it was, and each link is still masked.
  await selectFrom(page, ".links-title", ".send-text");
  const before = await page.evaluate(() => `${document.getSelection()}`);
  await copyByHand(page, async () => {}, "command");
  expect(await page.evaluate(() => `${document.getSelection()}`)).toBe(before);
  expect(before).toContain("?k=••••");
  expect(await linksProblemsAtEverySize(page, { sizes: [{ width: 390, text: "100%" }] })).toEqual([]);
});

// The send row and every card, at every width from 320 to 1280 px and every text size from 100% to 200%, on a browser
// with a share sheet (a phone: Share, Email, Text, Copy) and on one without (a computer: Email, Text, Copy).
for (const sheet of [true, false])
  test(`with${sheet ? "" : " no"} share sheet, every row of the admin's Links holds as many controls on each line, at every width and text size`, async ({ page }) => {
    await page.addInitScript((sheet) => {
      if (sheet) Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: () => Promise.resolve() });
      else Reflect.deleteProperty(Navigator.prototype, "share");
    }, sheet);
    await everyRowState(page);
    await page.getByText("The other site: prod").click();
    await expect(page.getByRole("button", { name: "Share message" })).toHaveCount(sheet ? 1 : 0);
    const edges = await linksEdges(page);
    expect(edges.length, "the sizes on each side of each width where the panel changes its shape").toBeGreaterThanOrEqual(10);
    expect(await linksProblemsAtEverySize(page, { sizes: [...LINKS_SWEEP, ...edges] })).toEqual([]);
  });

// The layout check itself, on a made-up panel: a panel that holds each rule reports nothing, each planted fault is
// found, also when a box between the control and its row tries to hide it, and a page that only looks like a fault
// (a fixed or sticky control, a box that scrolls) is not called one.
test("the layout check finds a row left uneven, lines that touch, a control past its box or its words past it, and a round control, and is not fooled", async ({ page }) => {
  const panelWith = async (planted: string) => {
    await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width">
      <style>body { margin: 0 } button { margin: 0; padding: 4px 8px; font: 16px sans-serif; border-radius: 6px; min-height: 44px; box-sizing: border-box }</style>
      <section aria-label="Links" class="links-panel" style="width: 300px; padding: 14px">
        <div style="display: flex; flex-wrap: wrap; gap: 6px 12px"><button>One</button><button>Two</button></div>${planted}
      </section>`);
    return linksLayoutProblems(page, { resting: false });
  };
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await panelWith("")).toEqual([]);
  const found = {
    "uneven lines: [A | B] [C]": '<p style="margin: 0; width: 220px"><button style="width: 100px">A</button> <button style="width: 100px">B</button> <button style="width: 100px">C</button></p>',
    "uneven lines: [A | B] [C] ": '<p style="margin: 0; width: 220px"><span><button style="width: 100px">A</button> <button style="width: 100px">B</button></span> <button style="width: 100px">C</button></p>',
    "lines touch: [D] [E]": '<div style="display: flex; flex-wrap: wrap; gap: 0 12px"><button style="width: 200px">D</button><button style="width: 200px">E</button></div>',
    "past its box: H": '<div style="display: grid; grid-template-columns: repeat(3, 104px)"><button>F</button><button>G</button><button>H</button></div>',
    "past its box: Deep": '<div style="width: 200px"><span style="display: inline-block"><button style="width: 260px">Deep</button></span></div>',
    "past its box: Tall": '<div style="height: 20px"><button>Tall</button></div><p style="margin: 40px 0 0">Words under it.</p>',
    "words past its edge: Words too long": '<div><button style="width: 60px; white-space: nowrap">Words too long</button></div>',
    "words past its edge: One two three four five": '<div><button style="width: 80px; height: 44px">One two three four five</button></div>',
    "round at two lines or more: Share the host link": '<div><button style="width: 90px; border-radius: 999px">Share the host link</button></div>',
    "round at two lines or more: Share the guest link with them": '<div><button style="width: 56px; border-radius: 50%">Share the guest link with them</button></div>',
  };
  for (const [fault, planted] of Object.entries(found)) expect(await panelWith(planted), planted).toContain(fault.trim());
  const notFaults = [
    '<div style="width: 100px"><button style="position: fixed; left: 0; bottom: 0; width: 150px">Fixed</button></div>',
    '<div style="height: 60px"><button style="position: sticky; top: 0">Sticky</button></div>',
  ];
  for (const planted of notFaults) expect(await panelWith(planted), planted).toEqual([]);
  const scrolls = await panelWith('<div style="width: 200px; overflow-x: auto"><button style="width: 300px">Scrolled</button></div>');
  expect(scrolls, "a box that scrolls is cut off, once").toEqual(["cut off: Scrolled"]);
});

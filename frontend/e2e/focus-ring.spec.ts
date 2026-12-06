import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { ringContrast } from "./contrast";
import { aFreshEvent, aStoryEvent, onThisMachine } from "./fresh";
import { openAsHost } from "./open-host";
import { ONE_KEY_PER_OCCASION, occasionOf } from "./themes";

// The ring that shows where the keyboard is: on a guest's card, on the dinner table, on the host's bar, and in the
// host's panels and picture editor, in each occasion's colours and in both looks. Each ring is measured on the screen,
// against what was there before it. A control with no ring rule of its own (a plain button, the feedback box) has the
// site's ring too, not the browser's.

test.beforeEach(aFreshEvent);

const LEAST = 3;

type Ring = [what: string, control: Locator, drawnOn?: Locator];

const wearing = (theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}'`], { env: onThisMachine(), stdio: "pipe" });

// A box a person types in shows its ring on any focus, a tap too (#141): `ringContrast` says how that counts in Safari's
// engine, which never counts the focus of a day or a time box as the keyboard's.
async function faintRings(rings: Ring[], look: string): Promise<string[]> {
  const faint: string[] = [];
  for (const [what, control, drawnOn] of rings) {
    const ring = await ringContrast(control, drawnOn);
    console.log(`ring ${test.info().project.name} ${test.info().title.split("'")[0].slice(3)} ${look}, ${what}: ${JSON.stringify(ring)}`);
    if (await control.evaluate((el) => getComputedStyle(el).outlineStyle === "auto")) faint.push(`the browser's own ring  ${what}, ${look}`);
    else if (!ring.shown || !ring.changed || ring.median < LEAST) faint.push(`${ring.median.toFixed(2)}  ${what}, ${look}`);
  }
  return faint;
}

const switchLook = (page: Page) => page.getByRole("button", { name: "Switch to the dark look" }).click();

// The look button has the sound button's rule: one of them is measured. A link has the rule of every control.
async function onTheCard(page: Page, look: string) {
  const yes = page.getByRole("radio", { name: "Yes" });
  const faint = await faintRings(
    [
      ["the look button", page.locator(".look-button")],
      ['the answer "Yes"', yes, page.locator("label", { has: yes })],
      ['the link "Matt Pergolski"', page.getByRole("link", { name: "Matt Pergolski" })],
    ],
    look,
  );
  await page.getByText("Yes", { exact: true }).click();
  faint.push(
    ...(await faintRings(
      [
        ["the last name box", page.getByLabel("Last name")],
        ['the button "Next"', page.getByRole("button", { name: "Next" })],
      ],
      look,
    )),
  );
  await page.getByRole("button", { name: "Submit feedback" }).click();
  faint.push(...(await faintRings([["the feedback box", page.getByLabel("Your note")]], look)));
  await page.getByRole("button", { name: "Cancel" }).click();
  return faint;
}

// A made-up yard: a pale sky over a green lawn.
const aYard = (page: Page) =>
  page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1600, 1200];
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = "rgb(207, 227, 245)";
    ctx.fillRect(0, 0, 1600, 600);
    ctx.fillStyle = "rgb(63, 122, 58)";
    ctx.fillRect(0, 600, 1600, 600);
    const made = await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob as Blob), "image/png"));
    return Array.from(new Uint8Array(await made.arrayBuffer()));
  });

async function inHostMode(page: Page, look: string) {
  const faint = await faintRings(
    [
      ["a plate on the table", page.locator(".plate").first()],
      ["a panel's button on the bar", page.locator(".hostbar").getByRole("button", { name: "Menu", exact: true })],
    ],
    look,
  );
  // Without Edit, a dish that households bring is a button: a tap shows their names, and marks the card.
  await page.locator(".hostbar").getByRole("button", { name: "Menu", exact: true }).click();
  const dish = page.locator('.hostpanel[aria-label="Menu"] button.menu-card').first();
  faint.push(...(await faintRings([["a dish on the menu", dish]], look)));
  await dish.click();
  await expect(dish).toHaveAttribute("aria-expanded", "true");
  faint.push(...(await faintRings([["a dish on the menu, open", dish]], look)));
  // With Edit, the picked picture of a dish has a dark mark: the ring goes outside it.
  const menu = page.locator('.hostpanel[aria-label="Menu"]');
  await menu.getByRole("button", { name: "Edit" }).click();
  await menu.locator("button.menu-card:not(.add)").first().click();
  faint.push(...(await faintRings([["the picked picture of a dish", menu.locator('.menu-pictures button[aria-pressed="true"]')]], look)));
  await page.locator(".hostbar").getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  faint.push(...(await faintRings([['the button "Edit" in a panel', panel.getByRole("button", { name: "Edit" })]], look)));
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.getByRole("button", { name: /^When / }).click();
  faint.push(
    ...(await faintRings(
      [
        ["the day", panel.locator('input[type="date"]')],
        ["the time", panel.locator('input[type="time"]')],
      ],
      look,
    )),
  );
  faint.push(...(await faintRings([["the time zone", panel.getByLabel("Time zone")]], look)));
  await panel.getByRole("button", { name: /^Picture / }).click();
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(await aYard(page)) });
  await panel.getByRole("button", { name: "Hide a spot" }).click();
  faint.push(
    ...(await faintRings(
      [
        ["a hidden spot", panel.getByRole("button", { name: /^Hidden spot 1/ })],
        ["the picture's frame for a phone", panel.getByRole("button", { name: /^Move the picture on a phone/ })],
      ],
      look,
    )),
  );
  return faint;
}

for (const key of ONE_KEY_PER_OCCASION) {
  const occasion = occasionOf(key);

  test(`in ${occasion}'s colours the focus ring on a guest's card can be seen in both looks`, async ({ page }) => {
    wearing(key);
    await page.goto(`/?k=${GUEST_CODE}`);
    await expect(page.locator("html")).toHaveAttribute("data-occasion", occasion);
    const faint = await onTheCard(page, "light");
    await switchLook(page);
    faint.push(...(await onTheCard(page, "dark")));
    expect(faint).toEqual([]);
  });

  test(`in ${occasion}'s colours the focus ring in host mode can be seen in both looks`, async ({ page }) => {
    // A household has replied with a dish: the host's table has a plate.
    aStoryEvent();
    wearing(key);
    await openAsHost(page);
    await expect(page.locator("html")).toHaveAttribute("data-occasion", occasion);
    const faint = await inHostMode(page, "light");
    await openAsHost(page);
    await switchLook(page);
    faint.push(...(await inHostMode(page, "dark")));
    expect(faint).toEqual([]);
  });
}

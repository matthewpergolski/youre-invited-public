import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { openAsHost } from "./open-host";

// The host frames a chosen picture for a phone and for a computer, and a guest sees it framed so. The picture is made
// up in the page: four bands across it, so that what a screen shows at its left and right edges says where the
// picture sits.

test.beforeEach(aFreshEvent);

const BANDS = { red: [220, 40, 40], yellow: [240, 220, 40], green: [40, 170, 60], blue: [40, 70, 220] } as const;
type Band = keyof typeof BANDS;
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 760 };

// 1600 by 1000, in four bands of 400 from left to right: red, yellow, green, blue.
const aBandedPicture = (page: Page) =>
  page.evaluate(async (bands) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1600, 1000];
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    Object.values(bands).forEach((colour, nth) => {
      ctx.fillStyle = `rgb(${colour.join(", ")})`;
      ctx.fillRect(nth * 400, 0, 400, 1000);
    });
    const made = await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob as Blob), "image/png"));
    return Array.from(new Uint8Array(await made.arrayBuffer()));
  }, BANDS);

// The band nearest to a colour, or "none" when the colour is no band's (the night behind the picture, a gap).
function bandOf(colour: number[]): Band | "none" {
  const far = (band: Band) => Math.hypot(...BANDS[band].map((part, nth) => part - colour[nth]));
  const nearest = (Object.keys(BANDS) as Band[]).sort((one, other) => far(one) - far(other))[0];
  return far(nearest) < 90 ? nearest : "none";
}

// What the screen shows, as a person sees it, at the left and right edges halfway down, and at the four corners
// of the window: a picture of the page, read point by point.
async function edges(page: Page) {
  const shot = (await page.screenshot()).toString("base64");
  const points: Array<[number, number]> = [
    [0.004, 0.5],
    [0.996, 0.5],
    [0.004, 0.004],
    [0.996, 0.004],
    [0.004, 0.996],
    [0.996, 0.996],
  ];
  const colours = await page.evaluate(
    async ([shot, points]) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${shot}`;
      await picture.decode();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [picture.naturalWidth, picture.naturalHeight];
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.drawImage(picture, 0, 0);
      return (points as Array<[number, number]>).map(([x, y]) =>
        Array.from(ctx.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data.slice(0, 3)),
      );
    },
    [shot, points] as const,
  );
  const [left, right, ...corners] = colours.map(bandOf);
  return { left, right, corners };
}

// What a preview frame in the editor shows at its left and right edges, halfway down.
async function frameEdges(frame: Locator) {
  const colours = await frame.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    const middle = Math.floor(canvas.height / 2);
    return [2, canvas.width - 3].map((x) => Array.from(ctx.getImageData(x, middle, 1, 1).data.slice(0, 3)));
  });
  return colours.map(bandOf);
}

// The things that can stand at a screen's edge in front of the picture, the card too: hidden, so that a test reads
// the picture itself. The picture is not touched.
async function onlyThePicture(page: Page) {
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .bg { visibility: visible !important; }" });
}

async function aGuest(browser: Browser, baseURL: string | undefined, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ ...STILL, baseURL, viewport });
  const page = await context.newPage();
  // The first paint of the picture is noted as the page draws it, before any of the page's code could move it.
  await page.addInitScript(() => {
    const seen = new MutationObserver(() => {
      const bg = document.querySelector(".bg");
      if (!bg) return;
      const look = getComputedStyle(bg);
      (window as unknown as { firstFrame: string }).firstFrame = `${look.backgroundPosition} | ${look.scale} | ${look.transformOrigin}`;
      seen.disconnect();
    });
    seen.observe(document, { childList: true, subtree: true });
  });
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  return page;
}

async function openTheEditor(page: Page) {
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.getByRole("button", { name: /^Picture / }).click();
  return panel;
}

const press = async (thing: Locator, key: string, times: number) => {
  for (let n = 0; n < times; n += 1) await thing.press(key);
};

test("the host frames a picture for a phone and for a computer, by keys, a drag, and Zoom; it is in the draft, back after a reload, and a guest sees it so after Save", async ({ page, browser, baseURL }, info) => {
  const onAPhone = info.project.name.endsWith("phone");
  await openAsHost(page);
  const banded = await aBandedPicture(page);
  const panel = await openTheEditor(page);
  await panel.locator('input[type="file"]').setInputFiles({ name: "bands.png", mimeType: "image/png", buffer: Buffer.from(banded) });
  const phoneFrame = panel.getByRole("img", { name: "On a phone: the part of the picture behind the card" });
  const computerFrame = panel.getByRole("img", { name: "On a computer: the part of the picture behind the card" });
  // At first, each screen shows the picture's middle, as before: a phone its two middle bands, a computer all four.
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["yellow", "green"]);
  await expect.poll(() => frameEdges(computerFrame)).toEqual(["red", "blue"]);

  // A drag to the left moves the picture left, to its right edge, and no further.
  const phoneMover = panel.getByRole("button", { name: "Move the picture on a phone: drag it, or use the arrow keys" });
  await phoneMover.scrollIntoViewIfNeeded();
  const at = (await phoneMover.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2 - 600, at.y + at.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["green", "blue"]);
  // Reset puts it in the middle again.
  await panel.getByRole("button", { name: "Reset on a phone" }).click();
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["yellow", "green"]);
  // The arrow keys move it the way they point: to the right, until its left edge shows.
  await press(phoneMover, "ArrowRight", 12);
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["red", "yellow"]);
  // Zoom stops at the size that fills the screen: no smaller, so no gap.
  const phoneZoom = panel.getByRole("slider", { name: "Zoom on a phone" });
  await press(phoneZoom, "ArrowLeft", 3);
  await press(phoneZoom, "Home", 1);
  await expect(phoneZoom).toHaveValue("1");
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["red", "yellow"]);

  // The computer is framed on its own: twice as large, then moved left to the picture's right edge.
  await panel.getByRole("slider", { name: "Zoom on a computer" }).fill("2");
  await expect.poll(() => frameEdges(computerFrame)).toEqual(["yellow", "green"]);
  await press(panel.getByRole("button", { name: /^Move the picture on a computer/ }), "ArrowLeft", 12);
  await expect.poll(() => frameEdges(computerFrame)).toEqual(["green", "blue"]);
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["red", "yellow"]);
  // The page did not grow sideways for the controls.
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // On the page, in this browser only: the host sees the framing of this screen's shape.
  const seen = onAPhone ? { left: "red", right: "yellow" } : { left: "green", right: "blue" };
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
  await onlyThePicture(page);
  await expect.poll(async () => ({ ...(await edges(page)), corners: undefined })).toEqual({ ...seen, corners: undefined });

  // A reload brings the draft back, framed the same; the editor opens as the host left it.
  await page.reload();
  await expect(page.getByText(/Your unsaved changes are back/)).toBeVisible();
  await onlyThePicture(page);
  await expect.poll(async () => ({ ...(await edges(page)), corners: undefined })).toEqual({ ...seen, corners: undefined });
  await page.reload();
  await expect(page.getByText(/Your unsaved changes are back/)).toBeVisible();
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const again = page.locator('.hostpanel[aria-label="Event"]');
  await again.getByRole("button", { name: /^Picture / }).click();
  await expect(again.getByRole("slider", { name: "Zoom on a computer" })).toHaveValue("2");
  await expect.poll(() => frameEdges(again.getByRole("img", { name: "On a phone: the part of the picture behind the card" }))).toEqual(["red", "yellow"]);
  await again.getByRole("button", { name: "Try it on the page" }).click();

  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

  // A guest on a phone and a guest on a computer each see the host's framing for their screen, from the first paint,
  // with the picture over the whole window.
  for (const [viewport, expected] of [
    [PHONE, { left: "red", right: "yellow" }],
    [COMPUTER, { left: "green", right: "blue" }],
  ] as const) {
    const guest = await aGuest(browser, baseURL, viewport);
    await onlyThePicture(guest);
    await expect.poll(async () => (await edges(guest)).left).toBe(expected.left);
    const shown = await edges(guest);
    expect(shown.right).toBe(expected.right);
    expect(shown.corners).not.toContain("none");
    const first = await guest.evaluate(() => (window as unknown as { firstFrame?: string }).firstFrame);
    const now = await guest.locator(".bg").evaluate((bg) => {
      const look = getComputedStyle(bg);
      return `${look.backgroundPosition} | ${look.scale} | ${look.transformOrigin}`;
    });
    expect(first).toBe(now);
    expect(await guest.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await guest.context().close();
  }
});

test("the host frames the picture in use again, with no new file: it opens framed as saved, and after Save a guest sees the new framing; the file is the same", async ({ page, browser, baseURL }, info) => {
  const onAPhone = info.project.name.endsWith("phone");
  await openAsHost(page);
  const banded = await aBandedPicture(page);
  const phoneImg = 'On a phone: the part of the picture behind the card';
  const computerImg = 'On a computer: the part of the picture behind the card';
  // The host's own picture, saved with the phone's framing at the picture's left edge.
  let panel = await openTheEditor(page);
  await panel.locator('input[type="file"]').setInputFiles({ name: "bands.png", mimeType: "image/png", buffer: Buffer.from(banded) });
  await expect.poll(() => frameEdges(panel.getByRole("img", { name: phoneImg }))).toEqual(["yellow", "green"]);
  await press(panel.getByRole("button", { name: /^Move the picture on a phone/ }), "ArrowRight", 12);
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

  // The file in use, as guests get it.
  panel = await openTheEditor(page);
  const address = (await panel.getByRole("link", { name: "Download this picture" }).getAttribute("href")) as string;
  const before = await (await page.request.get(address)).body();

  // Frame this picture: the editor opens on the picture in use, framed as it was saved.
  await panel.getByRole("button", { name: "Frame this picture" }).click();
  const phoneFrame = panel.getByRole("img", { name: phoneImg });
  const computerFrame = panel.getByRole("img", { name: computerImg });
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["red", "yellow"]);
  await expect.poll(() => frameEdges(computerFrame)).toEqual(["red", "blue"]);
  await expect(panel.getByLabel("Evening look")).toHaveCount(0);
  // The phone now shows the picture's right edge; the computer, twice as large, its left half.
  await press(panel.getByRole("button", { name: /^Move the picture on a phone/ }), "ArrowLeft", 24);
  await expect.poll(() => frameEdges(phoneFrame)).toEqual(["green", "blue"]);
  await panel.getByRole("slider", { name: "Zoom on a computer" }).fill("2");
  await press(panel.getByRole("button", { name: /^Move the picture on a computer/ }), "ArrowRight", 12);
  await expect.poll(() => frameEdges(computerFrame)).toEqual(["red", "yellow"]);
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  const changes = page.getByRole("group", { name: "Your changes" });
  await expect(changes).toBeVisible();
  const seen = onAPhone ? { left: "green", right: "blue" } : { left: "red", right: "yellow" };
  // Only the picture shows while it is read, and then the page again, for Save.
  const hidden = await page.addStyleTag({ content: "body * { visibility: hidden !important; } .bg { visibility: visible !important; }" });
  await expect.poll(async () => ({ ...(await edges(page)), corners: undefined })).toEqual({ ...seen, corners: undefined });
  await hidden.evaluate((style) => style.remove());
  await changes.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

  // A guest on a phone and a guest on a computer each see the new framing for their screen, from the first paint.
  for (const [viewport, expected] of [
    [PHONE, { left: "green", right: "blue" }],
    [COMPUTER, { left: "red", right: "yellow" }],
  ] as const) {
    const guest = await aGuest(browser, baseURL, viewport);
    await onlyThePicture(guest);
    await expect.poll(async () => (await edges(guest)).left).toBe(expected.left);
    const shown = await edges(guest);
    expect(shown.right).toBe(expected.right);
    expect(shown.corners).not.toContain("none");
    const first = await guest.evaluate(() => (window as unknown as { firstFrame?: string }).firstFrame);
    const now = await guest.locator(".bg").evaluate((bg) => {
      const look = getComputedStyle(bg);
      return `${look.backgroundPosition} | ${look.scale} | ${look.transformOrigin}`;
    });
    expect(first).toBe(now);
    await guest.context().close();
  }

  // The file is the one from before: the same address, the same bytes.
  panel = await openTheEditor(page);
  await expect(panel.getByRole("link", { name: "Download this picture" })).toHaveAttribute("href", address);
  expect(Buffer.compare(await (await page.request.get(address)).body(), before)).toBe(0);
});

test("at the largest zoom and the far edge of the picture, every corner of the screen still shows the picture", async ({ page }) => {
  await openAsHost(page);
  const banded = await aBandedPicture(page);
  const panel = await openTheEditor(page);
  await panel.locator('input[type="file"]').setInputFiles({ name: "bands.png", mimeType: "image/png", buffer: Buffer.from(banded) });
  for (const screen of ["phone", "computer"]) {
    const zoom = panel.getByRole("slider", { name: `Zoom on a ${screen}` });
    await press(zoom, "End", 1);
    await press(zoom, "ArrowRight", 3);
    await expect(zoom).toHaveValue("3");
    const mover = panel.getByRole("button", { name: new RegExp(`^Move the picture on a ${screen}`) });
    await press(mover, "ArrowLeft", 25);
    await press(mover, "ArrowDown", 25);
  }
  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
  await onlyThePicture(page);
  // The far right of the picture, three times as large: blue at the right edge, and the picture at every corner.
  await expect.poll(async () => (await edges(page)).right).toBe("blue");
  const shown = await edges(page);
  expect(shown.left).not.toBe("none");
  const [topLeft, topRight, bottomLeft, bottomRight] = shown.corners;
  expect([topRight, bottomRight]).toEqual(["blue", "blue"]);
  expect([topLeft, bottomLeft]).not.toContain("none");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

import { type Browser, expect, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { guestHeaders, openAsHost } from "./open-host";

// An answer that comes after the host has moved on belongs to what the host left. It must not change what the host
// sees now. Each test holds the answer, takes the host's next step, then lets the answer land.

test.beforeEach(aFreshEvent);

// A request to `path` waits until the test lets it go.
async function holdRequest(page: Page, path: string) {
  let letGo = () => {};
  const held = new Promise<void>((go) => {
    letGo = go;
  });
  const asked = new Promise<void>((seen) =>
    page.route(path, async (route) => {
      seen();
      await held;
      await route.continue();
    }),
  );
  return { asked, letGo };
}

async function aGuestReplies(browser: Browser, baseURL: string | undefined, reply: Record<string, unknown>) {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...reply, stamp }, headers: await guestHeaders(page) });
  expect(sent.status()).toBe(200);
  await page.context().close();
}

test("the host removes a question and opens another before the answer comes: that question stays open", async ({ page }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const controls = page.locator(".menu-controls");
  await page.getByRole("button", { name: "+ Add a question" }).click();
  await controls.getByLabel("A new question").fill("Will you stay over?");
  await controls.getByLabel("A new question").press("Enter");
  const question = (words: string) => page.locator("button.question-line", { hasText: words });
  await expect(question("Will you stay over?")).toHaveCount(1);
  await question("Will you stay over?").click();

  const removing = await holdRequest(page, "**/api/host/questions");
  await controls.getByRole("button", { name: "Remove" }).click();
  await removing.asked;
  await question("Last name").click();
  await expect(question("Last name")).toHaveAttribute("aria-expanded", "true");
  removing.letGo();

  await expect(question("Will you stay over?")).toHaveCount(0);
  await expect(question("Last name")).toHaveAttribute("aria-expanded", "true");
  await expect(controls.getByLabel("The words")).toHaveValue("Last name");
});

test("the host deletes the reply on view and views another family before the answer comes: that family stays on view", async ({ page, browser, baseURL }) => {
  await aGuestReplies(browser, baseURL, { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"] });
  await aGuestReplies(browser, baseURL, { coming: true, household: "Rowan", headcount: 3, names: "Tom, Ann, Lee", dishes: ["rolls"] });
  page.on("dialog", (dialog) => dialog.accept());
  await openAsHost(page);
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await page.getByRole("button", { name: /^Birch/ }).click();
  await page.getByRole("button", { name: "See what the Birch family sees" }).click();
  await expect(page.getByText("You are seeing what the Birch family sees.")).toBeVisible();

  const deleting = await holdRequest(page, "**/api/host/delete");
  await page.getByRole("button", { name: "Delete the Birch reply" }).click();
  await deleting.asked;
  await page.getByRole("button", { name: /^Rowan/ }).click();
  await page.getByRole("button", { name: "See what the Rowan family sees" }).click();
  await expect(page.getByText("You are seeing what the Rowan family sees.")).toBeVisible();
  deleting.letGo();

  await expect(page.getByRole("button", { name: /^Birch/ })).toHaveCount(0);
  await expect(page.getByText("You are seeing what the Rowan family sees.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to the table" })).toBeVisible();
});

test("the host tries a picture and presses Not this one before it is made: the draft does not get it", async ({ page }) => {
  // The browser makes the JPEG late: the test holds each one until it lets it go.
  await page.addInitScript(() => {
    const make = HTMLCanvasElement.prototype.toBlob;
    const waiting: Array<() => void> = [];
    let made = 0;
    Object.assign(window, {
      jpegsAsked: () => waiting.length,
      jpegsMade: () => made,
      letJpegsGo: () => waiting.splice(0).forEach((go) => go()),
    });
    HTMLCanvasElement.prototype.toBlob = function (done: BlobCallback, type?: string, quality?: number) {
      if (type !== "image/jpeg") return make.call(this, done, type, quality);
      const landed: BlobCallback = (blob) => {
        done(blob);
        made += 1;
      };
      waiting.push(() => make.call(this, landed, type, quality));
    };
  });
  await openAsHost(page);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator(".hostpanel");
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.locator(".event-rows").getByRole("button", { name: /^Picture/ }).click();
  const yard = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1600, 1200];
    const brush = canvas.getContext("2d") as CanvasRenderingContext2D;
    brush.fillStyle = "rgb(207, 227, 245)";
    brush.fillRect(0, 0, 1600, 1200);
    const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    return Array.from(new Uint8Array(await (made as Blob).arrayBuffer()));
  });
  await panel.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: Buffer.from(yard) });

  await panel.getByRole("button", { name: "Try it on the page" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { jpegsAsked: () => number }).jpegsAsked())).toBe(1);
  await panel.getByRole("button", { name: "Not this one" }).click();
  await expect(panel.getByRole("button", { name: "Try it on the page" })).toHaveCount(0);
  await expect(panel.getByRole("link", { name: "Download this picture" })).toBeVisible();
  await page.evaluate(() => (window as unknown as { letJpegsGo: () => void }).letJpegsGo());
  await expect.poll(() => page.evaluate(() => (window as unknown as { jpegsMade: () => number }).jpegsMade())).toBe(1);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));

  await expect(panel.getByRole("link", { name: "Download this picture" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
});

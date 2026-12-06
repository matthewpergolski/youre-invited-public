import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { MAIL_FOLDER } from "../playwright.config";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption stays
// on the screen until what it promises has happened: a caption takes a few seconds to reach the screen, so a wait
// before it cannot time it.

const stillPage = (page: Page) => page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

// The raccoon has slid and is up and running again. It slides once in each pass, from 3.8 s to 5.0 s of the pass's
// 9 s, while it is on the screen. This never waits for the next pass.
const slideDone = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const slide = document.querySelector(".strutter.go .gdb-slide")?.getAnimations()[0];
      return Number(slide?.currentTime ?? 0) >= 5300;
    },
    null,
    { timeout: 30_000 },
  );

// The sparrow's bubble is on the screen, clear of the card and above the caption bar, 120 high. On a phone the card
// fills the width, so the bubble shows only between the card's foot and the bar. The sparrow falls in a loop of its
// own, about 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const sparrowInSight = (page: Page) =>
  page.waitForFunction(
    (until) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches || Date.now() > until) return true;
      const card = document.querySelector(".card")?.getBoundingClientRect();
      const says = document.querySelector(".leaf .speech")?.getBoundingClientRect();
      const clear = card && says && (says.top > card.bottom || says.left > card.right || says.right < card.left);
      return Boolean(clear && says.top > 0 && says.bottom < innerHeight - 120);
    },
    Date.now() + 21_000,
    { timeout: 30_000 },
  );

// In the corner's 5 s turn, the first mouse is up from 0.35 s to 0.65 s, and the third from 1.05 s to 1.35 s. This
// holds the caption until the wave has gone along the row: at most one turn and a half.
const waveDone = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .gdb-fan-1")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 5000;
      const seen = window as unknown as { waved?: boolean };
      if (at > 300 && at < 700) seen.waved = true;
      return Boolean(seen.waved) && at > 1400 && at < 2600;
    },
    null,
    { timeout: 20_000 },
  );

// The HTML part of the newest email the stand-in took. Python writes it as quoted-printable.
function newestHtml(): string {
  const newest = readdirSync(MAIL_FOLDER)
    .filter((name) => name.endsWith(".eml"))
    .sort()
    .at(-1);
  if (!newest) throw new Error("The stand-in took no email.");
  const message = readFileSync(join(MAIL_FOLDER, newest), "latin1");
  const part =
    /Content-Type: text\/html; charset="utf-8"\r?\nContent-Transfer-Encoding: quoted-printable\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)\r?\n--/.exec(
      message,
    );
  if (!part) throw new Error("The email has no HTML part.");
  const bytes = part[1].replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  return Buffer.from(bytes, "latin1").toString("utf8");
}

demo(
  "a host gives the invitation the baseball game-day look, and a raccoon in a cap runs across and slides",
  {
    tldr: "A host can dress the invitation for a ball game: baseballs and ballpark snacks fall, and a raccoon in a cap runs across and slides.",
    who: "It is for a family that gets together to watch a ball game.",
    how: [
      "The host picks Game day: baseball in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, a squirrel in a catcher's mitt holds up a ticket by Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host asks the family over to watch the ball game. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Game day: baseball. Only the host's page changes for now.", theme);
    await pickLook(panel, "Game day: baseball");
    await expect(page.locator(".strutter .speech")).toHaveText("Batter up!");
    await say("Popcorn, ketchup, and mustard. The tiles take turns in box-seat blue and ketchup red.", page.locator(".bigcount-tiles"));

    await event.click();
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("Press Save, and the guests get it too.", save);
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    const replies = page.getByRole("button", { name: "Replies", exact: true });
    await say("Each reply also comes to the host by email. Open Replies, and send a test email.", replies);
    await replies.click();
    const send = page.getByRole("button", { name: "Send a test email" });
    await send.click();
    await expect(page.locator(".email-note")).toHaveText("The test email went.");
    const html = newestHtml();
    await page.route("**/the-test-email", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
    await page.goto("/the-test-email");
    await page.unroute("**/the-test-email");
    await expect(page.getByRole("heading", { name: "Harvest Supper" })).toBeVisible();
    await expect(page.locator('img[src*="/preview/game-day-baseball.gif"]')).toBeVisible();
    await say("The email wears the look. The raccoon slides into the base in its cap.", page.locator("img").first());
    await say("The dust flies up, it waves, and it swishes its tail.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("game-day-baseball");
    await say("A guest opens it. A raccoon in a cap runs across the bottom. Watch it near the middle.");
    await slideDone(page);
    await say("It slides in a cloud of dust, and gets up and runs on. A foot that is down never slips.");
    await say("Baseballs, peanuts, caps, and popcorn fall. A sparrow in a bag calls: Get your peanuts!");
    await sparrowInSight(page);
    await say("In the corner, three mice sit on the bleachers. Watch them.", page.locator("svg.pumpkin"));
    await waveDone(page);
    await say("They do the wave, one after the other. A kernel pops out of the popcorn.", page.locator("svg.pumpkin"));

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees the mice sit still, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a night game under the lights.", dark);
    await dark.click();

    await say("The guest says yes.", page.getByText("Yes", { exact: true }));
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();

    const thanks = page.getByRole("heading", { name: "Thank you" });
    await expect(thanks).toBeVisible();
    const squirrel = page.locator(".thanks-head .thanks-turkey");
    await expect(squirrel.locator("text")).toHaveText(["SEE YOU AT", "FIRST PITCH!"]);
    await say("Beside Thank you, a squirrel in a catcher's mitt nibbles a peanut. Its ticket says: See you at first pitch!", squirrel);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who cannot come gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(squirrel.locator("text")).toHaveText(["RAIN CHECK?", "NEXT TIME!"]);
    await say("Now the ticket says: Rain check? Next time! The host's words and menu stay the host's own.", squirrel);
  },
  { as: "host" },
);

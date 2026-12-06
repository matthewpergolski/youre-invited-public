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

// The tortoise has wound up, thrown its paper plane, and the plane has glided off. It does so once in each pass, from
// 4.0 s to 5.0 s of the pass's 9 s, while the chair is on the screen. This never waits for the next pass.
const planeThrown = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const plane = document.querySelector(".strutter.go .rt-plane")?.getAnimations()[0];
      return Number(plane?.currentTime ?? 0) >= 5200;
    },
    null,
    { timeout: 30_000 },
  );

// The sloth's bubble is on the screen, clear of the card and above the caption bar, 120 high. On a phone the card fills
// the width, so the bubble shows only between the card's foot and the bar. The sloth falls in a loop of its own, about
// 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const slothInSight = (page: Page) =>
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

// In the corner's 7 s turn, the fish is out of the water from 1.0 s to 2.5 s, and the float dips at 4.2 s and 4.8 s.
// This holds the caption until the fish has jumped and the float has dipped: at most one turn and a half.
const fishJumped = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .rt-fish")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 7000;
      const seen = window as unknown as { fishJumped?: boolean };
      if (at > 1300 && at < 2200) seen.fishJumped = true;
      return Boolean(seen.fishJumped) && at > 5200;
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
  "a host gives the invitation the retirement look, and a tortoise rolls across in a deckchair on wheels",
  {
    tldr: "A host can dress the invitation for a retirement party: calendar pages and paper planes fall, and a tortoise rolls by in a deckchair.",
    who: "It is for a family that gets together to cheer on someone who has just retired.",
    how: [
      "The host picks Retirement in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, the tortoise in its sun hat holds up a sign beside Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is planning a retirement party for the family. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Retirement. Only the host's page changes for now.", theme);
    await pickLook(panel, "Retirement");
    await expect(page.locator(".strutter .speech")).toHaveText("No more alarm clocks!");
    await say(
      "Olive green, sky blue, and sunshine: a lazy afternoon. The tiles take turns in olive and sky.",
      page.locator(".bigcount-tiles"),
    );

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
    await expect(page.locator('img[src*="/preview/retirement.gif"]')).toBeVisible();
    await say("The email wears the look. The tortoise naps in its deckchair, and the alarm clock rings.", page.locator("img").first());
    await say("It jumps, then tips its hat down over its eyes, and naps on.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("retirement");
    await say("A guest opens it. A tortoise in a sun hat rolls by in a deckchair on wheels. Watch it throw its paper plane.");
    await planeThrown(page);
    await say("The wheels turn as far as the chair rolls, on a phone or a computer, so they never skid.");
    await say("Calendar pages fall, and Monday is crossed out. A sloth naps on a paper plane, and says: Five more minutes!");
    await slothInSight(page);
    await say(
      "In the corner, a Gone fishing sign sways. A fish jumps, and then something nibbles at the line.",
      page.locator("svg.pumpkin"),
    );
    await fishJumped(page);

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees a still sign, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a warm summer evening on the porch.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Thanks a bunch!|Time to put my feet up!/);
    await say("Beside Thank you, the tortoise in its sun hat holds up a sign. It says: See you there!", page.locator(".thanks-turkey"));
    await say("A guest who cannot come sees: We'll miss you. The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

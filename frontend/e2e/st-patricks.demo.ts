import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { MAIL_FOLDER } from "../playwright.config";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption stays
// on the screen until what it promises has happened: a caption takes a few seconds to reach the screen, so a wait
// before it cannot time it.

const still = (page: Page) => page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

// The balloon is past the middle of its pass, or its pass is over. It never waits for the next pass.
const balloonFloatedBy = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const pass = document
        .querySelector(".strutter")
        ?.getAnimations()
        .find((move) => (move as CSSAnimation).animationName === "strut");
      return Number(pass?.currentTime ?? 0) >= 5000;
    },
    null,
    { timeout: 30_000 },
  );

// The ladybug's bubble is on the screen, clear of the card and above the caption bar, about 120 high. The ladybug falls
// in a loop of its own, so this holds the caption until it comes into sight, and gives up after 25 s.
const ladybugInSight = (page: Page) =>
  page.waitForFunction(
    (until) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches || Date.now() > until) return true;
      const card = document.querySelector(".card")?.getBoundingClientRect();
      const says = document.querySelector(".leaf .speech")?.getBoundingClientRect();
      const clear = card && says && (says.top > card.bottom || says.left > card.right || says.right < card.left);
      return Boolean(clear && says.top > 0 && says.bottom < innerHeight - 140);
    },
    Date.now() + 25_000,
    { timeout: 30_000 },
  );

// The coin hops from 54% to 66% of the pot's 10 s turn. The caption has been on the screen for its words, about 5 s:
// when the turn is now past 70%, or not yet at 15%, the hop came under it. Otherwise this holds the caption until the
// coin has landed.
const coinFlipped = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .sp-hop")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 10000;
      return at > 7000 || at < 1500;
    },
    null,
    { timeout: 12_000 },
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
  "a host gives the invitation the St. Patrick's Day look, and a frog floats by in a rainbow balloon",
  {
    tldr: "A host can dress the invitation for St. Patrick's Day: shamrocks and gold fall, and a frog floats by in a rainbow balloon.",
    who: "It is for a host who is giving a St. Patrick's Day party, and for the guests.",
    how: [
      "The host picks St. Patrick's Day in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, a frog in a green hat says Ribbit! Ribbit!",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is giving a St. Patrick's Day party. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick St. Patrick's Day. Only the host's page changes for now.", theme);
    await pickLook(panel, "St. Patrick's Day");
    await expect(page.locator(".strutter .speech")).toHaveText("Follow the rainbow!");
    await say("Cream and emerald green, with gold. The countdown tiles turn green and copper.", page.locator(".bigcount-tiles"));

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
    await expect(page.locator('img[src*="/preview/st-patricks.gif"]')).toBeVisible();
    await say("The email wears the look. At the top, the balloon floats past, and the frog dances a jig.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("st-patricks");
    await say("Now a guest opens the invitation. A frog in a green hat floats in, in a rainbow balloon.");
    await balloonFloatedBy(page);
    await say("Shamrocks, gold coins, and lucky horseshoes fall. A ladybug on a clover says: Lucky me!");
    await ladybugInSight(page);
    await say("In the corner, a rainbow ends in a pot of gold. Watch the coin on top hop and spin.", page.locator("svg.pumpkin"));
    await coinFlipped(page);

    // The page holds still for this caption, as it does for a guest who asks for less motion.
    const wasStill = await still(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees a still page: nothing falls, and the pot keeps still.");
    await page.emulateMedia({ reducedMotion: wasStill ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a green night, with gold words.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Ribbit! Ribbit!|Thank you, and good luck!/);
    await say("Beside Thank you, the frog holds up a four-leaf clover, and says Ribbit! Ribbit!", page.locator(".thanks-turkey"));
    await say("The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

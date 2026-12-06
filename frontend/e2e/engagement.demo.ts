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

// The ring box has popped open and shut again. It opens once in each pass, from 3.0 s to 5.4 s of the pass's 9 s,
// while the puppy is in the middle of the screen. This never waits for the next pass.
const ringShown = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const lid = document.querySelector(".strutter.go .en-lid")?.getAnimations()[0];
      return Number(lid?.currentTime ?? 0) >= 5500;
    },
    null,
    { timeout: 30_000 },
  );

// The otter pup's bubble is on the screen, clear of the card and above the caption bar, 120 high. On a phone the card
// fills the width, so the bubble shows only between the card's foot and the bar. The pup falls in a loop of its
// own, about 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const pupInSight = (page: Page) =>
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

// In the glasses' 6 s turn, they meet at 3.84 s and again at 4.32 s, and stand on the tray again from 4.8 s. This
// holds the caption until they have clinked while it showed, and set down: at most one turn and a half.
const glassesClinked = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .en-tip-left")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 6000;
      const seen = window as unknown as { glassesClinked?: boolean };
      if (at > 3800 && at < 4400) seen.glassesClinked = true;
      return Boolean(seen.glassesClinked) && at > 4900;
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
  "a host gives the invitation the engagement party look, and a puppy trots across with the ring",
  {
    tldr: "A host can dress the invitation for an engagement party: sparkles and bubbles fall, and a puppy trots by with the ring.",
    who: "It is for a family that gets together to celebrate a couple's engagement.",
    how: [
      "The host picks Engagement party in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, two otters hold up a sign beside Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is planning an engagement party for the family. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Engagement party. Only the host's page changes for now.", theme);
    await pickLook(panel, "Engagement party");
    await expect(page.locator(".strutter .speech")).toHaveText("Special delivery!");
    await say(
      "Lemon cream and periwinkle blue. The countdown tiles take turns in periwinkle and raspberry pink.",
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
    await expect(page.locator('img[src*="/preview/engagement.gif"]')).toBeVisible();
    await say("The email wears the look. The puppy trots past, then the otters hop, and one waves.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("engagement");
    await say("A guest opens it. A puppy trots by with the ring box. Watch it pop open.");
    await ringShown(page);
    await say("Sparkles and bubbles fall. An otter pup floats down, blowing bubbles, and says: Congrats, you two!");
    await pupInSight(page);
    await say("In the corner, two glasses of pink lemonade. Watch them lift and clink.", page.locator("svg.pumpkin"));
    await glassesClinked(page);

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees still glasses, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a periwinkle night, with lemon yellow.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Otterly grateful!|You make us so happy!/);
    await say("Beside Thank you, two otters hold paws, and hold up a sign. It says: See you there!", page.locator(".thanks-turkey"));
    await say("A guest who cannot come sees: We'll miss you. The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

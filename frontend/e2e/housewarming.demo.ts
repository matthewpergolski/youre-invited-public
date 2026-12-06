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

// The snail's door has opened, and the heart has floated out and up. It does so once in each pass, from 3.4 s to 5.1 s
// of the pass's 9 s, while the snail is on the screen. This never waits for the next pass.
const heartOut = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const heart = document.querySelector(".strutter.go .hw-heart")?.getAnimations()[0];
      return Number(heart?.currentTime ?? 0) >= 5200;
    },
    null,
    { timeout: 30_000 },
  );

// The mouse's bubble is on the screen, clear of the card and above the caption bar, 120 high. On a phone the card fills
// the width, so the bubble shows only between the card's foot and the bar. The mouse falls in a loop of its own, about
// 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const mouseInSight = (page: Page) =>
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

// In the corner's 8 s turn, the paw is out of the hole from 4.3 s to 6.1 s, and bats the leaf at about 5 s. This holds
// the caption until the paw has been out and gone back in: at most one turn and a half.
const pawBatted = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .hw-paw")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 8000;
      const seen = window as unknown as { pawBatted?: boolean };
      if (at > 4700 && at < 5600) seen.pawBatted = true;
      return Boolean(seen.pawBatted) && at > 6300;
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
  "a host gives the invitation the housewarming look, and a snail walks across with its house on its back",
  {
    tldr: "A host can dress the invitation for a housewarming: keys and moving boxes fall, and a snail glides by with its house on its back.",
    who: "It is for a family that asks everyone over to see their new home.",
    how: [
      "The host picks Housewarming in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, a cat in a moving box sits behind a doormat beside Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host has a new home, and asks the family over. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Housewarming. Only the host's page changes for now.", theme);
    await pickLook(panel, "Housewarming");
    await expect(page.locator(".strutter .speech")).toHaveText("Home sweet home!");
    await say("Brick, honey, and linen: a warm, lived-in home. The tiles take turns in brick and honey.", page.locator(".bigcount-tiles"));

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
    await expect(page.locator('img[src*="/preview/housewarming.gif"]')).toBeVisible();
    await say(
      "The email wears the look. The snail has its house on its back, and waves its eye stalks hello.",
      page.locator("img").first(),
    );
    await say("Its front door swings open and shut, and a heart beats over the chimney.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("housewarming");
    await say("A guest opens it. A snail glides across with its whole house on its back. Watch its front door.");
    await heartOut(page);
    await say("Its door swings open, and a heart floats out of the doorway. The chimney puffs as it goes.");
    await say("Keys, house plants, and moving boxes fall. A mouse peeks out of a box, and asks: Mind if I move in?");
    await mouseInSight(page);
    await say("In the corner, a plant sits on a moving box. Watch the hole in the side of the box.", page.locator("svg.pumpkin"));
    await pawBatted(page);
    await say("A paw comes out, and bats the trailing leaf.", page.locator("svg.pumpkin"));

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees a still plant, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a cosy evening in.", dark);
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
    const cat = page.locator(".thanks-head .thanks-turkey");
    await expect(cat.locator("text")).toHaveText(["COME ON", "IN!"]);
    await say("Beside Thank you, a cat sits in a moving box, behind a doormat. It says: Come on in!", cat);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who cannot come gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(cat.locator("text")).toHaveText(["VISIT", "SOON!"]);
    await say("Now the doormat says: Visit soon! The host's words and menu stay the host's own.", cat);
  },
  { as: "host" },
);

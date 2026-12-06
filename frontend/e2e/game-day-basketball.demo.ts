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

// The kangaroo has gone up for its dunk, in the middle of the screen, and has landed. It dunks once in each pass, so
// this holds the caption until the leaper has shown and gone: at most until the page's next walk, 26 s after the one before.
const dunkDone = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const leap = document.querySelector<SVGGElement>(".strutter.go .gdh-leap");
      const seen = window as unknown as { dunked?: boolean };
      if (leap?.style.opacity === "1") seen.dunked = true;
      return Boolean(seen.dunked) && leap?.style.opacity === "0";
    },
    null,
    { timeout: 40_000 },
  );

// A caption is spoken before `dunkDone` starts to look. This starts to look first, so a dunk under the caption counts
// too.
const watchDunk = (page: Page) =>
  page.evaluate(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = window as unknown as { dunked?: boolean };
    const look = () => {
      if (document.querySelector<SVGGElement>(".strutter.go .gdh-leap")?.style.opacity === "1") seen.dunked = true;
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });

// The hamster's bubble is on the screen, clear of the card and above the caption bar, 120 high. On a phone the card
// fills the width, so the bubble shows only between the card's foot and the bar. The hamster falls in a loop of its
// own, about 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const hamsterInSight = (page: Page) =>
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

// In the corner's 6 s turn, the ball is in the air from 0.6 s, drops through the net at about 2.6 s, and is gone at 4.6
// s. This holds the caption until the ball has gone through: at most one turn and a half.
const swishDone = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .gdh-shot")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 6000;
      const seen = window as unknown as { shot?: boolean };
      if (at > 700 && at < 1500) seen.shot = true;
      return Boolean(seen.shot) && at > 3300 && at < 4400;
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
  "a host gives the invitation the basketball game-day look, and a kangaroo dribbles across and goes up for a dunk",
  {
    tldr: "A host can dress the invitation for a basketball game: balls and snacks fall, and a kangaroo dribbles across and dunks.",
    who: "It is for a family that gets together to watch a basketball game.",
    how: [
      "The host picks Game day: basketball in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, a giraffe with a ball on its head stands over a banner.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host asks the family over to watch the big game. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Game day: basketball. Only the host's page changes for now.", theme);
    await pickLook(panel, "Game day: basketball");
    await expect(page.locator(".strutter .speech")).toHaveText("Game on!");
    await say("A peach card, like a new ball. The tiles take turns in berry and ball orange.", page.locator(".bigcount-tiles"));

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
    await expect(page.locator('img[src*="/preview/game-day-basketball.gif"]')).toBeVisible();
    await say("The email wears the look. The kangaroo is up at the hoop with the ball.", page.locator("img").first());
    await say("It pushes the ball down over the rim, and the net swishes.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("game-day-basketball");
    await watchDunk(page);
    await say("A guest opens it. Watch the kangaroo dunk in the middle: it leaps, hangs, and slams the ball down.");
    await dunkDone(page);
    await say("It lands and dribbles on. The ball hits the floor as its feet touch down. A joey rides in its pouch.");
    await say("Balls, sneakers, and orange slices fall. A hamster in a high-top calls: Nothing but net!");
    await hamsterInSight(page);
    await say("In the corner is a hoop. Watch it.", page.locator("svg.pumpkin"));
    await swishDone(page);
    await say("A ball arcs in and drops through. The net swishes, and the ball bounces.", page.locator("svg.pumpkin"));

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees the hoop keep still, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: the gym at night, under its lights.", dark);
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
    const giraffe = page.locator(".thanks-head .thanks-turkey");
    await expect(giraffe.locator("text")).toHaveText(["SEE YOU AT", "TIP-OFF!"]);
    await say("Beside Thank you, a giraffe keeps a ball on its head. Its banner says: See you at tip-off!", giraffe);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who cannot come gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(giraffe.locator("text")).toHaveText(["NEXT GAME,", "FOR SURE!"]);
    await say("Now the banner says: Next game, for sure! The host's words and menu stay the host's own.", giraffe);
  },
  { as: "host" },
);

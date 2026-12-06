import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { MAIL_FOLDER } from "../playwright.config";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption waits
// until what it promises is on the screen.
const corkInView = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const ride = document.querySelector(".strutter");
      const passing = ride
        ?.getAnimations()
        .some((move) => (move as CSSAnimation).animationName === "strut" && move.playState === "running");
      const { left, right } = ride?.getBoundingClientRect() ?? { left: -1, right: 0 };
      return Boolean(passing) && left >= 0 && right <= innerWidth;
    },
    null,
    { timeout: 90_000 },
  );

// The clock strikes at two thirds of its 14 s turn: wait until the strike is a few seconds away.
const nearMidnight = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const minute = document.querySelector("svg.pumpkin .nye-minute");
      const turn = minute?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 14000;
      return at > 6500 && at < 7600;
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
  "a host gives the invitation the New Year's Eve look, and a guest stays up for midnight",
  {
    tldr: "A host can dress the invitation for New Year's Eve: confetti, a penguin on a popped cork, and a clock that strikes midnight.",
    who: "It is for a host who is giving a New Year's Eve party, and for the guests.",
    how: [
      "The host picks New Year's Eve in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, a penguin toots a party horn beside Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is giving a New Year's Eve party. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick New Year's Eve. Only the host's page changes for now.", theme);
    await pickLook(panel, "New Year's Eve");
    await expect(page.locator(".strutter .speech")).toHaveText("Happy New Year!");
    await say("Midnight blue and champagne gold. The countdown tiles turn midnight and plum.", page.locator(".bigcount-tiles"));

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
    const mailHeading = page.getByRole("heading", { name: "Harvest Supper" });
    await expect(mailHeading).toBeVisible();
    await expect(page.locator('img[src*="/preview/new-years-eve.gif"]')).toBeVisible();
    await say(
      "The email wears the look. At the top, the penguin rides past on its cork, then toots his horn.",
      page.locator("img").first(),
    );

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("new-years-eve");
    await say("Now a guest opens the invitation. Confetti, streamers, and stars fall, with a top hat and a glitter ball.");
    await say("One little penguin is not sure it can stay up. It asks: Is it midnight yet?");
    await corkInView(page);
    await say("Here comes the penguin, riding the cork that shot off the bottle. Hold on to your hats!");

    const clock = page.locator("svg.pumpkin");
    await nearMidnight(page);
    await say("In the corner, the clock says a minute to midnight. Watch it strike twelve and ring.", clock);
    await say("Then it waits for the next midnight. A guest who asked for less motion sees the clock stand still.");

    await say("On a first visit, the invitation opens with a flight down from space. The penguin rides past the globe.");
    await page.goto("/?flight=1");
    await page.waitForFunction(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".voyage-done"),
      null,
      {
        timeout: 25_000,
      },
    );

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: the lights go down for the countdown.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Happy New Year|Here's to you/);
    await say("Confetti falls. Beside Thank you, the penguin toots his party horn.", page.locator(".thanks-turkey"));
    await say("Out with the old, in with the new. The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

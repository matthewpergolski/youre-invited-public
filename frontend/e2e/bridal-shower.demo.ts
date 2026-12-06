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

// The bee is past the middle of its pass, or its pass is over. It never waits for the next pass.
const beeFlewBy = (page: Page) =>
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

// The ladybug's bubble is on the screen, clear of the card and above the caption bar, 120 high. On a phone the card
// fills the width, so the bubble shows only between the card's foot and the bar. The ladybug falls in a loop of its
// own, about 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const ladybugInSight = (page: Page) =>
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

// In the teapot's 10 s turn, tea pours from 5.7 s to 7.2 s, and the pot is down again at 7.8 s. This holds the caption
// until the tea has poured while it showed, and the pot is down: at most one turn and a half.
const teaPoured = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .bs-tip")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 10000;
      const seen = window as unknown as { teaPoured?: boolean };
      if (at > 5900 && at < 7000) seen.teaPoured = true;
      return Boolean(seen.teaPoured) && at > 7900;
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
  "a host gives the invitation the bridal shower look, and a bee flies by with the bride's bouquet",
  {
    tldr: "A host can dress the invitation for a bridal shower: petals and teacups fall, and a bee flies by with the bride's bouquet.",
    who: "It is for a family that throws a bridal shower for the bride-to-be.",
    how: [
      "The host picks Bridal shower in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, a bunny in a veil holds up a card beside Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is planning a bridal shower, a garden tea party. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Bridal shower. Only the host's page changes for now.", theme);
    await pickLook(panel, "Bridal shower");
    await expect(page.locator(".strutter .speech")).toHaveText("Flowers for the bride-to-bee!");
    await say(
      "Blossom pink, peach, and a soft duck-egg blue. The countdown tiles take turns in teal and rose.",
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
    await expect(page.locator('img[src*="/preview/bridal-shower.gif"]')).toBeVisible();
    await say("The email wears the look. The bee flies past, then the bunny hops and sips her tea.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("bridal-shower");
    await say("Now a guest opens it. A bumblebee flies by with the bride's bouquet, on a trail of blossom.");
    await beeFlewBy(page);
    await say("Petals, teacups, and macarons fall. A ladybug floats down under a lace parasol, and says: Showers of love!");
    await ladybugInSight(page);
    await say("In the corner, a china teapot. Watch it tip and pour a cup of tea.", page.locator("svg.pumpkin"));
    await teaPoured(page);

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees a still teapot, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a tea party at dusk, in deep teal with peach.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Thank you, honey bunny!|You.re tea-riffic!/);
    await say("Beside Thank you, the bunny in her veil holds up a card. It says: See you there!", page.locator(".thanks-turkey"));
    await say("A guest who cannot come sees: We'll miss you. The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

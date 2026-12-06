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

// The owl is past the middle of its pass, or its pass is over. It never waits for the next pass.
const owlFlownBy = (page: Page) =>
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

// The bookworm's bubble is on the screen, clear of the card and above the caption bar, about 120 high. The bookworm
// falls in a loop of its own, so this holds the caption until it comes into sight, and gives up after 25 s.
const bookwormInSight = (page: Page) =>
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

// The cap flies up from 48% to 64.5% of the stack's 12 s turn, and the glints fade by 70%. The caption has been on the
// screen for its words, about 5 s: when the turn is now past 70%, or not yet at 12%, the cap flew under it. Otherwise
// this holds the caption until the cap has landed and the glints have gone.
const capTossed = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .grad-toss")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 12000;
      return at > 8400 || at < 1500;
    },
    null,
    { timeout: 14_000 },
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
  "a host gives the invitation the graduation look, and an owl in a cap tows a banner across",
  {
    tldr: "A host can dress the invitation for a graduation: caps and stars fall, an owl tows a banner, and a cap is tossed from a stack of books.",
    who: "It is for a graduation party at any school level: its host and its guests.",
    how: [
      "The host picks Graduation in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, an owl beside Thank you holds up its diploma.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is giving a graduation party. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Graduation. Only the host's page changes for now.", theme);
    await pickLook(panel, "Graduation");
    await expect(page.locator(".strutter .speech")).toHaveText("Hoo-ray for the grad!");
    await say("Parchment and ink, with gold. The countdown tiles take turns in blue and red.", page.locator(".bigcount-tiles"));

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
    await expect(page.locator('img[src*="/preview/graduation.gif"]')).toBeVisible();
    await say("The email wears the look. The owl flies past, then tips its cap, and its tassel swings.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("graduation");
    await say("Now a guest opens the invitation. An owl in a cap flies in, and tows a banner: Congrats, grad!");
    await owlFlownBy(page);
    await say("Caps, diplomas, stars, apples, and pencils fall.");
    await say("A bookworm in little glasses says: Class dismissed!");
    await bookwormInSight(page);
    await say("In the corner sits a stack of books, with a cap on top. Watch the cap fly up, and land again.", page.locator("svg.pumpkin"));
    await capTossed(page);

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees the cap stay on the books, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a chalkboard, with chalk and gold.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Hoo-ray!|Thanks a hoot!/);
    await say("Confetti falls. Beside Thank you, the owl holds up its diploma. It says: See you there!", page.locator(".thanks-turkey"));
    await say("A guest who cannot come sees: We'll miss you. The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

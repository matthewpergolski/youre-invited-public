import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { MAIL_FOLDER } from "../playwright.config";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption stays
// on the screen until what it promises has happened: a caption takes a few seconds to reach the screen, so a wait
// before it cannot time it.

// The doves are past the middle of their pass, or their pass is over. It never waits for the next pass.
const dovesFlownBy = (page: Page) =>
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

// The rings rock from 54% to 68% of the cake's 10 s turn, and the heart floats up until 78%. The caption has been on
// the screen for its words, about 5 s: when the turn is now past 72%, or not yet at 15%, the rock came under it.
// Otherwise this holds the caption until the rock is over.
const ringsRocked = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .wed-topper")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 10000;
      return at > 7200 || at < 1500;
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
  "a host gives the invitation the wedding look, and two doves carry a ribbon across",
  {
    tldr: "A host can dress the invitation for a wedding: petals, rings, and rice fall, two doves carry a ribbon, and the cake has rings.",
    who: "It is for a host who is giving a wedding, and for the guests.",
    how: [
      "The host picks Wedding in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, two doves beside Thank you say Coo! Coo!",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host is giving a wedding. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Wedding. Only the host's page changes for now.", theme);
    await pickLook(panel, "Wedding");
    await expect(page.locator(".strutter .speech")).toHaveText("Love is in the air!");
    await say("Ivory and sage, with blush and gold. The countdown tiles turn sage and rose.", page.locator(".bigcount-tiles"));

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
    await expect(page.locator('img[src*="/preview/wedding.gif"]')).toBeVisible();
    await say(
      "The email wears the look. At the top, the doves fly past, then the two on the branch share a kiss.",
      page.locator("img").first(),
    );

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("wedding");
    await say("Now a guest opens the invitation. Two white doves fly in, carrying a ribbon with a bow.");
    await dovesFlownBy(page);
    await say("Petals, rings, and rice fall, with roses and a love letter.");
    await say("A little mouse brings the rings on a pillow. It says: I have the rings!");
    await say("In the corner stands the cake. Watch its gold rings rock, and a heart float up.", page.locator("svg.pumpkin"));
    await ringsRocked(page);
    await say("A guest who asked for less motion sees the cake stand still.");

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: an evening in the garden.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/Coo! Coo!|Thank you, with love!/);
    await say("Petals fall. Beside Thank you, two doves sit beak to beak, and say Coo! Coo!", page.locator(".thanks-turkey"));
    await say("The host's words and menu stay the host's own.");
  },
  { as: "host" },
);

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

// The beaver is near the middle of the screen: from 3.5 s to 6 s of the pass's 9 s. This never waits for the next pass.
const beaverInView = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const pass = document.querySelector(".strutter.go")?.getAnimations()[0];
      const at = Number(pass?.currentTime ?? 0);
      return at >= 3500 && at < 6000;
    },
    null,
    { timeout: 30_000 },
  );

// The hedgehog's bubble is on the screen, clear of the card and above the caption bar, 120 high. It falls in a loop of
// its own, about 20 s, so this holds the caption until it comes into sight, and gives up after one fall.
const hedgehogInSight = (page: Page) =>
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

// In the corner's 4 s turn, the sticky note flaps from 2.4 s to 3.7 s. This holds the caption until it has flapped:
// at most one turn and a half.
const noteFlapped = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const turn = document.querySelector("svg.pumpkin .nj-flap")?.getAnimations()[0];
      const at = Number(turn?.currentTime ?? 0) % 4000;
      const seen = window as unknown as { flapped?: boolean };
      if (at > 2500 && at < 3500) seen.flapped = true;
      return Boolean(seen.flapped) && at > 3800;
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
  "a host gives the invitation the new-job look, and a beaver with a briefcase walks to its first day",
  {
    tldr: "A host can dress the invitation for a new job: sticky notes and briefcases fall, and a beaver walks to its first day.",
    who: "It is for a family that throws a party for someone's new job.",
    how: [
      "The host picks New job in the Event panel, and saves it.",
      "Guests get the look at their next visit. The reply email gets its moving picture.",
      "When a guest replies, the beaver waves its flat tail from its desk by Thank you.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host plans a party for a new job. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick New job. Only the host's page changes for now.", theme);
    await pickLook(panel, "New job");
    await expect(page.locator(".strutter .speech")).toHaveText("Off to my new job!");
    await say(
      "A fresh lavender card, violet titles, and green lines. The tiles take turns in violet and teal.",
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
    await expect(page.locator('img[src*="/preview/new-job.gif"]')).toBeVisible();
    await say("The email wears the look. The beaver waves its tail from its new desk.", page.locator("img").first());
    await say("Then its tie flicks, and the plant on the desk sways.", page.locator("img").first());

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("new-job");
    await say("A guest opens it. A beaver in a tie walks along the bottom, with its briefcase.");
    await beaverInView(page);
    await say("Its tie flaps as it goes. Each foot stays put on the ground until it lifts.");
    await say("Briefcases, coffee, and sticky notes fall. A hedgehog in a briefcase calls: You got this!");
    await hedgehogInSight(page);
    await say("In the corner, a new desk, with a plant and a Congrats mug. Watch the sticky note.", page.locator("svg.pumpkin"));
    await noteFlapped(page);
    await say("Steam curls up out of the mug, the plant sways, and the note flaps.", page.locator("svg.pumpkin"));

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees the desk keep still, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: the evening before the first day.", dark);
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
    const beaver = page.locator(".thanks-head .thanks-turkey");
    await expect(beaver.locator("text")).toHaveText(["CAN'T", "WAIT!"]);
    await say("Beside Thank you, the beaver waves its tail from its desk. Its sticky note says: Can't wait!", beaver);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who cannot come gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(beaver.locator("text")).toHaveText(["SAVING YOU", "SOME CAKE!"]);
    await say("Now the note says: Saving you some cake! The host's words and menu stay the host's own.", beaver);
  },
  { as: "host" },
);

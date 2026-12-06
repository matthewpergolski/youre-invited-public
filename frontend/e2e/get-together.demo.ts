import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton } from "./pick-look";
import { nameOf } from "./themes";

// The look's name, as the picker shows it (its hyphen never breaks a line).
const NAME = nameOf("get-together");

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption stays
// on the screen until what it promises has happened: a caption takes a few seconds to reach the screen, so a wait
// before it cannot time it.

const stillPage = (page: Page) => page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

// The mouse still runs behind the friends: from 1.5 s to 3.4 s of the pass's 9 s, before it runs up at 3.6 s. This
// waits for the next pass when this one is past it.
const mouseBehind = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const at = Number(document.querySelector(".strutter.go")?.getAnimations()[0]?.currentTime ?? -1);
      return at >= 1500 && at < 3400;
    },
    null,
    { timeout: 40_000 },
  );

// The mouse has hopped on: from 5 s of the pass on, it rides.
const mouseOn = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      return Number(document.querySelector(".strutter.go")?.getAnimations()[0]?.currentTime ?? -1) >= 5000;
    },
    null,
    { timeout: 40_000 },
  );

// The dice have tumbled in this pass, and have come to rest on their new faces. This never waits for the next pass.
const diceThrown = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const dice = document.querySelector("svg.pumpkin .gt-dice");
      const tumbling = dice?.getAnimations({ subtree: true }).some((one) => one.playState === "running");
      return Boolean(dice?.classList.contains("gt-tumble") && !tumbling);
    },
    null,
    { timeout: 30_000 },
  );

demo(
  "a host gives the invitation the friends' get-together look, and a capybara carries its friends across",
  {
    tldr: "A host can dress the invitation for friends who get together for no special reason: a capybara carries its friends.",
    who: "It is for a game night, s'mores, or a backyard hang with friends.",
    how: [
      "The host picks Friends' get-together in the Event panel: the last row of the short list.",
      "Guests get the look at their next visit.",
      "Halfway across, a mouse hops on. The dice in the corner tumble as the capybara passes.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host invites a few friends over. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await theme.click();
    const menu = panel.getByRole("menu");
    const pick = menu.getByRole("menuitemradio", { name: NAME, exact: true });
    await expect(pick).toBeVisible();
    await say("The short list has a new last row, after Birthday: Friends' get-together.", pick);

    await menu.getByRole("menuitem", { name: /^All looks \(\d+\)$/ }).click();
    const dialog = panel.getByRole("dialog", { name: "Choose a look" });
    const search = dialog.getByRole("searchbox", { name: "Find a look" });
    await search.pressSequentially("get together", { delay: 60 });
    const card = dialog.getByRole("button", { name: NAME, exact: true });
    await expect(card).toBeVisible();
    await say("All looks can find it too. A search for get together, with a space, finds it.", card);
    await card.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".strutter .speech")).toHaveText("Room for one more!");
    await say(
      "A pale aqua card, fuchsia titles, and grape lines. The tiles take turns in fuchsia and cobalt.",
      page.locator(".bigcount-tiles"),
    );

    await event.click();
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("Press Save, and the guests get it too.", save);
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("get-together");
    await say("A guest opens it. A capybara walks along the bottom, with a bird, a turtle, and a frog on its back.");
    await mouseBehind(page);
    await say("A little mouse runs behind them. Watch it.");
    await mouseOn(page);
    await say("It ran up and hopped on. The bird scooted over to make room.");
    await diceThrown(page);
    await say(
      "In the corner, a board game on a picnic blanket. As the capybara passed, the dice tumbled to new numbers.",
      page.locator("svg.pumpkin"),
    );
    await say("Dice, cards, s'mores, lanterns, and bracelets fall.");

    const asked = await stillPage(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await say("A guest who asked for less motion sees the corner keep still, and nothing falls.", page.locator("svg.pumpkin"));
    await page.emulateMedia({ reducedMotion: asked ? "reduce" : "no-preference" });

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: a game night.", dark);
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
    const photo = page.locator(".thanks-head .thanks-turkey");
    await expect(photo.locator("text")).toHaveText(["SEE YOU", "THERE!"]);
    await say("Beside Thank you, all the friends squeeze into one instant photo. It says: See you there!", photo);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who cannot come gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(photo.locator("text")).toHaveText(["MISS", "YOU!"]);
    await say("Now the photo says: Miss you! The host's words and menu stay the host's own.", photo);
  },
  { as: "host" },
);

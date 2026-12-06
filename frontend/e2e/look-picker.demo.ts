import { expect } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton } from "./pick-look";

demo(
  "the admin and the host pick a look from the common ones, or from every look's mascot",
  {
    tldr: "Picking a look is now a short list of the common ones, then a grid of every look, each with its mascot.",
    who: "It is for the admin who practices a look, and the host who picks one.",
    how: [
      "The look button opens the common looks: the big holidays, and a birthday.",
      "All looks opens a card for each look, by kind, with a search.",
      "The Practice bar has the site's own type, with More for the rest.",
    ],
  },
  async ({ page, say }) => {
    const back = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The admin opens Practice from the list of invitations.", back);
    await back.click();
    await page.getByRole("link", { name: "Practice" }).click();
    const bar = page.getByRole("region", { name: "Practice", exact: true });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice Party");
    const phone = (page.viewportSize()?.width ?? 0) <= 720;
    await say(
      phone
        ? "On a phone the bar is one line: the way back, the look, and More. Each is a full finger's width."
        : "The bar matches the site: the way back, the look and its food, the email, and More.",
      bar,
    );

    const look = lookButton(bar);
    await say("The look button shows the look's mascot and its name. Open it.", look);
    await look.click();
    const menu = page.getByRole("menu", { name: "Look" });
    await say("The short list holds the common looks: the big holidays, and a birthday.", menu);
    const all = menu.getByRole("menuitem", { name: /^All looks/ });
    await say("The last row opens every look.", all);
    await all.click();

    const dialog = page.getByRole("dialog", { name: "Choose a look" });
    await expect(dialog.locator(".look-card svg").first()).toBeVisible();
    await say("Each look is a card with its mascot, in three groups: holidays, parties, and game day.", dialog);
    const search = dialog.getByRole("searchbox", { name: "Find a look" });
    await say("Type to find a look. Here, game.", search);
    await search.fill("game");
    const basketball = dialog.getByRole("button", { name: "Game day: basketball" });
    await say("Three looks match. Pick basketball.", basketball);
    await basketball.click();
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "game-day-basketball");
    await say("The page wears it at once. The button now names it, with its mascot.", look);

    const more = bar.getByRole("button", { name: "More", exact: true });
    await say("More holds the rest: Reopen, light or dark, less motion, and sound.", more);
    await more.click();
    const dark = bar.getByRole("radio", { name: "Dark" });
    await say("Choose the dark look.", dark);
    await dark.check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.goBack();
    await page.getByRole("button", { name: /^Harvest Supper/ }).click();
    await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("Now the host. The Event panel's Look row uses the same picker.", event);
    await event.click();
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.getByRole("button", { name: /^Look / }).click();
    const theme = lookButton(panel);
    await say("Open the theme.", theme);
    await theme.click();
    const angel = panel.getByRole("menuitemradio", { name: "Christmas: the angel" });
    await say("Pick a common look: Christmas, the angel. Only the host's page changes for now.", angel);
    await angel.click();
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "christmas");
    await theme.click();
    await panel.getByRole("menuitem", { name: /^All looks/ }).click();
    const wedding = panel.getByRole("dialog", { name: "Choose a look" }).getByRole("button", { name: "Wedding" });
    await say("Or open every look, and pick Wedding.", wedding);
    await wedding.click();
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "wedding");
    await say("The change waits in the draft, as before. Save changes shows it to the guests.", theme);
  },
  { as: "host" },
);

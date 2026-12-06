import { expect } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

demo(
  "in Christmas colours the small gold words on the countdown can be read",
  {
    tldr: "In Christmas colours, the small gold words under the countdown's numbers are now easy to read.",
    who: "It is for every guest and host who reads the countdown in Christmas colours.",
    how: [
      "Before, the word under a red tile was a dark gold on red, and too faint.",
      "Now the light look uses the brighter gold of the dark look.",
      "The tiles keep their red and green.",
    ],
  },
  async ({ page, say }) => {
    const eventButton = page.getByRole("button", { name: "Event", exact: true });
    await say("The host opens the Event panel.", eventButton);
    await eventButton.click();

    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const edit = panel.getByRole("button", { name: "Edit" });
    await say("Press Edit, and open the Look row.", edit);
    await edit.click();
    await panel.locator(".event-rows").getByRole("button", { name: /^Look/ }).click();

    const theme = lookButton(panel);
    await say("Choose Christmas. The page changes at once, and only for the host.", theme);
    await pickLook(panel, "Christmas: Santa's sleigh");
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.occasion)).toBe("christmas");
    await eventButton.click();

    const countdown = page.getByRole("timer");
    await countdown.scrollIntoViewIfNeeded();
    await say("Look at the countdown. Under each red tile, the gold word now stands out from the red.", countdown);
    await say("Days, hours, minutes, seconds. Each word is at least four and a half to one against the tile behind it.");

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("The dark look had this gold already. Switch to it.", dark);
    await dark.click();
    await countdown.scrollIntoViewIfNeeded();
    await say("The same gold, on the same tiles. Both looks now read the same.", countdown);
  },
  { as: "host" },
);

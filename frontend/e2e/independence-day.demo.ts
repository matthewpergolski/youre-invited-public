import { expect } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

demo(
  "a host dresses the invitation for Independence Day, and a guest sees the eagle",
  {
    tldr: "A host can dress the invitation for Independence Day, with fireworks and a bald eagle in a top hat.",
    who: "It is for a host who is having people over on the Fourth of July.",
    how: [
      "The host picks Independence Day in the Event panel. Only the host sees it at first.",
      "The host saves the change, and guests see it at their next visit.",
      "Fireworks open in the night sky, and the eagle says thank you when a guest says yes.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const eventButton = page.getByRole("button", { name: "Event", exact: true });
    await say("The host opens the Event panel.", eventButton);
    await eventButton.click();

    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const edit = panel.getByRole("button", { name: "Edit" });
    await say("Press Edit, and open the Look row.", edit);
    await edit.click();
    await panel.locator(".event-rows").getByRole("button", { name: /^Look/ }).click();

    const theme = lookButton(panel);
    await say("Choose Independence Day. The page changes at once, and only for the host.", theme);
    await pickLook(panel, "Independence Day");
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.occasion)).toBe("independence-day");

    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("Red, gold, and a navy night. Save it, and guests see it too.");
    await eventButton.click();
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await asGuest();
    await expect(page.locator(".strutter .speech")).toHaveText("Let freedom wing!");
    await say("A guest opens the invitation. A bald eagle in a top hat flies past with a string of bunting.");
    await say("Fireworks open slowly, and supper falls from the sky. The firecracker's fuse stays lit.");

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("The dark look is a summer night.", dark);
    await dark.click();

    await say("The guest says yes.");
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();

    const eagle = page.locator(".thanks-head .thanks-turkey");
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    await expect(eagle.locator(".speech")).toHaveText("You're a blast!");
    await say("The eagle says thank you, in its own way.", eagle);
  },
  { as: "host" },
);

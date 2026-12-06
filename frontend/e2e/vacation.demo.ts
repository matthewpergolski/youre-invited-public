import { expect } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

demo(
  "a host picks the Vacation theme, and a guest sees it",
  {
    tldr: "A host can give the invitation a beach look, in sand and lagoon, with a crab in sunglasses flying a seaplane past.",
    who: "It is for a host who is inviting people on a vacation.",
    how: [
      "The host picks Vacation in the Event panel. A guest sees nothing yet.",
      "The host saves the change, and guests see it at their next visit.",
      "A seaplane flies past with a banner, and the crab says thank you when a guest says yes.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host opens the Event panel, and presses Edit.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();

    const row = panel.getByRole("button", { name: /^Look / });
    await say("The Look row holds the look of the page.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("The host picks Vacation.", theme);
    await pickLook(panel, "Vacation");
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "vacation");
    await say("The page turns to sand and lagoon. A guest sees nothing yet.");

    await event.click();
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("The host presses Save changes.", save);
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await asGuest();
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "vacation");
    await say("A guest opens the invitation. A seaplane flies past, with a banner, and a gull behind it.");
    await say("A crab in sunglasses flies the plane. Sun sparkles and seashells drift down.");

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("The dark look is a warm night on the lagoon.", dark);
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

    const crab = page.locator(".thanks-turkey");
    await expect(crab).toContainText("Shore thing!");
    await say("The crab beside Thank you says shore thing, then claw-some.", crab);
  },
  { as: "host" },
);

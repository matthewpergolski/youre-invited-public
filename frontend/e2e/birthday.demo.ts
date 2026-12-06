import { expect } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

demo(
  "a host gives the invitation the Birthday theme, and a guest gets the party",
  {
    tldr: "A host can dress the invitation for a birthday party, with confetti, balloons, and a hedgehog who flies in the cake.",
    who: "It is for a host who is giving a birthday party, and for the guests.",
    how: [
      "The host picks Birthday in the Event panel. Only the host sees it at first.",
      "The host saves the change, and guests see it at their next visit.",
      "When a guest says yes, the hedgehog says thank you in its own way.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host wants a birthday party. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();

    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();

    const theme = lookButton(panel);
    await say("Pick Birthday. Only the host's page changes for now.", theme);
    await pickLook(panel, "Birthday");
    await expect(page.locator(".strutter .speech")).toHaveText("Cake coming through!");
    await say("Buttercream and blueberry. The tiles turn raspberry and teal.");

    await event.click();
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("Press Save, and the guests get it too.", save);
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await asGuest();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("birthday");
    await say("A guest opens the invitation. Confetti falls, with balloons, cupcakes, and a piñata.");
    await say("A hedgehog flies the cake past, on a bunch of balloons. Watch the one with the plaster.");
    await say("A hedgehog in charge of balloons was never a good plan. One has gone flat.");

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look: the room with the lights off, for the candles.", dark);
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
    await expect(page.locator(".thanks-turkey .speech")).toHaveText(/take the cake|on the cake/);
    await say("Confetti falls. The hedgehog says thank you in its own way.", thanks);
    await say("And the gift in the corner? Keep your eye on it. Sometimes the lid hops.");
  },
  { as: "host" },
);

import { expect } from "@playwright/test";
import { demo } from "./narrate";
import { openAsHost } from "./open-host";
import { lookButton, pickLook } from "./pick-look";

// Each look is shown to a guest, because a pass begins soon after a page opens, and a guest's short card leaves it room.
demo(
  "a host picks one of the two Easter looks, and a guest sees each",
  {
    tldr: "A host can dress the invitation for Easter in one of two looks: spring for a family, or a sunrise for a holy day.",
    who: "It is for a host who is having family or friends over at Easter.",
    how: [
      "The host picks a look in the Event panel and saves it for the guests.",
      "Spring has a bunny with a wagon of eggs. The sunrise has doves, lilies, and church bells.",
      "The event's own words do not change. Only the look does.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const eventButton = page.getByRole("button", { name: "Event", exact: true });
    const speech = page.locator(".strutter .speech");
    const corner = page.locator(".pumpkin");

    const hostPicks = async (look: string, caption: string) => {
      await eventButton.click();
      const panel = page.locator('.hostpanel[aria-label="Event"]');
      await panel.getByRole("button", { name: "Edit" }).click();
      await panel.getByRole("button", { name: /^Look / }).click();
      const theme = lookButton(panel);
      await say(caption, theme);
      await pickLook(panel, look);
      await eventButton.click();
      await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
    };

    await say("The host opens the Event panel, to choose how the invitation looks.", eventButton);
    await hostPicks("Easter: spring bunnies", "Easter has two looks. The host picks the first, spring, and saves it.");

    await asGuest();
    await expect(speech).toHaveText("Hop to it!");
    await say("A bunny pulls a wagon of eggs. One chick rides on top, and one runs behind.");
    await say("The bunny knocks the basket from its corner, and it falls back.");
    // The suite asks for less motion, so nothing crosses there. In a recording, the caption stays until it is true.
    await page.waitForFunction(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".pumpkin.home"),
      null,
      { timeout: 25_000 },
    );

    await say("Now back to the host, for the second look.");
    await openAsHost(page);
    await hostPicks("Easter: the sunrise", "The second look is the sunrise, for a family who keeps Easter as a holy day.");

    await asGuest();
    await expect(speech).toHaveText("He is risen!");
    await say("Lily petals and points of light drift past. Three doves fly over, the first with a sprig of olive.");
    await say("With the sound on, a guest hears church bells.");
    await say("In the corner, the sun rises behind the cross. The stone is rolled away from the tomb.", corner);
    await say("The event's own words do not change. Only the look does.", page.getByRole("heading", { level: 1 }));
  },
  { as: "host" },
);

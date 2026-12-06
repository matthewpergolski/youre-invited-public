import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "the ring that shows where the keyboard is can be seen on the cream card",
  {
    tldr: "A person who uses the keyboard can now see where they are on the cream card, in every occasion's colours.",
    who: "It is for every guest and host who moves through the page with the Tab key.",
    how: [
      "Before, the ring was a pale gold on the cream card, or the browser's own blue.",
      "Now every control has the site's ring, in the colour of the card's brown lines.",
      "It is three to one or more against what is behind it, in both looks.",
    ],
  },
  async ({ page, say }) => {
    // Tab alone skips buttons in WebKit on a Mac; Option+Tab walks every control, as the other keyboard specs do.
    const tab = () => page.keyboard.press(page.context().browser()?.browserType().name() === "webkit" ? "Alt+Tab" : "Tab");
    await say("The guest's card, in the cream look. Nothing has the keyboard yet.");
    await tab();
    const sound = page.locator(".sound-button");
    await expect(sound).toBeFocused();
    await say("Press Tab. A dark ring goes around the sound button.");
    await tab();
    await expect(page.locator(".look-button")).toBeFocused();
    await say("Press Tab again. The ring moves to the look button.");
    await tab();
    await expect(page.getByRole("radio", { name: "Yes" })).toBeFocused();
    await say("Press Tab again. The ring goes around the answer Yes.");
    await page.keyboard.press("Space");
    await expect(page.getByLabel("Last name")).toBeFocused();
    await say("Press Space to answer Yes. The last name box takes the keyboard, with the same dark ring.");

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now switch to the dark look.", dark);
    await dark.click();
    await tab();
    await expect(page.getByRole("radio", { name: "Yes" })).toBeFocused();
    await say("Press Tab. In the dark look the ring is light, and stands out from the dark card.");

    const feedback = page.getByRole("button", { name: "Submit feedback" });
    await say("Open the feedback form.", feedback);
    await feedback.click();
    const note = page.getByLabel("Your note");
    await note.click();
    await expect(note).toBeFocused();
    await say("Click in the note box. It has the same ring as every other control, not the browser's blue one.");
  },
);

import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";

// Is the pumpkin see-through, out of the card's way? A caption waits until it is true, and the fade is done.
const faded = (page: Page, yes: boolean) =>
  page.waitForFunction((yes) => {
    const corner = document.querySelector(".pumpkin");
    return Boolean(corner) && getComputedStyle(corner as Element).opacity === (yes ? "0.12" : "1");
  }, yes);

demo(
  "the pumpkin in the corner fades while the card is under it, and comes back to full strength after",
  {
    tldr: "The corner drawing fades in its place while the card is under it, and is at full strength again after, on an iPad too.",
    who: "It is for every guest, on a phone, a tablet, or a computer.",
    how: [
      "At rest, the corner drawing stands at full strength.",
      "When a part of the card is under it, it fades, so the card can be read.",
      "When the card moves on, it is at full strength again.",
    ],
  },
  async ({ page, say }) => {
    const corner = page.locator(".pumpkin");
    const phone = (page.viewportSize()?.width ?? 0) < 600;
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await faded(page, false);
    await say("A guest opens the invitation. Look at the pumpkin in the bottom corner. It stands at full strength.", corner);

    await say("Now the guest replies yes, for two people, and brings rolls.");
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").fill("Linden");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Two of us");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();

    const reply = page.getByRole("button", { name: "Reply", exact: true });
    if (phone) {
      await say("Press Reply. The card steps away for a moment, and the pumpkin is clear. When the card comes back, it fades.", reply);
      await reply.click();
      await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
      await faded(page, true);
      await say("The thank-you card now reaches the corner. The pumpkin stays in its place, but faded, so the card can be read.", corner);
    } else {
      await say("Press Reply.", reply);
      await reply.click();
      await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
      await faded(page, false);
      await say("On a wide screen the card stays clear of the corner. So the pumpkin stays, at full strength.", corner);
    }
  },
);

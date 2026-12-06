import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a guest leaves a note for the host",
  {
    tldr: "A guest can send the host a private note from the invitation.",
    who: "It is for a guest with something to say, and the host who reads it.",
    how: ["A way to reach the host waits at the foot of the page.", "The guest writes a note and sends it.", "The host reads it later."],
  },
  async ({ page, say }) => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await say("A guest opens the invitation. A way to reach the host waits at the foot of the page.");

    const door = page.getByRole("button", { name: "Submit feedback" });
    await say("Press Submit feedback.", door);
    await door.click();

    await say("Write a note for the host.");
    await page.getByLabel("Your note").pressSequentially("The reply button was hard to find.", { delay: 45 });

    const send = page.getByRole("button", { name: "Send", exact: true });
    await say("Then press Send.", send);
    await send.click();

    await expect(page.getByRole("status").filter({ hasText: "Sent. Thank you." })).toBeVisible();
    await say("The page says the note was sent. The host reads it later.");
  },
);

import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a host sees where the invitation stands, and its one next step",
  {
    tldr: "Host mode says where the invitation stands, with the replies so far and one next step.",
    who: "It is for a host who opens the page a few times a week and asks: am I done?",
    how: [
      "A strip over the card says where the invitation stands, in one line.",
      "Under it are the replies so far, in the same words as Replies and the list of invitations.",
      "One button is the next step. It opens the panel for that step.",
    ],
  },
  async ({ page, say }) => {
    const strip = page.getByRole("region", { name: "Where you stand" });
    await expect(strip).toContainText("Replies are open.");
    await say("Over the card, one strip says where the invitation stands.", strip);
    await say(
      "Under that line are the replies so far: who replied, who is coming, and how many people.",
      strip.locator(".standing-counts"),
    );

    const next = strip.getByRole("button", { name: "See replies" });
    await say("One button is the next step. Here it is See replies.", next);
    await next.click();

    const replies = page.getByRole("region", { name: "Replies" });
    await expect(replies).toBeVisible();
    await say("The Replies panel opens in the strip's place, with the same counts.", replies.locator(".tiles"));

    await page.getByRole("button", { name: "Replies", exact: true }).click();
    await expect(strip).toBeVisible();
    await say("Close the panel, and the strip comes back.", strip);
  },
  { as: "host" },
);

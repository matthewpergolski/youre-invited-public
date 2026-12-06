import { expect, type Locator } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

demo(
  "the admin practices an invitation in any look, and nothing is saved",
  {
    tldr: "The admin can now play a whole invitation as a guest, in any look, and nothing is saved.",
    who: "It is for the admin, who wants to try a look before any guest sees it.",
    how: [
      "A Practice button on the admin's list opens a made-up invitation.",
      "A bar at the top changes the look, light or dark, motion, and sound.",
      "Each reply is answered in the page. Nothing goes to the database or by email.",
    ],
  },
  async ({ page, say }) => {
    const back = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The admin is in host mode. Your invitations holds every invitation.", back);
    await back.click();

    const practice = page.getByRole("link", { name: "Practice" });
    await say("Press Practice. It opens a practice invitation, with made-up data.", practice);
    await practice.click();

    const bar = page.getByRole("region", { name: "Practice", exact: true });
    // The suite runs as for a person who asked for less motion: then no visit opens with the flight. A recording plays
    // it to its end, where the card comes up.
    const flies = await page.evaluate(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
    const landed = async () => {
      if (flies) await page.locator(".voyage.voyage-done").waitFor({ state: "attached" });
    };
    if (flies) await say("A guest's first visit opens with the flight, down to the card.");
    await landed();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice Party");
    await say("This is the guest's own card, in the Thanksgiving look. The bar at the top is for the admin.", bar);

    await say("Play a Yes, as a made-up family: the last name, how many, who, and a dish. Skip the note for the cook.");
    await page.getByText("Yes", { exact: true }).first().click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Ash and Bo");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Mashed potatoes", { exact: true }).click();
    await page.getByRole("button", { name: "Skip" }).click();
    const reply = page.getByRole("button", { name: "Reply" });
    await say("Press Reply.", reply);
    await reply.click();

    const table = page.getByRole("heading", { name: "The dinner table so far" });
    await expect(table).toBeVisible();
    await say("The thanks shows the table, with made-up families and a very long name. Nothing was saved.", table);

    const look = lookButton(bar);
    await say("Change the look to Wedding. It changes at once.", look);
    await pickLook(bar, "Wedding");

    // More holds light or dark at every width.
    const more = bar.getByRole("button", { name: "More", exact: true });
    await more.click();
    const dark = bar.getByRole("radio", { name: "Dark", exact: true });
    await say("Turn on the dark look.", dark);
    await dark.check();

    // Start over and See the email are in the bar's line from 1200 pixels; under that, in More, which opens first.
    const reach = async (control: Locator) => {
      if (!(await control.isVisible())) await more.click();
      return control;
    };
    const startOver = bar.getByRole("button", { name: "Start over" });
    await say("Start over goes back to the welcome, with no reply.", startOver);
    await startOver.click();
    await landed();

    await say("Now play a No. It needs only the last name.");
    await page.getByText("No", { exact: true }).first().click();
    await page.getByLabel("Last name").fill("Hazel");
    await reply.click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();

    const email = await reach(bar.getByRole("button", { name: "See the email" }));
    await say("See the email shows the email the host gets for a reply, in this look.", email);
    await email.click();
    const dialog = page.getByRole("dialog", { name: "The reply email, in Wedding" });
    await expect(dialog.frameLocator("iframe").locator("img")).toBeVisible();
    await say("It has the look's moving picture and its colours. It is a sample, and nothing is sent.", dialog);
    await dialog.getByRole("button", { name: "Close" }).click();

    await reach(startOver);
    await say("Start over once more. The practice is fresh, and the real invitation has no new reply.", startOver);
    await startOver.click();
    await landed();
    await expect(page.getByText("Can you make it?")).toBeVisible();
  },
  { as: "host" },
);

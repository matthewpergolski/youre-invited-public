import { expect, type Locator } from "@playwright/test";
import { demo } from "./narrate";
import { pickLook } from "./pick-look";

demo(
  "the admin goes back from Practice to Your invitations, and finds Reopen and the settings in More",
  {
    tldr: "Practice now has a way back to Your invitations, and a calmer bar: the invitation in sight, the rest in More.",
    who: "It is for the admin, who tries a look and then goes back to the list.",
    how: [
      "Your invitations is the card's first line, as a guest's is.",
      "The look, the food, and the time are fields. On a phone they are in More.",
      "More holds Reopen and the guest's settings.",
    ],
  },
  async ({ page, say }) => {
    const back = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The admin is in host mode. Go to Your invitations.", back);
    await back.click();
    const practice = page.getByRole("link", { name: "Practice" });
    await say("Press Practice. It opens a made-up invitation.", practice);
    await practice.click();
    const flies = await page.evaluate(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (flies) await page.locator(".voyage.voyage-done").waitFor({ state: "attached" });

    const bar = page.getByRole("region", { name: "Practice", exact: true });
    const more = bar.getByRole("button", { name: "More", exact: true });
    // In the bar's line on a computer; in More on a phone, which opens first.
    const reach = async (control: Locator) => {
      if (!(await control.isVisible())) await more.click();
      return control;
    };
    const phone = (page.viewportSize()?.width ?? 0) < 1200;
    await say(
      phone
        ? "On a phone the bar is the way back, the look, and More."
        : "The bar: the way back, the look and the food, the actions, and More.",
      bar,
    );
    await more.click();
    await say(
      "More holds the visit and the guest's settings: light or dark, less motion, and sound.",
      bar.getByRole("group", { name: "More" }),
    );
    const reopen = bar.getByRole("button", { name: "Reopen" });
    await say("Reopen comes back later as the same family. Before a reply, it opens the card again.", reopen);
    await reopen.click();

    await say("Play a Yes as a made-up family: the last name, how many, who, and a dish.");
    await page.getByText("Yes", { exact: true }).first().click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Ash and Bo");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Mashed potatoes", { exact: true }).click();
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("button", { name: "Reply" }).click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();

    await more.click();
    await say("After a reply, Reopen says Welcome back, with the days to go.", reopen);
    await reopen.click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    await say("The reply is still there. Start over would forget it.", page.getByRole("heading", { name: "Thank you" }));

    await say("Pick the Date look. It draws its corner by the time of day.", bar.getByRole("button", { name: /^Look: / }));
    await pickLook(bar, "Date");
    const time = await reach(bar.getByRole("combobox", { name: "Time", exact: true }));
    await say("A Time field comes with this look. Change it to Day, 1 pm.", time);
    await time.selectOption({ label: "Day, 1 pm" });
    await expect(page.locator(".card .when")).toContainText("at 1 pm");

    const yours = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("Your invitations, at the top of the card, goes back to the list.", yours);
    await yours.click();
    await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
    await say("The admin is back on the list. Practice saved nothing.", page.getByRole("heading", { name: "Your invitations" }));
  },
  { as: "host" },
);

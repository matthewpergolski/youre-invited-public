import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a host hides a dish, and a guest no longer sees it",
  {
    tldr: "A host can take one dish off the menu, and guests stop seeing it.",
    who: "It is for a host whose plans change after the invitation goes out.",
    how: [
      "The host turns a dish off in the Menu panel.",
      "The change is saved at once, and the host still sees the dish.",
      "Guests no longer get it on their list.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await say("The host opens the Menu panel.", menu);
    await menu.click();

    const potatoes = page.locator(".menu-card", { hasText: "Mashed potatoes" });
    await expect(potatoes).toContainText("Birch");
    await say("Each dish has a card. The Birch family brings the potatoes.", potatoes);

    const edit = page.getByRole("button", { name: "Edit" });
    await say("Press Edit to change the menu.", edit);
    await edit.click();

    const salad = page.locator(".menu-card", { hasText: "Salad" });
    await say("Nobody brings the salad yet. Press its card.", salad);
    await salad.click();

    const onMenu = page.getByRole("checkbox", { name: "On this menu, Salad" });
    await say("Turn off On this menu. The change is saved at once.", onMenu);
    await onMenu.click();

    await expect(salad).toContainText("hidden");
    await say("The host still sees the salad, marked hidden.", salad);

    await asGuest();
    await say("Now a guest opens the invitation and says yes.");
    await page.getByText("Yes", { exact: true }).click();
    await say("The guest gives a last name, and who is coming.");
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();

    const dishes = page.locator("#dishes");
    await expect(dishes).toContainText("Rolls and butter");
    await expect(dishes).not.toContainText("Salad");
    await say("The guest's list has no salad. It is off the menu for everyone.", dishes);
  },
  { as: "host" },
);

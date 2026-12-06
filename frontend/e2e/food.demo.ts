import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a host sets the food: Brunch, then No food, and a guest replies with no dish to pick",
  {
    tldr: "A host picks the food: dinner, lunch, brunch, snacks, or none. With no food, guests are not asked to bring a dish.",
    who: "It is for a host whose event is not a dinner.",
    how: [
      "The host picks the food in the Event panel. The table's title follows it.",
      "With no food, the form has no dish step.",
      "Each family that is coming gets a small drawing of the look.",
    ],
  },
  async ({ page, say, asGuest, asHost }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const title = page.locator("#table-title");
    await expect(title).toHaveText("The dinner table so far");
    await say("This is the host's card. The table is called the dinner table.", title);

    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host opens the Event panel, and presses Edit.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();

    const food = panel.locator(".event-rows button", { hasText: "Food" });
    await say("A new row, Food, sits under Look. The host opens it.", food);
    await food.click();

    const choice = page.getByLabel("Food");
    await say("The host picks Brunch.", choice);
    await choice.selectOption({ label: "Brunch" });
    await expect(title).toHaveText("The brunch table so far");
    await say("The card's table is now the brunch table. Guests do not see this yet.", title);

    await say("Now the host picks No food.", choice);
    await choice.selectOption({ label: "No food" });
    await expect(title).toHaveText("Who's coming so far");
    await say("With no food, the table says who is coming. The host's dishes are gone from it.", title);

    await panel.getByRole("button", { name: "Done" }).click();
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("The host saves the change.", save);
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await asGuest();
    await say("A guest opens the invitation and says yes.");
    await page.getByText("Yes", { exact: true }).click();
    await say("The guest gives a last name, how many are coming, and who.");
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");

    const reply = page.getByRole("button", { name: "Reply", exact: true });
    await expect(page.locator("#dishes")).toHaveCount(0);
    await say("There is no dish to pick, and no note for the cook. The guest can reply now.", reply);
    await reply.click();

    const table = page.locator(".table-top");
    await expect(page.locator("#table-title")).toHaveText("Who's coming so far");
    await expect(table.locator(".plate.mark")).toHaveCount(3);
    await say("The thanks shows who is coming. The host and each family have a small drawing of the look, and a name.", table);

    await asHost();
    await say("Back as the host. The food can come back at any time.");
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await food.click();
    await say("The host picks Dinner again.", choice);
    await choice.selectOption({ label: "Dinner" });
    await panel.getByRole("button", { name: "Done" }).click();
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
    await expect(title).toHaveText("The dinner table so far");
    await say("The dinner table is back, with every dish. Nothing was lost.", page.locator(".table-top"));
  },
  { as: "host" },
);

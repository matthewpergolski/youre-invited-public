import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "the words on the dinner table can be read",
  {
    tldr: "The words on the dinner table are now easy to read: the dish, and the family that brings it.",
    who: "It is for every guest who looks at the table after a reply.",
    how: ["The wood of the table is darker.", "The light words on it now stand out clearly."],
  },
  async ({ page, say }) => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await say("A guest replies. Answer each question, one at a time.");
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Karl and Ute");
    await page.getByRole("button", { name: "Next" }).click();

    const rolls = page.locator('#dishes label:has(input[value="rolls"])');
    await say("Pick a dish to bring.", rolls);
    await rolls.click();
    const send = page.getByRole("button", { name: "Reply", exact: true });
    await say("Then press Reply.", send);
    await send.click();

    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    const table = page.locator(".table-top");
    await table.scrollIntoViewIfNeeded();
    await say("The dinner table. Each plate names its dish and the family that brings it, light on dark wood.", table);
    await say("Your own family's name glows blue, and it is clear too.", page.locator(".plate.mine .who").first());
  },
);

import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "the thanks says back the reply in words",
  {
    tldr: "After a reply, the thanks says what the family said: who is coming, how many, what they bring, and the note for the cook.",
    who: "It is for a guest who wonders whether the reply went through, and what it said.",
    how: [
      "Under Thank you, a short list called Your reply says it back in plain words.",
      "It is there on every visit after, too.",
      "The calendar entry says what the family brings, and how many come.",
    ],
  },
  async ({ page, say }) => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
    await say("The Rowan family opens the invitation and answers each question.");
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").fill("Rowan");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Ada, Ben and Cy");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.locator('#dishes label:has(input[value="pumpkin pie"])').click();
    await page.getByLabel("Allergies, or anything the cook should know?").fill("No nuts, please");
    const send = page.getByRole("button", { name: "Reply", exact: true });
    await say("Then press Reply.", send);
    await send.click();

    const said = page.getByRole("list", { name: "Your reply" });
    await expect(said).toContainText("The Rowan family · 3 coming");
    await say("Under Thank you, Your reply says it back: who, how many, what they bring, and the note for the cook.", said);
    await page.reload();
    await expect(said).toContainText("Bringing: Rolls and butter, Pumpkin pie");
    await say("On the next visit, the same words are there. The line over them says only: We have you down.", said);
    await say("The calendar entry now says what to bring, and how many come.", page.locator("#calendar-line"));
  },
);

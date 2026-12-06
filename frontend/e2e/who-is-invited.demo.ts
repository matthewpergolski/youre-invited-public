import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a host picks Just one person, the guest's table is for two, and Friends name each guest",
  {
    tldr: "A host says who is invited: families, friends, or just one person. A date gets a table for two.",
    who: "It is for a host whose event is not a family dinner.",
    how: [
      "The host picks Who's invited in the Event panel.",
      "For one person, the form asks only a name, and the table shows the two of you.",
      "For friends, each guest replies by name. Families read as before.",
    ],
  },
  async ({ page, say, asGuest, asHost }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const title = page.locator("#table-title");
    const event = page.getByRole("button", { name: "Event", exact: true });
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    const saved = page.getByText("Saved. Guests see these changes at their next visit.");
    await say("The host opens the Event panel, and presses Edit.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();

    const invited = panel.locator(".event-rows button", { hasText: "Who's invited" });
    await say("A new row, Who's invited, sits under Food. The host opens it.", invited);
    await invited.click();
    const pick = page.getByLabel("Who's invited");
    await say("This invitation is for a date. The host picks Just one person.", pick);
    await pick.selectOption({ label: "Just one person" });
    await panel.locator(".event-rows button", { hasText: "Food" }).click();
    await page.getByLabel("Food").selectOption({ label: "No food" });
    await expect(title).toHaveText("Just the two of us");
    await say("With no food too, the card shows just the two of us: the host, and Birch, the one guest.", page.locator(".table-top"));
    await panel.getByRole("button", { name: "Done" }).click();
    await say("The host saves the change.", save);
    await save.click();
    await expect(saved).toBeVisible();

    const viewAs = page.getByRole("button", { name: "View as your guest" });
    await say("The host looks at the invitation as the guest sees it.", viewAs);
    await viewAs.click();
    await page.locator(".host-family", { hasText: "Birch" }).click();
    const table = page.locator(".table-top.for-two");
    await expect(table).toBeVisible();
    await say("A small round table for two. The host's place comes first, then the guest's, glowing.", table);
    await table.locator(".plate.host").click();
    await expect(page.locator("#table-who")).toHaveText("Alder: your host");
    await say("A tap on a place says who it is.", page.locator("#table-who"));

    await asGuest();
    await say("Anyone with the link sees the form. It starts with Can you make it.");
    await page.getByText("Yes", { exact: true }).click();
    const name = page.getByLabel("Your name");
    await say("Then a name, and that is all: no count of people, and no names to list.", name);
    await name.pressSequentially("Rowan", { delay: 45 });
    await expect(page.getByLabel("How many people, including you?")).toHaveCount(0);

    await asHost();
    await say("Back as the host. A party with friends works the same way.");
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await invited.click();
    await say("The host picks Friends, and Dinner for the food.", pick);
    await pick.selectOption({ label: "Friends" });
    await panel.locator(".event-rows button", { hasText: "Food" }).click();
    await page.getByLabel("Food").selectOption({ label: "Dinner" });
    await panel.getByRole("button", { name: "Done" }).click();
    await save.click();
    await expect(saved).toBeVisible();
    await expect(title).toHaveText("The dinner table so far");
    const help = page.locator(".table-head .help");
    await say("The table names each guest, not a family.", help);

    await asGuest();
    await say("A friend says yes, with a name, how many, and who.");
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Your name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Maple and Sky");
    await page.getByRole("button", { name: "Next" }).click();
    const dishes = page.locator("#dishes");
    await say("The dish step asks: What are you bringing?", dishes);
    await dishes.locator('label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    await expect(page.locator(".plate.mine")).toHaveAttribute("aria-label", "Rolls and butter, Maple. Show who is coming.");
    await say("The friend's dish is on the table, under the friend's own name.", page.locator(".plate.mine"));
  },
  { as: "host" },
);

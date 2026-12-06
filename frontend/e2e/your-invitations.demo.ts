import { expect, type Page } from "@playwright/test";
import { GUEST_CODE } from "../playwright.config";
import { demo } from "./narrate";
import { anotherInvitation, isOver, replies, SPRING, WINTER } from "./opened";

// A link opened as the browser opens one, out of sight: the page on the screen stays where it is.
async function opensOutOfSight(page: Page, code: string) {
  expect((await page.request.get(`/?k=${code}`)).ok()).toBe(true);
}

demo(
  "a guest with three links sees all three on Your invitations",
  {
    tldr: "A guest who opened several invitations in one browser now sees them all on one page, with no link needed again.",
    who: "It is for a family invited to more than one event.",
    how: [
      "The browser remembers each invitation it opened by its link, up to twenty.",
      "Each one is checked again at each visit. A closed link drops off the list.",
      "Remove from this list forgets one in this browser only. The reply stays.",
    ],
  },
  async ({ page, say }) => {
    const heading = page.getByRole("heading", { level: 1 });
    const origin = new URL(page.url()).origin;
    const others = [
      await anotherInvitation(origin, "Winter Tea", "christmas-santa", WINTER),
      await anotherInvitation(origin, "Spring Picnic", "easter-spring", SPRING),
    ];
    // The family opened both links before this visit: their openings were seen then, and do not play again.
    await page.addInitScript((ids) => {
      for (const id of ids) localStorage.setItem(`flight:${id}`, "seen");
    }, others);
    await expect(heading).toHaveText("Harvest Supper");
    await say("A guest opens the link to Harvest Supper.", heading);

    await opensOutOfSight(page, WINTER);
    await replies(page, { coming: true, household: "Birch", headcount: 3, names: "Ada, Ben and Cy", dishes: ["salad"] });
    await opensOutOfSight(page, SPRING);
    await replies(page, { coming: false, household: "Birch" });
    await opensOutOfSight(page, GUEST_CODE);
    await page.reload();
    await expect(heading).toHaveText("Harvest Supper");
    await say("This family also opened its links to Winter Tea and Spring Picnic, and replied to both.", heading);

    const way = page.locator(".way-back").getByRole("link", { name: "Your invitations" });
    await say("At the top of the card, a new link says Your invitations.", way);
    await way.click();

    const tiles = page.locator(".opened-tile");
    await expect(tiles).toHaveCount(3);
    await say("Here are all three. Each tile wears its own look.", tiles.first());
    await say(
      "Each tile also says this family's reply: not yet, no, or coming with three people.",
      page.getByRole("list", { name: "Coming up" }),
    );

    const winter = page.getByRole("button", { name: /^Winter Tea/ });
    await say("Tap a tile to open that invitation. No link is needed.", winter);
    await winter.click();
    await expect(heading).toHaveText("Winter Tea");
    await say("Winter Tea opens. It is now the open invitation in this browser.", heading);

    const back = page.locator(".way-back").getByRole("link", { name: "Your invitations" });
    await say("Go back to the list.", back);
    await back.click();

    const remove = page.getByRole("button", { name: "Remove Spring Picnic from this list" });
    await say("Remove from this list forgets one invitation in this browser.", remove);
    await remove.click();
    const told = page.getByRole("status").filter({ hasText: "Spring Picnic is off this list. Your reply stays." });
    await expect(told).toBeVisible();
    await expect(tiles).toHaveCount(2);
    await say("Spring Picnic is off the list. The family's reply to it stays with the host.", told);

    const over = page.getByRole("button", { name: /^Winter Tea/ });
    isOver("Winter Tea");
    await say("Days later, Winter Tea is over. The family opens the site again.", over);
    await page.goto("/");
    await expect(page).toHaveURL(/\/invitations$/);
    const earlier = page.getByRole("button", { name: "Earlier (1)" });
    await say("The site brings them back to this list. Harvest Supper is on top. Winter Tea waits under Earlier, folded.", earlier);
    await earlier.click();
    await expect(over).toContainText("Over");
    await expect(page.getByRole("list", { name: "Earlier" })).toContainText("Winter Tea");
    await say("A tap on Earlier opens it. Winter Tea says Over.", over);

    await say("A tap on Winter Tea shows its last page.", over);
    await over.click();
    const gone = page.getByText("Winter Tea has come and gone. Thank you for being part of it.");
    await expect(gone).toBeVisible();
    await say("Winter Tea has come and gone. The family is thanked.", gone);
    const list = page.getByRole("link", { name: "Your invitations" });
    await say("Under it, Your invitations leads back to the list.", list);
    await list.click();
    await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeVisible();
    await say("Harvest Supper is still one tap away.", page.getByRole("list", { name: "Coming up" }));
  },
);

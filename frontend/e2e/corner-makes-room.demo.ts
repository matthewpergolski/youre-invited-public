import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";
import { pickLook } from "./pick-look";

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption stays
// on the screen until what it promises has happened.

// The corner has slid up out of the crosser's way, and the crosser is under it. At most one pass after it is asked.
const madeRoom = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const corner = document.querySelector(".pumpkin")?.getBoundingClientRect();
      const crosser = document.querySelector(".strutter svg")?.getBoundingClientRect();
      const up = getComputedStyle(document.querySelector(".pumpkin") as Element).translate !== "none";
      return Boolean(up && corner && crosser && crosser.left < corner.right && corner.left < crosser.right);
    },
    null,
    { timeout: 40_000 },
  );

// The corner is back in its place, and the crosser has gone.
const settled = (page: Page) =>
  page.waitForFunction(() => !/making-room|settling/.test(document.querySelector(".pumpkin")?.getAttribute("class") ?? ""), null, {
    timeout: 20_000,
  });

// The foot of the page, where the card ends above the corner. Its walk has not begun yet: it begins soon after the page opens.
const toTheFoot = (page: Page) => page.locator(".card").evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

demo(
  "the corner slides up out of the way of a crosser that walks or rolls, and settles back after it has gone by",
  {
    tldr: "A grill, a hoop, or a deckchair's sign in the corner now slides up out of the way when the crosser comes by.",
    who: "It is for every guest who sees one of these looks.",
    how: [
      "Before, the crosser walked behind the corner drawing, and the two ran into each other.",
      "Now the corner slides up as the crosser comes near, and the crosser passes under it.",
      "Once the crosser has gone by, the corner settles back where it was.",
    ],
  },
  async ({ page, say, asGuest, asHost }) => {
    for (const [name, words] of [
      ["Father's Day", "The bears walk by, and the grill slides up out of their way."],
      ["Game day: basketball", "The kangaroo hops by, and the hoop slides up out of its way."],
      ["Retirement", "The deckchair rolls by, and the sign slides up out of its way."],
    ] as const) {
      const panel = page.locator('.hostpanel[aria-label="Event"]');
      const event = page.getByRole("button", { name: "Event", exact: true });
      await say(`The host picks the ${name} look, and saves it.`, event);
      await event.click();
      await panel.getByRole("button", { name: "Edit" }).click();
      await panel.locator(".event-rows button", { hasText: "Look" }).click();
      await pickLook(panel, name);
      await event.click();
      const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
      await save.click();
      await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

      await asGuest();
      await toTheFoot(page);
      await say(`A guest opens it. Watch the corner. ${words}`, page.locator("svg.pumpkin"));
      await madeRoom(page);
      await say("The two never run into each other. Then the corner settles back where it was.", page.locator("svg.pumpkin"));
      await settled(page);
      await asHost();
    }
  },
  { as: "host" },
);

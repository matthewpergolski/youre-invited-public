import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";

// As a phone's text-size setting does it: twice the root's size, which every size in rem or em follows.
const largeText = (page: Page) => page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%"));

demo(
  "with large text on a phone, the invitation fits the screen",
  {
    tldr: "With large text on a phone, the invitation and host mode now fit the screen. Nothing runs off the edge.",
    who: "It is for every guest and host who reads with large text on a phone.",
    how: [
      "Labels, buttons, and links wrap onto a new line where the row has no room.",
      "The four countdown tiles go two over two.",
      "A turkey's bubble stays clear of the words under it.",
    ],
  },
  async ({ page, say, asGuest }) => {
    const phone = (page.viewportSize()?.width ?? 0) < 600;
    await say("This is host mode at the normal text size.");
    await largeText(page);
    const bar = page.locator(".hostbar");
    const tiles = page.locator(".bigcount-tiles");
    if (!phone) {
      await say("Now the text is twice as large. On a computer the card has room, so it keeps its shape.", bar);
      await say("The countdown's four tiles stay in one row.", tiles);
      await asGuest();
      await largeText(page);
      await say("A guest's card, with large text, keeps its shape too.", page.locator(".reply-by"));
      return;
    }
    await say("Now the text is twice as large. The panel buttons stack, one to a row, each word whole.", bar);
    await say("The countdown's tiles go two over two, so the page does not scroll sideways.", tiles);

    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await say("Open the Menu panel.", menu);
    await menu.click();
    await say("Edit goes under the title, and the count of open dishes reads whole.", page.locator(".hostpanel .households-head"));
    await say("Each dish card has a row of its own, so its name is not broken.", page.locator(".menu-card").first());

    await asGuest();
    await largeText(page);
    const label = page.locator(".reply-days");
    await expect(label).toBeVisible();
    const before = await page.addStyleTag({ content: ".reply-days { white-space: nowrap }" });
    await say("A guest's card, with large text. Before this change, this label ran past the edge of the card.", label);
    await before.evaluate((style) => style.remove());
    await say("Now its words wrap inside the card.", label);
    await say("At the card's foot, each turkey's bubble now sits in the room above the line under it.", page.locator(".made-by-row"));
  },
  { as: "host" },
);

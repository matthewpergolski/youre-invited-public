import { expect, type Page } from "@playwright/test";
import { GUEST_CODE, HOST_CODE } from "../playwright.config";
import { demo } from "./narrate";
import { anotherInvitation, HARVEST, hostLinkOf, WINTER } from "./opened";

// A link opened as the browser opens one, out of sight: the page on the screen stays where it is.
async function opensOutOfSight(page: Page, link: string) {
  expect((await page.request.get(`/${link}`)).ok()).toBe(true);
}

demo(
  "the way to Your invitations is one link at the top of the card, the same for a guest, the host of one, and the admin",
  {
    tldr: "Guests and hosts find Your invitations in one place: the top of the card, in the same words and look.",
    who: "It is for a person who hosts one invitation and is a guest of another.",
    how: [
      "A guest and the host of one see it when this browser opened two invitations or more.",
      "The admin always sees it. So does the Practice page.",
      "It is the card's first line, above the host bar in host mode, and nowhere else.",
    ],
  },
  async ({ page, say }) => {
    const origin = new URL(page.url()).origin;
    const winter = await anotherInvitation(origin, "Winter Tea", "christmas-santa", WINTER);
    // This person opened each link before this visit: each opening was seen then, and does not play again.
    await page.addInitScript(
      (ids) => {
        for (const id of ids) {
          localStorage.setItem(`flight:${id}`, "seen");
          localStorage.setItem(`flight-host:${id}`, "seen");
        }
      },
      [HARVEST, winter],
    );
    await opensOutOfSight(page, `?k=${WINTER}`);
    await opensOutOfSight(page, `?k=${GUEST_CODE}`);
    await page.reload();

    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Harvest Supper");
    await say("This is a guest's card for Harvest Supper. This browser also opened Winter Tea.", heading);
    const top = page.locator(".way-back").getByRole("link", { name: "Your invitations" });
    await say("At the top of the card, before You're invited, is Your invitations.", top);

    await opensOutOfSight(page, await hostLinkOf(origin, HARVEST));
    await page.reload();
    const bar = page.locator(".host-title");
    await expect(bar).toContainText("Harvest Supper");
    await say("Now the same browser opens the host link of Harvest Supper. This is host mode.", bar);
    await say("In host mode it is in the same place, above the host bar, with the same words and look.", top);
    await say("Tap it.", top);
    await top.click();
    const tiles = page.locator(".opened-tile");
    await expect(tiles).toHaveCount(2);
    await say("This browser's own list opens, with both invitations.", page.getByRole("list"));

    // As a page: in WebKit, the admin link opened by Playwright's `page.request` did not open the admin's list here.
    await page.goto(`/?host=${HOST_CODE}`);
    await page.waitForURL((address) => !/[?&]host=/.test(address.search));
    const harvest = page.getByRole("button", { name: /^Harvest Supper/ });
    await expect(harvest).toBeVisible();
    await say("Now this browser opens the admin link. The admin's list holds every invitation. Tap Harvest Supper.", harvest);
    await harvest.click();
    await expect(bar).toContainText("Harvest Supper");
    const button = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The admin always gets it, in the same place.", button);
    await say("Tap it.", button);
    await button.click();
    const adminTiles = page.locator(".admin-tile");
    await expect(adminTiles).toHaveCount(2);
    await say(
      "The admin's own list opens, with Share with guests, Share with its host, and New invitation, as before.",
      adminTiles.first(),
    );
  },
);

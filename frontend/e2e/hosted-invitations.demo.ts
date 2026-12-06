import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";
import { anotherInvitation, HARVEST, hostLinkOf, replies, SPRING, WINTER } from "./opened";

// A link opened as the browser opens one, out of sight: the page on the screen stays where it is.
async function opensOutOfSight(page: Page, link: string) {
  expect((await page.request.get(`/${link}`)).ok()).toBe(true);
}

demo(
  "one browser hosts two invitations and is a guest of two, and each is a tap away",
  {
    tldr: "One browser now lists every invitation you host and every one you are a guest of. Each one is a tap away.",
    who: "It is for a person who hosts one invitation or more and is a guest of others.",
    how: [
      "A host link puts its invitation on this browser's list, beside the guest links.",
      "Each one is checked at each visit. A new host code takes it off the list.",
      "A tap on a hosted tile opens host mode. A tap on a guest tile puts host mode away.",
    ],
  },
  async ({ page, say }) => {
    const origin = new URL(page.url()).origin;
    const brunch = await anotherInvitation(origin, "Birthday Brunch", "birthday", "made-up-code-for-birthday-brunch");
    const winter = await anotherInvitation(origin, "Winter Tea", "christmas-santa", WINTER);
    const spring = await anotherInvitation(origin, "Spring Picnic", "easter-spring", SPRING);
    // This person opened each link before this visit: each opening was seen then, and does not play again.
    await page.addInitScript(
      (ids) => {
        for (const id of ids) {
          localStorage.setItem(`flight:${id}`, "seen");
          localStorage.setItem(`flight-host:${id}`, "seen");
        }
      },
      [HARVEST, brunch, winter, spring],
    );
    // Host links last: a guest link after one deletes the host cookie, and in WebKit Playwright's `page.request` does not
    // apply a delete. A page in WebKit does: your-invitations.spec.ts opens a guest link in host mode as a page.
    await opensOutOfSight(page, `?k=${WINTER}`);
    await replies(page, { coming: true, household: "Birch", headcount: 2, names: "Ada and Ben", dishes: ["salad"] });
    await opensOutOfSight(page, `?k=${SPRING}`);
    await opensOutOfSight(page, await hostLinkOf(origin, HARVEST));
    await opensOutOfSight(page, await hostLinkOf(origin, brunch));
    await page.goto("/");

    const bar = page.locator(".host-title");
    await expect(bar).toContainText("Birthday Brunch");
    await say("This person is in host mode of Birthday Brunch, an invitation they host.", bar);
    await say("They also host Harvest Supper, and are a guest of Winter Tea and Spring Picnic.", bar);

    const toList = page.locator(".way-back").getByRole("link", { name: "Your invitations" });
    await say("The top of the card has a link, Your invitations. Tap it.", toList);
    await toList.click();

    const tiles = page.locator(".opened-tile");
    await expect(tiles).toHaveCount(4);
    await say("All four invitations are on one list, newest first.", page.getByRole("list"));
    const hosted = tiles.filter({ hasText: "You host this" });
    await expect(hosted).toHaveCount(2);
    await say("The two this person hosts say You host this.", hosted.first());
    const guestTile = page.getByRole("button", { name: /^Winter Tea/ });
    await say("A guest tile says this browser's own reply. Winter Tea says coming, with two people.", guestTile);

    await say("Tap Winter Tea.", guestTile);
    await guestTile.click();
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Winter Tea");
    await expect(page.getByText("Host mode", { exact: true })).toBeHidden();
    await say("Winter Tea opens as a guest sees it. Host mode is put away, and not lost.", heading);

    const back = page.locator(".way-back").getByRole("link", { name: "Your invitations" });
    await say("At the top of the card, Your invitations leads back to the list.", back);
    await back.click();

    const harvest = page.getByRole("button", { name: /^Harvest Supper/ });
    await say("Tap Harvest Supper, which this person hosts.", harvest);
    await harvest.click();
    await expect(bar).toContainText("Harvest Supper");
    await say("Host mode of Harvest Supper opens. No host link was needed.", bar);

    await say("Your invitations in the host bar leads back again.", toList);
    await toList.click();
    const brunchTile = page.getByRole("button", { name: /^Birthday Brunch/ });
    await say("Tap Birthday Brunch.", brunchTile);
    await brunchTile.click();
    await expect(bar).toContainText("Birthday Brunch");
    await say("Birthday Brunch is back in host mode. Each invitation is one tap from the others.", bar);
  },
);

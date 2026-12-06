import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";
import { aSecondInvitationAndItsHostLink, openAsHost, WINTER_GUEST } from "./open-host";

// The caption stays until the opening has landed. With less motion there is none, and this passes at once.
const theOpeningEnds = (page: Page) =>
  page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".voyage-done"), null, {
    timeout: 25_000,
  });

demo(
  "the host of one invitation sees its opening once, then host mode's welcome",
  {
    tldr: "The host of one invitation now sees its opening flight once in a browser, then host mode's welcome.",
    who: "It is for the host of one invitation, who wants to see what the guests see.",
    how: [
      "The host's opening has a mark of its own in the browser, beside the guest's mark.",
      "Neither the host's visit nor the guest's uses up the other's opening.",
      "The admin link does not change. It has no opening.",
    ],
  },
  async ({ page, say }) => {
    const title = page.locator(".host-title");
    const heading = page.getByRole("heading", { level: 1 });
    const hostLink = `/${await aSecondInvitationAndItsHostLink(new URL(page.url()).origin)}`;

    await say("The admin made a new invitation, Winter Tea, and sent its host link to the person who hosts it.");
    await say("That person opens the host link for the first time in this browser. The opening plays.");
    await page.goto(hostLink);
    await theOpeningEnds(page);
    await expect(title).toHaveText("Host mode · Winter Tea");
    await say("The opening lands, and host mode's welcome comes over the house.", title);

    await say("The host opens the same link again. There is no opening this time.");
    await page.goto(hostLink);
    await expect(title).toHaveText("Host mode · Winter Tea");
    await say("It goes straight to host mode, with its welcome. The host saw the opening once.", title);

    await say("Now this browser leaves host mode, and opens the guest link of Winter Tea.");
    await page.context().clearCookies();
    await page.goto(WINTER_GUEST);
    await theOpeningEnds(page);
    await expect(heading).toHaveText("Winter Tea");
    await say("The guest's opening still plays. The host's visit did not use it up.", heading);

    await say("Last, the admin opens Winter Tea in this browser. The admin gets no opening, as before.");
    await openAsHost(page, /^Winter Tea/);
    await expect(title).toHaveText("Host mode · Winter Tea");
    await expect(page.locator(".voyage")).toHaveCount(0);
    await say("Host mode opens with its welcome alone.", title);
  },
);

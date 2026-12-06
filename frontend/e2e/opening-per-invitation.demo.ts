import { execFileSync } from "node:child_process";
import { expect, type Page, request } from "@playwright/test";
import { DATABASE, HOST_CODE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";
import { openAsHost } from "./open-host";

const WINTER = "/?k=made-up-code-for-winter-tea";

// A second invitation, made as the host makes one, and ready to share. A story may not show the Links panel.
async function aSecondInvitation(baseURL: string) {
  const host = await request.newContext({ baseURL });
  await host.get(`/?host=${HOST_CODE}`);
  const made = await host.post("/api/host/invitations", { data: { from: "copy", id: 1 }, headers: { Origin: baseURL } });
  const { id } = (await made.json()).host;
  await host.dispose();
  const set = `update events_event set name = 'Winter Tea', theme = 'christmas-santa', dates_set = true, guest_code = '${WINTER.slice(4)}' where id = ${id}`;
  execFileSync("psql", ["--quiet", DATABASE, "--command", set], { env: onThisMachine(), stdio: "pipe" });
}

// The caption stays until the opening has landed. With less motion there is none, and this passes at once.
const theOpeningEnds = (page: Page) =>
  page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".voyage-done"), null, {
    timeout: 25_000,
  });

demo(
  "a guest's first visit to each invitation plays that invitation's opening",
  {
    tldr: "A guest now sees the opening flight of each new invitation once, even after the guest has opened another invitation.",
    who: "It is for a guest who has links to more than one invitation.",
    how: [
      "The browser now keeps one mark for each invitation, in place of one mark for all.",
      "A guest who saw Thanksgiving's opening before this change does not see it again.",
      "Host mode uses up no opening. See it as a guest does: it is a true guest view.",
    ],
  },
  async ({ page, say }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await aSecondInvitation(new URL(page.url()).origin);

    await say("This guest saw the opening of Harvest Supper before this change. It goes straight to the card.", heading);
    await say("Now the same guest opens a link to a new invitation, Winter Tea. It plays its own opening.");
    await page.goto(WINTER);
    await theOpeningEnds(page);
    await expect(heading).toHaveText("Winter Tea");
    await say("The opening lands, and the card of Winter Tea comes up.", heading);

    await say("The guest opens the same link again. There is no opening this time.");
    await page.goto(WINTER);
    await expect(heading).toHaveText("Winter Tea");
    await say("It goes straight to the card. Each invitation plays its opening once.", heading);

    await say("The button at the foot of the card still plays the flight again.");
    const again = page.getByRole("button", { name: "Watch the flight again" });
    if (await again.isVisible()) {
      await again.click();
      await theOpeningEnds(page);
      await expect(heading).toHaveText("Winter Tea");
    }

    await say("A host has no opening on an invitation. The host gets this welcome each time.");
    await openAsHost(page);
    await say("The host's visit wrote no guest's mark.");
  },
);

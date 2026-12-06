import { expect } from "@playwright/test";
import { HOST_CODE } from "../playwright.config";
import { demo } from "./narrate";

demo(
  "the admin shares the admin link, after a question",
  {
    tldr: "The admin can now share the admin link from Links. It asks first, because the link opens every invitation.",
    who: "It is for the admin. A host of one invitation never sees it.",
    how: [
      "In Links, the admin link has Share beside its Copy.",
      "Share asks: Share it, or Keep it. Keep it sends nothing.",
      "The link's preview is the plain envelope, with no invitation's name.",
    ],
  },
  async ({ page, say }) => {
    const links = page.getByRole("button", { name: "Links", exact: true });
    await say("The admin is in host mode. The new Share is in Links, beside the admin link's Copy.", links);
    await say("Links shows the codes of the links, so this video stays out of it.", links);
    await say("Share asks first: this link opens every invitation, with every guest's reply. Share it?", links);

    // What the person who gets the link sees, out of the admin's tab: the message's picture, then the link itself.
    await page.goto("/preview.png");
    const envelope = page.locator("img");
    await expect(envelope).toBeVisible();
    await say("In a message, the admin link shows this plain envelope. It names no invitation.", envelope);

    await page.context().clearCookies();
    await page.goto(`/?host=${HOST_CODE}`);
    await page.waitForURL((address) => !/[?&]host=/.test(address.search));
    const list = page.getByRole("heading", { name: "Your invitations" });
    await expect(list).toBeVisible();
    await say("The person who opens it gets the list of every invitation. That is why Share asks first.", list);
  },
  { as: "host" },
);

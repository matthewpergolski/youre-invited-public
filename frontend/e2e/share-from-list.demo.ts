import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a host shares one invitation's link from the list",
  {
    tldr: "A host can share an invitation from the list, without opening it first.",
    who: "It is for a host who keeps several invitations.",
    how: [
      "Each invitation that is ready has its own Share with guests button.",
      "A browser with a share sheet opens it. Others copy the message and the link.",
      "An invitation that is not ready, or is closed, has no Share with guests button.",
    ],
  },
  async ({ page, say }) => {
    // A share sheet is the system's own window, which a recording cannot show. The copy holds the same words.
    if (page.context().browser()?.browserType().name() === "chromium") await page.context().grantPermissions(["clipboard-write"]);
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined }));

    const list = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The host goes back to the list of invitations.", list);
    await list.click();

    const share = page.getByRole("button", { name: "Share with guests, Harvest Supper" });
    await say("This browser has no share sheet, so Share with guests on Harvest Supper copies the message and the link.", share);
    await share.click();

    const copied = page.getByRole("listitem").getByRole("status");
    await expect(copied).toHaveText("Copied. Paste it where you like.");
    await say("The message and the link are copied. The host is still on the list.", copied);

    const add = page.getByRole("button", { name: "+ New invitation" });
    await say("Now the host starts a new invitation.", add);
    await add.click();
    const copy = page.getByRole("button", { name: "Copy Harvest Supper" });
    await say("This one is a copy of Harvest Supper.", copy);
    await copy.click();
    await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");

    await say("It opens with no name and no dates. Back to the list.", list);
    await list.click();

    const draft = page.getByRole("button", { name: /^New invitation/ });
    await expect(draft).toContainText("Not shared yet");
    await expect(page.getByRole("button", { name: /^Share with guests, New invitation/ })).toHaveCount(0);
    await say("A new invitation says Not shared yet, and it has no Share with guests button.", draft);
  },
  { as: "host" },
);

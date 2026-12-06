import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "the admin hides an invitation, brings it back, and deletes it for good",
  {
    tldr: "The admin can hide an invitation, bring it back, or delete a hidden one for good.",
    who: "It is for the admin, who keeps every invitation on one list.",
    how: [
      "Hide closes the invitation to its guests and its host at once. Undo opens it again.",
      "A delete works only from Hidden, and only after the admin types the name.",
      "Before the delete, the site emails the admin a copy of the replies.",
    ],
  },
  async ({ page, say }) => {
    const list = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The admin goes back to the list of invitations.", list);
    await list.click();

    const hide = page.getByRole("button", { name: "Hide Harvest Supper" });
    await say("Hide is the third button on each invitation. One tap hides it.", hide);
    await hide.click();
    const undo = page.getByRole("button", { name: "Undo" });
    await say("Guests and its host link cannot open it now. Undo brings it back.", undo);
    await undo.click();
    await expect(page.getByRole("button", { name: /^Harvest Supper/ })).toBeFocused();

    await say("The admin hides it again, to delete it.", hide);
    await hide.click();
    const hidden = page.getByRole("button", { name: "Hidden (1)" });
    await say("Hidden invitations wait under the list.", hidden);
    await hidden.click();
    const ask = page.getByRole("button", { name: "Delete Harvest Supper for good" });
    await say("Delete for good asks first.", ask);
    await ask.click();

    const group = page.getByRole("group", { name: "Delete Harvest Supper for good" });
    await say("It says what goes, and that a copy of the replies goes to the admin's email first.", group);
    await group.getByRole("textbox").fill("Harvest Supper");
    const go = group.getByRole("button", { name: "Delete for good" });
    await say("With the name typed, the button works.", go);
    await go.click();
    const done = page.getByRole("status").filter({ hasText: "is deleted." });
    await expect(done).toHaveText("Harvest Supper is deleted. The copy went to your email.");
    await say("It is deleted, and the copy is in the admin's email.", done);
  },
  { as: "host" },
);

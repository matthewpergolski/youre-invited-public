import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "a host keeps several invitations, and a tab writes only to the one it shows",
  {
    tldr: "A host can keep several invitations on one site.",
    who: "It is for a host with more than one gathering to plan.",
    how: ["Each invitation has its own guest link and its own replies.", "A tab that shows one invitation cannot change another."],
  },
  async ({ page, say }) => {
    const back = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    const supper = page.getByRole("button", { name: /^Harvest Supper/ });
    const title = page.locator(".host-title");
    const panel = (name: string) => page.getByRole("button", { name, exact: true });

    await say("Your invitations shows them all.", back);
    await back.click();

    await expect(supper).toContainText("Open");
    await say("A row has the name, the day, the theme, and Open until the last day has passed.", supper);

    await say("A row opens that invitation. Your invitations comes back.", supper);
    await supper.click();
    await expect(title).toHaveText("Host mode · Harvest Supper");
    await back.click();

    const add = page.getByRole("button", { name: "+ New invitation" });
    await expect(add).toBeVisible();
    await say("New invitation starts another. A copy is the quick way.", add);
    await add.click();
    await page.getByRole("button", { name: "Copy Harvest Supper" }).click();
    await expect(title).toHaveText("Host mode · New invitation");
    await panel("Event").click();

    const where = page.getByText("At the Alder home in Maple Grove.").first();
    await say("It keeps the place and the host. The name is empty, and the dates are a placeholder.", where);

    await say("The menu and the questions stay too.", panel("Menu"));
    await panel("Menu").click();

    await say("The replies do not. This copy has none.", panel("Replies"));
    await panel("Replies").click();
    await expect(page.getByText("No family is on your list, and none has replied yet.")).toBeVisible();

    await say("Its guest link is its own, under Links. This video keeps Links shut.", panel("Links"));
    await back.click();

    const copy = page.getByRole("button", { name: /^New invitation/ });
    await expect(copy).toContainText("Not shared yet");
    await say("The copy has its own row. Its link stays locked until it has a name and dates.", copy);

    await say("Harvest Supper keeps its own reply, from the Birch family.", supper);
    await supper.click();
    await panel("Replies").click();

    const birch = page.getByRole("button", { name: /^Birch/ });
    await expect(birch).toBeVisible();

    await say("Off screen, this video acts as another tab that opens the copy.");
    // A recording has one page. This sends what a tap on that row sends from the other tab, with the same session.
    const opened = await page.evaluate(async () => {
      const { invitations } = await (await fetch("/api/host/invitations")).json();
      const other = invitations.find((row: { name: string }) => !row.name.trim());
      const sent = await fetch("/api/host/select", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ id: other.id }),
      });
      return sent.status;
    });
    expect(opened).toBe(200);

    await say("This tab still shows Harvest Supper. The host tries to delete the reply.", birch);
    await birch.click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete the Birch reply" }).click();

    const refused = page.getByRole("alert").filter({
      hasText: "This tab was showing Harvest Supper, but another tab opened a different invitation. Nothing was saved.",
    });
    await expect(refused).toBeVisible();
    await expect(title).toHaveText("Host mode · Harvest Supper");
    await say("The tab refuses. Nothing was saved, and the reply is still here.", refused);
    await expect(page.getByRole("button", { name: "Delete the Birch reply" })).toBeVisible();
  },
  { as: "host" },
);

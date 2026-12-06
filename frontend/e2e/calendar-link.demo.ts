import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, request } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";
import { guestHeaders } from "./open-host";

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

demo(
  "an older tab's calendar link never gives another invitation",
  {
    tldr: "Add it to your calendar now adds the invitation on the page. An older tab never adds another invitation.",
    who: "It is for a guest who has links to more than one invitation.",
    how: [
      "The Apple and Outlook links now name the invitation that their page shows.",
      "A tab whose browser opened another invitation since says that it is out of date.",
      "The Google link already named the invitation on its page, and still does.",
    ],
  },
  async ({ page, say }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await aSecondInvitation(new URL(page.url()).origin);
    const { stamp, dishes } = await (await page.request.get("/api/invite")).json();
    // A dish that several may bring: the Birch family's reply holds one of the others.
    const open = dishes.find(
      (dish: { host: boolean; shared: boolean; key: string }) => dish.shared && !dish.host && dish.key !== "other",
    ).key;
    const yes = { coming: true, household: "Spruce", headcount: 2, names: "Karl and Ute", dishes: [open], stamp };
    expect((await page.request.post("/api/reply", { data: yes, headers: await guestHeaders(page) })).status()).toBe(200);
    await page.reload();
    const line = page.locator("#calendar-line");
    const apple = line.getByRole("link", { name: "Apple" });
    await expect(heading).toHaveText("Harvest Supper");

    await say("The Spruce family said yes to Harvest Supper. Their thanks has links to add it to a calendar.", line);
    await say("In another tab, the same family now opens its link to a second invitation, Winter Tea.");
    const other = await page.context().newPage();
    await other.goto(WINTER);
    await expect(other.getByRole("heading", { level: 1 })).toHaveText("Winter Tea");
    await other.close();

    await say("This older tab still shows Harvest Supper. Before this change, Apple here gave the Winter Tea entry.", heading);
    await say("Now press Apple in this older tab.", apple);
    await apple.click();
    const outOfDate = page.getByText("This tab is out of date. Open the link for this invitation again, then add it to your calendar.");
    await expect(outOfDate).toBeVisible();
    await say("The page says this tab is out of date. It gives no entry for another invitation.", outOfDate);

    await say("As the page says, the family opens its link to Harvest Supper again.");
    await page.goto(`/?k=${GUEST_CODE}`);
    await page.waitForURL((address) => !/[?&]k=/.test(address.search));
    await expect(heading).toHaveText("Harvest Supper");
    await say("Press Apple again. This time the Harvest Supper entry comes, ready for the calendar.", apple);
    const download = page.waitForEvent("download");
    await apple.click();
    expect((await readFile((await (await download).path()) as string, "utf8")).match(/^SUMMARY:(.*)\r$/m)?.[1]).toBe("Harvest Supper");
    await say("Each calendar link adds the invitation on its own page, and no other.", line);
  },
);

import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";

const sql = (command: string) => execFileSync("psql", ["--quiet", DATABASE, "--command", command], { env: onThisMachine(), stdio: "pipe" });

// Three more made-up invitations beside Harvest Supper: one open with replies, one over, and one not shared yet.
function moreInvitations() {
  const copy = (name: string, code: string, change: string) => {
    sql(
      `insert into events_event (name, theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, dates_set, guest_code)
       select '${name}', theme, starts_at, time_zone, place_line, town, town_says, town_lat, town_lon, host_name, host_household, host_headcount, reply_by, last_day, email_replies, true, '${code}' from events_event where id = 1`,
    );
    sql(`update events_event set ${change} where guest_code = '${code}'`);
  };
  copy(
    "Winter Tea",
    "made-up-story-winter",
    "theme = 'christmas-santa', starts_at = '2031-12-20 20:00+00', reply_by = '2031-12-10', last_day = '2031-12-21'",
  );
  copy(
    "Spring Brunch",
    "made-up-story-spring",
    "theme = 'easter-spring', starts_at = '2026-04-05 16:00+00', reply_by = '2026-03-25', last_day = '2026-04-06'",
  );
  copy("", "made-up-story-draft", "theme = 'birthday', dates_set = false, starts_at = '2032-06-29 23:00+00'");
  const replies = [
    ["made-up-story-winter", "Cedar", true, 4],
    ["made-up-story-winter", "Dogwood", true, 3],
    ["made-up-story-winter", "Elm", false, 0],
    ["made-up-story-spring", "Cedar", true, 6],
  ]
    .map(
      ([code, household, coming, headcount]) =>
        `((select id from events_event where guest_code = '${code}'), '${household}', '${String(household).toLowerCase()}', ${coming}, ${headcount}, '', false, '', '', now(), now())`,
    )
    .join(", ");
  sql(
    `insert into events_reply (event_id, household, household_key, coming, headcount, names, other, other_detail, food_note, created_at, updated_at) values ${replies}`,
  );
}

demo(
  "the host's list shows each invitation as a picture tile, with its replies",
  {
    tldr: "The host's list of invitations is now a set of picture tiles, each with how many people are coming.",
    who: "It is for a host who keeps several invitations.",
    how: [
      "Each tile wears its invitation's picture, with its state on the corner.",
      "Under the name, the tile counts the replies, the families coming, and the people.",
      "Both share buttons stay on each tile. A new one starts from a picture of its look.",
    ],
  },
  async ({ page, say }) => {
    // A share sheet is the system's own window, which a recording cannot show. The copy holds the same words.
    if (page.context().browser()?.browserType().name() === "chromium") await page.context().grantPermissions(["clipboard-write"]);
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined }));
    moreInvitations();

    const list = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The host goes back to the list of invitations.", list);
    await list.click();

    const supper = page.locator(".admin-tile", { hasText: "Harvest Supper" });
    await expect(supper).toContainText("1 replied · 1 coming · 2 people");
    await say("Each invitation is a tile in its own look. Harvest Supper is open, and two people are coming.", supper);

    const tea = page.locator(".admin-tile", { hasText: "Winter Tea" });
    await expect(tea).toContainText("3 replied · 2 coming · 7 people");
    await say("Winter Tea has three replies: two families coming, with seven people.", tea);

    const earlier = page.getByRole("button", { name: "Earlier (1)" });
    await say("Invitations that are over wait under Earlier, folded. The button says how many.", earlier);
    await earlier.click();
    const brunch = page.locator(".admin-tile", { hasText: "Spring Brunch" });
    await expect(brunch).toContainText("Over");
    await say("A tap opens it. Spring Brunch is over. It says Over, and its picture fades.", brunch);

    const draft = page.locator(".admin-tile", { hasText: "Not shared yet" });
    await expect(draft).not.toContainText("coming");
    await say("A new invitation says Not shared yet. It has no numbers until its link can go out.", draft);

    const share = page.getByRole("button", { name: "Share with guests, Harvest Supper" });
    await say("Share with guests still sits on the tile. Here it copies the message and the link.", share);
    await share.click();
    const copied = supper.getByRole("status");
    await expect(copied).toHaveText("Copied. Paste it where you like.");
    await say("The tile says the link is copied. The host is still on the list.", copied);

    const open = page.getByRole("button", { name: /^Winter Tea/ });
    await say("A tap on a tile opens that invitation.", open);
    await open.click();
    await expect(page.locator(".host-title")).toHaveText("Host mode · Winter Tea");
    await say("Winter Tea opens in host mode. Back to the list.", list);
    await list.click();

    const add = page.getByRole("button", { name: "+ New invitation" });
    await say("Now the host starts a new invitation.", add);
    await add.click();
    const christmas = page.getByRole("button", { name: "Start with the Christmas menu" });
    await say("Each menu to start from is a small picture of its look. The host picks Christmas.", christmas);
    await christmas.click();
    const start = page.getByRole("button", { name: /^Start with \d+ dishes$/ });
    await say("The host keeps every dish, and starts.", start);
    await start.click();
    await expect(page.locator(".host-title")).toHaveText("Host mode · New invitation");
    await say("The new invitation opens in host mode, in the Christmas look.");
  },
  { as: "host" },
);

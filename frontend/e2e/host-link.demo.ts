import { expect, request } from "@playwright/test";
import { HOST_CODE } from "../playwright.config";
import { demo } from "./narrate";

demo(
  "the admin gives one invitation a host link of its own",
  {
    tldr: "An invitation now has its own host link. It opens that invitation in host mode, and no other.",
    who: "It is for the admin, who hands one invitation to another host.",
    how: [
      "The admin shares it from Links, or with Share with its host on the list.",
      "Its host sees that invitation only: no list, and no other invitation.",
      "A new host link, made in Links, closes the old one at once.",
    ],
  },
  async ({ page, say }) => {
    // A share sheet is the system's own window, which a recording cannot show. The copy holds the same link.
    if (page.context().browser()?.browserType().name() === "chromium") await page.context().grantPermissions(["clipboard-write"]);
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined }));

    const list = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The admin goes back to the list of invitations.", list);
    await list.click();

    const share = page.getByRole("button", { name: "Share with its host, Harvest Supper" });
    await say("Share with its host on Harvest Supper copies that invitation's own host link.", share);
    await share.click();
    const copied = page.getByRole("listitem").getByRole("status");
    await expect(copied).toHaveText("Copied. Send it only to this invitation's host.");
    await say("The link is copied. It is not the admin's own link.", copied);

    // The admin's side, out of view: the same link the copy holds, and later a new one. Links shows codes, so it stays out of the video.
    const admin = await request.newContext({ baseURL: new URL(page.url()).origin });
    await admin.get(`/?host=${HOST_CODE}`);
    const { invitations } = await (await admin.get("/api/host/invitations")).json();
    const id = invitations.find((row: { name: string }) => row.name === "Harvest Supper").id;
    const { link } = await (await admin.post("/api/host/host-link", { data: { id } })).json();

    await page.context().clearCookies();
    await page.goto(link);
    await page.waitForURL((address) => !/[?&]host=/.test(address.search));
    const title = page.locator(".host-title");
    await expect(title).toHaveText("Host mode · Harvest Supper");
    await say("Now the person who got the link opens it. Host mode shows Harvest Supper.", title);

    const bar = page.locator(".hostbar");
    await expect(list).toHaveCount(0);
    await say("There is no Your invitations button. The server refuses the list and every other invitation.", bar);

    const replies = page.getByRole("button", { name: "Replies", exact: true });
    await say("This host still sees the replies, and can change this invitation.", replies);
    await replies.click();
    const panel = page.getByRole("region", { name: "Replies" });
    await expect(page.getByRole("checkbox", { name: "Email me when a family replies" })).toHaveCount(0);
    await say("Replies has no email switch here. That email goes to the admin's inbox, so it is the admin's.", panel);

    await admin.post("/api/host/host-link/new", { data: { id } });
    await admin.dispose();
    await say("Out of view, the admin presses Make a new host link in Links, and says yes.", title);
    await page.reload();
    const locked = page.getByText("This invitation opens from its link.");
    await expect(locked).toBeVisible();
    await say("At once, the old link opens nothing. Its host needs the new one.", locked);
  },
  { as: "host" },
);

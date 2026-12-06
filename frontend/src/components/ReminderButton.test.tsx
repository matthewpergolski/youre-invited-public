import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Host } from "../api/client";
import { aHost, aHousehold, builtIn, stayOver } from "../made-up";
import { HouseholdsPanel } from "./HouseholdsPanel";
import { LinksPanel } from "./LinksPanel";
import { DOWNLOADED, DOWNLOADED_AND_COPIED, notCopied } from "./ReminderButton";

const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const ALMOST = "Harvest Supper is almost here! We can't wait to see you.";

// The browser: the server's answers to a reminder picture, the phone's sheet (or none), the clipboard, and downloads.
function aBrowser({ files = true, refused = "", abort = false, clipboard = true } = {}) {
  const asked: string[] = [];
  const shared: ShareData[] = [];
  const copied: string[] = [];
  const downloaded: string[] = [];
  globalThis.fetch = mock(async (address: string | URL | Request) => {
    asked.push(String(address));
    return refused
      ? new Response(JSON.stringify({ error: refused }), { status: 409, headers: { "Content-Type": "application/json" } })
      : new Response(GIF, { headers: { "Content-Type": "image/gif" } });
  }) as unknown as typeof fetch;
  Object.defineProperty(navigator, "canShare", {
    configurable: true,
    value: files ? (data: ShareData) => Boolean(data.files?.length) : undefined,
  });
  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: async (data: ShareData) => {
      if (abort) throw new DOMException("The host closed the sheet.", "AbortError");
      shared.push(data);
    },
  });
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        if (!clipboard) throw new Error("no clipboard");
        copied.push(text);
      },
    },
  });
  URL.createObjectURL = () => "blob:made-up";
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloaded.push(this.download);
  };
  return { asked, shared, copied, downloaded };
}

const realFetch = globalThis.fetch;
const realClick = HTMLAnchorElement.prototype.click;
beforeEach(() => cleanup());
afterEach(() => {
  globalThis.fetch = realFetch;
  HTMLAnchorElement.prototype.click = realClick;
  for (const name of ["canShare", "share", "clipboard"]) Reflect.deleteProperty(navigator, name);
});

const links = (host: Host = aHost()) =>
  render(
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      gathering={host.event.gathering}
      when=""
      onKeepDates={async () => null}
      onGuest={() => {}}
    />,
  );
const replies = (host: Host) =>
  render(
    <HouseholdsPanel
      host={host}
      questions={[...builtIn, stayOver]}
      change={async () => ({ host })}
      onChanged={() => {}}
      setOwn={async () => ({ host })}
      setEmail={async () => ({ host })}
      testEmail={async () => null}
      setReplyTo={async () => ({ host })}
      clearReplyTo={async () => ({ host })}
      onView={() => {}}
      onDelete={() => {}}
      onReply={() => {}}
    />,
  );
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
// Links keeps each place's live regions in the page, empty until its note comes: the note is the region with words.
const note = () =>
  screen
    .queryAllByRole("status")
    .filter((one) => one.textContent)
    .at(-1)?.textContent;
// A send that did not work says so in an alert.
const alert = () => screen.queryAllByRole("alert").find((one) => one.textContent)?.textContent;
const GUEST = aHost().links.guest;

test("Send a reminder asks for the picture when its choices open, and Picture only shares the picture alone", async () => {
  const browser = aBrowser();
  links();
  expect(screen.queryByRole("button", { name: "Picture only" })).toBeNull();
  press("Send a reminder");
  expect(browser.asked).toEqual(["/api/host/reminder.gif"]);
  expect(screen.getByRole("group", { name: "The reminder" })).toBeTruthy();
  press("Picture only");
  await waitFor(() => expect(browser.shared.length).toBe(1));
  expect(Object.keys(browser.shared[0])).toEqual(["files"]);
  const file = browser.shared[0].files?.[0] as File;
  expect([file.name, file.type]).toEqual(["reminder.gif", "image/gif"]);
  expect(browser.asked.length).toBe(1);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Picture only" })).toBeNull());
});

test("Picture and message shares the picture with the gathering's line and the guest link", async () => {
  const browser = aBrowser();
  links();
  press("Send a reminder");
  press("Picture and message");
  await waitFor(() => expect(browser.shared.length).toBe(1));
  expect(browser.shared[0].text).toBe(`${ALMOST} ${GUEST}`);
  expect(browser.shared[0].files?.length).toBe(1);
  cleanup();
  const one = aHost();
  one.event = { ...one.event, gathering: "one" };
  links(one);
  press("Send a reminder");
  press("Picture and message");
  await waitFor(() => expect(browser.shared.length).toBe(2));
  expect(browser.shared[1].text).toBe(`Harvest Supper is almost here! I can't wait to see you. ${GUEST}`);
});

test("a browser that cannot share a file downloads the picture, and with the message copies the line and the link", async () => {
  const browser = aBrowser({ files: false });
  links();
  press("Send a reminder");
  press("Picture only");
  await waitFor(() => expect(note()).toBe(DOWNLOADED));
  expect(browser.downloaded).toEqual(["reminder.gif"]);
  expect(browser.copied).toEqual([]);
  press("Picture and message");
  await waitFor(() => expect(note()).toBe(DOWNLOADED_AND_COPIED));
  expect(browser.downloaded).toEqual(["reminder.gif", "reminder.gif"]);
  expect(browser.copied).toEqual([`${ALMOST} ${GUEST}`]);
  expect(browser.shared).toEqual([]);
});

test("where the clipboard refuses too, the words hold the message to copy by hand", async () => {
  aBrowser({ files: false, clipboard: false });
  links();
  press("Send a reminder");
  press("Picture and message");
  await waitFor(() => expect(alert()).toBe(notCopied(`${ALMOST} ${GUEST}`)));
});

test("a closed sheet downloads nothing and says nothing, and the choices stay", async () => {
  const browser = aBrowser({ abort: true });
  links();
  press("Send a reminder");
  press("Picture only");
  await new Promise((done) => setTimeout(done, 20));
  expect(browser.downloaded).toEqual([]);
  expect([...screen.queryAllByRole("status"), ...screen.queryAllByRole("alert")].map((one) => one.textContent).join("")).toBe("");
  expect(screen.getByRole("button", { name: "Picture only" })).toBeTruthy();
});

test("the server's refusal is said, and nothing is shared", async () => {
  const browser = aBrowser({ refused: "This invitation is over. A reminder is for an invitation still to come." });
  links();
  press("Send a reminder");
  press("Picture only");
  await waitFor(() => expect(alert()).toBe("This invitation is over. A reminder is for an invitation still to come."));
  expect(browser.shared).toEqual([]);
  expect(browser.downloaded).toEqual([]);
});

test("an invitation that has no reminder now has no button", () => {
  aBrowser();
  const host = aHost();
  host.links = { ...host.links, reminder_hold: "This invitation is over. A reminder is for an invitation still to come." };
  links(host);
  expect(screen.queryByRole("button", { name: "Send a reminder" })).toBeNull();
  cleanup();
  host.households = [aHousehold("Birch", { coming: true })];
  replies(host);
  press("Birch Coming, 2");
  expect(screen.queryByRole("button", { name: "Send the Birch family their reminder" })).toBeNull();
});

test("Replies: a household that is coming has its own reminder, by its key, and one that is not has none", async () => {
  const browser = aBrowser();
  const host = aHost();
  host.households = [aHousehold("Birch", { coming: true }), aHousehold("Rowan", { coming: false })];
  replies(host);
  fireEvent.click(screen.getByRole("button", { name: "Open all" }));
  expect(screen.queryByRole("button", { name: "Send the Rowan family their reminder" })).toBeNull();
  // Outlined, as in Links: the reminder is not the first thing to send.
  expect(screen.getByRole("button", { name: "Send the Birch family their reminder" }).className).toBe("open");
  press("Send the Birch family their reminder");
  expect(browser.asked).toEqual([`/api/host/reminder.gif?key=${encodeURIComponent(host.households[0].key)}`]);
  expect(screen.getByRole("group", { name: "The reminder for the Birch family" })).toBeTruthy();
  press("Picture and message, for the Birch family");
  await waitFor(() => expect(browser.shared.length).toBe(1));
  expect(browser.shared[0].text).toBe(`${ALMOST} ${GUEST}`);
});

test("Replies: friends are named by their own name", () => {
  aBrowser();
  const host = aHost();
  host.event = { ...host.event, gathering: "friends" };
  host.households = [aHousehold("Birch", { coming: true })];
  replies(host);
  fireEvent.click(screen.getByRole("button", { name: "Open all" }));
  press("Send Birch their reminder");
  expect(screen.getByRole("button", { name: "Picture only, for Birch" })).toBeTruthy();
});

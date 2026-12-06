import { afterEach, expect, jest, mock, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { aHost } from "../made-up";
import { LinksPanel, masked } from "./LinksPanel";

const host = aHost();
const GUEST = host.links.guest;
const ADMIN = host.links.admin ?? "";
const WHOLE = `${host.message.text} ${GUEST}`;
const NOT_COPIED = "This browser did not copy it. The link is below: select it, then copy it.";

// The browser's clipboard and its sheet for sending, as stand-ins that keep what they were given.
function aBrowser({ clipboard = true, share = true } = {}) {
  const copied: string[] = [];
  const shared: ShareData[] = [];
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        if (!clipboard) throw new Error("no clipboard");
        copied.push(text);
      },
    },
  });
  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: share ? mock(async (data: ShareData) => void shared.push(data)) : undefined,
  });
  return { copied, shared };
}
afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(navigator, "share");
});
const onGuest = mock(() => {});
const panel = (links = host.links) =>
  render(<LinksPanel site="dev" links={links} message={host.message} when="" onKeepDates={async () => null} onGuest={onGuest} />);
const OTHER = {
  site: "prod",
  guest: "https://other.example/?k=made-up-other-guest",
  host: "https://other.example/?host=made-up-other-host",
};
// Each place keeps its live regions in the page, empty until its note comes: the region with words is the note.
const said = (role: "status" | "alert") => screen.queryAllByRole(role).find((one) => one.textContent !== "") ?? null;
const note = () => said("status")?.textContent;
// A note that says a tap failed is an alert.
const alert = () => said("alert")?.textContent;
// A link's card, by its name, in a part of the panel (the whole panel when none is given); and the link it holds, which
// the card shows masked and keeps whole as its machine-readable value.
const card = (name: string, part?: string) =>
  (part ? within(screen.getByRole("group", { name: part })) : screen).getByRole("group", { name });
const linkIn = (name: string, part?: string) => card(name, part).querySelector("data")?.getAttribute("value") ?? null;
// The box that holds a whole text after a Copy the browser refused.
const byHand = (name: string) => (screen.getByRole("textbox", { name }) as HTMLTextAreaElement).value;

test("the panel shows the message with the guest link masked, a card for the guest link, this invitation's host link, and the admin link, and no household", () => {
  aBrowser();
  const { container } = panel();
  expect(container.querySelector(".send-text")?.textContent).toBe(`${host.message.text} supper.example/?k=••••`);
  expect([linkIn("Guest link"), linkIn("Host link"), linkIn("Admin link")]).toEqual([GUEST, host.links.host, ADMIN]);
  expect([...container.querySelectorAll(".link-masked")].map((line) => line.textContent)).toEqual([
    "supper.example/?k=••••",
    "supper.example/?host=••••",
    "supper.example/?host=••••",
  ]);
  // No link's code is in the words the panel shows.
  expect(container.textContent).not.toContain("made-up");
  expect(container.textContent).not.toContain("Birch");
});

test("a link reads as its site and path, with a mask for each code", () => {
  expect([
    masked("https://invites-dev.example/?k=a-code"),
    masked("https://invites.example/?host=a-code"),
    masked("https://invites.example/a/path?k=one&x=two"),
    masked("not a link"),
  ]).toEqual(["invites-dev.example/?k=••••", "invites.example/?host=••••", "invites.example/a/path?k=••••&x=••••", "••••"]);
});

test("a site with a counting tool has one more link, Analytics, in another tab; a site without one has none", () => {
  render(<LinksPanel site="dev" links={host.links} message={host.message} when="" onKeepDates={async () => null} onGuest={() => {}} />);
  expect(screen.queryByRole("link", { name: "Analytics" })).toBeNull();
  cleanup();
  render(
    <LinksPanel
      site="dev"
      links={{ ...host.links, numbers: "https://counts.example/share/made-up" }}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={() => {}}
    />,
  );
  const link = screen.getByRole("link", { name: "Analytics" });
  expect([link.getAttribute("href"), link.getAttribute("target"), link.getAttribute("rel")]).toEqual([
    "https://counts.example/share/made-up",
    "_blank",
    "noopener noreferrer",
  ]);
  expect(link.parentElement?.textContent).toContain("Host mode is never counted.");
});

test("the panel names this site to the admin, keeps the admin link under Only for you, and shows no other site when it was given none", () => {
  aBrowser();
  const { container } = panel();
  expect([...container.querySelectorAll(".links-title")].map((title) => title.textContent)).toEqual([
    "Send the invitation",
    "This invitation · dev",
    "Only for you",
  ]);
  expect(card("Guest link", "This invitation · dev")).toBeTruthy();
  expect(card("Host link", "This invitation · dev")).toBeTruthy();
  expect(card("Admin link", "Only for you")).toBeTruthy();
  expect(container.querySelector("#other-guest-link-name")).toBeNull();
});

test("the host of one invitation reads Your links, with no site name", () => {
  aBrowser();
  const { container } = panel({ ...host.links, admin: null, other: null });
  expect([...container.querySelectorAll(".links-title")].map((title) => title.textContent)).toEqual(["Send the invitation", "Your links"]);
  expect(screen.getByRole("group", { name: "Your links" })).toBeTruthy();
  expect(container.textContent).not.toContain("dev");
});

// Each card as a person reads it: its name, with a lock when it is to keep to yourself; its main button, filled or
// outlined; and the quiet words under it.
const cards = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>(".link-card")].map((one) => [
    `${one.querySelector(".link-lock") ? "lock " : ""}${one.querySelector(".link-name")?.textContent}`,
    `${one.querySelector(".link-main")?.classList.contains("copy") ? "filled" : "outlined"}: ${one.querySelector(".link-main")?.textContent}`,
    [...one.querySelectorAll(".link-quiet > .quiet")].map((quiet) => quiet.textContent).join(", "),
  ]);

test("each link is a card: one main button, filled only for the links a host sends, the rest as quiet words, and a lock on each link to keep", () => {
  aBrowser();
  const one = panel({ ...host.links, admin: null, other: null });
  expect(cards(one.container)).toEqual([
    ["Guest link", "filled: Copy link", "See it as a guest"],
    ["lock Your host link", "outlined: Copy link", ""],
  ]);
  cleanup();
  const admin = adminPanel(hostLinks().onHostLink, { ...host.links, other: OTHER });
  expect(cards(admin.container)).toEqual([
    ["Guest link", "filled: Copy link", "See it as a guest"],
    ["Host link", "filled: Share the host link", "Copy link, Make a new host link"],
    ["lock Admin link", "outlined: Copy link", "Share"],
    ["Guest link", "outlined: Copy link", "Open"],
    ["lock Admin link", "outlined: Copy link", "Open"],
  ]);
  expect([...admin.container.querySelectorAll(".link-says")].map((says) => says.textContent)).toEqual([
    "For your guests. It opens the invitation, and they reply.",
    "For the person who hosts this invitation. It opens this one only.",
    "It opens every invitation, with every reply. Keep it to yourself.",
    "The guest link of prod.",
    "The admin link of prod. Keep it to yourself.",
  ]);
});

test("the reminder waits under Closer to the day, below the first send, outlined", () => {
  aBrowser();
  const { container } = panel();
  const reminder = screen.getByRole("group", { name: "Closer to the day" });
  const send = screen.getByRole("button", { name: "Send a reminder" });
  expect(reminder.contains(send)).toBe(true);
  expect(send.className).toBe("open");
  const copyMessage = screen.getByRole("button", { name: "Copy message" });
  expect(copyMessage.compareDocumentPosition(reminder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(container.querySelector(".reminder-title")?.textContent).toBe("Closer to the day");
});

test("Feedback shows only once a note exists, then lists notes newest first with a quiet context line", () => {
  aBrowser();
  const { container, rerender } = render(
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      feedback={[]}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
    />,
  );
  expect(container.textContent).not.toContain("Feedback");
  expect(container.textContent).not.toContain("No feedback yet.");
  rerender(
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      feedback={[
        {
          when: "Oct 26, 2026, 2:00 am",
          who: "host mode",
          body: "Newer note",
          version: "v0.1.0 · local",
          panel: "links",
          size: "phone",
          browser: "Safari",
        },
        {
          when: "Oct 26, 2026, 1:00 am",
          who: "a guest",
          body: "Older note",
          version: "v0.1.0 · local",
          panel: "none",
          size: "computer",
          browser: "Chrome",
        },
      ]}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
    />,
  );
  expect(screen.getByRole("list", { name: "Feedback" })).toBeTruthy();
  const rows = [...container.querySelectorAll(".feedback-row")].map((row) => row.textContent);
  expect(rows[0]).toContain("Newer note");
  expect(rows[0]).toContain("host mode");
  expect(rows[0]).toContain("v0.1.0 · local · links · phone · Safari");
  expect(rows[1]).toContain("Older note");
});

test("the host of one invitation reads each note and who sent it, with no version, panel, size, or browser", () => {
  aBrowser();
  const { container } = render(
    <LinksPanel
      site="dev"
      links={{ ...host.links, admin: null, other: null }}
      message={host.message}
      feedback={[
        {
          when: "Oct 26, 2026, 2:00 am",
          who: "a guest",
          body: "A note",
          version: "v0.1.0 · local",
          panel: "links",
          size: "phone",
          browser: "Safari",
        },
      ]}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
    />,
  );
  const row = container.querySelector(".feedback-row")?.textContent ?? "";
  expect(row).toContain("A note");
  expect(row).toContain("a guest");
  for (const word of ["v0.", "local", "links", "phone", "Safari"]) expect(row).not.toContain(word);
});

test("a site that was given the other site's links shows them folded under its name: each can be copied, and opened in another tab", async () => {
  const { copied } = aBrowser();
  const { container } = panel({ ...host.links, other: OTHER });
  expect([...container.querySelectorAll(".links-title")].map((title) => title.textContent)).toEqual([
    "Send the invitation",
    "This invitation · dev",
    "Only for you",
    "The other site: prod",
  ]);
  // The other site's part is folded until its title is pressed.
  const fold = screen.getByRole("group", { name: "The other site: prod" }) as HTMLDetailsElement;
  expect([fold.localName, fold.open]).toEqual(["details", false]);
  fold.open = true;
  // Each card holds its own link. The other site's two are its guest link and its admin link.
  expect([linkIn("Guest link", "This invitation · dev"), linkIn("Admin link", "Only for you")]).toEqual([GUEST, ADMIN]);
  expect([linkIn("Guest link", "The other site: prod"), linkIn("Admin link", "The other site: prod")]).toEqual([OTHER.guest, OTHER.host]);
  // Only this site's admin link can be shared: the other site's admin link has Copy and Open, never Share.
  expect(screen.getAllByRole("button", { name: "Share the admin link" })).toHaveLength(1);
  expect(within(fold).queryByRole("button", { name: "Share the admin link" })).toBeNull();
  // This site's guest link is the way out of host mode. The other site's links only open: it is another site.
  // Each Open says which link it opens: a screen reader hears two of them in this panel.
  const open = (what: string) => {
    const link = screen.getByRole("link", { name: `Open ${what}` });
    return [link.textContent, link.getAttribute("href"), link.getAttribute("target"), link.getAttribute("rel")];
  };
  expect([open("the other site's guest link"), open("the other site's admin link")]).toEqual([
    ["Open", OTHER.guest, "_blank", "noopener noreferrer"],
    ["Open", OTHER.host, "_blank", "noopener noreferrer"],
  ]);
  expect(screen.getAllByRole("link", { name: /^Open / })).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Copy link: the other site's guest link" }));
  await waitFor(() => expect(note()).toBe("Copied. Paste it into your message."));
  fireEvent.click(screen.getByRole("button", { name: "Copy link: the other site's admin link" }));
  await waitFor(() => expect(note()).toBe("Copied. Keep it to yourself."));
  expect(copied).toEqual([OTHER.guest, OTHER.host]);
  // The message to send holds this site's guest link, never the other site's.
  expect(screen.getByRole("link", { name: "Email" }).getAttribute("href")).toContain(encodeURIComponent(GUEST));
  expect(screen.getByRole("link", { name: "Email" }).getAttribute("href")).not.toContain("other.example");
});

// The admin comes back by the admin link; the host of one invitation by its own host link.
const LEAVE = "This leaves host mode in this browser. To come back, open your admin link again. Copy it first if you need it.";
const LEAVE_MINE = "This leaves host mode in this browser. To come back, open your host link again. Copy it first if you need it.";

test("this site's host links have no Open; See it as a guest says what it does, in the guest link's card under Copy", () => {
  aBrowser();
  panel();
  expect(screen.queryByRole("link", { name: /^Open / })).toBeNull();
  expect(screen.getByRole("button", { name: "Copy link: this invitation's host link" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Copy link: this site's admin link" })).toBeTruthy();
  // The words on the button are its whole name, and it is not in the Copy button's place.
  const asGuest = screen.getByRole("button", { name: "See it as a guest" });
  expect([asGuest.textContent, asGuest.getAttribute("aria-label"), asGuest.className]).toEqual(["See it as a guest", null, "quiet"]);
  expect(card("Guest link").contains(asGuest)).toBe(true);
  const copyGuest = screen.getByRole("button", { name: "Copy link: this site's guest link" });
  expect(Boolean(copyGuest.compareDocumentPosition(asGuest) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  expect(screen.queryByText(/^Open shows the invitation/)).toBeNull();
});

test("See it as a guest asks first: Stay and Escape keep host mode, and Leave host mode leaves it", async () => {
  aBrowser();
  const leave = mock(() => {});
  render(<LinksPanel site="dev" links={host.links} message={host.message} when="" onKeepDates={async () => null} onGuest={leave} />);
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  // One tap only asks. The question takes the focus.
  expect(leave).not.toHaveBeenCalled();
  const question = screen.getByRole("group", { name: LEAVE });
  expect(document.activeElement).toBe(within(question).getByText(LEAVE));
  fireEvent.click(within(question).getByRole("button", { name: "Stay" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "See it as a guest" })));
  expect(screen.queryByRole("group", { name: LEAVE })).toBeNull();
  // Escape anywhere in the question is Stay.
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  fireEvent.keyDown(screen.getByRole("button", { name: "Leave host mode" }), { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "See it as a guest" })));
  expect(screen.queryByRole("group", { name: LEAVE })).toBeNull();
  expect(leave).not.toHaveBeenCalled();
  // Escape after the focus left the question (a click on its empty part puts it on the page) is Stay too.
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  (document.activeElement as HTMLElement).blur();
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("group", { name: LEAVE })).toBeNull());
  expect(leave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  fireEvent.click(screen.getByRole("button", { name: "Leave host mode" }));
  expect(leave).toHaveBeenCalledTimes(1);
  // When the leave fails, this page stays: the focus is back on the button, not on the page.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "See it as a guest" })));
});

test("Escape while See it as a guest asks is Stay only from the question or the page: Escape in another question or a note leaves it alone", async () => {
  aBrowser();
  render(
    <>
      <LinksPanel site="dev" links={host.links} message={host.message} when="" onKeepDates={async () => null} onGuest={onGuest} />
      {/* The feedback note, at the page's foot: another place a host types in while the question is open. */}
      <textarea aria-label="Your note" />
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  // The admin link's Share asks its own question, and the host is in it: Escape there closes that question alone.
  fireEvent.click(screen.getByRole("button", { name: "Share the admin link" }));
  const keep = screen.getByRole("button", { name: "Keep it" });
  keep.focus();
  fireEvent.keyDown(keep, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Share the admin link" })));
  expect(screen.getByRole("group", { name: LEAVE })).toBeTruthy();
  // The host types a note at the page's foot, and presses Escape there.
  const note = screen.getByRole("textbox", { name: "Your note" });
  note.focus();
  fireEvent.keyDown(note, { key: "Escape" });
  await act(async () => {});
  expect(document.activeElement).toBe(note);
  expect(screen.getByRole("group", { name: LEAVE })).toBeTruthy();
  // From the question itself, Escape is still Stay.
  fireEvent.keyDown(screen.getByRole("button", { name: "Stay" }), { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "See it as a guest" })));
});

test("the host of one invitation is told its own host link is the way back", () => {
  aBrowser();
  panel({ ...host.links, admin: null, other: null });
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  expect(screen.getByRole("group", { name: LEAVE_MINE })).toBeTruthy();
});

test("email and text message open the device's own app with the message and the link filled in", () => {
  aBrowser();
  panel();
  expect(screen.getByRole("link", { name: "Email" }).getAttribute("href")).toBe(
    `mailto:?subject=Harvest%20Supper&body=${encodeURIComponent(WHOLE)}`,
  );
  expect(screen.getByRole("link", { name: "Text message" }).getAttribute("href")).toBe(`sms:?&body=${encodeURIComponent(WHOLE)}`);
  // The words on the two buttons are short; their full names are for a screen reader.
  expect([
    screen.getByRole("link", { name: "Text message" }).textContent,
    screen.getByRole("button", { name: "Copy message" }).textContent,
  ]).toEqual(["Text", "Copy"]);
});

test("Share hands the message and the guest link to the phone's own sheet, and is not there without one", () => {
  const { shared } = aBrowser();
  const { unmount } = panel();
  const share = screen.getByRole("button", { name: "Share message" });
  expect(share.textContent).toBe("Share");
  fireEvent.click(share);
  expect(shared).toEqual([{ title: "Harvest Supper", text: host.message.text, url: GUEST }]);
  unmount();
  aBrowser({ share: false });
  panel();
  expect(screen.queryByRole("button", { name: "Share message" })).toBeNull();
});

test("copy puts the text on the clipboard, says so, and says to keep the host link to yourself", async () => {
  const { copied } = aBrowser();
  panel();
  fireEvent.click(screen.getByRole("button", { name: "Copy message" }));
  await waitFor(() => expect(note()).toBe("Copied. Paste it where you like."));
  expect(screen.getByRole("button", { name: "Copied ✓" })).toBeTruthy();
  // Each Copy says what it copies; the word on it is short.
  const [guest, hosts, admin] = [
    screen.getByRole("button", { name: "Copy link: this site's guest link" }),
    screen.getByRole("button", { name: "Copy link: this invitation's host link" }),
    screen.getByRole("button", { name: "Copy link: this site's admin link" }),
  ];
  expect([guest.textContent, hosts.textContent, admin.textContent]).toEqual(["Copy link", "Copy link", "Copy link"]);
  fireEvent.click(guest);
  await waitFor(() => expect(note()).toBe("Copied. Paste it into your message."));
  fireEvent.click(hosts);
  await waitFor(() => expect(note()).toBe("Copied. Send it only to this invitation's host."));
  fireEvent.click(admin);
  await waitFor(() => expect(note()).toBe("Copied. Keep it to yourself."));
  expect(copied).toEqual([WHOLE, GUEST, host.links.host, ADMIN]);
});

test("when the browser will not copy, the panel shows the whole text in a box, selected, to copy by hand", async () => {
  aBrowser({ clipboard: false });
  panel();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Copy message" }));
  await waitFor(() => expect(alert()).toBe("This browser did not copy it. The message is below: select it, then copy it."));
  expect(screen.queryByRole("button", { name: "Copied ✓" })).toBeNull();
  expect(byHand("The message, to copy by hand")).toBe(WHOLE);
  fireEvent.click(screen.getByRole("button", { name: "Copy link: this site's guest link" }));
  await waitFor(() => expect(alert()).toBe(NOT_COPIED));
  const box = screen.getByRole("textbox", { name: "The guest link, to copy by hand" }) as HTMLTextAreaElement;
  expect([box.value, box.readOnly, document.activeElement === box, box.selectionStart, box.selectionEnd]).toEqual([
    GUEST,
    true,
    true,
    0,
    GUEST.length,
  ]);
  // One box at a time: the message's went with its note.
  expect(screen.queryByRole("textbox", { name: "The message, to copy by hand" })).toBeNull();
  expect(card("Guest link").contains(box)).toBe(true);
});

test("a second refused Copy of the same link takes the focus back to its box, with all of it selected", async () => {
  aBrowser({ clipboard: false });
  panel();
  const copyGuest = screen.getByRole("button", { name: "Copy link: this site's guest link" });
  fireEvent.click(copyGuest);
  await waitFor(() => expect(alert()).toBe(NOT_COPIED));
  const box = screen.getByRole("textbox", { name: "The guest link, to copy by hand" }) as HTMLTextAreaElement;
  copyGuest.focus();
  box.setSelectionRange(0, 0);
  fireEvent.click(copyGuest);
  await waitFor(() => expect(document.activeElement === box).toBe(true));
  expect([box.selectionStart, box.selectionEnd]).toEqual([0, GUEST.length]);
});

// A copy by hand, as a long press and the phone's own Copy do it: the selection, then the browser's copy event.
function copyByHand(from: Node, to: Node = from) {
  const range = document.createRange();
  range.setStart(from, 0);
  range.setEnd(to, to.nodeType === Node.TEXT_NODE ? (to.textContent ?? "").length : to.childNodes.length);
  document.getSelection()?.removeAllRanges();
  document.getSelection()?.addRange(range);
  const put: Record<string, string> = {};
  const target = from.nodeType === Node.ELEMENT_NODE ? (from as Element) : (from.parentElement as Element);
  const handled = !fireEvent.copy(target, {
    clipboardData: { setData: (type: string, text: string) => Object.assign(put, { [type]: text }) },
  });
  return handled ? (put["text/plain"] ?? "") : null;
}

test("a copy by hand that takes in a masked link copies the selected words with the whole link, never the mask", () => {
  aBrowser();
  const { container } = panel();
  const message = container.querySelector(".send-text") as HTMLElement;
  expect(copyByHand(message)).toBe(WHOLE);
  // Only a part of the link's mask selected: the whole link.
  expect(copyByHand(message.querySelector(".masked-part") as Element, message)).toBe(GUEST);
  // Words only, with no part of the mask: the browser copies them as they are.
  expect(copyByHand(message.firstChild as Node)).toBeNull();
  const line = card("Guest link").querySelector(".link-masked") as HTMLElement;
  expect(copyByHand(line)).toBe(GUEST);
  expect(copyByHand(card("Admin link").querySelector(".link-masked") as HTMLElement)).toBe(ADMIN);
  // A selection that starts outside the masked lines: the browser sends the copy to the card's words, or the title.
  const fromCard = copyByHand(card("Guest link").querySelector(".link-says") as Element, line);
  expect([fromCard?.startsWith("For your guests."), fromCard?.endsWith(GUEST)]).toEqual([true, true]);
  const fromTitle = copyByHand(container.querySelector(".links-title") as Element, message);
  expect([fromTitle?.startsWith("Send the invitation"), fromTitle?.endsWith(WHOLE)]).toEqual([true, true]);
  // Each mask shows again after the copy, and the selection is as it was.
  expect(message.textContent).toBe(`${host.message.text} supper.example/?k=••••`);
  expect(document.getSelection()?.toString()).toContain("?k=••••");
});

test("a screen reader hears each mask as one hidden code, not as its dots", () => {
  aBrowser();
  const { container } = panel({ ...host.links, other: OTHER });
  // The message's link, and the guest, host, and admin links, and the other site's two.
  expect(screen.getAllByRole("img", { name: "code hidden" })).toHaveLength(6);
  expect(container.querySelector(".send-text")?.textContent).toBe(`${host.message.text} supper.example/?k=••••`);
});

test("each control's name starts with the words on it, so a voice command of those words finds it", () => {
  aBrowser();
  const { container } = adminPanel(undefined, { ...host.links, other: OTHER });
  const wrong = [...container.querySelectorAll<HTMLElement>("button, a[href], summary")]
    .map((control) => [control.textContent?.trim() ?? "", control.getAttribute("aria-label") ?? control.textContent?.trim() ?? ""])
    .filter(([words, name]) => !name.startsWith(words));
  expect(wrong).toEqual([]);
});

test("an invitation with no name yet does not offer its guest link", () => {
  aBrowser();
  const { container } = panel({
    ...host.links,
    guest: "",
    share_hold: "Set the name and dates before you share this link.",
  });
  expect(container.textContent).toContain("Set the name and dates before you share this link.");
  expect(screen.queryByRole("group", { name: "Guest link" })).toBeNull();
  expect(screen.queryByRole("button", { name: "See it as a guest" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Share message" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Email" })).toBeNull();
  expect(linkIn("Host link")).toBe(host.links.host);
  expect(screen.getByRole("button", { name: "Copy link: this invitation's host link" })).toBeTruthy();
});

const HELD = { ...host.links, guest: "", share_hold: "Set the dates before you share this link.", dates_set: false };

test("a locked link offers to keep the dates, says which they are, and says why when it cannot", async () => {
  aBrowser();
  const onKeepDates = mock(async () => "That day is past.");
  render(
    <LinksPanel
      site="dev"
      links={HELD}
      message={host.message}
      when="Friday, June 29, 2031, at 6 pm Central"
      onKeepDates={onKeepDates}
      onGuest={onGuest}
    />,
  );
  expect(screen.getByText("The date now set: Friday, June 29, 2031, at 6 pm Central.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Use these dates" }));
  await waitFor(() => expect(alert()).toBe("That day is past."));
  expect(onKeepDates).toHaveBeenCalledTimes(1);
});

test("once the dates are kept, or on a link that is open, the button is gone", () => {
  aBrowser();
  const { rerender } = render(
    <LinksPanel
      site="dev"
      links={{ ...HELD, dates_set: true, share_hold: "Set the name before you share this link." }}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
    />,
  );
  expect(screen.queryByRole("button", { name: "Use these dates" })).toBeNull();
  rerender(<LinksPanel site="dev" links={host.links} message={host.message} when="" onKeepDates={async () => null} onGuest={onGuest} />);
  expect(screen.queryByRole("button", { name: "Use these dates" })).toBeNull();
});

// The host link of one invitation, as the admin's page would get it: made at the first share, or made again.
function hostLinks(made = "https://supper.example/?host=made-up-invitation-host-code") {
  const asked: boolean[] = [];
  const onHostLink = async (fresh: boolean) => {
    asked.push(fresh);
    return { link: fresh ? "https://supper.example/?host=a-new-made-up-code" : made };
  };
  return { asked, onHostLink };
}

test("the host of one invitation sees its own host link, and no admin link, other site, or way to make a link", () => {
  aBrowser();
  const { container } = render(
    <LinksPanel
      site="dev"
      links={{ ...host.links, admin: null, numbers: "https://counts.example/x", other: null }}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
    />,
  );
  expect(linkIn("Your host link")).toBe(host.links.host);
  expect(screen.queryByRole("group", { name: "Admin link" })).toBeNull();
  expect(screen.queryByRole("group", { name: "Only for you" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Share the admin link" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Share the host link" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Make a new host link" })).toBeNull();
  expect(container.textContent).not.toContain("made-up-host-code");
});

test("before its first share the host link's card has no link; Share the host link makes it and hands it to the sheet", async () => {
  const { shared } = aBrowser();
  const { asked, onHostLink } = hostLinks();
  render(
    <LinksPanel
      site="dev"
      links={{ ...host.links, host: "" }}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
      onHostLink={onHostLink}
    />,
  );
  expect(linkIn("Host link")).toBeNull();
  expect(within(card("Host link")).getByText("The first share makes it.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Make a new host link" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Copy link: this invitation's host link" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Share the host link" }));
  await waitFor(() => expect(shared).toHaveLength(1));
  expect(asked).toEqual([false]);
  expect(shared[0]).toEqual({
    title: "Host link: Harvest Supper",
    text: "This link opens Harvest Supper in host mode, and no other invitation. Keep it to yourself.",
    url: "https://supper.example/?host=made-up-invitation-host-code",
  });
});

test("with no sheet and no clipboard, a share shows the host link whole in a box, to copy by hand", async () => {
  aBrowser({ share: false, clipboard: false });
  const { onHostLink } = hostLinks();
  render(
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
      onHostLink={onHostLink}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Share the host link" }));
  await waitFor(() => expect(alert()).toBe(NOT_COPIED));
  expect(byHand("The host link, to copy by hand")).toBe("https://supper.example/?host=made-up-invitation-host-code");
});

test("a new host link asks first: Keep the old link changes nothing, and Make the new link says the old one is closed", async () => {
  aBrowser();
  const { asked, onHostLink } = hostLinks();
  render(
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
      onHostLink={onHostLink}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Make a new host link" }));
  const question = screen.getByRole("group", { name: /^Make a new host link\? The old one stops working at once/ });
  expect(document.activeElement?.id).toBe("host-link-ask");
  fireEvent.click(within(question).getByRole("button", { name: "Keep the old link" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Make a new host link" })));
  expect(asked).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Make a new host link" }));
  fireEvent.click(screen.getByRole("button", { name: "Make the new link" }));
  await waitFor(() => expect(note()).toBe("A new host link is made. The old one no longer opens this invitation."));
  expect(asked).toEqual([true]);
  expect(screen.queryByRole("group", { name: /^Make a new host link/ })).toBeNull();
});

// The admin link opens every invitation, and it has been sent by mistake. Its Share asks first.
const ASK = "This link opens every invitation, with every guest's reply. Share it?";

test("Share the admin link asks first: Keep it shares nothing, and Share it hands the admin link to the sheet", async () => {
  const { shared, copied } = aBrowser();
  panel();
  const share = screen.getByRole("button", { name: "Share the admin link" });
  fireEvent.click(share);
  const question = screen.getByRole("group", { name: ASK });
  expect(document.activeElement).toBe(within(question).getByText(ASK));
  fireEvent.click(within(question).getByRole("button", { name: "Keep it" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Share the admin link" })));
  expect(screen.queryByRole("group", { name: ASK })).toBeNull();
  expect([shared, copied]).toEqual([[], []]);

  fireEvent.click(screen.getByRole("button", { name: "Share the admin link" }));
  fireEvent.click(screen.getByRole("button", { name: "Share it" }));
  await waitFor(() => expect(shared).toHaveLength(1));
  expect(shared[0]).toEqual({
    title: "Admin link",
    text: "This link opens every invitation, with every guest's reply. Keep it to yourself.",
    url: ADMIN,
  });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Share the admin link" })));
  expect(screen.queryByRole("group", { name: ASK })).toBeNull();
});

test("with no sheet, Share it copies the admin link with its words; with no clipboard either, it shows the link whole in a box", async () => {
  const { copied } = aBrowser({ share: false });
  panel();
  fireEvent.click(screen.getByRole("button", { name: "Share the admin link" }));
  fireEvent.click(screen.getByRole("button", { name: "Share it" }));
  await waitFor(() =>
    expect(copied).toEqual([`This link opens every invitation, with every guest's reply. Keep it to yourself. ${ADMIN}`]),
  );
  expect(note()).toBe("Copied. Keep it to yourself.");
  cleanup();

  aBrowser({ share: false, clipboard: false });
  panel();
  fireEvent.click(screen.getByRole("button", { name: "Share the admin link" }));
  fireEvent.click(screen.getByRole("button", { name: "Share it" }));
  await waitFor(() => expect(alert()).toBe(NOT_COPIED));
  expect(byHand("The admin link, to copy by hand")).toBe(ADMIN);
});

// The admin's panel with the host link buttons, as the admin's page has it.
type HostLink = (fresh: boolean) => Promise<{ link: string } | { refused: string }>;
const adminPanel = (onHostLink: HostLink = hostLinks().onHostLink, links = host.links) =>
  render(
    <LinksPanel
      site="dev"
      links={links}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={onGuest}
      onHostLink={onHostLink}
    />,
  );
const before = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

test("the host link's buttons are in the host link's card, after the guest link's and before the admin link's; before the first share too", () => {
  aBrowser();
  adminPanel();
  const hostCard = card("Host link");
  const buttons = within(hostCard)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);
  expect(buttons).toEqual(["Share the host link", "Copy link: this invitation's host link", "Make a new host link"]);
  expect([before(card("Guest link"), hostCard), before(hostCard, card("Admin link"))]).toEqual([true, true]);
  cleanup();
  adminPanel(hostLinks().onHostLink, { ...host.links, host: "" });
  expect(
    within(card("Host link"))
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual(["Share the host link"]);
  expect([before(card("Guest link"), card("Host link")), before(card("Host link"), card("Admin link"))]).toEqual([true, true]);
});

test("a note shows beside the control that made it; a failure is an alert, an answer is a status", async () => {
  aBrowser({ clipboard: false });
  const refused = async (fresh: boolean) => (fresh ? { refused: "Something went wrong. Please try again." } : { link: "x" });
  adminPanel(refused);
  fireEvent.click(screen.getByRole("button", { name: "Make a new host link" }));
  fireEvent.click(screen.getByRole("button", { name: "Make the new link" }));
  await waitFor(() => expect(alert()).toBe("Something went wrong. Please try again."));
  const failed = said("alert") as HTMLElement;
  expect([before(screen.getByRole("button", { name: "Make a new host link" }), failed), card("Host link").contains(failed)]).toEqual([
    true,
    true,
  ]);
  expect(said("status")).toBeNull();
  // A Copy the browser refuses says so in its own card.
  fireEvent.click(screen.getByRole("button", { name: "Copy link: this site's admin link" }));
  await waitFor(() => expect(alert()).toBe(NOT_COPIED));
  expect(card("Admin link").contains(said("alert"))).toBe(true);
  cleanup();
  aBrowser();
  panel();
  fireEvent.click(screen.getByRole("button", { name: "Copy link: this site's guest link" }));
  await waitFor(() => expect(note()).toBe("Copied. Paste it into your message."));
  expect(card("Guest link").contains(said("status"))).toBe(true);
  expect(said("alert")).toBeNull();
  // The message's Copy says so under its own row of buttons.
  fireEvent.click(screen.getByRole("button", { name: "Copy message" }));
  await waitFor(() => expect(note()).toBe("Copied. Paste it where you like."));
  expect(said("status")?.previousElementSibling?.contains(screen.getByRole("link", { name: "Email" }))).toBe(true);
});

test("the guest question has a Copy of the host's own way back: the host link for the host of one, the admin link for the admin", async () => {
  const { copied } = aBrowser();
  panel({ ...host.links, admin: null, other: null });
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  const mine = within(screen.getByRole("group", { name: LEAVE_MINE })).getByRole("button", { name: "Copy your host link" });
  expect(mine.textContent).toBe("Copy your host link");
  fireEvent.click(mine);
  await waitFor(() => expect(note()).toBe("Copied. Keep it to yourself."));
  expect(copied).toEqual([host.links.host]);
  expect(screen.getByRole("group", { name: LEAVE_MINE }).contains(said("status"))).toBe(true);
  cleanup();
  const admin = aBrowser();
  panel();
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  fireEvent.click(within(screen.getByRole("group", { name: LEAVE })).getByRole("button", { name: "Copy your admin link" }));
  await waitFor(() => expect(admin.copied).toEqual([ADMIN]));
});

test("with no sheet, Share the host link copies it and says to send it only to its host", async () => {
  const { copied } = aBrowser({ share: false });
  adminPanel();
  fireEvent.click(screen.getByRole("button", { name: "Share the host link" }));
  await waitFor(() => expect(note()).toBe("Copied. Send it only to this invitation's host."));
  expect(copied).toHaveLength(1);
});

test("Escape closes each question, the admin link's and the new host link's too, and gives the focus back to its button", async () => {
  aBrowser();
  render(
    <>
      <LinksPanel
        site="dev"
        links={host.links}
        message={host.message}
        when=""
        onKeepDates={async () => null}
        onGuest={onGuest}
        onHostLink={hostLinks().onHostLink}
      />
      <textarea aria-label="Your note" />
    </>,
  );
  for (const [opener, ask] of [
    ["Share the admin link", ASK],
    ["Make a new host link", /^Make a new host link\? The old one stops working at once/],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name: opener }));
    // Escape in a note at the page's foot is not about the question.
    const note = screen.getByRole("textbox", { name: "Your note" });
    note.focus();
    fireEvent.keyDown(note, { key: "Escape" });
    await act(async () => {});
    expect(document.activeElement).toBe(note);
    const question = screen.getByRole("group", { name: ask });
    fireEvent.keyDown(within(question).getAllByRole("button")[0], { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: opener })));
    expect(screen.queryByRole("group", { name: ask })).toBeNull();
  }
});

test("a second Copy within the moment keeps Copied for the whole moment after it", async () => {
  aBrowser();
  panel();
  const copyIt = () => fireEvent.click(screen.getByRole("button", { name: /^(Copy message|Copied ✓)$/ }));
  copyIt();
  await screen.findByRole("button", { name: "Copied ✓" });
  await act(() => new Promise((done) => setTimeout(done, 1000)));
  copyIt();
  await act(() => new Promise((done) => setTimeout(done, 900)));
  expect(screen.getByRole("button", { name: "Copied ✓" })).toBeTruthy();
  await waitFor(() => expect(screen.getByRole("button", { name: "Copy message" })).toBeTruthy(), { timeout: 1500 });
});

// Some screen readers say nothing of a live region that comes filled, so each place has its regions before its words.
test("each place has an empty status and alert before any note, and a note's words come into the region that was there", async () => {
  aBrowser();
  const { container } = adminPanel(async (fresh) => (fresh ? { refused: "Something went wrong. Please try again." } : { link: "x" }));
  const regions = () => [...container.querySelectorAll('[role="status"], [role="alert"]')];
  const first = regions();
  expect(first.every((one) => one.textContent === "")).toBe(true);
  const all = [...container.querySelectorAll<HTMLElement>(".link-card")];
  expect(all.map((one) => [within(one).getAllByRole("status").length, within(one).getAllByRole("alert").length])).toEqual(
    all.map(() => [1, 1]),
  );
  const guestStatus = within(card("Guest link")).getByRole("status");
  const adminAlert = within(card("Admin link")).getByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Copy link: this site's guest link" }));
  await waitFor(() => expect(guestStatus.textContent).toBe("Copied. Paste it into your message."));
  aBrowser({ clipboard: false });
  fireEvent.click(screen.getByRole("button", { name: "Copy link: this site's admin link" }));
  await waitFor(() => expect(adminAlert.textContent).toBe(NOT_COPIED));
  expect(guestStatus.textContent).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Make a new host link" }));
  fireEvent.click(screen.getByRole("button", { name: "Make the new link" }));
  await waitFor(() => expect(alert()).toBe("Something went wrong. Please try again."));
  const now = regions();
  expect([now.length, now.every((one, at) => one === first[at])]).toEqual([first.length, true]);
  // The guest question's regions come with the question, before its Copy.
  aBrowser();
  fireEvent.click(screen.getByRole("button", { name: "See it as a guest" }));
  const asking = screen.getByRole("group", { name: LEAVE });
  const status = within(asking).getByRole("status");
  expect(status.textContent).toBe("");
  fireEvent.click(within(asking).getByRole("button", { name: "Copy your admin link" }));
  await waitFor(() => expect(status.textContent).toBe("Copied. Keep it to yourself."));
});

test("while Make the new link runs, Escape leaves its question open; the answer then closes it", async () => {
  aBrowser();
  let finish = (_made: { link: string }) => {};
  adminPanel((fresh) => (fresh ? new Promise((done) => (finish = done)) : Promise.resolve({ link: "x" })));
  fireEvent.click(screen.getByRole("button", { name: "Make a new host link" }));
  fireEvent.click(screen.getByRole("button", { name: "Make the new link" }));
  const ask = /^Make a new host link\? The old one stops working at once/;
  fireEvent.keyDown(within(screen.getByRole("group", { name: ask })).getByText(ask), { key: "Escape" });
  await act(async () => {});
  expect(screen.getByRole("group", { name: ask })).toBeTruthy();
  await act(async () => finish({ link: "https://supper.example/?host=a-new-made-up-code" }));
  await waitFor(() => expect(note()).toBe("A new host link is made. The old one no longer opens this invitation."));
  expect(screen.queryByRole("group", { name: ask })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Make a new host link" }));
});

test("a Copy's moment of Copied leaves no timer running once the panel is gone", async () => {
  aBrowser();
  jest.useFakeTimers();
  try {
    const { unmount } = panel();
    const before = jest.getTimerCount();
    fireEvent.click(screen.getByRole("button", { name: "Copy message" }));
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Copied ✓" })).toBeTruthy();
    expect(jest.getTimerCount()).toBe(before + 1);
    unmount();
    expect(jest.getTimerCount()).toBe(before);
  } finally {
    jest.useRealTimers();
  }
});

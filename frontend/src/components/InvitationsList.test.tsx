import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { HiddenRow, InvitationRow } from "../api/client";
import { aHost } from "../made-up";
import { countsParts } from "../standing";
import { confirmName, confirms, InvitationsList } from "./InvitationsList";

const realFetch = globalThis.fetch;
let went: ReturnType<typeof spyOn<Location, "assign">>;
const realClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
beforeEach(() => {
  went = spyOn(window.location, "assign").mockImplementation(() => {});
});
afterEach(() => {
  globalThis.fetch = realFetch;
  went.mockRestore();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "clipboard");
  if (realClipboard) Object.defineProperty(navigator, "clipboard", realClipboard);
});

const withSheet = (sheet: (data: ShareData) => Promise<void>) => {
  const opened = mock(sheet);
  Object.defineProperty(navigator, "share", { configurable: true, value: opened });
  return opened;
};
const withClipboard = (write: (text: string) => Promise<void>) => {
  const wrote = mock(write);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: wrote } });
  return wrote;
};
const shareButton = (name = "Harvest Supper") => screen.findByRole("button", { name: `Share with guests, ${name}` });
const WHOLE = "You're invited to Harvest Supper. https://made-up.example/?k=made-up";
const COPIED = "Copied. Paste it where you like.";
const saidUnder = (name = "Harvest Supper") => {
  const row = screen.getByRole("button", { name: `Share with guests, ${name}` }).closest("li");
  return within(row as HTMLElement).getByRole("status").textContent;
};

const ROW = {
  id: 4,
  name: "Harvest Supper",
  day: "Friday, October 3, 2031, at 6 pm Central",
  theme: "thanksgiving",
  open: true,
  ready: true,
  share: { link: "https://made-up.example/?k=made-up", message: { subject: "Harvest Supper", text: "You're invited to Harvest Supper." } },
  replied: 10,
  people: 21,
  not_coming: 3,
  no_number: 0,
  still_to_reply: 2,
  gathering: "families" as InvitationRow["gathering"],
};
const CLOSED = {
  ...ROW,
  id: 6,
  name: "Spring Brunch",
  theme: "easter-spring",
  open: false,
  share: null,
  replied: 2,
  people: 4,
  not_coming: 1,
  still_to_reply: 0,
};
const DRAFT = {
  ...ROW,
  id: 5,
  name: "",
  day: "Sunday, June 29, 2031, at 6 pm Central",
  theme: "christmas-santa",
  ready: false,
  share: null,
  replied: 0,
  people: 0,
  not_coming: 0,
};
const SECOND = { ...DRAFT, id: 7 };
const CHRISTMAS = {
  group: "christmas",
  label: "Christmas",
  theme: "christmas-santa",
  dishes: [
    { key: "ham", label: "Ham", shared: false, host: true },
    { key: "rolls", label: "Rolls", shared: false, host: false },
    { key: "eggnog", label: "Eggnog", shared: true, host: false },
  ],
};

function server(onPost: (path: string, sent: unknown) => unknown, invitations = [ROW, CLOSED, DRAFT], suggestions = [CHRISTMAS]) {
  const calls: { path: string; sent: unknown }[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const sent = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, sent });
    if (!init?.method || init.method === "GET") return new Response(JSON.stringify({ invitations, suggestions }), { status: 200 });
    return new Response(JSON.stringify(onPost(path, sent)), { status: 200 });
  }) as unknown as typeof fetch;
  return calls;
}

test("the list names each invitation, and a tap selects that one and loads the page again", async () => {
  const calls = server(() => aHost({ id: 4 }));
  render(<InvitationsList />);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Your invitations" })).toBeTruthy());
  await openEarlier(1);
  expect(screen.getByText("Over")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Harvest Supper/ }));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  expect(calls.some((call) => call.path === "/api/host/select" && (call.sent as { id: number }).id === 4)).toBe(true);
});

const tile = (name: RegExp) => screen.getByRole("button", { name });
// Earlier starts folded: its button says how many are in it.
const openEarlier = async (count: number) => {
  const toggle = await screen.findByRole("button", { name: `Earlier (${count})` });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  return toggle;
};
const pictureIn = (button: HTMLElement) => button.querySelector("img")?.getAttribute("src");
const countsIn = (button: HTMLElement) => button.querySelector(".admin-replies")?.textContent;

test("each tile shows its own picture, name, day, mark, and the replies so far", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  const supper = tile(/^Harvest Supper/);
  expect(pictureIn(supper)).toBe("/preview/thanksgiving.png");
  expect(supper.textContent).toContain("Friday, October 3, 2031, at 6 pm Central");
  expect(within(supper).getByText("Open")).toBeTruthy();
  expect(countsIn(supper)).toBe("10 replied · 7 coming · 21 people · 2 still to reply");
  await openEarlier(1);
  const brunch = tile(/^Spring Brunch/);
  expect(pictureIn(brunch)).toBe("/preview/easter-spring.png");
  expect(within(brunch).getByText("Over")).toBeTruthy();
  expect(countsIn(brunch)).toBe("2 replied · 1 coming · 4 people");
});

test("a tile that is not shared yet shows no numbers, and one with no reply says 0 replied", async () => {
  server(() => ({}), [{ ...ROW, replied: 0, people: 0, not_coming: 0, still_to_reply: 4 }, DRAFT]);
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(countsIn(tile(/^Harvest Supper/))).toBe("0 replied · 4 still to reply");
  const draft = tile(/^New invitation /);
  expect(pictureIn(draft)).toBe("/preview/christmas-santa.png");
  expect(within(draft).getByText("Not shared yet")).toBeTruthy();
  expect(draft.textContent).not.toMatch(/coming|people|replied/);
});

test("a tile counts a household coming that gave no number as a reply, and says how many gave none", async () => {
  // The host may make the number of people optional, or not ask it: each household coming then counts no one.
  const tea = { ...ROW, id: 8, name: "Winter Tea", replied: 10, people: 0, not_coming: 0, no_number: 10, still_to_reply: 0 };
  server(() => ({}), [{ ...ROW, replied: 12, people: 21, not_coming: 3, no_number: 1 }, tea]);
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  const supper = tile(/^Harvest Supper/);
  expect(countsIn(supper)).toBe("12 replied · 9 coming · 21 people · 2 still to reply");
  expect(within(supper).getByText("1 family gave no number")).toBeTruthy();
  const winter = tile(/^Winter Tea/);
  expect(countsIn(winter)).toBe("10 replied · 10 coming");
  expect(within(winter).getByText("10 families gave no number")).toBeTruthy();
});

test("the line of who gave no number speaks the gathering's words, and a date says none: its guest is asked no number", async () => {
  const friends = { ...ROW, gathering: "friends" as const, replied: 2, people: 3, not_coming: 0, no_number: 1 };
  const date = { ...ROW, id: 8, name: "Winter Tea", gathering: "one" as const, replied: 1, people: 0, not_coming: 0, no_number: 1 };
  server(() => ({}), [friends, date]);
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(within(tile(/^Harvest Supper/)).getByText("1 guest gave no number")).toBeTruthy();
  expect(tile(/^Winter Tea/).textContent).not.toContain("gave no number");
});

test("the tile's line is the host's counts line: the replies, the households coming, the people at the table, and who is still to reply", async () => {
  server(() => ({}), [{ ...ROW, replied: 2, people: 1, not_coming: 1, still_to_reply: 1 }]);
  render(<InvitationsList />);
  expect(countsIn(await screen.findByRole("button", { name: /^Harvest Supper/ }))).toBe(
    countsParts({ replied: 2, coming: 1, people: 1, still_to_reply: 1 }).join(" · "),
  );
  expect(countsIn(screen.getByRole("button", { name: /^Harvest Supper/ }))).toBe("2 replied · 1 coming · 1 person · 1 still to reply");
});

test("each tile names its look for a screen reader, after the invitation's name and day", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(tile(/^Harvest Supper\s*Friday, October 3, 2031, at 6 pm Central\s*Thanksgiving\b/)).toBeTruthy();
  await openEarlier(1);
  expect(tile(/^Spring Brunch\s*Friday, October 3, 2031, at 6 pm Central\s*Easter: spring bunnies/)).toBeTruthy();
});

test("a look this page does not know has the plain picture", async () => {
  server(() => ({}), [{ ...ROW, theme: "a-look-from-later" }]);
  render(<InvitationsList />);
  expect(pictureIn(await screen.findByRole("button", { name: /^Harvest Supper/ }))).toBe("/preview.png");
});

test("each menu to start from is a picture of its look, and the copies stay as buttons under them", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
  const start = screen.getByRole("button", { name: "Start with the Christmas menu" });
  expect(pictureIn(start)).toBe("/preview/christmas-santa.png");
  const copy = screen.getByRole("button", { name: "Copy Harvest Supper" });
  expect(start.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("a selection that is refused stays on the list and says why", async () => {
  server(() => ({ error: "That invitation is not in the list." }));
  render(<InvitationsList />);
  await waitFor(() => expect(screen.getByRole("button", { name: /^Harvest Supper/ })).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: /^Harvest Supper/ }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("That invitation is not in the list."));
  expect(went).not.toHaveBeenCalled();
});

test("a new invitation can be a copy of one that has a name", async () => {
  const calls = server(() => ({ host: aHost({ id: 9 }) }));
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
  expect(screen.queryByRole("button", { name: /^Copy New invitation/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Copy Harvest Supper" }));
  await waitFor(() => expect(went).toHaveBeenCalledTimes(1));
  expect(calls.at(-1)).toEqual({ path: "/api/host/invitations", sent: { from: "copy", id: 4 } });
});

test("a new invitation can start with no menu, for any occasion, under the plain picture, not a look's", async () => {
  const calls = server(() => ({ host: aHost({ id: 9 }) }));
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
  const none = screen.getByRole("button", { name: "No menu, for any occasion" });
  expect(pictureIn(none)).toBe("/preview.png");
  fireEvent.click(none);
  await waitFor(() => expect(went).toHaveBeenCalledTimes(1));
  expect(calls.at(-1)).toEqual({ path: "/api/host/invitations", sent: { from: "no food" } });
});

test("a row says when its link is not shared yet, and nameless rows are told apart", async () => {
  server(() => ({}), [ROW, DRAFT, SECOND]);
  render(<InvitationsList />);
  await screen.findByRole("heading", { name: "Your invitations" });
  await waitFor(() => expect(screen.getAllByText("Not shared yet")).toHaveLength(2));
  expect(screen.getByRole("button", { name: /^New invitation 1 / })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^New invitation 2 / })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^Harvest Supper.*Open/ })).toBeTruthy();
});

test("one nameless row is simply a new invitation", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  expect(await screen.findByRole("button", { name: /^New invitation / })).toBeTruthy();
});

test("a theme's menu is a checklist: all kept, one left out, and only the kept dishes are sent", async () => {
  const calls = server(() => ({ host: aHost({ id: 9 }) }));
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
  fireEvent.click(screen.getByRole("button", { name: "Start with the Christmas menu" }));
  const group = screen.getByRole("group", { name: "The Christmas menu" });
  expect(document.activeElement?.tagName).toBe("LEGEND");
  expect(group.contains(document.activeElement)).toBe(true);
  const box = (name: string) => within(group).getByRole("checkbox", { name }) as HTMLInputElement;
  expect([box("Ham (you bring it)").checked, box("Rolls").checked, box("Eggnog (several families may bring it)").checked]).toEqual([
    true,
    true,
    true,
  ]);
  expect(screen.getByRole("status").textContent).toBe("3 of 3 dishes kept");
  fireEvent.click(box("Rolls"));
  expect(screen.getByRole("status").textContent).toBe("2 of 3 dishes kept");
  fireEvent.click(screen.getByRole("button", { name: "Start with 2 dishes" }));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  expect(calls.at(-1)).toEqual({ path: "/api/host/invitations", sent: { from: "theme", group: "christmas", keys: ["ham", "eggnog"] } });
});

test("no dish kept is allowed, and the button says so", async () => {
  const calls = server(() => ({ host: aHost({ id: 9 }) }));
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
  fireEvent.click(screen.getByRole("button", { name: "Start with the Christmas menu" }));
  for (const name of ["Ham (you bring it)", "Eggnog (several families may bring it)"])
    fireEvent.click(screen.getByRole("checkbox", { name }));
  expect(screen.getByRole("button", { name: "Start with 1 dish" })).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: "Rolls" }));
  fireEvent.click(screen.getByRole("button", { name: "Start with no dishes" }));
  await waitFor(() => expect(went).toHaveBeenCalledTimes(1));
  expect(calls.at(-1)?.sent).toEqual({ from: "theme", group: "christmas", keys: [] });
});

test("Back returns to the theme's button, with the focus on it, and only offered themes have one", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
  expect(screen.queryByRole("button", { name: "Start with the Thanksgiving menu" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Start with the Christmas menu" }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Start with the Christmas menu" }));
});

test("the focus goes to what takes the pressed button's place, and a page load starts at the title", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Your invitations" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "+ New invitation" })).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "+ New invitation" }));
  expect(document.activeElement?.textContent).toBe("New invitation");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "+ New invitation" }));
});

test("two invitations with one name have rows and copy buttons that a host can tell apart", async () => {
  server(() => ({}), [ROW, { ...ROW, id: 8 }, CLOSED]);
  render(<InvitationsList />);
  await waitFor(() => expect(screen.getByRole("button", { name: /^Harvest Supper 1/ })).toBeTruthy());
  expect(screen.getByRole("button", { name: /^Harvest Supper 2/ })).toBeTruthy();
  await openEarlier(1);
  expect(screen.getByRole("button", { name: /^Spring Brunch/ }).textContent).toContain("Spring Brunch");
  fireEvent.click(screen.getByRole("button", { name: "+ New invitation" }));
  expect(screen.getAllByRole("button", { name: /^Copy / }).map((button) => button.textContent)).toEqual([
    "Copy Harvest Supper 1",
    "Copy Harvest Supper 2",
    "Copy Spring Brunch",
  ]);
});

const named = (id: number, name: string) => ({ ...ROW, id, name });
async function namesShown(rows: (typeof ROW)[]) {
  server(() => ({}), rows);
  const { unmount } = render(<InvitationsList />);
  const buttons = await screen.findAllByRole("button", { name: /^(A|B)( \d)? / });
  const shown = buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "");
  unmount();
  return shown.map((text) => text.match(/^(A|B)( \d)?/)?.[0]);
}

test("two rows of one name keep their numbers when the list's order changes", async () => {
  expect(await namesShown([named(1, "A"), named(2, "A")])).toEqual(["A 1", "A 2"]);
  expect(await namesShown([named(2, "A"), named(1, "A")])).toEqual(["A 2", "A 1"]);
});

test("a number passes over a name that another row has", async () => {
  expect(await namesShown([named(1, "A"), named(2, "A"), named(3, "A 2")])).toEqual(["A 1", "A 3", "A 2"]);
});

test("with no share sheet, Share copies the words and the link, says so under that row, and stays on the list", async () => {
  const calls = server(() => ({}));
  const wrote = withClipboard(async () => {});
  render(<InvitationsList />);
  fireEvent.click(await shareButton());
  await waitFor(() => expect(saidUnder()).toBe(COPIED));
  expect(wrote).toHaveBeenCalledWith(WHOLE);
  expect(went).not.toHaveBeenCalled();
  expect(calls.every((call) => call.path === "/api/host/invitations" && call.sent === undefined)).toBe(true);
  expect(screen.getByRole("button", { name: /^Harvest Supper/ })).toBeTruthy();
});

test("the phone's share sheet gets the panel's words and this row's link, and nothing is copied or said", async () => {
  server(() => ({}));
  const wrote = withClipboard(async () => {});
  const opened = withSheet(async () => {});
  render(<InvitationsList />);
  fireEvent.click(await shareButton());
  await waitFor(() => expect(opened).toHaveBeenCalledTimes(1));
  expect(opened.mock.calls[0][0]).toEqual({
    title: "Harvest Supper",
    text: "You're invited to Harvest Supper.",
    url: "https://made-up.example/?k=made-up",
  });
  await waitFor(() => expect(saidUnder()).toBe(""));
  expect(wrote).not.toHaveBeenCalled();
});

test("a host who closes the share sheet is told nothing, and nothing is copied", async () => {
  server(() => ({}));
  const wrote = withClipboard(async () => {});
  withSheet(() => Promise.reject(new DOMException("closed", "AbortError")));
  render(<InvitationsList />);
  fireEvent.click(await shareButton());
  await waitFor(() => expect(saidUnder()).toBe(""));
  await new Promise((settled) => setTimeout(settled));
  expect(wrote).not.toHaveBeenCalled();
});

test("a share sheet that fails falls back on the clipboard", async () => {
  server(() => ({}));
  const wrote = withClipboard(async () => {});
  withSheet(() => Promise.reject(new DOMException("no", "NotAllowedError")));
  render(<InvitationsList />);
  fireEvent.click(await shareButton());
  await waitFor(() => expect(saidUnder()).toBe(COPIED));
  expect(wrote).toHaveBeenCalledWith(WHOLE);
});

test("when the clipboard refuses too, the host hears where to go, and the words hold no link", async () => {
  server(() => ({}));
  withClipboard(() => Promise.reject(new Error("refused")));
  render(<InvitationsList />);
  fireEvent.click(await shareButton());
  await waitFor(() => expect(saidUnder()).toBe("This browser did not copy the link. Open the invitation, then go to Links."));
});

test("a row that is closed or not ready has no Share of its guest link, and says why; each row has its host link", async () => {
  server(() => ({}));
  render(<InvitationsList />);
  await shareButton();
  await openEarlier(1);
  expect(screen.getAllByRole("button", { name: /^Share with guests, / })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: /^Share with its host, / }).map((button) => button.textContent)).toEqual([
    "Share with its host",
    "Share with its host",
    "Share with its host",
  ]);
  expect(screen.getByRole("button", { name: /^Spring Brunch.*Over/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^New invitation .*Not shared yet/ })).toBeTruthy();
});

test("two rows of one name have Share buttons a host can tell apart, and the words move to the row pressed last", async () => {
  server(() => ({}), [ROW, { ...ROW, id: 8 }]);
  withClipboard(async () => {});
  render(<InvitationsList />);
  fireEvent.click(await shareButton("Harvest Supper 1"));
  await waitFor(() => expect(saidUnder("Harvest Supper 1")).toBe(COPIED));
  fireEvent.click(await shareButton("Harvest Supper 2"));
  await waitFor(() => expect(saidUnder("Harvest Supper 2")).toBe(COPIED));
  expect(saidUnder("Harvest Supper 1")).toBe("");
});

test("Share with its host asks the server for that row's host link, and sends it with its own words, never the guest's", async () => {
  const calls = server(() => ({ link: "https://made-up.example/?host=made-up-one" }));
  const opened = withSheet(async () => {});
  render(<InvitationsList />);
  await openEarlier(1);
  fireEvent.click(screen.getByRole("button", { name: "Share with its host, Spring Brunch" }));
  await waitFor(() => expect(opened).toHaveBeenCalledTimes(1));
  expect(calls.filter((call) => call.path !== "/api/host/invitations")).toEqual([{ path: "/api/host/host-link", sent: { id: 6 } }]);
  expect(opened.mock.calls[0][0]).toEqual({
    title: "Host link: Spring Brunch",
    text: "This link opens Spring Brunch in host mode, and no other invitation. Keep it to yourself.",
    url: "https://made-up.example/?host=made-up-one",
  });
  expect(went).not.toHaveBeenCalled();
});

test("with no share sheet, Share with its host copies the host link and says to send it only to its host", async () => {
  server(() => ({ link: "https://made-up.example/?host=made-up-one" }));
  const wrote = withClipboard(async () => {});
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "Share with its host, Harvest Supper" }));
  await waitFor(() => expect(saidUnder()).toBe("Copied. Send it only to this invitation's host."));
  expect(wrote).toHaveBeenCalledWith(
    "This link opens Harvest Supper in host mode, and no other invitation. Keep it to yourself. https://made-up.example/?host=made-up-one",
  );
});

test("when the server refuses a host link, the row says why", async () => {
  globalThis.fetch = mock(async (_input: RequestInfo | URL, init?: RequestInit) =>
    !init?.method || init.method === "GET"
      ? new Response(JSON.stringify({ invitations: [ROW], suggestions: [] }), { status: 200 })
      : new Response(JSON.stringify({ error: "That invitation is not in the list." }), { status: 400 }),
  ) as unknown as typeof fetch;
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "Share with its host, Harvest Supper" }));
  await waitFor(() => expect(saidUnder()).toBe("That invitation is not in the list."));
});

// ---- Hide, bring back, and delete for good (spec 2026-11-24-hide-and-delete) ----

const HIDDEN: HiddenRow = {
  id: 9,
  name: "Fall Picnic",
  day: "Saturday, September 6, 2031, at 1 pm Central",
  theme: "thanksgiving",
  hidden_on: "2031-11-24",
  replied: 2,
  feedback: 1,
  picture: true,
  has_copy: true,
  kept: false,
};
type Row = InvitationRow;
const asHidden = (row: Row) => ({ ...HIDDEN, id: row.id, name: row.name, day: row.day, theme: row.theme });

// The list on the server, as each hide, bring back, or delete leaves it. `refuse`: the words of a refused delete.
// `held`: a hide, a bring back, or a delete waits for it before it answers.
function listServer(start: { invitations: Row[]; hidden: HiddenRow[] }, refuse?: string, held?: Promise<void>) {
  let invitations = [...start.invitations];
  let hidden = [...start.hidden];
  // A row hidden here comes back as it was.
  const before = new Map<number, Row>();
  const calls: { path: string; sent: { id: number; name?: string } }[] = [];
  const list = () => new Response(JSON.stringify({ invitations, hidden, suggestions: [] }), { status: 200 });
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") return list();
    const path = String(input);
    const sent = JSON.parse(String(init.body));
    calls.push({ path, sent });
    await held;
    if (path.endsWith("/hide")) {
      const row = invitations.find((one) => one.id === sent.id) as Row;
      invitations = invitations.filter((one) => one !== row);
      before.set(row.id, row);
      hidden = [asHidden(row), ...hidden];
    } else if (path.endsWith("/show")) {
      const row = hidden.find((one) => one.id === sent.id) as HiddenRow;
      hidden = hidden.filter((one) => one !== row);
      invitations = [...invitations, before.get(row.id) ?? { ...ROW, id: row.id, name: row.name }];
    } else if (path.endsWith("/delete")) {
      if (refuse) return new Response(JSON.stringify({ error: refuse }), { status: 400 });
      hidden = hidden.filter((one) => one.id !== sent.id);
    }
    return list();
  }) as unknown as typeof fetch;
  return calls;
}

const listStatus = () => document.querySelector(".admin-said")?.textContent;
const openHidden = async (count: number) => {
  const toggle = await screen.findByRole("button", { name: `Hidden (${count})` });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  return toggle;
};

test("each tile has Hide after Share with guests and Share with its host, and one tap hides it: the tile goes, the list says so, and Undo takes the focus", async () => {
  const calls = listServer({ invitations: [ROW, CLOSED], hidden: [] });
  render(<InvitationsList />);
  const hide = await screen.findByRole("button", { name: "Hide Harvest Supper" });
  const actions = within(hide.closest(".admin-actions") as HTMLElement).getAllByRole("button");
  expect(actions.map((button) => button.getAttribute("aria-label"))).toEqual([
    "Share with guests, Harvest Supper",
    "Share with its host, Harvest Supper",
    "Hide Harvest Supper",
  ]);
  // Each name starts with the words on the button, so a person who says them reaches it (WCAG 2.5.3).
  expect(actions.map((button) => button.getAttribute("aria-label")?.startsWith(button.textContent ?? "-"))).toEqual([true, true, true]);
  expect(actions.map((button) => button.textContent)).toEqual(["Share with guests", "Share with its host", "Hide"]);
  fireEvent.click(hide);
  const undo = await screen.findByRole("button", { name: "Undo" });
  await waitFor(() => expect(document.activeElement).toBe(undo));
  expect(listStatus()).toBe("Harvest Supper is hidden. Guests and its host link cannot open it now. Undo");
  expect(screen.queryByRole("button", { name: /^Harvest Supper/ })).toBeNull();
  expect(calls).toEqual([{ path: "/api/host/invitations/hide", sent: { id: 4 } }]);
});

test("Undo brings it back, says so, and puts the focus on its tile", async () => {
  const calls = listServer({ invitations: [ROW, CLOSED], hidden: [] });
  render(<InvitationsList />);
  fireEvent.click(await screen.findByRole("button", { name: "Hide Harvest Supper" }));
  fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
  const tile = await screen.findByRole("button", { name: /^Harvest Supper/ });
  await waitFor(() => expect(document.activeElement).toBe(tile));
  expect(listStatus()).toBe("Harvest Supper is back.");
  expect(calls.map((call) => call.path)).toEqual(["/api/host/invitations/hide", "/api/host/invitations/show"]);
});

test("Hidden opens a row for each hidden one, with its day, when it was hidden, its replies, and its two buttons", async () => {
  listServer({ invitations: [ROW], hidden: [HIDDEN, { ...HIDDEN, id: 10, name: "Kept Tea", replied: 0, kept: true }] });
  render(<InvitationsList />);
  await openHidden(2);
  const picnic = screen.getByRole("button", { name: "Bring back Fall Picnic" }).closest("li") as HTMLElement;
  expect(picnic.textContent).toContain("Saturday, September 6, 2031, at 1 pm Central");
  expect(within(picnic).getByText("Hidden Nov 24")).toBeTruthy();
  expect(within(picnic).getByText("2 replies")).toBeTruthy();
  expect(within(picnic).getByRole("button", { name: "Delete Fall Picnic for good" })).toBeTruthy();
  const kept = screen.getByRole("button", { name: "Bring back Kept Tea" }).closest("li") as HTMLElement;
  expect(within(kept).getByText("No replies")).toBeTruthy();
  expect(within(kept).getByText("This site keeps it.")).toBeTruthy();
  expect(within(kept).queryByRole("button", { name: /Delete/ })).toBeNull();
});

test("Bring back from Hidden shows the tile again and puts the focus on it", async () => {
  listServer({ invitations: [ROW], hidden: [HIDDEN] });
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Bring back Fall Picnic" }));
  const tile = await screen.findByRole("button", { name: /^Fall Picnic/ });
  await waitFor(() => expect(document.activeElement).toBe(tile));
  expect(listStatus()).toBe("Fall Picnic is back.");
  expect(screen.queryByRole("button", { name: /^Hidden/ })).toBeNull();
});

test("Delete for good opens a named group that says what goes and that the copy goes first, and Cancel puts the focus back", async () => {
  listServer({ invitations: [ROW], hidden: [HIDDEN] });
  render(<InvitationsList />);
  await openHidden(1);
  const ask = screen.getByRole("button", { name: "Delete Fall Picnic for good" });
  fireEvent.click(ask);
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  expect(group.textContent).toContain(
    "This deletes Fall Picnic, its 2 replies, 1 feedback note, and its picture. Its guest link and host link stop working. This cannot be undone.",
  );
  expect(group.textContent).toContain("First, the site emails you a copy: the replies as a spreadsheet file, and the picture.");
  const box = within(group).getByRole("textbox", { name: "Type Fall Picnic to confirm" });
  await waitFor(() => expect(document.activeElement).toBe(box));
  expect([box.getAttribute("autocorrect"), box.getAttribute("autocapitalize"), box.getAttribute("spellcheck")]).toEqual([
    "off",
    "none",
    "false",
  ]);
  // One "Delete for good" at a time: the row's first one is gone while the group asks.
  expect(screen.queryByRole("button", { name: "Delete Fall Picnic for good" })).toBeNull();
  expect(screen.getAllByRole("button", { name: /Delete/ }).map((button) => button.textContent)).toEqual(["Delete for good"]);
  fireEvent.click(within(group).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete Fall Picnic for good" })));
  expect(screen.queryByRole("group")).toBeNull();
});

test("the group names only the parts that exist, and no copy when there is nothing to copy", async () => {
  listServer({ invitations: [], hidden: [{ ...HIDDEN, replied: 0, feedback: 0, picture: false, has_copy: false }] });
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  expect(
    within(group)
      .getAllByRole("paragraph")
      .map((line) => line.textContent),
  ).toEqual(["This deletes Fall Picnic. Its guest link and host link stop working. This cannot be undone."]);
});

test("the delete works only when the typed text is the name, with no regard to case or outer spaces", async () => {
  listServer({ invitations: [ROW], hidden: [HIDDEN] });
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  const box = within(group).getByRole("textbox");
  const go = within(group).getByRole("button", { name: "Delete for good" }) as HTMLButtonElement;
  for (const [typed, works] of [
    ["", false],
    ["Fall", false],
    ["Fall  Picnic", false],
    ["fall picnic", true],
    ["  FALL PICNIC ", true],
  ] as const) {
    fireEvent.change(box, { target: { value: typed } });
    expect([typed, !go.disabled]).toEqual([typed, works]);
  }
});

test("a delete sends the typed name, says it is sending the copy, then the row goes and the focus moves to Hidden", async () => {
  const calls = listServer({ invitations: [ROW], hidden: [HIDDEN, { ...HIDDEN, id: 10, name: "Winter Tea" }] });
  render(<InvitationsList />);
  await openHidden(2);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  fireEvent.change(within(group).getByRole("textbox"), { target: { value: "fall picnic " } });
  // The live region is there, empty, before its words come: some screen readers say nothing of one that comes filled.
  const status = within(group).getByRole("status");
  expect(status.textContent).toBe("");
  fireEvent.click(within(group).getByRole("button", { name: "Delete for good" }));
  expect(within(group).getByRole("status").textContent).toBe("Sending the copy…");
  expect(within(group).getByRole("status")).toBe(status);
  const toggle = await screen.findByRole("button", { name: "Hidden (1)" });
  await waitFor(() => expect(document.activeElement).toBe(toggle));
  expect(listStatus()).toBe("Fall Picnic is deleted. The copy went to your email.");
  expect(screen.queryByRole("button", { name: "Bring back Fall Picnic" })).toBeNull();
  expect(calls).toEqual([{ path: "/api/host/invitations/delete", sent: { id: 9, name: "fall picnic " } }]);
});

test("after the last hidden one is deleted, the focus goes to the title", async () => {
  listServer({ invitations: [ROW], hidden: [{ ...HIDDEN, has_copy: false }] });
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Fall Picnic" } });
  fireEvent.click(screen.getByRole("button", { name: "Delete for good" }));
  await waitFor(() => expect(listStatus()).toBe("Fall Picnic is deleted."));
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Your invitations" }));
});

test("a refused delete says why in the group, and the row stays", async () => {
  listServer({ invitations: [], hidden: [HIDDEN] }, "The copy did not go. Nothing was deleted. Try again later.");
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  fireEvent.change(within(group).getByRole("textbox"), { target: { value: "Fall Picnic" } });
  const go = within(group).getByRole("button", { name: "Delete for good" });
  go.focus();
  fireEvent.click(go);
  expect((await within(group).findByRole("alert")).textContent).toBe("The copy did not go. Nothing was deleted. Try again later.");
  expect(screen.getByRole("button", { name: "Bring back Fall Picnic" })).toBeTruthy();
  // The pressed button was off while the delete ran: the focus goes back to the box, not to the top of the page.
  const box = within(group).getByRole("textbox", { name: "Type Fall Picnic to confirm" });
  await waitFor(() => expect(document.activeElement).toBe(box));
  // A second try clears the alert, and a second refusal with the same words takes the focus back to the box again.
  go.focus();
  fireEvent.click(go);
  expect(within(group).queryByRole("alert")).toBeNull();
  expect((await within(group).findByRole("alert")).textContent).toBe("The copy did not go. Nothing was deleted. Try again later.");
  expect(document.activeElement).toBe(box);
});

test("while a delete runs, Bring back, Hide, and the other buttons of the list are off, and they come back after", async () => {
  let answer = () => {};
  const held = new Promise<void>((done) => {
    answer = done;
  });
  listServer({ invitations: [ROW], hidden: [HIDDEN] }, "The copy did not go. Nothing was deleted. Try again later.", held);
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  fireEvent.change(within(group).getByRole("textbox"), { target: { value: "Fall Picnic" } });
  fireEvent.click(within(group).getByRole("button", { name: "Delete for good" }));
  const off = () =>
    ["Bring back Fall Picnic", "Hide Harvest Supper", "+ New invitation", "Hidden (1)"].map(
      (name) => (screen.getByRole("button", { name }) as HTMLButtonElement).disabled,
    );
  await waitFor(() => expect(off()).toEqual([true, true, true, true]));
  answer();
  await within(group).findByRole("alert");
  expect(off()).toEqual([false, false, false, false]);
});

test("while a hide of another row runs, the open group's Delete for good is off too", async () => {
  let answer = () => {};
  const held = new Promise<void>((done) => {
    answer = done;
  });
  listServer({ invitations: [ROW], hidden: [HIDDEN] }, undefined, held);
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Fall Picnic for good" }));
  const group = screen.getByRole("group", { name: "Delete Fall Picnic for good" });
  fireEvent.change(within(group).getByRole("textbox"), { target: { value: "Fall Picnic" } });
  const go = within(group).getByRole("button", { name: "Delete for good" }) as HTMLButtonElement;
  expect(go.disabled).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Hide Harvest Supper" }));
  await waitFor(() => expect(go.disabled).toBe(true));
  answer();
  await screen.findByRole("button", { name: "Hidden (2)" });
  expect(go.disabled).toBe(false);
});

test("the page's match follows the server's casefold: it never refuses a name the server would take", () => {
  for (const [typed, name] of [
    ["STRASSE", "Straße"],
    ["strasse", "STRAẞE"],
    ["ﬁsh fry", "Fish Fry"],
    ["ΟΔΟΣ", "οδος"],
    ["οδοσ", "Οδος"],
    ["\u0085Tea\u001f", "Tea"],
  ]) {
    expect([typed, confirms(typed, name)]).toEqual([typed, true]);
  }
  expect(confirms("Strase", "Straße")).toBe(false);
  expect(confirms("Fall", "Fall Picnic")).toBe(false);
});

test("the page strips what Python's strip takes and keeps U+FEFF, so the label is what the server takes", () => {
  const mark = String.fromCharCode(0xfeff);
  expect(confirmName(`Tea${mark}`)).toBe(`Tea${mark}`);
  expect(confirms("Tea", `Tea${mark}`)).toBe(false);
  expect(confirms(`Tea${mark}`, `Tea${mark}`)).toBe(true);
  expect(confirmName(mark)).toBe(mark);
  expect(confirmName(` ${mark} `)).toBe(mark);
});

test("an unnamed hidden one is confirmed by the words its tile shows", async () => {
  listServer({ invitations: [], hidden: [{ ...HIDDEN, name: "" }] });
  render(<InvitationsList />);
  await openHidden(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete New invitation for good" }));
  expect(screen.getByRole("textbox", { name: "Type New invitation to confirm" })).toBeTruthy();
});

// ---- A change that fails keeps the keyboard where it was (the bug hunt of 2026-11-25, failed-reply-keeps-focus) ----

// The pressed button is off while the change runs, and a browser takes the focus off a button that turns off. This
// made-up page keeps it there, so the focus leaves first: when the answer comes, it is on the page itself.
const pressByKeyboard = (button: HTMLElement) => {
  button.focus();
  button.blur();
  fireEvent.click(button);
  expect(document.activeElement === document.body).toBe(true);
};
const REFUSAL = "A made-up refusal.";
const refusingServer = () => {
  globalThis.fetch = mock(async (_input: RequestInfo | URL, init?: RequestInit) =>
    !init?.method || init.method === "GET"
      ? new Response(JSON.stringify({ invitations: [ROW], hidden: [HIDDEN], suggestions: [] }), { status: 200 })
      : new Response(JSON.stringify({ error: REFUSAL }), { status: 400 }),
  ) as unknown as typeof fetch;
};
const PRESSED: [string, () => Promise<HTMLElement>][] = [
  ["a choice of an invitation", () => screen.findByRole("button", { name: /^Harvest Supper/ })],
  [
    "a start of a new one",
    async () => {
      fireEvent.click(await screen.findByRole("button", { name: "+ New invitation" }));
      return screen.getByRole("button", { name: "No menu, for any occasion" });
    },
  ],
  ["a hide", () => screen.findByRole("button", { name: "Hide Harvest Supper" })],
  [
    "a bring back",
    async () => {
      await openHidden(1);
      return screen.getByRole("button", { name: "Bring back Fall Picnic" });
    },
  ],
];

for (const [change, find] of PRESSED) {
  test(`when ${change} fails, the list says why, and the focus goes back to the button that was pressed`, async () => {
    refusingServer();
    render(<InvitationsList />);
    const button = await find();
    pressByKeyboard(button);
    // The focus goes back in an effect after the refusal is drawn, so wait for all three together.
    // A boolean, not the node: a failed match of a node prints the whole page.
    await waitFor(() =>
      expect({
        said: screen.queryByRole("alert")?.textContent,
        focused: document.activeElement === button,
        off: (button as HTMLButtonElement).disabled,
      }).toEqual({ said: REFUSAL, focused: true, off: false }),
    );
    expect(went).not.toHaveBeenCalled();
  });
}

// ---- Coming up and Earlier (specs 2026-11-28-past-events and 2026-11-28-earlier-folded) ----

// The server's order: soonest first, by the day each starts.
const OLDEST = { ...CLOSED, id: 20, name: "Fourth on the Porch", day: "Friday, July 4, 2025, at 6 pm Central", theme: "fourth-of-july" };
const LONG = "Grandma Josephine's Very Long Annual Harvest Supper and Pie Night";
const RECENT = { ...CLOSED, id: 21, name: LONG, day: "Thursday, November 27, 2025, at 2 pm Central" };
const LATER = { ...ROW, id: 22, name: "Winter Tea", day: "Wednesday, December 24, 2031, at 5 pm Central", theme: "christmas-santa" };
// A draft whose dates were never set: the server calls it not open once its stand-in last day has passed.
const OLD_DRAFT = { ...DRAFT, id: 23, name: "Garden Party", open: false };
const namesIn = (part: RegExp) =>
  [...screen.getByRole("list", { name: part }).querySelectorAll(".admin-choose .invitation-name")].map((name) => name.textContent);
const headings = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

test("the invitations still on are under Coming up, soonest first; the ones that are over are under a folded Earlier, newest first", async () => {
  listServer({ invitations: [OLDEST, RECENT, DRAFT, ROW, LATER], hidden: [HIDDEN] });
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(headings()).toEqual(["Coming up", "Earlier (2)"]);
  expect(namesIn(/^Coming up$/)).toEqual(["New invitation", "Harvest Supper", "Winter Tea"]);
  expect(screen.queryByRole("list", { name: /^Earlier/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Grandma Josephine/ })).toBeNull();
  expect(screen.queryByText("Nothing coming up.")).toBeNull();
  await openEarlier(2);
  expect(namesIn(/^Earlier/)).toEqual([LONG, "Fourth on the Porch"]);
  expect(within(tile(/^Grandma Josephine/)).getByText("Over")).toBeTruthy();
  expect(within(tile(/^Harvest Supper/)).getByText("Open")).toBeTruthy();
  // A hidden one is in neither section: it stays under Hidden.
  await openHidden(1);
  expect(within(screen.getByRole("list", { name: /^Earlier/ })).queryByText("Fall Picnic")).toBeNull();
  expect(within(screen.getByRole("list", { name: /^Coming up$/ })).queryByText("Fall Picnic")).toBeNull();
  expect(document.querySelector("#admin-hidden-rows")?.textContent).toContain("Fall Picnic");
});

test("Earlier opens and folds again on a tap, and the focus stays on its button", async () => {
  listServer({ invitations: [OLDEST, ROW], hidden: [HIDDEN] });
  render(<InvitationsList />);
  const toggle = await screen.findByRole("button", { name: "Earlier (1)" });
  toggle.focus();
  await openEarlier(1);
  expect(toggle.getAttribute("aria-controls")).toBe(screen.getByRole("list", { name: /^Earlier/ }).id);
  expect(document.activeElement).toBe(toggle);
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: /^Fourth on the Porch/ })).toBeNull();
  expect(document.activeElement).toBe(toggle);
});

test("a draft is never Over: one whose dates were never set stays under Coming up, unfaded, and says Not shared yet", async () => {
  listServer({ invitations: [OLD_DRAFT, OLDEST, ROW], hidden: [] });
  render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(namesIn(/^Coming up$/)).toEqual(["Garden Party", "Harvest Supper"]);
  const draft = tile(/^Garden Party/);
  expect(within(draft).getByText("Not shared yet")).toBeTruthy();
  expect(draft.closest("li")?.className).not.toContain("is-over");
  await openEarlier(1);
  expect(namesIn(/^Earlier/)).toEqual(["Fourth on the Porch"]);
});

test("with every invitation over, the list says nothing is coming up, quietly, and Earlier starts open under it", async () => {
  listServer({ invitations: [OLDEST, RECENT], hidden: [HIDDEN] });
  render(<InvitationsList />);
  const nothing = await screen.findByText("Nothing coming up.");
  expect(nothing.className).toContain("help");
  expect(headings()).toEqual(["Earlier (2)"]);
  expect(screen.queryByRole("list", { name: /^Coming up/ })).toBeNull();
  const toggle = screen.getByRole("button", { name: "Earlier (2)" });
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(namesIn(/^Earlier/)).toEqual([LONG, "Fourth on the Porch"]);
  expect(nothing.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(toggle);
  expect(screen.queryByRole("list", { name: /^Earlier/ })).toBeNull();
});

test("an event that is over comes back from Undo under an Earlier that opens, and its tile takes the focus", async () => {
  listServer({ invitations: [ROW, CLOSED, OLDEST], hidden: [] });
  render(<InvitationsList />);
  const toggle = await openEarlier(2);
  fireEvent.click(screen.getByRole("button", { name: "Hide Spring Brunch" }));
  const undo = await screen.findByRole("button", { name: "Undo" });
  fireEvent.click(screen.getByRole("button", { name: "Earlier (1)" }));
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(undo);
  const brunch = await screen.findByRole("button", { name: /^Spring Brunch/ });
  await waitFor(() => expect(document.activeElement).toBe(brunch));
  expect(screen.getByRole("button", { name: "Earlier (2)" }).getAttribute("aria-expanded")).toBe("true");
});

test("with nothing over, the list has no empty Earlier; with no invitation, neither section and no words of one", async () => {
  listServer({ invitations: [ROW, LATER], hidden: [] });
  const { unmount } = render(<InvitationsList />);
  await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(headings()).toEqual(["Coming up"]);
  expect(screen.queryByRole("button", { name: /^Earlier/ })).toBeNull();
  expect(screen.queryByText("Nothing coming up.")).toBeNull();
  unmount();
  listServer({ invitations: [], hidden: [HIDDEN] });
  render(<InvitationsList />);
  await screen.findByRole("button", { name: "Hidden (1)" });
  expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
  expect(screen.queryByText("Nothing coming up.")).toBeNull();
});

import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import type { Host } from "../api/client";
import type { Gathering } from "../gathering";
import type { Keeper, Kept } from "../kept-draft";
import { aHost, aHousehold, anInvite, aReply, hostSeat, seat, supper } from "../made-up";
import { type Framed, IN_THE_MIDDLE } from "../picture";
import { HostMode } from "./HostMode";

const realFetch = globalThis.fetch;
const realConfirm = window.confirm;
afterEach(() => {
  globalThis.fetch = realFetch;
  window.confirm = realConfirm;
});

// An answer of the server: the same each time, or one made from what was sent.
type Answer = [number, unknown] | ((sent: unknown) => [number, unknown]);
// The server's answers, by address. Each call is kept: its address, and what was sent.
function server(answers: Record<string, Answer>) {
  const calls: { path: string; sent: unknown }[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    // A form (a picture, or the draft's changes) is kept by its fields; any other body is JSON.
    const sent = init?.body instanceof FormData ? Object.fromEntries(init.body) : init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, sent });
    const answer = answers[path];
    const [status, body] = typeof answer === "function" ? answer(sent) : (answer ?? [404, {}]);
    return new Response(JSON.stringify(path === TRY && status === 200 ? { ...TRIED_FORM, ...(body as object) } : body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as unknown as typeof fetch;
  return calls;
}
// A try's answer has the form, its mark, and the table as they would be too. A test of the food gives its own.
const TRY = "/api/host/event/try";
const TRIED_FORM = { asked: aHost().asked, stamp: aHost().stamp, table: aHost().table };

// Where host mode keeps the draft, in place of the browser tab's storage and database: it says what it holds.
function aKeeper(start: Kept | null = null) {
  let held = start;
  const keeper: Keeper = {
    keep: async (draft) => {
      held = draft;
    },
    kept: async () => held,
    forget: async () => {
      held = null;
    },
  };
  return { keeper, held: () => held };
}
// The tests' page cannot read a picture: this stands in for the browser's own reading.
const reading = { read: async () => ({ source: document.createElement("canvas"), width: 1600, height: 1200 }) };

function Held({
  keeper,
  onTrying,
  onTheme,
  tools = reading,
  patience,
  opened = 1,
  gathering = "families",
}: {
  opened?: number;
  gathering?: Gathering;
  keeper?: Keeper;
  onTrying?: (picture: Framed | "built-in" | null) => void;
  onTheme?: (theme: string) => void;
  tools?: typeof reading | { read: () => Promise<never> };
  patience?: number;
} = {}) {
  const [own] = useState(() => keeper ?? aKeeper().keeper);
  return (
    <HostMode
      invite={anInvite({ host: true, table: [{ ...hostSeat, yours: true }], opened, event: { ...supper, gathering } })}
      keeper={own}
      tools={tools as typeof reading}
      patience={patience}
      onTrying={onTrying}
      onTheme={onTheme}
    />
  );
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
// The bar is on the page, and the look for a kept draft has had its turn: until that ends, the Event panel has no Edit.
const loaded = async () => {
  await waitFor(() => expect(screen.getByText("Host mode")).toBeTruthy());
  await act(async () => {});
};

test("host mode asks for the host's data, and shows the bar, the table, and the host's two buttons", async () => {
  const calls = server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  expect(calls.map((call) => call.path)).toEqual(["/api/host"]);
  expect(screen.getByText("v0.1.0 · local")).toBeTruthy();
  // The host's own plates are the ones in the ring.
  expect([...document.querySelectorAll(".plate")].map((plate) => plate.className)).toEqual(["plate host mine", "plate host mine", "plate"]);
  expect(screen.getByRole("button", { name: "Reply for a family" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "View as a family" })).toBeTruthy();
  // No panel is open at first, and the card is the event's own.
  expect(document.querySelector(".hostpanel")).toBeNull();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Harvest Supper");
});

test("a browser that is not the host's is told so, and shows no host bar", async () => {
  server({ "/api/host": [403, { error: "This invitation opens from its link." }] });
  render(<Held />);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Host mode did not load. Open the host link again."));
  expect(screen.queryByText("Host mode")).toBeNull();
});

test("Links and Replies each open their panel, one at a time, and a second tap closes it", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  press("Links");
  expect(document.querySelector(".hostpanel")?.getAttribute("aria-label")).toBe("Links");
  press("Replies");
  expect([...document.querySelectorAll(".hostpanel")].map((panel) => panel.getAttribute("aria-label"))).toEqual(["Replies"]);
  press("Replies");
  expect(document.querySelector(".hostpanel")).toBeNull();
});

test("Menu opens the menu, and a change to it is sent to the host's own address and drawn from the answer", async () => {
  const after = aHost({
    menu: [
      ...aHost().menu.slice(0, -1),
      {
        key: "apple pie",
        label: "Apple pie",
        shared: false,
        host: false,
        on_menu: true,
        group: "any",
        group_label: "Any occasion",
        brought_by: [],
        typed: [],
        held: null,
        drawing: "pumpkin pie",
        picked: false,
      },
      ...aHost().menu.slice(-1),
    ],
  });
  const calls = server({ "/api/host": [200, aHost()], "/api/host/menu": [200, { host: after }] });
  render(<Held />);
  await loaded();
  press("Menu");
  expect(document.querySelector(".hostpanel")?.getAttribute("aria-label")).toBe("Menu");
  press("Edit");
  press("Add a dish");
  fireEvent.change(screen.getByLabelText("A new dish"), { target: { value: "Apple pie" } });
  press("Add");
  await waitFor(() => expect(screen.getByText("Apple pie")).toBeTruthy());
  expect(calls[1]).toEqual({ path: "/api/host/menu", sent: { change: "add", label: "Apple pie" } });
});

// The way to Your invitations: what is on the card's first line, and what is in the host bar, each by its role and
// words. Host mode shows it once, on the card's first line, as a guest's page does (spec 2026-11-29-one-way-back).
const ways = () =>
  ["section.card > :first-child", ".hostbar"].map((place) => {
    const at = document.querySelector<HTMLElement>(place);
    const link = at && within(at).queryByRole("link", { name: /Your invitations/ });
    const button = at && within(at).queryByRole("button", { name: /Your invitations/ });
    return link ? `link ${link.textContent}` : button ? `button ${button.textContent}` : null;
  });
const way = () => within(document.querySelector("section.card > :first-child") as HTMLElement);

test("the admin's way to the list leaves the selection, loads the page again, and does not ask about a kept draft; a refusal says why under it", async () => {
  const went = spyOn(window.location, "assign").mockImplementation(() => {});
  server({ "/api/host": [200, aHost()], "/api/host/deselect": [500, {}] });
  const { unmount } = render(<Held />);
  await loaded();
  fireEvent.click(way().getByRole("button", { name: "Your invitations" }));
  await waitFor(() =>
    expect(way().getByRole("alert").textContent).toBe("Your invitations did not open. Check your connection, then try again."),
  );
  expect(went).not.toHaveBeenCalled();
  unmount();
  server({ ...aDraftOfTheName(), "/api/host/deselect": [200, { invitations: [] }] });
  const kept = aKeeper();
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await changeTheName();
  await waitFor(() => expect(kept.held()?.tried).toEqual({ name: "Autumn Feast" }));
  fireEvent.click(way().getByRole("button", { name: "Your invitations" }));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  const asked = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(asked);
  expect(asked.defaultPrevented).toBe(false);
  expect(kept.held()?.tried).toEqual({ name: "Autumn Feast" });
  went.mockRestore();
});

test("after a refused way, a reload with a draft still asks first", async () => {
  server({ ...aDraftOfTheName(), "/api/host/deselect": [500, {}] });
  render(<Held />);
  await loaded();
  await changeTheName();
  fireEvent.click(way().getByRole("button", { name: "Your invitations" }));
  await way().findByRole("alert");
  const asked = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(asked);
  expect(asked.defaultPrevented).toBe(true);
});

test("the admin always has the way to the admin's list, once, on the card's first line", async () => {
  const went = spyOn(window.location, "assign").mockImplementation(() => {});
  const calls = server({ "/api/host": [200, aHost({ invitations: 1 })], "/api/host/deselect": [200, { invitations: [] }] });
  render(<Held opened={0} />);
  await loaded();
  expect(ways()).toEqual(["button Your invitations", null]);
  fireEvent.click(way().getByRole("button", { name: "Your invitations" }));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  expect(calls.map((call) => call.path)).toEqual(["/api/host", "/api/host/deselect"]);
  went.mockRestore();
});

test("the host of one invitation with others on this browser's list has a link to that list, once, on the card's first line, which does not ask about a draft", async () => {
  const calls = server({ ...aDraftOfTheName(), "/api/host": [200, aHost({ admin: false, invitations: null })] });
  render(<Held opened={2} />);
  await loaded();
  expect(ways()).toEqual(["link Your invitations", null]);
  const link = way().getByRole("link", { name: "Your invitations" });
  expect(link.getAttribute("href")).toBe("/invitations");
  await changeTheName();
  link.addEventListener("click", (click) => click.preventDefault());
  fireEvent.click(link);
  const asked = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(asked);
  expect(asked.defaultPrevented).toBe(false);
  expect(calls.some((call) => call.path === "/api/host/deselect")).toBe(false);
});

test("the host of one invitation that is alone on this browser's list has no way to a list", async () => {
  server({ "/api/host": [200, aHost({ admin: false, invitations: null })] });
  render(<Held opened={1} />);
  await loaded();
  expect(ways()).toEqual([null, null]);
});

test("a page load starts at the bar's title", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  expect(document.activeElement).toBe(document.querySelector(".host-title"));
});

test("a page load whose card and panels come from two invitations starts over, and shows neither", async () => {
  const again = spyOn(window.location, "reload").mockImplementation(() => {});
  server({ "/api/host": [200, aHost({ id: 2 })] });
  render(<Held />);
  await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
  expect(screen.queryByText("Host mode")).toBeNull();
  again.mockRestore();
});

test("a tab that another tab moved the selection under says so, and keeps its panels", async () => {
  const stale = "This tab was showing Christmas, but another tab opened a different invitation. Nothing was saved.";
  server({ "/api/host": [200, aHost()], "/api/host/delete": [409, { error: stale }] });
  render(<Held />);
  await loaded();
  press("Replies");
  press(/^Birch/);
  window.confirm = mock(() => true);
  press("Delete the Birch reply");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(stale));
  expect(screen.getByRole("button", { name: "Delete the Birch reply" })).toBeTruthy();
  server({ "/api/host": [409, { error: stale }] });
  press("Links");
  await waitFor(() => expect(screen.getAllByRole("alert").map((one) => one.textContent)).toContain(stale));
  expect(screen.getByText("Host mode")).toBeTruthy();
});

test("Use these dates shows the link that it opened", async () => {
  const held = aHost();
  held.links = { ...held.links, guest: "", share_hold: "Set the dates before you share this link.", dates_set: false };
  const calls = server({ "/api/host": [200, held], "/api/host/dates": [200, { host: aHost() }] });
  render(<Held />);
  await loaded();
  press("Links");
  await waitFor(() => expect(screen.getByRole("button", { name: "Use these dates" })).toBeTruthy());
  press("Use these dates");
  await waitFor(() => expect(screen.getByRole("group", { name: "Guest link" })).toBeTruthy());
  expect(calls.at(-1)?.path).toBe("/api/host/dates");
  expect(screen.queryByRole("button", { name: "Use these dates" })).toBeNull();
});

test("see it as a guest ends host mode, and only then opens the guest link", async () => {
  const went = spyOn(window.location, "assign").mockImplementation(() => {});
  // Host mode does not end: the guest link is not opened, because this browser is still the host's.
  let calls = server({ "/api/host": [200, aHost()], "/api/host/leave": [500, {}] });
  const { unmount } = render(<Held />);
  await loaded();
  press("Links");
  press("See it as a guest");
  // The first tap only asks.
  expect(calls.map((call) => call.path)).not.toContain("/api/host/leave");
  press("Leave host mode");
  await waitFor(() =>
    expect(screen.getAllByRole("alert").map((one) => one.textContent)).toContain(
      "Host mode did not end. Check your connection, then try again.",
    ),
  );
  expect(went).not.toHaveBeenCalled();
  unmount();
  // Host mode ends: the browser goes to the guest link.
  calls = server({ "/api/host": [200, aHost()], "/api/host/leave": [200, { left: true }] });
  render(<Held />);
  await loaded();
  press("Links");
  press("See it as a guest");
  press("Leave host mode");
  await waitFor(() => expect(went).toHaveBeenCalledTimes(1));
  expect(went.mock.calls[0][0]).toBe(aHost().links.guest);
  // Links refreshes the host view when it opens (so new feedback is on the list), then leave ends host mode.
  expect(calls.map((call) => call.path)).toEqual(["/api/host", "/api/host", "/api/host/leave"]);
  went.mockRestore();
});

test("a practice run: the guest's form under a banner, sent to its own address, then what a guest would get, and nothing in the list", async () => {
  const practiced = {
    reply: aReply({ household: "Zztest", coming: false, headcount: 0, names: null, dishes: [] }),
    table: [{ ...hostSeat, yours: false }, seat("Zztest", "", [["salad", "Salad"]], true)],
  };
  const calls = server({ "/api/host": [200, aHost()], "/api/host/practice": [200, practiced] });
  render(<Held />);
  await loaded();
  press("Practice run");
  const banner = "Practice run. Nothing is saved, and no one else sees it.";
  expect(screen.getByRole("status").textContent).toBe(banner);
  // The form a guest gets, empty.
  expect(screen.queryByLabelText("Last name")).toBeNull();
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Zztest" } });
  press("Reply");
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  expect(calls[1]).toEqual({ path: "/api/host/practice", sent: { coming: false, household: "Zztest", stamp: "made-up-mark" } });
  // The banner stays over the thanks. The host's view was not asked for again: nothing changed in it.
  expect(screen.getByRole("status").textContent).toBe(banner);
  expect(calls.length).toBe(2);
  // Change your reply goes on with the practice run, filled in.
  press("Change your reply");
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Zztest");
  expect(screen.getByRole("status").textContent).toBe(banner);
  // Back to the table ends it: the table is the host's own, with no practice plate.
  press("Back to the table");
  expect(screen.queryByText(banner)).toBeNull();
  expect(screen.queryByText("Zztest")).toBeNull();
  expect(screen.getByRole("button", { name: "Practice run" })).toBeTruthy();
});

test("a practice run that passed a question ends on what a guest would get: the question again, switched off, with the practice run's words", async () => {
  // The made-up host asks two questions of its own. The practice reply answered neither.
  const practiced = {
    reply: aReply({ household: "Zztest", answers: {} }),
    table: [{ ...hostSeat, yours: false }, seat("Zztest", "", [["salad", "Salad"]], true)],
  };
  server({ "/api/host": [200, aHost({ households: [], table: [{ ...hostSeat, yours: true }] })], "/api/host/practice": [200, practiced] });
  render(<Held />);
  await loaded();
  press("Practice run");
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Zztest" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("How many people, including you?"), { target: { value: "2" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("Who's coming?"), { target: { value: "Two of us" } });
  press("Next");
  fireEvent.click(screen.getByLabelText(/Salad/));
  press("Skip");
  press("Skip");
  press("Reply");
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  const card = document.querySelector(".answers-card") as HTMLElement;
  expect(card.querySelector("h3")?.textContent).toBe("More questions");
  expect((card.querySelector("button") as HTMLButtonElement).disabled).toBe(true);
  // Not the words of the host's view of a family: no family is here.
  expect(card.querySelector(".help")?.textContent).toBe("A practice run saves nothing.");
});

test("a practice run that is refused because a dish was just taken shows the table as it is now: the dish is crossed out", async () => {
  // The host's view has no reply. While the practice form is open, the Birch family takes the salad.
  const now = [hostSeat, seat("Birch", "Karl and Ute", [["salad", "Salad"]])];
  const calls = server({
    "/api/host": [200, aHost({ households: [], table: [{ ...hostSeat, yours: true }] })],
    "/api/host/practice": [
      409,
      { error: "Salad is already taken by the Birch family. Please pick something else.", table: now, dishes: aHost().dishes },
    ],
  });
  render(<Held />);
  await loaded();
  press("Practice run");
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Zztest" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("How many people, including you?"), { target: { value: "2" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("Who's coming?"), { target: { value: "Two of us" } });
  press("Next");
  const salad = () => screen.getByLabelText(/Salad/) as HTMLInputElement;
  expect(salad().disabled).toBe(false);
  fireEvent.click(salad());
  // The made-up host asks two questions of its own after the note for the cook: each is passed empty.
  press("Skip");
  press("Skip");
  press("Reply");
  await waitFor(() =>
    expect(document.querySelector(".error")?.textContent).toBe("Salad is already taken by the Birch family. Please pick something else."),
  );
  expect(calls[1].path).toBe("/api/host/practice");
  // The form has the table as it is now: the salad is the Birch family's, and cannot be picked.
  expect(salad().disabled).toBe(true);
  // Still a practice run, and the host's own plates are the host's when the table comes back.
  expect(screen.getByRole("status").textContent).toBe("Practice run. Nothing is saved, and no one else sees it.");
  press("Back to the table");
  expect([...document.querySelectorAll(".plate.mine .who")].map((who) => who.textContent)).toEqual(["Alder", "Alder"]);
});

test("view as a family lists the households that replied, then the invited ones not replied yet, and shows the card as one of them sees it", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  press("View as a family");
  expect([...document.querySelectorAll(".host-family")].map((button) => button.textContent)).toEqual([
    "Birch",
    "Rowan",
    "Cedar not replied yet",
  ]);
  press("Birch");
  expect(screen.getByRole("status").textContent).toBe("You are seeing what the Birch family sees.");
  expect(document.getElementById("thanks-line")?.textContent).toBe("We have you down. Looking forward to Harvest Supper.");
  // The host reads the household's reply as the household does.
  expect([...document.querySelectorAll(".your-reply li")].map((said) => said.textContent)).toEqual([
    "The Birch family · 2 coming",
    "Karl and Ute",
    "Bringing: Salad",
  ]);
  // That household's plate is in the ring now, and the host's are not.
  expect([...document.querySelectorAll(".plate")].map((plate) => plate.className)).toEqual(["plate host", "plate host", "plate mine"]);
  press("Back to the table");
  expect(screen.getByRole("button", { name: "Reply for a family" })).toBeTruthy();
});

const hostTools = () => screen.getByRole("group", { name: "Host tools" });

test("the card's foot is a row of the host's tools: Reply for a family, View as a family, and Practice run", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  expect(
    within(hostTools())
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual(["Reply for a family", "View as a family", "Practice run"]);
});

// The UX review of 2026-11-25, item 10: grandma phones in her reply, and the host looks in Replies.
test("Reply for a family in Replies closes the panel and opens the host's form, with the focus on its first field", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  press("Replies");
  fireEvent.click(within(screen.getByRole("region", { name: "Replies" })).getByRole("button", { name: "Reply for a family" }));
  expect(document.querySelector(".hostpanel")).toBeNull();
  expect(document.getElementById("reply-form")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Yes" }));
});

test("Reply for a family in the Host tools opens the host's form, with the focus on its first field", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  fireEvent.click(within(hostTools()).getByRole("button", { name: "Reply for a family" }));
  expect(document.getElementById("reply-form")).toBeTruthy();
  // A node in a failed toBe prints the whole page: compare, then check the answer.
  expect(document.activeElement === screen.getByRole("radio", { name: "Yes" })).toBe(true);
});

test("only Reply for a family moves the page to the form: Reply for a family not replied yet, later, leaves the page where it is", async () => {
  server({ "/api/host": [200, aHost()] });
  const scrolled = spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  const toTheForm = () => scrolled.mock.contexts.some((element) => (element as Element).id === "reply-form");
  render(<Held />);
  await loaded();
  press("Reply for a family");
  expect(toTheForm()).toBe(true);
  press("Back to the table");
  press("View as a family");
  press("Cedar not replied yet");
  await screen.findByText("The Cedar family has not replied yet. This is the form they get. Nothing you do here is saved.");
  scrolled.mockClear();
  press("Reply for the Cedar family");
  expect(document.getElementById("reply-form")).toBeTruthy();
  expect(toTheForm()).toBe(false);
  scrolled.mockRestore();
});

test("with no family invited and no reply yet, view as a family says so", async () => {
  server({ "/api/host": [200, aHost({ households: [] })] });
  render(<Held />);
  await loaded();
  press("View as a family");
  expect(screen.getByText("No family has replied or been invited yet.")).toBeTruthy();
});

// The host, 2026-10-18: "it only let me see the families who replied, it should also include who was invited".
test("an invited family not replied yet: the form it gets, as a practice run that saves nothing, and Reply for it with its name filled in", async () => {
  const cedar = { ...aHousehold("Cedar", { coming: false }) };
  const after: Host = aHost({ households: [cedar, ...aHost().households.slice(1)] });
  const calls = server({
    "/api/host": [200, aHost()],
    "/api/host/practice": [
      200,
      { reply: aReply({ household: "Cedar", coming: false, headcount: 0, names: null, dishes: [] }), table: [hostSeat] },
    ],
    "/api/host/reply": [200, { reply: cedar.reply, key: "cedar", host: after }],
  });
  const scrolled = spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  render(<Held />);
  await loaded();
  press("View as a family");
  press("Cedar not replied yet");
  // The page goes to the words that say whose form it is, with the cursor on them.
  const note = await screen.findByText("The Cedar family has not replied yet. This is the form they get. Nothing you do here is saved.");
  expect(document.activeElement).toBe(note);
  expect(scrolled.mock.contexts.includes(note)).toBe(true);
  scrolled.mockRestore();
  // The form as the family gets it: empty. A reply here is a practice one: it goes to the practice address.
  expect(screen.getByLabelText("Yes")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Cedar" } });
  press("Reply");
  await waitFor(() => expect(calls.map((call) => call.path)).toEqual(["/api/host", "/api/host/practice"]));
  press("Back to the table");
  // Reply for it: the real form, with its name in it. Saving it is a real reply.
  press("View as a family");
  press("Cedar not replied yet");
  press("Reply for the Cedar family");
  fireEvent.click(screen.getByLabelText("No"));
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Cedar");
  press("Reply");
  await waitFor(() =>
    expect(calls.at(-1)).toEqual({ path: "/api/host/reply", sent: { coming: false, household: "Cedar", stamp: "made-up-mark" } }),
  );
  expect(await screen.findByText("You are seeing what the Cedar family sees.")).toBeTruthy();
  // Now it is with the families that replied.
  press("Back to the table");
  press("View as a family");
  expect([...document.querySelectorAll(".host-family")].map((button) => button.textContent)).toEqual(["Cedar", "Birch", "Rowan"]);
});

test("in Replies, Reply for them on a family not replied yet closes the panel and opens the real form with its name: it saves", async () => {
  const cedar = aHousehold("Cedar", { coming: false });
  const after: Host = aHost({ households: [cedar, ...aHost().households.slice(1)], waiting: [] });
  const calls = server({
    "/api/host": [200, aHost()],
    "/api/host/reply": [200, { reply: cedar.reply, key: "cedar", host: after }],
  });
  render(<Held />);
  await loaded();
  press("Replies");
  press(/^Cedar/);
  press("Reply for the Cedar family");
  // The panel is closed, and the card holds the real form: no practice banner.
  expect(screen.queryByRole("region", { name: "Replies" })).toBeNull();
  expect(screen.queryByText(/Nothing you do here is saved|Practice run/)).toBeNull();
  fireEvent.click(screen.getByLabelText("No"));
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Cedar");
  press("Reply");
  await waitFor(() =>
    expect(calls.at(-1)).toEqual({ path: "/api/host/reply", sent: { coming: false, household: "Cedar", stamp: "made-up-mark" } }),
  );
  expect(await screen.findByText("You are seeing what the Cedar family sees.")).toBeTruthy();
});

test("reply for a family opens the empty form, saves through the host's own address, and shows that family's thanks", async () => {
  const maple = { ...aHousehold("Maple", { coming: false }), invited: false };
  const after: Host = aHost({ households: [...aHost().households, maple] });
  const calls = server({
    "/api/host": [200, aHost()],
    "/api/host/reply": [
      200,
      { reply: aReply({ household: "Maple", coming: false, headcount: 0, names: null, dishes: [] }), key: "maple", host: after },
    ],
  });
  render(<Held />);
  await loaded();
  press("Reply for a family");
  // The empty form: one question, and no name in it.
  expect(screen.queryByLabelText("Last name")).toBeNull();
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Maple" } });
  press("Reply");
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  expect(calls[1]).toEqual({ path: "/api/host/reply", sent: { coming: false, household: "Maple", stamp: "made-up-mark" } });
  expect(screen.getByRole("status").textContent).toBe("You are seeing what the Maple family sees.");
  press("Back to the table");
  press("View as a family");
  expect([...document.querySelectorAll(".host-family")].map((button) => button.textContent)).toEqual([
    "Birch",
    "Rowan",
    "Maple",
    "Cedar not replied yet",
  ]);
});

test("a family on view can have its reply opened in the form and kept as it is", async () => {
  server({ "/api/host": [200, aHost({ table: [{ ...hostSeat, yours: true }, seat("Birch", "Karl and Ute", [["salad", "Salad"]])] })] });
  render(<Held />);
  await loaded();
  press("View as a family");
  press("Birch");
  press("Change your reply");
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Birch");
  // Its own dish is its own: picked, and not crossed out.
  const salad = screen.getByLabelText(/Salad/) as HTMLInputElement;
  expect([salad.checked, salad.disabled]).toEqual([true, false]);
  press("Keep my reply as it is");
  expect(screen.getByRole("status").textContent).toBe("You are seeing what the Birch family sees.");
});

test("two replies that show one name: the host changes the one that was opened, and sees that one after the save", async () => {
  // A reply with no name shows "Guest"; a family is named Guest too. The first has 2 people, the second 5.
  const noName = { ...aHousehold("Guest", { coming: true }), key: "~1", invited: false };
  const named = { ...aHousehold("Guest", { coming: true }), key: "guest", invited: false };
  const five = { ...named, reply: named.reply && { ...named.reply, headcount: 5 } };
  const before = aHost({
    households: [noName, five],
    table: [{ ...hostSeat, yours: true }, seat("Guest", "Karl and Ute", [["salad", "Salad"]])],
  });
  const calls = server({ "/api/host": [200, before], "/api/host/reply": [200, { reply: five.reply, key: "guest", host: before }] });
  render(<Held />);
  await loaded();
  press("View as a family");
  fireEvent.click(screen.getAllByRole("button", { name: "Guest" })[1]);
  expect(document.querySelector(".your-reply li")?.textContent).toBe("5 coming");
  press("Change your reply");
  press("Reply");
  await waitFor(() => expect(calls.length).toBe(2));
  expect((calls[1].sent as { key?: string }).key).toBe("guest");
  // After the save the card shows the reply that was saved, not the first one with its name.
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  press("Change your reply");
  expect((screen.getByLabelText("How many people, including you?") as HTMLInputElement).value).toBe("5");
});

test("See what they see, in Replies, brings the page to the family's view, with the cursor on the words that say whose it is", async () => {
  server({ "/api/host": [200, aHost()] });
  const scrolled = spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  render(<Held />);
  await loaded();
  press("Replies");
  press(/^Birch/);
  press("See what the Birch family sees");
  const note = await screen.findByText("You are seeing what the Birch family sees.");
  expect(document.activeElement).toBe(note);
  expect(scrolled.mock.contexts.includes(note)).toBe(true);
  scrolled.mockRestore();
});

test("delete asks first, removes the reply, and leaves a family that was on view", async () => {
  const after = aHost({
    households: [aHousehold("Cedar"), aHousehold("Birch")],
    totals: { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 },
  });
  const calls = server({ "/api/host": [200, aHost()], "/api/host/delete": [200, { deleted: true, host: after }] });
  render(<Held />);
  await loaded();
  press("View as a family");
  press("Birch");
  press("Replies");
  // Delete is in the family's card: it opens with a tap on its line.
  press(/^Birch/);
  // The host says no: nothing is sent.
  window.confirm = mock(() => false);
  press("Delete the Birch reply");
  expect(calls.length).toBe(1);
  window.confirm = mock((_words?: string) => true);
  press("Delete the Birch reply");
  await waitFor(() => expect(document.querySelector(".tiles li")?.textContent).toBe("0 replied"));
  expect((window.confirm as ReturnType<typeof mock>).mock.calls[0][0]).toBe("Delete the Birch reply?");
  expect(calls[1]).toEqual({ path: "/api/host/delete", sent: { key: "birch" } });
  // The family that was on view is gone: the card is back at the table. Replies is still open, with a Reply for of its own.
  expect(within(hostTools()).getByRole("button", { name: "Reply for a family" })).toBeTruthy();
});

// The answers to a draft of the name, and to its save. A change of the draft is answered as the server does:
// with the event as the draft has it, the changes before it and the new one; the name is the draft's.
function aDraftOfTheName(name = "Autumn Feast", host = aHost()): Record<string, Answer> {
  const card = { ...anInvite().event, name };
  const record = { ...host.event, name };
  const tried: Answer = (sent) => {
    const { tried: before, change } = sent as { tried: Record<string, string>; change: Record<string, string> };
    const now = { ...host.event, ...before, ...change, name };
    return [200, { record: now, event: { ...card, name } }];
  };
  return {
    "/api/host": [200, host] as Answer,
    "/api/host/event/try": tried,
    "/api/host/event/use": [200, { host: aHost({ event: record }), event: card, calendar: anInvite().calendar }] as Answer,
  };
}
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const theBar = () => screen.queryByRole("group", { name: "Your changes" });
// The host opens the Event panel, taps Edit, and changes the name.
async function changeTheName(name = "Autumn Feast") {
  press("Event");
  press("Edit");
  press(/^Name/);
  const box = await screen.findByLabelText("Name");
  fireEvent.change(box, { target: { value: name } });
  fireEvent.blur(box);
  await waitFor(() => expect(heading()).toBe(name));
}
const posted = (calls: { path: string; sent: unknown }[], path: string) =>
  calls.filter((call) => call.path === path).map((call) => call.sent);
// A button that comes once the panel has waited for the changes on its way.
const pressSoon = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
// A server that answers a change of the draft only when the test says so.
function slowTries() {
  const served = globalThis.fetch;
  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === "/api/host/event/try") await answered;
    return served(input, init);
  }) as typeof fetch;
  return () => answer();
}

test("the draft: a change is checked by the server and shown on the card, and nothing is saved until Save changes", async () => {
  const calls = server(aDraftOfTheName());
  render(<Held />);
  await loaded();
  await changeTheName();
  expect(posted(calls, "/api/host/event/try")).toEqual([{ tried: {}, change: { name: "Autumn Feast" } }]);
  expect(posted(calls, "/api/host/event/use")).toEqual([]);
  // The panel's row shows the changed name, and says it changed; the panel says guests do not see it.
  expect(screen.getByRole("button", { name: /^Name · changed Autumn Feast/ })).toBeTruthy();
  expect(screen.getByText("Guests still see the saved version.")).toBeTruthy();
  // Done closes the panel: the bar is over the card, and the cursor is on it.
  press("Done");
  await waitFor(() => expect(theBar() !== null && document.activeElement === theBar()).toBe(true));
  expect(theBar()?.textContent).toContain("Guests still see the saved version. Save to show them this one.");
  expect(theBar()?.textContent).not.toContain("calendar");
  // The card keeps the draft in a practice run.
  press("Practice run");
  expect(heading()).toBe("Autumn Feast");
  // Save sends every change at once, and the bar goes.
  press("Save changes");
  await waitFor(() => expect(screen.getByText("Saved. Guests see these changes at their next visit.")).toBeTruthy());
  expect(posted(calls, "/api/host/event/use")).toEqual([{ changes: JSON.stringify({ name: "Autumn Feast" }) }]);
  expect(theBar()?.textContent ?? "gone").toBe("gone");
});

test("a draft with No food: the card's table says who is coming, and a practice run is of the draft's form, with no dish step", async () => {
  const host = aHost();
  const noDish = host.asked.filter((question) => !["dishes", "food_note"].includes(question.key));
  const table = [seat("Birch", "Karl and Ute", [], false, 0)];
  const tried: Answer = (sent) => {
    const { change } = sent as { change: Record<string, string> };
    return [
      200,
      { record: { ...host.event, ...change }, event: { ...anInvite().event, ...change }, asked: noDish, stamp: "no-food-mark", table },
    ];
  };
  const practiced = { reply: aReply({ household: "Zztest", dishes: [] }), table: [...table, seat("Zztest", "", [], true, 1)] };
  const calls = server({ "/api/host": [200, host], "/api/host/event/try": tried, "/api/host/practice": [200, practiced] });
  render(<Held />);
  await loaded();
  expect(screen.getByRole("heading", { name: "The dinner table so far" })).toBeTruthy();
  press("Event");
  press("Edit");
  press(/^Food/);
  fireEvent.change(await screen.findByLabelText("Food"), { target: { value: "none" } });
  await waitFor(() => expect(screen.getByRole("heading", { name: "Who's coming so far" })).toBeTruthy());
  // The host's dishes are off the card's table: the draft's table has a mark for Birch.
  expect(screen.queryByText("Roast chicken")).toBeNull();
  expect(screen.getByRole("button", { name: "The Birch family. Show who is coming." })).toBeTruthy();
  await pressSoon("Done");
  press("Practice run");
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Zztest" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("How many people, including you?"), { target: { value: "2" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("Who's coming?"), { target: { value: "Ann" } });
  press("Next");
  expect(screen.queryByText("What is your family bringing?")).toBeNull();
  // The host's own questions, left for later.
  while (!screen.queryByRole("button", { name: "Reply" })) press("Skip");
  press("Reply");
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  const sent = posted(calls, "/api/host/practice")[0] as Record<string, unknown>;
  expect([sent.stamp, sent.meal, sent.dishes]).toEqual(["no-food-mark", "none", undefined]);
  expect(screen.getByRole("heading", { name: "Who's coming so far" })).toBeTruthy();
  // A reply for a family is a real one: the real form, which asks what the family brings.
  press("Back to the table");
  press("Reply for a family");
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Rowan" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("How many people, including you?"), { target: { value: "2" } });
  press("Next");
  fireEvent.change(screen.getByLabelText("Who's coming?"), { target: { value: "Ann" } });
  press("Next");
  expect(screen.getByText("What is your family bringing?")).toBeTruthy();
});

test("Save on an invitation that is not shared yet does not say that guests see it", async () => {
  const answers = aDraftOfTheName();
  const locked = aHost({ links: { ...aHost().links, guest: "" } });
  answers["/api/host/event/use"] = [200, { host: locked, event: anInvite().event, calendar: anInvite().calendar }];
  server(answers);
  render(<Held />);
  await loaded();
  await changeTheName();
  await pressSoon("Done");
  await pressSoon("Save changes");
  await waitFor(() =>
    expect(
      screen.getByText("Saved. Guests cannot see this invitation yet. Links says what it still needs before you can share it."),
    ).toBeTruthy(),
  );
  expect(screen.queryByText(/Guests see these changes/)).toBeNull();
});

test("after Save with a new town, host mode asks for its map pictures, says how that went, and can try again", async () => {
  const answers = aDraftOfTheName();
  const wausau = { town: "5584475", town_says: "Wausau, Wisconsin" };
  const saved = aHost({ event: { ...aHost().event, ...wausau, map: "missing" } });
  answers["/api/host/event/use"] = [200, { host: saved, event: anInvite().event, calendar: anInvite().calendar }];
  let tries = 0;
  answers["/api/host/map"] = () => {
    tries += 1;
    return tries === 1
      ? [502, { error: "The map pictures could not be fetched. Try again later." }]
      : [200, { host: aHost({ event: { ...saved.event, map: "ready" } }) }];
  };
  const calls = server(answers);
  render(<Held />);
  await loaded();
  // Decatur has its pictures: nothing is said about them.
  press("Event");
  expect(document.querySelector(".event-map")).toBe(null);
  press("Event");
  await changeTheName();
  press("Done");
  await pressSoon("Save changes");
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toBe(
      "The map pictures could not be fetched. Until they are, guests' flight shows no ground pictures.",
    ),
  );
  expect(posted(calls, "/api/host/map")).toEqual([{}]);
  press("Try again");
  await waitFor(() => expect(screen.getByText("Map pictures ready.")).toBeTruthy());
  expect(posted(calls, "/api/host/map")).toHaveLength(2);
  // The Event panel says it under the place on the map.
  press("Event");
  expect(document.querySelector(".event-rows .event-map")?.textContent).toBe("Map pictures ready.");
});

test("a saved town whose pictures are missing says so in the Event panel, with a button that gets them", async () => {
  const missing = aHost({ event: { ...aHost().event, town: "5584475", town_says: "Wausau, Wisconsin", map: "missing" } });
  const calls = server({
    "/api/host": [200, missing],
    "/api/host/map": [200, { host: aHost({ event: { ...missing.event, map: "ready" } }) }],
  });
  render(<Held />);
  await loaded();
  press("Event");
  expect(document.querySelector(".event-rows .event-map p")?.textContent).toBe(
    "The map pictures are not here yet. Until they are, guests' flight shows no ground pictures.",
  );
  press("Get the map pictures");
  await waitFor(() => expect(screen.getByText("Map pictures ready.")).toBeTruthy());
  expect(posted(calls, "/api/host/map")).toEqual([{}]);
});

test("the draft: a second change is sent with the first, Keep editing opens the panel on them, and Discard leaves the event as it was", async () => {
  const answers = aDraftOfTheName();
  const calls = server(answers);
  render(<Held />);
  await loaded();
  await changeTheName();
  press(/^Where/);
  const box = await screen.findByLabelText("Where");
  fireEvent.change(box, { target: { value: "At the Birch barn." } });
  fireEvent.blur(box);
  await waitFor(() => expect(posted(calls, "/api/host/event/try")).toHaveLength(2));
  expect(posted(calls, "/api/host/event/try")[1]).toEqual({
    tried: { name: "Autumn Feast" },
    change: { place_line: "At the Birch barn." },
  });
  press("Event");
  press("Keep editing");
  // The panel opens on the draft, still editing.
  expect(screen.getByRole("button", { name: /^Name · changed Autumn Feast/ })).toBeTruthy();
  press("Event");
  press("Discard");
  expect(theBar()?.textContent ?? "gone").toBe("gone");
  expect(heading()).toBe("Harvest Supper");
  expect(posted(calls, "/api/host/event/use")).toEqual([]);
  // A new draft starts with nothing in it.
  answers["/api/host/event/try"] = aDraftOfTheName("Winter Feast")["/api/host/event/try"];
  await changeTheName("Winter Feast");
  expect(posted(calls, "/api/host/event/try").at(-1)).toEqual({ tried: {}, change: { name: "Winter Feast" } });
});

test("the draft: a refused change is said beside its box, and a refused Save keeps the draft", async () => {
  const answers = aDraftOfTheName();
  const calls = server(answers);
  render(<Held />);
  await loaded();
  await changeTheName();
  answers["/api/host/event/try"] = [400, { error: "Please type where it is, in words for a guest.", field: "place_line" }];
  press(/^Where/);
  const box = await screen.findByLabelText("Where");
  fireEvent.change(box, { target: { value: " " } });
  fireEvent.blur(box);
  expect((await screen.findByRole("alert")).textContent).toBe("Please type where it is, in words for a guest.");
  press("Event");
  answers["/api/host/event/use"] = [
    400,
    { error: "The day to reply by is after the event. Please pick the event's day or an earlier one.", field: "reply_by" },
  ];
  press("Save changes");
  await waitFor(() => expect(theBar()?.textContent).toContain("The day to reply by is after the event."));
  // Only what was taken goes: the refused box is not a change of the draft.
  expect(posted(calls, "/api/host/event/use")).toEqual([{ changes: JSON.stringify({ name: "Autumn Feast" }) }]);
  expect(heading()).toBe("Autumn Feast");
});

test("the draft: Edit alone is no change; Done, or the bar, closes the panel with no bar over the card", async () => {
  const calls = server(aDraftOfTheName());
  render(<Held />);
  await loaded();
  press("Event");
  // One button begins it all: there is no other way into the event's rows.
  expect(screen.queryByRole("button", { name: "Try changes" })).toBeNull();
  press("Edit");
  expect(screen.getByText(/Tap a row to change it\. Guests see your changes when you save them\./)).toBeTruthy();
  press("Done");
  await act(async () => {});
  expect(document.querySelector(".hostpanel")).toBeNull();
  expect(theBar()?.textContent ?? "gone").toBe("gone");
  // Done is gone with the panel, and no bar took its place: the cursor goes to the button that opened the panel.
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Event" }));
  press("Event");
  press("Edit");
  press("Event");
  await act(async () => {});
  expect(theBar()?.textContent ?? "gone").toBe("gone");
  // The panel opens as before Edit.
  press("Event");
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  expect(calls.filter((call) => call.path.startsWith("/api/host/event"))).toEqual([]);
});

test("the draft: a change put back as it is in use is no change: no bar, nothing kept, and no question before leaving", async () => {
  const answers = aDraftOfTheName();
  // The server answers with the event as the draft has it: the name that was sent.
  answers["/api/host/event/try"] = (sent) => {
    const { tried, change } = sent as { tried: Record<string, string>; change: Record<string, string> };
    const name = change.name ?? tried.name ?? aHost().event.name;
    return [200, { record: { ...aHost().event, name }, event: { ...anInvite().event, name } }];
  };
  server(answers);
  const kept = aKeeper();
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await changeTheName();
  await waitFor(() => expect(kept.held()?.tried).toEqual({ name: "Autumn Feast" }));
  const box = screen.getByLabelText("Name");
  fireEvent.change(box, { target: { value: "Harvest Supper" } });
  fireEvent.blur(box);
  await waitFor(() => expect(heading()).toBe("Harvest Supper"));
  expect(screen.queryByText("Guests still see the saved version.")).toBeNull();
  await waitFor(() => expect(kept.held()).toBeNull());
  const asked = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(asked);
  expect(asked.defaultPrevented).toBe(false);
  press("Done");
  await act(async () => {});
  expect(theBar()?.textContent ?? "gone").toBe("gone");
});

test("the draft: a change put back leaves what Save sends, while another change stays", async () => {
  const host = aHost({ event: { ...aHost().event, picture: "0a1b2c3d4e5f" } });
  const answers = aDraftOfTheName("Autumn Feast", host);
  answers["/api/host/event/try"] = (sent) => {
    const { tried, change } = sent as { tried: Record<string, string>; change: Record<string, string> };
    const name = change.name ?? tried.name ?? host.event.name;
    return [200, { record: { ...host.event, name }, event: { ...anInvite().event, name } }];
  };
  const calls = server(answers);
  const kept = aKeeper();
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await changeTheName();
  press(/^Picture/);
  await pressSoon("Use the built-in picture");
  press(/^Name/);
  const box = await screen.findByLabelText("Name");
  fireEvent.change(box, { target: { value: "Harvest Supper" } });
  fireEvent.blur(box);
  await waitFor(() => expect(heading()).toBe("Harvest Supper"));
  // The name is not kept, and not sent: the picture is.
  await waitFor(() => expect(kept.held()).toEqual({ tried: {}, picture: "built-in" }));
  press("Done");
  await pressSoon("Save changes");
  await waitFor(() => expect(posted(calls, "/api/host/event/use")).toEqual([{ changes: "{}", built_in: "true" }]));
});

test("the draft: Discard changes in the panel saves nothing, and words typed and not left are not sent when the panel closes", async () => {
  const calls = server(aDraftOfTheName());
  render(<Held />);
  await loaded();
  await changeTheName();
  press(/^Host /);
  // The cursor stays in the box, as Safari keeps it when a button is tapped.
  fireEvent.change(await screen.findByLabelText("Host"), { target: { value: "Bea Alder" } });
  press("Discard changes");
  expect(heading()).toBe("Harvest Supper");
  expect(document.activeElement?.textContent).toBe("Edit");
  press("Event");
  await act(async () => {});
  expect(posted(calls, "/api/host/event/try")).toEqual([{ tried: {}, change: { name: "Autumn Feast" } }]);
  expect(posted(calls, "/api/host/event/use")).toEqual([]);
  expect(theBar()?.textContent ?? "gone").toBe("gone");
});

test("the draft: after Discard changes, the same words typed again go into a new draft once the change on its way has its answer", async () => {
  const calls = server(aDraftOfTheName());
  render(<Held />);
  await loaded();
  await changeTheName();
  // A second change is on its way when the host discards the draft.
  const answer = slowTries();
  press(/^Where/);
  const first = await screen.findByLabelText("Where");
  fireEvent.change(first, { target: { value: "At the Birch barn." } });
  fireEvent.blur(first);
  press("Discard changes");
  // A new draft: the row opens once the change on its way has its answer.
  press("Edit");
  press(/^Name/);
  await act(async () => {});
  expect(screen.queryByLabelText("Name")).toBeNull();
  answer();
  const box = await screen.findByLabelText("Name");
  expect((box as HTMLInputElement).value).toBe("Harvest Supper");
  fireEvent.change(box, { target: { value: "Autumn Feast" } });
  fireEvent.blur(box);
  await waitFor(() => expect(posted(calls, "/api/host/event/try")).toHaveLength(3));
  expect(posted(calls, "/api/host/event/try")[2]).toEqual({ tried: {}, change: { name: "Autumn Feast" } });
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
});

test("the draft: Save waits for a change that is still on its way, and saves it too", async () => {
  const calls = server(aDraftOfTheName());
  render(<Held />);
  await loaded();
  await changeTheName();
  const answer = slowTries();
  press(/^Where/);
  fireEvent.change(await screen.findByLabelText("Where"), { target: { value: "At the Birch barn." } });
  // The host closes the panel and taps Save before the change has its answer.
  press("Event");
  press("Save changes");
  await act(async () => {});
  expect(posted(calls, "/api/host/event/use")).toEqual([]);
  answer();
  await waitFor(() =>
    expect(posted(calls, "/api/host/event/use")).toEqual([
      { changes: JSON.stringify({ name: "Autumn Feast", place_line: "At the Birch barn." }) },
    ]),
  );
});

test("the draft: an answer that comes after Discard says nothing, a refusal too", async () => {
  const answers = aDraftOfTheName();
  const calls = server(answers);
  render(<Held />);
  await loaded();
  await changeTheName();
  // A second change, which the server will refuse, is on its way when the host discards the draft.
  answers["/api/host/event/try"] = [400, { error: "Please type where it is, in words for a guest.", field: "place_line" }];
  const answer = slowTries();
  press(/^Where/);
  const box = await screen.findByLabelText("Where");
  fireEvent.change(box, { target: { value: " " } });
  fireEvent.blur(box);
  press("Discard changes");
  press("Event");
  answer();
  await waitFor(() => expect(posted(calls, "/api/host/event/try")).toHaveLength(2));
  await act(async () => {});
  expect(screen.queryByRole("alert")).toBeNull();
  expect(document.querySelector(".error")).toBeNull();
});

test("the draft: the built-in picture in place of the host's own is shown on the page, and saved with the words", async () => {
  const host = aHost({ event: { ...aHost().event, picture: "0a1b2c3d4e5f" } });
  const calls = server(aDraftOfTheName("Autumn Feast", host));
  const shown = mock((_picture: Framed | "built-in" | null) => {});
  render(<Held onTrying={shown} />);
  await loaded();
  await changeTheName();
  press(/^Picture/);
  await pressSoon("Use the built-in picture");
  expect(shown.mock.calls.at(-1)).toEqual(["built-in"]);
  expect(screen.getByRole("button", { name: /^Picture · changed The built-in picture/ })).toBeTruthy();
  press("Done");
  await pressSoon("Save changes");
  await waitFor(() => expect(posted(calls, "/api/host/event/use")).toHaveLength(1));
  expect(posted(calls, "/api/host/event/use")).toEqual([{ changes: JSON.stringify({ name: "Autumn Feast" }), built_in: "true" }]);
  await waitFor(() => expect(shown.mock.calls.at(-1)).toEqual([null]));
});

test("the draft is kept while it has changes, and forgotten by Save and by Discard", async () => {
  server(aDraftOfTheName());
  const kept = aKeeper();
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await changeTheName();
  await waitFor(() => expect(kept.held()).toEqual({ tried: { name: "Autumn Feast" }, picture: null }));
  press("Done");
  await pressSoon("Discard");
  await waitFor(() => expect(kept.held()).toBeNull());
  await changeTheName();
  await waitFor(() => expect(kept.held()?.tried).toEqual({ name: "Autumn Feast" }));
  press("Done");
  await pressSoon("Save changes");
  await waitFor(() => expect(kept.held()).toBeNull());
});

test("a kept draft comes back after a reload: checked again by the server, on the card, with its picture and its framing, and the bar says so", async () => {
  const calls = server(aDraftOfTheName());
  const framing = { phone: { x: 0.2, y: 0.5, zoom: 1.6 }, computer: { x: 0.5, y: 0.9, zoom: 1 } };
  const picture = { picture: new Blob(["a chosen picture"], { type: "image/jpeg" }), framing };
  const shown = mock((_picture: Framed | "built-in" | null) => {});
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture }).keeper} onTrying={shown} />);
  await loaded();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(posted(calls, "/api/host/event/try")).toEqual([{ tried: {}, change: { name: "Autumn Feast" } }]);
  expect(theBar()?.textContent).toContain("Your unsaved changes are back. They change: Name, Picture. Guests still see the saved version.");
  expect(shown.mock.calls.at(-1)?.[0]).toMatchObject(picture);
  press("Keep editing");
  press(/^Picture · changed A picture you chose/);
  // The editor opens framed as the host left it.
  expect(((await screen.findByRole("slider", { name: "Zoom on a phone" })) as HTMLInputElement).value).toBe("1.6");
  expect((screen.getByRole("slider", { name: "Zoom on a computer" }) as HTMLInputElement).value).toBe("1");
});

test("a kept new framing of the picture in use comes back, shows on the page, and Save sends the framing alone: no picture", async () => {
  const host = aHost({ event: { ...aHost().event, picture: "0a1b2c3d4e5f" } });
  const calls = server(aDraftOfTheName("Autumn Feast", host));
  const framing = { phone: { x: 1, y: 0.5, zoom: 1 }, computer: { x: 0.25, y: 0.4, zoom: 2 } };
  const shown = mock((_picture: Framed | "built-in" | null) => {});
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: { framing } }).keeper} onTrying={shown} />);
  await loaded();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(theBar()?.textContent).toContain("Your unsaved changes are back. They change: Name, Picture.");
  expect(shown.mock.calls.at(-1)).toEqual([{ framing }]);
  press("Keep editing");
  expect(screen.getByRole("button", { name: /^Picture · changed Your own picture, framed anew/ })).toBeTruthy();
  press("Done");
  await pressSoon("Save changes");
  await waitFor(() => expect(posted(calls, "/api/host/event/use")).toHaveLength(1));
  expect(posted(calls, "/api/host/event/use")).toEqual([
    { changes: JSON.stringify({ name: "Autumn Feast" }), framing: JSON.stringify(framing) },
  ]);
});

// A server that checks a change as the host sent it: the event in use, with the draft's changes over it.
function aServerThatTakesChanges(host = aHost()): Record<string, Answer> {
  return {
    "/api/host": [200, host],
    "/api/host/event/try": (sent) => {
      const { tried: before, change } = sent as { tried: Record<string, string>; change: Record<string, string> };
      const now = { ...host.event, ...before, ...change };
      return [200, { record: now, event: { ...anInvite().event, ...now } }];
    },
  };
}

test("a draft that came back and ended empty says nothing more of what came back: a new draft's bar does not say so", async () => {
  server(aServerThatTakesChanges());
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: null }).keeper} />);
  await loaded();
  await waitFor(() => expect(theBar()?.textContent).toContain("Your unsaved changes are back. They change: Name."));
  press("Keep editing");
  press(/^Name/);
  const box = await screen.findByLabelText("Name");
  fireEvent.change(box, { target: { value: aHost().event.name } });
  fireEvent.blur(box);
  await waitFor(() => expect(heading()).toBe(aHost().event.name));
  await pressSoon("Done");
  await aMoment();
  expect(theBar()).toBeNull();
  press("Event");
  press("Edit");
  press(/^Where/);
  const where = await screen.findByLabelText("Where");
  fireEvent.change(where, { target: { value: "At the Birch home." } });
  fireEvent.blur(where);
  await pressSoon("Done");
  await waitFor(() => expect(theBar()?.textContent).toContain("Guests still see the saved version."));
  expect(theBar()?.textContent).not.toContain("Your unsaved changes are back");
});

test("a kept change that the saved event has now too is no change: the bar names only the fields that still differ", async () => {
  const host = aHost();
  server(aServerThatTakesChanges(aHost({ event: { ...host.event, name: "Autumn Feast" } })));
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast", place_line: "At the Birch home." }, picture: null }).keeper} />);
  await loaded();
  await waitFor(() => expect(theBar()?.textContent).toContain("Your unsaved changes are back. They change: Where. Guests still see"));
});

async function setBox(label: string, value: string) {
  const box = await screen.findByLabelText(label);
  fireEvent.change(box, { target: { value } });
  fireEvent.blur(box);
}

test("a kept field that the host sets back to the saved one is named no more: Name goes from the bar, Where stays", async () => {
  server(aServerThatTakesChanges());
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast", place_line: "At the Birch home." }, picture: null }).keeper} />);
  await loaded();
  await waitFor(() => expect(theBar()?.textContent).toContain("They change: Name, Where."));
  press("Keep editing");
  press(/^Name/);
  await setBox("Name", aHost().event.name);
  await waitFor(() => expect(heading()).toBe(aHost().event.name));
  await pressSoon("Done");
  await waitFor(() => expect(theBar()?.textContent).toContain("Your unsaved changes are back. They change: Where. Guests still see"));
});

test("in one visit to the panel, the host sets Name back and changes Where again: the bar names Where only", async () => {
  server(aServerThatTakesChanges());
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast", place_line: "At the Birch home." }, picture: null }).keeper} />);
  await loaded();
  await waitFor(() => expect(theBar()?.textContent).toContain("They change: Name, Where."));
  press("Keep editing");
  press(/^Name/);
  await setBox("Name", aHost().event.name);
  await waitFor(() => expect(heading()).toBe(aHost().event.name));
  press(/^Where/);
  await setBox("Where", "At the Oak home.");
  await pressSoon("Done");
  await waitFor(() => expect(theBar()?.textContent).toContain("Your unsaved changes are back. They change: Where. Guests still see"));
});

test("the host sets back every kept field and changes another: the bar says nothing came back", async () => {
  server(aServerThatTakesChanges());
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: null }).keeper} />);
  await loaded();
  await waitFor(() => expect(theBar()?.textContent).toContain("They change: Name."));
  press("Keep editing");
  press(/^Name/);
  await setBox("Name", aHost().event.name);
  await waitFor(() => expect(heading()).toBe(aHost().event.name));
  press(/^Where/);
  await setBox("Where", "At the Oak home.");
  await pressSoon("Done");
  await waitFor(() => expect(theBar()?.textContent).toContain("Guests still see the saved version."));
  expect(theBar()?.textContent).not.toContain("Your unsaved changes are back");
});

test("while a kept draft comes back, host mode names no theme; then the draft's, never the saved one in between", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) => {
    const { tried: before, change } = sent as { tried: Record<string, string>; change: Record<string, string> };
    const theme = { ...before, ...change }.theme ?? "thanksgiving";
    return [200, { record: { ...aHost().event, theme }, event: { ...anInvite().event, theme } }];
  };
  server(answers);
  const told = mock((_theme: string) => {});
  render(<Held keeper={aKeeper({ tried: { theme: "christmas-santa" }, picture: null }).keeper} onTheme={told} />);
  await loaded();
  await waitFor(() => expect(told.mock.calls.length).toBeGreaterThan(0));
  expect(told.mock.calls.map(([theme]) => theme)).toEqual(["christmas-santa"]);
});

test("a kept draft that cannot be brought back leaves the page in the saved theme", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = [503, {}];
  server(answers);
  const told = mock((_theme: string) => {});
  render(<Held keeper={aKeeper({ tried: { theme: "christmas-santa" }, picture: null }).keeper} onTheme={told} />);
  await loaded();
  await waitFor(() => expect(screen.getByText(/Your unsaved changes could not be brought back/)).toBeTruthy());
  expect(told.mock.calls.map(([theme]) => theme)).toEqual(["thanksgiving"]);
});

test("when the host's data does not come, no draft can come back: host mode names the saved theme", async () => {
  server({ ...aDraftOfTheName(), "/api/host": [503, {}] });
  const told = mock((_theme: string) => {});
  render(<Held keeper={aKeeper({ tried: { theme: "christmas-santa" }, picture: null }).keeper} onTheme={told} />);
  await waitFor(() => expect(told.mock.calls.map(([theme]) => theme)).toEqual(["thanksgiving"]));
});

test("with no kept draft, host mode names the saved theme once it has looked", async () => {
  server(aDraftOfTheName());
  const told = mock((_theme: string) => {});
  render(<Held onTheme={told} />);
  await loaded();
  await waitFor(() => expect(told.mock.calls.map(([theme]) => theme)).toEqual(["thanksgiving"]));
});

test("a kept change that the server now refuses is left out of the draft, and its row opens with the words and why", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) =>
    (sent as { change: Record<string, string> }).change.reply_by
      ? [400, { error: "The day to reply by is after the event. Please pick the event's day or an earlier one.", field: "reply_by" }]
      : [200, { record: { ...aHost().event, name: "Autumn Feast" }, event: { ...anInvite().event, name: "Autumn Feast" } }];
  const calls = server(answers);
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast", reply_by: "2031-10-09" }, picture: null }).keeper} />);
  await loaded();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(posted(calls, "/api/host/event/try")).toEqual([
    { tried: {}, change: { name: "Autumn Feast", reply_by: "2031-10-09" } },
    { tried: {}, change: { name: "Autumn Feast" } },
  ]);
  expect(((await screen.findByLabelText("Reply by")) as HTMLInputElement).value).toBe("2031-10-09");
  expect(screen.getByRole("alert").textContent).toBe(
    "The day to reply by is after the event. Please pick the event's day or an earlier one.",
  );
});

// A keeper that counts what is written to it: what a failed restore must not do.
function aWatchedKeeper(start: Kept) {
  const kept = aKeeper(start);
  const keep = mock(kept.keeper.keep);
  const forget = mock(kept.keeper.forget);
  return { keeper: { ...kept.keeper, keep, forget }, keep, forget, held: kept.held };
}
const aMoment = () => new Promise((done) => setTimeout(done, 20));

test("a kept draft that the server cannot check stays kept, untouched, and the host is told; Edit is gone until it is settled", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = [503, {}];
  server(answers);
  const start = { tried: { name: "Autumn Feast" }, picture: null };
  const kept = aWatchedKeeper(start);
  render(<Held keeper={kept.keeper} />);
  await loaded();
  const said = await screen.findByText(/Your unsaved changes could not be brought back/);
  expect(said.textContent).toContain("They are still kept in this tab.");
  expect(said.getAttribute("role")).toBe("alert");
  press("Event");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.getByText("You can edit once your kept changes are back or discarded.")).toBeTruthy();
  await aMoment();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(kept.keep).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
});

test("while a kept draft comes back, the Event panel has no Edit: a draft begun now would be lost, or overwrite the kept one", async () => {
  server(aDraftOfTheName());
  const answer = slowTries();
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: null }).keeper} />);
  await loaded();
  press("Event");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  answer();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
});

test("Discard them forgets a kept draft that could not come back, says so, and gives Edit back", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = [503, {}];
  server(answers);
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await screen.findByText(/Your unsaved changes could not be brought back/);
  window.confirm = mock(() => false);
  press("Discard them");
  await aMoment();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(screen.getByText(/could not be brought back/)).toBeTruthy();
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.forget).toHaveBeenCalled());
  expect(kept.held()).toBeNull();
  expect(screen.getByText("Your kept changes are discarded.").getAttribute("role")).toBe("status");
  expect(screen.queryByText(/could not be brought back/)).toBeNull();
  press("Event");
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
});

test("a kept change refused, then a server that stops answering: the whole kept draft stays, the refused change too", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) =>
    (sent as { change: Record<string, string> }).change.reply_by
      ? [400, { error: "The day to reply by is after the event. Please pick the event's day or an earlier one.", field: "reply_by" }]
      : [503, {}];
  server(answers);
  const start = { tried: { name: "Autumn Feast", reply_by: "2031-10-09" }, picture: null };
  const kept = aWatchedKeeper(start);
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await screen.findByText(/Your unsaved changes could not be brought back/);
  await aMoment();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(kept.keep).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
});

test("a refusal that names no kept change is no verdict on the draft: it stays kept", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = [400, { error: "Something else.", field: "town" }];
  server(answers);
  const start = { tried: { name: "Autumn Feast" }, picture: null };
  const kept = aWatchedKeeper(start);
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await screen.findByText(/Your unsaved changes could not be brought back/);
  await aMoment();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
});

test("a kept draft that this browser cannot read just now stays kept, and the host is told", async () => {
  const calls = server(aDraftOfTheName());
  const forget = mock(async () => {});
  const keep = mock(async () => {});
  render(<Held keeper={{ keep, forget, kept: async () => "unread" as const }} />);
  await loaded();
  await screen.findByText(/Your unsaved changes could not be brought back/);
  await aMoment();
  expect(forget).not.toHaveBeenCalled();
  expect(keep).not.toHaveBeenCalled();
  expect(posted(calls, "/api/host/event/try")).toEqual([]);
});

test("when the host's data does not come, the kept draft stays kept", async () => {
  server({ ...aDraftOfTheName(), "/api/host": [503, {}] });
  const start = { tried: { name: "Autumn Feast" }, picture: null };
  const kept = aWatchedKeeper(start);
  const told = mock((_theme: string) => {});
  render(<Held keeper={kept.keeper} onTheme={told} />);
  await waitFor(() => expect(told).toHaveBeenCalled());
  await aMoment();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
});

test("a kept change the server refuses is still dropped: the kept draft becomes what came back", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) =>
    (sent as { change: Record<string, string> }).change.theme
      ? [400, { error: "Please pick one of the themes.", field: "theme" }]
      : [200, { record: { ...aHost().event, name: "Autumn Feast" }, event: { ...anInvite().event, name: "Autumn Feast" } }];
  server(answers);
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast", theme: "no-such-theme" }, picture: null });
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await waitFor(() => expect(kept.held()?.tried).toEqual({ name: "Autumn Feast" }));
});

const CONNECTION =
  "Your unsaved changes could not be brought back. They are still kept in this tab. Check your connection, then try again.";
const aPictureFile = () => new Blob(["bytes"], { type: "image/jpeg" });
// A server that takes the kept name once the test says it may.
function aServerThatComesBack(comes: { back: boolean }, name?: string): Record<string, Answer> {
  const answers = aDraftOfTheName(name);
  const tried = answers["/api/host/event/try"];
  answers["/api/host/event/try"] = (sent) => (comes.back ? (typeof tried === "function" ? tried(sent) : tried) : [503, {}]);
  return answers;
}

test("a restore that gets no answer holds the draft after the time limit, says so, and gives the saved theme", async () => {
  server(aDraftOfTheName());
  const answer = slowTries();
  const start = { tried: { name: "Autumn Feast", theme: "christmas-santa" }, picture: null };
  const kept = aWatchedKeeper(start);
  const told = mock((_theme: string) => {});
  render(<Held keeper={kept.keeper} onTheme={told} patience={30} />);
  await loaded();
  expect(told).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(CONNECTION));
  expect(told.mock.calls.map(([theme]) => theme)).toEqual(["thanksgiving"]);
  expect(screen.getByRole("button", { name: "Discard them" })).toBeTruthy();
  answer();
  await aMoment();
  expect(heading()).toBe("Harvest Supper");
  expect(screen.getByRole("alert").textContent).toBe(CONNECTION);
  expect(kept.keep).not.toHaveBeenCalled();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
});

test("an answer that comes after the time limit changes nothing on a page that moved on: the draft stays discarded", async () => {
  server(aDraftOfTheName());
  const answer = slowTries();
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} patience={30} />);
  await loaded();
  await screen.findByRole("button", { name: "Discard them" });
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.held()).toBeNull());
  answer();
  await aMoment();
  expect(heading()).toBe("Harvest Supper");
  expect(screen.queryByRole("group", { name: "Your changes" })).toBeNull();
  expect(kept.held()).toBeNull();
});

test("the time limit is for the restore: a restore that answers in time is not held later", async () => {
  server(aDraftOfTheName());
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: null }).keeper} patience={30} />);
  await loaded();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  await new Promise((done) => setTimeout(done, 60));
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
  expect(heading()).toBe("Autumn Feast");
});

test("Try again brings a held draft back in place, with no reload", async () => {
  const comes = { back: false };
  const again = spyOn(window.location, "reload").mockImplementation(() => {});
  server(aServerThatComesBack(comes));
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: null }).keeper} />);
  await loaded();
  await screen.findByRole("button", { name: "Try again" });
  press("Try again");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(CONNECTION));
  comes.back = true;
  press("Try again");
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(screen.getByRole("group", { name: "Your changes" }).textContent).toContain("Your unsaved changes are back.");
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("group", { name: "Your changes" })));
  expect(again).not.toHaveBeenCalled();
  again.mockRestore();
});

test("Try again brings back a kept draft that no longer changes anything: no bar, and the cursor goes to Event", async () => {
  const saved = aHost().event.name;
  const comes = { back: false };
  server(aServerThatComesBack(comes, saved));
  render(<Held keeper={aKeeper({ tried: { name: saved }, picture: null }).keeper} />);
  await loaded();
  await screen.findByRole("button", { name: "Try again" });
  comes.back = true;
  press("Try again");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Event"));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Event" }));
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
  expect(theBar()).toBeNull();
});

test("a kept draft held by the family row names that row as the Event panel does, under every gathering", async () => {
  const refused = "That name is too long.";
  for (const [gathering, row] of [
    ["families", "Host's family name"],
    ["friends", "Your name at the table"],
    ["one", "Your name at the table"],
  ] as const) {
    const answers = aDraftOfTheName("Autumn Feast", aHost({ event: { ...aHost().event, gathering } }));
    answers["/api/host/event/try"] = [400, { error: refused, field: "host_household" }];
    server(answers);
    render(<Held gathering={gathering} keeper={aKeeper({ tried: { host_household: "Alder" }, picture: null }).keeper} />);
    await loaded();
    const said = await screen.findByText(/could not be brought back/);
    expect([gathering, said.textContent?.includes(`${row}: ${refused} Tap Event, then Edit`)]).toEqual([gathering, true]);
    cleanup();
  }
});

test("a server's words are said when it refuses, and the connection is not blamed; the host can change that field, and the kept draft then comes back", async () => {
  const past = "That day is past: the link would open nothing, for you too. Please pick today or a later day.";
  let fixed = false;
  const whole = { record: { ...aHost().event, name: "Autumn Feast" }, event: { ...anInvite().event, name: "Autumn Feast" } };
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) => {
    const { change } = sent as { change: Record<string, string> };
    if (change.last_day) return [200, { record: { ...aHost().event, last_day: change.last_day }, event: anInvite().event }];
    return fixed ? [200, whole] : [400, { error: past, field: "last_day" }];
  };
  answers["/api/host/event/use"] = () => {
    fixed = true;
    return [200, { host: aHost(), event: anInvite().event, calendar: anInvite().calendar }];
  };
  server(answers);
  const start = { tried: { name: "Autumn Feast" }, picture: null };
  const kept = aWatchedKeeper(start);
  render(<Held keeper={kept.keeper} />);
  await loaded();
  const said = await screen.findByText(/could not be brought back/);
  expect(said.textContent).toContain(`Last day of the invitation: ${past}`);
  expect(said.textContent).toContain("discard");
  expect(said.textContent).not.toContain("connection");
  press("Event");
  press("Edit");
  press(/^Last day of the invitation/);
  const box = await screen.findByLabelText("Last day of the invitation");
  fireEvent.change(box, { target: { value: "2031-12-01" } });
  fireEvent.blur(box);
  await pressSoon("Done");
  // While the host fixes the cause, what is kept is the kept draft, whole.
  await screen.findByRole("group", { name: "Your changes" });
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(kept.keep).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
  fireEvent.click(within(screen.getByRole("group", { name: "Your changes" })).getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  // What was saved, and what was not. The bar names what the kept draft changes, so a fix it overrides shows.
  expect(screen.getByRole("group", { name: "Your changes" }).textContent).toContain("Your unsaved changes are back. They change: Name.");
  expect(screen.getByText("Your fix is saved. Guests see it at their next visit. Your kept changes are not saved.")).toBeTruthy();
  expect(screen.queryByText(/^Saved\./)).toBeNull();
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
});

test("a refusal of a stale tab says the server's own words, and no Edit opens: the fault is no field", async () => {
  const stale =
    "This tab was showing Christmas, but another tab opened a different invitation. Nothing was saved. Tap Your invitations and choose Christmas again.";
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = [409, { error: stale }];
  server(answers);
  const start = { tried: { name: "Autumn Feast" }, picture: null };
  const kept = aWatchedKeeper(start);
  render(<Held keeper={kept.keeper} />);
  await loaded();
  const said = await screen.findByText(/could not be brought back/);
  expect(said.textContent).toContain(stale);
  expect(said.textContent).not.toContain("connection");
  press("Event");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  await aMoment();
  expect(kept.held()).toEqual(start);
});

test("a kept change refused while the Event panel is open: its row opens there, with the words and why", async () => {
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) =>
    (sent as { change: Record<string, string> }).change.reply_by
      ? [400, { error: "The day to reply by is after the event.", field: "reply_by" }]
      : [200, { record: { ...aHost().event, name: "Autumn Feast" }, event: { ...anInvite().event, name: "Autumn Feast" } }];
  server(answers);
  const answer = slowTries();
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast", reply_by: "2031-10-09" }, picture: null }).keeper} />);
  await loaded();
  press("Event");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  answer();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(((await screen.findByLabelText("Reply by")) as HTMLInputElement).value).toBe("2031-10-09");
  expect(screen.getByRole("alert").textContent).toBe("The day to reply by is after the event.");
  expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
});

test("a kept picture that cannot be decoded holds the draft: nothing is forgotten, and Try again brings it back", async () => {
  server(aDraftOfTheName());
  const file = aPictureFile();
  const start = { tried: {}, picture: { picture: file, framing: IN_THE_MIDDLE } };
  const kept = aWatchedKeeper(start);
  let decodes = false;
  const tools = { read: async () => (decodes ? reading.read() : Promise.reject(new Error("no memory"))) };
  render(<Held keeper={kept.keeper} tools={tools as typeof reading} />);
  await loaded();
  const said = await screen.findByText(/could not be brought back/);
  expect(said.textContent).toContain("Your picture could not be read");
  await aMoment();
  expect(kept.forget).not.toHaveBeenCalled();
  expect(kept.keep).not.toHaveBeenCalled();
  expect(kept.held()).toEqual(start);
  decodes = true;
  press("Try again");
  await screen.findByText(/Your unsaved changes are back/);
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
});

test("a kept picture that can never be decoded has a way out: Discard them", async () => {
  server(aDraftOfTheName());
  const kept = aWatchedKeeper({ tried: {}, picture: { picture: aPictureFile(), framing: IN_THE_MIDDLE } });
  render(<Held keeper={kept.keeper} tools={{ read: () => Promise.reject(new Error("broken")) }} />);
  await loaded();
  await screen.findByText(/Your picture could not be read/);
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.held()).toBeNull());
  press("Event");
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
});

test("when the host's data does not come and a draft is kept, the page says both, and Try again brings them", async () => {
  const answers = aDraftOfTheName();
  server({ ...answers, "/api/host": [503, {}] });
  const start = { tried: { name: "Autumn Feast" }, picture: null };
  render(<Held keeper={aKeeper(start).keeper} />);
  const said = await screen.findByText(/could not be brought back/);
  expect(said.textContent).toContain("Host mode did not load.");
  expect(screen.getByRole("button", { name: "Discard them" })).toBeTruthy();
  server(answers);
  press("Try again");
  await loaded();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
});

test("when the host's data does not come and nothing is kept, the page offers Try again and no discard", async () => {
  server({ "/api/host": [503, {}] });
  render(<Held />);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Host mode did not load. Open the host link again."));
  expect(screen.queryByRole("button", { name: "Discard them" })).toBeNull();
  server({ "/api/host": [200, aHost()] });
  press("Try again");
  await loaded();
});

const TAKING_LONG = "Host mode is taking long to load. This page keeps waiting. You can also try again.";
// Each read of the host's data waits until the test answers it, by its number.
function slowHostReads() {
  const served = globalThis.fetch;
  const answers: Array<() => void> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === "/api/host") await new Promise<void>((done) => answers.push(done));
    return served(input, init);
  }) as typeof fetch;
  return answers;
}
const notAsked = (calls: Array<{ path: string }>, path: string) => expect(calls.map((call) => call.path)).not.toContain(path);

test("a slow load with no draft: the page says it keeps waiting, says no fault, and the late answer loads it", async () => {
  server({ "/api/host": [200, aHost()] });
  const answers = slowHostReads();
  render(<Held patience={30} />);
  expect((await screen.findByRole("status")).textContent).toBe(TAKING_LONG);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("button", { name: "Discard them" })).toBeNull();
  answers[0]();
  await loaded();
  expect(screen.queryByRole("group", { name: "Loading host mode" })).toBeNull();
});

test("Try again during a slow load does not throw away the first read's late answer", async () => {
  const calls = server({ "/api/host": [200, aHost()] });
  const answers = slowHostReads();
  render(<Held patience={30} />);
  await screen.findByRole("status");
  press("Try again");
  await screen.findByText("Trying again…");
  await waitFor(() => expect(answers.length).toBe(2));
  answers[0]();
  await loaded();
  answers[1]();
  await aMoment();
  expect(screen.getByText("Host mode")).toBeTruthy();
  expect(calls.filter((call) => call.path === "/api/host").length).toBe(2);
});

test("Try again's read fails while the first read is still on its way: the page keeps waiting and blames nothing, and the first answer loads it", async () => {
  let served = 0;
  // Try again's read is answered first, and fails; the first read is answered after it.
  server({ "/api/host": () => (++served === 1 ? [503, {}] : [200, aHost()]) });
  const answers = slowHostReads();
  render(<Held patience={30} />);
  await screen.findByRole("status");
  press("Try again");
  await waitFor(() => expect(answers.length).toBe(2));
  answers[1]();
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe(TAKING_LONG));
  await aMoment();
  expect(screen.queryByRole("alert")).toBeNull();
  answers[0]();
  await loaded();
  expect(screen.queryByText(/did not load/)).toBeNull();
});

test("a slow load with a kept draft: the page says it is kept, blames nothing, and the late answer brings it back", async () => {
  server(aDraftOfTheName());
  const answers = slowHostReads();
  render(<Held keeper={aKeeper({ tried: { name: "Autumn Feast" }, picture: null }).keeper} patience={30} />);
  const said = await screen.findByRole("status");
  expect(said.textContent).toBe(`Your unsaved changes are still kept in this tab. ${TAKING_LONG}`);
  answers[0]();
  await loaded();
  await waitFor(() => expect(heading()).toBe("Autumn Feast"));
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
});

test("Discard them during a slow load: the late answer of the host's data brings nothing back", async () => {
  const calls = server(aDraftOfTheName());
  const answers = slowHostReads();
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} patience={30} />);
  await screen.findByRole("button", { name: "Discard them" });
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.held()).toBeNull());
  answers[0]();
  await loaded();
  await aMoment();
  expect(heading()).toBe("Harvest Supper");
  notAsked(calls, "/api/host/event/try");
  expect(screen.queryByRole("group", { name: "Your changes" })).toBeNull();
  expect(kept.keep).not.toHaveBeenCalled();
});

test("Discard them with no host data: the page says so, the cursor goes there, and Try again asks for the host's data", async () => {
  const answers = aDraftOfTheName();
  server({ ...answers, "/api/host": [503, {}] });
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} />);
  await screen.findByRole("button", { name: "Discard them" });
  window.confirm = mock(() => true);
  press("Discard them");
  const line = await screen.findByText("Your kept changes are discarded.");
  expect(line.getAttribute("role")).toBe("status");
  expect(document.activeElement).toBe(line);
  expect(screen.queryByRole("button", { name: "Discard them" })).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe("Host mode did not load. Open the host link again.");
  await waitFor(() => expect(kept.held()).toBeNull());
  const calls = server(answers);
  press("Try again");
  await loaded();
  await aMoment();
  expect(calls.map((call) => call.path)).toEqual(["/api/host"]);
  expect(heading()).toBe("Harvest Supper");
  expect(document.activeElement).toBe(screen.getByText("Your kept changes are discarded."));
});

test("Discard them during a slow load: the late answer loads host mode with no draft, and no note says it is still kept", async () => {
  const answers = aDraftOfTheName();
  const calls = server(answers);
  const reads = slowHostReads();
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} patience={30} />);
  await screen.findByRole("button", { name: "Discard them" });
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.held()).toBeNull());
  expect(screen.queryByText(/still kept/)).toBeNull();
  reads[0]();
  await loaded();
  await aMoment();
  expect(calls.map((call) => call.path)).toEqual(["/api/host"]);
  expect(heading()).toBe("Harvest Supper");
  expect(screen.queryByText(/still kept/)).toBeNull();
  expect(screen.queryByRole("group", { name: "Your changes" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByText("Your kept changes are discarded."));
  expect(kept.held()).toBeNull();
});

test("Try again that loads host mode: the page says so, and the cursor goes there", async () => {
  server({ "/api/host": [503, {}] });
  render(<Held />);
  await screen.findByRole("button", { name: "Try again" });
  server({ "/api/host": [200, aHost()] });
  press("Try again");
  await loaded();
  await aMoment();
  expect(document.activeElement).toBe(screen.getByText("Host mode loaded."));
});

test("a first load that needs no Try again says nothing more", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  await aMoment();
  expect(screen.queryByText("Host mode loaded.")).toBeNull();
});

test("Discard them during Try again ends that attempt for good: no answer brings the draft back, and no time limit speaks", async () => {
  const answers = aDraftOfTheName();
  server({ ...answers, "/api/host/event/try": [503, {}] });
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} patience={60} />);
  await screen.findByRole("button", { name: "Discard them" });
  server(answers);
  const answer = slowTries();
  press("Try again");
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.held()).toBeNull());
  await new Promise((done) => setTimeout(done, 120));
  expect(screen.queryByRole("group", { name: "Your kept changes" })).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  answer();
  await aMoment();
  expect(heading()).toBe("Harvest Supper");
  expect(screen.queryByRole("group", { name: "Your changes" })).toBeNull();
  expect(kept.held()).toBeNull();
  expect(kept.keep).not.toHaveBeenCalled();
  expect(screen.getByText("Your kept changes are discarded.")).toBeTruthy();
});

test("Discard them after the Save of a fix ends that attempt too: the fix stays saved, and the draft does not come back", async () => {
  const past = "That day is past.";
  let fixed = false;
  const whole = { record: { ...aHost().event, name: "Autumn Feast" }, event: { ...anInvite().event, name: "Autumn Feast" } };
  const answers = aDraftOfTheName();
  answers["/api/host/event/try"] = (sent) => {
    const { change } = sent as { change: Record<string, string> };
    if (change.last_day) return [200, { record: { ...aHost().event, last_day: change.last_day }, event: anInvite().event }];
    return fixed ? [200, whole] : [400, { error: past, field: "last_day" }];
  };
  answers["/api/host/event/use"] = () => {
    fixed = true;
    return [200, { host: aHost(), event: anInvite().event, calendar: anInvite().calendar }];
  };
  server(answers);
  const kept = aWatchedKeeper({ tried: { name: "Autumn Feast" }, picture: null });
  render(<Held keeper={kept.keeper} />);
  await loaded();
  await screen.findByText(/could not be brought back/);
  press("Event");
  press("Edit");
  press(/^Last day of the invitation/);
  const box = await screen.findByLabelText("Last day of the invitation");
  fireEvent.change(box, { target: { value: "2031-12-01" } });
  fireEvent.blur(box);
  await pressSoon("Done");
  await screen.findByRole("group", { name: "Your changes" });
  const answer = slowTries();
  fireEvent.click(within(screen.getByRole("group", { name: "Your changes" })).getByRole("button", { name: "Save changes" }));
  await screen.findByText("Trying again…");
  window.confirm = mock(() => true);
  press("Discard them");
  await waitFor(() => expect(kept.held()).toBeNull());
  answer();
  await aMoment();
  expect(heading()).toBe("Harvest Supper");
  expect(screen.queryByRole("group", { name: "Your changes" })).toBeNull();
  expect(kept.held()).toBeNull();
});

test("a reload or a closed tab asks first while the draft has changes, and not after Save", async () => {
  server(aDraftOfTheName());
  render(<Held />);
  await loaded();
  const leaving = () => {
    const asked = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(asked);
    return asked.defaultPrevented;
  };
  expect(leaving()).toBe(false);
  await changeTheName();
  expect(leaving()).toBe(true);
  press("Done");
  await pressSoon("Save changes");
  await waitFor(() => expect(theBar()?.textContent ?? "gone").toBe("gone"));
  expect(leaving()).toBe(false);
});

// The host, 2026-10-23: the host's reply never replaces a household's by its name.
test("Reply for a family with a last name that has a reply asks; View their reply shows that household as it is now", async () => {
  const taken = { household: "Birch", names: "Karl and Ute", host: "Ann Alder", key: "birch" };
  const calls = server({
    "/api/host": [200, aHost()],
    "/api/host/reply": [409, { error: "The Birch family has a reply already.", field: "household", taken }],
  });
  render(<Held />);
  await loaded();
  press("Reply for a family");
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Birch" } });
  press("Reply");
  expect(await screen.findByText("The Birch family (Karl and Ute) has a reply already. Is this that family?")).toBeTruthy();
  press("View their reply");
  expect(await screen.findByText("You are seeing what the Birch family sees.")).toBeTruthy();
  // The host's view is asked for again: the household may have replied a moment ago.
  expect(calls.map((call) => call.path)).toEqual(["/api/host", "/api/host/reply", "/api/host"]);
});

test("for one person, host mode names your guest, never a family", async () => {
  const event = { ...aHost().event, gathering: "one" as const };
  server({ "/api/host": [200, aHost({ event })] });
  render(<Held gathering="one" />);
  await loaded();
  expect(screen.getByRole("button", { name: "Reply for your guest" })).toBeTruthy();
  press("View as your guest");
  press("Birch");
  expect(screen.getByRole("status").textContent).toBe("You are seeing what Birch sees.");
  press("Back to the table");
  press("View as your guest");
  press("Cedar not replied yet");
  expect(await screen.findByText("Cedar has not replied yet. This is the form they get. Nothing you do here is saved.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reply for Cedar" })).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Yes"));
  expect(screen.getByLabelText("Your name")).toBeTruthy();
});

test("a draft for one person: the card shows a table for two, and a practice run is of the draft's form, sent with its gathering", async () => {
  const host = aHost();
  const one = host.asked.filter((question) => !["headcount", "names"].includes(question.key));
  const table = [{ ...hostSeat, yours: true }];
  const tried: Answer = (sent) => {
    const { change } = sent as { change: Record<string, string> };
    return [200, { record: { ...host.event, ...change }, event: { ...anInvite().event, ...change }, asked: one, stamp: "one-mark", table }];
  };
  const practiced = {
    reply: aReply({ household: "Rowan", headcount: 1, names: null }),
    table: [...table, seat("Rowan", "", [["salad", "Salad"]], true, 0)],
  };
  const calls = server({ "/api/host": [200, host], "/api/host/event/try": tried, "/api/host/practice": [200, practiced] });
  render(<Held />);
  await loaded();
  press("Event");
  press("Edit");
  press(/^Who's invited/);
  fireEvent.change(await screen.findByLabelText("Who's invited"), { target: { value: "one" } });
  await waitFor(() => expect(screen.getByRole("heading", { name: "Just the two of us" })).toBeTruthy());
  expect(screen.getByRole("button", { name: "Reply for your guest" })).toBeTruthy();
  await pressSoon("Done");
  press("Practice run");
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Rowan" } });
  press("Next");
  expect(screen.queryByLabelText("How many people, including you?")).toBeNull();
  expect(screen.getByText("What are you bringing?")).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/Salad/));
  while (!screen.queryByRole("button", { name: "Reply" })) press("Skip");
  press("Reply");
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  const sent = posted(calls, "/api/host/practice")[0] as Record<string, unknown>;
  expect([sent.stamp, sent.gathering, sent.meal, sent.headcount]).toEqual(["one-mark", "one", "dinner", undefined]);
});

// --- the host's Standing: where the invitation stands, and one next step ---

const strip = () => screen.queryByRole("region", { name: "Where you stand" });
const standingAs = (standing: Host["standing"], change: Partial<Host> = {}) => aHost({ standing, ...change });

test("the strip says where the invitation stands while no panel is open; a panel takes its place, and it comes back", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  expect(within(strip() as HTMLElement).getByRole("status").textContent).toBe(
    "Replies are open. 97 days left to reply.2 replied · 1 coming · 2 people · 1 still to reply",
  );
  // The strip is under the bar and over the card's lines.
  const bar = document.querySelector(".hostbar") as HTMLElement;
  expect(bar.compareDocumentPosition(strip() as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  press("Menu");
  expect(strip()).toBeNull();
  press("Menu");
  expect(strip()).not.toBeNull();
});

test("the next step opens its panel in the strip's place, and the cursor goes to that panel's button on the bar", async () => {
  server({ "/api/host": [200, aHost()] });
  render(<Held />);
  await loaded();
  press("See replies");
  expect(screen.getByRole("region", { name: "Replies" })).toBeTruthy();
  expect(strip()).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Replies", expanded: true }));
});

test("before the first reply the step is Send it, which opens Links", async () => {
  const none = { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 };
  server({ "/api/host": [200, aHost({ totals: none, households: [], waiting: [] })] });
  render(<Held />);
  await loaded();
  press("Send it");
  expect(screen.getByRole("region", { name: "Links" })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Links", expanded: true }));
});

test("an unfinished invitation's Finish it opens Event in edit, at the first missing row, with the cursor in its box", async () => {
  server({ "/api/host": [200, standingAs({ stage: "unfinished", missing: ["name", "dates"], reply_by_in: 7, starts_in: 14 })] });
  render(<Held />);
  await loaded();
  expect(within(strip() as HTMLElement).getByRole("status").textContent).toBe("Not ready yet. Give it a name and a date.");
  press("Finish it");
  expect(screen.getByRole("region", { name: "Event" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Name")));
});

test("with only the dates missing, Finish it opens the When row", async () => {
  server({ "/api/host": [200, standingAs({ stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 })] });
  render(<Held />);
  await loaded();
  press("Finish it");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Day")));
  expect(screen.queryByLabelText("Name")).toBeNull();
});

// A new invitation starts with dates the host did not pick: they are in the Day box, and a Done that changes nothing
// keeps nothing. The When row says so, and keeps them with one tap.
test("with only the dates missing, the host can keep the dates there, and the strip moves on", async () => {
  const notSet = standingAs(
    { stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 },
    { links: { ...aHost().links, dates_set: false } },
  );
  const calls = server({ "/api/host": [200, notSet], "/api/host/dates": [200, { host: aHost() }] });
  render(<Held />);
  await loaded();
  press("Finish it");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Day")));
  expect(screen.getByText(/^No date is set yet, so guests cannot open the invitation\./)).toBeTruthy();
  press("Use these dates");
  // Said under the Day box, where the host is looking, not in the line over the rows. The cursor goes to it from the
  // button that went: it comes into view, and a screen reader reads it.
  await waitFor(() => expect(document.activeElement?.textContent).toBe("These dates are kept."));
  expect(within(screen.getByRole("group", { name: "When" })).getByText("These dates are kept.")).toBe(
    document.activeElement as HTMLElement,
  );
  expect(screen.queryByText(/^No date is set yet/)).toBeNull();
  expect(calls.map((call) => call.path)).toContain("/api/host/dates");
  expect(screen.queryByRole("button", { name: "Use these dates" })).toBeNull();
  press("Done");
  await waitFor(() => expect(strip()).not.toBeNull());
  expect(within(strip() as HTMLElement).getByRole("status").textContent).toMatch(/^Replies are open\./);
});

// "These dates are kept." answers the tap, as the days that moved with a new day answer that change: both go with the
// row. A later visit to When has no tap behind it.
test("the words that the dates are kept go when the host leaves the When row, and do not come back with it", async () => {
  const notSet = standingAs(
    { stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 },
    { links: { ...aHost().links, dates_set: false } },
  );
  server({ "/api/host": [200, notSet], "/api/host/dates": [200, { host: aHost() }] });
  render(<Held />);
  await loaded();
  press("Finish it");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Day")));
  press("Use these dates");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("These dates are kept."));
  press(/^Name/);
  await screen.findByLabelText("Name");
  press(/^When/);
  await screen.findByLabelText("Day");
  expect(screen.queryAllByText("These dates are kept.").length).toBe(0);
});

// "Use these dates" keeps the dates in use. Once the host changes a When box, those are not the dates in the boxes:
// the offer goes, and Save changes is the one way. It comes back when the boxes hold the dates in use again.
test("with only the dates missing, a host who changes the day is not offered the dates in use", async () => {
  const notSet = standingAs(
    { stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 },
    { links: { ...aHost().links, dates_set: false } },
  );
  server({ "/api/host": [200, notSet], [TRY]: [400, { error: "Not now.", field: "time_zone" }] });
  render(<Held />);
  await loaded();
  press("Finish it");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Day")));
  for (const [box, changed] of [
    ["Day", "2031-10-06"],
    ["Time", "19:00"],
  ]) {
    fireEvent.change(screen.getByLabelText(box), { target: { value: changed } });
    expect(screen.queryByRole("button", { name: "Use these dates" })).toBeNull();
    expect(screen.queryByText(/^No date is set yet/)).toBeNull();
    fireEvent.change(screen.getByLabelText(box), { target: { value: aHost().event[box === "Day" ? "day" : "time"] } });
    expect(screen.getByRole("button", { name: "Use these dates" })).toBeTruthy();
  }
  fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "America/Denver" } });
  expect(screen.queryByRole("button", { name: "Use these dates" })).toBeNull();
});

// Once the host leaves the Day box, the new day is in the draft and no longer only typed. The draft is not the dates in
// use: the offer stays away, and Save changes keeps the new day.
test("with only the dates missing, a new day in the draft is not offered as the dates in use, and Save changes keeps it", async () => {
  const notSet = standingAs(
    { stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 },
    { links: { ...aHost().links, dates_set: false } },
  );
  const tried: Answer = (sent) => {
    const { tried: before, change } = sent as { tried: Record<string, string>; change: Record<string, string> };
    return [200, { record: { ...notSet.event, ...before, ...change }, event: anInvite().event }];
  };
  const calls = server({
    "/api/host": [200, notSet],
    [TRY]: tried,
    "/api/host/event/use": [200, { host: aHost(), event: anInvite().event, calendar: anInvite().calendar }],
  });
  render(<Held />);
  await loaded();
  press("Finish it");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Day")));
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2031-10-06" } });
  fireEvent.blur(screen.getByLabelText("Day"));
  await screen.findByText("Changed.");
  // Counted, not `toBeNull`: a node that fails `toBeNull` prints the whole page.
  expect(screen.queryAllByRole("button", { name: "Use these dates" }).length).toBe(0);
  expect(screen.queryAllByText(/^No date is set yet/).length).toBe(0);
  await pressSoon("Done");
  await pressSoon("Save changes");
  await waitFor(() => expect(posted(calls, "/api/host/event/use")).toHaveLength(1));
  const [saved] = posted(calls, "/api/host/event/use") as { changes: string }[];
  expect(JSON.parse(saved.changes).day).toBe("2031-10-06");
  expect(calls.map((call) => call.path)).not.toContain("/api/host/dates");
});

test("dates the server will not keep say why under the Day box, and the strip still asks for them", async () => {
  const notSet = standingAs(
    { stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 },
    { links: { ...aHost().links, dates_set: false } },
  );
  server({ "/api/host": [200, notSet], "/api/host/dates": [400, { error: "Reply by must be on or before the day.", field: "reply_by" }] });
  render(<Held />);
  await loaded();
  press("Finish it");
  press("Use these dates");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Reply by must be on or before the day."));
  expect(screen.getByRole("button", { name: "Use these dates" })).toBeTruthy();
});

test("Finish it opens its row once: closed with no change, the Event panel from the bar, and its Edit, open at no row", async () => {
  server({ "/api/host": [200, standingAs({ stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 })] });
  render(<Held />);
  await loaded();
  press("Finish it");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Day")));
  press("Done");
  await waitFor(() => expect(strip()).not.toBeNull());
  press("Event");
  expect(screen.getByRole("region", { name: "Event" })).toBeTruthy();
  expect(screen.queryByLabelText("Day")).toBeNull();
  press("Edit");
  expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  expect(screen.queryByLabelText("Day")).toBeNull();
});

test("while a kept draft is still being read back, Finish it opens Event with no new draft, which would take its place", async () => {
  const reading = { ...aKeeper().keeper, kept: () => new Promise<null>(() => {}) };
  server({ "/api/host": [200, standingAs({ stage: "unfinished", missing: ["dates"], reply_by_in: 7, starts_in: 14 })] });
  render(<Held keeper={reading} />);
  await loaded();
  press("Finish it");
  expect(screen.getByRole("region", { name: "Event" })).toBeTruthy();
  expect(screen.queryByLabelText("Day")).toBeNull();
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Event", expanded: true }));
});

test("after the party the strip has no step; a practice run and an unsaved change each hide it, with their own next step", async () => {
  server({
    ...aDraftOfTheName(),
    "/api/host": [200, standingAs({ stage: "after_party", missing: [], reply_by_in: null, starts_in: null })],
  });
  render(<Held />);
  await loaded();
  expect(within(strip() as HTMLElement).getByRole("status").textContent).toBe("Harvest Supper is over. 2 people came.");
  expect(within(strip() as HTMLElement).queryByRole("button")).toBeNull();
  press("Practice run");
  expect(strip()).toBeNull();
  press("Back to the table");
  expect(strip()).not.toBeNull();
  await changeTheName();
  press("Done");
  await waitFor(() => expect(theBar()).not.toBeNull());
  expect(strip()).toBeNull();
});

import { afterEach, expect, mock, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import type { EventChange, EventRecord } from "../api/client";
import { aHost } from "../made-up";
import { IN_THE_MIDDLE } from "../picture";
import { THEMES } from "../themes";
import { type DraftAnswer, type DraftPicture, EventPanel } from "./EventPanel";

afterEach(cleanup);

const host = aHost();
// What the server answers a change of the draft with: the event as the draft has it.
const taken = (event: EventRecord = host.event): DraftAnswer => ({ record: event });
const withChange = (change: Partial<EventRecord>) => ({ ...host.event, ...change });
// Each row: its name, and what the event holds.
const rows = () =>
  [...document.querySelectorAll(".event-rows > li")].map((row) => {
    const name = row.querySelector(".menu-label")?.textContent ?? "";
    return [name, row.querySelector(".question-words")?.textContent?.slice(name.length).trim()];
  });
// A row with Edit on: a button that says the row's name and then what the event holds.
const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name} `) });
const isOpen = (name: string) => row(name).getAttribute("aria-expanded") === "true";
// The host taps a row, and it opens: after the changes of the row that was open, however long they take.
const open = async (name: string) => {
  fireEvent.click(row(name));
  await waitFor(() => expect(isOpen(name)).toBe(true));
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } });
const edited = () => screen.queryAllByRole("button", { name: "Done" }).length === 1;
// Done closes the panel: after the changes that were on their way, however long they take. The bar's "Event"
// opens it again, on the draft.
const closed = () => screen.queryAllByRole("button", { name: "Event" }).length === 1;
const doneAndClosed = async () => {
  press("Done");
  await waitFor(() => expect(closed()).toBe(true));
};
// The host types in a box and then leaves it.
const fill = (label: string, value: string) => {
  type(label, value);
  fireEvent.blur(box(label));
};
// Why a box's last change was refused, as the panel says it under that box. (Two elements are never compared
// whole, and an element is never expected to be null: a comparison that fails prints it, and that takes longer
// than a test may run.)
const wrongAt = (field: string) => document.getElementById(`event-${field}-wrong`)?.textContent;
// The line under the head that says a change went into the draft: the one status line that is not about the day.
const saidChanged = () => document.querySelector(".menu-hint [role=status]")?.textContent;
// A server that keeps the draft: it answers each change with the event as the draft has it after it.
function aServer(refuse: (sent: EventChange) => DraftAnswer | undefined = () => undefined, start: EventRecord = host.event) {
  let now = start;
  const sent: EventChange[] = [];
  const change = mock(async (what: EventChange): Promise<DraftAnswer> => {
    sent.push(what);
    const no = refuse(what);
    if (no) return no;
    // The panel sends what a box holds; the server says which words it took.
    now = { ...now, ...what } as EventRecord;
    return taken(now);
  });
  return { sent, change };
}

// The panel as host mode holds it (`HostMode.tsx`): Edit begins a draft, and each answer is the event as the
// draft has it. Done closes the panel; the bar's "Event" opens it again on the draft. Another tab takes it away
// (`there`), and an answer that comes then is still taken.
function Held({
  change,
  replied = 0,
  inUse = host.event,
  picture = null,
  there = true,
  onTaken = () => {},
  onLost = () => {},
}: {
  change: (change: EventChange) => Promise<DraftAnswer>;
  replied?: number;
  inUse?: EventRecord;
  picture?: DraftPicture;
  there?: boolean;
  onTaken?: (event: EventRecord) => void;
  onLost?: (said: string) => void;
}) {
  const [draft, setDraft] = useState<{ picture: DraftPicture } | null>(picture && { picture });
  const [now, setNow] = useState(inUse);
  const [open, setOpen] = useState(true);
  const take = async (what: EventChange) => {
    const answer = await change(what);
    if ("record" in answer) {
      setNow(answer.record);
      onTaken(answer.record);
    }
    return answer;
  };
  if (!there || !open)
    return (
      <button type="button" onClick={() => setOpen(true)}>
        Event
      </button>
    );
  return (
    <EventPanel
      event={now}
      inUse={inUse}
      replied={replied}
      change={take}
      onLost={onLost}
      draft={draft}
      onEdit={() => setDraft({ picture: null })}
      onTry={() => {}}
      onBuiltIn={() => {}}
      onNotThis={() => {}}
      onDiscard={() => {
        setDraft(null);
        setNow(inUse);
      }}
      onClose={() => setOpen(false)}
    />
  );
}
// A change that the test answers when it says so.
function aSlowLine() {
  const answers: Array<(now: DraftAnswer) => void> = [];
  const change = mock((_sent: EventChange) => new Promise<DraftAnswer>((done) => answers.push(done)));
  return { answers, change };
}

test("the panel shows the event as rows, in the words a guest reads", () => {
  render(<Held change={mock(async () => taken())} />);
  expect(rows()).toEqual([
    ["Name", "Harvest Supper"],
    ["When", "Friday, October 3, 2031, at 6 pm Central"],
    ["Where", "At the Alder home in Maple Grove."],
    ["Place on the map", "Decatur, Alabama"],
    ["Host", "Ann Alder"],
    ["Host's family name", "Alder"],
    ["Reply by", "September 20, 2031"],
    ["Last day of the invitation", "October 4, 2031"],
    ["Look", "Thanksgiving"],
    ["Food", "Dinner"],
    ["Who's invited", "Families"],
    ["Picture", "The built-in picture"],
  ]);
  // The Picture row has a small view of the picture in use, asked for by its mark.
  const view = () => document.querySelector(".event-rows img")?.getAttribute("src");
  expect(view()).toBe("/api/photo?v=built-in");
  // No box until the host asks for one, and a row is not a button: Edit is the only one.
  expect(screen.queryAllByLabelText("Name")).toHaveLength(0);
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Edit"]);
  // An event with a picture of the host's own.
  cleanup();
  const own = { ...host.event, picture: "0a1b2c3d4e5f" };
  render(<Held change={mock(async () => taken(own))} inUse={own} />);
  expect(rows()[11]).toEqual(["Picture", "Your own picture"]);
  expect(view()).toBe("/api/photo?v=0a1b2c3d4e5f");
});

test("Edit turns into Done in its own place; a tap on a row opens its box, one row at a time; a box goes into the draft when the host leaves it, and only that box is sent", async () => {
  const server = aServer();
  const took = mock((_event: EventRecord) => {});
  render(<Held change={server.change} replied={2} onTaken={took} />);
  const edit = screen.getByRole("button", { name: "Edit" });
  expect(edit.getAttribute("aria-pressed")).toBe("false");
  press("Edit");
  // The same button, now Done: as in Menu, Questions, and the guest list. No Save and no Cancel.
  expect(screen.getByRole("button", { name: "Done" }) === edit).toBe(true);
  expect(edit.getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryAllByRole("button", { name: /Save|Cancel/ })).toHaveLength(0);
  expect(screen.getByText(/Tap a row to change it\. Guests see your changes when you save them\./)).toBeTruthy();
  // The rows stay, each one a button now, and none is open: no box yet.
  expect(rows()).toHaveLength(12);
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  expect(isOpen("Name")).toBe(false);
  await open("Name");
  // The box holds what the event has. The cursor is not put in it: a phone would raise its keyboard.
  expect(box("Name").value).toBe("Harvest Supper");
  expect(document.activeElement === box("Name")).toBe(false);
  // Typing sends nothing; leaving the box does. The row's own line follows the draft, and says it changed.
  type("Name", "Autumn Feast");
  expect(server.sent).toEqual([]);
  fireEvent.blur(box("Name"));
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  expect(server.sent).toEqual([{ name: "Autumn Feast" }]);
  expect(took).toHaveBeenCalledTimes(1);
  expect(rows()[0]).toEqual(["Name · changed", "Autumn Feast"]);
  // The panel says there are changes, with the way to discard them.
  expect(screen.getByText("Guests still see the saved version.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Discard changes" })).toBeTruthy();
  // Another row: the first one closes.
  await open("Where");
  expect(isOpen("Name")).toBe(false);
  expect(screen.queryAllByLabelText("Name")).toHaveLength(0);
  expect(box("Where").getAttribute("aria-describedby")).toBe("event-place_line-help");
  // Families that replied are not told by the site: the row says so.
  expect(screen.getByText("2 families have replied. Tell them of a change of day, time, or place.")).toBeTruthy();
  // Enter in a box saves it too, as it does a dish's name.
  type("Where", "At the Birch barn in Oak Hollow.");
  fireEvent.keyDown(box("Where"), { key: "Enter" });
  await waitFor(() => expect(server.sent).toHaveLength(2));
  expect(server.sent[1]).toEqual({ place_line: "At the Birch barn in Oak Hollow." });
  // When has three boxes, as one named group, and the same note.
  await open("When");
  expect(screen.getByRole("group", { name: "When" })).toBeTruthy();
  expect([box("Day").value, box("Time").value, box("Time zone").value]).toEqual(["2031-10-03", "18:00", "America/Chicago"]);
  // The dates are set: no line under the Day box, neither the ask nor "These dates are kept."
  expect(box("Day").getAttribute("aria-describedby")).toBeNull();
  expect(screen.queryByText("These dates are kept.")).toBeNull();
  expect(screen.getByText("2 families have replied. Tell them of a change of day, time, or place.")).toBeTruthy();
  await open("Last day of the invitation");
  expect(screen.getByText("After this day the link opens nothing, for you too.")).toBeTruthy();
  // A tap on the open row closes it.
  fireEvent.click(row("Last day of the invitation"));
  await waitFor(() => expect(isOpen("Last day of the invitation")).toBe(false));
  // Done closes the panel. Opened again, it is on the draft, still editing, with no row open.
  await doneAndClosed();
  press("Event");
  expect(edited()).toBe(true);
  expect(rows().slice(0, 3)).toEqual([
    ["Name · changed", "Autumn Feast"],
    ["When", "Friday, October 3, 2031, at 6 pm Central"],
    ["Where · changed", "At the Birch barn in Oak Hollow."],
  ]);
  expect(server.sent).toHaveLength(2);
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  // The cursor is on the words that say there are changes: the button that the host pressed is gone.
  expect(document.activeElement?.textContent).toBe("Guests still see the saved version.");
});

test("Discard changes: what a box still holds is not sent, the panel is as before Edit, and the cursor is on Edit", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Name");
  fill("Name", "Autumn Feast");
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  await open("Host");
  // Safari keeps the cursor in a box when a button is tapped: the box is never left.
  type("Host", "Bea Alder");
  press("Discard changes");
  expect(edited()).toBe(false);
  expect(rows()[0]).toEqual(["Name", "Harvest Supper"]);
  expect(document.activeElement?.textContent).toBe("Edit");
  await act(async () => {});
  expect(server.sent).toEqual([{ name: "Autumn Feast" }]);
});

// Whether the words that say there are changes are on the page.
const noteShown = () => screen.queryAllByText("Guests still see the saved version.").length === 1;

test("Discard changes before the first change's answer: the cursor is on Edit, and the next draft's first change leaves it in its box", async () => {
  const { answers, change } = aSlowLine();
  render(<Held change={change} />);
  press("Edit");
  await open("Where");
  // A box is left by the tap on Discard: its change goes out, and the tap comes before the answer.
  fill("Where", "At the Birch barn in Oak Hollow.");
  await waitFor(() => expect(answers).toHaveLength(1));
  press("Discard changes");
  await act(async () => {});
  expect(document.activeElement?.textContent).toBe("Edit");
  // Host mode makes the late answer say nothing: its draft has ended.
  await act(async () => answers[0]({ refused: "", field: "" }));
  press("Edit");
  await open("Where");
  box("Where").focus();
  type("Where", "At the Birch barn in Oak Hollow.");
  fireEvent.keyDown(box("Where"), { key: "Enter" });
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1](taken(withChange({ place_line: "At the Birch barn in Oak Hollow." }))));
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  expect(document.activeElement === box("Where")).toBe(true);
});

test("the first change is said as the host makes it: its words come in a live region that was on the page before them, and the cursor stays in the box", async () => {
  const { change } = aSlowLine();
  render(<Held change={change} />);
  press("Edit");
  await open("Name");
  const live = [...document.querySelectorAll("[aria-live=polite], [role=status]")];
  box("Name").focus();
  type("Name", "Autumn Feast");
  const words = screen.getByText("Guests still see the saved version.");
  expect(live.some((region) => region.contains(words))).toBe(true);
  expect(document.activeElement === box("Name")).toBe(true);
});

test("the draft's only change put back: the words go as the host puts it back, before the answer, and come again with the next change", async () => {
  const { answers, change } = aSlowLine();
  render(<Held change={change} />);
  press("Edit");
  await open("Name");
  fill("Name", "Autumn Feast");
  await waitFor(() => expect(answers).toHaveLength(1));
  await act(async () => answers[0](taken(withChange({ name: "Autumn Feast" }))));
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  expect(noteShown()).toBe(true);
  type("Name", "Harvest Supper");
  expect(noteShown()).toBe(false);
  fireEvent.blur(box("Name"));
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1](taken()));
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  expect(noteShown()).toBe(false);
  type("Name", "Autumn Feast");
  expect(noteShown()).toBe(true);
});

test("a new day takes reply by and the last day with it: when the host puts the day back, the words go before the answer", async () => {
  const { answers, change } = aSlowLine();
  render(<Held change={change} />);
  press("Edit");
  await open("When");
  fill("Day", "2031-10-10");
  await waitFor(() => expect(answers).toHaveLength(1));
  expect(change.mock.calls[0][0]).toEqual({ day: "2031-10-10", reply_by: "2031-09-27", last_day: "2031-10-11" });
  await act(async () => answers[0](taken(withChange({ day: "2031-10-10", reply_by: "2031-09-27", last_day: "2031-10-11" }))));
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  expect(noteShown()).toBe(true);
  type("Day", "2031-10-03");
  expect(noteShown()).toBe(false);
});

test("a first change that the server refuses: the box keeps its words, and the panel still says there are changes, with the way to discard them", async () => {
  const server = aServer(() => ({ refused: "Please pick a day to reply by.", field: "reply_by" }));
  render(<Held change={server.change} />);
  press("Edit");
  await open("Reply by");
  fill("Reply by", "");
  await waitFor(() => expect(wrongAt("reply_by")).toBe("Please pick a day to reply by."));
  expect(noteShown()).toBe(true);
  expect(screen.getAllByRole("button", { name: "Discard changes" })).toHaveLength(1);
});

test("a tap on another row, or on the open row, sends what its box still holds; a change refused at that tap keeps its row open, and the second tap drops the words", async () => {
  // Safari keeps the cursor in a box when a button is tapped: the box is never left.
  const server = aServer((sent) =>
    sent.day
      ? { refused: "The invitation's last day, October 4, is before this day. Change the last day first.", field: "day" }
      : undefined,
  );
  render(<Held change={server.change} />);
  press("Edit");
  await open("Name");
  type("Name", "Autumn Feast");
  await open("Host");
  expect(server.sent).toEqual([{ name: "Autumn Feast" }]);
  expect(rows()[0]).toEqual(["Name · changed", "Autumn Feast"]);
  type("Host", "Bea Alder");
  fireEvent.click(row("Host"));
  await waitFor(() => expect(isOpen("Host")).toBe(false));
  expect(server.sent[1]).toEqual({ host_name: "Bea Alder" });
  // A day past the last day, and a tap on the row that would put it right: the host has not read the reason
  // yet, so the row stays, and the other one does not open.
  await open("When");
  type("Day", "2031-10-05");
  fireEvent.click(row("Last day of the invitation"));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The invitation's last day, October 4, is before this day. Change the last day first.",
  );
  expect([isOpen("When"), isOpen("Last day of the invitation")]).toEqual([true, false]);
  expect(box("Day").value).toBe("2031-10-05");
  // The host has read it: the next tap is the way out. The refused day goes with its row.
  await open("Last day of the invitation");
  expect(isOpen("When")).toBe(false);
  await open("When");
  expect(box("Day").value).toBe("2031-10-03");
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  expect(server.sent).toHaveLength(3);
});

test("two taps on two rows while a change is on its way: a change taken opens the row of the last tap, and a refused one keeps its own row open", async () => {
  const { answers, change } = aSlowLine();
  render(<Held change={change} />);
  const opened = () => ["Name", "Host", "Where"].filter(isOpen);
  press("Edit");
  await open("Name");
  type("Name", "Autumn Feast");
  fireEvent.click(row("Host"));
  fireEvent.click(row("Where"));
  await waitFor(() => expect(answers).toHaveLength(1));
  // Not answered yet: the row of the name stays.
  expect(opened()).toEqual(["Name"]);
  await act(async () => answers[0](taken(withChange({ name: "Autumn Feast" }))));
  // Taken: the row of the last tap is the open one.
  await waitFor(() => expect(opened()).toEqual(["Where"]));
  // The same two taps, and the change is refused: the host has not read why. Neither tap opens its row.
  type("Where", "At the Birch barn in Oak Hollow.");
  fireEvent.click(row("Name"));
  fireEvent.click(row("Host"));
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1]({ refused: "Something went wrong. Please try again.", field: "" }));
  await waitFor(() => expect(wrongAt("place_line")).toBe("Something went wrong. Please try again."));
  expect(opened()).toEqual(["Where"]);
  // The host has read it. Two taps again: the words that were refused are not sent again, and the last tap's row opens.
  fireEvent.click(row("Name"));
  fireEvent.click(row("Host"));
  await waitFor(() => expect(opened()).toEqual(["Host"]));
  expect(change.mock.calls.map(([what]) => what)).toEqual([{ name: "Autumn Feast" }, { place_line: "At the Birch barn in Oak Hollow." }]);
});

test("the draft's chosen picture: the Picture row says so, its editor opens as the host left it, and Done waits for a choice", async () => {
  const read = { source: document.createElement("canvas"), width: 1600, height: 1200 };
  render(
    <Held
      change={mock(async () => taken())}
      picture={{ read, evening: true, spots: [], framing: IN_THE_MIDDLE, picture: new Blob(["jpeg"]) }}
    />,
  );
  // A draft opens the panel with Edit on.
  expect(edited()).toBe(true);
  expect(rows()[11]).toEqual(["Picture · changed", "A picture you chose"]);
  expect(document.querySelector(".event-rows img")?.getAttribute("src")).toStartWith("blob:");
  await open("Picture");
  expect((screen.getByLabelText("Evening look") as HTMLInputElement).checked).toBe(true);
  press("Done");
  expect((await screen.findByRole("alert")).textContent).toBe(
    'Tap "Try it on the page" to put this picture in your changes, or "Not this one".',
  );
  expect(edited()).toBe(true);
});

test("the built-in picture in the draft: the row says so, and shows it", () => {
  const own = { ...host.event, picture: "0a1b2c3d4e5f" };
  render(<Held change={mock(async () => taken(own))} inUse={own} picture="built-in" />);
  expect(rows()[11]).toEqual(["Picture · changed", "The built-in picture"]);
  expect(document.querySelector(".event-rows img")?.getAttribute("src")).toBe("/api/photo?v=built-in");
});

test("a box that the host leaves with nothing changed sends nothing, and so does one with the old words typed back", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Name");
  fireEvent.blur(box("Name"));
  fill("Name", "Something else");
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  // Back to what the server holds now: there is nothing to send.
  fill("Name", "Something else");
  await open("Host");
  type("Host", "Ann B. Alder");
  fill("Host", "Ann Alder");
  await doneAndClosed();
  expect(server.sent).toEqual([{ name: "Something else" }]);
  // With no reply yet, there is no one to tell.
  press("Event");
  await open("When");
  expect(screen.queryAllByText(/Tell them of a change/)).toHaveLength(0);
});

test("a day and a time go into the draft when their box is left, the zone when it is picked; the words a guest will read follow the boxes", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("When");
  type("Day", "2031-10-10");
  type("Time", "13:30");
  // As the host types: nothing is sent yet, and the line says what a guest would read.
  expect(server.sent).toEqual([]);
  expect(document.querySelector(".event-reads")?.textContent).toBe("Guests will read: Friday, October 10, 2031, at 1:30 pm Central");
  fireEvent.blur(box("Day"));
  fireEvent.blur(box("Time"));
  fireEvent.change(box("Time zone"), { target: { value: "America/New_York" } });
  await waitFor(() => expect(server.sent).toHaveLength(3));
  // One after the other, in the order the host made them. The day brings reply by and the last day with it,
  // seven days on; the time and the zone name their own field alone.
  expect(server.sent).toEqual([
    { day: "2031-10-10", reply_by: "2031-09-27", last_day: "2031-10-11" },
    { time: "13:30" },
    { time_zone: "America/New_York" },
  ]);
  expect(document.querySelector(".event-reads")?.textContent).toBe("Guests will read: Friday, October 10, 2031, at 1:30 pm Eastern");
});

// The host, 2026-10-18: "if I change the other dates first then it errors out and it's a mess". The other dates
// follow the day.
const followed = () => document.querySelector(".event-followed")?.textContent;
test("a new day moves reply by and the last day as far, in one change; the line under the box says so, and their rows say changed", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("When");
  // From October 3 to Christmas Eve: past both of the old dates, in one step.
  fill("Day", "2031-12-24");
  await waitFor(() => expect(followed()).toBe("Reply by and the last day moved with it: December 11 and December 25."));
  expect(server.sent).toEqual([{ day: "2031-12-24", reply_by: "2031-12-11", last_day: "2031-12-25" }]);
  expect(wrongAt("day")).toBe(undefined);
  expect(rows().slice(6, 8)).toEqual([
    ["Reply by · changed", "December 11, 2031"],
    ["Last day of the invitation · changed", "December 25, 2031"],
  ]);
  // A day moved back: both move back as far, from where the draft has them.
  fill("Day", "2031-12-20");
  await waitFor(() => expect(followed()).toBe("Reply by and the last day moved with it: December 7 and December 21."));
  expect(server.sent.at(-1)).toEqual({ day: "2031-12-20", reply_by: "2031-12-07", last_day: "2031-12-21" });
  // The time moves nothing else.
  fill("Time", "13:30");
  await waitFor(() => expect(server.sent.at(-1)).toEqual({ time: "13:30" }));
  // After that, reply by changes by hand, by itself.
  await open("Reply by");
  expect(followed()).toBe(undefined);
  fill("Reply by", "2031-12-01");
  await waitFor(() => expect(server.sent.at(-1)).toEqual({ reply_by: "2031-12-01" }));
});

test("a day that is no day goes by itself; a day refused with the dates that followed it says why at the day, and says nothing moved", async () => {
  const past = { refused: "The last day would be past. Pick a later day, or change the last day first.", field: "day" };
  const server = aServer((sent) =>
    sent.day === "" ? { refused: "Please pick the day.", field: "day" } : sent.day === "2031-06-01" ? past : undefined,
  );
  render(<Held change={server.change} />);
  press("Edit");
  await open("When");
  fill("Day", "");
  await waitFor(() => expect(wrongAt("day")).toBe("Please pick the day."));
  expect(server.sent).toEqual([{ day: "" }]);
  fill("Day", "2031-06-01");
  await waitFor(() => expect(wrongAt("day")).toBe("The last day would be past. Pick a later day, or change the last day first."));
  expect(server.sent.at(-1)).toEqual({ day: "2031-06-01", reply_by: "2031-05-19", last_day: "2031-06-02" });
  expect(followed()).toBe(undefined);
  expect(rows().slice(6, 8)).toEqual([
    ["Reply by", "September 20, 2031"],
    ["Last day of the invitation", "October 4, 2031"],
  ]);
});

test("the theme goes into the draft when it is picked, and its row names it", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Look");
  // From the short list of the common looks.
  press("Look: Thanksgiving");
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Christmas: the angel" }));
  await waitFor(() => expect(server.sent).toEqual([{ theme: "christmas-angel" }]));
  // And from every look.
  press("Look: Christmas: the angel");
  fireEvent.click(screen.getByRole("menuitem", { name: `All looks (${THEMES.length})` }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Choose a look" })).getByRole("button", { name: "Wedding" }));
  await waitFor(() => expect(server.sent).toEqual([{ theme: "christmas-angel" }, { theme: "wedding" }]));
  await doneAndClosed();
  press("Event");
  expect(rows()[8]).toEqual(["Look · changed", "Wedding"]);
});

test("the Look row's word is the label of its picker, and the picker keeps its own name", async () => {
  render(<Held change={aServer().change} />);
  press("Edit");
  await open("Look");
  // A screen reader hears the row's word for the picker; the eye reads it on the row, over the picker (host.spec.ts).
  const picker = screen.getByRole("button", { name: "Look: Thanksgiving" }) as HTMLButtonElement;
  expect([...picker.labels].map((label) => label.textContent)).toEqual(["Look"]);
});

test("the place and the host rows say what each one changes", async () => {
  render(<Held change={aServer().change} />);
  press("Edit");
  const help = (label: string) => document.getElementById(box(label).getAttribute("aria-describedby") ?? "")?.textContent;
  await open("Host");
  expect(help("Host")).toBe("Guests read this name, for example when they have a question.");
  await open("Host's family name");
  expect(help("Host's family name")).toBe("Guests see this name on your place at the dinner table.");
  await open("Where");
  expect(help("Where")).toBe("Guests see this. Do not put a street address here: give that out yourself.");
});

// The table as guests see it, by the food: its word, or with no food the places of those who come.
const FAMILY_ROW_HELP = {
  dinner: "Guests see this name on your place at the dinner table.",
  lunch: "Guests see this name on your place at the lunch table.",
  brunch: "Guests see this name on your place at the brunch table.",
  snacks: "Guests see this name on your place at the snack table.",
  none: "Guests see this name on your place among those who are coming.",
} as const;

test("the family row's help names the table by the food, under every gathering, and by the draft's food", async () => {
  const help = (label: string) => document.getElementById(box(label).getAttribute("aria-describedby") ?? "")?.textContent;
  for (const [meal, words] of Object.entries(FAMILY_ROW_HELP) as [EventRecord["meal"], string][]) {
    for (const gathering of ["families", "friends", "one"] as const) {
      render(<Held change={aServer().change} inUse={withChange({ meal, gathering })} />);
      press("Edit");
      const name = gathering === "families" ? "Host's family name" : "Your name at the table";
      // For one person the name at the table is in the Host row.
      await open(gathering === "one" ? "Host" : name);
      // One person has one guest: the words speak of that guest.
      const read = gathering === "one" ? words.replace("Guests see", "Your guest sees") : words;
      expect([meal, gathering, help(name)]).toEqual([meal, gathering, read]);
      cleanup();
    }
  }
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Food");
  fireEvent.change(screen.getByLabelText("Food"), { target: { value: "brunch" } });
  await waitFor(() => expect(server.sent).toEqual([{ meal: "brunch" }]));
  await open("Host's family name");
  await waitFor(() => expect(help("Host's family name")).toBe(FAMILY_ROW_HELP.brunch));
});

test("under Friends, the host's family row is the host's name at the table, also in a draft", async () => {
  render(<Held change={aServer().change} inUse={withChange({ gathering: "friends" })} />);
  expect(rows()[5]).toEqual(["Your name at the table", "Alder"]);
  press("Edit");
  await open("Your name at the table");
  expect(box("Your name at the table").value).toBe("Alder");
  expect(screen.queryAllByLabelText("Host's family name")).toHaveLength(0);
  cleanup();
  // A draft that changes who is invited names the row as the draft has it.
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Who's invited");
  fireEvent.change(screen.getByLabelText("Who's invited"), { target: { value: "friends" } });
  await waitFor(() => expect(rows()[5]).toEqual(["Your name at the table", "Alder"]));
});

test("for just one person, the host is one row: the host's name, with the name at the table under it; Edit opens both boxes there", async () => {
  const server = aServer(
    (sent) => (sent.host_household === "" ? { refused: "Please type your name at the table.", field: "host_household" } : undefined),
    withChange({ gathering: "one" }),
  );
  render(<Held change={server.change} inUse={withChange({ gathering: "one" })} />);
  expect(rows().map(([name]) => name)).not.toContain("Your name at the table");
  expect(rows()[4]).toEqual(["Host", "Ann AlderAt the table: Alder"]);
  press("Edit");
  await open("Host");
  // Two boxes in one row: a named group, and each box shows its own label, as When's do. The row says "Host" once.
  const group = screen.getByRole("group", { name: "Host" });
  expect([...group.querySelectorAll("label")].map((label) => [label.textContent, label.className])).toEqual([
    ["Your name", ""],
    ["Your name at the table", ""],
  ]);
  // One guest: the help speaks of that guest.
  const help = (label: string) => document.getElementById(box(label).getAttribute("aria-describedby") ?? "")?.textContent;
  expect(help("Your name")).toBe("Your guest reads this name, for example when they have a question.");
  fill("Your name at the table", "Ann");
  await waitFor(() => expect(server.sent).toEqual([{ host_household: "Ann" }]));
  await waitFor(() => expect(rows()[4]).toEqual(["Host · changed", "Ann AlderAt the table: Ann"]));
  // A refusal of the name at the table says why in the Host row, and keeps it open.
  fill("Your name at the table", "");
  await waitFor(() => expect(wrongAt("host_household")).toBe("Please type your name at the table."));
  expect(isOpen("Host")).toBe(true);
});

test("a pick of Just one person joins the Host rows with the pick, not with the server's answer: the answer moves no row", async () => {
  // The answer waits until the test lets it go.
  let letGo = (_answer: DraftAnswer) => {};
  const change = mock(() => new Promise<DraftAnswer>((done) => (letGo = done)));
  render(<Held change={change} />);
  press("Edit");
  await open("Who's invited");
  fireEvent.change(screen.getByLabelText("Who's invited"), { target: { value: "one" } });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  const names = () => rows().map(([name]) => name);
  expect(names()).not.toContain("Your name at the table");
  expect(names()).not.toContain("Host's family name");
  const before = names();
  await act(async () => letGo(taken({ ...host.event, gathering: "one" })));
  expect(names()).toEqual(before.map((name) => (name === "Who's invited" ? "Who's invited · changed" : name)));
});

test("a pick of who is invited names the rows with the pick, as it counts them: the answer changes no row's name", async () => {
  let letGo = (_answer: DraftAnswer) => {};
  const change = mock(() => new Promise<DraftAnswer>((done) => (letGo = done)));
  render(<Held change={change} inUse={withChange({ gathering: "one" })} />);
  press("Edit");
  await open("Who's invited");
  fireEvent.change(screen.getByLabelText("Who's invited"), { target: { value: "families" } });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  const names = () => rows().map(([name]) => name);
  expect(names()).toContain("Host's family name");
  const before = names();
  await act(async () => letGo(taken(withChange({ gathering: "families" }))));
  expect(names()).toEqual(before.map((name) => (name === "Who's invited" ? "Who's invited · changed" : name)));
});

test("the food: a row under Look, picked from five, with its help; the pick goes into the draft, and the row says so", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Food");
  const food = screen.getByLabelText("Food") as HTMLSelectElement;
  expect([...food.options].map((one) => one.textContent)).toEqual(["Dinner", "Lunch", "Brunch", "Snacks", "No food"]);
  expect(document.getElementById(food.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
    "What the table is called. With No food, guests are not asked what they bring.",
  );
  fireEvent.change(food, { target: { value: "none" } });
  await waitFor(() => expect(server.sent).toEqual([{ meal: "none" }]));
  await doneAndClosed();
  press("Event");
  expect(rows()[9]).toEqual(["Food · changed", "No food"]);
  // The Look row's words stay: a look does not set the food.
  expect(rows()[8]).toEqual(["Look", "Thanksgiving"]);
});

test("a look from the look picker and a food, in one edit: both go into the draft, and neither undoes the other", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Look");
  press("Look: Thanksgiving");
  fireEvent.click(screen.getByRole("menuitem", { name: `All looks (${THEMES.length})` }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Choose a look" })).getByRole("button", { name: "Birthday" }));
  await waitFor(() => expect(server.sent).toEqual([{ theme: "birthday" }]));
  await open("Food");
  fireEvent.change(screen.getByLabelText("Food"), { target: { value: "none" } });
  await waitFor(() => expect(server.sent).toEqual([{ theme: "birthday" }, { meal: "none" }]));
  // The look again, after the food: the food stays.
  await open("Look");
  press("Look: Birthday");
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Halloween" }));
  await waitFor(() => expect(server.sent).toEqual([{ theme: "birthday" }, { meal: "none" }, { theme: "halloween" }]));
  await doneAndClosed();
  press("Event");
  expect(rows().slice(8, 10)).toEqual([
    ["Look · changed", "Halloween"],
    ["Food · changed", "No food"],
  ]);
});

test("the place on the map: the host types the start of a town, picks one of the listed towns, and it goes into the draft", async () => {
  const realFetch = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    asked.push(`${init?.method} ${String(input)} ${init?.body}`);
    return new Response(
      JSON.stringify([
        { town: "5584475", says: "Wausau, Wisconsin" },
        { town: "1275450", says: "Wausau, Florida" },
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as unknown as typeof fetch;
  try {
    // The server answers with the town's name: the form sends only its number.
    const change = mock(
      async (what: EventChange): Promise<DraftAnswer> => taken(withChange({ town: what.town, town_says: "Wausau, Wisconsin" })),
    );
    render(<Held change={change} />);
    press("Edit");
    await open("Place on the map");
    expect(box("Town or city").getAttribute("aria-describedby")).toBe("event-town-help");
    expect(document.getElementById("event-town-help")?.textContent).toBe(
      "Guests' opening flight ends above this town. It shows the town, never a street or a house.",
    );
    // Two letters list nothing.
    type("Town or city", "Wa");
    await new Promise((done) => setTimeout(done, 300));
    expect(asked).toEqual([]);
    type("Town or city", "Wausau");
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /^Wausau, / }).map((one) => one.textContent)).toEqual([
        "Wausau, Wisconsin",
        "Wausau, Florida",
      ]),
    );
    // What the host typed goes in the body, not in the address.
    expect(asked).toEqual(['POST /api/host/towns {"typed":"Wausau"}']);
    expect(screen.getByRole("list", { name: "Towns" })).toBeTruthy();
    expect(document.querySelector(".menu-controls [role=status]")?.textContent).toBe("2 towns found.");
    press("Wausau, Wisconsin");
    await waitFor(() => expect(change).toHaveBeenCalledWith({ town: "5584475" }));
    // The list goes and the box is empty again. The cursor is not lost with the list: it goes back to the box, and
    // the first change of a draft leaves it there, as for any row.
    expect(screen.queryAllByRole("button", { name: /^Wausau, / })).toHaveLength(0);
    expect(box("Town or city").value).toBe("");
    expect(document.activeElement).toBe(box("Town or city"));
    await doneAndClosed();
    press("Event");
    expect(rows()[3]).toEqual(["Place on the map · changed", "Wausau, Wisconsin"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a town the server does not take says why under the box; a list that does not come says so", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = mock(async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  try {
    const change = mock(async (): Promise<DraftAnswer> => ({ refused: "Please pick a town from the list.", field: "town" }));
    render(<Held change={change} />);
    press("Edit");
    await open("Place on the map");
    type("Town or city", "Wausau");
    await waitFor(() =>
      expect(document.querySelector(".menu-controls [role=status]")?.textContent).toBe(
        "The towns did not load. Check your connection, then type again.",
      ),
    );
    expect(screen.queryAllByRole("list", { name: "Towns" })).toHaveLength(0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a change that is refused says why beside its box and keeps what the host typed; the cursor is not pulled back, and nothing is taken", async () => {
  const no: Record<string, DraftAnswer> = {
    day: { refused: "The invitation's last day, October 4, is before this day. Change the last day first.", field: "day" },
    time_zone: { refused: "Please pick one of the time zones.", field: "time_zone" },
    // A lost connection is about no field: it is said at the box that was sent.
    time: { refused: "Something went wrong. Please try again.", field: "" },
  };
  let online = false;
  const server = aServer((sent) => (online ? undefined : no[Object.keys(sent)[0]]));
  const took = mock((_event: EventRecord) => {});
  render(<Held change={server.change} onTaken={took} />);
  press("Edit");
  await open("When");
  fill("Day", "2031-10-05");
  const said = await screen.findByRole("alert");
  expect(said.textContent).toBe("The invitation's last day, October 4, is before this day. Change the last day first.");
  // The words are tied to their box, for a screen reader too. The box keeps the host's day.
  expect([box("Day").getAttribute("aria-invalid"), box("Day").getAttribute("aria-describedby"), said.id]).toEqual([
    "true",
    "event-day-wrong",
    "event-day-wrong",
  ]);
  expect(box("Day").value).toBe("2031-10-05");
  // The host left the box on purpose: the cursor is not put back in it.
  expect(document.activeElement?.id).not.toBe("event-day");
  expect(saidChanged()).toBe("");
  // The zone has a list, not a box: its words are under the list.
  fireEvent.change(box("Time zone"), { target: { value: "America/Denver" } });
  await waitFor(() => expect(box("Time zone").getAttribute("aria-invalid")).toBe("true"));
  expect(wrongAt("time_zone")).toBe("Please pick one of the time zones.");
  fill("Time", "19:00");
  await waitFor(() => expect(wrongAt("time")).toBe("Something went wrong. Please try again."));
  expect(took).not.toHaveBeenCalled();
  // The connection is back. The host goes into the box and leaves it again: the same words are sent again.
  online = true;
  fireEvent.blur(box("Time"));
  await waitFor(() => expect(wrongAt("time")).toBe(undefined));
  expect(server.sent.at(-1)).toEqual({ time: "19:00" });
  expect(took).toHaveBeenCalledTimes(1);
  // The two other boxes still say why.
  expect(screen.getAllByRole("alert")).toHaveLength(2);
});

test("Done waits for a change that is on its way: a refusal keeps the row open with its reason, and a second Done closes the panel", async () => {
  // A slow line: the change is answered only when the test says so.
  let answer: (now: DraftAnswer) => void = () => {};
  const change = mock((_sent: EventChange) => new Promise<DraftAnswer>((done) => (answer = done)));
  render(<Held change={change} />);
  press("Edit");
  await open("Reply by");
  fill("Reply by", "2031-10-09");
  press("Done");
  // Not answered yet: the boxes stay.
  await act(async () => {});
  expect(box("Reply by").value).toBe("2031-10-09");
  await act(async () =>
    answer({ refused: "The day to reply by is after the event. Please pick the event's day or an earlier one.", field: "reply_by" }),
  );
  expect((await screen.findByRole("alert")).id).toBe("event-reply_by-wrong");
  expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  // The host has read why, and is done all the same: the panel closes. Opened again, the event is as it was.
  await doneAndClosed();
  press("Event");
  expect(rows()[6]).toEqual(["Reply by", "September 20, 2031"]);
  expect(change).toHaveBeenCalledTimes(1);
  await open("Reply by");
  expect(box("Reply by").value).toBe("2031-09-20");
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
});

test("a box that the host is still in is sent when Done is tapped, and when the panel goes away for another tab", async () => {
  // Safari keeps the cursor in a box when a button is tapped: the box is never left.
  const server = aServer();
  const view = render(<Held change={server.change} />);
  press("Edit");
  await open("Name");
  type("Name", "Autumn Feast");
  await doneAndClosed();
  expect(server.sent).toEqual([{ name: "Autumn Feast" }]);
  press("Event");
  expect(rows()[0]).toEqual(["Name · changed", "Autumn Feast"]);
  // Another tab: the panel is gone at once, and the change still goes to the server.
  await open("Where");
  type("Where", "At the Birch barn in Oak Hollow.");
  view.rerender(<Held change={server.change} there={false} />);
  await waitFor(() => expect(server.sent).toHaveLength(2));
  expect(server.sent[1]).toEqual({ place_line: "At the Birch barn in Oak Hollow." });
});

test("the host types on while Done waits: those words are sent too, and only then does the panel close", async () => {
  // A slow line: each change is answered only when the test says so.
  const answers: Array<(now: DraftAnswer) => void> = [];
  const sent: EventChange[] = [];
  const change = mock((what: EventChange) => {
    sent.push(what);
    return new Promise<DraftAnswer>((done) => answers.push(done));
  });
  render(<Held change={change} />);
  press("Edit");
  await open("When");
  fill("Day", "2031-10-02");
  // Safari: the cursor stays in the box that the host types in next, also when Done is tapped.
  box("Time").focus();
  press("Done");
  type("Time", "19:00");
  // The change is on its way by now.
  await waitFor(() => expect(answers).toHaveLength(1));
  await act(async () => answers[0](taken(withChange({ day: "2031-10-02" }))));
  // The first change is taken, and the second one was typed since: it goes now, and Done waits for it too.
  await waitFor(() => expect(sent).toEqual([{ day: "2031-10-02", reply_by: "2031-09-19", last_day: "2031-10-03" }, { time: "19:00" }]));
  expect(box("Time").value).toBe("19:00");
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1](taken()));
  await waitFor(() => expect(closed()).toBe(true));
});

test("Enter in a box and then leaving it sends its words once; a request that fails with no answer says so at the box, and the next change still goes", async () => {
  let fail = true;
  const sent: EventChange[] = [];
  const change = mock(async (what: EventChange): Promise<DraftAnswer> => {
    sent.push(what);
    if (fail) throw new Error("the line broke");
    return taken();
  });
  render(<Held change={change} />);
  press("Edit");
  await open("Name");
  type("Name", "Autumn Feast");
  fireEvent.keyDown(box("Name"), { key: "Enter" });
  fireEvent.blur(box("Name"));
  await waitFor(() => expect(wrongAt("name")).toBe("Something went wrong. Please try again."));
  expect(sent).toEqual([{ name: "Autumn Feast" }]);
  fail = false;
  await open("Where");
  fill("Where", "At the Birch barn in Oak Hollow.");
  await waitFor(() => expect(saidChanged()).toBe("Changed."));
  expect(sent).toHaveLength(2);
});

test("an answer that comes after the panel is gone is taken into the draft all the same; a refusal that comes then is told to host mode", async () => {
  const { answers, change } = aSlowLine();
  const took = mock((_event: EventRecord) => {});
  const lost = mock((_said: string) => {});
  const view = render(<Held change={change} onTaken={took} onLost={lost} />);
  press("Edit");
  await open("When");
  fill("Day", "2031-10-02");
  type("Time", "19:00");
  // Another tab: the panel goes away with one change on its way and one box not left.
  view.rerender(<Held change={change} onTaken={took} onLost={lost} there={false} />);
  const now = withChange({ day: "2031-10-02" });
  // The change is on its way by now.
  await waitFor(() => expect(answers).toHaveLength(1));
  await act(async () => answers[0](taken(now)));
  expect(took.mock.calls).toEqual([[now]]);
  await waitFor(() =>
    expect(change.mock.calls.map(([what]) => what)).toEqual([
      { day: "2031-10-02", reply_by: "2031-09-19", last_day: "2031-10-03" },
      { time: "19:00" },
    ]),
  );
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1]({ refused: "Please give the time.", field: "time" }));
  expect(took).toHaveBeenCalledTimes(1);
  // The panel cannot say why any more: host mode is told, with the box's name.
  expect(lost.mock.calls).toEqual([["Time was not changed. Please give the time."]]);
});

test("Done stays only for a reason that is still on the screen: words refused while it waits, and then typed anew and taken, let the panel close", async () => {
  const { answers, change } = aSlowLine();
  render(<Held change={change} />);
  press("Edit");
  await open("Reply by");
  fill("Reply by", "2031-10-09");
  press("Done");
  await waitFor(() => expect(answers).toHaveLength(1));
  // Before the refusal comes, the host types a day that the server takes.
  type("Reply by", "2031-10-01");
  await act(async () =>
    answers[0]({ refused: "The day to reply by is after the event. Please pick the event's day or an earlier one.", field: "reply_by" }),
  );
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1](taken(withChange({ reply_by: "2031-10-01" }))));
  // No reason is left to read: the panel closes.
  await waitFor(() => expect(closed()).toBe(true));
  expect(change.mock.calls.map(([what]) => what)).toEqual([{ reply_by: "2031-10-09" }, { reply_by: "2031-10-01" }]);
});

test("a box whose words changed and changed back while a change was on its way sends each once, and its last answer says how the box is", async () => {
  const { answers, change } = aSlowLine();
  render(<Held change={change} />);
  press("Edit");
  await open("Name");
  // Three changes of one box wait in the line: A, B, and A again.
  fill("Name", "Autumn Feast");
  fill("Name", "Birch Lunch");
  fill("Name", "Autumn Feast");
  await waitFor(() => expect(answers).toHaveLength(1));
  await act(async () => answers[0](taken(withChange({ name: "Autumn Feast" }))));
  // The first answer is not about the box as it is now: Enter there asks for nothing new while its last words wait.
  fireEvent.keyDown(box("Name"), { key: "Enter" });
  await waitFor(() => expect(answers).toHaveLength(2));
  await act(async () => answers[1](taken(withChange({ name: "Birch Lunch" }))));
  await waitFor(() => expect(answers).toHaveLength(3));
  // The line breaks for the last one: the box says so, and keeps the host's words.
  await act(async () => answers[2]({ refused: "Something went wrong. Please try again.", field: "" }));
  await waitFor(() => expect(wrongAt("name")).toBe("Something went wrong. Please try again."));
  expect(box("Name").value).toBe("Autumn Feast");
  await act(async () => {});
  expect(change.mock.calls.map(([what]) => what)).toEqual([{ name: "Autumn Feast" }, { name: "Birch Lunch" }, { name: "Autumn Feast" }]);
});

test("who's invited: a row under Food, picked from three, with its help; the pick goes into the draft, and a theme keeps it", async () => {
  const server = aServer();
  render(<Held change={server.change} />);
  press("Edit");
  await open("Who's invited");
  const pick = screen.getByLabelText("Who's invited") as HTMLSelectElement;
  expect([...pick.options].map((one) => [one.value, one.textContent])).toEqual([
    ["families", "Families"],
    ["friends", "Friends"],
    ["one", "Just one person"],
  ]);
  expect(document.getElementById(pick.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
    "Families: guests reply by last name, for their whole family. Friends: guests reply by their own name. Just one person: a date or a one-on-one; the table shows just the two of you.",
  );
  fireEvent.change(pick, { target: { value: "one" } });
  await waitFor(() => expect(server.sent).toEqual([{ gathering: "one" }]));
  await doneAndClosed();
  press("Event");
  // For one person the Host row holds the name at the table: the rows under it move up one.
  expect(rows()[9]).toEqual(["Who's invited · changed", "Just one person"]);
  expect(rows()[8]).toEqual(["Food", "Dinner"]);
});

test("the line about guests who replied names no family for friends or one person", async () => {
  for (const [gathering, said] of [
    ["friends", "2 guests have replied. Tell them of a change of day, time, or place."],
    ["one", "Your guest has replied. Tell them of a change of day, time, or place."],
  ] as const) {
    const inUse = { ...host.event, gathering };
    const { unmount } = render(<Held change={aServer().change} replied={gathering === "one" ? 1 : 2} inUse={inUse} />);
    press("Edit");
    await open("Where");
    expect(screen.getByText(said)).toBeTruthy();
    unmount();
  }
});

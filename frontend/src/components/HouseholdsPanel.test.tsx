import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Host, HostAnswer, Household, InvitedChange } from "../api/client";
import { aHost, aHousehold, builtIn, stayOver } from "../made-up";
import { HouseholdsPanel } from "./HouseholdsPanel";

// The email switch at the panel's foot has tests of its own (EmailSwitch.test.tsx).
const setEmail = async () => ({ host: aHost() });
const testEmail = async () => null;
// The address box of the host of one invitation: the story and the test keep the view as it is.
const noAddress = async () => ({ refused: "Made up: nothing is sent." });

function panel(host: Host = aHost(), answer?: HostAnswer) {
  const change = mock(async (_change: InvitedChange): Promise<HostAnswer> => answer ?? { host });
  const onChanged = mock((_host: Host) => {});
  const setOwn = mock(async (_headcount: number | null): Promise<HostAnswer> => answer ?? { host });
  const onView = mock((_household: Household) => {});
  const onDelete = mock((_household: Household) => {});
  const onReply = mock((_name?: string) => {});
  render(
    <HouseholdsPanel
      host={host}
      questions={[...builtIn, stayOver]}
      change={change}
      onChanged={onChanged}
      setOwn={setOwn}
      setEmail={setEmail}
      testEmail={testEmail}
      setReplyTo={async () => answer ?? { host }}
      clearReplyTo={async () => answer ?? { host }}
      onView={onView}
      onDelete={onDelete}
      onReply={onReply}
    />,
  );
  return { change, onChanged, setOwn, onView, onDelete, onReply };
}
const rows = () => [...document.querySelectorAll(".household-row")].map((row) => row.textContent);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test('the list of households has the title "The guest list"', () => {
  panel();
  expect(document.querySelector(".households-head .links-title")?.textContent).toBe("The guest list");
});

test("each household is in the list once, with where its reply stands, and one that is not on the list says so when opened", () => {
  panel();
  expect(rows()).toEqual(["CedarNo reply yet", "BirchComing, 2", "RowanNot coming"]);
  fireEvent.click(screen.getByRole("button", { name: /^Rowan/ }));
  expect(card("Rowan")?.querySelector(".household-off")?.textContent).toBe("Not on your list.");
  expect(card("Birch")?.querySelector(".household-off")).toBeNull();
});

const tiles = () => [...document.querySelectorAll(".tiles li")].map((tile) => tile.textContent);

test("Replies is who is coming: four number tiles, who has not replied, and nothing of the menu or the questions", () => {
  const said = [{ answer: "yes", households: 1 }];
  panel(aHost({ counts: [{ key: "q-stay", words: "Will you stay over?", said, none: 0 }] }));
  expect(tiles()).toEqual(["2 replied", "1 coming", "1 not coming", "2 people"]);
  expect(document.querySelector(".tiles .people")?.textContent).toBe("2 people");
  // How many have not replied, and no chip of each name: the list under it shows each of them.
  expect(document.querySelector(".invited-line")?.textContent).toBe("2 invited. 1 still to reply.");
  expect(document.querySelectorAll(".invited-line .name-chip")).toHaveLength(0);
  // The dishes nobody brings yet are the Menu panel's, and the answers to a question are counted in Questions.
  const panelText = document.querySelector(".hostpanel")?.textContent ?? "";
  for (const gone of ["Still open", "Mashed potatoes", "Rolls and butter", "Will you stay over?"]) expect(panelText).not.toContain(gone);
  expect(document.querySelector("progress")).toBeNull();
});

// The lines of each card, as "label: words".
const lines = (card: Element | null) =>
  [...(card?.querySelectorAll(".household-reply > div") ?? [])].map(
    (line) => `${line.querySelector("dt")?.textContent}: ${[...line.querySelectorAll("dd")].map((one) => one.textContent).join(" / ")}`,
  );
const card = (household: string) =>
  [...document.querySelectorAll(".households > li")].find((one) => one.querySelector(".household-name")?.textContent === household) ?? null;

test("each family is one row and a button, closed at first; a tap opens its whole reply, and another closes it", () => {
  const birch = aHousehold("Birch", { coming: true });
  if (birch.reply)
    Object.assign(birch.reply, {
      food_note: "No nuts",
      answers: { "q-stay": "yes" },
      brings: ["Salad", "Glazed ham"],
      replied: "2026-10-03",
    });
  const maple = aHousehold("Maple", { coming: true });
  if (maple.reply) Object.assign(maple.reply, { names: "", brings: [] });
  panel(aHost({ households: [aHousehold("Cedar"), birch, maple, aHousehold("Rowan", { coming: false })] }));
  // Closed: one line each, with where the reply stands.
  expect(rows()).toEqual(["CedarNo reply yet", "BirchComing, 2", "MapleComing, 2", "RowanNot coming"]);
  expect(document.querySelectorAll(".household-reply")).toHaveLength(0);
  // Every row is the same kind of control: a button that says whether it is open. No row holds another button.
  expect(
    [...document.querySelectorAll(".households > li")].map((one) => one.querySelector("button")?.getAttribute("aria-expanded")),
  ).toEqual(["false", "false", "false", "false"]);
  expect(document.querySelectorAll(".households button")).toHaveLength(4);
  for (const name of ["Birch", "Maple", "Rowan"]) fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
  expect(screen.getByRole("button", { name: /^Birch/ }).getAttribute("aria-expanded")).toBe("true");
  expect(lines(card("Birch"))).toEqual([
    "Names: Karl and Ute",
    "Bringing: Salad, Glazed ham",
    "Allergies: No nuts",
    "Will you stay over?: Yes",
    "Replied: Oct 3",
  ]);
  // No names given, nothing brought, and no allergy: each says so.
  expect(lines(card("Maple"))).toEqual(["Names: not given", "Bringing: nothing yet", "Allergies: none given", "Replied: Oct 12"]);
  expect(lines(card("Rowan"))).toEqual(["Replied: Oct 12"]);
  // A family with no reply yet opens to one way on: the host's reply for it. No View, and no line that repeats its pill.
  fireEvent.click(screen.getByRole("button", { name: /^Cedar/ }));
  expect(screen.getByRole("button", { name: /^Cedar/ }).getAttribute("aria-expanded")).toBe("true");
  expect(lines(card("Cedar"))).toEqual([]);
  expect(card("Cedar")?.textContent).toBe("CedarNo reply yetReply for them");
  expect(
    [...(card("Cedar")?.querySelectorAll("button:not(.household-row)") ?? [])].map((button) => [
      button.textContent,
      button.getAttribute("aria-label"),
    ]),
  ).toEqual([["Reply for them", "Reply for the Cedar family"]]);
  // A second tap closes a card.
  fireEvent.click(screen.getByRole("button", { name: /^Birch/ }));
  expect(lines(card("Birch"))).toEqual([]);
});

test("Open all and Edit are side by side in the guest list's head, Open all first; a filter's line stays under it", () => {
  panel(aHost({ households: [aHousehold("Cedar"), aHousehold("Birch", { coming: true })] }));
  const head = document.querySelector(".households-head");
  const actions = [...(head?.querySelectorAll(".list-actions > button") ?? [])].map((button) => button.textContent);
  expect(actions).toEqual(["Open all", "Edit"]);
  fireEvent.click(screen.getByRole("button", { name: /^1 coming$/ }));
  expect(head?.textContent).not.toContain("Showing");
  expect(document.querySelector(".list-tools .showing")?.textContent).toBe("Showing 1 coming. Show all");
});

test("Open all opens every card with a reply, and Close all closes them", () => {
  panel(aHost({ households: [aHousehold("Cedar"), aHousehold("Birch", { coming: true }), aHousehold("Rowan", { coming: false })] }));
  press("Open all");
  expect(document.querySelectorAll(".household-reply")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Open all" })).toBeNull();
  // One closed by hand: the button opens all again.
  fireEvent.click(screen.getByRole("button", { name: /^Birch/ }));
  press("Open all");
  expect(document.querySelectorAll(".household-reply")).toHaveLength(2);
  press("Close all");
  expect(document.querySelectorAll(".household-reply")).toHaveLength(0);
});

test("Open all leaves a row open that the host opened, also one with no reply yet; Close all closes it too", () => {
  panel(aHost({ households: [aHousehold("Cedar"), aHousehold("Birch", { coming: true }), aHousehold("Rowan", { coming: false })] }));
  fireEvent.click(screen.getByRole("button", { name: /^Cedar/ }));
  press("Open all");
  expect(buttonsOf("Cedar")).toEqual([["Reply for them", "Reply for the Cedar family"]]);
  expect(document.querySelectorAll(".household-reply")).toHaveLength(2);
  press("Close all");
  expect(document.querySelectorAll(".household-reply")).toHaveLength(0);
  expect(buttonsOf("Cedar")).toEqual([]);
});

test("Open all opens every card with a reply, also those a filter does not show; an open card stays open through a filter", () => {
  panel(aHost({ households: [aHousehold("Cedar"), aHousehold("Birch", { coming: true }), aHousehold("Rowan", { coming: false })] }));
  fireEvent.click(screen.getByRole("button", { name: /^1 coming$/ }));
  press("Open all");
  press("Show all");
  expect(document.querySelectorAll(".household-reply")).toHaveLength(2);
  // Rowan closed, filtered away, and shown again: closed. Birch, open: open.
  fireEvent.click(screen.getByRole("button", { name: /^Rowan/ }));
  fireEvent.click(screen.getByRole("button", { name: /^1 coming$/ }));
  press("Show all");
  expect([card("Birch"), card("Rowan")].map((one) => one?.querySelector(".household-reply") !== null)).toEqual([true, false]);
});

test("with a filter on, the arrows move a family in the whole list", () => {
  panel(
    aHost({
      households: [aHousehold("Cedar"), aHousehold("Maple"), aHousehold("Birch", { coming: true })],
      waiting: ["Cedar", "Maple"],
      listed: 3,
    }),
  );
  press("Edit");
  fireEvent.click(screen.getByRole("button", { name: /^1 coming$/ }));
  // Birch is the only card shown, and the last of the list: it can go up, not down.
  expect(
    screen
      .getAllByRole("button", { name: /^Move/ })
      .map((button) => [button.getAttribute("aria-label"), (button as HTMLButtonElement).disabled]),
  ).toEqual([
    ["Move Birch up", false],
    ["Move Birch down", true],
  ]);
});

// The buttons under an open row, as [words, spoken name], in the order they come.
const buttonsOf = (household: string) =>
  [...(card(household)?.querySelectorAll("button:not(.household-row)") ?? [])].map((button) => [
    button.textContent,
    button.getAttribute("aria-label"),
  ]);

test("an open reply has See what they see and, when coming, Send their reminder; then Delete their reply; none is View", () => {
  const { onView, onDelete } = panel(
    aHost({ households: [aHousehold("Cedar"), aHousehold("Birch", { coming: true }), aHousehold("Rowan", { coming: false })] }),
  );
  press("Open all");
  expect(buttonsOf("Birch")).toEqual([
    ["See what they see", "See what the Birch family sees"],
    ["Send their reminder", "Send the Birch family their reminder"],
    ["Delete their reply", "Delete the Birch reply"],
  ]);
  expect(buttonsOf("Rowan")).toEqual([
    ["See what they see", "See what the Rowan family sees"],
    ["Delete their reply", "Delete the Rowan reply"],
  ]);
  // Delete is on a line of its own, under the others.
  expect(card("Birch")?.querySelector(".household-buttons .household-delete")).toBeNull();
  expect(card("Birch")?.querySelector(".household-buttons + .household-delete")).not.toBeNull();
  expect(screen.queryAllByRole("button", { name: /View/ }).filter((button) => button.closest(".households"))).toEqual([]);
  press("See what the Rowan family sees");
  press("Delete the Birch reply");
  expect([onView.mock.calls.map(([household]) => household.key), onDelete.mock.calls[0][0].key]).toEqual([["rowan"], "birch"]);
});

test("Reply for them, on a family not replied yet, asks host mode for the real form with its name; by the gathering's words", () => {
  const { onReply, onView } = panel();
  fireEvent.click(screen.getByRole("button", { name: /^Cedar/ }));
  press("Reply for the Cedar family");
  expect(onReply.mock.calls).toEqual([["Cedar"]]);
  expect(onView).not.toHaveBeenCalled();
  document.body.replaceChildren();
  panel(aHost({ event: { ...aHost().event, gathering: "friends" } }));
  fireEvent.click(screen.getByRole("button", { name: /^Cedar/ }));
  expect(buttonsOf("Cedar")).toEqual([["Reply for them", "Reply for Cedar"]]);
});

// headcount 0 on a Yes is the server's sign for "no number"; the line under the tiles counts those households.
test("a household coming that gave no number says Coming, with no count of 0", () => {
  const birch = aHousehold("Birch", { coming: true });
  panel(aHost({ households: [{ ...birch, reply: birch.reply && { ...birch.reply, headcount: 0 } }] }));
  expect(rows()).toEqual(["BirchComing"]);
});

test("the families that gave no number of people are said under the tiles", () => {
  panel();
  expect(screen.queryByText(/gave no number of people/)).toBeNull();
  document.body.replaceChildren();
  panel(aHost({ totals: { replied: 3, coming: 3, not_coming: 0, people: 4, guests: 4, no_number: 2 } }));
  expect(screen.getByText("2 families gave no number of people.")).toBeTruthy();
});

test("the line of who gave no number speaks the gathering's words, and a date says none: its guest is asked no number", () => {
  const totals = { replied: 2, coming: 2, not_coming: 0, people: 1, guests: 1, no_number: 2 };
  panel(aHost({ totals, event: { ...aHost().event, gathering: "friends" } }));
  expect(screen.getByText("2 guests gave no number of people.")).toBeTruthy();
  document.body.replaceChildren();
  // A date has one guest: with a second, the words are the friends' again (`wordsAt`).
  const date = { households: [aHousehold("Birch", { coming: true })], event: { ...aHost().event, gathering: "one" as const } };
  panel(aHost({ totals: { ...totals, replied: 1, coming: 1, no_number: 1 }, ...date }));
  expect(screen.queryByText(/gave no number/)).toBeNull();
});

test("the amber tile says what it counts: the people coming, and one person is a person", () => {
  panel(aHost({ totals: { replied: 1, coming: 1, not_coming: 0, people: 1, guests: 1, no_number: 0 } }));
  expect(tiles()).toEqual(["1 replied", "1 coming", "0 not coming", "1 person"]);
  expect(document.querySelector(".tiles .people")?.getAttribute("aria-label")).toBe("1 person coming");
  document.body.replaceChildren();
  panel();
  expect(document.querySelector(".tiles .people")?.getAttribute("aria-label")).toBe("2 people coming");
  // Three tiles of families are buttons that filter the list; the people at the table are a number.
  expect([...document.querySelectorAll(".tiles button")].map((tile) => tile.textContent)).toEqual([
    "2 replied",
    "1 coming",
    "1 not coming",
  ]);
});

const pressed = (tile: string) => screen.getByRole("button", { name: new RegExp(tile) }).getAttribute("aria-pressed");
test("a tile filters the guest list to its families; a second tap, or Show all, shows every family again", () => {
  panel(
    aHost({
      households: [
        aHousehold("Cedar"),
        aHousehold("Birch", { coming: true }),
        aHousehold("Maple", { coming: true }),
        aHousehold("Rowan", { coming: false }),
      ],
      totals: { replied: 3, coming: 2, not_coming: 1, people: 4, guests: 4, no_number: 0 },
      waiting: ["Cedar"],
      listed: 3,
    }),
  );
  const names = () => [...document.querySelectorAll(".households .household-name")].map((name) => name.textContent);
  const showing = () => document.querySelector(".showing")?.textContent;
  fireEvent.click(screen.getByRole("button", { name: /^2 coming$/ }));
  expect(names()).toEqual(["Birch", "Maple"]);
  expect(pressed("^2 coming")).toBe("true");
  expect(showing()).toBe("Showing 2 coming. Show all");
  // The host's own household is not a reply: it is not in a filtered list.
  expect(document.querySelector(".own-household")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /not coming$/ }));
  expect(names()).toEqual(["Rowan"]);
  expect([pressed("^2 coming"), pressed("not coming")]).toEqual(["false", "true"]);
  expect(showing()).toBe("Showing 1 not coming. Show all");
  fireEvent.click(screen.getByRole("button", { name: /replied$/ }));
  expect(names()).toEqual(["Birch", "Maple", "Rowan"]);
  expect(showing()).toBe("Showing 3 that replied. Show all");
  // A second tap on the same tile: every family.
  fireEvent.click(screen.getByRole("button", { name: /replied$/ }));
  expect(names()).toEqual(["Cedar", "Birch", "Maple", "Rowan"]);
  expect(showing()).toBe(undefined);
  // "1 still to reply": the invited families with no reply. Show all ends it.
  press("1 still to reply");
  expect(names()).toEqual(["Cedar"]);
  expect(showing()).toBe("Showing 1 still to reply. Show all");
  press("Show all");
  expect(names()).toHaveLength(4);
  expect(screen.getByRole("button", { name: "1 still to reply" }).getAttribute("aria-pressed")).toBe("false");
});

test("when every invited household has replied, the line says so", () => {
  panel(aHost({ waiting: [] }));
  expect(document.querySelector(".invited-line")?.textContent).toBe("2 invited. Every one has replied.");
});

test("with nothing invited, the line of the invited is left out, and the list says how to start", () => {
  panel(
    aHost({
      households: [],
      listed: 0,
      waiting: [],
      open_dishes: [],
      totals: { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 },
    }),
  );
  expect(tiles()).toEqual(["0 replied", "0 coming", "0 not coming", "0 people"]);
  expect(document.querySelector(".invited-line")).toBeNull();
  expect(screen.getByText(/No family is on your list/)).toBeTruthy();
});

test("the list opens read only: Edit shows the box, the arrows, and Remove; Done hides them", () => {
  panel();
  expect(screen.queryByLabelText("Last names of the families you invited")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Move|^Remove/ })).toBeNull();
  press("Edit");
  expect(screen.getByLabelText("Last names of the families you invited")).toBeTruthy();
  // Only an invited household moves or leaves the list. The first cannot go up, the last cannot go down.
  expect(
    screen
      .getAllByRole("button", { name: /^Move|^Remove/ })
      .map((button) => [button.getAttribute("aria-label"), (button as HTMLButtonElement).disabled]),
  ).toEqual([
    ["Move Cedar up", true],
    ["Move Cedar down", false],
    ["Remove Cedar from your list", false],
    ["Move Birch up", false],
    ["Move Birch down", true],
    ["Remove Birch from your list", false],
  ]);
  // The arrows and Remove are a row of their own at the card's foot, not in its line with the name.
  expect(card("Cedar")?.lastElementChild?.classList.contains("household-edit")).toBe(true);
  expect(card("Cedar")?.querySelector(".household-row .household-edit")).toBeNull();
  press("Done");
  expect(screen.queryByRole("button", { name: /^Move|^Remove/ })).toBeNull();
});

test("add, move, and remove each send one change, and the list is drawn from the answer", async () => {
  const after = aHost({ households: [aHousehold("Maple")] });
  const { change, onChanged } = panel(aHost(), { host: after });
  press("Edit");
  const box = screen.getByLabelText("Last names of the families you invited") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Maple, Oak" } });
  press("Add");
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(box.value).toBe("");
  press("Move Cedar down");
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
  press("Remove Birch from your list");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(3));
  expect(change.mock.calls.map((call) => call[0])).toEqual([{ add: "Maple, Oak" }, { move: "cedar", by: 1 }, { remove: "birch" }]);
  expect(onChanged.mock.calls[0][0]).toBe(after);
});

test("a name that is refused stays in the box, with the server's words", async () => {
  const { onChanged } = panel(aHost(), { refused: '"--" is not a name.' });
  press("Edit");
  const box = screen.getByLabelText("Last names of the families you invited") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "--" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe('"--" is not a name.'));
  expect(box.value).toBe("--");
  expect(onChanged).not.toHaveBeenCalled();
});

test("while one change is on its way, no other can be sent", async () => {
  let arrive: (answer: HostAnswer) => void = () => {};
  const change = mock((_change: InvitedChange) => new Promise<HostAnswer>((resolve) => (arrive = resolve)));
  const onChanged = mock((_host: Host) => {});
  render(
    <HouseholdsPanel
      host={aHost()}
      questions={builtIn}
      change={change}
      onChanged={onChanged}
      setOwn={async () => ({ host: aHost() })}
      setEmail={setEmail}
      testEmail={testEmail}
      setReplyTo={noAddress}
      clearReplyTo={noAddress}
      onView={() => {}}
      onDelete={() => {}}
      onReply={() => {}}
    />,
  );
  press("Edit");
  press("Move Cedar down");
  // Every control that changes the list waits.
  await waitFor(() => expect((screen.getByRole("button", { name: "Add" }) as HTMLButtonElement).disabled).toBe(true));
  expect(screen.getAllByRole("button", { name: /^Move|^Remove/ }).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
  press("Move Birch up");
  press("Remove Birch from your list");
  expect(change).toHaveBeenCalledTimes(1);
  arrive({ host: aHost() });
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect((screen.getByRole("button", { name: "Move Cedar down" }) as HTMLButtonElement).disabled).toBe(false);
});

test("a name typed while an add is on its way stays in the box when the late answer lands", async () => {
  let arrive: (answer: HostAnswer) => void = () => {};
  const change = mock((_change: InvitedChange) => new Promise<HostAnswer>((resolve) => (arrive = resolve)));
  const onChanged = mock((_host: Host) => {});
  render(
    <HouseholdsPanel
      host={aHost()}
      questions={builtIn}
      change={change}
      onChanged={onChanged}
      setOwn={async () => ({ host: aHost() })}
      setEmail={setEmail}
      testEmail={testEmail}
      setReplyTo={noAddress}
      clearReplyTo={noAddress}
      onView={() => {}}
      onDelete={() => {}}
      onReply={() => {}}
    />,
  );
  press("Edit");
  const box = screen.getByLabelText("Last names of the families you invited") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Maple" } });
  press("Add");
  fireEvent.change(box, { target: { value: "Oak" } });
  arrive({ host: aHost({ households: [aHousehold("Maple")] }) });
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(box.value).toBe("Oak");
});

// ---- The host's own household ----

const own = () => document.querySelector(".own-household")?.textContent;
const ownBox = () => screen.getByLabelText("How many people your own household is") as HTMLInputElement;

test("the host's own household is over the guest list, and the people at the table are the guests and it", () => {
  panel();
  // Not set: the line under the tiles says that it is not counted, and where to set it.
  expect(own()).toBe("Alderyour own householdnot set");
  expect(document.querySelector(".at-table")?.textContent).toBe(
    "2 guests. Your own household is not counted yet: Edit the guest list to set it.",
  );
  // It is not a row of the guest list: it is not a reply.
  expect(document.querySelectorAll(".households .household-row").length).toBe(3);
  document.body.replaceChildren();
  panel(
    aHost({
      own: { household: "Alder", headcount: 4, twice: null },
      totals: { replied: 2, coming: 1, not_coming: 1, people: 6, guests: 2, no_number: 0 },
    }),
  );
  expect(own()).toBe("Alderyour own household4 people");
  expect(tiles().at(-1)).toBe("6 people");
  expect(document.querySelector(".at-table")?.textContent).toBe("2 guests, and 4 of your own household.");
  document.body.replaceChildren();
  panel(
    aHost({
      own: { household: "Alder", headcount: 4, twice: null },
      totals: { replied: 1, coming: 1, not_coming: 0, people: 5, guests: 1, no_number: 0 },
    }),
  );
  expect(document.querySelector(".at-table")?.textContent).toBe("1 guest, and 4 of your own household.");
});

test("behind Edit the host types the number: saved on leaving the box or Enter, an empty box takes it away", async () => {
  const { setOwn } = panel();
  expect(screen.queryByLabelText("How many people your own household is")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(ownBox().value).toBe("");
  // Leaving the box as it is sends nothing.
  fireEvent.blur(ownBox());
  expect(setOwn).not.toHaveBeenCalled();
  fireEvent.change(ownBox(), { target: { value: "4" } });
  fireEvent.keyDown(ownBox(), { key: "Enter" });
  await waitFor(() => expect(setOwn).toHaveBeenCalledTimes(1));
  expect(setOwn.mock.calls[0][0]).toBe(4);
});

test("a number that is set can be taken away, and the same number again sends nothing", async () => {
  const { setOwn } = panel(aHost({ own: { household: "Alder", headcount: 4, twice: null } }));
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(ownBox().value).toBe("4");
  fireEvent.change(ownBox(), { target: { value: "4" } });
  fireEvent.blur(ownBox());
  expect(setOwn).not.toHaveBeenCalled();
  fireEvent.change(ownBox(), { target: { value: "" } });
  fireEvent.blur(ownBox());
  await waitFor(() => expect(setOwn).toHaveBeenCalledTimes(1));
  expect(setOwn.mock.calls[0][0]).toBeNull();
});

test("a number the server refuses says why, and what was typed stays in the box", async () => {
  const { onChanged } = panel(aHost(), { refused: "Please type a number of people from 1 to 99." });
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(ownBox(), { target: { value: "150" } });
  fireEvent.blur(ownBox());
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Please type a number of people from 1 to 99."));
  expect(ownBox().value).toBe("150");
  expect(onChanged).not.toHaveBeenCalled();
});

test("while the number is on its way the box is off, and Enter followed by leaving the box sends it once", async () => {
  let arrive: (answer: HostAnswer) => void = () => {};
  const setOwn = mock((_headcount: number | null) => new Promise<HostAnswer>((resolve) => (arrive = resolve)));
  render(
    <HouseholdsPanel
      host={aHost()}
      questions={builtIn}
      change={async () => ({ host: aHost() })}
      onChanged={() => {}}
      setOwn={setOwn}
      setEmail={setEmail}
      testEmail={testEmail}
      setReplyTo={noAddress}
      clearReplyTo={noAddress}
      onView={() => {}}
      onDelete={() => {}}
      onReply={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(ownBox(), { target: { value: "4" } });
  fireEvent.keyDown(ownBox(), { key: "Enter" });
  await waitFor(() => expect(ownBox().disabled).toBe(true));
  fireEvent.blur(ownBox());
  expect(setOwn).toHaveBeenCalledTimes(1);
  arrive({ host: aHost({ own: { household: "Alder", headcount: 4, twice: null } }) });
  await waitFor(() => expect(ownBox().disabled).toBe(false));
  expect(setOwn).toHaveBeenCalledTimes(1);
});

test("a reply with the host's own name: the server's warning stands under the line of the two parts", () => {
  panel();
  expect(document.querySelector(".own-twice")).toBeNull();
  document.body.replaceChildren();
  const twice =
    "The Alder reply (3 people) has your own household's name. If it is your own household, it is counted twice: take your own number away, or delete that reply.";
  panel(aHost({ own: { household: "Alder", headcount: 4, twice } }));
  expect(document.querySelector(".at-table + .own-twice")?.textContent).toBe(twice);
  // A screen reader is told: it is an alert, not only a line in a colour.
  expect(screen.getByRole("alert").textContent).toBe(twice);
});

test("the host of one invitation has no email switch, which mails the admin's inbox, and gives an address of its own", () => {
  panel(aHost({ admin: false, email: null }));
  expect(screen.queryByRole("checkbox", { name: "Email me when a family replies" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Send a test email" })).toBeNull();
  expect(screen.getByRole("group", { name: "Email me when a family replies" })).toBeTruthy();
  expect(screen.getByLabelText("Your email address")).toBeTruthy();
  document.body.replaceChildren();
  panel();
  expect(screen.getByRole("checkbox", { name: "Email me when a family replies" })).toBeTruthy();
  expect(screen.queryByLabelText("Your email address")).toBeNull();
});

test("with no food, the people tile still says people, and a reply shows no Bringing", () => {
  const host = aHost();
  panel({ ...host, event: { ...host.event, meal: "none" } });
  expect(tiles()).toEqual(["2 replied", "1 coming", "1 not coming", "2 people"]);
  expect(document.querySelector(".tiles .people")?.getAttribute("aria-label")).toBe("2 people coming");
  fireEvent.click(screen.getByRole("button", { name: /^Birch/ }));
  expect(lines(card("Birch"))).toEqual(["Names: Karl and Ute", "Replied: Oct 12"]);
});

test("with no food, a reply's kept allergy note is not shown; with a meal it shows, and it comes back when the food does", () => {
  const birch = aHousehold("Birch", { coming: true });
  if (birch.reply) birch.reply.food_note = "No nuts";
  const host = aHost({ households: [birch] });
  const open = (meal: Host["event"]["meal"]) => {
    document.body.replaceChildren();
    panel({ ...host, event: { ...host.event, meal } });
    fireEvent.click(screen.getByRole("button", { name: /^Birch/ }));
    return lines(card("Birch"));
  };
  expect(open("none")).not.toContain("Allergies: No nuts");
  expect(open("none").some((line) => line.startsWith("Allergies"))).toBe(false);
  expect(open("dinner")).toContain("Allergies: No nuts");
  expect(open("none").some((line) => line.startsWith("Allergies"))).toBe(false);
  expect(open("brunch")).toContain("Allergies: No nuts");
});

test("for friends and one person, the guest list's words name guests, not families", () => {
  const event = { ...aHost().event, gathering: "friends" as const };
  panel(aHost({ event, households: [aHousehold("Birch", { coming: true })] }));
  press("Open all");
  expect(screen.getByRole("button", { name: "See what Birch sees" })).toBeTruthy();
  press("Edit");
  const box = screen.getByLabelText("Names of the guests you invited") as HTMLInputElement;
  expect(box.placeholder).toBe("Anna, Ben");
  expect(screen.getByText("The list is for you. Any guest with the link can reply, on the list or not.")).toBeTruthy();
});

// ---- One word for one count, and the gathering's words (the UX review of 2026-11-25, items 1, 13, 14, 10) ----

const tileWords = () => [...document.querySelectorAll(".tiles li span")].map((word) => word.textContent);

test("each tile has a word of its own, with food and with no food: the fourth says people", () => {
  for (const meal of ["dinner", "none"] as const) {
    panel(aHost({ event: { ...aHost().event, meal } }));
    expect(tileWords()).toEqual(["replied", "coming", "not coming", "people"]);
    expect(document.querySelector(".tiles .people")?.getAttribute("aria-label")).toBe("2 people coming");
    document.body.replaceChildren();
  }
});

test('"not on your list" shows only when the host has a list', () => {
  const unlisted = [aHousehold("Birch", { coming: true, invited: false }), aHousehold("Rowan", { coming: false, invited: false })];
  const offList = () => [...document.querySelectorAll(".household-off")].map((line) => line.textContent);
  panel(aHost({ households: unlisted, listed: 0, waiting: [] }));
  press("Open all");
  expect(offList()).toEqual([]);
  document.body.replaceChildren();
  panel(aHost({ households: [aHousehold("Cedar"), ...unlisted], listed: 1, waiting: ["Cedar"] }));
  // The closed rows keep to one line: the mark is in the open row.
  expect(rows()).toEqual(["CedarNo reply yet", "BirchComing, 2", "RowanNot coming"]);
  press("Open all");
  expect(offList()).toEqual(["Not on your list.", "Not on your list."]);
});

// A date's host of one invitation: one guest has replied, and the host gave no list.
const forOne = (change: Partial<Host> = {}) =>
  aHost({
    event: { ...aHost().event, gathering: "one" },
    admin: false,
    email: null,
    households: [aHousehold("Birch", { coming: true, invited: false })],
    listed: 0,
    waiting: [],
    totals: { replied: 1, coming: 1, not_coming: 0, people: 1, guests: 1, no_number: 0 },
    ...change,
  });
const panelText = () => document.querySelector(".hostpanel")?.textContent ?? "";

// Every word of the panel, and every name a screen reader says for a control in it.
const panelWords = () =>
  [
    panelText(),
    ...[...document.querySelectorAll(".hostpanel [aria-label], .hostpanel input")].map((one) => one.getAttribute("aria-label") ?? ""),
  ]
    .join(" ")
    .concat(" ", [...document.querySelectorAll(".hostpanel input")].map((box) => box.getAttribute("placeholder") ?? "").join(" "));

test("for just one person with one guest, Replies is that guest: no tiles, no count line, no own row, no Still to reply, no Open all", () => {
  const twice =
    "The Birch reply (1 person) has your own name. If it is you, you are counted twice: take your own number away, or delete that reply.";
  panel(forOne({ own: { household: "Alder", headcount: 1, twice } }));
  expect(document.querySelector(".tiles")).toBeNull();
  expect(document.querySelector(".at-table")).toBeNull();
  expect(document.querySelector(".own-household")).toBeNull();
  // No count is shown, so a warning about the count has nothing to warn of.
  expect(document.querySelector(".own-twice")).toBeNull();
  expect(screen.queryByRole("button", { name: "Open all" })).toBeNull();
  expect(rows()).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Reply for your guest" })).toBeNull();
  expect(screen.getByRole("group", { name: "Email me when they reply" })).toBeTruthy();
  expect(panelWords()).not.toMatch(/household|famil|not set|Edit to add yourself/i);
  // Behind Edit: the guest's name, and no number of the host's own.
  press("Edit");
  expect(screen.queryByLabelText("How many of you are coming")).toBeNull();
  expect(screen.getByLabelText("Your guest's name")).toBeTruthy();
  expect(panelWords()).not.toMatch(/household|famil|not set|Edit to add yourself/i);
  // The guest is on the list and has not replied: no line of who is still to reply, for a list of one.
  document.body.replaceChildren();
  panel(
    forOne({
      households: [aHousehold("Sam")],
      listed: 1,
      waiting: ["Sam"],
      totals: { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 },
    }),
  );
  expect(document.querySelector(".tiles")).toBeNull();
  expect(document.querySelector(".invited-line")).toBeNull();
  expect(screen.queryByRole("button", { name: /still to reply/i })).toBeNull();
  expect(rows()).toEqual(["SamNo reply yet"]);
  // No guest yet: the line says so for one guest.
  document.body.replaceChildren();
  panel(forOne({ households: [], totals: { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 } }));
  expect(document.querySelector(".tiles")).toBeNull();
  expect(panelText()).toContain("No reply yet, and no name on your list. Edit adds your guest's name.");
});

test("for just one person, a second household brings the whole head back, in the friends' words", () => {
  panel(
    forOne({
      households: [aHousehold("Birch", { coming: true, invited: false }), aHousehold("Rowan", { coming: true, invited: false })],
      totals: { replied: 2, coming: 2, not_coming: 0, people: 2, guests: 2, no_number: 0 },
    }),
  );
  expect(tiles()).toHaveLength(4);
  expect(screen.getByRole("button", { name: "Reply for a guest" })).toBeTruthy();
  expect(own()).toBe("Alderyounot set");
  expect(document.querySelector(".at-table")?.textContent).toBe("2 guests. You are not counted yet: Edit the guest list to set it.");
  expect(screen.getByRole("group", { name: "Email me when a guest replies" })).toBeTruthy();
});

test("for friends, Replies says you, never household, in its words and in its controls' names", () => {
  const friends = { ...aHost().event, gathering: "friends" as const };
  panel(aHost({ event: friends }));
  expect(own()).toBe("Alderyounot set");
  expect(document.querySelector(".at-table")?.textContent).toBe("2 guests. You are not counted yet: Edit the guest list to set it.");
  expect(panelWords()).not.toMatch(/household|famil/i);
  press("Edit");
  expect(screen.getByLabelText("How many of you are coming")).toBeTruthy();
  expect(panelWords()).not.toMatch(/household|famil/i);
  document.body.replaceChildren();
  panel(
    aHost({
      event: friends,
      own: { household: "Alder", headcount: 1, twice: null },
      totals: { replied: 2, coming: 1, not_coming: 1, people: 3, guests: 2, no_number: 0 },
    }),
  );
  expect(document.querySelector(".at-table")?.textContent).toBe("2 guests, and you.");
  document.body.replaceChildren();
  panel(
    aHost({
      event: friends,
      own: { household: "Alder", headcount: 2, twice: null },
      totals: { replied: 2, coming: 1, not_coming: 1, people: 4, guests: 2, no_number: 0 },
    }),
  );
  expect(own()).toBe("Alderyou2 people");
  expect(document.querySelector(".at-table")?.textContent).toBe("2 guests, and 2 of you.");
});

test("for friends, the email is about a guest's reply", () => {
  const friends = { ...aHost().event, gathering: "friends" as const };
  panel(aHost({ event: friends }));
  expect(screen.getByLabelText("Email me when a guest replies")).toBeTruthy();
  document.body.replaceChildren();
  panel(aHost({ event: friends, admin: false, email: null }));
  expect(screen.getByRole("group", { name: "Email me when a guest replies" })).toBeTruthy();
});

test("Replies has the gathering's Reply for button under the tiles: a tap asks host mode for the form", () => {
  const { onReply } = panel();
  press("Reply for a family");
  // The empty form: no name.
  expect(onReply.mock.calls).toEqual([[]]);
  document.body.replaceChildren();
  panel(forOne({ households: [] }));
  expect(screen.getByRole("button", { name: "Reply for your guest" })).toBeTruthy();
});

test("for just one person, an opened reply has no Names line: the form asks that guest no names", () => {
  panel(forOne());
  fireEvent.click(screen.getByRole("button", { name: /^Birch/ }));
  expect(lines(card("Birch")).filter((line) => line.startsWith("Names"))).toEqual([]);
  expect(lines(card("Birch"))).toContain("Replied: Oct 12");
});

test("for just one person with the guest in the list, the button over the list is gone, before the reply and after it; the row's button replies, with the name", () => {
  const { onReply } = panel(forOne({ households: [aHousehold("Sam")], listed: 1, waiting: ["Sam"] }));
  expect(screen.queryByRole("button", { name: "Reply for your guest" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Sam/ }));
  expect(buttonsOf("Sam")).toEqual([["Reply for them", "Reply for Sam"]]);
  expect(screen.getAllByRole("button", { name: /^Reply for/ })).toHaveLength(1);
  press("Reply for Sam");
  expect(onReply.mock.calls).toEqual([["Sam"]]);
  // The guest has replied: the button over the list does not come back.
  document.body.replaceChildren();
  panel(forOne({ households: [aHousehold("Sam", { coming: true })], listed: 1 }));
  expect(screen.queryByRole("button", { name: "Reply for your guest" })).toBeNull();
  // With no guest yet, the button over the list is the one way to reply.
  document.body.replaceChildren();
  panel(forOne({ households: [] }));
  expect(screen.getByRole("button", { name: "Reply for your guest" })).toBeTruthy();
});

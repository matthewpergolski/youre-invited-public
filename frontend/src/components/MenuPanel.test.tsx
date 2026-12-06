import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Host, HostAnswer, MenuChange } from "../api/client";
import { aHost } from "../made-up";
import { MenuPanel } from "./MenuPanel";

function panel(answer?: HostAnswer) {
  const host = aHost();
  const change = mock(async (_change: MenuChange): Promise<HostAnswer> => answer ?? { host });
  const onChanged = mock((_host: Host) => {});
  render(
    <MenuPanel
      meal="dinner"
      menu={host.menu}
      stillOpen={host.open_dishes.length}
      drawings={host.drawings}
      change={change}
      onChanged={onChanged}
    />,
  );
  return { change, onChanged };
}
// One that answers when the test says so.
function slow() {
  let arrive: (answer: HostAnswer) => void = () => {};
  const change = mock((_change: MenuChange) => new Promise<HostAnswer>((resolve) => (arrive = resolve)));
  render(<MenuPanel meal="dinner" menu={aHost().menu} stillOpen={2} drawings={aHost().drawings} change={change} onChanged={() => {}} />);
  return { change, arrive: (answer: HostAnswer) => arrive(answer) };
}
const dishOf = (card: Element | null | undefined) => card?.querySelector(".menu-dish")?.textContent;
// Each card as its name, then its marks: "yours", the households (on "Other", each with what it typed), and "+".
const cards = () =>
  [...document.querySelectorAll(".menu-card")].map((card) =>
    [
      dishOf(card),
      ...[...card.querySelectorAll(".menu-yours, .menu-by, .menu-what")].map((mark) => mark.textContent),
      card.querySelector(".menu-several") ? "+" : "",
    ]
      .filter(Boolean)
      .join(" | "),
  );
const card = (name: string) => [...document.querySelectorAll(".menu-card")].find((one) => dishOf(one) === name) as HTMLElement;
const tap = (name: string) => fireEvent.click(card(name));
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const picture = (name: string) => card(name).querySelector("svg")?.innerHTML;
const sent = (change: ReturnType<typeof panel>["change"]) => change.mock.calls.map((call) => call[0]);
const COUNT = "1 of 5 still open: show only these";
const why = () => document.querySelector(".menu-controls [role=status]")?.textContent;
const busy = () => (screen.getByLabelText("We are bringing it") as HTMLInputElement).disabled;

test("a tap on the count shows only the dishes that nobody brings yet; then it says Show all dishes, and a tap shows all again", () => {
  panel();
  // The words on the button are the count; its full name says what a tap does.
  const count = button("1 of 5 still open: show only these");
  expect(count.textContent).toBe("1 of 5 still open");
  const said = () => screen.getByRole("status").textContent;
  expect(said()).toBe("");
  fireEvent.click(count);
  // Not the host's own, not one a family brings, not "Other": the dish with no home. As many cards as the count says.
  expect(cards()).toEqual(["Rolls and butter"]);
  // On, its words say what the next tap does, in the same place: a change that can be seen, not a thicker line.
  expect(screen.queryByRole("button", { name: COUNT })).toBeNull();
  expect(button("Show all dishes").className).toBe("open-count");
  // The line is in a place that a screen reader says when it changes.
  expect(said()).toBe("Only the dishes that nobody brings yet.");
  press("Show all dishes");
  expect(cards().length).toBe(6);
  expect(said()).toBe("");
});

test("with Edit every dish shows and the count is plain words; when every dish has a home there is nothing to tap", () => {
  panel();
  fireEvent.click(button(COUNT));
  press("Edit");
  // A dish is changed in the full list: the filter is off, and the count is not a button.
  expect(cards().slice(0, 5)).toEqual([
    "Roast chicken | yours",
    "Gravy | yours",
    "Salad | Birch",
    "Rolls and butter",
    "Drinks | Birch | Cedar | +",
  ]);
  expect(screen.queryByRole("button", { name: COUNT })).toBeNull();
  expect(document.querySelector(".open-count")?.textContent).toBe("1 of 5 still open");
  // Done: all the dishes again, not the filter of before.
  press("Done");
  expect(cards().length).toBe(6);
  expect(button(COUNT).textContent).toBe("1 of 5 still open");
});

test("when the last open dish finds a home while the switch is on, every dish shows again and nothing says to tap", () => {
  const host = aHost();
  const props = { drawings: host.drawings, change: async () => ({ host }), onChanged: () => {} };
  const { rerender } = render(<MenuPanel meal="dinner" menu={host.menu} stillOpen={1} {...props} />);
  fireEvent.click(button(COUNT));
  expect(cards()).toEqual(["Rolls and butter"]);
  // A reply comes in: the Cedar family brings the rolls. The host's data is new, and the panel is the same one.
  const taken = host.menu.map((dish) => (dish.label === "Rolls and butter" ? { ...dish, brought_by: ["Cedar"] } : dish));
  rerender(<MenuPanel meal="dinner" menu={taken} stillOpen={0} {...props} />);
  expect(cards().length).toBe(6);
  expect(document.querySelector(".open-count")?.textContent).toBe("every dish has a home");
  expect(screen.queryByRole("button", { name: /still open/ })).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("");
});

test("a dish that two families bring has a mark for each, its whole name in its words and its title", () => {
  const host = aHost();
  const LONG = "Vanderhoeven-Oppenheimer-Castellanos";
  const menu = host.menu.map((dish) => (dish.label === "Rolls and butter" ? { ...dish, shared: true, brought_by: [LONG, "Cedar"] } : dish));
  render(
    <MenuPanel meal="dinner" menu={menu} stillOpen={0} drawings={host.drawings} change={async () => ({ host })} onChanged={() => {}} />,
  );
  const marks = [...card("Rolls and butter").querySelectorAll(".menu-by")];
  expect(marks.map((mark) => [mark.textContent, mark.getAttribute("title")])).toEqual([
    [LONG, LONG],
    ["Cedar", "Cedar"],
  ]);
});

// Without Edit, the box under a row that names each household that brings the open card's dish, and the cards that open one.
const names = () => [...document.querySelectorAll(".menu-names li")].map((name) => name.textContent);
const opens = () => [...document.querySelectorAll("button.menu-card")].map(dishOf);

test("without Edit, a tap on a dish that households bring shows each whole name under its row, and a second tap closes them", () => {
  const host = aHost();
  const LONG = "Vanderhoeven-Oppenheimer-Castellanos";
  const menu = host.menu.map((dish) => (dish.label === "Rolls and butter" ? { ...dish, shared: true, brought_by: [LONG, "Cedar"] } : dish));
  render(
    <MenuPanel meal="dinner" menu={menu} stillOpen={0} drawings={host.drawings} change={async () => ({ host })} onChanged={() => {}} />,
  );
  // Only a card that names a household opens; a card with no household, and "Other" with none, stay plain.
  expect(opens()).toEqual(["Salad", "Rolls and butter", "Drinks"]);
  expect(document.querySelector(".menu-names")).toBeNull();
  // The names come right after the card, each whole, in the server's order. The grid puts them under the card's row
  // (a browser test checks it: the row's length is the page's).
  tap("Rolls and butter");
  expect(card("Rolls and butter").getAttribute("aria-expanded")).toBe("true");
  expect(dishOf(document.querySelector(".menu-names")?.previousElementSibling)).toBe("Rolls and butter");
  expect(document.querySelector(".menu-names")?.textContent).toContain("Who brings it");
  expect(names()).toEqual([LONG, "Cedar"]);
  // Nothing to change here: no box and no switch.
  expect(document.querySelector(".hostpanel input")).toBeNull();
  // A tap on another dish moves the names: one card is open at a time.
  tap("Drinks");
  expect(document.querySelectorAll(".menu-names").length).toBe(1);
  expect(card("Rolls and butter").getAttribute("aria-expanded")).toBe("false");
  expect(names()).toEqual(["Birch", "Cedar"]);
  tap("Drinks");
  expect(document.querySelector(".menu-names")).toBeNull();
  // Edit closes the names, and a tap there opens the dish's controls, as before.
  tap("Salad");
  expect(dishOf(document.querySelector(".menu-names")?.previousElementSibling)).toBe("Salad");
  press("Edit");
  expect(document.querySelector(".menu-names")).toBeNull();
  tap("Salad");
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Salad");
  expect(document.querySelector(".menu-names")).toBeNull();
  // Done closes the controls, and no names are open.
  press("Done");
  expect(document.querySelector(".menu-controls, .menu-names")).toBeNull();
});

test("a tap on the count closes the names that were open", () => {
  panel();
  tap("Salad");
  expect(names()).toEqual(["Birch"]);
  press(COUNT);
  expect(document.querySelector(".menu-names")).toBeNull();
  press("Show all dishes");
  expect(document.querySelector(".menu-names")).toBeNull();
});

test("the Other card says what each family brings: a line for each, the family and what it typed", () => {
  const host = aHost();
  const menu = host.menu.map((dish) =>
    dish.key === "other" ? { ...dish, brought_by: ["Yellich", "Birch", "Rowan"], typed: ["Beer", "<b>Cider</b>", ""] } : dish,
  );
  render(
    <MenuPanel meal="dinner" menu={menu} stillOpen={2} drawings={host.drawings} change={async () => ({ host })} onChanged={() => {}} />,
  );
  // A family that typed nothing shows its name alone. What a family typed is text, whatever it looks like.
  expect(cards().at(-1)).toBe("Other | Yellich | Beer | Birch | <b>Cider</b> | Rowan | +");
  expect(card("Other").querySelector("b")).toBeNull();
  // The family's name is the mark, as on every card; what it brings is plain words under it, not a part of the mark.
  expect([...card("Other").querySelectorAll(".menu-by")].map((mark) => mark.textContent)).toEqual(["Yellich", "Birch", "Rowan"]);
  expect([...card("Other").querySelectorAll(".menu-by")].map((mark) => mark.getAttribute("title"))).toEqual(["Yellich", "Birch", "Rowan"]);
  expect([...card("Other").querySelectorAll(".menu-what")].map((words) => words.textContent)).toEqual(["Beer", "<b>Cider</b>"]);
  expect(card("Other").className).toContain("brought");
  // Without Edit, a tap shows each whole name, with what the household typed beside it.
  tap("Other");
  expect(names()).toEqual(["Yellich: Beer", "Birch: <b>Cider</b>", "Rowan"]);
  // With Edit, "Other" is still not a dish to change, and it still says who brings what.
  press("Edit");
  expect(card("Other").tagName).toBe("DIV");
  expect(cards().at(-1)).toBe("Other | Yellich | Beer | Birch | <b>Cider</b> | Rowan | +");
});

test("the panel is a card for each dish in order, Other last, each with its picture and one mark at most", () => {
  panel();
  expect(cards()).toEqual([
    "Roast chicken | yours",
    "Gravy | yours",
    "Salad | Birch",
    "Rolls and butter",
    "Drinks | Birch | Cedar | +",
    "Other | +",
  ]);
  // A dish nobody brings yet has no mark, and no card says so in words.
  expect(document.querySelector(".menu-cards")?.textContent).not.toContain("nobody yet");
  expect(card("Roast chicken").className).toContain("yours");
  expect(card("Salad").className).toContain("brought");
  // The plus says what it means to a screen reader. "Other" is for several families always, and has the plus too.
  expect(card("Drinks").querySelector(".menu-several")?.getAttribute("aria-label")).toBe("several families may bring it");
  expect(card("Other").querySelector(".menu-several")?.getAttribute("aria-label")).toBe("several families may bring it");
  // The picture is the one the server names for the dish.
  expect(picture("Salad")).not.toBe(picture("Other"));
  expect(picture("Roast chicken")).toBe(picture("Other"));
  // Beside the title: how many dishes nobody brings yet, by the server's count. The cards show which.
  expect(document.querySelector(".open-count")?.textContent).toBe("1 of 5 still open");
  // Under the cards, what the marks mean: one line each.
  expect([...document.querySelectorAll(".menu-legend li")].map((line) => line.textContent?.replace("+", "").trim())).toEqual([
    "yours",
    "the families that bring it",
    "several families may bring it",
    "hidden from guests",
  ]);
});

test("the panel opens read only: with Edit a tap on a dish opens its controls under its row, and a second tap closes them", () => {
  panel();
  expect(screen.queryByRole("textbox")).toBeNull();
  // Without Edit, only the cards that name a household are buttons: they show the names, and change nothing.
  expect(opens()).toEqual(["Salad", "Drinks"]);
  press("Edit");
  // Every dish is a button now, and a last card adds a dish. "Other" is not a dish to change.
  expect([...document.querySelectorAll("button.menu-card")].map(dishOf)).toEqual([
    "Roast chicken",
    "Gravy",
    "Salad",
    "Rolls and butter",
    "Drinks",
    "Add a dish",
  ]);
  expect(cards().slice(-2)).toEqual(["Add a dish", "Other | +"]);
  expect(document.querySelector(".menu-controls")).toBeNull();
  // Gravy is the second card of the first row: its controls come after the third.
  tap("Gravy");
  expect(card("Gravy").getAttribute("aria-expanded")).toBe("true");
  expect(dishOf(document.querySelector(".menu-controls")?.previousElementSibling)).toBe("Salad");
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Gravy");
  expect((screen.getByLabelText("We are bringing it") as HTMLInputElement).checked).toBe(true);
  expect((screen.getByLabelText("Several families may bring it") as HTMLInputElement).checked).toBe(false);
  // A tap on another dish moves the controls: one dish is open at a time.
  tap("Drinks");
  expect(document.querySelectorAll(".menu-controls").length).toBe(1);
  expect(card("Gravy").getAttribute("aria-expanded")).toBe("false");
  expect(dishOf(document.querySelector(".menu-controls")?.previousElementSibling)).toBe("Drinks");
  expect((screen.getByLabelText("Several families may bring it") as HTMLInputElement).checked).toBe(true);
  // The ends cannot move further.
  expect(button("Move Drinks one place forward").disabled).toBe(true);
  expect(button("Move Drinks one place back").disabled).toBe(false);
  tap("Roast chicken");
  expect(button("Move Roast chicken one place back").disabled).toBe(true);
  tap("Roast chicken");
  expect(document.querySelector(".menu-controls")).toBeNull();
  tap("Salad");
  press("Done");
  expect(document.querySelector(".menu-controls")).toBeNull();
  expect(opens()).toEqual(["Salad", "Drinks"]);
  // Edit starts with no dish open, not with the dish of the last time.
  press("Edit");
  expect(document.querySelector(".menu-controls")).toBeNull();
});

test("each change is sent by itself, at once: add, the switches, the arrows, the picture, and the menu switch", async () => {
  const { change, onChanged } = panel();
  press("Edit");
  tap("Add a dish");
  const add = screen.getByLabelText("A new dish") as HTMLInputElement;
  fireEvent.change(add, { target: { value: "Apple pie" } });
  fireEvent.keyDown(add, { key: "Enter" });
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(add.value).toBe("");
  tap("Salad");
  fireEvent.click(screen.getByLabelText("Several families may bring it"));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
  press("Move Salad one place back");
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(3));
  press("Picture: corn");
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(4));
  tap("Roast chicken");
  fireEvent.click(screen.getByLabelText("We are bringing it"));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(5));
  tap("Rolls and butter");
  fireEvent.click(screen.getByRole("checkbox", { name: "On this menu, Rolls and butter" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(6));
  expect(document.querySelector(".menu-controls")).not.toBeNull();
  expect(card("Rolls and butter")).toBeTruthy();
  expect(sent(change)).toEqual([
    { change: "add", label: "Apple pie" },
    { change: "share", key: "salad", on: true },
    { change: "move", key: "salad", by: -1 },
    { change: "picture", key: "salad", drawing: "corn" },
    { change: "host", key: "roast chicken", on: false },
    { change: "on_menu", key: "rolls", on: false },
  ]);
});

test("the controls show the dish's picture among all of them, and a picture the host picked can follow the name again", async () => {
  const { change } = panel();
  press("Edit");
  tap("Salad");
  const pictures = () => screen.getAllByRole("button", { name: /^Picture: / });
  expect(pictures().map((one) => one.getAttribute("aria-label")?.slice(9))).toEqual(aHost().drawings);
  expect(
    pictures()
      .filter((one) => one.getAttribute("aria-pressed") === "true")
      .map((one) => one.getAttribute("aria-label")),
  ).toEqual(["Picture: salad"]);
  // Salad's picture follows its name: there is nothing to give back.
  expect(screen.queryByRole("button", { name: "Follow the name" })).toBeNull();
  // The host picked the picture of Rolls and butter.
  tap("Rolls and butter");
  press("Follow the name");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  expect(sent(change)).toEqual([{ change: "picture", key: "rolls", drawing: "" }]);
});

test("a new name is saved when the host leaves the box or presses Enter, and not when it is the same", async () => {
  const { change } = panel();
  press("Edit");
  tap("Salad");
  const box = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.blur(box);
  fireEvent.change(box, { target: { value: " Salad " } });
  fireEvent.blur(box);
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(box, { target: { value: "Green salad" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  expect(sent(change)).toEqual([{ change: "rename", key: "salad", label: "Green salad" }]);
});

test("Enter and then a tap elsewhere send a new name once", async () => {
  const { change, arrive } = slow();
  press("Edit");
  tap("Salad");
  const box = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Green salad" } });
  fireEvent.keyDown(box, { key: "Enter" });
  fireEvent.blur(box);
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  arrive({ host: aHost() });
  await waitFor(() => expect(busy()).toBe(false));
  expect(change).toHaveBeenCalledTimes(1);
  // A name that was refused can be sent again.
  fireEvent.change(box, { target: { value: "Garden salad" } });
  fireEvent.blur(box);
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  arrive({ refused: "No." });
  await waitFor(() => expect(busy()).toBe(false));
  fireEvent.blur(box);
  await waitFor(() => expect(change).toHaveBeenCalledTimes(3));
  arrive({ host: aHost() });
});

test("a name the host types while a rename is on its way is not lost", async () => {
  const { change, arrive } = slow();
  press("Edit");
  tap("Salad");
  const box = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Green salad" } });
  fireEvent.blur(box);
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  fireEvent.change(box, { target: { value: "Garden salad" } });
  arrive({ host: aHost() });
  await waitFor(() => expect(busy()).toBe(false));
  expect(box.value).toBe("Garden salad");
});

test("a dish that a household brings says why it cannot leave the menu, and its switch is off", () => {
  const { change } = panel();
  press("Edit");
  tap("Salad");
  expect(why()).toBe("The Birch family is bringing Salad. Change or delete their reply first.");
  const salad = screen.getByRole("checkbox", { name: "On this menu, Salad" }) as HTMLInputElement;
  expect(salad.checked).toBe(true);
  expect(salad.disabled).toBe(true);
  fireEvent.click(salad);
  expect(change).not.toHaveBeenCalled();
  tap("Gravy");
  expect(why()).toBe("");
  const gravy = screen.getByRole("checkbox", { name: "On this menu, Gravy" }) as HTMLInputElement;
  expect(gravy.checked).toBe(true);
  expect(gravy.disabled).toBe(false);
});

test("a change that is refused says why in the server's words, under the dish, and the name that was typed stays in its box", async () => {
  const { onChanged } = panel({ refused: 'Two dishes are named "Salad".' });
  press("Edit");
  tap("Gravy");
  const box = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Salad" } });
  fireEvent.blur(box);
  await waitFor(() => expect(why()).toBe('Two dishes are named "Salad".'));
  expect(box.value).toBe("Salad");
  expect(onChanged).not.toHaveBeenCalled();
  expect(cards()[1]).toBe("Gravy | yours");
  // A tap on another dish does not carry the refusal to it.
  tap("Roast chicken");
  expect(why()).toBe("");
});

test("a refusal that arrives after the host went on to another dish is said under the cards, not under that dish", async () => {
  const { change, arrive } = slow();
  press("Edit");
  tap("Gravy");
  const box = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Salad" } });
  fireEvent.blur(box);
  tap("Roast chicken");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  arrive({ refused: 'Two dishes are named "Salad".' });
  await waitFor(() =>
    expect(document.querySelector(".hostpanel > .menu-why[role=status]")?.textContent).toBe('Two dishes are named "Salad".'),
  );
  expect(why()).toBe("");
});

test("a name the host types and leaves while another change is on its way is saved after it, not dropped", async () => {
  const { change, arrive } = slow();
  press("Edit");
  tap("Gravy");
  press("Move Gravy one place forward");
  await waitFor(() => expect(busy()).toBe(true));
  tap("Roast chicken");
  const box = screen.getByLabelText("Name") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Roast hen" } });
  fireEvent.blur(box);
  expect(change).toHaveBeenCalledTimes(1);
  arrive({ host: aHost() });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(change.mock.calls[1][0]).toEqual({ change: "rename", key: "roast chicken", label: "Roast hen" });
  // A new dish that is typed then waits too.
  tap("Add a dish");
  const add = screen.getByLabelText("A new dish") as HTMLInputElement;
  fireEvent.change(add, { target: { value: "Apple pie" } });
  fireEvent.keyDown(add, { key: "Enter" });
  expect(change).toHaveBeenCalledTimes(2);
  arrive({ host: aHost() });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(3));
  expect(change.mock.calls[2][0]).toEqual({ change: "add", label: "Apple pie" });
  arrive({ host: aHost() });
  await waitFor(() => expect(add.value).toBe(""));
});

test("while one change is on its way, no button can send another", async () => {
  const { change, arrive } = slow();
  press("Edit");
  tap("Gravy");
  press("Move Gravy one place forward");
  await waitFor(() => expect(busy()).toBe(true));
  fireEvent.click(screen.getByRole("checkbox", { name: "On this menu, Gravy" }));
  press("Picture: corn");
  fireEvent.click(screen.getByLabelText("Several families may bring it"));
  expect(change).toHaveBeenCalledTimes(1);
  arrive({ host: aHost() });
  await waitFor(() => expect(busy()).toBe(false));
});

test("a dish off the menu stays in the list, the open count skips it, and a group heading hides or moves the block", async () => {
  const host = aHost();
  const menu = host.menu.map((dish) =>
    dish.key === "drinks"
      ? { ...dish, group: "christmas" as const, group_label: "Christmas" }
      : dish.key === "gravy"
        ? { ...dish, on_menu: false }
        : dish,
  );
  const change = mock(async (_change: MenuChange) => ({ host }));
  render(<MenuPanel meal="dinner" menu={menu} stillOpen={1} drawings={host.drawings} change={change} onChanged={() => {}} />);
  expect(card("Gravy").className).toContain("off-menu");
  expect(document.querySelector(".open-count")?.textContent).toBe("1 of 4 still open");
  expect(screen.getByRole("group", { name: "Any occasion" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "Christmas" })).toBeTruthy();
  fireEvent.click(button("1 of 4 still open: show only these"));
  expect(cards()).toEqual(["Rolls and butter"]);
  press("Edit");
  tap("Rolls and butter");
  expect(button("Move Rolls and butter one place forward").disabled).toBe(true);
  tap("Drinks");
  expect(button("Move Drinks one place back").disabled).toBe(true);
  expect(button("Move Drinks one place forward").disabled).toBe(true);
  press("Hide the Christmas dishes");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  press("Move Any occasion one place forward");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(sent(change)).toEqual([
    { change: "group_on", group: "christmas", on: false },
    { change: "move_group", group: "any", by: 1 },
  ]);
  expect(button("Move Christmas one place forward").disabled).toBe(true);
  fireEvent.change(screen.getByRole("combobox", { name: "Group for Drinks" }), { target: { value: "thanksgiving" } });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(3));
  expect(change.mock.calls[2][0]).toEqual({ change: "group", key: "drinks", group: "thanksgiving" });
});

test("a group holds its own dishes, a hidden dish says so in words, and Other is in no group", () => {
  const host = aHost();
  const menu = host.menu.map((dish) =>
    dish.key === "drinks" ? { ...dish, group: "christmas" as const, group_label: "Christmas", on_menu: false } : dish,
  );
  render(
    <MenuPanel meal="dinner" menu={menu} stillOpen={1} drawings={host.drawings} change={async () => ({ host })} onChanged={() => {}} />,
  );
  const christmas = screen.getByRole("group", { name: "Christmas" });
  expect(christmas.textContent).toContain("Drinks");
  expect(christmas.textContent).toContain("hidden");
  expect(christmas.textContent).not.toContain("Other");
  expect(screen.getByRole("group", { name: "Any occasion" }).textContent).not.toContain("Drinks");
  expect(card("Gravy").textContent).not.toContain("hidden");
  expect(screen.getByRole("list").textContent).toContain("hidden from guests");
});

test("hiding a group says under its heading which dishes stayed, and the next change takes the words away", async () => {
  const host = aHost();
  const words = "Still on the menu, because a family is bringing it: Salad (Birch).";
  const change = mock(
    async (what: MenuChange): Promise<HostAnswer> => (what.change === "group_on" && !what.on ? { host, note: words } : { host }),
  );
  render(<MenuPanel meal="dinner" menu={host.menu} stillOpen={1} drawings={host.drawings} change={change} onChanged={() => {}} />);
  press("Edit");
  press("Hide the Any occasion dishes");
  const said = () => screen.getByRole("group", { name: "Any occasion" }).querySelector('[role="status"]')?.textContent;
  await waitFor(() => expect(said()).toBe(words));
  press("Show the Any occasion dishes");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(said()).toBe(""));
});

test("with no dish on the menu, the title does not say that every dish has a home", () => {
  const host = aHost();
  const menu = host.menu.map((dish) => (dish.key === "other" ? dish : { ...dish, on_menu: false, brought_by: [] }));
  render(
    <MenuPanel meal="dinner" menu={menu} stillOpen={0} drawings={host.drawings} change={async () => ({ host })} onChanged={() => {}} />,
  );
  expect(document.querySelector(".open-count")?.textContent).toBe("no dish is on the menu");
  press("Edit");
  expect(document.querySelector(".open-count")?.textContent).toBe("no dish is on the menu");
});

test("with a home for every dish, the title says so", () => {
  render(
    <MenuPanel
      meal="dinner"
      menu={aHost().menu}
      stillOpen={0}
      drawings={aHost().drawings}
      change={async () => ({ host: aHost() })}
      onChanged={() => {}}
    />,
  );
  expect(document.querySelector(".open-count")?.textContent).toBe("every dish has a home");
});

test("with no food, the panel says so at its top and counts no dish as open", () => {
  render(
    <MenuPanel
      meal="none"
      menu={aHost().menu}
      stillOpen={2}
      drawings={aHost().drawings}
      change={async () => ({ host: aHost() })}
      onChanged={() => {}}
    />,
  );
  expect(
    screen.getByText(
      "Food is No food (Event panel). Guests see no dishes and are not asked what they bring. Your dishes stay here for when food comes back.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/still open/)).toBeNull();
  // Its dishes stay, to be changed for when food comes back.
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  expect(screen.getAllByText("Salad").length).toBeGreaterThan(0);
});

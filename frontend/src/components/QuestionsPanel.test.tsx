import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Host, HostAnswer, HostQuestion, QuestionsChange } from "../api/client";
import { aHost, builtIn, hosts, meal, stayOver } from "../made-up";
import { QuestionsPanel } from "./QuestionsPanel";

// The made-up list: the six built-in questions; "Will you stay over?", which two families answered;
// "Which meal?", multiple choice; and "What do you drink", which is not asked.
function panel(answer?: HostAnswer, questions: HostQuestion[] = aHost().questions, counts: Host["counts"] = []) {
  const host = aHost();
  const change = mock(async (_change: QuestionsChange): Promise<HostAnswer> => answer ?? { host });
  const onChanged = mock((_host: Host) => {});
  render(<QuestionsPanel questions={questions} counts={counts} change={change} onChanged={onChanged} />);
  return { change, onChanged };
}
// One that answers when the test says so.
function slow() {
  let arrive: (answer: HostAnswer) => void = () => {};
  const change = mock((_change: QuestionsChange) => new Promise<HostAnswer>((resolve) => (arrive = resolve)));
  render(<QuestionsPanel questions={aHost().questions} counts={[]} change={change} onChanged={() => {}} />);
  return { change, arrive: (answer: HostAnswer) => arrive(answer) };
}
const rows = () => [...document.querySelectorAll(".questions li")];
const row = (words: string) => rows().find((one) => one.querySelector(".question-words")?.firstChild?.textContent === words) as HTMLElement;
const said = () =>
  rows().map(
    (one) => `${one.querySelector(".question-words")?.firstChild?.textContent} | ${one.querySelector(".question-need")?.textContent ?? ""}`,
  );
const tap = (words: string) => fireEvent.click(row(words).querySelector(".question-line") as HTMLElement);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const sent = (change: ReturnType<typeof panel>["change"]) => change.mock.calls.map((call) => call[0]);
const why = () => document.querySelector(".menu-controls [role=status]")?.textContent;
// The one choice of what a question needs: its words, and the one that is picked.
const needs = () => screen.getAllByRole("radio").map((one) => one.parentElement?.textContent);
const need = (label: string) => screen.getByRole("radio", { name: label }) as HTMLInputElement;
const picked = () => (screen.getAllByRole("radio") as HTMLInputElement[]).find((one) => one.checked)?.parentElement?.textContent;

test("the panel lists every question once, the built-in ones first, each with one label", () => {
  panel();
  expect(said()).toEqual([
    "Can you make it? | required",
    "Last name | required",
    "How many people, including you? | required",
    "Who's coming? | required",
    "What is your family bringing? | required",
    "Allergies, or anything the cook should know? | optional",
    "Will you stay over? | optional",
    "Which meal? | optional",
    "What do you drink | not asked",
  ]);
  // A question that is not asked is grey; a multiple-choice one shows its choices.
  expect(row("What do you drink").className).toBe("question off");
  expect(row("Which meal?").querySelector(".question-choices")?.textContent).toBe("Fish · Beef · Beans");
});

test("the panel opens read only: with Edit a tap on a question opens its controls under it, and a second tap closes them", () => {
  panel();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(document.querySelector("button.question-line")).toBeNull();
  press("Edit");
  expect(document.querySelectorAll("button.question-line").length).toBe(10);
  expect(said().at(-1)).toBe("+ Add a question | ");
  tap("Last name");
  expect(row("Last name").querySelector(".menu-controls")).toBeTruthy();
  expect(box("The words").value).toBe("Last name");
  // A built-in question: its words, one choice of three, and the arrows. It has no kind to pick and no Remove.
  expect([needs(), picked()]).toEqual([["Required", "Optional", "Not asked"], "Required"]);
  expect(screen.queryByLabelText("Kind of answer")).toBeNull();
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  // One question is open at a time.
  tap("Which meal?");
  expect(document.querySelectorAll(".menu-controls").length).toBe(1);
  expect((screen.getByLabelText("Kind of answer") as HTMLSelectElement).value).toBe("choice");
  expect(box("The choices, one on a line").value).toBe("Fish\nBeef\nBeans");
  // One of the host's own has no "Not asked": the host removes a question that is not wanted.
  expect([needs(), picked()]).toEqual([["Required", "Optional"], "Optional"]);
  expect(button("Remove").disabled).toBe(false);
  tap("Which meal?");
  expect(document.querySelector(".menu-controls")).toBeNull();
  tap("Last name");
  press("Done");
  expect(document.querySelector(".menu-controls")).toBeNull();
  press("Edit");
  expect(document.querySelector(".menu-controls")).toBeNull();
});

test("every question but the first can move one place, built in or the host's own, and the ends stay", async () => {
  const { change } = panel();
  press("Edit");
  // "Can you make it?" stays first, and says why.
  tap("Can you make it?");
  expect(screen.queryByRole("button", { name: /^Move/ })).toBeNull();
  expect(screen.getByText("This question stays first: a No ends the form there.")).toBeTruthy();
  // The second question is the highest that moves; the last is the lowest.
  tap("Last name");
  expect([button('Move "Last name" up').disabled, button('Move "Last name" down').disabled]).toEqual([true, false]);
  tap("What do you drink");
  expect([button('Move "What do you drink" up').disabled, button('Move "What do you drink" down').disabled]).toEqual([false, true]);
  // A built-in question moves, and so does one of the host's own.
  tap("Who's coming?");
  press('Move "Who\'s coming?" up');
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  tap("Will you stay over?");
  press('Move "Will you stay over?" up');
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(sent(change)).toEqual([
    { change: "move", key: "names", by: -1 },
    { change: "move", key: "q-stay", by: -1 },
  ]);
});

test("with Edit, each question is a row with an arrow, which shows that it can be tapped", () => {
  panel();
  expect(document.querySelector(".question-arrow")).toBeNull();
  expect(document.querySelector(".questions")?.className).toBe("questions");
  press("Edit");
  expect(document.querySelector(".questions")?.className).toBe("questions editing");
  // An arrow on each of the nine questions. The row that adds one has none.
  expect(document.querySelectorAll(".question-arrow").length).toBe(9);
  expect(rows().at(-1)?.className).toBe("question adds");
});

test("a question of the host's own that is not asked has the third choice, so that it can be asked again", () => {
  panel();
  press("Edit");
  tap("What do you drink");
  expect([needs(), picked()]).toEqual([["Required", "Optional", "Not asked"], "Not asked"]);
});

test("a question that families answered has one line of small print, and its kind is not offered", () => {
  panel();
  press("Edit");
  tap("Will you stay over?");
  expect(screen.getByText("2 families answered it. Its kind stays, and its answers stay with it when you change the words.")).toBeTruthy();
  expect(screen.queryByLabelText("Kind of answer")).toBeNull();
  expect(document.querySelectorAll(".menu-controls .question-note").length).toBe(1);
  // Its words and what it needs can still change: a typo must stay easy to fix.
  expect([box("The words").disabled, need("Required").disabled, need("Optional").disabled]).toEqual([false, false, false]);
  // A question that nobody answered has no small print at all.
  tap("Which meal?");
  expect(document.querySelector(".menu-controls .question-note")).toBeNull();
});

test("each change is sent by itself, at once: the words, what the question needs, the kind, the arrows", async () => {
  const { change, onChanged } = panel();
  press("Edit");
  tap("Last name");
  fireEvent.change(box("The words"), { target: { value: "Family name" } });
  fireEvent.blur(box("The words"));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  fireEvent.click(need("Optional"));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
  fireEvent.click(need("Not asked"));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(3));
  tap("Which meal?");
  press('Move "Which meal?" up');
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(4));
  // Another kind is saved at once.
  fireEvent.change(screen.getByLabelText("Kind of answer"), { target: { value: "text" } });
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(5));
  // The choices are saved with their button: empty lines and spaces at the ends are left out.
  fireEvent.change(box("The choices, one on a line"), { target: { value: " Fish \n\nLamb\n" } });
  press("Save the choices");
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(6));
  expect(sent(change)).toEqual([
    { change: "words", key: "household", words: "Family name" },
    { change: "need", key: "household", need: "optional" },
    { change: "need", key: "household", need: "not asked" },
    { change: "move", key: "q-meal", by: -1 },
    { change: "kind", key: "q-meal", kind: "text", choices: [] },
    { change: "kind", key: "q-meal", kind: "choice", choices: ["Fish", "Lamb"] },
  ]);
});

test("multiple choice is saved with its choices, not before", async () => {
  const { change } = panel(undefined, [
    ...builtIn.map((question) => hosts(question)),
    hosts({ ...stayOver, key: "q-pet", words: "A pet?" }),
  ]);
  press("Edit");
  tap("A pet?");
  expect(screen.queryByLabelText("The choices, one on a line")).toBeNull();
  fireEvent.change(screen.getByLabelText("Kind of answer"), { target: { value: "choice" } });
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(box("The choices, one on a line"), { target: { value: "Dog\nCat" } });
  press("Save the choices");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  expect(sent(change)).toEqual([{ change: "kind", key: "q-pet", kind: "choice", choices: ["Dog", "Cat"] }]);
});

test("a question with no answers goes at once; one that families answered goes when Remove is pressed again", async () => {
  const { change } = panel();
  press("Edit");
  tap("Which meal?");
  press("Remove");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(document.querySelector(".menu-controls")).toBeNull());
  tap("Will you stay over?");
  press("Remove");
  expect(change).toHaveBeenCalledTimes(1);
  expect(why()).toBe("2 families answered it. Press Remove again to remove the question and their answers.");
  // A tap elsewhere takes the warning back.
  tap("Will you stay over?");
  tap("Will you stay over?");
  expect(why()).toBe("");
  press("Remove");
  press("Remove it and its answers");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(sent(change)).toEqual([
    { change: "remove", key: "q-meal", on: false },
    { change: "remove", key: "q-stay", on: true },
  ]);
});

test("a family that answers in the meantime: the removal is refused in the server's words, and the next Remove means it", async () => {
  const words = "1 family answered this question. Press Remove again to remove it with their answers.";
  const { change } = panel({ refused: words });
  press("Edit");
  tap("Which meal?");
  press("Remove");
  await waitFor(() => expect(why()).toBe(words));
  press("Remove it and its answers");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(sent(change)[1]).toEqual({ change: "remove", key: "q-meal", on: true });
});

test("the last line adds a question: its words, its kind, and the choices of a multiple-choice one", async () => {
  const { change } = panel();
  press("Edit");
  tap("+ Add a question");
  press("Add");
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(box("A new question"), { target: { value: "A pet?" } });
  fireEvent.keyDown(box("A new question"), { key: "Enter" });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(box("A new question").value).toBe(""));
  fireEvent.change(box("A new question"), { target: { value: "Which pie?" } });
  fireEvent.change(screen.getByLabelText("Kind of answer"), { target: { value: "choice" } });
  fireEvent.change(box("The choices, one on a line"), { target: { value: "Apple\nPumpkin" } });
  press("Add");
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(sent(change)).toEqual([
    { change: "add", words: "A pet?", kind: "yes_no", choices: [] },
    { change: "add", words: "Which pie?", kind: "choice", choices: ["Apple", "Pumpkin"] },
  ]);
});

test("the panel says under a question what its setting means for a reply, in the server's words", () => {
  const note = 'A reply with no last name is saved as "Guest".';
  panel(undefined, [
    ...builtIn.map((question) => hosts(question, question.key === "household" ? { required: false, note } : {})),
    hosts(meal),
  ]);
  expect(said()[1]).toBe("Last name | optional");
  expect(screen.queryByText(note)).toBeNull();
  press("Edit");
  tap("Last name");
  expect(screen.getByText(note)).toBeTruthy();
});

test("a change that is refused says why under its question, and the words that were typed stay in the box", async () => {
  const { onChanged } = panel({ refused: "Please type the question." });
  press("Edit");
  tap("Last name");
  fireEvent.change(box("The words"), { target: { value: "   " } });
  fireEvent.blur(box("The words"));
  await waitFor(() => expect(why()).toBe("Please type the question."));
  expect(box("The words").value).toBe("   ");
  expect(onChanged).not.toHaveBeenCalled();
  expect(said()[1]).toBe("Last name | required");
});

test("words that are typed while another change is on its way are sent after it, once", async () => {
  const { change, arrive } = slow();
  press("Edit");
  tap("Last name");
  fireEvent.click(need("Optional"));
  await waitFor(() => expect(need("Not asked").disabled).toBe(true));
  // A button is off while a change is on its way.
  fireEvent.click(need("Not asked"));
  fireEvent.change(box("The words"), { target: { value: "Family name" } });
  fireEvent.keyDown(box("The words"), { key: "Enter" });
  fireEvent.blur(box("The words"));
  expect(change).toHaveBeenCalledTimes(1);
  arrive({ host: aHost() });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(change.mock.calls[1][0]).toEqual({ change: "words", key: "household", words: "Family name" });
  arrive({ host: aHost() });
  await waitFor(() => expect(need("Not asked").disabled).toBe(false));
  expect(change).toHaveBeenCalledTimes(2);
});

test("each question's count is under its words: a number for each answer, and those that gave none only when there are some", () => {
  const said = (answers: [string, number][]) => answers.map(([answer, households]) => ({ answer, households }));
  panel(undefined, aHost().questions, [
    {
      key: "q-stay",
      words: "Will you stay over?",
      said: said([
        ["yes", 2],
        ["no", 1],
      ]),
      none: 0,
    },
    {
      key: "q-meal",
      words: "Which meal?",
      said: said([
        ["Fish", 1],
        ["Beef", 0],
        ["Beans", 2],
      ]),
      none: 1,
    },
  ]);
  expect(row("Will you stay over?").querySelector(".question-count")?.textContent).toBe("2 yes · 1 no");
  // For a multiple-choice question the numbers stand in place of the plain list of its choices.
  expect(row("Which meal?").querySelector(".question-count")?.textContent).toBe("1 Fish · 0 Beef · 2 Beans · 1 no answer");
  expect(row("Which meal?").querySelector(".question-choices")).toBeNull();
  // A question that no family could answer yet (nobody is coming) has no row of zeros: it shows as it does with no count.
  document.body.replaceChildren();
  panel(undefined, aHost().questions, [
    {
      key: "q-meal",
      words: "Which meal?",
      said: said([
        ["Fish", 0],
        ["Beef", 0],
        ["Beans", 0],
      ]),
      none: 0,
    },
  ]);
  expect(row("Which meal?").querySelector(".question-count")).toBeNull();
  expect(row("Which meal?").querySelector(".question-choices")?.textContent).toBe("Fish · Beef · Beans");
  // A question with nothing to count has none: a built-in one, and one that is not asked.
  expect(row("Last name").querySelector(".question-count")).toBeNull();
  expect(row("What do you drink").querySelector(".question-count")).toBeNull();
});

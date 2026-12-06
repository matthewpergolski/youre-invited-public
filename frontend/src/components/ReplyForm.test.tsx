import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { Dish, Question, Reply, ReplyAnswer, ReplyToSend, Seat, Taken } from "../api/client";
import type { Gathering } from "../gathering";
import { aReply, builtIn, calendar, dishes, drink, hostSeat, meal, seat, stayOver, supper } from "../made-up";
import { ReplyForm } from "./ReplyForm";

// The form as the page holds it: what a refusal brings (a newer table, newer questions) goes back into the form.
function Held({
  gathering = "families",
  questions = builtIn,
  earlier = null,
  table = [hostSeat],
  send,
  onSaved = () => {},
  onKeep,
  onTaken,
}: {
  gathering?: Gathering;
  questions?: Question[];
  earlier?: Reply | null;
  table?: Seat[];
  send: (reply: ReplyToSend) => Promise<ReplyAnswer>;
  onSaved?: () => void;
  onKeep?: () => void;
  onTaken?: (taken: Taken) => void;
}) {
  const [now, setNow] = useState<{ table: Seat[]; dishes: Dish[]; questions: Question[]; stamp: string }>({
    table,
    dishes,
    questions,
    stamp: "made-up-mark",
  });
  return (
    <ReplyForm
      gathering={gathering}
      questions={now.questions}
      stamp={now.stamp}
      dishes={now.dishes}
      table={now.table}
      earlier={earlier}
      send={send}
      onSaved={onSaved}
      onRefused={(newer) =>
        setNow({
          table: newer.table ?? now.table,
          dishes: newer.dishes ?? now.dishes,
          questions: newer.questions ?? now.questions,
          stamp: newer.stamp ?? now.stamp,
        })
      }
      onKeep={onKeep}
      onTaken={onTaken}
    />
  );
}

const saved = (reply: Reply): ReplyAnswer => ({ saved: { reply, table: [hostSeat], event: supper, calendar } });
const sender = (answer: ReplyAnswer = saved(aReply())) => mock(async (_reply: ReplyToSend) => answer);

// Which questions show, by the words of each; and whether Reply shows.
function showing() {
  const asked = [...document.querySelectorAll("[data-step]")].map((step) => (step as HTMLElement).dataset.step);
  return { asked, reply: screen.queryByRole("button", { name: "Reply" }) !== null };
}
const pick = (label: string) => fireEvent.click(screen.getByLabelText(label));
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const message = (step: string) => document.getElementById(`msg-${step}`)?.textContent;

test("at first the form asks one thing: can you make it", () => {
  render(<Held send={sender()} />);
  expect(screen.getByText("Can you make it?")).toBeTruthy();
  expect(showing()).toEqual({ asked: [], reply: false });
});

test("a form that comes onto the page is seen from its top, and it does not move the page when it is drawn again", async () => {
  // The form takes the place of a longer view (the host's card, the thanks), and the page was scrolled down.
  const [scrollTo, before] = [mock((_how: ScrollToOptions) => {}), window.scrollTo];
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  const toTheTop = () => scrollTo.mock.calls.filter(([how]) => how.top === 0 && how.behavior === "instant").length;
  try {
    // The questions change under this guest: the reply is refused, and the form is drawn with the new ones.
    const refused = { refused: "The questions have just changed.", questions: [...without("names"), stayOver], stamp: "a newer mark" };
    render(<Held send={mock(async (): Promise<ReplyAnswer> => refused)} />);
    expect(toTheTop()).toBe(1);
    // Each answer draws the form again. The page goes to the question that opens, and not back to the top.
    upToTheDishes();
    expect(toTheTop()).toBe(1);
    press("Reply");
    await waitFor(() => expect(document.querySelector(".error")?.textContent).toContain("The questions have just changed."));
    // The same form with other questions: the guest stays at the message.
    expect(screen.queryByLabelText("Who's coming?")).toBeNull();
    expect(toTheTop()).toBe(1);
  } finally {
    window.scrollTo = before;
  }
});

test("a No needs only the last name, and sends nothing else", async () => {
  const send = sender();
  render(<Held send={send} />);
  pick("No");
  expect(showing()).toEqual({ asked: ["household"], reply: false });
  // The cursor is in the box as soon as the tap is over: a phone brings its keyboard up only then.
  expect(document.activeElement?.id).toBe("last_name");
  type("Last name", "Rowan");
  expect(showing()).toEqual({ asked: ["household"], reply: true });
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({ coming: false, household: "Rowan", stamp: "made-up-mark" });
});

test("a Yes goes one question at a time, and each needs its answer before the next", async () => {
  const send = sender();
  const onSaved = mock(() => {});
  render(<Held send={send} onSaved={onSaved} />);
  pick("Yes");
  expect(showing()).toEqual({ asked: ["household"], reply: false });

  // Next with a blank box says what is missing. A box that is full says so.
  press("Next");
  expect([showing().asked, message("household")]).toEqual([["household"], "Please type your last name."]);
  expect(screen.getByLabelText("Last name").classList.contains("needs")).toBe(true);
  type("Last name", "x".repeat(60));
  expect(message("household")).toBe("That is the limit: 60 characters.");
  type("Last name", "Rowan");
  expect(message("household")).toBe("");
  press("Next");
  expect(showing().asked).toEqual(["household", "headcount"]);

  press("Next");
  expect([showing().asked, message("headcount")]).toEqual([["household", "headcount"], "Please type how many are coming, as a number."]);
  // A number the site does not take is refused here, under its box, and not at Reply.
  for (const wrong of ["123", "100", "0", "1.5"]) {
    type("How many people, including you?", wrong);
    press("Next");
    expect([showing().asked, message("headcount")]).toEqual([["household", "headcount"], "Please type a number from 1 to 99."]);
  }
  type("How many people, including you?", "2");
  // Enter confirms the question, as Next does.
  fireEvent.keyDown(screen.getByLabelText("How many people, including you?"), { key: "Enter" });
  expect(showing().asked).toEqual(["household", "headcount", "names"]);
  expect(document.activeElement?.id).toBe("names");

  press("Next");
  expect(message("names")).toBe("Please type who is coming.");
  type("Who's coming?", "Karl and Ute");
  press("Next");
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes"], reply: false });
  // The dishes have no box to type in: the keyboard is put away before the page moves to them.
  expect(document.activeElement).toBe(document.body);
  // The host's dishes are in the list, taken by the host's family; no line of words says so above it.
  expect(document.getElementById("host-line")).toBeNull();
  expect((screen.getByLabelText(/Gravy/) as HTMLInputElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();

  // A dish brings in the allergies and Reply. "Other" opens a box for what it is.
  pick("Pumpkin pie");
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes", "food_note"], reply: true });
  expect(screen.queryByLabelText("What are you bringing?")).toBeNull();
  pick("Other");
  type("What are you bringing?", " Glazed ham ");
  // The allergies box is empty, with no example: an example such as "No nuts" reads as a note already given.
  expect((screen.getByLabelText("Allergies, or anything the cook should know? (optional)") as HTMLInputElement).placeholder).toBe("");

  press("Reply");
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({
    coming: true,
    household: "Rowan",
    headcount: 2,
    names: "Karl and Ute",
    dishes: ["pumpkin pie", "other"],
    other_detail: "Glazed ham",
    food_note: null,
    stamp: "made-up-mark",
  });
});

test("a reply sent with the cursor in a box puts the keyboard away, and the thanks waits until it is gone", async () => {
  const onSaved = mock(() => {});
  render(<Held send={sender()} onSaved={onSaved} />);
  pick("No");
  type("Last name", "Rowan");
  expect(document.activeElement?.id).toBe("last_name");
  press("Reply");
  // The cursor leaves the box at once, so a phone starts to put its keyboard away while the reply is sent.
  expect(document.activeElement?.id).not.toBe("last_name");
  // The answer is back long before the keyboard is gone. The thanks waits for the keyboard.
  await new Promise((done) => setTimeout(done, 200));
  expect(onSaved).not.toHaveBeenCalled();
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
});

test("the form takes each question's words from the invitation", () => {
  const reworded = builtIn.map((question) => (question.key === "names" ? { ...question, words: "Who is at your table?" } : question));
  render(<Held questions={reworded} send={sender()} earlier={aReply()} />);
  expect(screen.getByLabelText("Who is at your table?")).toBeTruthy();
});

// Go through the built-in questions as the Rowan household, with one dish.
function upToTheDishes() {
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  type("Who's coming?", "Karl and Ute");
  press("Next");
  pick("Salad");
}

test("the host's own questions come after the allergies, one at a time, and each can be skipped", async () => {
  const send = sender();
  render(<Held questions={[...builtIn, stayOver, drink]} send={send} />);
  upToTheDishes();
  // With more questions to come, the allergies can be skipped (they may be left empty), and Reply waits for the last question.
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes", "food_note"], reply: false });
  press("Skip");
  expect(showing().asked.at(-1)).toBe("q-stay");
  // A question says Skip until it is answered.
  expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Yes", checked: false }));
  press("Next");
  // The last question has no Next or Skip: Reply follows it.
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes", "food_note", "q-stay", "q-drink"], reply: true });
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  // Every one of the host's questions is sent: the one left empty is cleared.
  expect(send.mock.calls[0][0].answers).toEqual({ "q-stay": "yes", "q-drink": null });
});

// The words beside Reply, where the tap was; and whether anything is said at the form's top, out of view.
const besideReply = () => document.querySelector(".reply-error")?.textContent;
const atTheTop = () => document.getElementById("reply-form")?.firstElementChild?.classList.contains("error") ?? false;

test("a reply that is refused shows the server's words beside Reply and at its question, and a dish that was just taken is crossed out", async () => {
  const taken = [hostSeat, seat("Birch", "Karl", [["salad", "Salad"]])];
  const words = "Salad is already taken by the Birch family. Please pick something else.";
  const send = sender({ refused: words, field: "dishes", table: taken });
  const onSaved = mock(() => {});
  render(<Held send={send} onSaved={onSaved} />);
  upToTheDishes();
  press("Reply");
  await waitFor(() => expect(besideReply()).toBe(words));
  // The question it is about says so too, as its own message.
  expect(message("dishes")).toBe(words);
  expect(atTheTop()).toBe(false);
  expect(onSaved).not.toHaveBeenCalled();
  const salad = screen.getByLabelText(/Salad/) as HTMLInputElement;
  expect([salad.disabled, salad.checked, salad.closest("label")?.classList.contains("taken")]).toEqual([true, false, true]);
  expect(salad.closest("label")?.querySelector(".taken-by")?.textContent).toBe("Birch");
  // The form is still there, with what was typed, and can be sent again.
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Rowan");
});

test("a refusal about a box goes back to it: its words under it, and the cursor in it; one about no question is said beside Reply", async () => {
  const words = "The names can have at most 200 characters.";
  const send = sender({ refused: words, field: "names" });
  render(<Held send={send} />);
  upToTheDishes();
  press("Reply");
  await waitFor(() => expect(message("names")).toBe(words));
  expect(document.activeElement?.id).toBe("names");
  expect(screen.getByLabelText("Who's coming?").classList.contains("needs")).toBe(true);
  expect(besideReply()).toBe(words);
  // Typing in it takes the words away.
  type("Who's coming?", "Karl");
  expect(message("names")).toBe("");
  // The words beside Reply are not said aloud a second time: the question's own words are.
  expect(document.querySelector(".reply-error")?.getAttribute("role")).toBe(null);
  // A refusal about no one question: beside Reply only, and said aloud there.
  send.mockImplementation(async () => ({ refused: "Something went wrong. Please try again." }));
  press("Reply");
  await waitFor(() => expect(besideReply()).toBe("Something went wrong. Please try again."));
  expect(document.querySelector(".reply-error")?.getAttribute("role")).toBe("alert");
  expect(atTheTop()).toBe(false);
});

test("a refusal about a question with choices puts the cursor on its first choice", async () => {
  const words = 'The answer to "Which meal?" must be one of its choices.';
  render(
    <Held
      questions={[...builtIn, meal]}
      earlier={{ ...aReply(), answers: { "q-meal": "Fish" } }}
      send={sender({ refused: words, field: "q-meal" })}
    />,
  );
  press("Reply");
  await waitFor(() => expect(message("q-meal")).toBe(words));
  expect((document.activeElement as HTMLInputElement | null)?.closest("[data-step]")?.getAttribute("data-step")).toBe("q-meal");
});

test("a reply that held a dish which is now the host's own is sent without it", async () => {
  // The host took the gravy as their own after this household chose it: the earlier reply still names it.
  const send = sender();
  render(<Held earlier={aReply({ dishes: ["gravy", "rolls"] })} send={send} />);
  const gravy = screen.getByLabelText(/Gravy/) as HTMLInputElement;
  expect([gravy.disabled, gravy.checked]).toEqual([true, false]);
  expect((screen.getByLabelText(/Rolls and butter/) as HTMLInputElement).checked).toBe(true);
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0].dishes).toEqual(["rolls"]);
});

test("while a reply is on its way, Reply cannot be pressed again", async () => {
  let arrive: (answer: ReplyAnswer) => void = () => {};
  const send = mock((_reply: ReplyToSend) => new Promise<ReplyAnswer>((resolve) => (arrive = resolve)));
  render(<Held send={send} />);
  pick("No");
  type("Last name", "Rowan");
  press("Reply");
  await waitFor(() => expect((screen.getByRole("button", { name: "Reply" }) as HTMLButtonElement).disabled).toBe(true));
  arrive({ refused: "Something went wrong. Please try again." });
  await waitFor(() => expect((screen.getByRole("button", { name: "Reply" }) as HTMLButtonElement).disabled).toBe(false));
  expect(send).toHaveBeenCalledTimes(1);
});

test("a household that changes its reply finds every question open and filled in, and can keep the reply", () => {
  const onKeep = mock(() => {});
  const earlier = aReply({ dishes: ["salad", "other"], other_detail: "Glazed ham", food_note: "No nuts" });
  render(
    <Held
      earlier={earlier}
      table={[hostSeat, seat("Birch", "Karl and Ute", [["salad", "Salad"]], true)]}
      send={sender()}
      onKeep={onKeep}
    />,
  );
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes", "food_note"], reply: true });
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Birch");
  expect((screen.getByLabelText("How many people, including you?") as HTMLInputElement).value).toBe("2");
  // Its own dish is its own to keep: picked, and not crossed out.
  const salad = screen.getByLabelText(/Salad/) as HTMLInputElement;
  expect([salad.checked, salad.disabled]).toEqual([true, false]);
  expect((screen.getByLabelText("What are you bringing?") as HTMLInputElement).value).toBe("Glazed ham");
  press("Keep my reply as it is");
  expect(onKeep).toHaveBeenCalledTimes(1);
});

test("a household that said No and now says Yes is asked the rest, one question at a time", () => {
  render(<Held earlier={aReply({ coming: false, headcount: 0, names: null, dishes: [] })} send={sender()} />);
  expect(showing()).toEqual({ asked: ["household"], reply: true });
  pick("Yes");
  expect(showing()).toEqual({ asked: ["household"], reply: false });
  press("Next");
  expect(showing().asked).toEqual(["household", "headcount"]);
});

// ---- The settings of the questions: the host can switch each one off, and say whether it must be answered. ----

const without = (...keys: string[]) => builtIn.filter((question) => !keys.includes(question.key));
const optional = (...keys: string[]) =>
  builtIn.map((question) => (keys.includes(question.key) ? { ...question, required: false } : question));

test("a question that is not asked is not in the form, and has no value in what is sent", async () => {
  const send = sender();
  render(<Held questions={without("names", "food_note")} send={send} />);
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  // The dishes follow the number of people, and are the last question: Reply follows them.
  expect(showing()).toEqual({ asked: ["household", "headcount", "dishes"], reply: true });
  pick("Salad");
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({
    coming: true,
    household: "Rowan",
    headcount: 2,
    dishes: ["salad"],
    other_detail: null,
    stamp: "made-up-mark",
  });
});

test('with "Can you make it?" not asked, the form starts at its first question, and a reply means yes', async () => {
  const send = sender();
  render(<Held questions={without("coming", "headcount", "names", "dishes", "food_note")} send={send} />);
  expect(screen.queryByLabelText("Yes")).toBeNull();
  expect(showing()).toEqual({ asked: ["household"], reply: true });
  type("Last name", "Rowan");
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  // No "coming" is sent: the server reads a reply as a yes.
  expect(send.mock.calls[0][0]).toEqual({ household: "Rowan", stamp: "made-up-mark" });
});

test("with every question switched off, the form is the Reply button alone", async () => {
  const send = sender();
  render(<Held questions={[]} send={send} />);
  expect(showing()).toEqual({ asked: [], reply: true });
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({ stamp: "made-up-mark" });
});

test("a question that may be left empty says so, can be skipped, and sends nothing for itself", async () => {
  const send = sender();
  render(<Held questions={optional("coming", "household", "headcount", "names", "dishes")} send={send} />);
  // "Can you make it?" may be left empty: the questions are open without it.
  expect(screen.getByText("Can you make it? (optional)")).toBeTruthy();
  expect(showing()).toEqual({ asked: ["household"], reply: false });
  expect(screen.getByLabelText("Last name (optional)").getAttribute("aria-required")).toBe("false");
  press("Skip");
  // A number of people that is typed must still be a number: a box that is not empty is not skipped.
  type("How many people, including you? (optional)", "-2");
  press("Next");
  expect(message("headcount")).toBe("Please type a number from 1 to 99.");
  // Letters: a number box holds nothing for them, and says that what it holds is no number. That is not a
  // question left empty.
  const people = screen.getByLabelText("How many people, including you? (optional)") as HTMLInputElement;
  Object.defineProperty(people, "validity", { configurable: true, value: { badInput: true } });
  fireEvent.change(people, { target: { value: "" } });
  press("Next");
  expect(message("headcount")).toBe("Please type a number from 1 to 99.");
  Object.defineProperty(people, "validity", { configurable: true, value: { badInput: false } });
  // The letters deleted: the box is empty again, and the question can be skipped.
  type("How many people, including you? (optional)", "3");
  type("How many people, including you? (optional)", "");
  press("Skip");
  press("Skip");
  // A family that need bring nothing says so with Skip, under the dishes.
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes"], reply: false });
  press("Skip");
  expect(showing()).toEqual({ asked: ["household", "headcount", "names", "dishes", "food_note"], reply: true });
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({
    coming: null,
    household: "",
    headcount: null,
    names: "",
    dishes: [],
    other_detail: null,
    food_note: null,
    stamp: "made-up-mark",
  });
});

test("a No with no last name asked is sent at once", async () => {
  const send = sender();
  render(<Held questions={without("household")} send={send} />);
  pick("No");
  expect(showing()).toEqual({ asked: [], reply: true });
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({ coming: false, stamp: "made-up-mark" });
});

test("a question of the host's own that must be answered cannot be skipped, and a multiple-choice one is picked from its choices", async () => {
  const send = sender();
  render(<Held questions={[...builtIn, { ...stayOver, required: true }, { ...meal, required: true }]} send={send} />);
  upToTheDishes();
  press("Skip");
  // It says Next, not Skip, and Next needs an answer.
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  press("Next");
  expect(message("q-stay")).toBe("Please answer this question.");
  expect(showing().asked.at(-1)).toBe("q-stay");
  fireEvent.click(screen.getByRole("radio", { name: "Yes", checked: false }));
  expect(message("q-stay")).toBe("");
  press("Next");
  // The last question must be answered too: Reply says what is missing, and nothing is sent.
  expect(
    screen
      .getAllByRole("radio")
      .slice(-3)
      .map((choice) => choice.parentElement?.textContent),
  ).toEqual(["Fish", "Beef", "Beans"]);
  press("Reply");
  expect(message("q-meal")).toBe("Please answer this question.");
  expect(send).not.toHaveBeenCalled();
  pick("Beef");
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0].answers).toEqual({ "q-stay": "yes", "q-meal": "Beef" });
});

test("a box that must be filled and was emptied again says so when Reply is pressed, and nothing is sent", () => {
  const send = sender();
  render(<Held send={send} />);
  upToTheDishes();
  type("Who's coming?", " ");
  press("Reply");
  expect(message("names")).toBe("Please type who is coming.");
  expect(send).not.toHaveBeenCalled();
});

test("when the questions changed under the guest, the form gets the new ones, all open, and sends their mark", async () => {
  const newer = [...without("names"), { ...stayOver, required: true }];
  const send = mock(
    async (reply: ReplyToSend): Promise<ReplyAnswer> =>
      reply.stamp === "a newer mark"
        ? saved(aReply())
        : {
            refused: "The questions have just changed. Please look at your answers, then send again.",
            questions: newer,
            stamp: "a newer mark",
          },
  );
  render(<Held send={send} />);
  upToTheDishes();
  press("Reply");
  await waitFor(() => expect(document.querySelector(".error")?.textContent).toContain("The questions have just changed."));
  // The question that went is gone, the new one is there, and what was typed is still in its box.
  expect(showing()).toEqual({ asked: ["household", "headcount", "dishes", "food_note", "q-stay"], reply: true });
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Rowan");
  press("Reply");
  expect(message("q-stay")).toBe("Please answer this question.");
  fireEvent.click(screen.getByRole("radio", { name: "Yes", checked: false }));
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[1][0]).toEqual({
    coming: true,
    household: "Rowan",
    headcount: 2,
    dishes: ["salad"],
    other_detail: null,
    food_note: null,
    answers: { "q-stay": "yes" },
    stamp: "a newer mark",
  });
});

test("the form asks the questions in the order it is given, the host's own among the built-in ones", async () => {
  const by = (key: string) => builtIn.find((question) => question.key === key) as Question;
  const order = [by("coming"), by("names"), stayOver, by("household"), by("headcount"), by("dishes"), by("food_note")];
  const send = sender();
  render(<Held questions={order} send={send} />);
  pick("Yes");
  // The first question after "Can you make it?" is the one the host put there.
  expect(showing().asked).toEqual(["names"]);
  type("Who's coming?", "Karl and Ute");
  press("Next");
  expect(showing().asked).toEqual(["names", "q-stay"]);
  press("Skip");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  pick("Salad");
  expect(showing()).toEqual({ asked: ["names", "q-stay", "household", "headcount", "dishes", "food_note"], reply: true });
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toMatchObject({
    coming: true,
    household: "Rowan",
    headcount: 2,
    names: "Karl and Ute",
    dishes: ["salad"],
    answers: { "q-stay": null },
  });
});

test("a No is asked the last name, wherever that question stands, and nothing else", () => {
  const by = (key: string) => builtIn.find((question) => question.key === key) as Question;
  render(<Held questions={[by("coming"), by("names"), by("headcount"), by("household"), by("dishes")]} send={sender()} />);
  pick("No");
  expect(showing()).toEqual({ asked: ["household"], reply: false });
  type("Last name", "Rowan");
  expect(showing()).toEqual({ asked: ["household"], reply: true });
});

test("in any order: a picked dish opens the question after the dishes, whichever it is, and the last name can come late", async () => {
  const by = (key: string) => builtIn.find((question) => question.key === key) as Question;
  const order = [by("coming"), by("headcount"), by("dishes"), stayOver, by("household"), by("food_note"), by("names")];
  const send = sender();
  render(<Held questions={order} send={send} />);
  pick("Yes");
  type("How many people, including you?", "2");
  press("Next");
  expect(showing().asked).toEqual(["headcount", "dishes"]);
  // The dishes move on by themselves, to the host's own question that follows them here.
  pick("Salad");
  expect(showing().asked).toEqual(["headcount", "dishes", "q-stay"]);
  press("Skip");
  // The last name, after the dishes: it must be typed before Next.
  press("Next");
  expect(message("household")).toBe("Please type your last name.");
  type("Last name", "Rowan");
  press("Next");
  // The note for the cook, not last here: it may be left empty, and says Skip as every such question does.
  expect(showing()).toEqual({ asked: ["headcount", "dishes", "q-stay", "household", "food_note"], reply: false });
  press("Skip");
  type("Who's coming?", "Karl");
  expect(showing()).toEqual({ asked: ["headcount", "dishes", "q-stay", "household", "food_note", "names"], reply: true });
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toMatchObject({ household: "Rowan", headcount: 2, names: "Karl", dishes: ["salad"], food_note: null });
});

// The host, 2026-10-23: "I invited two sets of [one surname], how would I know which said yes?" A last name that has a
// reply from another phone or computer is asked about, not refused.
const TODAY = "The Birch family has already replied. To change that reply, use the phone or computer that sent it, or ask Ann Alder.";
const birch: Taken = { household: "Birch", names: "Karl and Ute", host: "Ann Alder", key: null };
const takenBy = (taken: Taken = birch) => ({ refused: TODAY, status: 409, field: "household", taken });
const asked = () => document.querySelector(".taken-ask")?.textContent;
function aNoAs(name: string) {
  pick("No");
  type("Last name", name);
  press("Reply");
}

test("a last name that has a reply asks whether this is that household, with the names the table shows; Yes says what to do, and nothing more is sent", async () => {
  const send = sender(takenBy());
  render(<Held send={send} />);
  aNoAs("birch");
  await waitFor(() =>
    expect(asked()).toBe("A Birch family (Karl and Ute) has already replied from another phone or computer. Is that you?"),
  );
  // The question takes the place of the refusal's words: nothing beside Reply.
  expect(besideReply() ?? "").toBe("");
  press("Yes, that's us");
  expect(message("household")).toBe(TODAY);
  expect(asked()).toBe(undefined);
  expect(send).toHaveBeenCalledTimes(1);
});

test("another household of that last name adds its first names, which are required, and replies as its own", async () => {
  const send = sender(takenBy());
  render(<Held send={send} />);
  aNoAs("Birch");
  await screen.findByRole("button", { name: "No, we're another Birch family" });
  press("No, we're another Birch family");
  const box = screen.getByLabelText("Your first names, so Ann Alder can tell you apart") as HTMLInputElement;
  expect(document.activeElement).toBe(box);
  // Without first names, nothing is sent.
  press("Reply");
  expect(message("household")).toBe("Please type your first names.");
  expect(send).toHaveBeenCalledTimes(1);
  type("Your first names, so Ann Alder can tell you apart", " Tom and Ann ");
  send.mockImplementation(async () => saved(aReply({ household: "Birch (Tom and Ann)", coming: false })));
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[1][0]).toEqual({ coming: false, household: "Birch (Tom and Ann)", stamp: "made-up-mark" });
});

test("a household not at the table is asked about with no names; a new last name takes the question away", async () => {
  render(<Held send={sender(takenBy({ ...birch, names: null }))} />);
  aNoAs("Birch");
  await waitFor(() => expect(asked()).toBe("A Birch family has already replied from another phone or computer. Is that you?"));
  type("Last name", "Birchwood");
  expect(asked()).toBe(undefined);
  expect(screen.queryByRole("button", { name: "Yes, that's us" })).toBeNull();
});

test("for the host, the question offers View their reply, which hands the reply over", async () => {
  const onTaken = mock((_taken: Taken) => {});
  const host = { ...birch, key: "birch" };
  render(
    <Held
      send={sender({ refused: "The Birch family has a reply already.", status: 409, field: "household", taken: host })}
      onTaken={onTaken}
    />,
  );
  aNoAs("Birch");
  await waitFor(() => expect(asked()).toBe("The Birch family (Karl and Ute) has a reply already. Is this that family?"));
  press("View their reply");
  expect(onTaken).toHaveBeenCalledWith(host);
  expect(screen.getByRole("button", { name: "No, another Birch family" })).toBeTruthy();
});

test("the question gets the cursor, so that a screen reader says it, and the last name's box points to it", async () => {
  render(<Held send={sender(takenBy())} />);
  aNoAs("Birch");
  await waitFor(() => expect(document.activeElement?.className).toBe("taken-ask"));
  expect(screen.getByLabelText("Last name").getAttribute("aria-describedby")).toBe("taken-ask msg-household");
});

test("a last name too long for first names beside it says so, and nothing is sent", async () => {
  const long = "B".repeat(58);
  const send = sender(takenBy({ ...birch, household: long }));
  render(<Held send={send} />);
  aNoAs(long);
  await screen.findByRole("button", { name: `No, we're another ${long} family` });
  press(`No, we're another ${long} family`);
  type(/^Your first names/, "Tom");
  press("Reply");
  expect(message("household")).toBe("Together, the last name and the first names can have at most 60 characters. Shorten one of them.");
  expect(send).toHaveBeenCalledTimes(1);
});

// Friends and one person reply by their own names (spec 2026-11-23-who-is-invited, item 2).
test("for friends, the name step reads Your name, and the dish step asks what you are bringing", async () => {
  const send = sender();
  render(<Held gathering="friends" send={send} />);
  pick("Yes");
  const box = screen.getByLabelText("Your name") as HTMLInputElement;
  expect([box.placeholder, box.autocomplete]).toEqual(["Your name", "name"]);
  press("Next");
  expect(message("household")).toBe("Please type your name.");
  type("Your name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  type("Who's coming?", "Rowan and Sky");
  press("Next");
  expect(screen.getByText("What are you bringing?")).toBeTruthy();
  expect(screen.queryByText(/your family/)).toBeNull();
});

test("for one person, the form asks only what the server asks: no number and no names, and nothing for them is sent", async () => {
  const send = sender();
  const one = builtIn.filter((question) => !["headcount", "names", "dishes", "food_note"].includes(question.key));
  render(<Held gathering="one" questions={one} send={send} />);
  pick("Yes");
  expect(showing()).toEqual({ asked: ["household"], reply: true });
  type("Your name", "Rowan");
  press("Reply");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toEqual({ coming: true, household: "Rowan", stamp: "made-up-mark" });
});

test("the host's own words for a built-in question stay, for friends too", () => {
  const reworded = builtIn.map((question) => (question.key === "household" ? { ...question, words: "Your full name" } : question));
  render(<Held gathering="friends" questions={reworded} send={sender()} />);
  pick("No");
  expect(screen.getByLabelText("Your full name")).toBeTruthy();
});

test("for friends and one person, a name that has a reply asks about someone of that name, not a family", async () => {
  for (const gathering of ["friends", "one"] as const) {
    const send = sender({ refused: "Birch has already replied.", status: 409, field: "household", taken: birch });
    const { unmount } = render(<Held gathering={gathering} send={send} />);
    pick("No");
    type("Your name", "Birch");
    press("Reply");
    await waitFor(() => expect(asked()).toBe("Someone named Birch has already replied from another phone or computer. Is that you?"));
    expect(screen.getByRole("button", { name: "Yes, that's me" })).toBeTruthy();
    press("No, I'm someone else");
    expect(screen.getByLabelText("Your last name, so Ann Alder can tell you apart")).toBeTruthy();
    press("Reply");
    expect(message("household")).toBe("Please type your last name.");
    unmount();
  }
});

test("Who's coming? is a box of more than one line, so every name can be read back; Enter moves on, and adds no new line", () => {
  render(<Held send={sender()} />);
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  const box = screen.getByLabelText("Who's coming?") as HTMLTextAreaElement;
  expect([box.tagName, box.maxLength, document.activeElement === box]).toEqual(["TEXTAREA", 200, true]);
  // A line break that is pasted in becomes a space, as in a box of one line.
  type("Who's coming?", "Karl\nUte\r\nMina");
  expect(box.value).toBe("Karl Ute Mina");
  // Enter is Next: no new line in the box.
  expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(false);
  expect(showing().asked).toEqual(["household", "headcount", "names", "dishes"]);
});

test("Enter in Who's coming?, the last question, sends the reply", async () => {
  const send = sender();
  render(<Held questions={without("dishes", "food_note")} send={send} />);
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  type("Who's coming?", "Karl and Ute");
  expect(showing().reply).toBe(true);
  expect(fireEvent.keyDown(screen.getByLabelText("Who's coming?"), { key: "Enter" })).toBe(false);
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(send.mock.calls[0][0]).toMatchObject({ household: "Rowan", headcount: 2, names: "Karl and Ute" });
});

test("a reply that fails with no question to point at gives the focus back to Reply, which is on again", async () => {
  const send = sender({ refused: "Something went wrong. Please try again.", status: 500 });
  render(<Held send={send} />);
  pick("No");
  type("Last name", "Rowan");
  screen.getByRole("button", { name: "Reply" }).focus();
  press("Reply");
  await waitFor(() => expect(besideReply()).toBe("Something went wrong. Please try again."));
  const reply = screen.getByRole("button", { name: "Reply" }) as HTMLButtonElement;
  expect([document.activeElement === reply, reply.disabled]).toEqual([true, false]);
});

import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { AnswersAnswer, Reply } from "../api/client";
import { aReply, drink, stayOver } from "../made-up";
import { phrase } from "./AnswerControl";
import { AnswersCard } from "./AnswersCard";

const questions = [stayOver, drink];
const FAMILY = 'Only the family can answer here. To answer for it, use "Change your reply".';
// The card as the thanks holds it: a saved answer comes back as the household's reply, and the card is drawn again.
function Held({ first, save }: { first: Reply; save: (answers: Record<string, string>) => Promise<AnswersAnswer> }) {
  const [reply, setReply] = useState(first);
  return <AnswersCard questions={questions} reply={reply} save={save} onSaved={setReply} />;
}
const saver = (answer?: AnswersAnswer) => mock(async (answers: Record<string, string>) => answer ?? { reply: aReply({ answers }) });

test("a question and its answer are one line, with a colon unless the question ends in a question mark", () => {
  expect(phrase(stayOver, "yes")).toBe("Will you stay over? Yes");
  expect(phrase(stayOver, "no")).toBe("Will you stay over? No");
  expect(phrase(drink, "Cider")).toBe("What do you drink: Cider");
});

test("a question the household has not answered is asked on the thanks; once it is answered the card goes", async () => {
  const save = saver();
  const { container } = render(<Held first={aReply({ answers: { "q-drink": "Cider" } })} save={save} />);
  expect(screen.getByRole("heading").textContent).toBe("One more question");
  // Only the open question is there: an answer that was given is not shown again.
  expect(screen.getAllByRole("radio").length).toBe(2);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByText("What do you drink: Cider")).toBeNull();
  fireEvent.click(screen.getByLabelText("Yes"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Saved. Thank you."));
  // Every answer is sent, so the one that stays as it is stays.
  expect(save.mock.calls[0][0]).toEqual({ "q-drink": "Cider", "q-stay": "yes" });
  // The business is done: no card, no box, no Save. One line says that it was saved.
  expect(container.querySelector(".answers-card")).toBeNull();
  expect(screen.queryByRole("heading")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

test("a save that answers one of two open questions keeps the card, with the other question still asked", async () => {
  const save = saver();
  const { container } = render(<Held first={aReply()} save={save} />);
  expect(screen.getByRole("heading").textContent).toBe("More questions");
  // The drink is passed; only the stay is answered.
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByRole("heading").textContent).toBe("One more question"));
  expect(save.mock.calls[0][0]).toEqual({ "q-stay": "no" });
  // The card stays for the question that is open, says that the first was saved, and asks only the open one.
  expect(container.querySelector(".answers-card")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("Saved. Thank you.");
  expect(screen.queryByRole("radio")).toBeNull();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Tea" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  // Wait on the words, not on the card's absence: each failed try of a check on a node prints the whole page.
  await waitFor(() => expect(screen.queryByRole("status")?.textContent).toBe("Saved. Thank you."));
  expect(container.querySelector(".answers-card")).toBeNull();
  // The answer of the first save is sent again with the second: nothing that was given is lost.
  expect(save.mock.calls[1][0]).toEqual({ "q-stay": "no", "q-drink": "Tea" });
});

test("with two open questions the card says more questions, and with none there is no card", () => {
  const { unmount } = render(<AnswersCard questions={questions} reply={aReply()} save={saver()} onSaved={() => {}} />);
  expect(screen.getByRole("heading").textContent).toBe("More questions");
  unmount();
  render(
    <AnswersCard
      questions={questions}
      reply={aReply({ answers: { "q-stay": "no", "q-drink": "Tea" } })}
      save={saver()}
      onSaved={() => {}}
    />,
  );
  // A household that answered everything: nothing of the card, on this visit or a later one. Its answers are
  // in the reply's own form ("Change your reply").
  expect(document.body.textContent).toBe("");
});

test("a question the host added later is asked alone, and every answer that was given is sent as it is", async () => {
  const save = saver();
  const three = [...questions, { key: "q-meal", words: "Which meal?", kind: "choice", required: false, choices: ["Fish", "Beef"] }];
  render(
    <AnswersCard questions={three} reply={aReply({ answers: { "q-stay": "no", "q-meal": "Beef" } })} save={save} onSaved={() => {}} />,
  );
  expect(screen.getByRole("heading").textContent).toBe("One more question");
  // Only the open question is there, with its box.
  expect(screen.queryByText("Will you stay over? No")).toBeNull();
  expect(screen.queryByText("Which meal? Beef")).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: " Tea " } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0]).toEqual({ "q-stay": "no", "q-meal": "Beef", "q-drink": "Tea" });
});

test("the host, who looks at a family's thanks, sees what the family sees: the question it has not answered, switched off", () => {
  const save = saver();
  render(
    <AnswersCard questions={questions} reply={aReply({ answers: { "q-stay": "no" } })} readOnly={FAMILY} save={save} onSaved={() => {}} />,
  );
  // As on the family's own page: the question it is still asked, and nothing else.
  expect(screen.getByRole("heading").textContent).toBe("One more question");
  expect(screen.queryByText("Will you stay over? No")).toBeNull();
  expect(screen.getByText("What do you drink")).toBeTruthy();
  // A view saves nothing: the box and Save are there, and are switched off.
  const box = screen.getByRole("textbox") as HTMLInputElement;
  const button = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
  expect([box.matches(":disabled"), button.matches(":disabled")]).toEqual([true, true]);
  fireEvent.click(button);
  expect(save).not.toHaveBeenCalled();
  // The words under it are the view's own: here, the host's view of a family.
  expect(screen.getByText(FAMILY)).toBeTruthy();
});

test("the host sees a question that a family has not answered also when the family answered none", () => {
  render(<AnswersCard questions={questions} reply={aReply()} readOnly={FAMILY} save={saver()} onSaved={() => {}} />);
  expect(screen.getByRole("heading").textContent).toBe("More questions");
  expect((screen.getAllByRole("radio") as HTMLInputElement[]).map((radio) => radio.matches(":disabled"))).toEqual([true, true]);
});

test("the host, who looks at a family that answered everything, sees no card, as the family sees none", () => {
  render(
    <AnswersCard
      questions={questions}
      reply={aReply({ answers: { "q-stay": "no", "q-drink": "Tea" } })}
      readOnly={FAMILY}
      save={saver()}
      onSaved={() => {}}
    />,
  );
  expect(document.body.textContent).toBe("");
});

test("answers that are refused show the server's words, and stay open", async () => {
  const onSaved = mock(() => {});
  render(
    <AnswersCard
      questions={questions}
      reply={aReply()}
      save={saver({ refused: "A family that is not coming has no answers." })}
      onSaved={onSaved}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("A family that is not coming has no answers."));
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
});

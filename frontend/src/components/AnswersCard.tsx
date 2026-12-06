import { useState } from "react";
import type { AnswersAnswer, Question, Reply } from "../api/client";
import { AnswerControl } from "./AnswerControl";

// The host's own questions that a household has not answered, on the thanks ("One more question"): the host may
// add one after the household replied. Saving sends the answers only, not the reply. The card is there only
// while a question is open, and holds only the open ones: when all are answered it goes, and the thanks is plain
// again. An answer that was given is seen and changed in the reply's form ("Change your reply").
export function AnswersCard({
  questions,
  reply,
  readOnly = "",
  save,
  onSaved,
}: {
  questions: Question[];
  reply: Reply;
  // A view that saves nothing (the host looks at a family's thanks, or at the end of a practice run): the card
  // as a guest sees it, with nothing to answer. An open question shows with its box and Save switched off, and
  // these words under it say why.
  readOnly?: string;
  save: (answers: Record<string, string>) => Promise<AnswersAnswer>;
  onSaved: (reply: Reply) => void;
}) {
  const said = reply.answers;
  const open = questions.filter((question) => !said[question.key]);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const answerTo = (question: Question) => typed[question.key] ?? said[question.key] ?? "";

  async function onSave() {
    setMessage("");
    // Every answer is sent, so the ones that stay as they are stay.
    const answers = { ...said };
    for (const question of open) {
      const value = answerTo(question).trim();
      if (value) answers[question.key] = value;
      else delete answers[question.key];
    }
    setSaving(true);
    const answer = await save(answers);
    setSaving(false);
    if ("refused" in answer) {
      setMessage(answer.refused);
      return;
    }
    setTyped({});
    setMessage("Saved. Thank you.");
    onSaved(answer.reply);
  }

  // Nothing is open: no card. In the visit in which the household saved, one line says that it was saved.
  if (open.length === 0)
    return message ? (
      <p className="help" role="status">
        {message}
      </p>
    ) : null;
  return (
    <div className="answers-card">
      <h3>{open.length === 1 ? "One more question" : "More questions"}</h3>
      {open.map((question) => (
        <div className="field" key={question.key}>
          <span>{question.words}</span>
          <AnswerControl
            question={question}
            name={`more-${question.key}`}
            value={answerTo(question)}
            disabled={readOnly !== ""}
            onChange={(value) => setTyped((now) => ({ ...now, [question.key]: value }))}
          />
        </div>
      ))}
      <p className="step-msg" role="alert">
        {message}
      </p>
      <button type="button" className="next" disabled={saving || readOnly !== ""} onClick={onSave}>
        Save
      </button>
      {readOnly && <p className="help">{readOnly}</p>}
    </div>
  );
}

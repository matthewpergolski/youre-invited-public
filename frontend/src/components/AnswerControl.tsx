import type { Question } from "../api/client";

// The way to answer one of the host's own questions: two buttons for yes or no, the host's choices to pick one
// from, or a box for a short answer. The reply form and the thanks both use it. `disabled`: shown, and not to
// be answered here (the host's view of a family).
export function AnswerControl({
  question,
  name,
  value,
  disabled = false,
  onChange,
}: {
  question: Question;
  name: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  if (question.kind === "yes_no") {
    return (
      <div className="choices" role="radiogroup" aria-label={question.words}>
        {(["yes", "no"] as const).map((word) => (
          <label key={word}>
            <input type="radio" name={name} value={word} checked={value === word} disabled={disabled} onChange={() => onChange(word)} />
            {word === "yes" ? "Yes" : "No"}
          </label>
        ))}
      </div>
    );
  }
  if (question.kind === "choice") {
    return (
      <div className="choices picks" role="radiogroup" aria-label={question.words}>
        {question.choices.map((choice) => (
          <label key={choice}>
            <input
              type="radio"
              name={name}
              value={choice}
              checked={value === choice}
              disabled={disabled}
              onChange={() => onChange(choice)}
            />
            {choice}
          </label>
        ))}
      </div>
    );
  }
  return (
    <input
      type="text"
      maxLength={200}
      value={value}
      aria-label={question.words}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

// An answer in a guest's words: "Yes" or "No" for a yes or no question, and the choice or the words otherwise.
export const answerWords = (question: Question, answer: string) =>
  question.kind === "yes_no" ? (answer === "yes" ? "Yes" : "No") : answer;

// A question and its answer on one line: "Bringing a pet: No", or "Staying over? Yes" when the words end in "?".
export function phrase(question: Question, answer: string): string {
  const said = answerWords(question, answer);
  return /\?\s*$/.test(question.words) ? `${question.words} ${said}` : `${question.words}: ${said}`;
}

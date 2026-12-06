import { useRef, useState } from "react";
import type { Host, HostAnswer, HostQuestion, QuestionsChange } from "../api/client";
import { useChanges } from "../changes";

type Kind = "yes_no" | "text" | "choice";
const KINDS: [Kind, string][] = [
  ["yes_no", "Yes or no"],
  ["text", "A short answer"],
  ["choice", "Multiple choice"],
];
// "Can you make it?" stays first: a No ends the form there. Every other question moves among the rest.
const FIRST = "coming";
// What a question needs, in the words of its row's label.
type Need = "required" | "optional" | "not asked";
const NEEDS: [Need, string][] = [
  ["required", "Required"],
  ["optional", "Optional"],
  ["not asked", "Not asked"],
];
const ADD = "+"; // the line that adds a question, when it is the one that is open; no question's key has a "+"

// The choices of a multiple-choice question as the host types them: one on a line.
const lines = (typed: string) =>
  typed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

// The Questions panel: every question of the reply form in one list, the six built-in ones first, then the
// host's own. Each says whether it must be answered, may be left empty, or is not asked. The panel opens
// read only. With Edit, a tap on a question opens its controls under it: its words, and two switches; for
// one of the host's own also its kind, the arrows that move it, and Remove. A last line adds a question.
// Each change is saved at once; one that is refused says why, and nothing changes.
export function QuestionsPanel({
  questions,
  counts,
  change,
  onChanged,
}: {
  questions: HostQuestion[];
  // For each question with a fixed set of answers: how many households gave each, and how many gave none.
  counts: Host["counts"];
  change: (change: QuestionsChange) => Promise<HostAnswer>;
  onChanged: (host: Host) => void;
}) {
  const [editing, setEditing] = useState(false);
  // The question whose controls are open, by its key; or the line that adds one.
  const [opened, setOpened] = useState<string | null>(null);
  // What the host is typing, by question, until it is saved: the words, and the kind with its choices.
  const [words, setWords] = useState<Record<string, string>>({});
  const [kinds, setKinds] = useState<Record<string, Kind>>({});
  const [choices, setChoices] = useState<Record<string, string>>({});
  // The question that the host was told has answers: the next Remove takes them with it.
  const [sure, setSure] = useState<string | null>(null);
  const { busy, note, forget, send: sendAbout } = useChanges(change, onChanged);
  const send = (what: QuestionsChange, waits = false) => sendAbout(what, opened, waits);
  const open = editing ? opened : null;
  const movable = questions.filter((question) => question.key !== FIRST);

  // Edit and Done. Each starts with no question open.
  function toggle() {
    setEditing(!editing);
    setOpened(null);
    setSure(null);
    forget();
  }

  function tap(key: string) {
    forget();
    setSure(null);
    setOpened(opened === key ? null : key);
  }

  // The words that are on their way for a question: Enter and then a tap elsewhere must send them once.
  const onItsWay = useRef<Record<string, string>>({});

  // New words are saved when the host leaves the box or presses Enter. Words that are refused stay in the box.
  async function reword(question: HostQuestion) {
    const typed = words[question.key];
    if (typed === undefined || typed.trim() === question.words || onItsWay.current[question.key] === typed) return;
    onItsWay.current[question.key] = typed;
    const saved = await send({ change: "words", key: question.key, words: typed }, true);
    if (onItsWay.current[question.key] === typed) delete onItsWay.current[question.key];
    if (!saved) return;
    setWords((now) =>
      now[question.key] === typed ? Object.fromEntries(Object.entries(now).filter(([key]) => key !== question.key)) : now,
    );
  }

  const kindOf = (key: string, saved: string) => kinds[key] ?? (saved as Kind);
  const choicesOf = (key: string, saved: string[]) => choices[key] ?? saved.join("\n");
  const drop = (key: string) => {
    setKinds((now) => Object.fromEntries(Object.entries(now).filter(([one]) => one !== key)));
    setChoices((now) => Object.fromEntries(Object.entries(now).filter(([one]) => one !== key)));
  };

  // Another kind is saved at once. Multiple choice needs its choices first: it is saved with them.
  async function pickKind(question: HostQuestion, kind: Kind) {
    setKinds({ ...kinds, [question.key]: kind });
    if (kind !== "choice" && (await send({ change: "kind", key: question.key, kind, choices: [] }))) drop(question.key);
  }

  async function saveChoices(question: HostQuestion) {
    if (await send({ change: "kind", key: question.key, kind: "choice", choices: lines(choicesOf(question.key, question.choices)) }, true))
      drop(question.key);
  }

  async function add() {
    const typed = words[ADD] ?? "";
    const kind = kindOf(ADD, "yes_no");
    if (!typed.trim()) return;
    if (!(await send({ change: "add", words: typed, kind, choices: kind === "choice" ? lines(choices[ADD] ?? "") : [] }, true))) return;
    setWords((now) => (now[ADD] === typed ? Object.fromEntries(Object.entries(now).filter(([key]) => key !== ADD)) : now));
    drop(ADD);
  }

  // A question that families answered goes only when the host was told so, and presses Remove again.
  async function remove(question: HostQuestion) {
    if (question.answered > 0 && sure !== question.key) {
      setSure(question.key);
      return;
    }
    // The host may have opened another question while this waited: that one stays open.
    if (await send({ change: "remove", key: question.key, on: sure === question.key }))
      setOpened((now) => (now === question.key ? null : now));
    // Refused: a family answered it in the meantime, and the server said so. The next Remove means it.
    else setSure(question.key);
  }

  // The kind of a question, and the choices of a multiple-choice one. `key` is the question's, or the new one's;
  // `typed` is what its box of choices holds.
  function kindControls(key: string, kind: Kind, typed: string, off: boolean, onKind: (kind: Kind) => void) {
    return (
      <>
        <label htmlFor="question-kind">Kind of answer</label>
        <select id="question-kind" value={kind} disabled={busy || off} onChange={(e) => onKind(e.target.value as Kind)}>
          {KINDS.map(([value, said]) => (
            <option key={value} value={value}>
              {said}
            </option>
          ))}
        </select>
        {kind === "choice" && (
          <>
            <label htmlFor="question-choices">The choices, one on a line</label>
            <textarea
              id="question-choices"
              rows={4}
              disabled={off}
              value={typed}
              onChange={(e) => setChoices({ ...choices, [key]: e.target.value })}
            />
          </>
        )}
      </>
    );
  }

  // The controls of the question that is open: its words, what it needs, its kind (one of the host's own),
  // the arrows that move it, and Remove (one of the host's own).
  function controls(question: HostQuestion) {
    const mine = question.kind !== "built_in";
    const at = movable.indexOf(question);
    const kind = kindOf(question.key, question.kind);
    const said = (note?.about === question.key && note.words) || "";
    const families = question.answered === 1 ? "1 family" : `${question.answered} families`;
    // "Not asked" takes a built-in question off the form: it cannot be removed. One of the host's own that
    // is not wanted is removed, so it has that choice only when it is not asked now.
    const needs = mine && question.asked ? NEEDS.slice(0, 2) : NEEDS;
    return (
      <div className="menu-controls">
        <label htmlFor="question-words">The words</label>
        <input
          id="question-words"
          type="text"
          maxLength={80}
          value={words[question.key] ?? question.words}
          onChange={(e) => setWords({ ...words, [question.key]: e.target.value })}
          onBlur={() => reword(question)}
          onKeyDown={(e) => {
            if (e.key === "Enter") reword(question);
          }}
        />
        <div className="choices needs" role="radiogroup" aria-label="Must guests answer it?">
          {needs.map(([need, label]) => (
            <label key={need}>
              <input
                type="radio"
                name="question-need"
                value={need}
                checked={setting(question) === need}
                disabled={busy}
                onChange={() => send({ change: "need", key: question.key, need })}
              />
              {label}
            </label>
          ))}
        </div>
        {/* What the setting means for a reply, in the server's words. */}
        {question.note && <p className="help question-note">{question.note}</p>}
        {mine &&
          !question.locked &&
          kindControls(question.key, kind, choicesOf(question.key, question.choices), false, (picked) => pickKind(question, picked))}
        {mine && !question.locked && kind === "choice" && (
          <div className="menu-acts">
            <button type="button" className="next" disabled={busy} onClick={() => saveChoices(question)}>
              Save the choices
            </button>
          </div>
        )}
        {/* A question that families answered: one line, before the host types. Its kind is not offered. */}
        {question.answered > 0 && (
          <p className="help question-note">
            {families} answered it. Its kind stays, and its answers stay with it when you change the words.
          </p>
        )}
        <div className="menu-acts">
          {question.key === FIRST ? (
            <span className="help">This question stays first: a No ends the form there.</span>
          ) : (
            <>
              <span className="menu-label">Move</span>
              <button
                type="button"
                aria-label={`Move "${question.words}" up`}
                disabled={busy || at === 0}
                onClick={() => send({ change: "move", key: question.key, by: -1 })}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Move "${question.words}" down`}
                disabled={busy || at === movable.length - 1}
                onClick={() => send({ change: "move", key: question.key, by: 1 })}
              >
                ↓
              </button>
            </>
          )}
          {mine && (
            <button type="button" className="remove" disabled={busy} onClick={() => remove(question)}>
              {sure === question.key ? "Remove it and its answers" : "Remove"}
            </button>
          )}
        </div>
        <p className="menu-why" role="status">
          {said || (sure === question.key && `${families} answered it. Press Remove again to remove the question and their answers.`)}
        </p>
      </div>
    );
  }

  const adder = (
    <div className="menu-controls">
      <label htmlFor="question-words">A new question</label>
      <input
        id="question-words"
        type="text"
        maxLength={80}
        value={words[ADD] ?? ""}
        onChange={(e) => setWords({ ...words, [ADD]: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Enter") add();
        }}
      />
      {kindControls(ADD, kindOf(ADD, "yes_no"), choices[ADD] ?? "", false, (kind) => setKinds({ ...kinds, [ADD]: kind }))}
      <div className="menu-acts">
        <button type="button" className="next" disabled={busy} onClick={add}>
          Add
        </button>
      </div>
      <p className="menu-why" role="status">
        {note?.about === ADD && note.words}
      </p>
    </div>
  );

  // What a line says of its question: one short label.
  const setting = (question: HostQuestion): Need => (question.asked ? (question.required ? "required" : "optional") : "not asked");
  // How the households answered a question, under its words: a number for each answer. For a multiple-choice
  // question it stands in place of the plain list of its choices.
  const counted = (question: HostQuestion) => {
    const count = counts.find((one) => one.key === question.key);
    // With no family coming yet there is nothing to count: the row is as it is with no count.
    if (!count || count.none + count.said.reduce((sum, one) => sum + one.households, 0) === 0) return null;
    const said = count.said.map((one) => `${one.households} ${one.answer}`);
    return <span className="question-count">{[...said, ...(count.none > 0 ? [`${count.none} no answer`] : [])].join(" · ")}</span>;
  };
  const inside = (question: HostQuestion) => (
    <>
      <span className="question-words">
        {question.words}
        {counted(question) ?? (question.kind === "choice" && <span className="question-choices">{question.choices.join(" · ")}</span>)}
      </span>
      {/* An outlined tag: a setting, not a reply's state (styles.css, .question-need). */}
      <span className={`question-need ${question.asked ? (question.required ? "required" : "optional") : "off"}`}>{setting(question)}</span>
      {/* With Edit, a row is a button, and says so with an arrow: it points down while the row is open. */}
      {editing && <span className="question-arrow" aria-hidden="true" />}
    </>
  );

  return (
    <section className="hostpanel" aria-label="Questions">
      <div className="households-head">
        <p className="links-title">The questions</p>
        <button type="button" className="edit" aria-pressed={editing} onClick={toggle}>
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {editing && <p className="help menu-hint">Tap a question to change it. Each change is saved at once.</p>}
      <ul className={editing ? "questions editing" : "questions"}>
        {questions.map((question) => (
          <li key={question.key} className={question.asked ? "question" : "question off"}>
            {editing ? (
              <button type="button" className="question-line" aria-expanded={open === question.key} onClick={() => tap(question.key)}>
                {inside(question)}
              </button>
            ) : (
              <div className="question-line">{inside(question)}</div>
            )}
            {open === question.key && controls(question)}
          </li>
        ))}
        {editing && (
          <li className="question adds">
            <button type="button" className="question-line add" aria-expanded={open === ADD} onClick={() => tap(ADD)}>
              <span className="question-words">+ Add a question</span>
            </button>
            {open === ADD && adder}
          </li>
        )}
      </ul>
      {/* A refusal that arrives after its question was closed is still said. */}
      {editing && note && note.about !== open && (
        <p className="menu-why" role="status">
          {note.words}
        </p>
      )}
    </section>
  );
}

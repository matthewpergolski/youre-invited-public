import { type FormEvent, type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Dish, Now, Question, Reply, ReplyAnswer, ReplyToSend, Saved, Seat, Taken } from "../api/client";
import { countOnce } from "../counting";
import { asked, type Gathering, WORDS } from "../gathering";
import { afterKeyboard, keyboardAway, scrolling, toTheMiddle, watchKeyboard } from "../keyboard";
import { AnswerControl } from "./AnswerControl";
import { DishPicker, whoHasWhat } from "./DishPicker";

const MISSING: Record<string, string> = {
  headcount: "Please type how many are coming, as a number.",
  names: "Please type who is coming.",
  food_note: "Please type the note for the cook.",
};
const ANSWER_MISSING = "Please answer this question.";
// The most people one reply can count: the server's own limit (`MAX_PEOPLE`, backend/events/replies.py).
const MOST_PEOPLE = 99;
const NOT_A_NUMBER = `Please type a number from 1 to ${MOST_PEOPLE}.`;
// The boxes a guest types in. The names' box has room for more than one line, so that every name can be read back.
const BOXES = 'input[type="text"], input[type="number"], textarea';

// The reply form. One question at a time: a typed answer is confirmed with Next (or Enter), and a picked
// answer moves on by itself. A No needs only the last name. A question that must be answered cannot be
// passed empty; one that need not be can be skipped. `earlier` is the reply this browser sent before, when
// the household is changing it: then every question is open and filled in. `stamp` is the mark of
// `questions`: the server refuses a reply whose questions are older than its own, and sends the new ones. `gathering`:
// whom the event is for, in the form's words.
export function ReplyForm({
  gathering,
  questions,
  stamp,
  dishes,
  table,
  earlier,
  send,
  onSaved,
  onRefused,
  onKeep,
  name,
  onTaken,
}: {
  gathering: Gathering;
  questions: Question[];
  stamp: string;
  dishes: Dish[];
  table: Seat[];
  earlier: Reply | null;
  send: (reply: ReplyToSend) => Promise<ReplyAnswer>;
  onSaved: (saved: Saved) => void;
  // What the server says the page should now have: the table, the dishes, the questions.
  onRefused: (now: Now) => void;
  onKeep?: () => void;
  // The last name already in its box: the host replies for an invited family by its name.
  name?: string;
  // The host's form: a last name that has a reply offers "View their reply", which gives the reply to host mode.
  onTaken?: (taken: Taken) => void;
}) {
  const asks = (key: string) => questions.find((question) => question.key === key);
  const said = WORDS[gathering];
  const words = (key: string) => asked(gathering, key, asks(key)?.words ?? "");
  const missing = (key: string) => ({ ...MISSING, household: said.missingName, dishes: said.missingDish })[key];
  const must = (key: string) => asks(key)?.required ?? false;
  // The words over a box, which say when it may be left empty.
  const label = (key: string) => (must(key) ? words(key) : `${words(key)} (optional)`);
  const own = questions.filter((question) => question.kind !== "built_in");
  // The questions after "Can you make it?", in the host's order: built in or the host's own, as the server lists them.
  const steps = questions.filter((question) => question.key !== "coming").map((question) => question.key);

  const [coming, setComing] = useState<boolean | null>(earlier ? earlier.coming : null);
  const [household, setHousehold] = useState(earlier?.household ?? name ?? "");
  const [headcount, setHeadcount] = useState(earlier?.coming && earlier.headcount ? String(earlier.headcount) : "");
  // The number box holds something that is no number (letters): it reads as empty, and is not.
  const [noNumber, setNoNumber] = useState(false);
  const [names, setNames] = useState(earlier?.names ?? "");
  const [picked, setPicked] = useState<string[]>(earlier?.dishes ?? []);
  const [otherDetail, setOtherDetail] = useState(earlier?.other_detail ?? "");
  const [foodNote, setFoodNote] = useState(earlier?.food_note ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(earlier?.answers ?? {});
  // The last name has a reply from another phone or computer: the form asks whether this is that household
  // (the host, 2026-10-23). `another`: it is not; it adds its first names, and replies as "Birch (Tom and Ann)".
  const [sameName, setSameName] = useState<Taken | null>(null);
  // The server's words for that household: "Yes, that's us" says them.
  const [takenWords, setTakenWords] = useState("");
  const [another, setAnother] = useState(false);
  const [firstNames, setFirstNames] = useState("");
  const firstBox = useRef<HTMLInputElement>(null);
  // "Can you make it?" not asked: a reply means yes. Asked, and it may be left empty: an empty one means yes too.
  const going = coming ?? (asks("coming") && must("coming") ? null : true);
  // How many of `steps` this guest has opened.
  const [reached, setReached] = useState(earlier?.coming ? steps.length : earlier || going ? 1 : 0);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [needs, setNeeds] = useState<string | null>(null);
  const [error, setError] = useState("");
  // The words beside Reply are about one question: that question says them aloud, and they are not said twice.
  const [errorAt, setErrorAt] = useState("");
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // The questions changed under the guest (a refusal brought the new ones): every question is open, so that
  // one that is new is seen.
  const [had, setHad] = useState(stamp);
  if (had !== stamp) {
    setHad(stamp);
    setReached(steps.length);
  }

  // A dish that another household took in the meantime is no longer this household's pick.
  const { taken } = whoHasWhat(dishes, table);
  const mine = picked.filter((key) => !taken[key] && dishes.some((dish) => dish.key === key));

  // Whether a question has an answer; and, for the number of people, whether its box is empty (a box with
  // something that is not a number is neither).
  const has: Record<string, boolean> = {
    household: household.trim() !== "",
    headcount: /^\d+$/.test(headcount.trim()) && Number(headcount) >= 1 && Number(headcount) <= MOST_PEOPLE,
    names: names.trim() !== "",
    dishes: mine.length > 0,
    food_note: foodNote.trim() !== "",
    ...Object.fromEntries(own.map((question) => [question.key, Boolean(answers[question.key]?.trim())])),
  };
  const empty = (step: string) => (step === "headcount" ? headcount.trim() === "" && !noNumber : !has[step]);
  // A question is done when it has an answer, or needs none and has none.
  const done = (step: string) => has[step] || (!must(step) && empty(step));
  const at = Math.min(reached, steps.length);
  // A question shows when the form asks it and the guest has come to it. A No shows the last name only.
  const shown = (step: string) =>
    steps.includes(step) && (going === false ? step === "household" : going === true && steps.indexOf(step) < at);
  const replyShows = going === false ? !asks("household") || done("household") : going === true && at >= steps.length;

  // A box a guest types in stays above a phone's keyboard.
  useEffect(() => watchKeyboard(), []);

  // A form that takes the place of a longer view (the host's card, the thanks) is seen from its top. On a
  // phone the page keeps room to scroll under the form (styles.css), so it would else stay where that view
  // was left: on the form's foot. At once, with no slide, and before the form is first painted: it is another view.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  // Bring a question that just opened into view, and put the cursor in its box. This runs inside the tap or
  // the key press that opened the question: a phone brings its keyboard up, and moves the page for it, only
  // for a cursor that is set there. So the question is drawn first (`flushSync`), and not a moment later.
  function arrive(step: string | undefined) {
    const el = step ? form.current?.querySelector<HTMLElement>(`[data-step="${step}"]`) : null;
    if (!el) return;
    // A short question sits in the middle of what can be seen. A long one (the dishes, once several
    // households have replied) starts at the top, so that its first line is not scrolled away.
    const scroll = () => {
      if (el.getBoundingClientRect().height > window.innerHeight * 0.8) el.scrollIntoView?.({ behavior: scrolling(), block: "start" });
      else toTheMiddle(el);
    };
    const box = el.querySelector<HTMLElement>(BOXES);
    if (box) {
      // Another box to type in: the keyboard stays up.
      scroll();
      box.focus({ preventScroll: true });
    } else afterKeyboard(scroll);
  }

  function choose(yes: boolean) {
    // The first answer to the first question: a reply was started. Once for each load of the page.
    countOnce("reply-started");
    flushSync(() => {
      setComing(yes);
      setReached((now) => Math.max(now, 1));
    });
    if (!household) arrive(yes ? steps[0] : "household");
  }

  // Say what a question lacks, and put the cursor in its box. False when it lacks something. A number of people
  // that is typed and not one the site takes says so.
  function check(step: string): boolean {
    const ok = done(step);
    const why = step === "headcount" && !empty(step) ? NOT_A_NUMBER : (missing(step) ?? ANSWER_MISSING);
    setNeeds(ok ? null : step);
    setMessages((now) => ({ ...now, [step]: ok ? "" : why }));
    if (!ok) form.current?.querySelector<HTMLElement>(`[data-step="${step}"] :is(input, textarea)`)?.focus();
    return ok;
  }

  // Confirm the question at `index`, and open the one after it.
  function next(index: number) {
    if (!check(steps[index])) return;
    flushSync(() => setReached((now) => (now === index + 1 ? index + 2 : now)));
    arrive(steps[index + 1]);
  }

  // What a guest types in a box. A box that is full says so; without it, typing just stops.
  function typed(step: string, value: string, limit: number, set: (value: string) => void) {
    set(value);
    setNeeds(null);
    setMessages((now) => ({ ...now, [step]: value.length >= limit ? `That is the limit: ${limit} characters.` : "" }));
  }

  function pick(now: string[]) {
    setPicked(now);
    setMessages((had) => ({ ...had, dishes: "" }));
    // A picked dish brings in the question after the dishes.
    const index = steps.indexOf("dishes");
    if (now.length) setReached((had) => (had === index + 1 ? index + 2 : had));
  }

  // Enter confirms the current question. It sends the reply only once Reply is showing. In the names' box too, which
  // takes no new line: a list of names is one line, that the box wraps.
  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    const box = e.target as HTMLElement;
    if (e.key !== "Enter" || !box.matches(BOXES)) return;
    if (replyShows && !(box instanceof HTMLTextAreaElement)) return;
    e.preventDefault();
    if (replyShows) return form.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    const index = steps.indexOf(box.closest<HTMLElement>("[data-step]")?.dataset.step ?? "");
    if (index >= 0 && nextShows(index)) next(index);
  }

  // The last question has no Next: Reply follows it.
  const nextShows = (index: number) => going === true && at === index + 1 && index + 1 < steps.length;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (going === null) {
      setError("Please choose Yes or No for attendance.");
      return;
    }
    // The first question that lacks something says so, and nothing is sent.
    if (!(going ? steps : steps.filter((step) => step === "household")).every(check)) return;
    // Another household of a last name that has a reply: its first names tell it apart, and are needed.
    const both = `${household.trim()} (${firstNames.trim()})`;
    if (another && (!firstNames.trim() || both.length > 60)) {
      setNeeds("household");
      setMessages((now) => ({
        ...now,
        household: firstNames.trim() ? said.tooLongApart : said.missingApart,
      }));
      firstBox.current?.focus();
      return;
    }
    // A question that the form does not ask has no value in what is sent.
    const name = asks("household") ? (another ? both : household.trim()) : undefined;
    const reply: ReplyToSend = going
      ? {
          ...(asks("coming") ? { coming } : {}),
          household: name,
          ...(asks("headcount") ? { headcount: has.headcount ? Number(headcount) : null } : {}),
          ...(asks("names") ? { names: names.trim() } : {}),
          ...(asks("dishes") ? { dishes: mine, other_detail: otherDetail.trim() || null } : {}),
          ...(asks("food_note") ? { food_note: foodNote.trim() || null } : {}),
          // Every one of the host's questions is sent, so that one left empty now is cleared.
          ...(own.length
            ? { answers: Object.fromEntries(own.map((question) => [question.key, answers[question.key]?.trim() || null])) }
            : {}),
          stamp,
        }
      : { coming: false, household: name, stamp };
    setSending(true);
    // The thanks comes up at the top of the page. A phone's keyboard must be away by then: it is put away
    // now, while the reply is on its way, and the thanks waits for it.
    const away = keyboardAway();
    const answer = await send(reply);
    setSending(false);
    if ("saved" in answer) {
      await away;
      onSaved(answer.saved);
      return;
    }
    const { refused, field, taken: hasIt, ...now } = answer;
    const at = field && steps.includes(field) ? field : "";
    onRefused(now);
    // A last name that has a reply: the question takes the place of the words.
    if (hasIt && at === "household") {
      flushSync(() => {
        setSameName(hasIt);
        setTakenWords(refused);
        setAnother(false);
        setError("");
        setErrorAt("");
        setMessages((had) => ({ ...had, household: "" }));
      });
      arrive("household");
      // The cursor goes to the question, so that a screen reader says it.
      form.current?.querySelector<HTMLElement>(".taken-ask")?.focus({ preventScroll: true });
      return;
    }
    // Reply is on again before the focus can go back to it.
    flushSync(() => {
      setSending(false);
      setError(refused);
      setErrorAt(at);
    });
    // Words about no question: the focus goes back to Reply, where the next step is (keyboardAway took it away), and
    // Enter tries again. The alert says why by itself.
    if (!at) form.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus({ preventScroll: true });
    // Words about one question go to it as well: its step opens, its words are under it, the page goes there, and
    // the cursor goes to its box, or to its first choice.
    if (at) {
      flushSync(() => {
        setReached((had) => Math.max(had, steps.indexOf(at) + 1));
        setNeeds(at);
        setMessages((had) => ({ ...had, [at]: refused }));
      });
      arrive(at);
      const first = form.current?.querySelector<HTMLElement>(
        `[data-step="${at}"] :is(input, textarea):not([disabled]), [data-step="${at}"] select`,
      );
      if (first && document.activeElement !== first && !first.matches(BOXES)) first.focus({ preventScroll: true });
    }
  }

  // Next under a question. One that may be left empty says Skip until it is answered.
  const nextButton = (step: string) => {
    const index = steps.indexOf(step);
    return nextShows(index) ? (
      <button type="button" className="next" onClick={() => next(index)}>
        {must(step) || !empty(step) ? "Next" : "Skip"}
      </button>
    ) : null;
  };
  const message = (step: string) => (
    <p className="step-msg" id={`msg-${step}`} role="alert">
      {messages[step]}
    </p>
  );

  // A last name that has a reply: is this that household? The names are those the table shows every guest. The
  // host's form offers that reply in place of "Yes, that's us". The first names fit beside the last name in 60.
  function askTaken(it: Taken) {
    const who = `${it.household} family${it.names ? ` (${it.names})` : ""}`;
    const room = Math.max(1, 60 - household.trim().length - 3);
    return (
      // biome-ignore lint/a11y/useSemanticElements: a fieldset draws a frame; this is a question with two answers
      <div className="taken" role="group" aria-labelledby="taken-ask">
        <p className="taken-ask" id="taken-ask" tabIndex={-1}>
          {onTaken ? said.hostSameName(it.household, who) : said.sameName(it.household, who)}
        </p>
        {another ? (
          <>
            <label htmlFor="first_names">{onTaken ? said.hostApart : said.apart(it.host)}</label>
            <input
              id="first_names"
              ref={firstBox}
              type="text"
              className={needs === "household" ? "needs" : undefined}
              aria-required="true"
              aria-describedby="msg-household"
              maxLength={room}
              value={firstNames}
              onChange={(e) => typed("household", e.target.value, room, setFirstNames)}
            />
          </>
        ) : (
          <div className="taken-buttons">
            <button
              type="button"
              className="change-reply"
              onClick={() => {
                if (onTaken) return onTaken(it);
                setSameName(null);
                setMessages((had) => ({ ...had, household: takenWords }));
              }}
            >
              {onTaken ? "View their reply" : said.thatsMe}
            </button>
            <button
              type="button"
              className="change-reply"
              onClick={() => {
                flushSync(() => setAnother(true));
                firstBox.current?.focus();
              }}
            >
              {onTaken ? said.hostNotThem(it.household) : said.notMe(it.household)}
            </button>
          </div>
        )}
      </div>
    );
  }

  // One question's part of the form. The built-in ones each have their own box; the host's own share one shape.
  function field(step: string) {
    switch (step) {
      case "household":
        return (
          <div className="field step" data-step="household" key="household">
            <label htmlFor="last_name">{label("household")}</label>
            <input
              id="last_name"
              type="text"
              className={needs === "household" ? "needs" : undefined}
              aria-required={must("household")}
              aria-describedby={sameName ? "taken-ask msg-household" : "msg-household"}
              autoComplete={said.nameAutofill}
              maxLength={60}
              placeholder={said.namePlaceholder}
              value={household}
              onChange={(e) => {
                // Another last name is another question.
                setSameName(null);
                setAnother(false);
                typed("household", e.target.value, 60, setHousehold);
              }}
            />
            {sameName && askTaken(sameName)}
            {message("household")}
            {nextButton("household")}
          </div>
        );
      case "headcount":
        return (
          <div className="field step" data-step="headcount" key="headcount">
            <label htmlFor="headcount">{label("headcount")}</label>
            <input
              id="headcount"
              type="number"
              className={needs === "headcount" ? "needs" : undefined}
              aria-required={must("headcount")}
              aria-describedby="msg-headcount"
              min={1}
              step={1}
              inputMode="numeric"
              placeholder="Such as 4"
              value={headcount}
              onChange={(e) => {
                setHeadcount(e.target.value);
                setNoNumber(e.target.validity.badInput);
                setNeeds(null);
                setMessages((now) => ({ ...now, headcount: "" }));
              }}
            />
            {message("headcount")}
            {nextButton("headcount")}
          </div>
        );
      case "names":
        return (
          <div className="field step" data-step="names" key="names">
            <label htmlFor="names">{label("names")}</label>
            <NamesBox
              className={needs === "names" ? "needs" : undefined}
              required={must("names")}
              value={names}
              onChange={(value) => typed("names", value, 200, setNames)}
            />
            {message("names")}
            <span className="help">First names are enough.</span>
            {nextButton("names")}
          </div>
        );
      case "dishes":
        return (
          <div className="field step" data-step="dishes" key="dishes">
            <DishPicker
              words={label("dishes")}
              takenBy={said.takenBy}
              dishes={dishes}
              table={table}
              picked={mine}
              onPick={pick}
              otherDetail={otherDetail}
              onOtherDetail={setOtherDetail}
            />
            {message("dishes")}
            {/* A dish that is picked moves on by itself. With no dish to pick, a family that need bring none says so. */}
            {!must("dishes") && nextButton("dishes")}
          </div>
        );
      case "food_note":
        return (
          <div className="field step" data-step="food_note" key="food_note">
            <label htmlFor="food_note">{label("food_note")}</label>
            <input
              id="food_note"
              type="text"
              className={needs === "food_note" ? "needs" : undefined}
              aria-required={must("food_note")}
              aria-describedby="msg-food_note"
              maxLength={500}
              value={foodNote}
              onChange={(e) => typed("food_note", e.target.value, 500, setFoodNote)}
            />
            {message("food_note")}
            {nextButton("food_note")}
          </div>
        );
      default: {
        const question = own.find((one) => one.key === step);
        if (!question) return null;
        return (
          <div className="field step" data-step={question.key} key={question.key}>
            <span>{question.words}</span>
            <AnswerControl
              question={question}
              name={`answer-${question.key}`}
              value={answers[question.key] ?? ""}
              onChange={(value) => {
                setAnswers((now) => ({ ...now, [question.key]: value }));
                setMessages((now) => ({ ...now, [question.key]: "" }));
              }}
            />
            {message(question.key)}
            {nextButton(question.key)}
          </div>
        );
      }
    }
  }

  return (
    <form id="reply-form" ref={form} noValidate onSubmit={onSubmit} onKeyDown={onKeyDown}>
      {asks("coming") && (
        <div className="field">
          <span id="coming-label">{label("coming")}</span>
          <div className="choices" role="radiogroup" aria-labelledby="coming-label">
            <label>
              <input type="radio" name="coming" value="yes" checked={coming === true} onChange={() => choose(true)} /> Yes
            </label>
            <label>
              <input type="radio" name="coming" value="no" checked={coming === false} onChange={() => choose(false)} /> No
            </label>
          </div>
        </div>
      )}

      {/* The questions in the host's order. */}
      {steps.map((step) => shown(step) && field(step))}

      {/* Why a reply was not taken: beside Reply, where the tap was. */}
      {error && (
        <div className="error reply-error" role={errorAt ? undefined : "alert"}>
          {error}
        </div>
      )}
      {replyShows && (
        <button type="submit" className="step" disabled={sending}>
          Reply
        </button>
      )}
      {earlier && onKeep && (
        <button type="button" className="change-reply" onClick={onKeep}>
          Keep my reply as it is
        </button>
      )}
    </form>
  );
}

// The names' box: one line at first, it grows with its words to four lines (styles.css), and then scrolls. A line break,
// pasted in, is a space, as in a box of one line.
function NamesBox({
  className,
  required,
  value,
  onChange,
}: {
  className?: string;
  required: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  // The box is as tall as its words, measured again when they change and when the screen does (a phone turned). It
  // keeps the count of their lines, not a height in pixels, so that its lines grow with the text size (styles.css).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words are why it measures again
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      const style = getComputedStyle(el);
      const words = el.scrollHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
      el.style.setProperty("--lines", String(Math.max(1, Math.round(words / Number.parseFloat(style.lineHeight)))));
      el.style.height = "";
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  return (
    <textarea
      id="names"
      ref={box}
      rows={1}
      className={className}
      aria-required={required}
      aria-describedby="msg-names"
      maxLength={200}
      placeholder="Anna, Ben"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\r?\n/g, " "))}
    />
  );
}

import { useEffect, useRef } from "react";
import type { AnswersAnswer, Calendar, Dish, Event, Question, Reply, Seat } from "../api/client";
import { count } from "../counting";
import { WORDS } from "../gathering";
import { scrolling } from "../keyboard";
import { replyLines } from "../reply-lines";
import { showReply } from "../scene";
import { useTheme } from "../themes";
import { AnswersCard } from "./AnswersCard";
import { Countdown } from "./Countdown";
import { DinnerTable } from "./DinnerTable";
import { Turkey } from "./MadeBy";

// What a household sees once it has replied: that the reply is in, what it said, and, when it is coming, the dinner
// table, the calendar links, and the host's own questions. `fresh`: the reply was sent a moment ago. `dishes`: the
// menu, for the labels of the household's dishes.
export function Thanks({
  event,
  reply,
  fresh,
  table,
  dishes,
  questions,
  calendar,
  readOnly = "",
  saveAnswers,
  onAnswered,
  onChange,
}: {
  event: Event;
  reply: Reply;
  fresh: boolean;
  table: Seat[];
  dishes: Dish[];
  questions: Question[];
  calendar: Calendar;
  // The host looks at a household's thanks, and does not answer for it here.
  readOnly?: string;
  saveAnswers: (answers: Record<string, string>) => Promise<AnswersAnswer>;
  onAnswered: (reply: Reply) => void;
  onChange: () => void;
}) {
  const theme = useTheme();
  const title = useRef<HTMLHeadingElement>(null);
  // Reply sits at the foot of a long form. When the thanks follows a reply, the page comes back up to it,
  // and it takes the focus, so that a screen reader says the reply is in. (A phone's keyboard is away by
  // now: the form puts it away when Reply is pressed, and waits for it.)
  useEffect(() => {
    if (!fresh) return;
    title.current?.focus({ preventScroll: true });
    // The thanks can arrive while the card is moved aside by a reveal. So the page scrolls to the thanks' own
    // place on the page (its offsets), not to where the moved card happens to be drawn.
    let top = -14;
    for (let at = title.current?.closest<HTMLElement>(".thanks") ?? null; at; at = at.offsetParent as HTMLElement | null)
      top += at.offsetTop;
    window.scrollTo?.({ top: Math.max(0, top), behavior: scrolling() });
  }, [fresh]);

  useEffect(() => {
    showReply(reply.coming ? "coming" : "not coming");
    return () => showReply(null);
  }, [reply.coming]);

  const { art, says, answered } = theme.thanks;
  const own = questions.filter((question) => question.kind !== "built_in");
  let line = "We received your reply. ";
  if (!fresh) {
    line = reply.coming ? WORDS[event.gathering].downFor : "We have you down as not able to make it. ";
  }
  line += reply.coming ? `Looking forward to ${event.name}.` : WORDS[event.gathering].missYou;

  return (
    <div className="thanks">
      <div className="thanks-head">
        <h2 ref={title} tabIndex={-1}>
          Thank you
        </h2>
        {answered ? (
          <Turkey art={reply.coming ? answered.coming : answered.notComing} says={says} className="thanks-turkey holds-sign" />
        ) : (
          <Turkey art={art} says={says} className="thanks-turkey" />
        )}
      </div>
      <p id="thanks-line">{line}</p>
      <div className="your-reply">
        <h3 id="your-reply-title">Your reply</h3>
        <ul aria-labelledby="your-reply-title">
          {replyLines(reply, dishes, questions, event.gathering).map((said) => (
            <li key={said}>{said}</li>
          ))}
        </ul>
      </div>
      {/* Only a household that is coming sees the table and the calendar links. */}
      {reply.coming && (
        <>
          <Countdown startsAt={event.starts_at} name={event.name} />
          <DinnerTable table={table} meal={event.meal} gathering={event.gathering} landing={fresh} />
          <div id="calendar-line">
            <p id="calendar-title">Add it to your calendar</p>
            {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for a form's boxes; these are three links */}
            <div className="calendar-buttons" role="group" aria-labelledby="calendar-title">
              <a className="open" href={calendar.file} onClick={() => count("calendar-tapped", { kind: "apple" })}>
                Apple
              </a>
              <a
                className="open"
                href={calendar.google}
                target="_blank"
                rel="noopener"
                onClick={() => count("calendar-tapped", { kind: "google" })}
              >
                Google
              </a>
              <a className="open" href={calendar.file} onClick={() => count("calendar-tapped", { kind: "outlook" })}>
                Outlook
              </a>
            </div>
          </div>
          {own.length > 0 && <AnswersCard questions={own} reply={reply} readOnly={readOnly} save={saveAnswers} onSaved={onAnswered} />}
        </>
      )}
      <button type="button" className="change-reply" onClick={onChange}>
        Change your reply
      </button>
    </div>
  );
}

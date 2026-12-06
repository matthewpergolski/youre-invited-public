import { type ReactNode, useEffect, useState } from "react";
import type { Event, FeedbackNote } from "../api/client";
import { daysToGo, daysToReply } from "../when";
import type { Way } from "../your-invitations";
import type { Panel } from "./HostBar";
import { LookButton } from "./LookButton";
import { MadeBy } from "./MadeBy";
import { SoundButton } from "./SoundButton";
import { WayBack } from "./WayBack";

// The invitation's card. Its top says what the event is, when, where, and when to reply by: every word of
// that is the event's own, and the card adds only "You're invited". Below it comes what the page puts in
// the card: the reply form, or the thanks. `above`: what host mode puts over the event's lines. The card's own
// parts: the button that changes the look, a small label of the days to go (the page's styles hide it while a
// large countdown is in the card), and the maker's line at the foot. `toReply`: the family has not replied
// yet, so the line of the day to reply by also says how many days are left. Host mode passes the open panel
// and a feedback hook so the shared foot door can tag a note and refresh Links. `yours`: the way to Your invitations, the
// card's first line, when this page has one. `replied`: the guest's household has replied, so the card has no line of the day to reply by; the host's
// card keeps it.
export function EventCard({
  event,
  children,
  above,
  toReply = false,
  replied = false,
  feedbackPanel = null,
  onFeedback,
  hostDoor = false,
  yours,
}: {
  event: Event;
  children?: ReactNode;
  above?: ReactNode;
  toReply?: boolean;
  replied?: boolean;
  feedbackPanel?: Panel | null;
  onFeedback?: (note: FeedbackNote) => void;
  hostDoor?: boolean;
  yours?: Way | null;
}) {
  // The card's clock looks again each minute, so a page left open past midnight moves its days on: the label of the
  // days to go, and the days left to reply.
  const [, lookAgain] = useState(0);
  useEffect(() => {
    const ticking = setInterval(() => lookAgain((count) => count + 1), 60_000);
    return () => clearInterval(ticking);
  }, []);
  return (
    <section className="card" aria-labelledby="event-name">
      {yours && <WayBack way={yours} />}
      {above}
      <header>
        <div className="topline">
          <p className="eyebrow">You're invited</p>
          <div className="card-buttons">
            <SoundButton />
            <LookButton />
          </div>
        </div>
        <h1 id="event-name">{event.name}</h1>
        <p className="when">
          {event.when_line} <span className="countdown">{daysToGo(event.starts_at, event.time_zone)}</span>
        </p>
        <div className="rule" aria-hidden="true" />
        <p className="place">{event.place_line}</p>
        {!replied && (
          <p className="reply-by">
            {event.reply_line}
            {toReply && <DaysToReply replyBy={event.reply_by} zone={event.time_zone} />}
          </p>
        )}
      </header>
      {children}
      <MadeBy feedbackPanel={feedbackPanel} onFeedback={onFeedback} hostDoor={hostDoor} />
    </section>
  );
}

// The days left to reply, as the card's clock last looked: none after the last day.
function DaysToReply({ replyBy, zone }: { replyBy: string; zone: string }) {
  const left = daysToReply(replyBy, zone);
  if (!left) return null;
  return (
    <>
      {" "}
      <span className={left.soon ? "reply-days soon" : "reply-days"}>{left.words}</span>
    </>
  );
}

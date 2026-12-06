import { useState } from "react";
import { type Invite, sendAnswers, sendReply } from "../api/client";
import { count } from "../counting";
import { WORDS } from "../gathering";
import { reveal, strut } from "../scene";
import { hasWayToYours, type Way } from "../your-invitations";
import { EventCard } from "./EventCard";
import { ReplyForm } from "./ReplyForm";
import { Thanks } from "./Thanks";

// A guest's reply, or its answers, that the server did not take, or that got no answer: counted, so that the
// host can see it later. Only the kind of answer goes into the count (the server's number, 0 for none): never
// its words, and nothing the guest typed.
function notSaved(what: "reply" | "answers", status: number | undefined) {
  count("reply-not-saved", { status: String(status ?? 0), what });
}

const TO_THE_LIST: Way = { to: "/invitations" };

// The guest's card: the event, with the reply form in it, or the thanks when this household has replied. The guest's
// page and the practice page each hold the invitation; this card tells them what it is now. `yours`: the way to Your
// invitations, where the page has its own (the practice page's); else a guest's, when this browser opened another.
export function GuestCard({ invite, onInvite, yours }: { invite: Invite; onInvite: (now: Invite) => void; yours?: Way }) {
  // The household is changing the reply it sent: the form shows again, filled in.
  const [changing, setChanging] = useState(false);
  // The reply was sent a moment ago, in this visit.
  const [fresh, setFresh] = useState(false);
  return (
    <EventCard
      event={invite.event}
      toReply={!invite.reply}
      replied={Boolean(invite.reply)}
      yours={yours ?? (hasWayToYours("guest", invite.opened) ? TO_THE_LIST : null)}
    >
      {invite.reply && !changing ? (
        <Thanks
          event={invite.event}
          reply={invite.reply}
          fresh={fresh}
          table={invite.table}
          dishes={invite.dishes}
          questions={invite.questions}
          calendar={invite.calendar}
          saveAnswers={async (answers) => {
            const answer = await sendAnswers(answers, invite.stamp);
            if ("refused" in answer) notSaved("answers", answer.status);
            // The host changed the questions: the page gets them as they are now.
            if ("refused" in answer && answer.questions && answer.stamp)
              onInvite({ ...invite, questions: answer.questions, stamp: answer.stamp });
            return answer;
          }}
          onAnswered={(reply) => onInvite({ ...invite, reply })}
          onChange={() => {
            setChanging(true);
            setFresh(false);
          }}
        />
      ) : (
        <ReplyForm
          gathering={invite.event.gathering}
          questions={invite.questions}
          stamp={invite.stamp}
          dishes={invite.dishes}
          table={invite.table}
          earlier={invite.reply}
          send={async (reply) => {
            const answer = await sendReply(reply);
            if ("refused" in answer) notSaved("reply", answer.status);
            return answer;
          }}
          onSaved={(saved) => {
            count("reply-sent", { answer: saved.reply.coming ? "coming" : "not coming" });
            // The card dips away, the house shows with the words over it, and the thanks takes the form's
            // place while the card is out of sight. After a yes the large turkey walks.
            // The event comes as the server has it now: the host may have changed the day since the page opened.
            reveal(...WORDS[saved.event.gathering].reveal(saved.event.name, saved.reply), () => {
              onInvite({ ...invite, reply: saved.reply, table: saved.table, event: saved.event, calendar: saved.calendar });
              setChanging(false);
              setFresh(true);
              if (saved.reply.coming) setTimeout(strut, 1500);
            });
          }}
          // Another household was first, or the menu or the questions changed: show them as they are now.
          onRefused={(now) =>
            onInvite({
              ...invite,
              table: now.table ?? invite.table,
              dishes: now.dishes ?? invite.dishes,
              questions: now.questions ?? invite.questions,
              stamp: now.stamp ?? invite.stamp,
            })
          }
          onKeep={() => setChanging(false)}
        />
      )}
    </EventCard>
  );
}

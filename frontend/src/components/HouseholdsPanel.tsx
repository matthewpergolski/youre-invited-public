import { useState } from "react";
import type { Host, HostAnswer, Household, InvitedChange, Question } from "../api/client";
import { forTwo, wordsAt } from "../gathering";
import { hasFood } from "../meal";
import { sayShortDay } from "../when";
import { answerWords } from "./AnswerControl";
import { EmailSwitch } from "./EmailSwitch";
import { HostEmail } from "./HostEmail";
import { ReminderButton } from "./ReminderButton";

// Which families the guest list shows: those that replied, those coming, those not coming, or the invited ones
// that have not replied. None: every family.
type Filter = "replied" | "coming" | "not" | "waiting";
const SHOWING: Record<Filter, string> = { replied: "that replied", coming: "coming", not: "not coming", waiting: "still to reply" };
const shows = (filter: Filter | null, household: Household) => {
  const reply = household.reply;
  if (filter === "replied") return reply !== null;
  if (filter === "coming") return reply?.coming === true;
  if (filter === "not") return reply !== null && !reply.coming;
  if (filter === "waiting") return household.invited && reply === null;
  return true;
};

function status(household: Household): [string, string] {
  if (!household.reply) return ["No reply yet", "waiting"];
  if (!household.reply.coming) return ["Not coming", "not"];
  // 0 is the server's sign for no number: the line under the tiles counts those households.
  return [household.reply.headcount ? `Coming, ${household.reply.headcount}` : "Coming", "coming"];
}

// The Replies panel is who is coming: the tiles, who has not replied, and every household once, in the host's
// order, as one row alike: its name, where its reply stands, and an arrow. A tap opens the row: a reply shows whole,
// with its view, its reminder, and Delete; a household not replied yet offers the host's reply for it.
// The dishes nobody brings yet are the Menu panel's; the answers to the host's questions are counted in Questions. The list opens read only; Edit shows what changes the invited
// list: a box to add, the arrows, and Remove. The list gates nothing: any household can reply.
export function HouseholdsPanel({
  host,
  questions,
  change,
  onChanged,
  setOwn,
  setEmail,
  testEmail,
  setReplyTo,
  clearReplyTo,
  onView,
  onDelete,
  onReply,
}: {
  host: Host;
  questions: Question[];
  change: (change: InvitedChange) => Promise<HostAnswer>;
  onChanged: (host: Host) => void;
  // How many people the host's own household is; null takes the number away.
  setOwn: (headcount: number | null) => Promise<HostAnswer>;
  // The switch for the email about a reply, and a test of it.
  setEmail: (on: boolean) => Promise<HostAnswer>;
  testEmail: () => Promise<string | null>;
  // The host of one invitation's own address for that email: saving it sends a confirm email first.
  setReplyTo: (address: string) => Promise<HostAnswer>;
  clearReplyTo: () => Promise<HostAnswer>;
  onView: (household: Household) => void;
  onDelete: (household: Household) => void;
  // The host's reply for a guest: host mode closes the panel and opens the form in the card, with this name in it.
  onReply: (name?: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  // What the host is typing as the number of the host's own household, until it is saved.
  const [ownTyped, setOwnTyped] = useState<string | null>(null);
  const [note, setNote] = useState("");
  // One change at a time. Two that are on their way together could come back in the other order, and the
  // list would be drawn from the older answer.
  const [busy, setBusy] = useState(false);
  // The families the list shows (a tile, or the count still to reply, chose them), and the rows that are open.
  const [filter, setFilter] = useState<Filter | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const { totals } = host;
  const own = questions.filter((question) => question.kind !== "built_in");
  const food = hasFood(host.event.meal);
  // The panel's guests are the households in its list, invited or replied: a list of two names is not one guest.
  // An event for one person with at most one of them is a table for two: no tiles, no count, no own row, and no
  // line of who is still to reply. A second household brings them back, in the friends' words, as the table does.
  const said = wordsAt(host.event.gathering, host.households.length);
  const solo = forTwo(host.event.gathering, host.households.length);
  // A table for two with its one guest in the list: the button over the list goes, before the reply and after it. That
  // row's own button replies for the guest, with the name in; the card's Host tools keep the empty form.
  const guestInList = solo && host.households.length === 1;
  const noNumber = totals.no_number > 0 && said.noNumber(totals.no_number);
  const people = (number: number) => (number === 1 ? "person" : "people");
  // One word for one count: three tiles count households, and the fourth counts people, with food or not.
  const tiles: [number, string, string, Filter | null][] = [
    [totals.replied, "replied", "", "replied"],
    [totals.coming, "coming", "", "coming"],
    [totals.not_coming, "not coming", "", "not"],
    // The people who are coming: the number the cook needs. The words say what it counts, and why it is amber.
    [totals.people, people(totals.people), "people", null],
  ];
  const invited = host.households.filter((household) => household.invited);
  const listed = host.households.filter((household) => shows(filter, household));
  // A second tap on what chose the families shows every family again.
  const choose = (chosen: Filter) => setFilter((now) => (now === chosen ? null : chosen));
  // Open all and Close all are about every card with a reply, also those a filter does not show; the button is
  // there while the list shows one of them.
  const withReply = host.households.filter((household) => household.reply).map((household) => household.key);
  const showsAReply = !solo && listed.some((household) => household.reply);
  const allOpen = withReply.length > 0 && withReply.every((key) => opened.has(key));
  const flip = (key: string) =>
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const send = (what: InvitedChange) => run(() => change(what));

  async function run(act: () => Promise<HostAnswer>): Promise<boolean> {
    if (busy) return false;
    setNote("");
    setBusy(true);
    const answer = await act();
    setBusy(false);
    if ("refused" in answer) {
      setNote(answer.refused);
      return false;
    }
    onChanged(answer.host);
    return true;
  }

  // The host's own number is saved when the host leaves the box or presses Enter. An empty box takes it away.
  async function saveOwn() {
    if (ownTyped === null) return;
    const text = ownTyped.trim();
    if (text !== "" && !/^\d+$/.test(text)) {
      setNote("Please type a number of people from 1 to 99.");
      return;
    }
    const headcount = text === "" ? null : Number(text);
    // What is in the box is forgotten only when it is still what was saved.
    if (headcount === host.own.headcount || (await run(() => setOwn(headcount)))) setOwnTyped((now) => (now === ownTyped ? null : now));
  }

  async function add() {
    // What is in the box is cleared only when it is still what was sent: a name typed meanwhile stays.
    if (typed.trim() && (await send({ add: typed }))) setTyped((now) => (now === typed ? "" : now));
  }

  return (
    <section className="hostpanel" aria-label="Replies">
      {/* The replies at a glance: three numbers of families, and the people at the table. In two pairs, so that a narrow
          row puts one pair under the other (styles.css, .tiles). */}
      {!solo && (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset draws a frame
        <div className="tiles" role="group" aria-label="The replies so far">
          {[tiles.slice(0, 2), tiles.slice(2)].map((pair) => (
            <ul className="tiles-pair" key={pair[0][1]}>
              {/* Three tiles count families, and show only those families in the list; the people at the table are a number. */}
              {pair.map(([number, word, kind, chosen]) =>
                chosen ? (
                  <li key={chosen} className="chooses">
                    <button type="button" aria-pressed={filter === chosen} onClick={() => choose(chosen)}>
                      <b>{number}</b> <span>{word}</span>
                    </button>
                  </li>
                ) : (
                  <li key={kind} className={kind} aria-label={`${number} ${people(number)} coming`}>
                    <b>{number}</b> <span>{word}</span>
                  </li>
                ),
              )}
            </ul>
          ))}
        </div>
      )}
      {/* The two parts of the people at the table: the guests, and the host's own household once its number is set. */}
      {!solo && (
        <p className="at-table">
          {totals.guests === 1 ? "1 guest" : `${totals.guests} guests`}
          {said.ownLine(host.own.headcount)}
        </p>
      )}
      {/* A reply with the host's own name may count that household twice: the server says so, in words. */}
      {!solo && host.own.twice && (
        // Said aloud when it comes: it can appear the moment the host saves the number, and the total above it may be wrong.
        <p className="own-twice" role="alert">
          {host.own.twice}
        </p>
      )}
      {/* A family that is coming may give no number: the people total does not have it. */}
      {noNumber && <p className="help">{noNumber} of people.</p>}
      {/* A reply that comes by phone: the host types it in the card's form, where the panel's tap takes the host. */}
      {!guestInList && (
        <button type="button" className="open reply-for" onClick={() => onReply()}>
          {said.replyFor}
        </button>
      )}
      {!solo && host.listed > 0 && (
        <p className="invited-line">
          <b>{host.listed} invited.</b>{" "}
          {host.waiting.length === 0 ? (
            "Every one has replied."
          ) : (
            // A count, not each name: the list under it shows each of them, with "No reply yet". The count shows them.
            <>
              <button type="button" className="still-to-reply" aria-pressed={filter === "waiting"} onClick={() => choose("waiting")}>
                {host.waiting.length} still to reply
              </button>
              .
            </>
          )}
        </p>
      )}
      {/* The title, and at its end Open all (or Close all) and Edit, side by side. */}
      <div className="households-head">
        <p className="links-title">The guest list</p>
        <div className="list-actions">
          {showsAReply && (
            <button type="button" className="open-all" onClick={() => setOpened(allOpen ? new Set() : new Set([...opened, ...withReply]))}>
              {allOpen ? "Close all" : "Open all"}
            </button>
          )}
          <button type="button" className="edit" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            {editing ? "Done" : "Edit"}
          </button>
        </div>
      </div>
      {/* Under the title: what a filter shows, with the way back. */}
      {filter && (
        <div className="list-tools">
          <p className="help showing">
            Showing {listed.length} {SHOWING[filter]}.{" "}
            <button type="button" className="show-all" onClick={() => setFilter(null)}>
              Show all
            </button>
          </p>
        </div>
      )}
      {host.households.length === 0 && <p className="help">{said.listEmpty}</p>}
      {/* The host's own household: a card over the list, as the families are, but not a reply: a filtered list leaves
          it out. Its number is set behind Edit. */}
      {!solo && filter === null && (
        <div className="own-household">
          <span className="own-name">{host.own.household}</span>
          <span className="household-mark">{said.ownMark}</span>
          {editing ? (
            <input
              type="number"
              min={1}
              max={99}
              step={1}
              inputMode="numeric"
              placeholder="People"
              aria-label={said.ownBox}
              // Off while a change is on its way: a number typed then would not be saved.
              disabled={busy}
              value={ownTyped ?? host.own.headcount ?? ""}
              onChange={(e) => setOwnTyped(e.target.value)}
              onBlur={saveOwn}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveOwn();
              }}
            />
          ) : (
            // Words, not a pill: the number is the host's own, not a reply's state.
            <span className={host.own.headcount === null ? "own-count unset" : "own-count"}>
              {host.own.headcount === null ? "not set" : `${host.own.headcount} ${host.own.headcount === 1 ? "person" : "people"}`}
            </span>
          )}
        </div>
      )}
      <ul className="households">
        {listed.map((household) => {
          const [words, kind] = status(household);
          const reply = household.reply;
          const at = invited.indexOf(household);
          const answered = reply?.coming ? own.filter((question) => reply.answers[question.key]) : [];
          const open = opened.has(household.key);
          return (
            <li key={household.key}>
              {/* Every row is one line and opens with a tap: a long name ends in "…" until the row is open. */}
              <button type="button" className="household-row" aria-expanded={open} onClick={() => flip(household.key)}>
                <span className="household-says">
                  <span className="household-name">{household.household}</span>
                  <span className={`household-status ${kind}`}>{words}</span>
                </span>
                <span className="question-arrow" aria-hidden="true" />
              </button>
              {/* Not replied yet: one way on, the host's reply for it, in the real form. The pill already says "No reply yet". */}
              {open && !reply && (
                <div className="household-buttons household-first">
                  <button
                    type="button"
                    className="open"
                    aria-label={said.replyForThem(household.household)}
                    onClick={() => onReply(household.household)}
                  >
                    Reply for them
                  </button>
                </div>
              )}
              {/* The whole reply, a label over each part of it. */}
              {open && reply && (
                <>
                  {/* With no list, every reply is off it: the line would only say that the host made none. */}
                  {host.listed > 0 && !household.invited && <p className="household-off">Not on your list.</p>}
                  <dl className="household-reply">
                    {reply.coming && (
                      <>
                        {/* One person: the form asks no names (`questions.held`), so "not given" would blame the guest. */}
                        {host.event.gathering !== "one" && (
                          <div>
                            <dt>Names</dt>
                            <dd>{reply.names || "not given"}</dd>
                          </div>
                        )}
                        {/* With no food the guests are not asked either question: a kept note stays stored and shows again with a meal. */}
                        {food && (
                          <>
                            <div>
                              <dt>Bringing</dt>
                              <dd>{reply.brings.join(", ") || "nothing yet"}</dd>
                            </div>
                            <div>
                              <dt>Allergies</dt>
                              <dd>{reply.food_note || "none given"}</dd>
                            </div>
                          </>
                        )}
                      </>
                    )}
                    {/* Each of the host's own questions that the family answered: its words over the answer. */}
                    {answered.map((question) => (
                      <div key={question.key}>
                        <dt className="household-question">{question.words}</dt>
                        <dd>{answerWords(question, reply.answers[question.key])}</dd>
                      </div>
                    ))}
                    <div>
                      <dt>Replied</dt>
                      <dd>{sayShortDay(reply.replied)}</dd>
                    </div>
                  </dl>
                  {/* Outlined, side by side; a household that is coming has its own reminder picture, which says what it
                      brings. Its choices open on a line of their own under both (styles.css, .reminder-row). */}
                  <div className="household-buttons reminder-row">
                    <button type="button" className="open" aria-label={said.seeWhat(household.household)} onClick={() => onView(household)}>
                      See what they see
                    </button>
                    {reply.coming && !host.links.reminder_hold && (
                      <ReminderButton
                        label="Send their reminder"
                        forWhom={said.them(household.household)}
                        householdKey={household.key}
                        line={said.almostHere(host.event.name)}
                        link={host.links.guest}
                        say={setNote}
                      />
                    )}
                  </div>
                  {/* What cannot be taken back is quiet, on a line of its own, and asks first (host mode). */}
                  <button
                    type="button"
                    className="household-delete"
                    aria-label={`Delete the ${household.household} reply`}
                    onClick={() => onDelete(household)}
                  >
                    Delete their reply
                  </button>
                </>
              )}
              {/* Edit: a row of its own at the row's foot. */}
              {editing && household.invited && (
                <div className="household-edit">
                  <button
                    type="button"
                    aria-label={`Move ${household.household} up`}
                    disabled={busy || at === 0}
                    onClick={() => send({ move: household.key, by: -1 })}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${household.household} down`}
                    disabled={busy || at === invited.length - 1}
                    onClick={() => send({ move: household.key, by: 1 })}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="remove"
                    aria-label={`Remove ${household.household} from your list`}
                    disabled={busy}
                    onClick={() => send({ remove: household.key })}
                  >
                    Remove
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {editing && (
        <div className="menu-add">
          <input
            type="text"
            maxLength={600}
            placeholder={said.listPlaceholder}
            aria-label={said.listLabel}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
            }}
          />
          <button type="button" className="next" disabled={busy} onClick={add}>
            Add
          </button>
        </div>
      )}
      <p className="help" role="status">
        {note || (editing ? said.listNote : "")}
      </p>
      {/* At the foot: the admin is told of a reply by email, when the admin asks for it. The server sends no switch to the
          host of one invitation, who gives an address of their own instead. */}
      {host.email && <EmailSwitch label={said.emailWhen} email={host.email} set={setEmail} test={testEmail} onChanged={onChanged} />}
      {!host.admin && (
        <HostEmail legend={said.emailWhen} replyTo={host.reply_to} save={setReplyTo} clear={clearReplyTo} onChanged={onChanged} />
      )}
    </section>
  );
}

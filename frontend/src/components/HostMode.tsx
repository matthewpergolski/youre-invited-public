import { useEffect, useMemo, useRef, useState } from "react";
import {
  changeInvited,
  changeMenu,
  changeQuestions,
  clearReplyTo,
  deleteReply,
  type EventChange,
  type EventForm,
  type EventRecord,
  type EventTried,
  fetchMap,
  getHost,
  type Host,
  type Household,
  holdTabEvent,
  hostLink,
  type Invite,
  keepDates,
  leaveHost,
  NOT_SAVED,
  type Now,
  type Saved,
  type Seat,
  saveDraft,
  sendHostReply,
  sendPractice,
  sendTestEmail,
  setEmail,
  setOwnHousehold,
  setReplyTo,
  tryEvent,
} from "../api/client";
import { type Gathering, WORDS } from "../gathering";
import { draftKeeper, type Keeper } from "../kept-draft";
import { scrolling } from "../keyboard";
import * as picture from "../picture";
import { reveal } from "../scene";
import type { Step } from "../standing";
import type { TimeOfDay } from "../themes";
import { hasWayToYours, toTheAdminsList, type Way } from "../your-invitations";
import { Countdown } from "./Countdown";
import { DinnerTable } from "./DinnerTable";
import { EventCard } from "./EventCard";
import { type DraftAnswer, type DraftPicture, EventPanel, FIELDS, NAMES, nameOf } from "./EventPanel";
import { HostBar, type Panel, panelButton } from "./HostBar";
import { HouseholdsPanel } from "./HouseholdsPanel";
import { LinksPanel } from "./LinksPanel";
import { MenuPanel } from "./MenuPanel";
import { QuestionsPanel } from "./QuestionsPanel";
import { ReplyForm } from "./ReplyForm";
import { Standing } from "./Standing";
import { Thanks } from "./Thanks";

// What the card shows the host: the dinner table; the form, to reply for a household (with its name in it, for
// an invited one); one household's thanks, as that household sees it; that household's reply, open in the form;
// or a practice run, in its form and then at what a guest would get for it. A practice run is held here only:
// nothing of it is saved. `as`: the invited household not replied yet whose form the host looks at.
type Showing =
  | { what: "table" }
  | { what: "replying"; name?: string }
  | { what: "practicing"; again: Saved | null; as?: Household }
  | { what: "practiced"; saved: Saved }
  | { what: "viewing"; key: string; fresh: boolean }
  | { what: "changing"; key: string };

// The table as one household sees it: its own seat is the one marked.
function tableOf(table: Seat[], household: string): Seat[] {
  return table.map((seat) => ({ ...seat, yours: !seat.host && seat.household === household }));
}

// The draft of the event, from Edit on: its changes so far, the event as it will be with them (as the Event
// panel's form holds it, and as the card says it), and its picture. Nothing of it is saved until "Save changes".
// `would`: the form, its mark, and the table as the last answer had them; none before the first change.
type Draft = {
  number: number;
  tried: EventChange;
  record: EventRecord;
  card: Invite["event"];
  picture: DraftPicture;
  would: Pick<EventTried, "asked" | "stamp" | "table"> | null;
};
// Whether an event as the draft has it differs from the event in use, in a field of the form.
const differs = (record: EventRecord, inUse: EventRecord) => FIELDS.some((field) => record[field] !== inUse[field]);
// What came back after a reload: the kept fields, and whether a kept picture came too.
type Restored = { fields: Array<keyof EventForm>; picture: boolean };
// A change of a draft that came back after a reload, and that the server now refuses.
type Refused = { field: keyof EventForm; value: string; why: string };
// How a kept draft comes back: one of these at a time. "looking" and "trying" (the host's Try again) are the two with
// an attempt on its way, and only the effect that runs them starts one: leaving these two ends the attempt. Held: it could
// not come back, and it stays as it was: this page writes nothing over it. `why`: the words for the host, or with a
// `field` the server's own words about it (`heldWords`). `field`: the saved event's field that the server blames, which the
// host can change here. "settled": what is kept follows the draft on this
// page, and no attempt ever starts again: a Discard is the end of a kept draft.
type Held = { why: string; field?: keyof EventForm };
type BringingBack = "looking" | "trying" | Held | "settled";
const retried = (now: BringingBack): BringingBack => (typeof now === "object" ? "trying" : now);
// Why the host's data is not here yet. It says nothing about the kept draft, which waits for that data, and it ends when
// the data comes. `waiting`: the read has given no answer yet, and its answer is still taken. `kept`: something is kept.
type NoHost = { why: string; waiting: boolean; kept: boolean; trying?: boolean };
const STILL_KEPT = "Your unsaved changes could not be brought back. They are still kept in this tab.";
const STILL_WAITING = "Your unsaved changes are still kept in this tab.";
const TAKING_LONG = "Host mode is taking long to load. This page keeps waiting. You can also try again.";
const NO_ANSWER = "Check your connection, then try again.";
const NOT_READ = "This browser could not read them just now. Try again.";
const PICTURE_NOT_READ =
  "Your picture could not be read just now. Try again. If it still cannot be read, you can only discard these changes.";
// How long a page waits for a kept draft to come back, or for the host's data, before it says so.
const PATIENCE = 15_000;

// After Done or Try again: the line that says there are changes. With no change there is no line, and the cursor goes
// back to the bar's Event, which opened the panel.
const toLineOrEvent = (line: HTMLElement | null) => (line ?? document.getElementById(panelButton("event")))?.focus();

function heldBy(answer: { refused: string; field: string }): Held {
  if (answer.refused === NOT_SAVED) return { why: NO_ANSWER };
  if (!(answer.field in NAMES)) return { why: `${answer.refused} You can also discard them.` };
  return { why: answer.refused, field: answer.field as keyof EventForm };
}
// What a held draft says. A blamed field has its row's name in the Event panel, which opens on the saved event: so the
// saved event's gathering names it.
const heldWords = ({ why, field }: Held, gathering: Gathering) =>
  field
    ? `${nameOf(field, gathering)}: ${why} Tap Event, then Edit, change it, and save. Your kept changes then come back. Or discard them.`
    : why;

// Host mode: the bar and its panels above the card, and in the card what the host is looking at. The
// host's data comes from the host's own routes; a guest's browser never asks for it.
// `onEvent`: the host saved the event's words, dates, or picture. The card and the calendar links are made from
// the event, and the page holds them with the invitation: here they are as they are now.
// `onTrying`: the draft's picture and its framing, which the page shows behind the card in this browser only; or none.
// `keeper`: where the draft is kept, so that a reload in this tab brings it back (`kept-draft.ts`).
export function HostMode({
  invite,
  onEvent = () => {},
  onTrying = () => {},
  onTheme = () => {},
  keeper,
  tools = picture,
  patience = PATIENCE,
}: {
  invite: Invite;
  onEvent?: (event: Invite["event"], calendar: Invite["calendar"]) => void;
  onTrying?: (picture: picture.Framed | "built-in" | null) => void;
  // The theme the host's page shows, and the event's time of day it is drawn at: the draft's, or the saved ones.
  onTheme?: (theme: string, time: TimeOfDay, gathering: Gathering) => void;
  keeper?: Keeper;
  // What reads a kept picture back: the browser's own (`picture.ts`). A test gives its own.
  tools?: Pick<typeof picture, "read">;
  // A test gives its own.
  patience?: number;
}) {
  const [host, setHost] = useState<Host | null>(null);
  const { hosting } = invite;
  // A test gives its own keeper.
  const remembered = useMemo(() => (keeper ? keeper : hosting !== null ? draftKeeper(hosting) : null), [keeper, hosting]);
  const [trouble, setTrouble] = useState("");
  // What went wrong shows under the bar, also after a tap far below it: the page goes to it.
  const troubleLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (trouble) troubleLine.current?.scrollIntoView({ behavior: scrolling(), block: "nearest" });
  }, [trouble]);
  const [panel, setPanel] = useState<Panel | null>(null);
  // The row the Event panel opens at in edit, when the strip's "Finish it" opened it.
  const [eventAt, setEventAt] = useState<Step["at"] | null>(null);
  const [showing, setShowing] = useState<Showing>({ what: "table" });
  const [listing, setListing] = useState(false);
  // The key of the reply the host saved last. Two replies can show one name ("Guest"), so a reply is found by its key.
  const savedKey = useRef("");
  // Why the draft was not saved; and, after it was, the words that say so.
  const [draftFault, setDraftFault] = useState("");
  const [saidSaved, setSaidSaved] = useState("");
  // Set at the tap itself: two taps send one draft.
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  // The flight's pictures of the saved town, asked for in this visit: on their way, come, or not come.
  const [map, setMap] = useState<"getting" | "got" | "failed" | null>(null);
  // The draft, and its changes as the last answer took them: a change that is sent while another is on its way
  // builds on that one. It is held here, above the panels, so that it lives through a practice run.
  const [draft, setDraft] = useState<Draft | null>(null);
  const tried = useRef<EventChange>({});
  // Which draft this is: an answer that comes after its draft ended is not taken into another one.
  const draftNumber = useRef(0);
  // The changes on their way from the Event panel: "Save changes" waits for their answers, so that it saves them too.
  const onTheirWay = useRef<Promise<unknown>>(Promise.resolve());
  // Something in the draft differs from the event in use: there is something to save. A change that the host put
  // back as it was is none.
  const changed = draft !== null && host !== null && (draft.picture !== null || differs(draft.record, host.event));
  // The event as the last answer had it: the end of an empty draft reads it before the page is drawn again.
  const latest = useRef<EventRecord | null>(null);
  // What came back after a reload; and a change of it that the server now refuses.
  const [restored, setRestored] = useState<Restored | null>(null);
  const [refusedBefore, setRefusedBefore] = useState<Refused | null>(null);
  // The kept draft is read back before anything is kept or forgotten.
  const [bringingBack, setBringingBack] = useState<BringingBack>("looking");
  const held = typeof bringingBack === "object" ? bringingBack : null;
  const [noHost, setNoHost] = useState<NoHost | null>(null);
  const askForHost = useRef(() => {});

  // The page shows the draft's theme at the draft's time of day, as it shows its picture. Until a kept draft has been
  // looked for, it names none: the page stays in the theme its head chose. A kept draft that cannot be brought back
  // gives the saved theme.
  const draftTheme = draft?.card.theme ?? invite.event.theme;
  const draftTime = draft?.card.time_of_day ?? invite.event.time_of_day;
  const draftGathering = draft?.card.gathering ?? invite.event.gathering;
  useEffect(() => {
    if (bringingBack !== "looking" || noHost) onTheme(draftTheme, draftTime, draftGathering);
  }, [bringingBack, noHost, draftTheme, draftTime, draftGathering, onTheme]);
  // The page shows the draft's picture, until the draft ends or host mode goes.
  const shownPicture = draft?.picture ?? null;
  useEffect(() => {
    if (!shownPicture) return;
    onTrying(shownPicture);
    return () => onTrying(null);
  }, [shownPicture, onTrying]);
  // The button that the host pressed is gone when a picture goes into the draft, and when Done closes the panel,
  // and when the draft is saved: the cursor goes to what took the button's place, and a screen reader says it.
  const line = useRef<HTMLDivElement>(null);
  const kept = useRef<HTMLParagraphElement>(null);
  const pictureIn = draft?.picture;
  useEffect(() => {
    if (pictureIn) line.current?.focus();
  }, [pictureIn]);
  const toLine = useRef(false);
  useEffect(() => {
    if (panel !== null || !toLine.current) return;
    toLine.current = false;
    toLineOrEvent(line.current);
  }, [panel]);
  useEffect(() => {
    if (!restored || panel !== null || !toLine.current) return;
    toLine.current = false;
    toLineOrEvent(line.current);
  }, [restored, panel]);
  const hostCame = host !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the line moves when the host's data comes, and the cursor goes with it
  useEffect(() => {
    if (saidSaved) kept.current?.focus();
  }, [saidSaved, hostCame]);
  // View, in Replies or in the card's list: the family's view is in the card, under the panels and out of sight
  // on a phone. The page goes to the words that say whose view it is, and the cursor does too. For a family not
  // replied yet, the view is the form it gets.
  const viewNote = useRef<HTMLParagraphElement>(null);
  const toView = useRef(false);
  useEffect(() => {
    if ((showing.what !== "viewing" && showing.what !== "practicing") || !toView.current) return;
    toView.current = false;
    viewNote.current?.focus({ preventScroll: true });
    viewNote.current?.scrollIntoView({ behavior: scrolling(), block: "start" });
  }, [showing]);
  // Reply for a family: the button goes as the form comes, so the cursor goes to the form's first field, and the page
  // goes to the form, which is under the bar on a phone.
  const toForm = useRef(false);
  useEffect(() => {
    if (showing.what !== "replying" || !toForm.current) return;
    toForm.current = false;
    const form = document.getElementById("reply-form");
    form?.querySelector<HTMLElement>("input:not([disabled]), select, textarea")?.focus({ preventScroll: true });
    form?.scrollIntoView({ behavior: scrolling(), block: "start" });
  }, [showing]);
  // A draft with nothing in it ends when its panel closes, by Done or by the bar. The panel sends what a box
  // holds as it closes: its answer is waited for, and a draft that it went into stays. So does a draft whose
  // panel was opened again.
  const panelNow = useRef(panel);
  panelNow.current = panel;
  const emptyDraft = draft !== null && !changed ? draft.number : null;
  const inUse = host?.event;
  useEffect(() => {
    if (emptyDraft === null || panel === "event" || !inUse) return;
    onTheirWay.current.then(() => {
      if (draftNumber.current !== emptyDraft || panelNow.current === "event") return;
      if (latest.current && differs(latest.current, inUse)) return;
      draftNumber.current += 1;
      setDraft(null);
      setDraftFault("");
      setRestored(null);
    });
  }, [emptyDraft, panel, inUse]);
  // The draft is kept in this tab while it has something to save, and forgotten when it has nothing.
  const keptTried = changed ? draft?.tried : undefined;
  const keptPicture = draft?.picture ?? null;
  useEffect(() => {
    if (bringingBack !== "settled" || !remembered) return;
    if (keptTried) remembered.keep({ tried: keptTried, picture: keptPicture });
    else remembered.forget();
  }, [bringingBack, keptTried, keptPicture, remembered]);
  // A reload or a closed tab asks first while there is something to save, where the browser asks at all. The way to
  // the list does not ask: the draft is kept, and comes back with its invitation.
  const toList = useRef(false);
  useEffect(() => {
    if (!changed) return;
    const ask = (leaving: BeforeUnloadEvent) => {
      if (toList.current) return;
      leaving.preventDefault();
      leaving.returnValue = "";
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed]);

  // The host's data, once. Its first answer counts, however late it comes and however many reads are on their way: Try
  // again adds a read, and stops none. The time limit changes only the words. A read that fails while another is on
  // its way blames nothing: that one's answer can still come.
  useEffect(() => {
    let current = true;
    let came = false;
    let reads = 0;
    let unanswered = 0;
    let slow: ReturnType<typeof setTimeout>;
    const say = async (why: string, waiting: boolean) => {
      const got = await remembered?.kept().catch(() => "unread" as const);
      if (current && !came) setNoHost({ why, waiting, kept: !!got });
    };
    const ask = async () => {
      reads += 1;
      unanswered += 1;
      slow = setTimeout(() => say(TAKING_LONG, true), patience);
      const got = await getHost();
      unanswered -= 1;
      clearTimeout(slow);
      if (!current || came) return;
      if (!("host" in got)) return unanswered ? say(TAKING_LONG, true) : say(got.refused, false);
      came = true;
      // The card came from an earlier read. Another tab moved the selection between the two: this load starts over.
      if (got.host.id !== hosting) return window.location.reload();
      holdTabEvent(got.host.id);
      setNoHost(null);
      setHost(got.host);
      // Try again is gone: the cursor goes to what took its place.
      if (reads > 1) setSaidSaved((said) => said || "Host mode loaded.");
    };
    askForHost.current = ask;
    ask();
    return () => {
      current = false;
      clearTimeout(slow);
    };
  }, [hosting, remembered, patience]);

  // A draft kept in this tab comes back once the host's data is here. The server checks its changes again, as
  // the event may have changed since: a change that it refuses now is left out, and its row opens with the
  // words and why. Any other failure says nothing about the draft: it stays kept, whole, also when a change was
  // refused before the failure. This effect owns the attempt: it lives exactly as long as `attempt` does, so any
  // move out of "looking" or "trying" (an answer, the time limit, a Discard) stops the request and the time limit.
  const attempt = host !== null && (bringingBack === "looking" || bringingBack === "trying") ? bringingBack : null;
  useEffect(() => {
    if (!attempt || !remembered) return;
    const stop = new AbortController();
    const current = () => !stop.signal.aborted;
    const limit = setTimeout(() => {
      stop.abort();
      setBringingBack({ why: NO_ANSWER });
    }, patience);
    (async () => {
      const got = await remembered.kept().catch(() => "unread" as const);
      if (!current()) return;
      if (got === "unread") return setBringingBack({ why: NOT_READ });
      if (!got) return setBringingBack("settled");
      let back = got.tried;
      let refusal: Refused | null = null;
      let answer = await tryEvent({}, back, stop.signal);
      while (current() && "refused" in answer && answer.field in back) {
        const field = answer.field as keyof EventForm;
        refusal ??= { field, value: back[field] ?? "", why: answer.refused };
        const { [field]: _, ...rest } = back;
        back = rest;
        answer = await tryEvent({}, back, stop.signal);
      }
      if (!current()) return;
      if ("refused" in answer) return setBringingBack(heldBy(answer));
      let chosen: DraftPicture = got.picture === "built-in" ? "built-in" : null;
      if (got.picture !== null && got.picture !== "built-in") {
        const { picture: jpeg, framing } = got.picture;
        if (jpeg) {
          const read = await tools.read(jpeg).catch(() => null);
          if (!current()) return;
          if (!read) return setBringingBack({ why: PICTURE_NOT_READ });
          chosen = { read, evening: false, spots: [], framing, picture: jpeg };
          // A new framing of the picture in use: not when the built-in picture is in use now, from another tab.
        } else if (answer.record.picture) chosen = { framing };
      }
      setBringingBack("settled");
      draftNumber.current += 1;
      tried.current = back;
      latest.current = answer.record;
      setDraft({ number: draftNumber.current, tried: back, record: answer.record, card: answer.event, picture: chosen, would: answer });
      setRestored({ fields: Object.keys(back) as Array<keyof EventForm>, picture: chosen !== null });
      // Try again is gone: the cursor goes to what took its place.
      if (attempt === "trying") toLine.current = true;
      if (refusal) {
        setRefusedBefore(refusal);
        setPanel("event");
      }
    })();
    return () => {
      stop.abort();
      clearTimeout(limit);
    };
  }, [attempt, remembered, tools, patience]);

  function tryAgain() {
    if (host) return setBringingBack(retried);
    if (!noHost || noHost.trying) return;
    setNoHost({ ...noHost, trying: true });
    askForHost.current();
  }

  const note =
    host === null
      ? noHost && { ...noHost, kept: noHost.kept && bringingBack !== "settled" }
      : bringingBack === "trying"
        ? { why: "", waiting: false, kept: true, trying: true }
        : held && { why: heldWords(held, host.event.gathering), waiting: false, kept: true, trying: false };
  const heldNote = note && (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws a frame; this is a note with two buttons
    <div className="viewing-as trying kept-note" role="group" aria-label={note.kept ? "Your kept changes" : "Loading host mode"}>
      {note.trying ? (
        <p role="status">Trying again…</p>
      ) : note.waiting ? (
        <p role="status">
          {note.kept && `${STILL_WAITING} `}
          {note.why}
        </p>
      ) : (
        <p role="alert">
          {note.kept && `${STILL_KEPT} `}
          {note.why}
        </p>
      )}
      <div className="trying-buttons">
        {/* A draft the host is changing to fix the cause comes first: its Save tries again. */}
        {draft === null && (
          <button type="button" className="next" aria-disabled={note.trying} onClick={tryAgain}>
            Try again
          </button>
        )}
        {note.kept && (
          <button
            type="button"
            className="change-reply"
            disabled={busy}
            onClick={() => {
              if (!window.confirm("Discard your kept changes? They cannot be brought back.")) return;
              setBringingBack("settled");
              setSaidSaved("Your kept changes are discarded.");
            }}
          >
            Discard them
          </button>
        )}
      </div>
    </div>
  );
  const savedLine = saidSaved && (
    <p className="viewing-as" role="status" tabIndex={-1} ref={kept}>
      {saidSaved}
    </p>
  );

  if (host === null) {
    return (
      <EventCard event={invite.event}>
        {savedLine}
        {heldNote}
      </EventCard>
    );
  }

  // The event as the card shows it: as the draft has it. A draft with other food, or for others, has its own form and
  // table: the host sees them on the card and in a practice run before guests do. A reply for a guest is a real one, in
  // the real form.
  const event = draft?.card ?? invite.event;
  const drafted =
    draft?.would && (draft.card.meal !== host.event.meal || draft.card.gathering !== host.event.gathering) ? draft.would : null;
  const said = WORDS[event.gathering];
  const replied = host.households.filter((household) => household.reply);
  // The invited families that have not replied: after those that have, in the list of View as a family.
  const waiting = host.households.filter((household) => household.invited && !household.reply);
  const shown = "key" in showing ? host.households.find((household) => household.key === showing.key) : undefined;
  const toTable = () => setShowing({ what: "table" });
  // From the card's foot, or from Replies, which closes first: there a household not replied yet gives its name.
  const replyForAGuest = (name?: string) => {
    toForm.current = true;
    setShowing({ what: "replying", name });
  };
  const back = (
    <button type="button" className="change-reply" onClick={toTable}>
      Back to the table
    </button>
  );
  const view = (household: Household) => {
    setListing(false);
    toView.current = true;
    setShowing(
      household.reply ? { what: "viewing", key: household.key, fresh: false } : { what: "practicing", again: null, as: household },
    );
  };

  async function remove(household: Household) {
    if (!window.confirm(`Delete the ${household.household} reply?`)) return;
    const answer = await deleteReply(household.key);
    if ("refused" in answer) {
      setTrouble(answer.refused);
      return;
    }
    setHost(answer.host);
    // The household on view is gone: back to the table. Read what is on view now, not at the tap: the host may
    // have gone to another family while this waited, and that one stays.
    setShowing((now) => ("key" in now && now.key === household.key ? { what: "table" } : now));
  }

  // What a refusal brings, when something changed under the form: the menu, the questions, and the dinner table
  // as they are now. The table comes as a guest gets it, so the host's own seat is marked again as the host's.
  const refused = (now: Now) =>
    setHost({
      ...host,
      dishes: now.dishes ?? host.dishes,
      asked: now.questions ?? host.asked,
      stamp: now.stamp ?? host.stamp,
      table: now.table ? now.table.map((seat) => ({ ...seat, yours: seat.host })) : host.table,
    });

  // The form, for the host: a save shows that household's thanks, and the host's browser is tied to no reply.
  const form = (earlier: Household | undefined, name?: string) => (
    <ReplyForm
      key={earlier?.key ?? `new ${name ?? ""}`}
      gathering={host.event.gathering}
      name={name}
      // The questions and the dishes as they are now: the host may have changed them in this visit.
      questions={host.asked}
      stamp={host.stamp}
      dishes={host.dishes}
      table={tableOf(host.table, earlier?.household ?? "")}
      earlier={earlier?.reply ?? null}
      send={async (reply) => {
        const answer = await sendHostReply(reply, earlier?.key);
        if (answer.host) setHost(answer.host);
        if (answer.key) savedKey.current = answer.key;
        return answer;
      }}
      onSaved={() => setShowing({ what: "viewing", key: savedKey.current, fresh: true })}
      onRefused={refused}
      onKeep={earlier ? () => setShowing({ what: "viewing", key: earlier.key, fresh: false }) : undefined}
      // A last name that has a reply: the host's reply replaces none by its name. "View their reply" shows it as it
      // is now: the household may have replied while this form was open.
      onTaken={async (taken) => {
        const now = await getHost();
        if ("host" in now) setHost(now.host);
        else if (now.stale) return setTrouble(now.refused);
        if (!taken.key) return;
        toView.current = true;
        setShowing({ what: "viewing", key: taken.key, fresh: false });
      }}
    />
  );
  const viewed = shown;
  // Over a practice run, all the way through it.
  const practiceBanner = (
    <p className="viewing-as" role="status">
      Practice run. Nothing is saved, and no one else sees it.
    </p>
  );

  let inCard = (
    <div className="thanks host-card">
      <Countdown startsAt={event.starts_at} name={event.name} />
      <DinnerTable table={drafted?.table ?? host.table} meal={event.meal} gathering={event.gathering} />
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset draws a frame */}
      <div className="host-tools" role="group" aria-labelledby="host-tools-title">
        <p className="host-tools-title" id="host-tools-title">
          Host tools
        </p>
        <div className="host-tools-buttons">
          <button type="button" className="open" onClick={() => replyForAGuest()}>
            {said.replyFor}
          </button>
          <button type="button" className="open" aria-expanded={listing} onClick={() => setListing(!listing)}>
            {said.viewAs}
          </button>
          <button type="button" className="open" onClick={() => setShowing({ what: "practicing", again: null })}>
            Practice run
          </button>
        </div>
      </div>
      {listing && (
        <div className="host-families">
          {replied.length === 0 && waiting.length === 0 && <p className="help">{said.noneYet}</p>}
          {replied.map((household) => (
            <button type="button" className="host-family" key={household.key} onClick={() => view(household)}>
              {household.household}
            </button>
          ))}
          {waiting.map((household) => (
            <button type="button" className="host-family" key={household.key} onClick={() => view(household)}>
              {household.household} <span className="household-mark">not replied yet</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
  if (showing.what === "replying") {
    inCard = (
      <>
        {form(undefined, showing.name)}
        {back}
      </>
    );
  } else if (showing.what === "practicing") {
    // The form a guest gets, with the questions, the order, and the menu as they are now. `again`: the host
    // changes the practice reply, as a guest changes a real one.
    const again = showing.again;
    const as = showing.as;
    inCard = (
      <>
        {as ? (
          <p className="viewing-as" role="status" tabIndex={-1} ref={viewNote}>
            {said.notReplied(as.household)}
          </p>
        ) : (
          practiceBanner
        )}
        <ReplyForm
          key="practice"
          gathering={event.gathering}
          questions={drafted?.asked ?? host.asked}
          stamp={drafted?.stamp ?? host.stamp}
          dishes={host.dishes}
          table={again ? again.table : tableOf(drafted?.table ?? host.table, "")}
          earlier={again ? again.reply : null}
          send={(reply) => sendPractice(reply, drafted ? { meal: event.meal, gathering: event.gathering } : undefined)}
          // What a guest would get, the reveal too.
          onSaved={(saved) => reveal(...said.reveal(event.name, saved.reply), () => setShowing({ what: "practiced", saved }))}
          onRefused={(now) => {
            refused(now);
            // A practice reply that is being changed has a table of its own: it gets the newer one too.
            if (again && now.table) setShowing({ what: "practicing", again: { ...again, table: now.table } });
          }}
        />
        {as && (
          <button type="button" className="change-reply" onClick={() => setShowing({ what: "replying", name: as.household })}>
            {said.replyForThem(as.household)}
          </button>
        )}
        {back}
      </>
    );
  } else if (showing.what === "practiced") {
    const saved = showing.saved;
    inCard = (
      <>
        {practiceBanner}
        <Thanks
          event={event}
          reply={saved.reply}
          fresh
          table={saved.table}
          dishes={host.dishes}
          questions={drafted?.asked ?? host.asked}
          calendar={invite.calendar}
          readOnly="A practice run saves nothing."
          saveAnswers={async () => ({ refused: "" })}
          onAnswered={() => {}}
          onChange={() => setShowing({ what: "practicing", again: saved })}
        />
        {back}
      </>
    );
  } else if (showing.what === "changing" && viewed?.reply) {
    inCard = (
      <>
        {form(viewed)}
        {back}
      </>
    );
  } else if (showing.what === "viewing" && viewed?.reply) {
    inCard = (
      <>
        <p className="viewing-as" role="status" tabIndex={-1} ref={viewNote}>
          {said.seeing(viewed.household)}
        </p>
        <Thanks
          event={event}
          reply={viewed.reply}
          fresh={showing.fresh}
          table={tableOf(host.table, viewed.household)}
          dishes={host.dishes}
          questions={host.asked}
          calendar={invite.calendar}
          readOnly={said.onlyThem(viewed.household)}
          saveAnswers={async () => ({ refused: "" })}
          onAnswered={() => {}}
          onChange={() => setShowing({ what: "changing", key: viewed.key })}
        />
        {back}
      </>
    );
  }

  // Edit: a draft begins, with nothing in it and the event as it is. A draft that is there already goes on.
  function startDraft() {
    if (!host || draft) return;
    draftNumber.current += 1;
    tried.current = {};
    latest.current = host.event;
    setDraft({ number: draftNumber.current, tried: {}, record: host.event, card: invite.event, picture: null, would: null });
    setDraftFault("");
    setSaidSaved("");
  }

  // A change in the Event panel: the server checks it with the draft's changes before it, and saves nothing.
  async function changeDraft(change: EventChange): Promise<DraftAnswer> {
    // The draft of the render the panel sent from: a box that the panel sends as it closes is sent a moment
    // later, after a Discard that closed it may have ended that draft.
    const number = draft?.number;
    const answer = await tryEvent(tried.current, change);
    // An answer that comes after its draft ended goes into no draft, and says nothing: not even a refusal.
    if (number !== draftNumber.current) return { refused: "", field: "" };
    if ("refused" in answer) return answer;
    // A field put back as it is in use is no change: it is not kept, and Save does not send it.
    const now = { ...tried.current, ...change };
    if (host)
      for (const field of Object.keys(change) as Array<keyof EventForm>) if (answer.record[field] === host.event[field]) delete now[field];
    tried.current = now;
    latest.current = answer.record;
    setDraft((now) => now && { ...now, tried: tried.current, record: answer.record, card: answer.event, would: answer });
    // A change refused after its panel went away is said above the panels: the next change taken ends that.
    setTrouble("");
    return { record: answer.record };
  }

  const setPicture = (picture: DraftPicture) => setDraft((now) => now && { ...now, picture });

  // "Save changes": every change of the draft and its picture, in one request that the server saves whole or
  // not at all, against the event as it is now. A change that is still on its way is waited for first.
  async function save() {
    if (!draft || saving.current) return;
    saving.current = true;
    setBusy(true);
    setDraftFault("");
    await onTheirWay.current;
    const answer = await saveDraft(tried.current, draft.picture);
    saving.current = false;
    setBusy(false);
    if ("refused" in answer) return setDraftFault(answer.refused);
    draftNumber.current += 1;
    tried.current = {};
    setHost(answer.host);
    onEvent(answer.event, answer.calendar);
    setDraft(null);
    setRestored(null);
    const notYet = "Guests cannot see this invitation yet. Links says what it still needs before you can share it.";
    setSaidSaved(
      held
        ? `Your fix is saved. ${answer.host.links.guest ? "Guests see it at their next visit." : notYet} Your kept changes are not saved.`
        : `Saved. ${answer.host.links.guest ? "Guests see these changes at their next visit." : notYet}`,
    );
    // A new town: its pictures are fetched now, once. Until they come, guests' flight shows no ground pictures.
    if (answer.host.event.map === "missing") getMap();
    // The host changed what stopped the kept draft: it can come back now.
    setBringingBack(retried);
  }

  // The server fetches the saved town's pictures from NASA and the USGS, which takes some seconds.
  async function getMap() {
    if (map === "getting") return;
    setMap("getting");
    const answer = await fetchMap();
    if ("host" in answer) {
      setHost(answer.host);
      setMap("got");
    } else {
      setMap("failed");
      if (answer.stale) setTrouble(answer.refused);
    }
  }

  function discard() {
    draftNumber.current += 1;
    tried.current = {};
    setDraft(null);
    setDraftFault("");
    setRestored(null);
    setRefusedBefore(null);
  }

  // Over the card, all the while the draft has something in it and its panel is closed: through a family's view
  // and a practice run too. It names what came back only where the draft still differs from the event in use: the
  // host may have set a field back since, or another device may have saved the same words.
  const cameBack =
    restored && draft && host
      ? [
          ...restored.fields
            .filter((field) => draft.record[field] !== host.event[field])
            .map((field) => nameOf(field, draft.record.gathering)),
          ...(restored.picture && draft.picture ? ["Picture"] : []),
        ].join(", ")
      : "";
  const draftLine = changed && (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws a frame; this is a note with three buttons
    <div className="viewing-as trying" role="group" aria-label="Your changes" aria-describedby="draft-say" tabIndex={-1} ref={line}>
      <p role="status" id="draft-say">
        {cameBack && `Your unsaved changes are back. They change: ${cameBack}. `}Guests still see the saved version. Save to show them this
        one.
      </p>
      {draftFault && <p role="alert">{draftFault}</p>}
      <div className="trying-buttons">
        <button type="button" className="next" disabled={busy} onClick={save}>
          Save changes
        </button>
        <button type="button" className="change-reply" disabled={busy} onClick={() => setPanel("event")}>
          Keep editing
        </button>
        <button
          type="button"
          className="change-reply"
          disabled={busy}
          onClick={() => {
            discard();
            setPanel(null);
          }}
        >
          Discard
        </button>
      </div>
    </div>
  );
  // Whether guests' flight has the saved town's pictures: under the place on the map, and beside "Saved." while
  // they are fetched after a Save.
  const mapSays =
    map === "getting" ? (
      <p className="help question-note event-map" role="status">
        Getting the map pictures…
      </p>
    ) : map === "failed" || host.event.map === "missing" ? (
      <div className="event-map">
        <p className="help question-note" role={map === "failed" ? "alert" : undefined}>
          {map === "failed" ? "The map pictures could not be fetched." : "The map pictures are not here yet."} Until they are, guests'
          flight shows no ground pictures.
        </p>
        <button type="button" className="change-reply" onClick={getMap}>
          {map === "failed" ? "Try again" : "Get the map pictures"}
        </button>
      </div>
    ) : map === "got" ? (
      <p className="help question-note event-map" role="status">
        Map pictures ready.
      </p>
    ) : null;

  // The admin's list, or this browser's own: the other invitations it hosts, and those it is a guest of. Neither asks
  // about a draft as the page leaves: it is kept.
  const yours: Way | null = host.admin
    ? {
        go: async () => {
          toList.current = true;
          const why = await toTheAdminsList();
          if (why) toList.current = false;
          return why;
        },
      }
    : hasWayToYours("host of one", invite.opened)
      ? {
          to: "/invitations",
          onFollow: () => {
            toList.current = true;
          },
        }
      : null;

  // The host keeps the dates a new invitation started with, from Links or from the Event panel's When row.
  async function keepTheDates() {
    const answer = await keepDates();
    if ("refused" in answer) return answer.refused;
    setHost(answer.host);
    return null;
  }
  function openPanel(next: Panel | null) {
    setSaidSaved("");
    setEventAt(null);
    setPanel(next);
    // Links shows notes from the last host load: refresh when it opens so a new note is there.
    if (next === "links") {
      getHost().then((got) => {
        if ("host" in got) setHost(got.host);
        else if (got.stale) setTrouble(got.refused);
      });
    }
  }
  // The strip's step opens its panel, which takes the strip's place: the cursor goes to that panel's button on the bar.
  // "Finish it" starts a draft, as Edit does, and the Event panel opens at the missing row, with the cursor in its box.
  // Not while a kept draft is still being read back: a new draft then would take its place. (A kept draft that did not
  // come back has its own note, and the strip is not shown.)
  function takeStep(step: Step) {
    openPanel(step.panel);
    const edits = step.at !== undefined && bringingBack === "settled";
    if (edits) {
      startDraft();
      setEventAt(step.at);
    } else document.getElementById(panelButton(step.panel))?.focus();
  }
  // The strip shows with the table on the card and nothing else to do first: no panel, no family's view or practice run,
  // no unsaved change, and no note about a kept draft. Each of those has its own next step.
  const standing = panel === null && showing.what === "table" && !changed && !note && <Standing host={host} onStep={takeStep} />;

  const above = (
    <>
      <HostBar site={host.site} version={host.version} admin={host.admin} eventName={host.event.name} open={panel} onOpen={openPanel} />
      {heldNote}
      {trouble && (
        <p className="error" role="alert" ref={troubleLine}>
          {trouble}
        </p>
      )}
      {standing}
      {panel === "event" && (
        <EventPanel
          event={draft ? draft.record : host.event}
          inUse={host.event}
          replied={host.totals.replied}
          change={changeDraft}
          onLost={setTrouble}
          draft={draft && { picture: draft.picture }}
          canEdit={bringingBack === "settled" || !!held?.field}
          onEdit={startDraft}
          onTry={(picked) => {
            setDraftFault("");
            setPanel(null);
            setPicture(picked);
          }}
          // The built-in picture is a change only while another one is in use.
          onBuiltIn={() => setPicture(host.event.picture ? "built-in" : null)}
          onNotThis={() => setPicture(null)}
          onSending={(all) => {
            onTheirWay.current = Promise.all([onTheirWay.current, all]);
          }}
          onDiscard={discard}
          onClose={() => {
            toLine.current = true;
            setRefusedBefore(null);
            setPanel(null);
          }}
          refusedBefore={refusedBefore}
          startAt={eventAt}
          onKeepDates={host.links.dates_set ? null : keepTheDates}
          map={mapSays}
        />
      )}
      {panel === "links" && (
        <LinksPanel
          site={host.site}
          links={host.links}
          message={host.message}
          gathering={host.event.gathering}
          feedback={host.feedback}
          when={host.event.when_line}
          onKeepDates={keepTheDates}
          replyTo={host.admin ? host.reply_to : undefined}
          onClearReplyTo={async () => {
            const answer = await clearReplyTo();
            if ("refused" in answer) return answer.refused;
            setHost(answer.host);
            return null;
          }}
          onHostLink={
            host.admin
              ? async (fresh) => {
                  const got = await hostLink(host.id, fresh);
                  if ("link" in got) setHost((now) => (now ? { ...now, links: { ...now.links, host: got.link } } : now));
                  return got;
                }
              : undefined
          }
          onGuest={async () => {
            // The guest link is opened only once host mode has ended: while it has not, this browser is
            // still the host's, and would not see what a guest sees.
            if (await leaveHost()) window.location.assign(host.links.guest);
            else setTrouble("Host mode did not end. Check your connection, then try again.");
          }}
        />
      )}
      {panel === "menu" && (
        <MenuPanel
          menu={host.menu}
          meal={host.event.meal}
          stillOpen={host.open_dishes.length}
          drawings={host.drawings}
          change={changeMenu}
          onChanged={setHost}
        />
      )}
      {panel === "questions" && (
        <QuestionsPanel questions={host.questions} counts={host.counts} change={changeQuestions} onChanged={setHost} />
      )}
      {panel === "replies" && (
        <HouseholdsPanel
          host={host}
          questions={host.asked}
          change={changeInvited}
          onChanged={setHost}
          setOwn={setOwnHousehold}
          setEmail={setEmail}
          testEmail={sendTestEmail}
          setReplyTo={setReplyTo}
          clearReplyTo={clearReplyTo}
          onView={view}
          onDelete={remove}
          onReply={(name) => {
            setPanel(null);
            replyForAGuest(name);
          }}
        />
      )}
    </>
  );
  return (
    // A practice run starts as a family that has not replied: its card says the days left to reply.
    <EventCard
      event={event}
      yours={yours}
      above={above}
      toReply={showing.what === "practicing" && showing.again === null}
      hostDoor
      feedbackPanel={panel}
      onFeedback={(note) => setHost((now) => (now ? { ...now, feedback: [note, ...now.feedback] } : now))}
    >
      {/* While the Event panel is open, it says that there are changes; "Save changes" is here once it closes. */}
      {panel !== "event" && draftLine}
      {savedLine}
      {panel !== "event" && map !== null && mapSays}
      {inCard}
    </EventCard>
  );
}

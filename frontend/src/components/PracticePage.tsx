import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { answerInThePage, type Invite } from "../api/client";
import { stopCounting } from "../counting";
import { GATHERING_HELP, GATHERINGS, type Gathering, WHO_IS_INVITED, WORDS } from "../gathering";
import { chooseLook, currentLook, followDevice, holdLookInThePage, type Look } from "../look";
import { MEALS, type Meal } from "../meal";
import { askForLessMotion, lessMotion } from "../motion";
import { AT_TIME_OF_DAY, aPractice, PRACTICE_NAME, type Practice, partyHour } from "../practice";
import { arrival, chooseSound, endReveal, followSound, hear, holdSoundInThePage, soundOn } from "../scene";
import { THEMES, ThemeContext, type TimeOfDay, themeOf, useWornTheme, wearTabIcon } from "../themes";
import { daysToGo } from "../when";
import { toTheAdminsList, type Way } from "../your-invitations";
import { Flight } from "./Flight";
import { GuestCard } from "./GuestCard";
import { LookPicker } from "./LookPicker";
import { FlightAgain } from "./MadeBy";
import { Scene } from "./Scene";

// How one visit to the practice invitation opens: with the flight, as a first visit does; with "Welcome back", as a
// household that has replied and comes back sees it; or at the card, for a person who asked for less motion.
type Opens = "flight" | "welcome back" | "card";
type Visit = { nth: number; opens: Opens };

// The practice page as it opens (main.tsx): from here on, every request to save is answered in the page, the light or
// dark look and the sound are held in the page, as Less motion is, and the page counts nothing.
export function startPractice() {
  const practice = aPractice();
  answerInThePage(practice.answer);
  holdLookInThePage(true);
  holdSoundInThePage(true);
  stopCounting();
  return <PracticePage practice={practice} />;
}

// The admin's practice invitation: the guest's whole path, in any look, with made-up data that the page holds. The bar
// over it changes the look and how it is shown, at once. Nothing is saved: `practice` answers each request to save.
export function PracticePage({ practice }: { practice: Practice }) {
  const [look, setLook] = useState(THEMES[0].key);
  const [meal, setMeal] = useState<Meal>("dinner");
  // The party's time of day, for a look that draws its corner by it. Evening at the start; kept across looks.
  const [time, setTime] = useState<TimeOfDay>("evening");
  const [invite, setInvite] = useState(practice.invite);
  const [visit, setVisit] = useState<Visit>(() => ({ nth: 0, opens: lessMotion() ? "card" : "flight" }));
  const theme = useWornTheme(look, invite.event.time_of_day, invite.event.gathering);
  // Before the browser paints: new art and its colours show in the same frame.
  useLayoutEffect(() => {
    document.documentElement.dataset.occasion = theme.occasion;
    wearTabIcon(theme);
  }, [theme]);

  // The look, or the Time, sets the party's hour, and with it the card's words, its calendar, and its time of day.
  const timeOf = (key: string, now: TimeOfDay) => (themeOf(key).byTimeOfDay ? now : null);
  function retime(key: string, now: TimeOfDay) {
    practice.startAt(partyHour(timeOf(key, now)));
    setInvite(practice.invite());
  }

  // A new visit: what was running ends first, so that a reply on its way lands in the old visit and is then put away.
  function begin(opens: Opens, forget = false) {
    endReveal();
    if (forget) practice.forget();
    setInvite(practice.invite());
    setVisit((now) => ({ nth: now.nth + 1, opens }));
  }

  return (
    <ThemeContext.Provider value={theme}>
      <PracticeBar
        look={look}
        onLook={(key) => {
          setLook(key);
          retime(key, time);
        }}
        time={timeOf(look, time)}
        onTime={(now) => {
          // The card again, at the new hour, as for a new food. A reply already sent stays.
          setTime(now);
          practice.startAt(partyHour(now));
          begin("card");
        }}
        meal={meal}
        onMeal={(now) => {
          // The card again, with the form and the table of this food. A reply already sent stays.
          practice.serve(now);
          setMeal(now);
          begin("card");
        }}
        gathering={invite.event.gathering}
        onGathering={(now) => {
          // The card again, with the form, the table, and the words of this gathering. A reply already sent stays.
          practice.gather(now);
          begin("card");
        }}
        // The same family, later: "Welcome back" once it has replied; before that, the card, as a return visit opens.
        onReopen={() => begin(invite.reply ? "welcome back" : "card")}
        onStartOver={() => begin(lessMotion() ? "card" : "flight", true)}
      />
      <FlightAgain.Provider value={() => begin("flight")}>
        <PracticeVisit key={visit.nth} opens={visit.opens} invite={invite} onInvite={setInvite} />
      </FlightAgain.Provider>
    </ThemeContext.Provider>
  );
}

// The admin's way back, in the card, where a guest finds theirs. The practice saves nothing, so nothing is asked first.
const TO_THE_LIST: Way = { go: toTheAdminsList };

// One visit: the scene, the flight when it opens with one, and the guest's card.
function PracticeVisit({ opens, invite, onInvite }: { opens: Opens; invite: Invite; onInvite: (now: Invite) => void }) {
  const [flying, setFlying] = useState(opens === "flight");
  // Before the card is first drawn, so that it is not shown first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the visit opens
  useLayoutEffect(() => {
    const { reply, event } = invite;
    if (opens === "welcome back" && reply)
      arrival("Welcome back", reply.coming ? daysToGo(event.starts_at, event.time_zone) : WORDS[event.gathering].missYou);
  }, []);
  return (
    <>
      <Scene seen={!flying} greets={opens !== "flight"} />
      {opens === "flight" && (
        // The practice flight lands on no town: a town's pictures are the site's own invitation's.
        <Flight
          town={null}
          onDone={() => {
            setFlying(false);
            document.body.classList.add("landed");
            setTimeout(() => document.body.classList.remove("landed"), 2600);
          }}
        />
      )}
      <main className="page">
        <GuestCard invite={invite} onInvite={onInvite} yours={TO_THE_LIST} />
      </main>
    </>
  );
}

// The bar's two layouts, from one width: wide holds the invitation and its actions in its line; narrow, More holds them.
// The widest line, with the longest look's name, takes about 1,100 pixels (practice.spec.ts checks every look at 1,200).
// The width is 75 times the root's text size: 1,200 pixels at the usual size, and more for larger text. A media query in
// `em` follows the browser's own text size, but not the root's size, which the layout check sets for text at 200%
// (page-checks.ts): so the page reads the root's size, again when the root's box changes.
type Layout = "wide" | "narrow";
const WIDE_IN_TEXT = 75;
const onWidthOrTextSize = (changed: () => void) => {
  const sized = typeof ResizeObserver === "function" ? new ResizeObserver(changed) : null;
  sized?.observe(document.documentElement);
  window.addEventListener("resize", changed);
  return () => {
    sized?.disconnect();
    window.removeEventListener("resize", changed);
  };
};
function useLayout(): Layout {
  const wide = useSyncExternalStore(onWidthOrTextSize, () => {
    const text = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    return window.matchMedia?.(`(min-width: ${WIDE_IN_TEXT * text}px)`).matches ?? false;
  });
  return wide ? "wide" : "narrow";
}

// Where each control of the bar is, in each layout: at the line's start, at its end beside More, or in More. The order
// here is the order in the line and in More. In More, controls under one heading make one named group.
type Control = "mark" | "look" | "food" | "time" | "gathering" | "email" | "startOver" | "reopen" | "settings";
type Spot = "start" | "end" | "more";
const PLACE: Record<Control, Record<Layout, Spot> & { heading?: string }> = {
  mark: { wide: "start", narrow: "more" },
  look: { wide: "start", narrow: "start" },
  food: { wide: "start", narrow: "more", heading: "The invitation" },
  time: { wide: "start", narrow: "more", heading: "The invitation" },
  // In More at every width, with its help: in the wide line, Date's look and its Time leave it no room at 1,200 pixels.
  gathering: { wide: "more", narrow: "more", heading: "The invitation" },
  email: { wide: "end", narrow: "more", heading: "The visit" },
  startOver: { wide: "end", narrow: "more", heading: "The visit" },
  reopen: { wide: "more", narrow: "more", heading: "The visit" },
  settings: { wide: "more", narrow: "more", heading: "The guest's settings" },
};
const CONTROLS = Object.keys(PLACE) as Control[];

// The controls in More, each run under one heading as one group.
function underHeadings(controls: Control[]) {
  const runs: { heading?: string; controls: Control[] }[] = [];
  for (const control of controls) {
    const { heading } = PLACE[control];
    const last = runs.at(-1);
    if (last && last.heading === heading) last.controls.push(control);
    else runs.push({ heading, controls: [control] });
  }
  return runs;
}

// An icon of the bar, 18 pixels unless a size is given.
const icon = (path: ReactNode, size = 18) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {path}
  </svg>
);
const SUN = (
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </>
);
const MOON = <path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a8.6 8.6 0 1 0 11 11z" />;
const MAIL = (
  <>
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="m3.5 7 8.5 6.5L20.5 7" />
  </>
);
const LATER = (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>
);
const AGAIN = <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />;
const MORE = (
  <>
    <circle cx="5" cy="12" r="1.6" fill="currentColor" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <circle cx="19" cy="12" r="1.6" fill="currentColor" />
  </>
);
const CARET = <path d="m6 9 6 6 6-6" />;

// Light or dark: two parts, one of them chosen: radio buttons, so the arrow keys move the choice.
function LightOrDark({ scheme }: { scheme: Look }) {
  const name = useId();
  const parts: [Look, string, ReactNode][] = [
    ["light", "Light", SUN],
    ["dark", "Dark", MOON],
  ];
  return (
    <fieldset className="practice-scheme">
      <legend className="practice-hidden">Light or dark</legend>
      {parts.map(([value, words, picture]) => (
        <label key={value}>
          <input type="radio" name={name} value={value} checked={scheme === value} onChange={() => chooseLook(value)} />
          {icon(picture)}
          {words}
        </label>
      ))}
    </fieldset>
  );
}

// A field of the invitation, as the look is one: its name, quiet, over its value. The value is a list, which a phone
// shows as its own picker. In More it is a row: the name at the start, the list at the end.
function Field<Key extends string>({
  name,
  value,
  choices,
  help,
  onChange,
}: {
  name: string;
  value: Key;
  choices: readonly (readonly [Key, string])[];
  // Words under the row: what each choice does.
  help?: string;
  onChange: (now: Key) => void;
}) {
  const id = useId();
  const field = (
    <span className="practice-field">
      <label className="practice-field-name" htmlFor={id}>
        {name}
      </label>
      <select
        id={id}
        className="practice-field-list"
        value={value}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={(change) => onChange(change.target.value as Key)}
      >
        {choices.map(([key, words]) => (
          <option key={key} value={key}>
            {words}
          </option>
        ))}
      </select>
      <svg className="practice-field-caret" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
        {CARET}
      </svg>
    </span>
  );
  if (!help) return field;
  return (
    <>
      {field}
      <p className="practice-field-help" id={`${id}-help`}>
        {help}
      </p>
    </>
  );
}

const FOODS = MEALS.map((one) => [one.key, one.name] as const);
const WHOM = GATHERINGS.map((one) => [one.key, one.name] as const);
const TIMES = [
  ["day", `Day, ${AT_TIME_OF_DAY.day - 12} pm`],
  ["evening", `Evening, ${AT_TIME_OF_DAY.evening - 12} pm`],
] as const satisfies readonly (readonly [TimeOfDay, string])[];

// A switch with a track: its name says what it is, and does not change; the track says whether it is on.
function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="practice-toggle" onClick={() => onChange(!on)}>
      <span>{children}</span>
      <span className="practice-track" aria-hidden="true" />
    </button>
  );
}

// The bar at the top of the page, apart from the card: the invitation (its look, food, and time); its actions; and More, with the visit and the guest's settings. `PLACE` puts each control in the line or
// in More. The light or dark look and the sound are the same choices as the card's own buttons, so each shows a change
// made by the other. Less motion, the food, the time, and the look are the page's alone.
function PracticeBar({
  look,
  onLook,
  time,
  onTime,
  meal,
  onMeal,
  gathering,
  onGathering,
  onReopen,
  onStartOver,
}: {
  look: string;
  onLook: (key: string) => void;
  // `null`: the look draws the same at any time, and the bar has no Time.
  time: TimeOfDay | null;
  onTime: (time: TimeOfDay) => void;
  meal: Meal;
  onMeal: (meal: Meal) => void;
  gathering: Gathering;
  onGathering: (gathering: Gathering) => void;
  onReopen: () => void;
  onStartOver: () => void;
}) {
  const [scheme, setScheme] = useState<Look>(currentLook);
  useEffect(() => followDevice(setScheme), []);
  const [sound, setSound] = useState(soundOn);
  useEffect(() => followSound(setSound), []);
  const [less, setLess] = useState(lessMotion);
  const [email, setEmail] = useState(false);
  const [more, setMore] = useState(false);
  const layout = useLayout();
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreId = useId();
  const hintId = useId();

  // A press outside More closes it.
  useEffect(() => {
    if (!more) return;
    const away = (event: PointerEvent) => {
      if (!moreButton.current?.parentElement?.contains(event.target as Node)) setMore(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [more]);

  // What starts the card again closes More first, so that the card shows it, with the focus back on More.
  function toCard(start: () => void) {
    if (more) {
      setMore(false);
      moreButton.current?.focus();
    }
    start();
  }

  const drawn: Record<Control, ReactNode> = {
    mark:
      PLACE.mark[layout] === "more" ? (
        <p className="practice-more-note">Practice · nothing is saved</p>
      ) : (
        <span className="practice-mark" title="Practice: nothing is saved">
          Practice
        </span>
      ),
    look: <LookPicker value={look} onChange={onLook} label="Look" labelInSight={layout === "wide"} mascotsNow />,
    food: <Field name="Food" value={meal} choices={FOODS} onChange={(now) => toCard(() => onMeal(now))} />,
    time: time !== null && <Field name="Time" value={time} choices={TIMES} onChange={(now) => toCard(() => onTime(now))} />,
    gathering: (
      <Field
        name={WHO_IS_INVITED}
        value={gathering}
        choices={WHOM}
        help={GATHERING_HELP}
        onChange={(now) => toCard(() => onGathering(now))}
      />
    ),
    email: (
      <button
        type="button"
        className="practice-button"
        onClick={() => {
          setMore(false);
          setEmail(true);
        }}
      >
        {icon(MAIL)}
        See the email
      </button>
    ),
    startOver: (
      <button type="button" className="practice-button" onClick={() => toCard(onStartOver)}>
        {icon(AGAIN)}
        Start over
      </button>
    ),
    reopen: (
      <button type="button" className="practice-button" aria-label="Reopen" aria-describedby={hintId} onClick={() => toCard(onReopen)}>
        {icon(LATER)}
        <span className="practice-two-lines">
          <span>Reopen</span>
          <small id={hintId}>Later, as the same family</small>
        </span>
      </button>
    ),
    settings: (
      <>
        <div className="practice-more-row">
          <span aria-hidden="true">Light or dark</span>
          <LightOrDark scheme={scheme} />
        </div>
        <Toggle
          on={less}
          onChange={(on) => {
            askForLessMotion(on);
            setLess(on);
          }}
        >
          Less motion
        </Toggle>
        <Toggle
          on={sound}
          onChange={(on) => {
            chooseSound(on);
            if (on) hear();
          }}
        >
          Sound
        </Toggle>
      </>
    ),
  };
  // Escape closes More, from its button or from a control in it, with the focus on its button.
  function closeOnEscape(key: KeyboardEvent) {
    if (key.key !== "Escape" || !more) return;
    key.preventDefault();
    setMore(false);
    moreButton.current?.focus();
  }
  const at = (spot: Spot) =>
    CONTROLS.filter((control) => PLACE[control][layout] === spot).map((control) => <Fragment key={control}>{drawn[control]}</Fragment>);
  const inMore = underHeadings(CONTROLS.filter((control) => PLACE[control][layout] === "more"));

  return (
    <section className="practice-bar" data-layout={layout} aria-label="Practice">
      {at("start")}
      <span className="practice-space" />
      {at("end")}
      <div className="practice-more-place">
        <button
          ref={moreButton}
          type="button"
          className="practice-more-open"
          aria-expanded={more}
          aria-controls={moreId}
          onClick={() => setMore(!more)}
          onKeyDown={closeOnEscape}
        >
          {icon(MORE, 20)}
          <span className="practice-more-words">More</span>
        </button>
        <fieldset id={moreId} className="practice-more" hidden={!more} onKeyDown={closeOnEscape}>
          <legend className="practice-hidden">More</legend>
          {inMore.map(({ heading, controls }) => {
            const shown = controls.map((control) => <Fragment key={control}>{drawn[control]}</Fragment>);
            if (!heading) return <Fragment key={controls[0]}>{shown}</Fragment>;
            return (
              <fieldset key={heading} className="practice-more-group">
                <legend>{heading}</legend>
                {shown}
              </fieldset>
            );
          })}
        </fieldset>
      </div>
      {email && <PracticeEmail look={look} meal={meal} onClose={() => setEmail(false)} />}
    </section>
  );
}

// The reply email of the chosen look, as the test email shows it: its moving picture and its colours. The server draws
// it, from a sample reply; nothing is sent.
function PracticeEmail({ look, meal, onClose }: { look: string; meal: Meal; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Over the page, with the focus in it, until Close or Escape. A dialog that is taken away closes with it.
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal?.();
  }, []);
  const address = `/practice/email?${new URLSearchParams({ look, name: PRACTICE_NAME, meal })}`;
  return (
    <dialog ref={dialog} className="practice-email" aria-labelledby="practice-email-title" onClose={onClose}>
      <div className="practice-email-head">
        <h2 id="practice-email-title">The reply email, in {themeOf(look).name}</h2>
        <button type="button" className="practice-button" onClick={onClose}>
          Close
        </button>
      </div>
      <p>The host gets this email for each reply. It shows a sample reply. Nothing is sent.</p>
      {/* Light or dark as the device is, as a mail app shows it. */}
      <iframe title="The reply email" src={address} />
    </dialog>
  );
}

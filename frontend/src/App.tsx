import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { getInvite, holdTabEvent, type Invite, type InviteAnswer } from "./api/client";
import { Flight } from "./components/Flight";
import { GuestCard } from "./components/GuestCard";
import { HostMode } from "./components/HostMode";
import { InvitationsList } from "./components/InvitationsList";
import { Scene } from "./components/Scene";
import { startCounting, stopCounting } from "./counting";
import { forgetTheAsk, opening } from "./flight";
import { drawnGathering, type Gathering, WORDS, wordsAt } from "./gathering";
import { type Framed, frameRoot, IN_THE_MIDDLE, photoAt } from "./picture";
import { arrival } from "./scene";
import { drawnTheme, drawnTimeOfDay, ThemeContext, type TimeOfDay, useWornTheme, wearTabIcon } from "./themes";
import { daysToGo } from "./when";

// The page: it asks for the invitation once, then shows the event's card with the reply form in it, or
// the thanks when this browser has replied; or it says why it cannot.

// `asked`: the invitation already asked for, by the page's start (main.tsx).
export function App({ asked }: { asked?: Promise<InviteAnswer> }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [listing, setListing] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // The flight: the opening of a first visit, or once more when asked. Which one is decided once, as the page opens.
  const [flight] = useState(opening);
  // While the flight plays, it is over the page: nothing of the scene under it can be seen.
  const [flying, setFlying] = useState(flight !== "none");
  // Host mode's welcome: at once, or after the first opening when one plays. Before the browser paints, so that the
  // card is not shown first.
  const [welcome, setWelcome] = useState<[string, string] | null>(null);
  useLayoutEffect(() => {
    if (welcome && !flying) arrival(...welcome);
  }, [welcome, flying]);
  useEffect(forgetTheAsk, []);
  // The look of the page: the saved theme; for the host, the one HostMode names once it has looked for a kept draft.
  // Until then, the theme the page's head left in the root: the kept draft's on a host's page that has one, else the
  // server's. The colours follow it through `data-occasion` (styles.css). The event's time of day goes with it: the
  // root's until the invitation answers, then the invitation's, or for the host the draft's. So does whom it is for.
  const [drafted, setDrafted] = useState<{ theme: string; time: TimeOfDay; gathering: Gathering } | null>(null);
  const wearDraft = useCallback((theme: string, time: TimeOfDay, gathering: Gathering) => setDrafted({ theme, time, gathering }), []);
  const [drawn] = useState(drawnTheme);
  const [drawnTime] = useState(drawnTimeOfDay);
  const [drawnFor] = useState(drawnGathering);
  const shows = invite === null ? drawn : invite.host ? (drafted?.theme ?? drawn ?? invite.event.theme) : invite.event.theme;
  const time = invite === null ? drawnTime : invite.host ? (drafted?.time ?? invite.event.time_of_day) : invite.event.time_of_day;
  const gathering = invite === null ? drawnFor : invite.host ? (drafted?.gathering ?? invite.event.gathering) : invite.event.gathering;
  // What the page wears: its invitation's theme, or none when no invitation is behind it (the list, a refused page).
  // With none, the page draws no scene, asks for no theme's art, and has the neutral look (styles.css).
  const theme = useWornTheme(refused === null ? shows : null, time, gathering);
  // Before the browser paints: new art and its colours show in the same frame.
  useLayoutEffect(() => {
    const root = document.documentElement;
    wearTabIcon(theme);
    if (theme === null) {
      delete root.dataset.occasion;
      delete root.dataset.eventTheme;
      return;
    }
    root.dataset.occasion = theme.occasion;
    return () => {
      delete root.dataset.occasion;
    };
  }, [theme]);
  // The picture behind the card, and how it is framed. The server names it by its mark as the page loads, with its
  // framing. After the host changes it in this page, the page asks again, by the new picture's mark (`--photo`,
  // styles.css). The picture of the host's draft is over it: a chosen one from an address that this page makes for
  // it in this browser alone, with its own framing, or the built-in one, until the draft ends.
  const picture = invite?.event.picture;
  const framing = invite?.event.framing;
  const [tried, setTried] = useState<Framed | "built-in" | null>(null);
  // The address that the page shows; none until the first picture is known: the stylesheet's own is that one.
  const shown = useRef<string | undefined>(undefined);
  // The address that this page made for a tried picture. It is given up only after the page shows another.
  const made = useRef<string | null>(null);
  useEffect(() => {
    if (picture === undefined) return;
    const before = made.current;
    made.current = tried !== null && tried !== "built-in" && tried.picture ? URL.createObjectURL(tried.picture) : null;
    const address = made.current ?? photoAt(tried === "built-in" ? "" : picture);
    if ((shown.current !== undefined || made.current) && shown.current !== address)
      document.documentElement.style.setProperty("--photo", `url("${address}")`);
    shown.current = address;
    if (before) URL.revokeObjectURL(before);
  }, [picture, tried]);
  // The page's own first framing is the server's, in the same numbers: writing it again moves nothing.
  useEffect(() => {
    if (!framing) return;
    frameRoot(document.documentElement, tried === "built-in" ? IN_THE_MIDDLE : (tried?.framing ?? framing));
  }, [framing, tried]);
  useEffect(() => {
    let current = true;
    (asked ?? getInvite()).then((got) => {
      if (!current) return;
      if ("list" in got) {
        setListing(true);
        stopCounting();
      } else if ("invite" in got) {
        // The page opens on the house for the host, and for a family that has replied and comes back; then the
        // card comes up. Asked for before the card is first drawn, so that the card is not shown first.
        const { event, reply, table, host, invitation } = got.invite;
        if (!host) holdTabEvent(invitation, event.name);
        const days = daysToGo(event.starts_at, event.time_zone);
        // Not after the flight played again: it ends at the card, also when it has ended before the card's data came.
        // A guest's "Welcome back" is not after the first opening either. Host mode's welcome is: it says where the
        // host has landed.
        if (host && flight !== "again") {
          const guests = table.filter((seat) => !seat.host);
          setWelcome([
            "You're in host mode",
            [wordsAt(event.gathering, guests.length).welcome(guests), days].filter(Boolean).join(" \u00b7 "),
          ]);
        } else if (!host && flight === "none" && reply) arrival("Welcome back", reply.coming ? days : WORDS[event.gathering].missYou);
        setInvite(got.invite);
        // Only now is this known to be a guest's page. The server gives the host's page no counting values.
        startCounting(got.invite.counting);
      } else {
        setRefused(got.refused);
        stopCounting();
      }
    });
    return () => {
      current = false;
    };
    // `flight` is decided once, as the page opens, and does not change. So is `asked`.
  }, [flight, asked]);

  // Around the card, and over it while the flight plays. After the flight the card's lines rise into place.
  const scene = theme && (
    <>
      <Scene seen={!flying} greets={flight === "none"} />
      {flight !== "none" && (
        <Flight
          town={invite ? invite.event.town : undefined}
          onDone={() => {
            setFlying(false);
            document.body.classList.add("landed");
            setTimeout(() => document.body.classList.remove("landed"), 2600);
          }}
        />
      )}
    </>
  );

  const page = (): ReactNode => {
    if (refused !== null) {
      return (
        <main className="page">
          <p className="notice" role="alert">
            {refused}
          </p>
        </main>
      );
    }
    if (listing) {
      return (
        <main className="page">
          <InvitationsList />
        </main>
      );
    }
    if (invite === null) {
      return (
        <>
          {scene}
          <main className="page" aria-busy="true" />
        </>
      );
    }
    if (invite.host) {
      return (
        <>
          {scene}
          <main className="page">
            <HostMode
              invite={invite}
              // The card, the countdown and the calendar links are made from the event.
              onEvent={(event, calendar) => setInvite({ ...invite, event, calendar })}
              onTrying={setTried}
              onTheme={wearDraft}
            />
          </main>
        </>
      );
    }
    return (
      <>
        {scene}
        <main className="page">
          <GuestCard invite={invite} onInvite={setInvite} />
        </main>
      </>
    );
  };
  return theme ? <ThemeContext.Provider value={theme}>{page()}</ThemeContext.Provider> : page();
}

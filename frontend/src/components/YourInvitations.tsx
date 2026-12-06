import { useEffect, useRef, useState } from "react";
import { getYourInvitations, type OpenedRow, openYourInvitation, removeYourInvitation } from "../api/client";
import { calledBy, pictureOf } from "./InvitationsList";
import { bySection, ListSections } from "./ListSections";

function replied(row: OpenedRow): string {
  if (row.hosted) return "You host this";
  if (!row.reply) return "Not replied yet";
  if (!row.reply.coming) return "You can't make it";
  // 0 is the server's sign for no number: the host asked none, or the box was left empty.
  return row.reply.headcount ? `You replied: coming (${row.reply.headcount})` : "You replied: coming";
}

// This browser's own list: the invitations it opened by their links, a guest's and a host's, each a tile in its own look
// (the picture an app shows for its link). A tap makes it the open one and loads the page again: one page load shows
// one invitation, as a guest or in host mode, as the server decides.
export function YourInvitations() {
  const [rows, setRows] = useState<OpenedRow[] | null>(null);
  const [trouble, setTrouble] = useState("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [earlierOpen, setEarlierOpen] = useState<boolean | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let current = true;
    getYourInvitations().then((got) => {
      if (!current) return;
      if ("refused" in got) setTrouble(got.refused);
      else setRows(got.invitations);
    });
    return () => {
      current = false;
    };
  }, []);
  // A page load starts at what this page is.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  async function choose(row: OpenedRow) {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    const chosen = await openYourInvitation(row.id);
    if ("refused" in chosen) {
      setTrouble(chosen.refused);
      setBusy(false);
      return;
    }
    // A plain visit to an invitation that is over goes back to this list (backend/events/pages.py, `_gives_way`). Host
    // mode opens after the last day too.
    window.location.assign(row.over && !chosen.hosting ? "/?from=list" : "/");
  }

  async function remove(row: OpenedRow, name: string) {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    setSaid("");
    const left = await removeYourInvitation(row.id);
    setBusy(false);
    if ("refused" in left) return setTrouble(left.refused);
    // With none left, the bare address says what a browser with no invitation gets.
    if (left.invitations.length === 0) return window.location.assign("/");
    setRows(left.invitations);
    setSaid(row.hosted ? `${name} is off this list. Its host link brings host mode back.` : `${name} is off this list. Your reply stays.`);
    // The button that was pressed is gone: the focus goes back to the top of the list.
    title.current?.focus();
  }

  const called = calledBy(rows ?? []);
  const { comingUp, earlier } = bySection(rows ?? [], (row) => row.over);
  return (
    <section className="card invitations-card" aria-labelledby="invitations-title">
      <header className="invitations-head">
        <svg className="invitations-mark" viewBox="0 0 40 28" aria-hidden="true">
          <rect width="40" height="28" rx="3" fill="#eff1f3" />
          <path d="M1 27 15 13M39 27 25 13" stroke="#c4cad3" strokeWidth="1.2" />
          <path d="M0 3a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3L21.5 16.5a2.5 2.5 0 0 1-3 0Z" fill="#d6dadf" />
        </svg>
        <h1 id="invitations-title" tabIndex={-1} ref={title}>
          Your invitations
        </h1>
      </header>
      {trouble && (
        <p className="error" role="alert">
          {trouble}
        </p>
      )}
      <p className="help opened-said" role="status">
        {said}
      </p>
      {rows === null ? (
        !trouble && (
          <p className="help" aria-busy="true">
            Loading your invitations.
          </p>
        )
      ) : (
        <ListSections
          comingUp={comingUp}
          earlier={earlier}
          earlierOpen={earlierOpen}
          setEarlierOpen={setEarlierOpen}
          listClass="invitations opened"
          tile={(row) => {
            const name = called.get(row.id) ?? row.name;
            return (
              <li key={row.id} className="opened-tile">
                <button type="button" className="opened-choose" onClick={() => choose(row)} disabled={busy}>
                  <img className="opened-picture" src={pictureOf(row.theme)} alt="" width="1200" height="630" />
                  <span className="opened-words">
                    <span className="invitation-name">{name}</span>
                    <span className="invitation-day">{row.day}</span>
                    {row.over && <span className="opened-over">Over</span>}
                    <span className="opened-reply">{replied(row)}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="opened-remove"
                  aria-label={`Remove ${name} from this list`}
                  onClick={() => remove(row, name)}
                  disabled={busy}
                >
                  Remove from this list
                </button>
              </li>
            );
          }}
        />
      )}
    </section>
  );
}

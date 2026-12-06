import { useEffect, useRef, useState } from "react";
import {
  createInvitation,
  deleteInvitation,
  getInvitations,
  type HiddenRow,
  hideInvitation,
  hostLink,
  type InvitationRow,
  type Invitations,
  leaveHost,
  selectInvitation,
  showInvitation,
  type ThemeStart,
} from "../api/client";
import { WORDS } from "../gathering";
import { countsParts, rowCounts } from "../standing";
import { THEMES, themeOf } from "../themes";
import { bySection, ListSections } from "./ListSections";
import { PlainFoot } from "./MadeBy";
import { CountsLine } from "./Standing";
import { COPIED_HOST_LINK, hostMessage, shareLink } from "./shareLink";

// The name of each row. Rows that would have one name have a number: two rows do not sound alike. The numbers go by id,
// so that a row keeps its number when a new day moves it in the list, and pass over a name that another row has.
// A guest's own list names its tiles so too (YourInvitations).
export function calledBy(rows: Pick<InvitationRow, "id" | "name">[]): Map<number, string> {
  const nameOf = (row: Pick<InvitationRow, "name">) => row.name.trim() || "New invitation";
  const names = new Set(rows.map(nameOf));
  const called = new Map<number, string>();
  const next = new Map<string, number>();
  for (const row of [...rows].sort((one, other) => one.id - other.id)) {
    const name = nameOf(row);
    if (rows.filter((other) => nameOf(other) === name).length === 1) {
      called.set(row.id, name);
      continue;
    }
    let number = (next.get(name) ?? 0) + 1;
    while (names.has(`${name} ${number}`)) number += 1;
    next.set(name, number);
    called.set(row.id, `${name} ${number}`);
  }
  return called;
}

// The server's link card has the same rule (`_card`, backend/events/pages.py): a look it does not know has the plain picture.
// A tile on either list wears it: the picture an app shows for the invitation's link.
export const pictureOf = (theme: string) => (THEMES.some((known) => known.key === theme) ? `/preview/${theme}.png` : "/preview.png");

// What a tile says of the replies, once its link can be shared: the host's counts line (`standing.ts`), the same line
// as host mode's Standing, in the same words as Replies. A household coming may give no number, and counts no one: the tile
// says so, in the words of the host's own totals.
function RepliesSoFar({ row }: { row: InvitationRow }) {
  const noNumber = row.no_number > 0 && WORDS[row.gathering].noNumber(row.no_number);
  return (
    <>
      <CountsLine parts={countsParts(rowCounts(row))} className={row.replied ? "admin-replies" : "admin-replies is-none"} />
      {noNumber && <span className="admin-no-number">{noNumber}</span>}
    </>
  );
}

// A draft is never over: one whose dates were never set has a stand-in last day, and stays under Coming up.
const isOver = (row: InvitationRow) => row.ready && !row.open;

function Mark({ row }: { row: InvitationRow }) {
  if (!row.ready) return <span className="admin-mark">Not shared yet</span>;
  return row.open ? <span className="admin-mark is-open">Open</span> : <span className="admin-mark">Over</span>;
}

// The name a delete is confirmed by: the stored name, or the words an unnamed tile shows. The server has the same rule
// (`hidden.confirms`, backend/events/hidden.py: `strip`, then `casefold`), and the last word. This match may let
// through what the server refuses, never the other way. Lower, upper, then lower again folds each letter as
// `casefold` does (ß and ẞ to ss, ﬁ to fi, ς to σ). The strip takes exactly Python's spaces (`str.isspace`): not
// JavaScript's `\s`, which also takes U+FEFF, so a name that ends with one would be shown without it and then refused.
const OUTER_SPACES =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Python's strip takes these separators as spaces too
  /^[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/g;
const stripped = (text: string) => text.replace(OUTER_SPACES, "");
const folded = (text: string) => stripped(text).toLowerCase().toUpperCase().toLowerCase();
export const confirmName = (name: string) => stripped(name) || "New invitation";
export const confirms = (typed: string, name: string) => folded(typed) === folded(confirmName(name));

// "Nov 24": the day the admin hid it, a date with no hour.
const hiddenDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "A", "A and B", "A, B, and C".
const listed = (parts: string[]) =>
  parts.length < 3 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;

// What a delete takes, each part only when it exists.
function deletes(row: HiddenRow, name: string): string {
  const counted = [
    ...(row.replied ? [plural(row.replied, "reply", "replies")] : []),
    ...(row.feedback ? [plural(row.feedback, "feedback note", "feedback notes")] : []),
  ];
  if (counted.length) counted[0] = `its ${counted[0]}`;
  return `This deletes ${listed([name, ...counted, ...(row.picture ? ["its picture"] : [])])}. Its guest link and host link stop working. This cannot be undone.`;
}

// The second step of a delete, under its row of Hidden: the typed name confirms it, and the copy goes first.
function DeleteForGood({
  row,
  name,
  busy,
  onWorking,
  onCancel,
  onDeleted,
}: {
  row: HiddenRow;
  name: string;
  // The list's own busy state: this delete, or a hide or a bring back of another row.
  busy: boolean;
  // The rest of the list is off while the delete runs.
  onWorking: (working: boolean) => void;
  onCancel: () => void;
  onDeleted: (got: Invitations) => void;
}) {
  const [typed, setTyped] = useState("");
  const [working, setWorking] = useState(false);
  const [refused, setRefused] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  // The pressed button was off while the delete ran, so the focus left it: after a refusal, back to the box.
  useEffect(() => {
    if (refused) box.current?.focus();
  }, [refused]);

  async function confirm() {
    setWorking(true);
    onWorking(true);
    setRefused("");
    const got = await deleteInvitation(row.id, typed);
    setWorking(false);
    onWorking(false);
    if ("refused" in got) return setRefused(got.refused);
    onDeleted(got);
  }

  return (
    <fieldset className="admin-delete" aria-label={`Delete ${name} for good`}>
      <p>{deletes(row, name)}</p>
      {row.has_copy && <p>First, the site emails you a copy: the replies as a spreadsheet file, and the picture.</p>}
      <label className="admin-delete-confirm">
        <span>Type {confirmName(row.name)} to confirm</span>
        <input
          ref={box}
          type="text"
          value={typed}
          onChange={(change) => setTyped(change.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={working}
        />
      </label>
      {/* There before its words come: some screen readers say nothing of a live region that comes filled. */}
      <p className="help admin-delete-status" role="status">
        {working && (row.has_copy ? "Sending the copy…" : "Deleting…")}
      </p>
      {refused && (
        <p className="error" role="alert">
          {refused}
        </p>
      )}
      <div className="admin-actions">
        <button
          type="button"
          className="invitation-share admin-delete-go"
          onClick={confirm}
          disabled={working || busy || !confirms(typed, row.name)}
        >
          Delete for good
        </button>
        <button type="button" className="invitation-share" onClick={onCancel} disabled={working}>
          Cancel
        </button>
      </div>
    </fieldset>
  );
}

const startsWith = (count: number) => (count === 0 ? "Start with no dishes" : `Start with ${count} ${count === 1 ? "dish" : "dishes"}`);

// Where the list is: its rows, the ways to start a new invitation, or one theme's dishes to keep or leave out.
type Step = { at: "list" } | { at: "new" } | { at: "picking"; start: ThemeStart; kept: Set<string> };

// A tap on a row, or a new invitation, loads the page again: one page load shows one invitation. Share stays on the list.
export function InvitationsList() {
  const [rows, setRows] = useState<InvitationRow[] | null>(null);
  const [hidden, setHidden] = useState<HiddenRow[]>([]);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [earlierOpen, setEarlierOpen] = useState<boolean | null>(null);
  // The hidden row whose delete is asked, under it.
  const [deleting, setDeleting] = useState<number | null>(null);
  // What the last hide, bring back, or delete came to, with the hide's way back.
  const [said, setSaid] = useState<{ words: string; undo?: number } | null>(null);
  const [starts, setStarts] = useState<ThemeStart[]>([]);
  const [trouble, setTrouble] = useState("");
  const [step, setStep] = useState<Step>({ at: "list" });
  const [busy, setBusy] = useState(false);
  // What the last press of Share came to, under the row that was pressed.
  const [shared, setShared] = useState<{ id: number; words: string } | null>(null);
  const legend = useRef<HTMLLegendElement>(null);
  // The button that was pressed goes away: what takes the focus in its place, once it is drawn.
  const focusOn = useRef<string | null>(null);
  const takesFocus = (name: string) => (shown: HTMLElement | null) => {
    if (shown && focusOn.current === name) {
      shown.focus();
      focusOn.current = null;
    }
  };
  const go = (next: Step, focus: string) => {
    focusOn.current = focus;
    setStep(next);
  };
  const title = useRef<HTMLHeadingElement>(null);
  const picking = step.at === "picking";
  // The pressed button was off while its change ran, so the focus left it: after a refusal, back to it once it is on.
  const pressedBefore = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (busy) return;
    pressedBefore.current?.focus();
    pressedBefore.current = null;
  }, [busy]);
  const refused = (words: string, pressed: HTMLElement) => {
    setTrouble(words);
    pressedBefore.current = pressed;
    setBusy(false);
  };

  useEffect(() => {
    let current = true;
    getInvitations().then((got) => {
      if (!current) return;
      if ("refused" in got) return setTrouble(got.refused);
      setRows(got.invitations);
      setHidden(got.hidden);
      setStarts(got.suggestions);
    });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (picking) legend.current?.focus();
  }, [picking]);
  // A page load starts at what this page is.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  async function choose(id: number, pressed: HTMLElement) {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    const chosen = await selectInvitation(id);
    if ("refused" in chosen) return refused(chosen.refused, pressed);
    window.location.assign("/");
  }

  async function start(body: Parameters<typeof createInvitation>[0], pressed: HTMLElement) {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    const made = await createInvitation(body);
    if ("refused" in made) return refused(made.refused, pressed);
    window.location.assign("/");
  }

  async function share(id: number, what: NonNullable<InvitationRow["share"]>) {
    setShared(null);
    setShared({ id, words: await shareLink(what) });
  }

  // The host link of one invitation, for the person who hosts it. The first share makes it.
  async function shareHost(id: number, name: string) {
    setShared(null);
    const got = await hostLink(id);
    setShared({
      id,
      words: "refused" in got ? got.refused : await shareLink({ link: got.link, message: hostMessage(name) }, undefined, COPIED_HOST_LINK),
    });
  }

  // The list as a hide, a bring back, or a delete left it; then what it came to, and the control that takes the focus.
  function changed(got: Invitations, words: string, focus: string, undo?: number) {
    setRows(got.invitations);
    setHidden(got.hidden);
    setSaid({ words, undo });
    if (focus === "title") title.current?.focus();
    else focusOn.current = focus;
  }

  // One tap: a hide can be undone, so it asks nothing.
  async function hide(id: number, name: string, pressed: HTMLElement) {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    setShared(null);
    const got = await hideInvitation(id);
    if ("refused" in got) return refused(got.refused, pressed);
    setBusy(false);
    changed(got, `${name} is hidden. Guests and its host link cannot open it now.`, "undo", id);
  }

  async function bringBack(id: number, name: string, pressed: HTMLElement) {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    const got = await showInvitation(id);
    if ("refused" in got) return refused(got.refused, pressed);
    setBusy(false);
    if (deleting === id) setDeleting(null);
    // One that is over comes back under Earlier: it opens, so that the tile can take the focus.
    if (got.invitations.some((row) => row.id === id && isOver(row))) setEarlierOpen(true);
    changed(got, `${name} is back.`, `tile-${id}`);
  }

  function deleted(row: HiddenRow, name: string, got: Invitations) {
    setDeleting(null);
    changed(got, `${name} is deleted.${row.has_copy ? " The copy went to your email." : ""}`, got.hidden.length ? "hidden" : "title");
  }

  async function leave() {
    if (await leaveHost()) window.location.assign("/");
    else setTrouble("Host mode did not end. Check your connection, then try again.");
  }

  function pick(theme: ThemeStart) {
    focusOn.current = theme.group;
    setStep({ at: "picking", start: theme, kept: new Set(theme.dishes.map((dish) => dish.key)) });
  }

  // Hidden rows are named with the tiles, so that a name stays the same when it is hidden and when it comes back.
  const called = calledBy([...(rows ?? []), ...hidden]);
  const { comingUp, earlier } = bySection(rows ?? [], isOver);
  // The server sends them soonest first: Earlier reads from the one just over.
  earlier.reverse();
  const header = (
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
  );
  const problem = trouble && (
    <p className="error" role="alert">
      {trouble}
    </p>
  );

  if (step.at === "picking") {
    const { start: theme, kept } = step;
    const toggled = (key: string) => {
      const next = new Set(kept);
      if (!next.delete(key)) next.add(key);
      setStep({ ...step, kept: next });
    };
    return (
      <section className="card invitations-card" aria-labelledby="invitations-title">
        {header}
        {problem}
        <fieldset className="invitation-pick">
          <legend tabIndex={-1} ref={legend}>
            The {theme.label} menu
          </legend>
          <p className="help">Keep the dishes you want. You can change the menu later.</p>
          {theme.dishes.map((dish) => (
            <label key={dish.key}>
              <input type="checkbox" checked={kept.has(dish.key)} onChange={() => toggled(dish.key)} />
              <span>
                {dish.label}
                {dish.host && " (you bring it)"}
                {dish.shared && " (several families may bring it)"}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="help" role="status">
          {kept.size} of {theme.dishes.length} dishes kept
        </p>
        <div className="invitation-new">
          <button
            type="button"
            className="next invitation-start"
            onClick={(press) => start({ from: "theme", group: theme.group, keys: [...kept] }, press.currentTarget)}
            disabled={busy}
          >
            {startsWith(kept.size)}
          </button>
          <button type="button" onClick={() => setStep({ at: "new" })} disabled={busy}>
            Back
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card invitations-card admin-list" aria-labelledby="invitations-title">
      {header}
      {problem}
      {rows === null ? (
        <p className="help" aria-busy="true">
          Loading your invitations.
        </p>
      ) : (
        <p className="help admin-said" role="status">
          {said?.words}
          {said?.undo !== undefined && (
            <>
              {" "}
              <button
                type="button"
                className="admin-undo"
                ref={takesFocus("undo")}
                onClick={(press) => said.undo !== undefined && bringBack(said.undo, called.get(said.undo) ?? "", press.currentTarget)}
                disabled={busy}
              >
                Undo
              </button>
            </>
          )}
        </p>
      )}
      <ListSections
        comingUp={comingUp}
        earlier={earlier}
        earlierOpen={earlierOpen}
        setEarlierOpen={setEarlierOpen}
        listClass="invitations admin-tiles"
        tile={(row) => (
          <li key={row.id} className={isOver(row) ? "admin-tile is-over" : "admin-tile"}>
            <button
              type="button"
              className="admin-choose"
              onClick={(press) => choose(row.id, press.currentTarget)}
              disabled={busy}
              ref={takesFocus(`tile-${row.id}`)}
            >
              <img className="opened-picture" src={pictureOf(row.theme)} alt="" width="1200" height="630" />
              <span className="opened-words">
                <span className="invitation-name">{called.get(row.id)}</span>
                <span className="invitation-day">{row.day}</span>
                <span className="admin-look">{themeOf(row.theme).name}</span>
                {row.ready && <RepliesSoFar row={row} />}
              </span>
              {/* After the name in the page, so that the button's name starts with the invitation's; drawn on the picture. */}
              <Mark row={row} />
            </button>
            <div className="admin-actions">
              {/* Each says who gets the link: a wrong link was shared twice (2026-11-02). */}
              <div className="admin-shares">
                {row.share && (
                  <button
                    type="button"
                    className="invitation-share"
                    aria-label={`Share with guests, ${called.get(row.id)}`}
                    onClick={() => row.share && share(row.id, row.share)}
                    disabled={busy}
                  >
                    Share with guests
                  </button>
                )}
                <button
                  type="button"
                  className="invitation-share"
                  aria-label={`Share with its host, ${called.get(row.id)}`}
                  onClick={() => shareHost(row.id, called.get(row.id) ?? "")}
                  disabled={busy}
                >
                  Share with its host
                </button>
              </div>
              {/* Quiet, and apart from the two shares: one tap hides, and Undo brings it back. */}
              <button
                type="button"
                className="admin-hide"
                aria-label={`Hide ${called.get(row.id)}`}
                onClick={(press) => hide(row.id, called.get(row.id) ?? "", press.currentTarget)}
                disabled={busy}
              >
                Hide
              </button>
            </div>
            <p className="help invitation-shared" role="status">
              {shared?.id === row.id && shared.words}
            </p>
          </li>
        )}
      />
      {hidden.length > 0 && (
        <div className="admin-hidden">
          <button
            type="button"
            className="admin-hidden-toggle"
            aria-expanded={hiddenOpen}
            aria-controls="admin-hidden-rows"
            onClick={() => setHiddenOpen(!hiddenOpen)}
            disabled={busy}
            ref={takesFocus("hidden")}
          >
            Hidden ({hidden.length})
          </button>
          {hiddenOpen && (
            <ul id="admin-hidden-rows" className="invitations admin-hidden-rows">
              {hidden.map((row) => {
                const name = called.get(row.id) ?? "";
                return (
                  <li key={row.id} className="admin-hidden-row">
                    <span className="opened-words">
                      <span className="invitation-name">{name}</span>
                      <span className="invitation-day">{row.day}</span>
                      <span className="admin-hidden-on">Hidden {hiddenDay(row.hidden_on)}</span>
                      <span className={row.replied ? "admin-replies" : "admin-replies is-none"}>
                        {row.replied ? plural(row.replied, "reply", "replies") : "No replies"}
                      </span>
                    </span>
                    <div className="admin-actions">
                      <button
                        type="button"
                        className="invitation-share"
                        aria-label={`Bring back ${name}`}
                        onClick={(press) => bringBack(row.id, name, press.currentTarget)}
                        disabled={busy}
                      >
                        Bring back
                      </button>
                      {row.kept ? (
                        <span className="help admin-kept">This site keeps it.</span>
                      ) : (
                        // While the group under the row asks, its own "Delete for good" is the only one.
                        deleting !== row.id && (
                          <button
                            type="button"
                            className="invitation-share"
                            aria-label={`Delete ${name} for good`}
                            onClick={() => setDeleting(row.id)}
                            disabled={busy}
                            ref={takesFocus(`delete-${row.id}`)}
                          >
                            Delete for good
                          </button>
                        )
                      )}
                    </div>
                    {deleting === row.id && (
                      <DeleteForGood
                        row={row}
                        name={name}
                        busy={busy}
                        onWorking={setBusy}
                        onCancel={() => {
                          focusOn.current = `delete-${row.id}`;
                          setDeleting(null);
                        }}
                        onDeleted={(got) => deleted(row, name, got)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {step.at === "new" ? (
        <div className="invitation-new">
          <p className="links-title" tabIndex={-1} ref={takesFocus("new")}>
            New invitation
          </p>
          <ul className="start-tiles">
            {starts.map((theme) => (
              <li key={theme.group}>
                <button type="button" className="start-tile" onClick={() => pick(theme)} disabled={busy} ref={takesFocus(theme.group)}>
                  <img className="opened-picture" src={pictureOf(theme.theme)} alt="" width="1200" height="630" />
                  <span className="start-words">
                    <span className="start-from">Start with the</span> <span className="start-menu">{theme.label} menu</span>
                  </span>
                </button>
              </li>
            ))}
            {/* No dishes, and the food questions not asked: any occasion, so the plain picture, not a look's. */}
            <li>
              <button
                type="button"
                className="start-tile"
                onClick={(press) => start({ from: "no food" }, press.currentTarget)}
                disabled={busy}
              >
                <img className="opened-picture" src={pictureOf("")} alt="" width="1200" height="630" />
                <span className="start-words">
                  <span className="start-menu">No menu, for any occasion</span>
                </span>
              </button>
            </li>
          </ul>
          {rows
            ?.filter((row) => row.name.trim())
            .map((row) => (
              <button
                type="button"
                key={row.id}
                onClick={(press) => start({ from: "copy", id: row.id }, press.currentTarget)}
                disabled={busy}
              >
                Copy {called.get(row.id)}
              </button>
            ))}
          <button type="button" onClick={() => go({ at: "list" }, "add")} disabled={busy}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="invitation-add"
          ref={takesFocus("add")}
          onClick={() => go({ at: "new" }, "new")}
          disabled={busy || rows === null}
        >
          + New invitation
        </button>
      )}
      {/* The guest's whole path with made-up data, in any look: nothing it does is saved (PracticePage). */}
      <a className="invitation-practice" href="/practice">
        Practice
      </a>
      <button type="button" className="invitation-leave" onClick={leave}>
        Leave host mode
      </button>
      <PlainFoot />
    </section>
  );
}

import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { COMMON_LOOKS, loadMascots, THEMES, themeOf } from "../themes";
import { LOOK_GROUPS, type LookGroup, type MascotCard, type ThemeFacts } from "../themes/theme";

// What the picker shows: nothing but its button, the short list of the common looks under it, or every look in a
// dialog of mascot cards.
type Open = "closed" | "short" | "all";
type Mascots = Record<string, MascotCard>;

// The width under which the dialog fills the screen (styles.css, `.look-dialog`).
const PHONE = "(max-width: 720px)";

// The words of a look's name and of a search, without capitals or marks: "st patricks" finds "St. Patrick's Day". A
// hyphen is a space, and so is the hyphen that never breaks a line (U+2011): "get together" finds "Friends' get-together".
const fold = (words: string) =>
  words
    .toLowerCase()
    .normalize("NFD")
    .replace(/[-\u2011]/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/ +/g, " ")
    .trim();

// The looks whose name holds the search, by group, in the order of the groups. A group with none is left out.
function groupsMatching(search: string): { group: LookGroup; looks: ThemeFacts[] }[] {
  const wanted = fold(search);
  return (Object.keys(LOOK_GROUPS) as LookGroup[])
    .map((group) => ({ group, looks: THEMES.filter((look) => look.group === group && fold(look.name).includes(wanted)) }))
    .filter(({ looks }) => looks.length > 0);
}

// The mascots, once `wanted`. Until they come, and if they cannot, each look shows its emoji.
function useMascots(wanted: boolean): Mascots | null {
  const [mascots, setMascots] = useState<Mascots | null>(null);
  useEffect(() => {
    if (!wanted || mascots) return;
    let current = true;
    void loadMascots().then((found) => {
      if (current && Object.keys(found).length) setMascots(found);
    });
    return () => {
      current = false;
    };
  }, [wanted, mascots]);
  return mascots;
}

const ground = ({ ground: [inner, outer] }: MascotCard) => `radial-gradient(120% 120% at 70% 20%, ${inner}, ${outer} 75%)`;

// A look's mascot on its own ground, or its emoji. A picture only: the name beside it says which look it is.
function Drawing({ look, mascot }: { look: ThemeFacts; mascot: MascotCard | undefined }) {
  if (!mascot) return <span className="look-emoji">{look.tab}</span>;
  // The markup is the generator's own, from the looks' drawings (`themes/mascots.generated.ts`): no one types it.
  // biome-ignore lint/security/noDangerouslySetInnerHtml: drawn by `bun run themes`, never from a person
  return <svg viewBox="0 0 64 64" aria-hidden="true" dangerouslySetInnerHTML={{ __html: mascot.art }} />;
}

function Chip({ look, mascot }: { look: ThemeFacts; mascot: MascotCard | undefined }) {
  return (
    <span className="look-chip" aria-hidden="true" style={mascot ? { background: ground(mascot) } : undefined}>
      <Drawing look={look} mascot={mascot} />
    </span>
  );
}

const icon = (path: string) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={path} />
  </svg>
);
const CARET = "m6 9 6 6 6-6";
const CHECK = "m5 12.5 4.5 4.5L19 7.5";
const GRID = "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z";
const FIND = "M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM16 16l4.5 4.5";
const CLOSE = "M6 6l12 12M18 6 6 18";

// The look picker, in the Practice bar and in the host's Event panel. It holds a look's key, and says when the person
// picks another; what a pick then does is the place's own. Its button opens a short list of the common looks, and the
// list's last row opens every look as a card with its mascot. `label`: what the place calls a look ("Look").
// `mascotsNow`: the mascots load with the picker, for its button; otherwise only when every look is shown.
// `labelInSight`: the button shows `label` over the look's name, as a field of the Practice bar does.
export function LookPicker({
  value,
  onChange,
  label,
  mascotsNow = false,
  labelInSight = false,
  describedBy,
  id,
}: {
  value: string;
  onChange: (key: string) => void;
  label: string;
  mascotsNow?: boolean;
  labelInSight?: boolean;
  describedBy?: string;
  // For a label beside it, as a box has.
  id?: string;
}) {
  const [open, setOpen] = useState<Open>("closed");
  const mascots = useMascots(mascotsNow || open === "all");
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const look = themeOf(value);
  const menuId = useId();

  // Focus goes back to the button once what was open has gone: a modal dialog leaves nothing else to focus.
  const focusBack = useRef(false);
  function close(back: boolean) {
    focusBack.current = back;
    setOpen("closed");
  }
  useEffect(() => {
    if (open !== "closed" || !focusBack.current) return;
    focusBack.current = false;
    button.current?.focus();
  }, [open]);
  function pick(key: string) {
    close(true);
    if (key !== look.key) onChange(key);
  }

  // The short list opens with the focus on the look that shows, or on its first row. A press anywhere else closes it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each opening only
  useLayoutEffect(() => {
    if (open !== "short") return;
    const rows = rowsOf(menu.current);
    (rows.find((row) => row.getAttribute("aria-checked") === "true") ?? rows[0])?.focus();
    const away = (event: PointerEvent) => {
      if (!menu.current?.parentElement?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const rows = rowsOf(menu.current);
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const to = {
      ArrowDown: (at + 1) % rows.length,
      ArrowUp: (at - 1 + rows.length) % rows.length,
      Home: 0,
      End: rows.length - 1,
    }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      rows[to]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") close(false);
  }

  const common: readonly string[] = COMMON_LOOKS;
  const row = (one: ThemeFacts) => (
    <button
      key={one.key}
      type="button"
      role="menuitemradio"
      aria-checked={one.key === look.key}
      tabIndex={-1}
      className="look-row"
      onClick={() => pick(one.key)}
    >
      <Chip look={one} mascot={mascots?.[one.key]} />
      <span className="look-row-name">{one.name}</span>
      {one.key === look.key && <span className="look-check">{icon(CHECK)}</span>}
    </button>
  );

  return (
    <div className="look-picker">
      <button
        ref={button}
        id={id}
        type="button"
        className="look-open"
        aria-label={`${label}: ${look.name}`}
        aria-haspopup="menu"
        aria-expanded={open === "short"}
        aria-controls={open === "short" ? menuId : undefined}
        aria-describedby={describedBy}
        onClick={() => setOpen(open === "short" ? "closed" : "short")}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen("short");
          }
        }}
      >
        <Chip look={look} mascot={mascots?.[look.key]} />
        {labelInSight ? (
          <span className="look-open-field">
            <span className="look-open-label">{label}</span>
            <span className="look-open-name">{look.name}</span>
          </span>
        ) : (
          <span className="look-open-name">{look.name}</span>
        )}
        <span className="look-caret">{icon(CARET)}</span>
      </button>
      {open === "short" && (
        <div ref={menu} id={menuId} className="look-menu" role="menu" aria-label={label} onKeyDown={onMenuKey}>
          {!common.includes(look.key) && (
            <>
              {row(look)}
              <hr />
            </>
          )}
          {/* Not a heading: a menu holds rows only, so its words name the group of rows. */}
          {/* biome-ignore lint/a11y/useSemanticElements: a menu may hold a group of rows, and no fieldset */}
          <div role="group" aria-labelledby={`${menuId}-common`}>
            <div className="look-menu-words" id={`${menuId}-common`} aria-hidden="true">
              Common looks
            </div>
            {COMMON_LOOKS.map((key) => row(themeOf(key)))}
          </div>
          <hr />
          <button type="button" role="menuitem" tabIndex={-1} className="look-row look-all" onClick={() => setOpen("all")}>
            <span className="look-chip" aria-hidden="true">
              {icon(GRID)}
            </span>
            <span className="look-row-name">All looks ({THEMES.length})</span>
          </button>
        </div>
      )}
      {open === "all" && <EveryLook value={look.key} mascots={mascots} onPick={pick} onClose={() => close(true)} />}
    </div>
  );
}

const rowsOf = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];

// Every look, as a card with its mascot, by group, with a search. A modal dialog: on a computer over the page, on a
// phone the whole screen, there scrolled to the look that shows.
function EveryLook({
  value,
  mascots,
  onPick,
  onClose,
}: {
  value: string;
  mascots: Mascots | null;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState("");
  const [rover, setRover] = useState(value);
  const titleId = useId();
  const groups = groupsMatching(words);
  const shown = groups.flatMap(({ looks }) => looks.map(({ key }) => key));
  // The one card that Tab reaches; the arrow keys move from it.
  const reached = shown.includes(rover) ? rover : shown.includes(value) ? value : shown[0];

  useLayoutEffect(() => {
    const box = dialog.current;
    if (box && !box.open) box.showModal?.();
    if (window.matchMedia?.(PHONE).matches) {
      const now = box?.querySelector<HTMLElement>('[aria-current="true"]');
      now?.focus({ preventScroll: true });
      now?.scrollIntoView?.({ block: "center" });
    } else search.current?.focus();
  }, []);

  // Tab and Shift+Tab go round inside the dialog: past its last control to its first, and back. Escape closes it at
  // once, also from a search box with words in it, where the browser would only empty the box.
  function onDialogKey(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.current?.close();
      return;
    }
    if (event.key !== "Tab") return;
    const reachable = [...(dialog.current?.querySelectorAll<HTMLElement>("input, button") ?? [])].filter((one) => one.tabIndex >= 0);
    const [first, last] = [reachable[0], reachable.at(-1)];
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  // Left and Right go to the card before and after; Up and Down to the nearest card in the row above and below.
  function onGridKey(event: KeyboardEvent<HTMLDivElement>) {
    const cards = [...(dialog.current?.querySelectorAll<HTMLElement>(".look-card") ?? [])];
    const at = cards.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const nearestIn = (down: boolean) => {
      const from = cards[at].getBoundingClientRect();
      const middle = (box: DOMRect) => box.left + box.width / 2;
      const beyond = cards.filter((card) => {
        const box = card.getBoundingClientRect();
        return down ? box.top >= from.bottom - 1 : box.bottom <= from.top + 1;
      });
      if (!beyond.length) return at;
      const rowTop = down
        ? Math.min(...beyond.map((card) => card.getBoundingClientRect().top))
        : Math.max(...beyond.map((card) => card.getBoundingClientRect().top));
      const row = beyond.filter((card) => Math.abs(card.getBoundingClientRect().top - rowTop) < 2);
      const nearest = row.reduce((best, card) =>
        Math.abs(middle(card.getBoundingClientRect()) - middle(from)) < Math.abs(middle(best.getBoundingClientRect()) - middle(from))
          ? card
          : best,
      );
      return cards.indexOf(nearest);
    };
    const to = {
      ArrowRight: Math.min(at + 1, cards.length - 1),
      ArrowLeft: Math.max(at - 1, 0),
      ArrowDown: nearestIn(true),
      ArrowUp: nearestIn(false),
      Home: 0,
      End: cards.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    cards[to].focus();
    setRover(cards[to].dataset.key ?? value);
  }

  const count = shown.length === 1 ? "1 look" : `${shown.length} looks`;
  return (
    // A press on the dimmed page around the dialog closes it, as Escape and Close do.
    <dialog
      ref={dialog}
      className="look-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={onDialogKey}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
    >
      <div className="look-dialog-head">
        <h2 id={titleId}>Choose a look</h2>
        <label className="look-find">
          {icon(FIND)}
          <span className="look-hidden">Find a look</span>
          <input
            ref={search}
            type="search"
            placeholder="Find a look"
            value={words}
            onChange={(event) => setWords(event.target.value)}
            autoComplete="off"
          />
        </label>
        <button type="button" className="look-close" aria-label="Close" onClick={() => dialog.current?.close()}>
          {icon(CLOSE)}
        </button>
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys of the cards in it */}
      <div className="look-dialog-body" onKeyDown={onGridKey}>
        <p className="look-hidden" role="status">
          {words.trim() ? (shown.length ? `${count} match` : "No look matches") : count}
        </p>
        {groups.map(({ group, looks }) => (
          <section key={group} aria-labelledby={`${titleId}-${group}`}>
            <h3 id={`${titleId}-${group}`}>
              <span className="look-group">{LOOK_GROUPS[group]}</span> <span className="look-count">{looks.length}</span>
            </h3>
            <ul className="look-grid">
              {looks.map((one) => {
                const mascot = mascots?.[one.key];
                const now = one.key === value;
                return (
                  <li key={one.key}>
                    <button
                      type="button"
                      className="look-card"
                      data-key={one.key}
                      aria-current={now ? "true" : undefined}
                      tabIndex={one.key === reached ? 0 : -1}
                      onClick={() => onPick(one.key)}
                    >
                      <span className="look-card-art" aria-hidden="true" style={mascot ? { background: ground(mascot) } : undefined}>
                        <Drawing look={one} mascot={mascot} />
                        {/* The card of the look that shows has its Showing mark there, and no words over it. */}
                        {mascot && !now && <span className="look-says">{mascot.says}</span>}
                        {now && <span className="look-showing">Showing</span>}
                      </span>
                      <span className="look-card-name">{one.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!shown.length && <p className="look-none">No look has that name. Clear the search to see all {THEMES.length}.</p>}
      </div>
    </dialog>
  );
}

import { Fragment, useEffect, useRef, useState } from "react";
import type { Host, HostAnswer, MenuChange, MenuDish } from "../api/client";
import { useChanges } from "../changes";
import { hasFood, type Meal } from "../meal";
import { dishArt } from "./dishArt";

const OTHER = "other";
const ADD = "+"; // the card that adds a dish, when it is the one that is open; no dish's key has a "+"
const ACROSS = 3; // cards in a row
const GROUP_CHOICES = [
  ["thanksgiving", "Thanksgiving"],
  ["christmas", "Christmas"],
  ["any", "Any occasion"],
] as const;
type GroupName = (typeof GROUP_CHOICES)[number][0];
type Card = MenuDish | typeof ADD;

// The Menu panel: a card for each dish, in the host's order, with the dish's picture. Dishes of one group sit
// together under that group's heading. A card has one mark at most: it is amber when the dish is the host's own,
// and it names the households that bring it. A dish that several families may bring has a small plus on its
// plate. A dish off the menu stays here, and says it is hidden. The panel opens read only: a tap on a card that names
// households shows their whole names under its row, as a mark cuts a long one. With Edit, a tap on a dish opens its
// controls under its row. A last card adds a dish. Each change is saved at once; one that is
// refused says why, and nothing changes.
export function MenuPanel({
  menu,
  meal,
  stillOpen,
  drawings,
  change,
  onChanged,
}: {
  menu: MenuDish[];
  // The event's food. With none, guests see no dish: the panel says so, and counts no dish as open.
  meal: Meal;
  // How many dishes nobody brings yet: the server's count. The cards show which: a card with no name.
  stillOpen: number;
  drawings: string[];
  change: (change: MenuChange) => Promise<HostAnswer>;
  onChanged: (host: Host) => void;
}) {
  const [editing, setEditing] = useState(false);
  // Only the dishes that nobody brings yet: a tap on the count beside the title. Not with Edit.
  const [onlyOpen, setOnlyOpen] = useState(false);
  // The last open dish found a home while the switch was on (a reply came in): the switch goes off, so that the
  // panel is not left empty with no count to tap.
  useEffect(() => {
    if (stillOpen === 0) setOnlyOpen(false);
  }, [stillOpen]);
  const food = hasFood(meal);
  const filtering = food && onlyOpen && !editing && stillOpen > 0;
  // The card that is open, by its key. With Edit: the dish whose controls are open, or the card that adds a dish.
  // Without: the card whose households' names are shown in full.
  const [opened, setOpened] = useState<string | null>(null);
  const [adding, setAdding] = useState("");
  // A name the host is typing, by dish, until it is saved.
  const [names, setNames] = useState<Record<string, string>>({});
  const dishes = menu.filter((dish) => dish.key !== OTHER);
  const onMenuCount = dishes.filter((dish) => dish.on_menu).length;
  const open = opened;
  const allPlaced = onMenuCount === 0 ? "no dish is on the menu" : "every dish has a home";

  // One change at a time. A refusal goes under the card that was open when the change was sent.
  const { busy, note, forget, send: sendAbout } = useChanges(change, onChanged);
  const send = (what: MenuChange, waits = false) => sendAbout(what, opened, waits);

  // A dish's controls stand under its group, so a change of group draws a new select. The keyboard goes back to it.
  const groupSelect = useRef<HTMLSelectElement>(null);
  const groupChanging = useRef(false);
  useEffect(() => {
    if (busy || !groupChanging.current) return;
    groupChanging.current = false;
    groupSelect.current?.focus();
  }, [busy]);

  // Edit and Done. Each starts with no dish open, so Edit never opens on the dish of the last time.
  function toggle() {
    setEditing(!editing);
    setOnlyOpen(false);
    setOpened(null);
    forget();
  }

  function tap(key: string) {
    forget();
    setOpened(opened === key ? null : key);
  }

  async function add() {
    const typed = adding;
    // The box is emptied only when it still holds what was added.
    if (typed.trim() && (await send({ change: "add", label: typed }, true))) setAdding((now) => (now === typed ? "" : now));
  }

  // The name that is on its way for a dish: Enter and then a tap elsewhere must send it once, not twice.
  const onItsWay = useRef<Record<string, string>>({});

  // A new name is saved when the host leaves the box or presses Enter. A name that is refused stays in the box.
  async function rename(dish: MenuDish) {
    const typed = names[dish.key];
    if (typed === undefined || typed.trim() === dish.label || onItsWay.current[dish.key] === typed) return;
    onItsWay.current[dish.key] = typed;
    const saved = await send({ change: "rename", key: dish.key, label: typed }, true);
    if (onItsWay.current[dish.key] === typed) delete onItsWay.current[dish.key];
    if (!saved) return;
    // The saved name leaves the box's own memory, unless the host typed on while it was on its way.
    setNames((now) => (now[dish.key] === typed ? Object.fromEntries(Object.entries(now).filter(([key]) => key !== dish.key)) : now));
  }

  // The controls of the dish that is open.
  function controls(dish: MenuDish) {
    const at = dishes.indexOf(dish);
    const before = dishes[at - 1];
    const after = dishes[at + 1];
    return (
      <div className="menu-controls">
        <label htmlFor="dish-name">Name</label>
        <input
          id="dish-name"
          type="text"
          maxLength={40}
          value={names[dish.key] ?? dish.label}
          onChange={(e) => setNames({ ...names, [dish.key]: e.target.value })}
          onBlur={() => rename(dish)}
          onKeyDown={(e) => {
            if (e.key === "Enter") rename(dish);
          }}
        />
        <span className="menu-label" id="dish-picture">
          Picture
        </span>
        {/* The picture follows the dish's name until the host picks one. A pick stays through a rename. */}
        <fieldset className="menu-pictures" aria-labelledby="dish-picture">
          {drawings.map((drawing) => (
            <button
              type="button"
              key={drawing}
              aria-label={`Picture: ${drawing}`}
              aria-pressed={dish.drawing === drawing}
              disabled={busy}
              onClick={() => send({ change: "picture", key: dish.key, drawing })}
            >
              <svg className="menu-art" viewBox="0 0 64 64" aria-hidden="true">
                {dishArt(drawing)}
              </svg>
            </button>
          ))}
          {dish.picked && (
            <button
              type="button"
              className="menu-follow"
              disabled={busy}
              onClick={() => send({ change: "picture", key: dish.key, drawing: "" })}
            >
              Follow the name
            </button>
          )}
        </fieldset>
        <label className="switch">
          <input
            type="checkbox"
            checked={dish.host}
            disabled={busy}
            onChange={(e) => send({ change: "host", key: dish.key, on: e.target.checked })}
          />
          We are bringing it
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={dish.shared}
            disabled={busy}
            onChange={(e) => send({ change: "share", key: dish.key, on: e.target.checked })}
          />
          Several families may bring it
        </label>
        <label className="switch">
          <input
            type="checkbox"
            aria-label={`On this menu, ${dish.label}`}
            checked={dish.on_menu}
            disabled={busy || (dish.on_menu && dish.held !== null)}
            onChange={(e) => send({ change: "on_menu", key: dish.key, on: e.target.checked })}
          />
          On this menu
        </label>
        <label className="menu-label" htmlFor={`group-${dish.key}`}>
          Group
        </label>
        <select
          id={`group-${dish.key}`}
          ref={groupSelect}
          aria-label={`Group for ${dish.label}`}
          value={dish.group ?? "any"}
          disabled={busy}
          onChange={(e) => {
            groupChanging.current = true;
            send({ change: "group", key: dish.key, group: e.target.value as GroupName });
          }}
        >
          {GROUP_CHOICES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <div className="menu-acts">
          <span className="menu-label">Move</span>
          <button
            type="button"
            aria-label={`Move ${dish.label} one place back`}
            disabled={busy || !before || before.group !== dish.group}
            onClick={() => send({ change: "move", key: dish.key, by: -1 })}
          >
            ←
          </button>
          <button
            type="button"
            aria-label={`Move ${dish.label} one place forward`}
            disabled={busy || !after || after.group !== dish.group}
            onClick={() => send({ change: "move", key: dish.key, by: 1 })}
          >
            →
          </button>
        </div>
        <p className="menu-why" role="status">
          {(note?.about === dish.key && note.words) || dish.held}
        </p>
      </div>
    );
  }

  const adder = (
    <div className="menu-controls">
      <label htmlFor="dish-new">A new dish</label>
      <input
        id="dish-new"
        type="text"
        maxLength={40}
        value={adding}
        onChange={(e) => setAdding(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") add();
        }}
      />
      <div className="menu-acts">
        <button type="button" className="next" disabled={busy} onClick={add}>
          Add
        </button>
      </div>
      <p className="menu-why" role="status">
        {note?.about === ADD && note.words}
      </p>
    </div>
  );

  // The cards in the order they are drawn: every dish, then the card that adds one (with Edit), then "Other".
  // With the count tapped: only a dish on the menu with no home.
  const noHome = dishes.filter((dish) => dish.on_menu && !dish.host && dish.brought_by.length === 0);
  const cards: Card[] = editing ? [...dishes, ADD, ...menu.filter((dish) => dish.key === OTHER)] : filtering ? noHome : menu;
  const keyOf = (card: Card) => (card === ADD ? ADD : card.key);
  const openDish = editing ? dishes.find((dish) => dish.key === open) : undefined;
  const shown = editing ? undefined : menu.find((dish) => dish.key === open && dish.brought_by.length > 0);
  const groupOrder: string[] = [];
  for (const dish of dishes) {
    const group = dish.group ?? "any";
    if (groupOrder.at(-1) !== group) groupOrder.push(group);
  }
  // Each group's cards go under its heading. The card that adds a dish and "Other" are in no group.
  const sections: { heading: { group: GroupName; label: string } | null; cards: Card[] }[] = [];
  for (const card of cards) {
    const dish = card !== ADD && card.key !== OTHER ? card : null;
    const group = dish ? (dish.group ?? "any") : null;
    const last = sections.at(-1);
    if (last && (last.heading?.group ?? null) === group) last.cards.push(card);
    else sections.push({ heading: dish && group ? { group, label: dish.group_label ?? "Any occasion" } : null, cards: [card] });
  }

  function cardsOf(section: Card[], className: string) {
    // Controls sit under the open card's row. Each section is a grid of its own, so the count of three starts again.
    const at = section.findIndex((card) => keyOf(card) === open);
    const under = at < 0 ? -1 : Math.min(section.length - 1, Math.floor(at / ACROSS) * ACROSS + ACROSS - 1);
    return (
      <div className={className}>
        {section.map((card, nth) => {
          const several = card !== ADD && card.shared;
          const offMenu = card !== ADD && card.key !== OTHER && !card.on_menu;
          const inside =
            card === ADD ? (
              <>
                <span className="menu-plus" aria-hidden="true">
                  +
                </span>
                <span className="menu-dish">Add a dish</span>
              </>
            ) : (
              <>
                <span className="menu-plate">
                  <svg className="menu-art" viewBox="0 0 64 64" aria-hidden="true">
                    {dishArt(card.drawing)}
                  </svg>
                </span>
                <span className="menu-dish">{card.label}</span>
                {/* Drawn on the plate's edge; after the name here, so that a screen reader says the name first. */}
                {several && (
                  <span className="menu-several" role="img" aria-label="several families may bring it">
                    +
                  </span>
                )}
                {card.host && <span className="menu-yours">yours</span>}
                {offMenu && <span className="menu-hidden">hidden</span>}
                {card.key === OTHER
                  ? // Each family brings a thing of its own here. The family's name is the mark, as on every card;
                    // what it typed is plain words under the name. A mark is for a name: a sentence in it reads badly.
                    card.brought_by.map((who, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the server's order is the only key (two replies can share a name)
                      <span className="menu-other" key={index}>
                        <span className="menu-by" title={who}>
                          {who}
                        </span>
                        {card.typed[index] && <span className="menu-what">{card.typed[index]}</span>}
                      </span>
                    ))
                  : // A mark for each family: one line, a long name cut with "…", the whole name in its title.
                    card.brought_by.map((who, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the server's order is the only key (two replies can share a name)
                      <span className="menu-by" key={index} title={who}>
                        {who}
                      </span>
                    ))}
              </>
            );
          const kind = card === ADD ? "add" : card.host ? "yours" : card.brought_by.length ? "brought" : "";
          // "Other" is always on the menu, and is not a dish to change. Without Edit, a card with names shows them.
          const taps = editing ? card === ADD || card.key !== OTHER : card !== ADD && card.brought_by.length > 0;
          return (
            <Fragment key={keyOf(card)}>
              {taps ? (
                <button
                  type="button"
                  className={`menu-card ${kind}${offMenu ? " off-menu" : ""}`}
                  aria-expanded={open === keyOf(card)}
                  onClick={() => tap(keyOf(card))}
                >
                  {inside}
                </button>
              ) : (
                <div className={`menu-card ${kind}${offMenu ? " off-menu" : ""}`}>{inside}</div>
              )}
              {nth === under && open === ADD && adder}
              {nth === under && openDish && controls(openDish)}
              {nth === at && shown && (
                // Each whole name in plain words, one to a line: a mark is one line, and cuts a long name with "…". Right
                // after its card: the grid fills the rest of the card's row first, at each count of columns (styles.css).
                <div className="menu-names">
                  <p className="menu-label">Who brings it</p>
                  <ul>
                    {shown.brought_by.map((who, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the server's order is the only key (two replies can share a name)
                      <li key={index}>{shown.typed[index] ? `${who}: ${shown.typed[index]}` : who}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <section className="hostpanel" aria-label="Menu">
      <div className="households-head">
        <p className="links-title">
          The menu{" "}
          {!food ? null : stillOpen === 0 || editing ? (
            <span className="open-count">{stillOpen === 0 ? allPlaced : `${stillOpen} of ${onMenuCount} still open`}</span>
          ) : (
            // The count is the switch: the host reads the number here, and a tap shows which dishes they are. Then its words
            // say what the next tap does, in the same place: a change that can be seen at a glance.
            <button
              type="button"
              className="open-count"
              // The words on it are the count; its full name also says what a tap does.
              aria-label={filtering ? undefined : `${stillOpen} of ${onMenuCount} still open: show only these`}
              onClick={() => {
                setOnlyOpen(!onlyOpen);
                setOpened(null);
              }}
            >
              {filtering ? "Show all dishes" : `${stillOpen} of ${onMenuCount} still open`}
            </button>
          )}
        </p>
        <button type="button" className="edit" aria-pressed={editing} onClick={toggle}>
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {!food && (
        <p className="help menu-hint">
          Food is No food (Event panel). Guests see no dishes and are not asked what they bring. Your dishes stay here for when food comes
          back.
        </p>
      )}
      {/* What the cards under it are, when that is not all the dishes as they are. It is said when it changes. */}
      <p className="help menu-hint" role="status">
        {editing ? "Tap a dish to change it. Each change is saved at once." : filtering ? "Only the dishes that nobody brings yet." : ""}
      </p>
      {sections.map(({ heading, cards: section }) => {
        if (!heading) return <Fragment key="rest">{cardsOf(section, "menu-cards menu-rest")}</Fragment>;
        const groupAt = groupOrder.indexOf(heading.group);
        return (
          <fieldset className="menu-group" key={heading.group}>
            <legend className="menu-group-name">{heading.label}</legend>
            {editing && (
              <div className="menu-acts">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendAbout({ change: "group_on", group: heading.group, on: true }, `group:${heading.group}`)}
                >
                  Show the {heading.label} dishes
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => sendAbout({ change: "group_on", group: heading.group, on: false }, `group:${heading.group}`)}
                >
                  Hide the {heading.label} dishes
                </button>
                <span className="menu-arrows">
                  <button
                    type="button"
                    aria-label={`Move ${heading.label} one place back`}
                    disabled={busy || groupAt <= 0}
                    onClick={() => sendAbout({ change: "move_group", group: heading.group, by: -1 }, `group:${heading.group}`)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${heading.label} one place forward`}
                    disabled={busy || groupAt === groupOrder.length - 1}
                    onClick={() => sendAbout({ change: "move_group", group: heading.group, by: 1 }, `group:${heading.group}`)}
                  >
                    →
                  </button>
                </span>
              </div>
            )}
            {/* A group's words stay under its heading. */}
            {editing && (
              <p className="menu-why" role="status">
                {note?.about === `group:${heading.group}` && note.words}
              </p>
            )}
            {cardsOf(section, "menu-cards")}
          </fieldset>
        );
      })}
      {/* A refusal that arrives after its dish was closed is still said. */}
      {editing && note && note.about !== open && !note.about?.startsWith("group:") && (
        <p className="menu-why" role="status">
          {note.words}
        </p>
      )}
      {/* What the marks mean: one short line for each. */}
      <ul className="menu-legend">
        <li>
          <span className="mark yours" aria-hidden="true" /> yours
        </li>
        <li>
          <span className="mark by" aria-hidden="true" /> the families that bring it
        </li>
        <li>
          <span className="mark several" aria-hidden="true">
            +
          </span>{" "}
          several families may bring it
        </li>
        <li>
          <span className="mark off" aria-hidden="true" /> hidden from guests
        </li>
      </ul>
    </section>
  );
}

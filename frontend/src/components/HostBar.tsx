import { useEffect, useRef } from "react";

export type Panel = "event" | "links" | "replies" | "menu" | "questions";
// A panel's button on the bar, by its id: where the cursor goes back to when its panel closes and leaves nothing in its place.
export const panelButton = (panel: Panel) => `host-panel-${panel}`;

const PANELS: [Panel, string][] = [
  ["event", "Event"],
  ["links", "Links"],
  ["replies", "Replies"],
  ["menu", "Menu"],
  ["questions", "Questions"],
];

// The bar above the card in host mode: what this is, and a button for each panel. The admin also sees which site it
// is and what the site was built from: words for a report, which mean nothing to the host of one invitation. A panel's button is filled exactly while its panel is open; a second tap closes it. The way out of
// host mode is in the Links panel ("See it as a guest"). Feedback lives at the page foot with the guest door.
export function HostBar({
  site,
  version,
  admin,
  eventName,
  open,
  onOpen,
}: {
  site: string;
  version: string;
  admin: boolean;
  eventName: string;
  open: Panel | null;
  onOpen: (panel: Panel | null) => void;
}) {
  const name = eventName.trim() || "New invitation";
  // A page load starts at what this page is.
  const title = useRef<HTMLSpanElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <div className="hostbar">
      <strong>
        <span className="host-title" tabIndex={-1} ref={title}>
          <span>Host mode</span>
          <span> · {name}</span>
        </span>
        {admin && (
          <span className="host-version-row">
            <span className="host-site">{site}</span>
            <span className="host-version">{version}</span>
          </span>
        )}
      </strong>
      {PANELS.map(([panel, label]) => (
        <button
          type="button"
          className="host-panel"
          id={panelButton(panel)}
          key={panel}
          aria-expanded={open === panel}
          onClick={() => onOpen(open === panel ? null : panel)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

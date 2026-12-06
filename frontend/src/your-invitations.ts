import { deselectInvitation } from "./api/client";

// The way from an invitation's page to Your invitations: who gets it, and what a tap on it does. One part draws it, at
// the top of the card (WayBack.tsx), in the same words, look, and place for a guest, the host of one, the admin, and the
// practice page (spec 2026-11-29-one-way-back).
export type Viewer = "guest" | "host of one" | "admin";

// A link opens this browser's own list by its address; `onFollow` runs as the page follows it. The admin's list has no
// address: `/` shows it only once the admin's choice of an invitation ends. So the admin's way is a tap, which answers
// why the list did not open, or null when it is on its way.
export type Way = { to: "/invitations"; onFollow?: () => void } | { go: () => Promise<string | null> };

// How many invitations each viewer's list holds before the way shows. A guest and the host of one count what this
// browser opened, and get the way only when there is another invitation to go to. The admin's list holds every
// invitation, and the way always shows.
const FROM: Record<Viewer, number> = { guest: 2, "host of one": 2, admin: 0 };
export const hasWayToYours = (viewer: Viewer, opened: number) => opened >= FROM[viewer];

export const NOT_OPENED = "Your invitations did not open. Check your connection, then try again.";

// The admin's way, from host mode and from the practice page: the choice of an invitation ends first, then `/` loads.
export async function toTheAdminsList(): Promise<string | null> {
  if ("refused" in (await deselectInvitation())) return NOT_OPENED;
  window.location.assign("/");
  return null;
}

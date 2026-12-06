// The look of the card: cream or dark. A script in the page's head (backend/events/shell.py) sets it before the
// first paint, from the choice saved on this device or else from the device's own setting. This module changes
// it and remembers the choice. A browser that keeps nothing can still change it for the visit.

export type Look = "light" | "dark";
const KEY = "look";
// A choice made in this tab, for the other controls of this tab that show the look (the practice page has two).
const CHOSEN = "look-chosen";

// A choice made in this visit holds, also where it cannot be saved.
let chosen: Look | null = null;
// The practice page saves nothing (`startPractice`): a choice made there holds in the page alone, for the visit.
let inThePage = false;

export function holdLookInThePage(hold: boolean) {
  inThePage = hold;
}

// The choice made on this device, or null. Anything else that was saved does not count.
export function savedLook(): Look | null {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    return null;
  }
}

export const deviceLook = (): Look => (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");

export const currentLook = (): Look => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function showLook(look: Look) {
  document.documentElement.dataset.theme = look;
}

// The person chose: show it, and remember it on this device where the browser lets us.
export function chooseLook(look: Look) {
  showLook(look);
  chosen = look;
  if (!inThePage)
    try {
      localStorage.setItem(KEY, look);
    } catch {
      // a browser that keeps nothing: the look holds until the page is closed
    }
  window.dispatchEvent(new Event(CHOSEN));
}

// Keep the card's look right while the page is open. Until a choice is made, the card follows the device, also
// when the device changes. A choice made in another tab of this browser, or by another control of this tab, is taken at
// once; a choice that is taken away in another tab lets the card follow the device again. Returns what ends the following.
export function followDevice(onChange: (look: Look) => void): () => void {
  const show = (look: Look) => {
    showLook(look);
    onChange(look);
  };
  const device = window.matchMedia?.("(prefers-color-scheme: dark)");
  const deviceChanged = (event: MediaQueryListEvent) => {
    if (!savedLook()) show(event.matches ? "dark" : "light");
  };
  const otherTab = (event: StorageEvent) => {
    if (event.key !== null && event.key !== KEY) return;
    // The other tab's choice is this device's choice now: the one made in this tab no longer stands alone.
    chosen = null;
    show(savedLook() ?? deviceLook());
  };
  const thisTab = () => onChange(currentLook());
  device?.addEventListener("change", deviceChanged);
  window.addEventListener("storage", otherTab);
  window.addEventListener(CHOSEN, thisTab);
  return () => {
    device?.removeEventListener("change", deviceChanged);
    window.removeEventListener("storage", otherTab);
    window.removeEventListener(CHOSEN, thisTab);
  };
}

// For the tests: no choice was made in this visit.
export function forgetChoice() {
  chosen = null;
}

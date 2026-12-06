// A phone's keyboard, and the scrolls that must take it into account.

import { lessMotion } from "./motion";

// True while the cursor is in a box that brings up a phone's keyboard.
export function typing(): boolean {
  const at = document.activeElement;
  return (
    at instanceof HTMLTextAreaElement || (at instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit"].includes(at.type))
  );
}

// How long a phone takes to put its keyboard away. The screen is taller after that.
const AWAY = 300;

// Take the cursor out of the box it is in, so that a phone puts its keyboard away. True when it was in one.
function letGo(): boolean {
  const was = typing();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  return was;
}

// Run a scroll now, or once a phone has put its keyboard away: a scroll that starts before it lands in
// the wrong place.
export function afterKeyboard(scroll: () => void) {
  if (letGo()) setTimeout(scroll, AWAY);
  else scroll();
}

// Put the keyboard away. The promise is kept when it is gone: at once when it was not up.
export function keyboardAway(): Promise<void> {
  return letGo() ? new Promise((gone) => setTimeout(gone, AWAY)) : Promise.resolve();
}

// How a scroll moves: at once for a guest who asked for less motion.
export function scrolling(): ScrollBehavior {
  return lessMotion() ? "auto" : "smooth";
}

// The part of the page that can be seen: with a phone's keyboard up, what is above the keyboard. `top` and
// `bottom` are in the measure of `getBoundingClientRect`, so that an element's place compares with them.
//
// The browser reports where on the page that part starts (`pageTop`), and an element's place is counted from
// where the page is scrolled to (`scrollY`): the difference is where the part starts for an element. It is not
// the browser's `offsetTop`. An iPhone with its keyboard up counts an element's place from the seen part
// itself, and reports an `offsetTop` of up to half a screen all the same. With that added, a box in full view
// read as covered: the page moved it behind the keyboard, then back, without end.
function seenPart(): { top: number; bottom: number } {
  const seen = window.visualViewport;
  if (!seen) return { top: 0, bottom: window.innerHeight };
  const top = seen.pageTop - window.scrollY;
  return { top, bottom: top + seen.height };
}

// Put an element in the middle of the part that can be seen. The move names the place to go to, not a
// distance: a move that starts while another is under way ends in the same place, and the two do not add up.
export function toTheMiddle(el: Element) {
  const seen = seenPart();
  const box = el.getBoundingClientRect();
  window.scrollTo({ top: window.scrollY + (box.top + box.bottom) / 2 - (seen.top + seen.bottom) / 2, behavior: scrolling() });
}

const EDGE = 12; // a box this near an edge of the seen part counts as covered

// Is this box outside the part that can be seen, or at its edge?
function covered(el: Element): boolean {
  const seen = seenPart();
  const box = el.getBoundingClientRect();
  return box.top < seen.top + EDGE || box.bottom > seen.bottom - EDGE;
}

// While the cursor is in a box, keep the box above a phone's keyboard. When the keyboard comes up, the part
// of the screen that can be seen gets shorter, and a phone does not always move the page for it: not for a
// box that had the cursor already. Returns how to stop.
export function watchKeyboard(): () => void {
  const seen = window.visualViewport;
  if (!seen) return () => {};
  const keep = () => {
    const at = document.activeElement;
    if (at && typing() && covered(at)) toTheMiddle(at);
  };
  // A keyboard that comes up can report many sizes on its way. Look once, when it has come to rest.
  let settled = 0;
  const onResize = () => {
    window.clearTimeout(settled);
    settled = window.setTimeout(keep, 120);
  };
  seen.addEventListener("resize", onResize);
  return () => {
    window.clearTimeout(settled);
    seen.removeEventListener("resize", onResize);
  };
}

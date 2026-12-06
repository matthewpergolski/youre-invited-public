// What happens around the card: the reveal after a reply, the arrival of a family that comes back, the large
// turkey's walk and its sound, and the pumpkin's flight. The Scene component draws the things; this module moves them. It is plain code,
// not a component, because the card's own code (the page, host mode) asks for a reveal at the moment a reply is
// saved, and the reveal then runs by its own clock.

import { typing } from "./keyboard";
import { lessMotion } from "./motion";

// How long each part takes, in thousandths of a second. The styles hold the same numbers (styles.css: dip,
// arrive, encore). A test makes them short.
export const TIMES = {
  reveal: 2900, // the card is away and back in this long
  swap: 1750, // the change to the thanks happens here, while the card is out of sight
  arrival: 2600,
};

// Less motion, as the device or the practice page asks for it (motion.ts).
export const stillPlease = (): boolean => lessMotion();

let timers: ReturnType<typeof setTimeout>[] = [];
let waiting: (() => void) | null = null;

const fx = () => document.getElementById("encore-fx");

function words(title: string, line: string) {
  const [head, under] = [document.getElementById("encore-title"), document.getElementById("encore-line")];
  if (head) head.textContent = title;
  if (under) under.textContent = line;
}

// Sparks over the sky and a shower, while the card is away. The shower's shape and five colours are the
// occasion's (`--shower-0` to `--shower-4`).
function sparkle(after: number) {
  const box = fx();
  if (!box) return;
  for (let i = 0; i < 30; i++) {
    const spark = document.createElement("span");
    spark.className = "spark";
    spark.style.left = `${4 + Math.random() * 92}%`;
    spark.style.top = `${4 + Math.random() * 58}%`;
    spark.style.animationDelay = `${after + Math.random() * 1.1}s`;
    box.append(spark);
  }
  for (let i = 0; i < 22; i++) {
    const leaf = document.createElement("span");
    leaf.className = "shower";
    leaf.style.left = `${Math.random() * 100}%`;
    leaf.style.background = `var(--shower-${i % 5})`;
    leaf.style.setProperty("--drift", `${Math.random() * 160 - 80}px`);
    leaf.style.setProperty("--spin", `${Math.random() * 900 - 450}deg`);
    leaf.style.animationDelay = `${after + Math.random() * 0.7}s`;
    box.append(leaf);
  }
}

// End what is running: at its own time, or early on a tap. What waits to happen happens now, once.
export function endReveal() {
  for (const timer of timers) clearTimeout(timer);
  timers = [];
  document.removeEventListener("pointerdown", endReveal);
  document.body.classList.remove("revealing", "arriving");
  fx()?.replaceChildren();
  // The words are gone with the reveal: they are not left on the page for a search or a test to find.
  words("", "");
  const run = waiting;
  waiting = null;
  run?.();
}

// After a reply: the card dips away, the house shows with the words over it, and `then` (the change to the
// thanks) runs while the card is out of sight. The card comes back with it. A tap ends it early. A person who
// asked for less motion gets the change at once.
export function reveal(title: string, line: string, then: () => void) {
  endReveal(); // one at a time: finish the one that is running
  if (stillPlease()) return then();
  words(title, line);
  sparkle(0.35);
  waiting = then;
  document.body.classList.add("revealing");
  timers = [
    setTimeout(() => {
      const run = waiting;
      waiting = null;
      run?.();
    }, TIMES.swap),
    setTimeout(endReveal, TIMES.reveal),
    // Not at once: the tap that sent the reply must not end the reveal it started.
    setTimeout(() => document.addEventListener("pointerdown", endReveal), 50),
  ];
}

// A family that has replied comes back, or the host comes in: the page opens on the house with the words over
// it, and the card comes up. Call it before the card is first drawn, so that the card is not shown first.
export function arrival(title: string, line: string) {
  endReveal();
  if (stillPlease()) return;
  words(title, line);
  sparkle(0.1);
  document.body.classList.add("arriving");
  timers = [
    setTimeout(endReveal, TIMES.arrival),
    // Not at once: the tap that ended the opening flight, which starts host mode's welcome, must not end it too.
    setTimeout(() => document.addEventListener("pointerdown", endReveal), 50),
  ];
}

// ---- The sound of who crosses the page: the turkey's gobble, or a theme's own call (`themes/`). A browser
// plays none before the person has tapped or typed, and the person can switch it off: the choice is remembered
// on this device, as the look is. ----

type Sound = AudioContext;
let sound: Sound | null = null;

const SOUND = "sound";
// A choice made in this tab, for the other controls of this tab that show the sound (the practice page has two).
const SOUND_CHOSEN = "sound-chosen";
// For a browser that keeps nothing, and for the practice page: the choice made in this visit.
let unsaved: boolean | null = null;
// The practice page saves nothing (`startPractice`): a choice made there holds in the page alone, and over what the
// device has saved.
let inThePage = false;

export function holdSoundInThePage(hold: boolean) {
  inThePage = hold;
}

// On, until the person switches it off. What the device has saved comes first, so that a choice made in
// another tab of this browser holds here too.
export function soundOn(): boolean {
  if (inThePage && unsaved !== null) return unsaved;
  try {
    const saved = localStorage.getItem(SOUND);
    if (saved) return saved !== "off";
  } catch {
    // a browser that keeps nothing
  }
  return unsaved ?? true;
}

export function chooseSound(on: boolean) {
  unsaved = on;
  if (!inThePage)
    try {
      localStorage.setItem(SOUND, on ? "on" : "off");
    } catch {
      // the choice holds until the page is closed
    }
  window.dispatchEvent(new Event(SOUND_CHOSEN));
}

// Tell a button of a choice made in another tab of this browser, or by another control of this tab. Returns what
// ends the telling.
export function followSound(onChange: (on: boolean) => void): () => void {
  const otherTab = (event: StorageEvent) => {
    if (event.key === null || event.key === SOUND) onChange(soundOn());
  };
  const thisTab = () => onChange(soundOn());
  window.addEventListener("storage", otherTab);
  window.addEventListener(SOUND_CHOSEN, thisTab);
  return () => {
    window.removeEventListener("storage", otherTab);
    window.removeEventListener(SOUND_CHOSEN, thisTab);
  };
}

export function unlockSound() {
  const Maker = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Maker) return;
  try {
    sound ??= new Maker();
    if (sound.state === "suspended") void sound.resume().catch(() => {});
  } catch {
    sound = null; // a browser that will not make sound: the turkey walks in silence
  }
}

// When the turkey last called, in thousandths of a second on the page's own clock (it only goes forward, even
// when the computer's clock is set back); null before its first call of the visit.
let called: number | null = null;
const QUIET_FOR = 120_000;

// Two short calls.
export function goble() {
  if (!soundOn() || sound?.state !== "running") return;
  const at = sound.currentTime + 0.02;
  for (const [start, pitch] of [
    [at, 430],
    [at + 0.28, 360],
  ]) {
    const [tone, loud, shape] = [sound.createOscillator(), sound.createGain(), sound.createBiquadFilter()];
    tone.type = "sawtooth";
    tone.frequency.setValueAtTime(pitch, start);
    tone.frequency.exponentialRampToValueAtTime(pitch * 0.55, start + 0.16);
    shape.type = "bandpass";
    shape.frequency.setValueAtTime(780, start);
    shape.Q.value = 5;
    loud.gain.setValueAtTime(0.0001, start);
    loud.gain.exponentialRampToValueAtTime(0.18, start + 0.025);
    loud.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
    tone.connect(shape);
    shape.connect(loud);
    loud.connect(sound.destination);
    tone.start(start);
    tone.stop(start + 0.22);
  }
  called = performance.now();
}

// A theme's call from a recording in its folder. The page asks for the file the first time it plays, and keeps
// it; one that cannot be had is silence, and the next call asks again.
const clips = new Map<string, Promise<AudioBuffer | null>>();
function clip(url: string, on: AudioContext): Promise<AudioBuffer | null> {
  const kept = clips.get(url);
  if (kept) return kept;
  const asked = fetch(url)
    .then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject(new Error(String(answer.status)))))
    .then((data) => on.decodeAudioData(data))
    .catch(() => {
      clips.delete(url);
      return null;
    });
  clips.set(url, asked);
  return asked;
}

// The call counts as heard only when the clip plays; a clip that arrives after the theme has changed is not played.
// A call while the clip is on its way is the same call.
const onTheWay = new Set<string>();
export function recording(url: string): () => void {
  const play = () => {
    if (onTheWay.has(url) || !soundOn() || sound?.state !== "running") return;
    onTheWay.add(url);
    void clip(url, sound).then((heard) => {
      onTheWay.delete(url);
      if (!heard || call !== play || !soundOn() || sound?.state !== "running") return;
      called = performance.now();
      const [source, loud] = [sound.createBufferSource(), sound.createGain()];
      source.buffer = heard;
      loud.gain.value = 0.6;
      source.connect(loud);
      loud.connect(sound.destination);
      source.start();
    });
  };
  return play;
}

// A soft, bright chime: three bell notes rising, each with a long, quiet ring.
export function chime() {
  if (!soundOn() || sound?.state !== "running") return;
  const at = sound.currentTime + 0.02;
  for (const [nth, pitch] of [1047, 1319, 1568].entries()) {
    const start = at + nth * 0.22;
    for (const [over, gain] of [
      [1, 0.09],
      [2.76, 0.025],
    ]) {
      const [tone, loud] = [sound.createOscillator(), sound.createGain()];
      tone.type = "sine";
      tone.frequency.setValueAtTime(pitch * over, start);
      loud.gain.setValueAtTime(0.0001, start);
      loud.gain.exponentialRampToValueAtTime(gain, start + 0.01);
      loud.gain.exponentialRampToValueAtTime(0.0001, start + 1.4);
      tone.connect(loud);
      loud.connect(sound.destination);
      tone.start(start);
      tone.stop(start + 1.5);
    }
  }
  called = performance.now();
}

// A theme with no sound.
export const silent = () => {};

// The call of the theme that is shown (`Scene.tsx` sets it): the gobble until a theme says otherwise.
let call: () => void = goble;
export const setCall = (play: () => void) => {
  call = play;
};

// A pass's call: the first that can be heard, then one at most every two minutes. A call that was heard counts,
// the tap that switches the sound on too, so a browser that makes no sound yet does not use up the first.
export function callNowAndThen() {
  if (called === null || performance.now() - called >= QUIET_FOR) call();
}

// ---- The large turkey's walk. The Scene says how; the page asks for one after a yes. ----

// The first walk comes this soon, in thousandths of a second, after the page opens, and after the opening flight.
export const FIRST_WALK = 1500;

let walk: (() => void) | null = null;
export const onStrut = (how: (() => void) | null) => {
  walk = how;
};
export const strut = () => walk?.();

// The reply on the page now. The thanks says it, because the host's practice run has one that the page around it does
// not know. What crosses may answer it.
export type ShownReply = "coming" | "not coming" | null;
let shownReply: ShownReply = null;
export const showReply = (reply: ShownReply) => {
  shownReply = reply;
};
export const replyShown = () => shownReply;

// The person has just switched the sound on: let them hear the turkey now. The tap may be their first on the
// page, with the browser's sound still on its way to ready.
export function hear() {
  unlockSound();
  if (sound?.state === "suspended") void sound.resume().then(call, () => {});
  else call();
}

// ---- The pumpkin's flight. The walking turkey bumps it out of its corner. ----

// The parts of a flight, in their order. Each is a class in the page's styles (styles.css), and the first two
// are also the names of their drawings: the pumpkin is lobbed off the screen, a new one falls from the sky, and
// it is home (it sways as before, without the entry of the page's first moment).
const [FLY, FALL, HOME] = ["fly", "fall", "home"];

const inTheAir = (pumpkin: Element) => pumpkin.classList.contains(FLY) || pumpkin.classList.contains(FALL);

// Send the pumpkin flying, and bring a new one down. In the air it is behind the card (the styles put it
// there), so it crosses the house and never the form: a guest who starts to type under it is not disturbed. A
// part whose drawing the browser cuts short (a person asks for less motion in the middle of it) ends the whole:
// the pumpkin is then back in its corner as when the page opens.
function fly(pumpkin: Element) {
  const next = (event: Event) => {
    const part = (event as AnimationEvent).animationName;
    if (part !== FLY && part !== FALL) return; // the sway that a part took the place of
    const done = event.type === "animationend";
    pumpkin.classList.remove(FLY, FALL);
    if (done) pumpkin.classList.add(part === FLY ? FALL : HOME);
    if (done && part === FLY) return; // the fall is still to come
    pumpkin.removeEventListener("animationend", next);
    pumpkin.removeEventListener("animationcancel", next);
  };
  pumpkin.classList.remove(HOME);
  pumpkin.classList.add(FLY);
  pumpkin.addEventListener("animationend", next);
  pumpkin.addEventListener("animationcancel", next);
}

// The turkey's front is a third of the way into the pumpkin, and the two are at one height: that reads as a
// bump. A turkey that passes under a pumpkin that is still in the sky does not touch it.
function touching(turkey: Element, pumpkin: Element): boolean {
  const [walker, hit] = [turkey.getBoundingClientRect(), pumpkin.getBoundingClientRect()];
  return walker.right >= hit.left + hit.width / 3 && walker.left <= hit.right && walker.bottom >= hit.top && walker.top <= hit.bottom;
}

// Is a part of the card (its words, a box, a button, a link) at one of five places on the pumpkin's corner (its place,
// also while it makes room)? One answer for three questions: the pumpkin fades out of the card's way, a pass does not
// bump it (a bump there could not be seen), and it makes no room (it is out of the card's way already). The opening
// flight and the page's own ground are not the card. (The pumpkin takes no pointer, so the browser answers with what is
// under it.) A modal dialog (every look, Practice's email) lies over the whole page, and the page under it answers no
// question: null. So does an open menu at the corner's places (the look picker's short list, which reaches the corner
// on a short phone): it closes again, and it is no part of the card. In the Practice bar the list is in front of the
// pumpkin; in the Event panel the pumpkin is in front of the list. Either way the pumpkin keeps its strength, and no
// pass bumps it behind the dialog's dimmed backdrop or while the menu is open.
function cardOver(pumpkin: Element): boolean | null {
  if (document.querySelector("dialog:modal")) return null;
  const at = home(pumpkin);
  const under = [
    [0.5, 0.5],
    [0.2, 0.25],
    [0.8, 0.25],
    [0.2, 0.8],
    [0.8, 0.8],
  ].map(([x, y]) => document.elementFromPoint?.(at.left + at.width * x, at.top + at.height * y));
  if (under.some((one) => one?.closest('[role="menu"]'))) return null;
  return under.some((one) => Boolean(one?.closest(".page > *")));
}

// The pumpkin is see-through, in its corner, while a part of the card is over it, and at full strength again when the
// card has moved on (styles.css, `.away`). In the air it is behind the card already, and is left as it is. While the
// page's first entry plays it waits: the entry draws the strength then, and Chrome starts no fade from it, so the
// pumpkin would jump to see-through at the entry's end.
export function stepAside(pumpkin: Element) {
  if (inTheAir(pumpkin) || entering(pumpkin)) return;
  const over = cardOver(pumpkin);
  if (over !== null) pumpkin.classList.toggle("away", over);
}

const entering = (pumpkin: Element) =>
  pumpkin.getAnimations?.().some((one) => (one as CSSAnimation).animationName === "settle" && one.playState === "running") ?? false;

// Calls `over` once the crosser's pass is over: at its end, or when it is cut short (less motion asked for in a pass
// hides the crosser: its pass then gets no end, only a cancel). Its own pass only, the one that runs as the wait begins:
// the page can start the pass again while one runs (Scene.tsx, at a yes in a pass), and the browser sends the cancel of
// the pass before after the watch of the new one has begun. Returns what stops the wait.
function whenPassOver(crosser: Element, over: () => void): () => void {
  const own = crosser.getAnimations?.().find((one) => (one as CSSAnimation).animationName === "strut");
  // The crosser's pass, not a move of the drawing inside it; and this pass, not one before it.
  const ended = (event: Event) => {
    if (event.target === crosser && own?.playState !== "running") over();
  };
  crosser.addEventListener("animationend", ended);
  crosser.addEventListener("animationcancel", ended);
  return () => {
    crosser.removeEventListener("animationend", ended);
    crosser.removeEventListener("animationcancel", ended);
  };
}

// Watch one walk of the turkey, frame by frame, from where the two are drawn: the moment is then right on a
// screen of any width. When the turkey touches the pumpkin, the pumpkin flies; it stays when a guest is typing
// at that moment, when the bump could not be seen, and when it is in the air already. The watch ends there, or
// when its walk is over (`whenPassOver`). Returns what ends it sooner.
export function bumpWhenMet(turkey: Element, pumpkin: Element): () => void {
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    stopWaiting();
  };
  const stopWaiting = whenPassOver(turkey, end);
  const look = () => {
    if (!touching(turkey, pumpkin)) {
      frame = requestAnimationFrame(look);
      return;
    }
    if (!typing() && !inTheAir(pumpkin) && cardOver(pumpkin) === false) fly(pumpkin);
    end();
  };
  frame = requestAnimationFrame(look);
  return end;
}

// ---- The corner makes room for a crosser that walks or rolls (`CornerPass`, "makes-room"). ----

// Where the corner stands while it makes room. The questions about its corner (`cardOver`) are about that place, not
// about where it has moved to.
const homes = new WeakMap<Element, DOMRect>();
const home = (corner: Element) => homes.get(corner) ?? corner.getBoundingClientRect();

// Room between the corner and the crosser's words, in px, when the corner is all the way up.
const ROOM = 8;

// How fast the corner may rise, in px per ms. A pass never asks it to rise faster: at most 1.5 times the crosser's own
// speed, under 0.75 px per ms on a 3840 px screen. Where its first frame free to move finds the crosser near already
// (the page's entry ends, or the card leaves its corner in a pass), it climbs at this speed, not all the way in a frame.
const CLIMB = 1;

// The crosser as it is drawn: its drawing, and its words over it.
function drawnCrosser(crosser: Element): DOMRect {
  const drawing = (crosser.querySelector("svg") ?? crosser).getBoundingClientRect();
  const words = crosser.querySelector(".speech")?.getBoundingClientRect();
  if (!words?.width) return drawing;
  const [left, top] = [Math.min(drawing.left, words.left), Math.min(drawing.top, words.top)];
  return new DOMRect(left, top, Math.max(drawing.right, words.right) - left, Math.max(drawing.bottom, words.bottom) - top);
}

// Watch one pass, frame by frame, from where the two are drawn, as `bumpWhenMet` does: the corner then moves at the
// right moment on a screen of any width, and at any frame rate. As the crosser comes near, the corner slides up, as far
// as the crosser has come: it starts when the crosser is as far off as the corner must rise, and is all the way up,
// clear above the crosser and its words, when the two are one above the other. Once the whole crosser is past it, the
// corner settles back down (styles.css, `.settling`): the crosser leaves the screen soon after, so its place gives the
// corner too little way to come down by. It ends where it started. It does not move while the card is over its corner
// (it is out of the card's way already), while it enters with the page, or with less motion. While it is out of its
// place it is behind the card, as a lobbed corner is: it never covers the form. The watch ends with its pass
// (`whenPassOver`). Returns what ends it sooner.
export function makeRoomWhenNear(crosser: Element, corner: Element): () => void {
  const style = (corner as HTMLElement | SVGElement).style;
  let frame = 0;
  // The way down: its end, or a way up again that cuts it short.
  const waitForTheWayDown = (wait: boolean) => {
    for (const what of ["transitionend", "transitioncancel"]) corner[wait ? "addEventListener" : "removeEventListener"](what, down);
  };
  const settled = () => {
    waitForTheWayDown(false);
    homes.delete(corner);
    corner.classList.remove("settling");
  };
  const down = (event: Event) => {
    if (event.target === corner && (event as TransitionEvent).propertyName === "translate") settled();
  };
  const settle = () => {
    if (!corner.classList.contains("making-room")) return;
    style.removeProperty("translate");
    corner.classList.replace("making-room", "settling");
    waitForTheWayDown(true);
    // With less motion there is no way down to watch: it is home at once.
    if (stillPlease()) settled();
  };
  const end = () => {
    cancelAnimationFrame(frame);
    stopWaiting();
    settle();
  };
  const stopWaiting = whenPassOver(crosser, end);
  // How far up it is, in px, and when the frame before was drawn (ms).
  let [risen, then] = [0, Number.NaN];
  const look = (now: number) => {
    frame = requestAnimationFrame(look);
    const since = now - then || 0;
    then = now;
    const [at, by] = [home(corner), drawnCrosser(crosser)];
    const rise = at.bottom - by.top + ROOM;
    const up = Math.min(Math.max(1 - (at.left - by.right) / rise, 0), 1);
    if (!up || by.left > at.right || stillPlease() || entering(corner) || cardOver(corner) !== false) {
      risen = 0;
      return settle();
    }
    homes.set(corner, at);
    waitForTheWayDown(false);
    corner.classList.remove("settling");
    corner.classList.add("making-room");
    risen = Math.min(rise * up * up * (3 - 2 * up), risen + since * CLIMB);
    style.setProperty("translate", `0px ${(-risen).toFixed(2)}px`);
  };
  frame = requestAnimationFrame(look);
  return end;
}

// For the tests: nothing is running and nothing waits, no sound is ready, and no choice about it was made.
export function sceneAtRest() {
  sound = null;
  called = null;
  call = goble;
  clips.clear();
  onTheWay.clear();
  unsaved = null;
  for (const timer of timers) clearTimeout(timer);
  timers = [];
  waiting = null;
  document.removeEventListener("pointerdown", endReveal);
  document.body.classList.remove("revealing", "arriving");
}

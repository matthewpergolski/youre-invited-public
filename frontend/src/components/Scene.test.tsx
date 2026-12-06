import { afterEach, expect, jest, mock, spyOn, test } from "bun:test";
import { act, render as draw, fireEvent, waitFor } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { arrival, chooseSound, goble, hear, recording, sceneAtRest, setCall, silent, strut, unlockSound } from "../scene";
import { loadTheme, ThemeContext, themeNow, themeOf, themeWithoutArt } from "../themes";
import { Scene } from "./Scene";

// As on the page, which always names its theme: the page's own, unless a test names another.
const ownLook = ({ children }: { children: ReactNode }) => (
  <ThemeContext.Provider value={themeNow(undefined)}>{children}</ThemeContext.Provider>
);
const render = (ui: ReactElement) => draw(ui, { wrapper: ownLook });

const asked = window.matchMedia;
const motion = (on: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: !on && query.includes("reduce"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
};
const [nextFrame, noFrame] = [window.requestAnimationFrame, window.cancelAnimationFrame];
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  window.matchMedia = asked;
  window.requestAnimationFrame = nextFrame;
  window.cancelAnimationFrame = noFrame;
  Reflect.deleteProperty(window, "AudioContext");
  Reflect.deleteProperty(document, "elementFromPoint");
  localStorage.clear();
  mock.restore();
  sceneAtRest();
  document.body.replaceChildren();
});

// The browser's frames, one at a time: the test says when the next one comes, and how long after the one before (ms; a
// second, unless it says).
function frames() {
  let waiting: FrameRequestCallback | null = null;
  let now = 0;
  window.requestAnimationFrame = ((run: FrameRequestCallback) => {
    waiting = run;
    return 1;
  }) as typeof window.requestAnimationFrame;
  window.cancelAnimationFrame = (() => {
    waiting = null;
  }) as typeof window.cancelAnimationFrame;
  return {
    asked: () => waiting !== null,
    next(after = 1000) {
      const run = waiting;
      waiting = null;
      now += after;
      act(() => run?.(now));
    },
  };
}
// Where the browser draws a thing: from its left edge to its right edge, and from its top down. Both stand on
// the foot of the screen unless the test says where the top is.
const drawn = (el: Element | null, left: number, right: number, top = 700) => {
  const [bottom, width] = [top + 100, right - left];
  if (el) el.getBoundingClientRect = () => ({ left, right, top, bottom, width, height: 100, x: left, y: top, toJSON: () => ({}) });
};

test("the scene is for the eye only: the photo, eight leaves and thirteen treats, the pumpkin, the large turkey, and a place for a reveal's words, with the mascot that greets beside them", () => {
  const { container } = render(<Scene />);
  const scene = container.querySelector(".scene");
  expect(scene?.getAttribute("aria-hidden")).toBe("true");
  expect(container.querySelectorAll(".bg, .pumpkin, .strutter, .encore, #encore-fx, #encore-title, #encore-line").length).toBe(7);
  expect(container.querySelectorAll(".leaves .leaf").length).toBe(21);
  // "Goble! Goble!" is spelled that way on purpose. The turkey that walks starts with it, and takes turns with
  // "Gobble! Gobble!".
  expect([...container.querySelectorAll(".speech")].map((one) => one.textContent)).toEqual([
    "Goble! Goble!",
    "gobble",
    "gobble",
    "Goble! Goble!",
    "Goble! Goble!",
  ]);
});

test("the leaves fall the same way on every visit: nothing about them is random", () => {
  const styles = () => [...render(<Scene />).container.querySelectorAll<HTMLElement>(".leaf")].map((leaf) => leaf.getAttribute("style"));
  expect(styles()).toEqual(styles());
  expect(new Set(styles()).size).toBe(21);
});

test("the large turkey walks when the page asks, and not for a person who asked for less motion", () => {
  motion(true);
  const { container, unmount } = render(<Scene />);
  const turkey = container.querySelector(".strutter");
  expect(turkey?.classList.contains("go")).toBe(false);
  act(() => strut());
  expect(turkey?.classList.contains("go")).toBe(true);
  unmount();
  // With no scene on the page, a walk that is asked for is nothing.
  expect(() => strut()).not.toThrow();
  motion(false);
  const still = render(<Scene />).container.querySelector(".strutter");
  act(() => strut());
  expect(still?.classList.contains("go")).toBe(false);
});

test('the turkey that walks says "Goble! Goble!" on one walk and "Gobble! Gobble!" on the next', () => {
  motion(true);
  const { container } = render(<Scene />);
  const says = () => container.querySelector(".strutter .speech")?.textContent;
  act(() => strut());
  expect(says()).toBe("Goble! Goble!");
  act(() => strut());
  expect(says()).toBe("Gobble! Gobble!");
  act(() => strut());
  expect(says()).toBe("Goble! Goble!");
});

test("the first walk comes a second and a half after the page can be seen: after the opening flight, when there is one", async () => {
  motion(true);
  const later = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
  // No flight: the page is seen as it opens.
  const { container, unmount } = render(<Scene />);
  await later(1350);
  expect(container.querySelector(".strutter")?.classList.contains("go")).toBe(false);
  await later(300);
  expect(container.querySelector(".strutter")?.classList.contains("go")).toBe(true);
  unmount();
  // A flight is over the page: no walk behind it, however long it plays.
  const flown = render(<Scene seen={false} />);
  const turkey = flown.container.querySelector(".strutter");
  await later(1800);
  expect(turkey?.classList.contains("go")).toBe(false);
  // The flight ends: the one walk follows.
  flown.rerender(<Scene seen />);
  await later(1350);
  expect(turkey?.classList.contains("go")).toBe(false);
  await later(300);
  expect(turkey?.classList.contains("go")).toBe(true);
}, 10_000); // three waits of a second and a half

test("art later than the first walk still gets that walk, a second and a half after it comes; another theme's art starts no new one", async () => {
  motion(true);
  const later = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
  const wearing = (theme: ReturnType<typeof themeNow>) => (
    <ThemeContext.Provider value={theme}>
      <Scene />
    </ThemeContext.Provider>
  );
  const { container, rerender } = draw(wearing(themeWithoutArt(undefined)));
  await later(1650);
  expect(container.querySelector(".strutter")).toBeNull();
  rerender(wearing(themeNow(undefined)));
  const walker = () => container.querySelector(".strutter");
  await later(1350);
  expect(walker()?.classList.contains("go")).toBe(false);
  await later(300);
  expect(walker()?.classList.contains("go")).toBe(true);
  walker()?.classList.remove("go");
  rerender(wearing(themeNow("christmas-santa")));
  await later(1650);
  expect(walker()?.classList.contains("go")).toBe(false);
}, 10_000); // three waits of a second and a half

test("a walk comes 26 seconds after the one before, whoever started that one: a walk after a yes is not cut short", () => {
  motion(true);
  jest.useFakeTimers();
  try {
    const { container } = render(<Scene />);
    // Each walk changes what the turkey says, so a new walk shows in its words.
    const says = () => container.querySelector(".strutter .speech")?.textContent;
    const after = (ms: number) => act(() => jest.advanceTimersByTime(ms));
    // No walk starts for this long: the words stay the same each quarter of a second, to the last thousandth.
    const noWalkFor = (ms: number) => {
      const now = says();
      for (let gone = 0; gone < ms; gone += 250) {
        after(Math.min(250, ms - gone));
        expect(says(), `${gone + 250} ms on`).toBe(now);
      }
    };
    after(1500);
    expect(says()).toBe("Goble! Goble!");
    // A guest says yes 20 seconds after the page opened, and the page asks for a walk. The next comes 26 seconds
    // after that one: none comes while this one is on its way across.
    noWalkFor(18_500);
    act(() => strut());
    expect(says()).toBe("Gobble! Gobble!");
    noWalkFor(25_999);
    after(1);
    expect(says()).toBe("Goble! Goble!");
    // With no more replies, the walks go on, 26 seconds apart.
    noWalkFor(25_999);
    after(1);
    expect(says()).toBe("Gobble! Gobble!");
    // Less motion for a while (the practice page's switch): that walk does not come, and the clock goes on, so the
    // walks come back when the motion does.
    motion(false);
    noWalkFor(26_000);
    motion(true);
    noWalkFor(25_999);
    after(1);
    expect(says()).toBe("Goble! Goble!");
  } finally {
    jest.useRealTimers();
  }
});

test("no sound is made ready before the person has tapped or typed", () => {
  let made = 0;
  class Sound {
    state = "running";
    constructor() {
      made += 1;
    }
  }
  Object.defineProperty(window, "AudioContext", { configurable: true, value: Sound });
  render(<Scene />);
  expect(made).toBe(0);
  fireEvent.pointerDown(document.body);
  fireEvent.keyDown(document.body);
  expect(made).toBe(1);
});

test("the pumpkin steps out of the way of any part of the card, its words as well as its buttons, and comes back when the card has moved on", async () => {
  const { container } = render(
    <main className="page">
      <section className="card">
        <p id="words">Kindly reply by September 20.</p>
        <button type="button">Yes</button>
      </section>
      <Scene />
    </main>,
  );
  const pumpkin = container.querySelector(".pumpkin");
  const scrolled = () =>
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
  let under: Element | null = container.querySelector("#words");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => under });
  await act(() => new Promise((done) => setTimeout(done, 450)));
  expect(pumpkin?.getAttribute("class")).toBe("pumpkin away");
  under = container.querySelector("main.page");
  scrolled();
  expect(pumpkin?.getAttribute("class")).toBe("pumpkin");
  under = container.querySelector("button");
  scrolled();
  expect(pumpkin?.getAttribute("class")).toBe("pumpkin away");
  under = null;
  scrolled();
  expect(pumpkin?.getAttribute("class")).toBe("pumpkin");
});

test("the opening flight over the corner is not the card: the pumpkin stays in its corner as it is, never faded", async () => {
  const { container } = render(
    <>
      <main className="page">
        <section className="card" />
        <Scene />
      </main>
      {/* biome-ignore lint/a11y/useSemanticElements: as Flight draws it, over the whole window and not a part of the page */}
      <div className="voyage" role="button" tabIndex={0} aria-label="Skip the opening" />
    </>,
  );
  const pumpkin = container.querySelector(".pumpkin");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => container.querySelector(".voyage") });
  await act(() => new Promise((done) => setTimeout(done, 450)));
  expect(pumpkin?.getAttribute("class")).toBe("pumpkin");
});

// The browser says that a drawing of the pumpkin is over, or was cut short.
const drawing = (pumpkin: Element | null, what: "animationend" | "animationcancel", animationName: string) => {
  if (pumpkin) fireEvent(pumpkin, Object.assign(new Event(what, { bubbles: true }), { animationName }));
};

test("the pumpkin flies when the walking turkey reaches it; then a new one falls from the sky, and rests for the next walk", () => {
  motion(true);
  const frame = frames();
  const { container } = render(<Scene />);
  const [turkey, pumpkin] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const has = (name: string) => pumpkin?.classList.contains(name);
  drawn(pumpkin, 300, 372);
  drawn(turkey, -180, -60);
  act(() => strut());
  // The turkey is on its way: nothing yet.
  frame.next();
  drawn(turkey, 150, 270);
  frame.next();
  expect(has("fly")).toBe(false);
  // Its front is at the pumpkin.
  drawn(turkey, 210, 330);
  frame.next();
  expect(has("fly")).toBe(true);
  // One bump for one walk: the page stops looking.
  expect(frame.asked()).toBe(false);
  // The sway that the flight took the place of is cut short at that moment, and the flight's way up ends with
  // its way across: neither is the flight's end.
  drawing(pumpkin, "animationcancel", "sway");
  drawing(pumpkin, "animationend", "fly-rise");
  expect(has("fly")).toBe(true);
  // The flight is over: the pumpkin is gone, and a new one falls from the sky.
  drawing(pumpkin, "animationend", "fly");
  expect([has("fly"), has("fall")]).toEqual([false, true]);
  // A guest who starts to type under it is not disturbed: it is behind the card, and it goes on.
  const box = document.createElement("input");
  box.type = "text";
  document.body.append(box);
  act(() => box.focus());
  expect(has("fall")).toBe(true);
  act(() => box.blur());
  // A turkey that passes under a pumpkin that is still in the sky does not bump it.
  drawn(pumpkin, 300, 372, 100);
  drawn(turkey, -180, -60);
  act(() => strut());
  drawn(turkey, 210, 330);
  frame.next();
  expect(has("fly")).toBe(false);
  // It has landed, and stays as it is: it sways, and the next walk bumps it.
  drawing(pumpkin, "animationend", "fall");
  drawn(pumpkin, 300, 372);
  drawn(turkey, -180, -60);
  act(() => strut());
  drawn(turkey, 210, 330);
  frame.next();
  expect([has("fly"), has("fall")]).toEqual([true, false]);
});

test("a flight or a fall whose drawing is cut short is over, and the pumpkin is back as when the page opens", () => {
  motion(true);
  const frame = frames();
  const { container } = render(<Scene />);
  const [turkey, pumpkin] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const inTheAir = () => pumpkin?.classList.contains("fly") || pumpkin?.classList.contains("fall");
  const bump = () => {
    drawn(pumpkin, 300, 372);
    drawn(turkey, -180, -60);
    act(() => strut());
    drawn(turkey, 210, 330);
    frame.next();
  };
  // A person asks for less motion in the middle of a flight: the browser cuts the drawing short.
  bump();
  expect(inTheAir()).toBe(true);
  drawing(pumpkin, "animationcancel", "fly");
  expect(inTheAir()).toBe(false);
  // The same in the middle of a fall.
  bump();
  drawing(pumpkin, "animationend", "fly");
  expect(inTheAir()).toBe(true);
  drawing(pumpkin, "animationcancel", "fall");
  expect(inTheAir()).toBe(false);
});

test("where the card is over the pumpkin's corner the bump could not be seen, and the pumpkin stays", () => {
  motion(true);
  const frame = frames();
  const { container } = render(
    <main className="page">
      <section className="card">
        <p id="words">A long form</p>
      </section>
      <Scene />
    </main>,
  );
  const [turkey, pumpkin] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  // The card reaches the foot of the screen: its words are what is at the pumpkin's place.
  let under: Element | null = container.querySelector("#words");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => under });
  drawn(pumpkin, 300, 372);
  act(() => strut());
  drawn(turkey, 210, 330);
  frame.next();
  expect(pumpkin?.classList.contains("fly")).toBe(false);
  expect(frame.asked()).toBe(false);
  // The one check that stops the bump also sends the pumpkin out of the card's way.
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
  expect(pumpkin?.classList.contains("away")).toBe(true);
  // The page's own ground is nothing in the way: the house shows there.
  under = container.querySelector(".page");
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
  expect(pumpkin?.classList.contains("away")).toBe(false);
  drawn(turkey, -180, -60);
  act(() => strut());
  drawn(turkey, 210, 330);
  frame.next();
  expect(pumpkin?.classList.contains("fly")).toBe(true);
});

test("the pumpkin stays while a box to type in has the cursor, and when the walk ends before the two meet", () => {
  motion(true);
  const frame = frames();
  const { container } = render(<Scene />);
  const [turkey, pumpkin] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  drawn(pumpkin, 300, 372);
  const box = document.createElement("input");
  box.type = "text";
  document.body.append(box);
  box.focus();
  act(() => strut());
  drawn(turkey, 210, 330);
  frame.next();
  expect(pumpkin?.classList.contains("fly")).toBe(false);
  expect(frame.asked()).toBe(false);
  // A walk that is over is no longer watched.
  box.blur();
  drawn(turkey, -180, -60);
  act(() => strut());
  frame.next();
  expect(frame.asked()).toBe(true);
  if (turkey) fireEvent.animationEnd(turkey, { animationName: "strut" });
  expect(frame.asked()).toBe(false);
});

// A browser's sound that is ready, as after the person's first tap. Each of the turkey's calls is two tones:
// what it gives back counts the calls.
// The made sound: its tones are counted, two for each call of the gobble; and a recording it plays, one each.
function aSound(): (() => number) & { clips: () => number } {
  let tones = 0;
  let clips = 0;
  class Sound {
    state = "running";
    currentTime = 0;
    destination = {};
    createOscillator() {
      tones += 1;
      return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
    createBiquadFilter() {
      return { frequency: { setValueAtTime() {} }, Q: {}, connect() {} };
    }
    decodeAudioData() {
      return Promise.resolve({ duration: 1.8 });
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() {
          clips += 1;
        },
      };
    }
  }
  Object.defineProperty(window, "AudioContext", { configurable: true, value: Sound });
  unlockSound();
  return Object.assign(() => tones / 2, { clips: () => clips });
}

// The recording of sleigh bells, as the site serves it: each request for it is kept. It can be out of reach.
function theBells(reach = true) {
  const asked: string[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL) => {
    asked.push(String(input));
    if (!reach) throw new TypeError("offline");
    return new Response(new Uint8Array([1, 2, 3]));
  }) as unknown as typeof fetch;
  return asked;
}

test("with the sound switched off the turkey walks in silence", () => {
  const calls = aSound();
  goble();
  expect(calls()).toBe(1);
  chooseSound(false);
  goble();
  expect(calls()).toBe(1);
  chooseSound(true);
  goble();
  expect(calls()).toBe(2);
});

test("the turkey calls at its first walk, then at most once in two minutes; the tap that switches the sound on calls at once", () => {
  motion(true);
  const calls = aSound();
  render(<Scene />);
  // The page's own clock, in seconds from the test's start.
  let now = 0;
  spyOn(performance, "now").mockImplementation(() => now * 1000);
  const at = (seconds: number) => {
    now = seconds;
  };
  const walkAt = (seconds: number) => {
    at(seconds);
    act(() => strut());
  };
  // A walk with the sound off is silent, and uses up nothing: the first walk that can be heard calls.
  chooseSound(false);
  walkAt(0);
  expect(calls()).toBe(0);
  chooseSound(true);
  walkAt(10);
  expect(calls()).toBe(1);
  // A walk every 26 seconds: the next four are silent, the fifth is two minutes on.
  for (const seconds of [36, 62, 88, 114]) walkAt(seconds);
  expect(calls()).toBe(1);
  walkAt(130);
  expect(calls()).toBe(2);
  // The tap does not wait, and the two minutes start again from it.
  at(140);
  hear();
  expect(calls()).toBe(3);
  walkAt(156);
  walkAt(234);
  expect(calls()).toBe(3);
  walkAt(260);
  expect(calls()).toBe(4);
});

// The scene of a theme other than Thanksgiving.
const themed = (key: string) => (
  <ThemeContext.Provider value={themeNow(key)}>
    <Scene />
  </ThemeContext.Provider>
);

test("in Santa's theme the sleigh crosses in the turkey's place, says \"Ho! Ho! Ho!\" at each pass, and plays the sleigh bells", async () => {
  motion(true);
  const calls = aSound();
  const asked = theBells();
  const { container } = render(themed("christmas-santa"));
  const sleigh = container.querySelector(".strutter");
  expect([sleigh?.classList.contains("wide"), sleigh?.classList.contains("flies")]).toEqual([true, false]);
  expect(sleigh?.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 256 72");
  // Snowflakes and Christmas things fall in place of the leaves and the treats: as many, and none of the treats.
  expect(container.querySelectorAll(".leaves .leaf").length).toBe(21);
  expect([...container.querySelectorAll(".leaves .speech")].length).toBe(0);
  act(() => strut());
  expect(sleigh?.querySelector(".speech")?.textContent).toBe("Ho! Ho! Ho!");
  act(() => strut());
  expect(sleigh?.querySelector(".speech")?.textContent).toBe("Ho! Ho! Ho!");
  // Its call is the recording of sleigh bells, asked for once and played at the first pass; no made tone.
  await waitFor(() => expect(calls.clips()).toBe(1));
  expect([asked.length, asked[0]?.endsWith("sleigh-bells.m4a"), calls()]).toEqual([1, true, 0]);
  // The tap that switches the sound on plays it again, from what the page has: it is not asked for again.
  hear();
  await waitFor(() => expect(calls.clips()).toBe(2));
  expect(asked.length).toBe(1);
});

test("a theme whose call is silent makes no sound at a pass, nor at the tap that switches the sound on", async () => {
  motion(true);
  const calls = aSound();
  const asked = theBells();
  render(
    <ThemeContext.Provider value={{ ...themeNow("christmas-santa"), call: silent }}>
      <Scene />
    </ThemeContext.Provider>,
  );
  act(() => strut());
  hear();
  await new Promise((done) => setTimeout(done, 20));
  expect([calls(), calls.clips(), asked]).toEqual([0, 0, []]);
});

test("the sleigh bells are not downloaded with the sound off, nor in another theme", async () => {
  motion(true);
  aSound();
  const asked = theBells();
  chooseSound(false);
  const santa = render(themed("christmas-santa"));
  act(() => strut());
  santa.unmount();
  chooseSound(true);
  render(themed("christmas-angel"));
  act(() => strut());
  await new Promise((done) => setTimeout(done, 20));
  expect(asked).toEqual([]);
});

test("sleigh bells out of reach are silence, and use up nothing: the next pass asks for them again", async () => {
  motion(true);
  const calls = aSound();
  const asked = theBells(false);
  render(themed("christmas-santa"));
  act(() => strut());
  await waitFor(() => expect(asked.length).toBe(1));
  await new Promise((done) => setTimeout(done, 20));
  expect(calls.clips()).toBe(0);
  // The next pass, a moment later: nothing was heard, so it does not wait two minutes.
  act(() => strut());
  await waitFor(() => expect(asked.length).toBe(2));
});

test("sleigh bells that arrive after the theme has changed are not played", async () => {
  motion(true);
  const calls = aSound();
  const asked = theBells();
  const { rerender } = render(themed("christmas-santa"));
  act(() => strut());
  // The host picks the angel while the bells are on their way.
  rerender(themed("christmas-angel"));
  await waitFor(() => expect(asked.length).toBe(1));
  await new Promise((done) => setTimeout(done, 20));
  expect(calls.clips()).toBe(0);
});

test("each recording plays as its own theme's call, from its own file: one theme's does not mute another's", async () => {
  const calls = aSound();
  const asked = theBells();
  const [one, two] = [recording("/one.m4a"), recording("/two.m4a")];
  setCall(one);
  hear();
  await waitFor(() => expect(calls.clips()).toBe(1));
  setCall(two);
  hear();
  await waitFor(() => expect(calls.clips()).toBe(2));
  expect(asked).toEqual(["/one.m4a", "/two.m4a"]);
});

test("in the angel's theme the angel crosses and chimes, and the shepherd in the corner stays where it is", () => {
  motion(true);
  const frame = frames();
  const calls = aSound();
  const { container } = render(themed("christmas-angel"));
  const [angel, shepherd] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  // It flies, where the turkey and the sleigh go along the ground.
  expect([angel?.classList.contains("wide"), angel?.classList.contains("flies")]).toEqual([false, true]);
  drawn(shepherd, 300, 372);
  drawn(angel, 210, 330);
  act(() => strut());
  expect(angel?.querySelector(".speech")?.textContent).toBe("Hark! The herald angels sing");
  // Its front is at the shepherd, and the page does not even look.
  frame.next();
  expect([shepherd?.classList.contains("fly"), frame.asked()]).toEqual([false, false]);
  // Three bell notes, each with a quiet ring over it.
  expect(calls() * 2).toBe(6);
});

test("a theme the page does not know is Thanksgiving", () => {
  expect(themeOf("no-such-theme").key).toBe("thanksgiving");
  expect(themeOf(undefined).key).toBe("thanksgiving");
  const { container } = render(themed("no-such-theme"));
  expect(container.querySelector(".strutter .speech")?.textContent).toBe("Goble! Goble!");
});

test("when the theme changes, the new one's sayings start from their first, and an unmounted scene leaves the gobble", () => {
  motion(true);
  const calls = aSound();
  theBells();
  const { container, rerender, unmount } = render(themed("christmas-santa"));
  // One pass: the count is odd, and would give Thanksgiving's second saying at its next pass.
  act(() => strut());
  rerender(themed("thanksgiving"));
  act(() => strut());
  expect(container.querySelector(".strutter .speech")?.textContent).toBe("Goble! Goble!");
  rerender(themed("christmas-angel"));
  unmount();
  // A call after the scene has gone is the gobble: two tones.
  const before = calls();
  hear();
  expect(calls() - before).toBe(1);
});

test("the shower over the house takes its colours from the page's occasion, not from the code", () => {
  motion(true);
  render(<Scene />);
  act(() => arrival("You're in host mode", "No replies yet"));
  const pieces = [...document.querySelectorAll<HTMLElement>(".shower")];
  expect(pieces.length).toBe(22);
  expect(new Set(pieces.map((piece) => piece.style.background))).toEqual(
    new Set(["var(--shower-0)", "var(--shower-1)", "var(--shower-2)", "var(--shower-3)", "var(--shower-4)"]),
  );
});

// ---- The corner makes room for a crosser that walks or rolls. ----

// The corner in its place, from 300 to 372 across and 700 to 800 down, drawn where its move (`translate`) puts it.
const cornerAt = (corner: Element | null) => {
  if (!corner) return;
  corner.getBoundingClientRect = () => {
    const up = Number.parseFloat(String((corner as SVGElement).style.getPropertyValue("translate")).split(" ")[1] ?? "0") || 0;
    return { left: 300, right: 372, top: 700 + up, bottom: 800 + up, width: 72, height: 100, x: 300, y: 700 + up, toJSON: () => ({}) };
  };
};
const moved = (corner: Element | null) => (corner as SVGElement | null)?.style.getPropertyValue("translate") ?? "";
const passed = (crosser: Element | null, what: "animationend" | "animationcancel") => {
  if (crosser) fireEvent(crosser, Object.assign(new Event(what, { bubbles: true }), { animationName: "strut" }));
};
const wayDown = (corner: Element | null) => {
  if (corner) fireEvent(corner, Object.assign(new Event("transitionend", { bubbles: true }), { propertyName: "translate" }));
};

test("a corner that makes room slides up as the crosser comes near, as far as it has come; it is all the way up, clear above it, while the crosser is under it, and settles back once it has gone by", async () => {
  await loadTheme("fathers-day");
  motion(true);
  const frame = frames();
  const { container } = render(themed("fathers-day"));
  const [walker, corner] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const drawing = walker?.querySelector("svg") ?? null;
  const walks = walksOf(walker);
  cornerAt(corner);
  drawn(drawing, -180, 120);
  walks.starts();
  act(() => strut());
  frame.next();
  // Far off: the corner is in its place. It must rise 108 px: from its foot to over the crosser's top, and 8 px more.
  expect([moved(corner), corner?.getAttribute("class")]).toEqual(["", "pumpkin"]);
  // 54 px off, half the way it must rise: half way up, behind the card.
  drawn(drawing, 126, 246);
  frame.next();
  expect([moved(corner), corner?.getAttribute("class")]).toEqual(["0px -54.00px", "pumpkin making-room"]);
  // Under it: all the way up, its foot 8 px over the crosser's top.
  drawn(drawing, 280, 400);
  frame.next();
  expect(moved(corner)).toBe("0px -108.00px");
  expect(corner?.getBoundingClientRect().bottom).toBe(692);
  // The whole crosser is past it: it settles back down, and is home when the way down ends.
  drawn(drawing, 380, 500);
  frame.next();
  expect([moved(corner), corner?.getAttribute("class")]).toEqual(["", "pumpkin settling"]);
  wayDown(corner);
  expect(corner?.getAttribute("class")).toBe("pumpkin");
  // The walk runs to its end (a walk that ends is finished, not idle), and the page stops looking.
  walks.finishes();
  passed(walker, "animationend");
  expect(frame.asked()).toBe(false);
});

test("a corner that makes room asks about the card at its own place while it is up, and does not move while the card is over that place", async () => {
  await loadTheme("fathers-day");
  motion(true);
  const frame = frames();
  const { container } = render(
    <ThemeContext.Provider value={themeNow("fathers-day")}>
      <main className="page">
        <section className="card" id="card" />
        <Scene />
      </main>
    </ThemeContext.Provider>,
  );
  const [walker, corner] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const drawing = walker?.querySelector("svg") ?? null;
  cornerAt(corner);
  // The card ends just above the corner's place: where the corner is up, the card is.
  let cardEnds = 700;
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: (_: number, y: number) => (y < cardEnds ? container.querySelector("#card") : container.querySelector("main.page")),
  });
  drawn(drawing, 280, 400);
  act(() => strut());
  frame.next();
  frame.next();
  expect(moved(corner)).toBe("0px -108.00px");
  // The scene's own look at the card (a scroll) asks about the corner's place too: the corner is not faded.
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
  expect(corner?.getAttribute("class")).toBe("pumpkin making-room");
  // The card comes over the corner's place: it settles, and is faded out of the card's way, as any corner is.
  cardEnds = 900;
  frame.next();
  expect(moved(corner)).toBe("");
  wayDown(corner);
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
  expect(corner?.getAttribute("class")).toBe("pumpkin away");
  frame.next();
  expect(moved(corner)).toBe("");
  // The card leaves its place again while the crosser is under it: the corner climbs from its place at 1 px a ms, not
  // at once to the height it had before the card came.
  cardEnds = 700;
  frame.next(16);
  expect(moved(corner)).toBe("0px -16.00px");
});

test("a corner that makes room is home at once when less motion is asked for in a pass, and when a pass is cut short", async () => {
  await loadTheme("fathers-day");
  motion(true);
  const frame = frames();
  const { container } = render(themed("fathers-day"));
  const [walker, corner] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const drawing = walker?.querySelector("svg") ?? null;
  cornerAt(corner);
  drawn(drawing, 280, 400);
  act(() => strut());
  frame.next();
  frame.next();
  expect(moved(corner)).toBe("0px -108.00px");
  motion(false);
  frame.next();
  expect([moved(corner), corner?.getAttribute("class")]).toEqual(["", "pumpkin"]);
  // A pass cut short (the look changes in the middle of it) ends the watch, and the corner settles.
  motion(true);
  act(() => strut());
  frame.next();
  frame.next();
  expect(moved(corner)).toBe("0px -108.00px");
  passed(walker, "animationcancel");
  expect([frame.asked(), moved(corner), corner?.getAttribute("class")]).toEqual([false, "", "pumpkin settling"]);
});

test("a corner that makes room does not move while it enters with the page, and eases up after it, where the crosser is near already", async () => {
  await loadTheme("fathers-day");
  motion(true);
  const frame = frames();
  const { container } = render(themed("fathers-day"));
  const [walker, corner] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const drawing = walker?.querySelector("svg") ?? null;
  cornerAt(corner);
  let entering = true;
  if (corner) corner.getAnimations = () => (entering ? [{ animationName: "settle", playState: "running" } as unknown as Animation] : []);
  drawn(drawing, 280, 400);
  act(() => strut());
  frame.next();
  expect(moved(corner)).toBe("");
  // The entry ends with the crosser under it: it climbs 1 px a ms, from the next frame on, not all the way in one frame.
  entering = false;
  frame.next(16);
  expect(moved(corner)).toBe("0px -16.00px");
  frame.next(16);
  expect(moved(corner)).toBe("0px -32.00px");
  frame.next(100);
  expect(moved(corner)).toBe("0px -108.00px");
});

// Less motion asked for in a pass hides the walker, and the browser ends its walk with no end, only a cancel.
test("a walk cut short ends the watch for the bump too: the page stops looking", () => {
  motion(true);
  const frame = frames();
  const { container } = render(<Scene />);
  const [turkey, pumpkin] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  drawn(pumpkin, 300, 372);
  drawn(turkey, -180, -60);
  act(() => strut());
  frame.next();
  expect(frame.asked()).toBe(true);
  passed(turkey, "animationcancel");
  expect(frame.asked()).toBe(false);
});

// The browser's walks of the walker (its own `strut`, as `getAnimations` lists them). A walk the page starts again over a
// walk that runs (Scene.tsx: `go` off and on, at a yes in a walk) is a new walk, and the walk before is cancelled: the
// browser sends that cancel after the watch of the new walk has begun.
function walksOf(walker: Element | null) {
  const all: { animationName: string; playState: AnimationPlayState }[] = [];
  if (walker) walker.getAnimations = () => all.filter(({ playState }) => playState === "running") as unknown as Animation[];
  return {
    starts() {
      for (const one of all) if (one.playState === "running") one.playState = "idle";
      all.push({ animationName: "strut", playState: "running" });
    },
    isCancelled() {
      for (const one of all) one.playState = "idle";
    },
    finishes() {
      for (const one of all) if (one.playState === "running") one.playState = "finished";
    },
  };
}

test("a walk started again while a walk runs still bumps the pumpkin: the cancel of the walk before ends no watch of the new one, and its own cancel does", () => {
  motion(true);
  const frame = frames();
  const { container } = render(<Scene />);
  const [turkey, pumpkin] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const walks = walksOf(turkey);
  drawn(pumpkin, 300, 372);
  drawn(turkey, -180, -60);
  walks.starts();
  act(() => strut());
  frame.next();
  // A yes in the walk: the walk starts again, and the browser then sends the cancel of the walk before.
  walks.starts();
  act(() => strut());
  passed(turkey, "animationcancel");
  expect(frame.asked()).toBe(true);
  drawn(turkey, 210, 330);
  frame.next();
  expect(pumpkin?.classList.contains("fly")).toBe(true);
  // The next walk is cut short by less motion: its own cancel, and the page stops looking.
  drawing(pumpkin, "animationend", "fly");
  drawn(turkey, -180, -60);
  walks.starts();
  act(() => strut());
  frame.next();
  walks.isCancelled();
  passed(turkey, "animationcancel");
  expect(frame.asked()).toBe(false);
});

test("a walk started again while a walk runs still has the corner make room: the cancel of the walk before ends no watch of the new one, and its own cancel does", async () => {
  await loadTheme("fathers-day");
  motion(true);
  const frame = frames();
  const { container } = render(themed("fathers-day"));
  const [walker, corner] = [container.querySelector(".strutter"), container.querySelector(".pumpkin")];
  const drawing = walker?.querySelector("svg") ?? null;
  const walks = walksOf(walker);
  cornerAt(corner);
  drawn(drawing, -180, -60);
  walks.starts();
  act(() => strut());
  frame.next();
  walks.starts();
  act(() => strut());
  passed(walker, "animationcancel");
  expect(frame.asked()).toBe(true);
  frame.next();
  drawn(drawing, 280, 400);
  frame.next();
  expect([moved(corner), corner?.getAttribute("class")]).toEqual(["0px -108.00px", "pumpkin making-room"]);
  // Less motion cuts this walk short: its own cancel ends the watch, and the corner settles.
  walks.isCancelled();
  passed(walker, "animationcancel");
  expect([frame.asked(), moved(corner), corner?.getAttribute("class")]).toEqual([false, "", "pumpkin settling"]);
});

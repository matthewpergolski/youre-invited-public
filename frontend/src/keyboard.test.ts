import { afterEach, expect, mock, test } from "bun:test";
import { afterKeyboard, keyboardAway, toTheMiddle, watchKeyboard } from "./keyboard";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
// These tests put their own boxes on the page: take them away again, so the next test file starts with none.
afterEach(() => document.body.replaceChildren());

function a(tag: "input" | "button", type?: string) {
  const el = document.createElement(tag);
  if (type) el.setAttribute("type", type);
  document.body.append(el);
  el.focus();
  return el;
}

test("with the cursor in a box to type in, the keyboard is put away first, and the scroll waits for the screen to grow", async () => {
  const box = a("input", "text");
  const scroll = mock(() => {});
  afterKeyboard(scroll);
  expect(document.activeElement).not.toBe(box);
  expect(scroll).not.toHaveBeenCalled();
  await wait(200);
  expect(scroll).not.toHaveBeenCalled();
  await wait(150);
  expect(scroll).toHaveBeenCalledTimes(1);
});

test("with no keyboard up, the scroll runs at once", () => {
  for (const el of [a("button"), a("input", "radio"), a("input", "checkbox")]) {
    const scroll = mock(() => {});
    afterKeyboard(scroll);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(el);
  }
});

// A phone's screen with its keyboard up: only the top of the page can be seen. `seen` stands in for the browser's
// own report: how far the page is scrolled, and where on the page the part that can be seen starts.
function aPhone(seen: { height: number; scrollY?: number; pageTop?: number; offsetTop?: number }) {
  const listeners: (() => void)[] = [];
  const scrollTo = mock((_how: ScrollToOptions) => {});
  const scrollY = seen.scrollY ?? 0;
  Object.defineProperty(window, "scrollY", { configurable: true, value: scrollY });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: {
      height: seen.height,
      pageTop: seen.pageTop ?? scrollY,
      offsetTop: seen.offsetTop ?? 0,
      addEventListener: (_what: string, run: () => void) => listeners.push(run),
      removeEventListener: (_what: string, run: () => void) => listeners.splice(listeners.indexOf(run), 1),
    },
  });
  const before = window.scrollTo;
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  return {
    scrollTo,
    listeners,
    // The place the page was last told to go to.
    goesTo: () => scrollTo.mock.calls.at(-1)?.[0].top,
    // The keyboard comes up or goes: the browser says that what can be seen has changed.
    keyboardMoves() {
      for (const run of listeners) run();
    },
    // Put the page back as it was.
    put() {
      window.scrollTo = before;
      Reflect.deleteProperty(window, "visualViewport");
      Reflect.deleteProperty(window, "scrollY");
    },
  };
}
const at = (el: Element, top: number, height: number) => {
  el.getBoundingClientRect = () => ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) });
};

test("the middle is the middle of what can be seen above the keyboard, not of the whole screen", () => {
  const phone = aPhone({ height: 400 });
  const box = a("input", "text");
  at(box, 600, 44); // its middle is at 622; the middle of what can be seen is at 200
  toTheMiddle(box);
  expect(phone.goesTo()).toBe(422);
  phone.put();
});

test("a browser that reports no seen part has the whole screen as the part that can be seen", () => {
  const [scrollTo, before] = [mock((_how: ScrollToOptions) => {}), window.scrollTo];
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
  const box = a("input", "text");
  at(box, 600, 44); // its middle is at 622; the middle of the screen is at 400
  toTheMiddle(box);
  expect(scrollTo.mock.calls[0][0].top).toBe(window.scrollY + 222);
  // With no report of a keyboard there is nothing to watch.
  watchKeyboard()();
  window.scrollTo = before;
  Reflect.deleteProperty(window, "innerHeight");
});

test("an iPhone counts a box's place from the top of what can be seen, and reports an offset all the same: the offset is not added", async () => {
  // As measured on an iPhone with its keyboard up: the page at 954, 384 to be seen, an offset of 287, and the
  // box at 170 to 214 of those 384. The box is in the middle. With the offset added, it reads as covered.
  const phone = aPhone({ scrollY: 954, pageTop: 954, offsetTop: 287, height: 384 });
  const stop = watchKeyboard();
  const box = a("input", "text");
  at(box, 170, 44);
  phone.keyboardMoves();
  await wait(160);
  expect(phone.scrollTo).not.toHaveBeenCalled();
  // Asked for the middle, the page stays where it is.
  toTheMiddle(box);
  expect(phone.goesTo()).toBe(954);
  stop();
  phone.put();
  // The same box behind the keyboard, where the phone reports no offset: it goes to the middle.
  const lower = aPhone({ scrollY: 667, pageTop: 667, offsetTop: 0, height: 384 });
  at(box, 457, 44);
  toTheMiddle(box);
  expect(lower.goesTo()).toBe(954);
  lower.put();
});

test("a browser that counts a box's place from the page's own top has its offset taken off", () => {
  // The page at 100, and what can be seen starts 50 lower: for a box, from 50 to 450.
  const phone = aPhone({ scrollY: 100, pageTop: 150, offsetTop: 50, height: 400 });
  const box = a("input", "text");
  at(box, 228, 44); // its middle is at 250, the middle of 50 to 450
  toTheMiddle(box);
  expect(phone.goesTo()).toBe(100);
  phone.put();
});

test("a move that starts while another is under way ends in the same place: the two do not add up", () => {
  const box = a("input", "text");
  const start = aPhone({ height: 400 });
  at(box, 600, 44);
  toTheMiddle(box);
  expect(start.goesTo()).toBe(422);
  start.put();
  // Half of the way there, the page is asked again.
  const under_way = aPhone({ scrollY: 200, height: 400 });
  at(box, 400, 44);
  toTheMiddle(box);
  expect(under_way.goesTo()).toBe(422);
  under_way.put();
});

test("when the keyboard comes up over the box that has the cursor, the page moves the box above it, once", async () => {
  const phone = aPhone({ height: 400 });
  const stop = watchKeyboard();
  const box = a("input", "text");
  at(box, 394, 44); // its foot, at 438, is under a keyboard that starts at 400
  // A keyboard on its way up reports many sizes. The page moves once, when it has come to rest.
  phone.keyboardMoves();
  phone.keyboardMoves();
  phone.keyboardMoves();
  expect(phone.scrollTo).not.toHaveBeenCalled();
  await wait(160);
  expect(phone.scrollTo).toHaveBeenCalledTimes(1);
  expect(phone.goesTo()).toBe(216);
  // A box that can be seen is left where it is, and so is the page when the cursor is in no box.
  at(box, 100, 44);
  phone.keyboardMoves();
  await wait(160);
  box.blur();
  at(box, 394, 44);
  phone.keyboardMoves();
  await wait(160);
  expect(phone.scrollTo).toHaveBeenCalledTimes(1);
  // After the stop, nothing listens, and a move that was waiting does not run.
  box.focus();
  phone.keyboardMoves();
  stop();
  await wait(160);
  expect(phone.listeners.length).toBe(0);
  expect(phone.scrollTo).toHaveBeenCalledTimes(1);
  phone.put();
});

test("putting the keyboard away takes a moment when it was up, and none when it was not", async () => {
  let gone = false;
  const box = a("input", "text");
  keyboardAway().then(() => {
    gone = true;
  });
  expect(document.activeElement).not.toBe(box);
  await wait(200);
  expect(gone).toBe(false);
  await wait(150);
  expect(gone).toBe(true);
  // With the cursor in no box, there is nothing to wait for.
  a("button");
  const started = Date.now();
  await keyboardAway();
  expect(Date.now() - started).toBeLessThan(100);
});

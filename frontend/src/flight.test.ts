import { afterEach, beforeEach, expect, test } from "bun:test";
import { fly, forgetTheAsk, opening, shouldFly } from "./flight";

const asked = window.matchMedia;
const motion = (on: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: !on && query.includes("reduce"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
};
beforeEach(() => {
  motion(true);
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  drawnFor("flight:5");
  document.documentElement.dataset.eventTheme = "thanksgiving";
});
afterEach(() => {
  window.matchMedia = asked;
  drawnFor();
  delete document.documentElement.dataset.eventTheme;
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

// The names the server draws into the page (`flight_marks`, shell.py).
const drawnFor = (...names: string[]) => {
  document.head.querySelector('meta[name="flight-marks"]')?.remove();
  if (names.length) document.head.append(Object.assign(document.createElement("meta"), { name: "flight-marks", content: names.join(" ") }));
};

// The elements the flight draws on, as Flight.tsx makes them.
function aVoyage() {
  document.body.innerHTML =
    '<div class="voyage" role="button" tabindex="0"><canvas class="stars"></canvas><canvas class="earthmap"></canvas><canvas class="globe"></canvas><p class="voyage-label"></p><p class="skip-hint">Tap to skip</p></div>';
  return document.querySelector(".voyage") as HTMLElement;
}

test("the flight plays for a browser that has not seen this invitation's opening, and not for one that has", () => {
  expect(shouldFly()).toBe(true);
  localStorage.setItem("flight:5", "seen");
  expect(shouldFly()).toBe(false);
  // A value that is not "seen" does not count.
  localStorage.setItem("flight:5", "maybe");
  expect(shouldFly()).toBe(true);
  // Another invitation's opening does not count.
  localStorage.setItem("flight:5", "seen");
  drawnFor("flight:6");
  expect(shouldFly()).toBe(true);
});

test("the old mark counts only on the page the server says it belongs to, and is not rewritten", () => {
  localStorage.setItem("flight", "seen");
  expect(shouldFly()).toBe(true);
  drawnFor("flight:5", "flight");
  expect(shouldFly()).toBe(false);
  fly(
    aVoyage(),
    () => {},
    () => {},
  );
  (document.querySelector(".voyage") as HTMLElement).dispatchEvent(new Event("pointerdown"));
  expect([localStorage.getItem("flight:5"), localStorage.getItem("flight")]).toEqual(["seen", "seen"]);
});

test("a page with no opening of its own plays none by itself and keeps nothing; asked for in the address, it plays", () => {
  drawnFor();
  expect(shouldFly()).toBe(false);
  window.history.replaceState(null, "", "/?flight=1");
  expect(shouldFly()).toBe(true);
  const voyage = aVoyage();
  fly(
    voyage,
    () => {},
    () => {},
  );
  voyage.dispatchEvent(new Event("pointerdown"));
  expect(Object.keys(localStorage)).toEqual([]);
});

test("asked for again in the address, it plays once more; the ask is then taken out of the address", () => {
  localStorage.setItem("flight:5", "seen");
  window.history.replaceState(null, "", "/?flight=1");
  expect(shouldFly()).toBe(true);
  forgetTheAsk();
  expect([window.location.pathname, window.location.search]).toEqual(["/", ""]);
  expect(shouldFly()).toBe(false);
  // An address with no ask is left as it is.
  window.history.replaceState(null, "", "/?other=1");
  forgetTheAsk();
  expect(window.location.search).toBe("?other=1");
});

// Host mode's welcome follows the first opening, and not the one played again (App.tsx).
test("the opening of a visit is the first, once more when the address asks, or none", () => {
  drawnFor("flight-host:5");
  expect(opening()).toBe("first");
  localStorage.setItem("flight-host:5", "seen");
  expect(opening()).toBe("none");
  window.history.replaceState(null, "", "/?flight=1");
  expect(opening()).toBe("again");
  localStorage.clear();
  expect(opening()).toBe("again");
});

test("a person who asked for less motion gets no flight, also when the address asks for it", () => {
  motion(false);
  expect(shouldFly()).toBe(false);
  window.history.replaceState(null, "", "/?flight=1");
  expect(shouldFly()).toBe(false);
});

test("a browser that keeps nothing sees the flight each time", () => {
  const read = Storage.prototype.getItem;
  Storage.prototype.getItem = () => {
    throw new Error("no storage");
  };
  try {
    expect(shouldFly()).toBe(true);
  } finally {
    Storage.prototype.getItem = read;
  }
});

test("the flight opens on the stars; a tap ends it once, as skipped, and it is then out of reach", () => {
  const voyage = aVoyage();
  const [ended, told]: [string[], string[]] = [[], []];
  fly(
    voyage,
    () => ended.push("done"),
    (name) => told.push(name),
  );
  expect(voyage.querySelector(".voyage-label")?.textContent).toBe("Somewhere above it all");
  expect(voyage.classList.contains("voyage-done")).toBe(false);
  voyage.dispatchEvent(new Event("pointerdown"));
  voyage.dispatchEvent(new Event("pointerdown"));
  expect([ended, told]).toEqual([["done"], ["flight-skipped"]]);
  expect([voyage.classList.contains("voyage-done"), voyage.getAttribute("aria-hidden"), voyage.hasAttribute("tabindex")]).toEqual([
    true,
    "true",
    false,
  ]);
});

test("a tap on the stars is the person's choice: no flight next time; a page that only closes there sees it again", () => {
  const stop = fly(
    aVoyage(),
    () => {},
    () => {},
  );
  stop();
  expect(shouldFly()).toBe(true);
  const voyage = aVoyage();
  fly(
    voyage,
    () => {},
    () => {},
  );
  voyage.dispatchEvent(new Event("pointerdown"));
  expect([localStorage.getItem("flight:5"), shouldFly()]).toEqual(["seen", false]);
});

test("a browser that refuses the globe still gets a flight that a tap can end", () => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind === "webgl") throw new Error("no graphics");
    return null;
  } as typeof real;
  try {
    const voyage = aVoyage();
    const told: string[] = [];
    fly(
      voyage,
      () => {},
      (name) => told.push(name),
    );
    voyage.dispatchEvent(new Event("pointerdown"));
    expect([told, voyage.classList.contains("voyage-done")]).toEqual([["flight-skipped"], true]);
  } finally {
    HTMLCanvasElement.prototype.getContext = real;
  }
});

test("Enter or the space bar ends it too; another key does not", () => {
  for (const [key, ends] of [
    ["Enter", true],
    [" ", true],
    ["a", false],
    ["Tab", false],
  ] as [string, boolean][]) {
    const voyage = aVoyage();
    const told: string[] = [];
    const stop = fly(
      voyage,
      () => {},
      (name) => told.push(name),
    );
    voyage.dispatchEvent(new KeyboardEvent("keydown", { key }));
    expect(told, key).toEqual(ends ? ["flight-skipped"] : []);
    stop();
  }
});

test("when its element goes away the flight stops, and that is counted as nothing", () => {
  const voyage = aVoyage();
  const [ended, told]: [string[], string[]] = [[], []];
  const stop = fly(
    voyage,
    () => ended.push("done"),
    (name) => told.push(name),
  );
  stop();
  voyage.dispatchEvent(new Event("pointerdown"));
  expect([ended, told]).toEqual([[], []]);
});

// The event's town, as the invitation gives it: Decatur, with its large pictures; and a town the host picked.
const decatur = { says: "Decatur, Alabama", lat: 34.57, lon: -86.99, large: true };
const wausau = { says: "Wausau, Wisconsin", lat: 44.96, lon: -89.65, large: false };

// The addresses the flight asks pictures from, for a town as `town` says it, in a window of this size.
function picturesAsked(town: () => typeof decatur | null | undefined, width = 1024, height = 768) {
  const asked: string[] = [];
  const Real = window.Image;
  const size = [window.innerWidth, window.innerHeight];
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  // A picture that only notes where it is asked from.
  window.Image = class {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(address: string) {
      asked.push(address);
    }
  } as unknown as typeof window.Image;
  try {
    fly(
      aVoyage(),
      () => {},
      () => {},
      town,
    )();
  } finally {
    window.Image = Real;
    Object.defineProperty(window, "innerWidth", { value: size[0], configurable: true });
    Object.defineProperty(window, "innerHeight", { value: size[1], configurable: true });
  }
  return asked;
}

test("the flight asks for this site's own pictures only, of one size", () => {
  const asked = picturesAsked(() => decatur);
  expect(asked.filter((address) => address.startsWith("/api/map/"))).toHaveLength(8);
  expect(asked.filter((address) => !/^\/api\/(map\/[sml]\/(0|2|4|6|8|10|12|14)\.jpg|earth\.jpg)$/.test(address))).toEqual([]);
  expect(new Set(asked.filter((address) => address.startsWith("/api/map/")).map((address) => address.split("/")[3])).size).toBe(1);
});

test("a large window gets the large pictures of Decatur, and the medium ones of a town the host picked", () => {
  const size = (asked: string[]) => [
    ...new Set(asked.filter((address) => address.startsWith("/api/map/")).map((address) => address.split("/")[3])),
  ];
  expect(size(picturesAsked(() => decatur, 2560, 1440))).toEqual(["l"]);
  expect(size(picturesAsked(() => wausau, 2560, 1440))).toEqual(["m"]);
  expect(size(picturesAsked(() => wausau, 390, 844))).toEqual(["s"]);
});

test("until the invitation says the town, the flight asks for no ground picture; a page with no town asks for none", () => {
  expect(picturesAsked(() => undefined).filter((address) => address.startsWith("/api/map/"))).toEqual([]);
  expect(picturesAsked(() => null).filter((address) => address.startsWith("/api/map/"))).toEqual([]);
});

test("a page with no theme plays no opening, also when the address asks for it", () => {
  drawnFor();
  delete document.documentElement.dataset.eventTheme;
  window.history.replaceState(null, "", "/?flight=1");
  expect(shouldFly()).toBe(false);
});

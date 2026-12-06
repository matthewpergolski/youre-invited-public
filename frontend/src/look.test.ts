import { afterEach, beforeEach, expect, test } from "bun:test";
import { chooseLook, currentLook, deviceLook, followDevice, forgetChoice, savedLook, showLook } from "./look";

// The device's own setting, as a stand-in the test can change.
let device: { matches: boolean; heard: ((event: { matches: boolean }) => void)[] };
const real = window.matchMedia;
beforeEach(() => {
  device = { matches: false, heard: [] };
  window.matchMedia = (() => ({
    get matches() {
      return device.matches;
    },
    addEventListener: (_: string, hear: (event: { matches: boolean }) => void) => device.heard.push(hear),
    removeEventListener: (_: string, hear: (event: { matches: boolean }) => void) => {
      device.heard = device.heard.filter((one) => one !== hear);
    },
  })) as unknown as typeof window.matchMedia;
  localStorage.clear();
  forgetChoice();
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  window.matchMedia = real;
});
const deviceTurns = (dark: boolean) => {
  device.matches = dark;
  for (const hear of device.heard) hear({ matches: dark });
};

test("a choice is shown at once and remembered on the device", () => {
  expect(savedLook()).toBeNull();
  chooseLook("dark");
  expect([currentLook(), localStorage.getItem("look"), savedLook()]).toEqual(["dark", "dark", "dark"]);
  chooseLook("light");
  expect([currentLook(), localStorage.getItem("look")]).toEqual(["light", "light"]);
});

test("only light and dark count as a saved choice", () => {
  localStorage.setItem("look", "purple");
  expect(savedLook()).toBeNull();
  localStorage.setItem("look", "dark");
  expect(savedLook()).toBe("dark");
});

test("until a choice is made the card follows the device, also while the page is open; after a choice it does not", () => {
  const told: string[] = [];
  const stop = followDevice((look) => told.push(look));
  expect(deviceLook()).toBe("light");
  deviceTurns(true);
  expect([currentLook(), deviceLook(), told]).toEqual(["dark", "dark", ["dark"]]);
  // The choice is told, as each control of this tab shows the look; the device is not, after it.
  chooseLook("light");
  deviceTurns(false);
  deviceTurns(true);
  expect([currentLook(), told]).toEqual(["light", ["dark", "light"]]);
  stop();
  expect(device.heard).toEqual([]);
});

test("a choice made in another tab is taken at once, and one taken away there lets the card follow the device", () => {
  const told: string[] = [];
  const stop = followDevice((look) => told.push(look));
  chooseLook("light");
  // Another tab chooses dark: the browser tells this tab that the saved value changed.
  localStorage.setItem("look", "dark");
  window.dispatchEvent(new StorageEvent("storage", { key: "look", newValue: "dark" }));
  expect([currentLook(), savedLook(), told]).toEqual(["dark", "dark", ["light", "dark"]]);
  // A change to something else that is saved is not about the look.
  window.dispatchEvent(new StorageEvent("storage", { key: "other", newValue: "x" }));
  expect(told).toEqual(["light", "dark"]);
  // The other tab's storage is cleared: the device decides again.
  localStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  expect([currentLook(), savedLook()]).toEqual(["light", null]);
  deviceTurns(true);
  expect(currentLook()).toBe("dark");
  stop();
  window.dispatchEvent(new StorageEvent("storage", { key: "look", newValue: "light" }));
  expect(told.at(-1)).toBe("dark");
});

test("a browser that keeps nothing can still change the look, for the visit", () => {
  const kept = Storage.prototype.setItem;
  const read = Storage.prototype.getItem;
  Storage.prototype.setItem = () => {
    throw new Error("no storage");
  };
  Storage.prototype.getItem = () => {
    throw new Error("no storage");
  };
  try {
    expect(savedLook()).toBeNull();
    expect(() => chooseLook("dark")).not.toThrow();
    expect([currentLook(), savedLook()]).toEqual(["dark", "dark"]);
    // The choice of this visit holds against the device.
    followDevice(() => {});
    deviceTurns(false);
    expect(currentLook()).toBe("dark");
  } finally {
    Storage.prototype.setItem = kept;
    Storage.prototype.getItem = read;
  }
});

test("the look that is shown is read from the page, and anything else than dark is light", () => {
  showLook("dark");
  expect(currentLook()).toBe("dark");
  document.documentElement.dataset.theme = "odd";
  expect(currentLook()).toBe("light");
});

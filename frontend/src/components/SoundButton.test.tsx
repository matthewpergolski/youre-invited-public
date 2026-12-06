import { afterEach, expect, mock, test } from "bun:test";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { sceneAtRest, soundOn } from "../scene";
import { THEMES, ThemeContext, themeNow } from "../themes";
import { SoundButton } from "./SoundButton";

afterEach(() => {
  localStorage.clear();
  sceneAtRest();
});

// The sound is a turkey on one look only: a screen reader must not name a turkey on the wedding's doves.
for (const { key } of THEMES) {
  test(`on ${key}'s look, the sound button names the sound, not a turkey`, () => {
    render(
      <ThemeContext.Provider value={themeNow(key)}>
        <SoundButton count={() => {}} />
      </ThemeContext.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Switch the sound off" }));
    expect(screen.getByRole("button", { name: "Switch the sound on" })).toBeTruthy();
  });
}

test("the sound button says what a press does, switches the sound, and the choice is remembered", () => {
  const counted = mock((_name: string, _about?: Record<string, string>) => {});
  const { unmount } = render(<SoundButton count={counted} />);
  // The sound is on at the start.
  expect(soundOn()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Switch the sound off" }));
  expect(soundOn()).toBe(false);
  expect(counted.mock.calls).toEqual([["sound-switched", { to: "off" }]]);
  // The name is the next action, and the choice is kept on this device.
  expect(screen.getByRole("button", { name: "Switch the sound on" })).toBeTruthy();
  expect(localStorage.getItem("sound")).toBe("off");
  unmount();
  // A later visit: the button comes up as it was left.
  sceneAtRest();
  render(<SoundButton count={counted} />);
  fireEvent.click(screen.getByRole("button", { name: "Switch the sound on" }));
  expect(soundOn()).toBe(true);
  expect(counted.mock.calls.at(-1)).toEqual(["sound-switched", { to: "on" }]);
});

// A browser's sound, counting the calls the turkey makes. `ready` is false for a browser whose sound is still
// on its way when the person taps for the first time.
function aSound(ready: boolean) {
  const made = { calls: 0 };
  class Sound {
    state = ready ? "running" : "suspended";
    currentTime = 0;
    destination = {};
    async resume() {
      this.state = "running";
    }
    createOscillator() {
      made.calls += 1;
      return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
    createBiquadFilter() {
      return { frequency: { setValueAtTime() {} }, Q: {}, connect() {} };
    }
  }
  Object.defineProperty(window, "AudioContext", { configurable: true, value: Sound });
  return made;
}

test("a person who switches the sound on hears the turkey at once, also when the tap is their first on the page", async () => {
  for (const ready of [true, false]) {
    localStorage.setItem("sound", "off");
    const made = aSound(ready);
    const { unmount } = render(<SoundButton count={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch the sound on" }));
    await act(async () => {}); // a sound that was on its way is ready now
    expect(made.calls).toBe(2); // the turkey's two short calls
    // Switching it off makes no sound.
    fireEvent.click(screen.getByRole("button", { name: "Switch the sound off" }));
    await act(async () => {});
    expect(made.calls).toBe(2);
    unmount();
    sceneAtRest();
  }
  Reflect.deleteProperty(window, "AudioContext");
});

test("a choice made in another tab of this browser is taken at once", () => {
  render(<SoundButton count={() => {}} />);
  // The other tab switched the sound off: the device has it saved, and this tab is told.
  localStorage.setItem("sound", "off");
  act(() => {
    window.dispatchEvent(Object.assign(new Event("storage"), { key: "sound" }));
  });
  expect(soundOn()).toBe(false);
  expect(screen.getByRole("button", { name: "Switch the sound on" })).toBeTruthy();
});

test("a browser that keeps nothing still switches the sound for the visit", () => {
  const keep = Storage.prototype.setItem;
  Storage.prototype.setItem = () => {
    throw new Error("no storage");
  };
  try {
    render(<SoundButton count={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch the sound off" }));
    expect(soundOn()).toBe(false);
  } finally {
    Storage.prototype.setItem = keep;
  }
});

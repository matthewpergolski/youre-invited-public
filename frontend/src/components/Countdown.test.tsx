import { afterEach, expect, setSystemTime, spyOn, test } from "bun:test";
import { act, render, screen } from "@testing-library/react";
import { Countdown } from "./Countdown";

const START = "2031-10-03T23:00:00Z";
const before = (seconds: number) => new Date(new Date(START).getTime() - seconds * 1000);
afterEach(() => setSystemTime());
const tiles = () => [...document.querySelectorAll(".bigcount-pair > div")].map((tile) => tile.textContent);

test("the countdown shows days, hours, minutes, and seconds, each with its word", () => {
  setSystemTime(before(2 * 86400 + 3 * 3600 + 4 * 60 + 5));
  render(<Countdown startsAt={START} name="Harvest Supper" />);
  expect(screen.getByRole("timer", { name: "Time until Harvest Supper" })).toBeTruthy();
  expect(document.querySelector(".bigcount-lead")?.textContent).toBe("It starts in");
  expect(tiles()).toEqual(["2days", "03hours", "04minutes", "05seconds"]);
});

test("one of a thing has its word without the s", () => {
  setSystemTime(before(86400 + 3600 + 60 + 1));
  render(<Countdown startsAt={START} name="Harvest Supper" />);
  expect(tiles()).toEqual(["1day", "01hour", "01minute", "01second"]);
});

test("at the start and after, it says to come in, and shows no numbers", () => {
  setSystemTime(before(0));
  render(<Countdown startsAt={START} name="Harvest Supper" />);
  expect(document.querySelector(".bigcount-lead")?.textContent).toBe("It is time. Come on in.");
  expect(tiles()).toEqual([]);
});

test("it ticks once a second while it is on the page, and stops when it leaves", async () => {
  setSystemTime(before(2));
  const { unmount } = render(<Countdown startsAt={START} name="Harvest Supper" />);
  expect(tiles().at(-1)).toBe("02seconds");
  setSystemTime(before(1));
  await act(() => new Promise((done) => setTimeout(done, 1100)));
  expect(tiles().at(-1)).toBe("01second");
  setSystemTime(before(0));
  await act(() => new Promise((done) => setTimeout(done, 1100)));
  expect(document.querySelector(".bigcount-lead")?.textContent).toBe("It is time. Come on in.");
  // When it leaves the page, its clock is stopped: the one it started is the one that is cleared.
  const cleared = spyOn(globalThis, "clearInterval");
  unmount();
  expect(cleared).toHaveBeenCalledTimes(1);
  cleared.mockRestore();
});

test("an event whose start changes shows the new start's numbers at once, never the old one's", () => {
  setSystemTime(before(2 * 86400));
  const { rerender } = render(<Countdown startsAt={START} name="Harvest Supper" />);
  expect(tiles()[0]).toBe("2days");
  rerender(<Countdown startsAt={new Date(new Date(START).getTime() + 3 * 86400_000).toISOString()} name="Harvest Supper" />);
  expect(tiles()[0]).toBe("5days");
  // Moved to a start that is past: no numbers of the old start are shown.
  rerender(<Countdown startsAt="2031-09-01T23:00:00Z" name="Harvest Supper" />);
  expect([tiles(), document.querySelector(".bigcount-lead")?.textContent]).toEqual([[], "It is time. Come on in."]);
});

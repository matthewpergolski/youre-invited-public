import { afterEach, expect, mock, setSystemTime, spyOn, test } from "bun:test";
import { act, render, screen } from "@testing-library/react";
import { supper } from "../made-up";
import { ThemeContext, themeNow } from "../themes";
import { EventCard } from "./EventCard";

afterEach(() => {
  setSystemTime();
  mock.restore();
});

test("the card says what the event is, when, where, and when to reply by", () => {
  render(<EventCard event={supper} />);
  expect(screen.getByText("You're invited")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Harvest Supper");
  expect(screen.getByText("Friday, October 3, 2031, at 6 pm Central")).toBeTruthy();
  expect(screen.getByText("At the Alder home in Maple Grove.")).toBeTruthy();
  expect(screen.getByText("Kindly reply by September 20.")).toBeTruthy();
});

test("the card shows the words it is given, and nothing of its own about the event", () => {
  const { container } = render(<EventCard event={{ ...supper, name: "Spring Brunch", place_line: "In the garden." }} />);
  // The small label of the days to go is counted from the event's own start; it is tested with the countdown.
  container.querySelector(".countdown")?.remove();
  expect(container.querySelector("header")?.textContent).toBe(
    "You're invitedSpring BrunchFriday, October 3, 2031, at 6 pm Central In the garden.Kindly reply by September 20.",
  );
});

test("the card has the button that changes the look, and the maker's line at its foot", () => {
  const { container } = render(
    <ThemeContext.Provider value={themeNow(undefined)}>
      <EventCard event={supper}>
        <p>Below</p>
      </EventCard>
    </ThemeContext.Provider>,
  );
  expect(screen.getByRole("button", { name: /^Switch to the (dark|light) look$/ })).toBeTruthy();
  expect(container.querySelector(".feedback-foot .feedback-open")?.textContent).toBe("Submit feedback");
  expect(container.querySelector(".card > :last-child > :last-child")?.className).toBe("made-by-row");
  const maker = screen.getByRole("link", { name: "Matt Pergolski" });
  expect([maker.getAttribute("target"), maker.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
  // The turkeys are for the eye only. "Goble! Goble!" is spelled that way on purpose.
  expect(
    [...container.querySelectorAll(".made-by-row .mini-turkey")].map((one) => [one.getAttribute("aria-hidden"), one.textContent]),
  ).toEqual([
    ["true", "Goble! Goble!"],
    ["true", "gobble gobble"],
  ]);
});

test("a name is shown as words, never as markup", () => {
  const { container } = render(<EventCard event={{ ...supper, name: "<b>Bold</b> & Co" }} />);
  expect(container.querySelector("h1 b")).toBeNull();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("<b>Bold</b> & Co");
});

test("what the page puts in the card comes below the event's own lines", () => {
  const { container } = render(
    <EventCard event={supper}>
      <p>Below</p>
    </EventCard>,
  );
  expect(container.querySelector(".card > header")?.textContent).toContain("Kindly reply by September 20.");
  expect(container.querySelector(".card > header + p")?.textContent).toBe("Below");
});

test("a family that is still to reply sees the days left beside the day to reply by; amber in the last three", () => {
  setSystemTime(new Date("2031-09-08T15:00:00Z"));
  const { container, rerender } = render(<EventCard event={supper} toReply />);
  const label = () => container.querySelector(".reply-by .reply-days");
  expect(container.querySelector(".reply-by")?.textContent).toBe("Kindly reply by September 20. 12 days left to reply");
  expect(label()?.classList.contains("soon")).toBe(false);
  setSystemTime(new Date("2031-09-18T15:00:00Z"));
  rerender(<EventCard event={{ ...supper }} toReply />);
  expect(label()?.textContent).toBe("2 days left to reply");
  expect(label()?.classList.contains("soon")).toBe(true);
  // A family that has replied, and the host's own card: no label.
  rerender(<EventCard event={supper} />);
  expect(label()).toBeNull();
  expect(container.querySelector(".reply-by")?.textContent).toBe("Kindly reply by September 20.");
});

test("a page left open past midnight moves on: the next day's words, and none after the last day", () => {
  // The card's clock that looks again each minute, run by the test.
  const minutes: (() => void)[] = [];
  const timer = window.setInterval;
  spyOn(window, "setInterval").mockImplementation(((run: () => void, every?: number) =>
    every === 60_000 ? minutes.push(run) : timer(run, every)) as typeof window.setInterval);
  const aMinuteOn = (now: string) => {
    setSystemTime(new Date(now));
    act(() => {
      for (const run of minutes) run();
    });
  };
  // 11:59 pm in Chicago on September 19: one day left.
  setSystemTime(new Date("2031-09-20T04:59:00Z"));
  const { container } = render(<EventCard event={supper} toReply />);
  const label = () => container.querySelector(".reply-days")?.textContent ?? null;
  expect(label()).toBe("1 day left to reply");
  aMinuteOn("2031-09-20T05:00:00Z");
  expect(label()).toBe("Last day to reply");
  aMinuteOn("2031-09-21T05:00:00Z");
  expect(label()).toBeNull();
  expect(minutes.length).toBe(1);
});

test("the small label of the days to go moves on past midnight with the card's minute clock, which stops with the card", () => {
  const minutes: (() => void)[] = [];
  const timer = window.setInterval;
  spyOn(window, "setInterval").mockImplementation(((run: () => void, every?: number) =>
    every === 60_000 ? minutes.push(run) : timer(run, every)) as typeof window.setInterval);
  const stopped = spyOn(window, "clearInterval");
  // 11:58 pm in Chicago, the evening before the event, after the household replied.
  setSystemTime(new Date("2031-10-03T04:58:00Z"));
  const { container, unmount } = render(<EventCard event={supper} />);
  const label = () => container.querySelector(".when .countdown")?.textContent;
  expect(label()).toBe("Tomorrow");
  setSystemTime(new Date("2031-10-03T05:00:00Z"));
  act(() => {
    for (const run of minutes) run();
  });
  expect(label()).toBe("Today");
  expect(minutes.length).toBe(1);
  unmount();
  expect(stopped).toHaveBeenCalled();
});

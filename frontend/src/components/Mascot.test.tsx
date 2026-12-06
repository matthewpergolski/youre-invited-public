import { afterEach, expect, test } from "bun:test";
import { act, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { THEMES, ThemeContext, themeNow, themeWithoutArt } from "../themes";
import type { Theme } from "../themes/theme";
import { FlightMascot, WelcomeMascot } from "./Mascot";
import { Scene } from "./Scene";

// Every look, from the generated list: a look added later is in these tests with no new test code.
const LOOKS = THEMES.map(({ key }) => themeNow(key));
const first = (says: string | string[]) => (Array.isArray(says) ? says[0] : says);
const wearing = (theme: Theme, children: ReactNode) => <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
// The flight's element, at the part it has reached (flight.ts sets these classes).
const inTheFlight = (theme: Theme, part = "") => wearing(theme, <div className={`voyage ${part}`}>{<FlightMascot />}</div>);

afterEach(() => document.body.classList.remove("arriving"));

for (const look of LOOKS) {
  test(`in the flight, ${look.key}'s crosser crosses with its own art and its first line, by the way it moves`, () => {
    const { container } = render(inTheFlight(look));
    const mascot = container.querySelector(".flight-mascot");
    const { crosser } = look;
    expect(mascot?.querySelector("svg")?.getAttribute("viewBox")).toBe(crosser.box);
    expect(mascot?.querySelector(".speech")?.textContent).toBe(crosser.says[0]);
    expect(mascot?.getAttribute("data-way")).toBe(crosser.flies || crosser.glides ? "air" : "clouds");
    expect(mascot?.classList.contains("wide")).toBe(crosser.wide);
    expect(mascot?.getAttribute("aria-hidden")).toBe("true");
  });

  test(`on the welcome, ${look.key}'s "Thank you" art says its first line`, () => {
    const { container } = render(wearing(look, <WelcomeMascot />));
    const mascot = container.querySelector(".welcome-mascot");
    expect(mascot?.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 64 64");
    expect(mascot?.querySelector("svg")?.childElementCount).toBeGreaterThan(0);
    expect(mascot?.querySelector(".speech")?.textContent).toBe(first(look.thanks.says));
    expect(mascot?.getAttribute("aria-hidden")).toBe("true");
  });
}

test("with no art in yet, nothing crosses and no one greets", () => {
  const bare = themeWithoutArt("christmas-santa");
  expect(render(inTheFlight(bare)).container.querySelector(".flight-mascot")).toBeNull();
  expect(render(wearing(bare, <WelcomeMascot />)).container.querySelector(".welcome-mascot")).toBeNull();
});

test("art that comes after its part of the flight began does not cross: it would cross only part of the way", () => {
  const [flier, walker] = [themeNow("christmas-angel"), themeNow("thanksgiving")];
  expect(render(inTheFlight(flier, "show-earth")).container.querySelector(".flight-mascot")).toBeNull();
  expect(render(inTheFlight(walker, "show-earth in-clouds")).container.querySelector(".flight-mascot")).toBeNull();
  // A walker's art that comes while the globe shows is in time for the clouds.
  expect(render(inTheFlight(walker, "show-earth")).container.querySelector(".flight-mascot")).not.toBeNull();
});

test("art that comes while the welcome already runs does not greet: the welcome does not wait for it", () => {
  const theme = themeNow("birthday");
  const shown = render(wearing(themeWithoutArt("birthday"), <WelcomeMascot />));
  act(() => document.body.classList.add("arriving"));
  shown.rerender(wearing(theme, <WelcomeMascot />));
  expect(shown.container.querySelector(".welcome-mascot")).toBeNull();
});

test("the scene greets on the welcome only when the visit had no flight", () => {
  const theme = themeNow("halloween");
  const withWelcome = render(wearing(theme, <Scene />));
  expect(withWelcome.container.querySelector(".encore .welcome-mascot")).not.toBeNull();
  withWelcome.unmount();
  const afterAFlight = render(wearing(theme, <Scene greets={false} />));
  expect(afterAFlight.container.querySelector(".welcome-mascot")).toBeNull();
});

import { afterEach, expect, test } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { Flight } from "./Flight";

afterEach(cleanup);

test("a flight that cannot start does not stay over the card: it is done at once", () => {
  const real = HTMLCanvasElement.prototype.getContext;
  // A browser that refuses every kind of drawing.
  HTMLCanvasElement.prototype.getContext = (() => {
    throw new Error("no drawing");
  }) as typeof real;
  try {
    let done = 0;
    const { container } = render(
      <Flight
        onDone={() => {
          done += 1;
        }}
      />,
    );
    const voyage = container.querySelector(".voyage") as HTMLElement;
    expect([done, voyage.classList.contains("voyage-done"), voyage.getAttribute("aria-hidden"), voyage.hasAttribute("tabindex")]).toEqual([
      1,
      true,
      "true",
      false,
    ]);
  } finally {
    HTMLCanvasElement.prototype.getContext = real;
  }
});

test("the flight is one thing to tap, named for what a tap does, with the credit for its pictures", () => {
  const { container, getByRole } = render(<Flight onDone={() => {}} />);
  expect(getByRole("button", { name: "Skip the opening" })).toBeTruthy();
  expect(container.querySelector(".imagery-credit")?.textContent).toContain("NASA");
  expect(container.querySelector(".imagery-credit")?.textContent).toContain("U.S. Geological Survey");
});

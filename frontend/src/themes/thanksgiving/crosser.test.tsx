import { afterEach, expect, test } from "bun:test";
import { fireEvent, render } from "@testing-library/react";
import { showReply } from "../../scene";
import { Crosser } from "./art";
import thanksgiving from "./index";

afterEach(() => {
  showReply(null);
  document.body.replaceChildren();
});

function aWalker() {
  const { container } = render(
    <div className="strutter">
      <svg aria-hidden="true">
        <Crosser />
      </svg>
    </div>,
  );
  const walker = container.querySelector(".strutter") as Element;
  return {
    walks: () => fireEvent.animationStart(walker, { animationName: "strut" }),
    sign: () => [...container.querySelectorAll("text")].map((line) => line.textContent).join(" "),
    walker,
  };
}
test("each walk he wears the next disguise, and starts again after the last", () => {
  const { walks, sign } = aWalker();
  expect(sign()).toBe("NOT A TURKEY");
  const worn = [1, 2, 3, 4].map(() => {
    walks();
    return sign();
  });
  expect(worn).toEqual(["NOT A TURKEY", "JUST A PUMPKIN", "MOO.", "NOT A TURKEY"]);
});

test("a move inside the drawing is not a new walk", () => {
  const { walks, sign, walker } = aWalker();
  walks();
  fireEvent.animationStart(walker.querySelector("svg") as Element, { animationName: "waddle" });
  expect(sign()).toBe("NOT A TURKEY");
});

test("the first walk after a yes brings the pie, and the next goes back to the disguises", () => {
  const { walks, sign } = aWalker();
  walks();
  showReply("coming");
  walks();
  expect(sign()).toBe("TRY THE PIE");
  walks();
  expect(sign()).toBe("JUST A PUMPKIN");
});

test("the first walk after a no saves the guest a slice", () => {
  const { walks, sign } = aWalker();
  showReply("not coming");
  walks();
  expect(sign()).toBe("SAVED YOU A SLICE");
});

test("a changed reply is answered again", () => {
  const { walks, sign } = aWalker();
  showReply("not coming");
  walks();
  showReply(null);
  walks();
  expect(sign()).toBe("NOT A TURKEY");
  showReply("coming");
  walks();
  expect(sign()).toBe("TRY THE PIE");
});

test("what falls at a size too small to read holds no sign", () => {
  const small = thanksgiving.themes[0].falling.filter(([, size]) => size < 40);
  expect(small.length).toBeGreaterThan(0);
  for (const [art] of small) {
    const { container } = render(<svg aria-hidden="true">{art}</svg>);
    expect(container.querySelectorAll("text").length).toBe(0);
  }
});

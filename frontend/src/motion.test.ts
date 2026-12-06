import { afterEach, expect, test } from "bun:test";
import { askForLessMotion, lessMotion } from "./motion";

afterEach(() => {
  askForLessMotion(null);
  for (const style of document.querySelectorAll("style[data-test]")) style.remove();
});

// A stylesheet that asks the device's question, as the scene's styles and each look's art do.
function aStyle(css: string) {
  const style = document.createElement("style");
  style.dataset.test = "";
  style.textContent = css;
  document.head.append(style);
  return () => Array.from((style.sheet as CSSStyleSheet).cssRules).map((rule) => (rule as CSSMediaRule).media.mediaText);
}

test("with no switch the device decides, and the styles ask the device", () => {
  const asks = aStyle("@media (prefers-reduced-motion: reduce) { .leaf { display: none } }");
  // The tests run as for a person who asked for less motion (test-setup.ts).
  expect(lessMotion()).toBe(true);
  expect(asks()).toEqual(["(prefers-reduced-motion: reduce)"]);
});

test("the switch holds over the device, for the code and for the styles, and gives the choice back", () => {
  const asks = aStyle(
    "@media (prefers-reduced-motion: reduce) { .leaf { display: none } } @media (prefers-reduced-motion: no-preference) { .go { animation: step 1s } }",
  );
  askForLessMotion(false);
  expect(lessMotion()).toBe(false);
  const [still, moving] = asks();
  expect(still).not.toContain("prefers-reduced-motion");
  expect(moving).toBe("(min-width: 0px)");

  askForLessMotion(true);
  expect(lessMotion()).toBe(true);
  expect(asks()[0]).toBe("(min-width: 0px)");

  askForLessMotion(null);
  expect(asks()).toEqual(["(prefers-reduced-motion: reduce)", "(prefers-reduced-motion: no-preference)"]);
});

test("a style that comes while the switch holds is rewritten as it comes", async () => {
  askForLessMotion(false);
  const asks = aStyle("@media (prefers-reduced-motion: no-preference) { .go { animation: step 1s } }");
  await new Promise((done) => setTimeout(done, 0));
  expect(asks()).toEqual(["(min-width: 0px)"]);
});

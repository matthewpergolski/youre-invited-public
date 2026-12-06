import { expect, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as art from "./art";
import christmas from "./index";

const drawn = (drawing: ReactNode) => renderToStaticMarkup(<svg aria-hidden="true">{drawing}</svg>);
const [santa, angel] = christmas.themes;

// What falls in Santa's look, as it was when the angel's look got its own sky.
const SANTAS = [
  [art.ornamentRed, 34, 7],
  [art.candyCane, 40, 86],
  [art.elf, 46, 18],
  [art.mistletoe, 40, 78],
  [art.gift, 34, 12],
  [art.ornamentGold, 26, 91],
  [art.holly, 38, 70],
  [art.sleighBell, 28, 28],
  [art.stocking, 34, 4],
  [art.star, 30, 58],
  [art.elf, 34, 42],
  [art.ornamentGreen, 30, 94],
  [art.candyCane, 30, 64],
] as const;

test("Santa's look keeps what fell in it before: the same things, the same sizes, in the same places", () => {
  expect(santa.key).toBe("christmas-santa");
  expect(santa.falling.map(([drawing, size, left]) => [drawn(drawing), size, left])).toEqual(
    SANTAS.map(([drawing, size, left]) => [drawn(drawing), size, left]),
  );
});

test("nothing of Santa's falls in the angel's look: no elf, candy cane, stocking, gift, mistletoe, sleigh bell, ornament, or holly", () => {
  expect(angel.key).toBe("christmas-angel");
  const santas = new Set(SANTAS.map(([drawing]) => drawn(drawing)));
  const falls = angel.falling.map(([drawing]) => drawn(drawing));
  expect(falls.length).toBeGreaterThanOrEqual(8);
  expect(falls.filter((one) => santas.has(one))).toEqual([]);
});

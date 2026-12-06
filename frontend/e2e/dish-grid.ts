import { expect, type Page } from "@playwright/test";

// The dish grid's tiles, measured: each dish's height, Other's (the last tile), and whether Other is alone on its row.
function measure(page: Page) {
  return page.locator("#dishes").evaluate((grid) => {
    const labels = [...grid.querySelectorAll(":scope > label")] as HTMLElement[];
    const other = labels.at(-1) as HTMLElement;
    const style = getComputedStyle(other);
    const [box, last] = [other.getBoundingClientRect(), (labels.at(-2) as HTMLElement).getBoundingClientRect()];
    return {
      dishes: labels.slice(0, -1).map((label) => label.getBoundingClientRect().height),
      other: box.height,
      neighbour: last.height,
      alone: box.top > last.bottom,
      // One line of words: the tile's least height. Every box is border-box (styles.css), so the padding is inside it.
      oneLine: parseFloat(style.minHeight),
    };
  });
}

// The dish grid is tidy: every row of dishes is one height, a tall tile among them. Other alone on its row is as tall as
// its own words; Other that shares a row is as tall as the dishes beside it.
export async function expectTidyDishGrid(page: Page, state: string, otherAlone: boolean) {
  const shown = await measure(page);
  const tallest = Math.max(...shown.dishes);
  expect(tallest - Math.min(...shown.dishes), `${state}: every row of dishes is one height`).toBeLessThanOrEqual(1);
  expect(tallest, `${state}: a dish tile is taller than one line`).toBeGreaterThan(shown.oneLine);
  expect(shown.alone, `${state}: Other is alone on its row`).toBe(otherAlone);
  if (shown.alone) expect(shown.other, `${state}: Other alone is one line tall`).toBeLessThanOrEqual(shown.oneLine);
  else expect(Math.abs(shown.other - shown.neighbour), `${state}: Other is as tall as the dishes on its row`).toBeLessThanOrEqual(1);
}

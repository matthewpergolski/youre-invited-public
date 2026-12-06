import type { Page } from "@playwright/test";

// What the Links panel must never show, at any size or text size (the developer's phone picture, 2026-11-29: a link box
// cut off at "https://my-invites-dev.verc", and "See it as a guest" alone on a second line at the right). One
// line for each fault, with the words of the control or box it is about, never a link's code.
// `resting`: no question is open, so the panel's own shape is checked too: each card's main button at one place and
// width, and at most two filled buttons under the send row.
export function linksLayoutProblems(page: Page, { resting = true } = {}): Promise<string[]> {
  return page.evaluate((resting) => {
    const problems: string[] = [];
    const panel = document.querySelector<HTMLElement>('section[aria-label="Links"]');
    if (!panel) return ["no Links panel"];
    const shown = (element: Element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
    const named = (element: Element) =>
      (element.getAttribute("aria-label") || element.textContent || (element as HTMLInputElement).labels?.[0]?.textContent || element.localName)
        .trim()
        .replace(/([?&](?:k|host)=)[^•\s]+/g, "$1••••")
        .slice(0, 60);

    // A box or a line that cuts its words: sideways, or at its foot, as a box that wraps its words cuts them.
    const clipping = ["hidden", "clip", "auto", "scroll"];
    for (const element of panel.querySelectorAll<HTMLElement>("*")) {
      if (!shown(element)) continue;
      const box = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
      const style = getComputedStyle(element);
      const sideways = (box || clipping.includes(style.overflowX)) && element.scrollWidth > element.clientWidth + 1;
      const below = (box || clipping.includes(style.overflowY)) && element.scrollHeight > element.clientHeight + 1;
      if (sideways || below) problems.push(`cut off: ${named(element)}`);
    }

    // A control alone on its line sits at the start of that line, or fills it: never pushed to the far end.
    const controls = [...panel.querySelectorAll<HTMLElement>("button, a[href], summary")].filter(shown);
    const rect = (element: Element) => element.getBoundingClientRect();
    const sameLine = (one: DOMRect, other: DOMRect) => one.top < other.bottom - 2 && other.top < one.bottom - 2;
    for (const control of controls) {
      const own = rect(control);
      if (controls.some((other) => other !== control && sameLine(own, rect(other)))) continue;
      let line = control.parentElement;
      while (line && line !== panel) {
        const style = getComputedStyle(line);
        const width = line.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
        if (style.display !== "contents" && !style.display.startsWith("inline") && width >= own.width - 1) break;
        line = line.parentElement;
      }
      if (!line) continue;
      const start = rect(line).left + line.clientLeft + Number.parseFloat(getComputedStyle(line).paddingLeft);
      if (own.left - start > 2) problems.push(`alone at the end of a line: ${named(control)}`);
    }

    // A row of controls takes two lines or more: it holds as many controls on each line, or one on each, never one left
    // under two, at the start of its line or at its end; and its lines do not touch, so two links do not read as one. A
    // row is a flex or grid box, or a plain box whose lines hold the controls themselves. An item of a row is the
    // control, or the box around it that is the row's own child.
    // An element that sits on its parent's lines (inline, inline-block), and one with no box of its own around what it
    // holds (inline, contents).
    const onLine = (element: Element) => getComputedStyle(element).display.startsWith("inline");
    const noBox = (element: Element) => /^(inline|contents)$/.test(getComputedStyle(element).display);
    const rows = new Map<Element, Set<Element>>();
    const add = (row: Element, item: Element) => rows.set(row, (rows.get(row) ?? new Set()).add(item));
    const boxOf = (element: Element) => {
      let box = element.parentElement;
      while (box && box !== panel && noBox(box)) box = box.parentElement;
      return box;
    };
    for (const control of controls) {
      let item: Element = control;
      let row = control.parentElement;
      while (row && row !== panel) {
        const display = getComputedStyle(row).display;
        if (/flex|grid/.test(display)) break;
        if (display !== "contents") item = row;
        row = row.parentElement;
      }
      if (row && /flex|grid/.test(getComputedStyle(row).display)) add(row, item);
      const lineBox = boxOf(control);
      if (onLine(control) && lineBox && lineBox !== panel && !/flex|grid/.test(getComputedStyle(lineBox).display)) add(lineBox, control);
    }
    for (const items of rows.values()) {
      const lines: Element[][] = [];
      for (const item of [...items].sort((one, other) => rect(one).top - rect(other).top)) {
        const line = lines.find((each) => sameLine(rect(each[0]), rect(item)));
        if (line) line.push(item);
        else lines.push([item]);
      }
      const words = lines.map((line) => `[${line.map(named).join(" | ")}]`).join(" ");
      if (new Set(lines.map((line) => line.length)).size > 1) problems.push(`uneven lines: ${words}`);
      const touch = lines.some((line, at) => at > 0 && Math.min(...line.map((item) => rect(item).top)) - Math.max(...lines[at - 1].map((item) => rect(item).bottom)) < 2);
      if (touch) problems.push(`lines touch: ${words}`);
    }

    // A control stays inside each box around it, up to the panel's own (the row or the block it sits in, and each box
    // around that), on both axes, and its words stay inside the control. The panel's side room is not room for a
    // control. A box that scrolls or clips is the cut-off rule's, and a control placed out of the flow (fixed,
    // absolute) is not in its parent's box.
    const inside = (element: Element) => {
      const style = getComputedStyle(element);
      const box = rect(element);
      const side = (name: string) => Number.parseFloat(style.getPropertyValue(name)) || 0;
      return {
        left: box.left + side("border-left-width") + side("padding-left"),
        right: box.right - side("border-right-width") - side("padding-right"),
        top: box.top + side("border-top-width") + side("padding-top"),
        bottom: box.bottom - side("border-bottom-width") - side("padding-bottom"),
      };
    };
    const past = (one: DOMRect, room: ReturnType<typeof inside>, across = 1, down = 1) =>
      one.left < room.left - across || one.right > room.right + across || one.top < room.top - down || one.bottom > room.bottom + down;
    for (const control of controls) {
      const own = rect(control);
      const style = getComputedStyle(control);
      if (!/fixed|absolute/.test(style.position))
        for (let box = control.parentElement; box; box = box === panel ? null : box.parentElement) {
          if (noBox(box)) continue;
          const scrolls = getComputedStyle(box);
          if (clipping.includes(scrolls.overflowX) || clipping.includes(scrolls.overflowY)) break;
          if (past(own, inside(box))) {
            problems.push(`past its box: ${named(control)}`);
            break;
          }
        }
      // A line of words is a little taller than its line where the font is tall, so up and down it may pass by a
      // third of the font's size.
      const text = document.createRange();
      text.selectNodeContents(control);
      const words = [...text.getClientRects()].filter((line) => line.width > 0);
      const fontSize = Number.parseFloat(style.fontSize);
      if (!noBox(control) && words.some((line) => past(line, inside(control), 1, fontSize / 3))) problems.push(`words past its edge: ${named(control)}`);
      // A control of two lines or more keeps its sides: a pill's round ends would make it a circle. The corner's height
      // is its last value, in px or in % of the control's height.
      const tops = words.map((line) => line.top).sort((one, other) => one - other);
      const lines = tops.filter((top, at) => at === 0 || top - tops[at - 1] > fontSize / 2).length;
      const corner = style.borderTopLeftRadius.split(" ").at(-1) ?? "0";
      const radius = corner.endsWith("%") ? (Number.parseFloat(corner) / 100) * own.height : Number.parseFloat(corner) || 0;
      if (lines > 1 && radius >= own.height / 2 - 1) problems.push(`round at two lines or more: ${named(control)}`);
    }

    // No link's code in what the panel shows: a link reads as its site and a mask. The one place a whole link shows is
    // the box after a Copy the browser refused (.link-by-hand), on purpose.
    const fields = [...panel.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")]
      .filter((box) => shown(box) && !box.closest(".link-by-hand"))
      .map((box) => box.value);
    if (/[?&](?:k|host)=[^•\s]/.test([panel.innerText, ...fields].join("\n"))) problems.push("a link's code is on the screen");

    // Nothing of the panel goes past the screen's side. (The host bar over the panel is not the panel's.)
    const right = Math.max(...[panel, ...panel.querySelectorAll("*")].filter(shown).map((element) => rect(element).right));
    if (right > window.innerWidth + 1 || panel.scrollWidth > panel.clientWidth + 1) problems.push("the panel goes past the screen's side");

    if (resting) {
      const mains = [...panel.querySelectorAll(".link-main")].filter(shown).map((main) => `${Math.round(rect(main).left)},${Math.round(rect(main).width)}`);
      if (new Set(mains).size > 1) problems.push(`main buttons do not line up: ${[...new Set(mains)].join(" ")}`);
      const sendRow = panel.querySelector(".send-ways");
      const under = sendRow ? rect(sendRow).bottom : rect(panel).top;
      const filled = [...panel.querySelectorAll(".copy")].filter((button) => shown(button) && rect(button).top >= under);
      if (filled.length > 2) problems.push(`${filled.length} filled buttons under the send row: ${filled.map(named).join(", ")}`);
    }
    return problems;
  }, resting);
}

type Size = { width: number; text: string };

// The sizes the panel is judged at: the narrowest phone, a common phone, a computer, and the narrowest phone with the
// browser's text at 200%.
export const LINKS_SIZES: readonly Size[] = [
  { width: 320, text: "100%" },
  { width: 390, text: "100%" },
  { width: 1280, text: "100%" },
  { width: 320, text: "200%" },
];

// Every width from the narrowest phone to a computer, at every text size from 100% to 200%: a row that wraps does so at
// some width between the four sizes above.
const TEXTS = ["100%", "125%", "150%", "175%", "200%"];
export const LINKS_SWEEP: readonly Size[] = [320, 340, 360, 375, 390, 414, 440, 480, 500, 520, 560, 600, 640, 768, 1024, 1280].flatMap(
  (width) => TEXTS.map((text) => ({ width, text })),
);

// The sizes where the panel changes its shape, at each text size: the widest screen under each width the page's
// styles name for the panel (each `@container links (min-width: …)`), and the narrowest over it, from 320 to 1280 px.
// Just over such a width, the new shape has the least room it ever gets.
export async function linksEdges(page: Page): Promise<Size[]> {
  const before = page.viewportSize();
  const room = async (width: number) => {
    await page.setViewportSize({ width, height: 900 });
    return page.evaluate(() => {
      const panel = document.querySelector(".links-panel") as HTMLElement;
      const style = getComputedStyle(panel);
      const sides = ["borderLeftWidth", "borderRightWidth", "paddingLeft", "paddingRight"] as const;
      return panel.getBoundingClientRect().width - sides.reduce((sum, side) => sum + Number.parseFloat(style[side]), 0);
    });
  };
  const sizes: Size[] = [];
  for (const text of TEXTS) {
    await page.evaluate((size) => document.documentElement.style.setProperty("font-size", size), text);
    const edges = await page.evaluate(() => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const found = new Set<number>();
      const walk = (rules: CSSRuleList) => {
        for (const rule of rules) {
          const named = rule instanceof CSSContainerRule && /^links\b.*?(?:min-width:\s*|width\s*>=\s*)([\d.]+)(rem|px)/.exec(rule.conditionText);
          if (named) found.add(Number(named[1]) * (named[2] === "rem" ? rem : 1));
          if ("cssRules" in rule) walk(rule.cssRules as CSSRuleList);
        }
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules);
      return [...found];
    });
    for (const edge of edges) {
      if ((await room(320)) >= edge || (await room(1280)) < edge) continue;
      let [under, over] = [320, 1280];
      while (over - under > 1) {
        const middle = Math.floor((under + over) / 2);
        if ((await room(middle)) >= edge) over = middle;
        else under = middle;
      }
      sizes.push({ width: under, text }, { width: over, text });
    }
  }
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  if (before) await page.setViewportSize(before);
  return sizes;
}

// Each size in turn, with the faults found at each, as "<width> at <text>: <fault>".
export async function linksProblemsAtEverySize(page: Page, options?: { resting?: boolean; sizes?: readonly Size[] }): Promise<string[]> {
  const before = page.viewportSize();
  const found: string[] = [];
  for (const { width, text } of options?.sizes ?? LINKS_SIZES) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate((size) => document.documentElement.style.setProperty("font-size", size), text);
    for (const problem of await linksLayoutProblems(page, options)) found.push(`${width} at ${text}: ${problem}`);
  }
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  if (before) await page.setViewportSize(before);
  return found;
}

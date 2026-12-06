import type { Locator, Page } from "@playwright/test";
import { lowContrast, ringContrast, settled } from "./contrast";

// What every page must hold, whatever it shows: a hunt runs these on each page it opens, and a test may too.
// `pageChecks(page)` starts to listen before the page opens; `problems()` then looks at what is on the screen now,
// and gives one line for each thing a person would meet: "<check>: <what>". No line holds an address's query,
// where a link's code is.
export const CHECKS = [
  "page error",
  "server error",
  "sideways scroll",
  "overflow",
  "broken word",
  "covered control",
  "crowded control",
  "control past its box",
  "cut text in a field",
  "faint words",
  "faint focus ring",
  "broken image",
  "control with no name",
] as const;
export type Check = (typeof CHECKS)[number];
export type Problem = `${Check}: ${string}`;

// A ring needs 3 to 1 against what was there before it (#141).
const RING = 3;
const CONTROLS =
  'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"], [role="slider"], [role="combobox"], [role="textbox"]';

export function pageChecks(page: Page) {
  const heard: Problem[] = [];
  page.on("pageerror", (error) => heard.push(`page error: ${error.message.split("\n")[0]}`));
  page.on("response", (answer) => {
    if (answer.status() >= 500)
      heard.push(`server error: ${answer.status()} from ${answer.request().method()} ${new URL(answer.url()).pathname}`);
  });
  return {
    // `rings: false` leaves out the focus rings, the one slow check: two pictures of the screen for each control.
    async problems({ rings = true }: { rings?: boolean } = {}): Promise<Problem[]> {
      const found = [...heard, ...(await shapeProblems(page)), ...(await brokenImages(page)), ...(await faintWords(page))];
      const controls = await shownControls(page);
      for (const { name, what } of controls) if (!name) found.push(`control with no name: ${what}`);
      if (rings) found.push(...(await faintRings(controls)));
      return [...new Set(found)];
    },
  };
}

// The layout of the screen a test is on, for its main screens: the eight rules (sideways scroll, overflow, broken word,
// covered control, crowded control, control past its box, cut text in a field, faint words) at the setup the test runs,
// and the seven rules of shape again at each setup below, for what that setup adds.
// Gives one line for each fault, and nothing on a sound page: `expect(await layoutProblems(page)).toEqual([])`. Call it
// with the screen at rest: no menu open over the card. It leaves the page as it found it.
export async function layoutProblems(page: Page): Promise<string[]> {
  const here = await shapeProblems(page);
  const seen = new Set<string>(here.map(faultOf));
  const found: string[] = [...here, ...(await faintWords(page))];
  for (const [setup, change] of Object.entries(SETUPS)) {
    const undo = await change(page);
    if (!undo) continue;
    await settled(page);
    // A fault is said once: at the test's own setup, or else at the first setup that has it.
    const fresh = (await shapeProblems(page)).filter((problem) => !seen.has(faultOf(problem)));
    for (const problem of fresh) seen.add(faultOf(problem));
    found.push(...fresh.map((problem) => `${setup}: ${problem}`));
    await undo();
    await settled(page);
  }
  return found;
}

// A setup changes the page and gives back how to undo it, or nothing when the page has it already.
const NARROWEST = 320;
export const LARGE_TEXT = "with text at 200%";
type Setup = (page: Page) => Promise<(() => Promise<void>) | null>;
const narrowest: Setup = async (page) => {
  const size = page.viewportSize();
  if (!size || size.width <= NARROWEST) return null;
  await page.setViewportSize({ width: NARROWEST, height: size.height });
  return () => page.setViewportSize(size);
};
// As a browser's own text size does it: the root's size, which every size given in `rem` or `em` follows.
const largeText: Setup = async (page) => {
  const before = await page.evaluate(() => {
    const was = document.documentElement.getAttribute("style");
    document.documentElement.style.fontSize = "200%";
    return was;
  });
  return () =>
    page.evaluate((was) => {
      document.documentElement.setAttribute("style", was ?? "");
      if (was === null) document.documentElement.removeAttribute("style");
    }, before);
};
// Both at once: the least room in `rem` a page can have. A row that fits each setup alone can still run past this one.
const both: Setup = async (page) => {
  const narrow = await narrowest(page);
  const large = await largeText(page);
  return async () => {
    await large?.();
    await narrow?.();
  };
};
const SETUPS: Record<string, Setup> = {
  [`at ${NARROWEST} px wide`]: narrowest,
  [LARGE_TEXT]: largeText,
  [`${LARGE_TEXT} at ${NARROWEST} px wide`]: both,
};

async function shapeProblems(page: Page): Promise<Problem[]> {
  return [
    ...(await sidewaysScroll(page)),
    ...(await overflow(page)),
    ...(await brokenWords(page)),
    ...(await coveredControls(page)),
    ...(await crowdedControls(page)),
    ...(await controlsPastTheirBox(page)),
    ...(await cutFieldText(page)),
  ];
}

async function faintWords(page: Page): Promise<Problem[]> {
  return (await lowContrast(page)).map((line): Problem => `faint words: ${line}`);
}

// Words that run past their own box: sideways, cut off by it or out over what is beside it; down, cut off by a box that
// clips them (a box that scrolls shows them all, and one that lets them out below is not measured down). A box's words
// are its own text and the text of each inline box in it. Down, it measures each line of words in the box, each field in
// it, and each box in it with words that the style adds, not the ink: a letter's tail cut by a pixel is not seen, and a
// shape with no words that the box clips is no cut. What a box in it clips or scrolls down counts down to that box's own
// bottom, as far as it shows it. Words in the bottom padding are not cut off. A box a person types in scrolls its words
// by design, a list's text is not measured by the browser, and words for a screen reader only sit in a box of 1 px on
// purpose: all three are left out as boxes. A box that ends its words in "…" cuts them sideways on purpose.
async function overflow(page: Page): Promise<Problem[]> {
  const over = await page.evaluate(() => {
    const nameOf = (el: Element) =>
      el.id
        ? `#${el.id}`
        : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
    const shown = (el: Element) => getComputedStyle(el).visibility === "visible";
    // The text in a box, and in each box in it that `into` lets the search go into.
    const textIn = (box: Element, into: (el: Element) => boolean) => {
      const found: Text[] = [];
      const walk = (at: Element) => {
        for (const node of at.childNodes) {
          if (node instanceof Text && node.textContent?.trim() && shown(at)) found.push(node);
          else if (node instanceof Element && !node.matches("svg, script, style") && into(node)) walk(node);
        }
      };
      walk(box);
      return found;
    };
    const inline = (el: Element) => ["inline", "contents"].includes(getComputedStyle(el).display);
    const every = () => true;
    const added = (el: Element) =>
      ["::before", "::after"].some((part) => !/^(none|normal|"\s*")$/.test(getComputedStyle(el, part).content));
    return [...document.body.querySelectorAll("*")]
      .filter((el) => !el.matches("input, textarea, select, svg *") && el.clientWidth > 1 && el.clientHeight > 1 && shown(el))
      .filter((el) => textIn(el, inline).length)
      .map((el) => {
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        const lines = (nodes: Text[]) =>
          nodes.flatMap((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return [...range.getClientRects()].map((rect) => ({ rect, node }));
          });
        // The box's own text by how far the box scrolls; the words of an inline box in it by their lines.
        const own = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
        const right = box.left + el.clientLeft + el.clientWidth - Number.parseFloat(style.paddingRight);
        // A box that ends its cut words in "…" says that they go on: a cut by design, sideways (a long name on one line).
        const dots = style.textOverflow === "ellipsis" && ["hidden", "clip"].includes(style.overflowX);
        const across = dots
          ? 0
          : Math.max(
              own ? el.scrollWidth - el.clientWidth : 0,
              ...lines(textIn(el, inline)).map(({ rect }) => Math.floor(rect.right - right)),
            );
        if (!["hidden", "clip"].includes(style.overflowY)) return { what: nameOf(el), past: across };
        const bottom = box.top + el.clientTop + el.clientHeight;
        // Where each thing with words ends, and the box it is in. A line height below the font's own height lets the
        // font's box stand out of its line, above and below, by design: that much past the bottom is no cut. A field
        // ends at its border, and words that the style adds at the end of what their box holds (an inline box: its last line).
        const ends = [
          ...lines(textIn(el, every)).map(({ rect, node }) => {
            const line = Number.parseFloat(getComputedStyle(node.parentElement as Element).lineHeight);
            return { end: rect.bottom - (Math.max(0, (rect.height - line) / 2) || 0), from: node.parentElement };
          }),
          ...[...el.querySelectorAll('input:not([type="hidden"]), select, textarea')]
            .filter((field) => shown(field) && field.getBoundingClientRect().height > 1)
            .map((field) => ({ end: field.getBoundingClientRect().bottom, from: field.parentElement })),
          ...[el, ...el.querySelectorAll("*")]
            .filter((at) => shown(at) && added(at))
            .map((at) => {
              const rects = at.getClientRects();
              const last = rects[rects.length - 1];
              const line = Number.parseFloat(getComputedStyle(at).lineHeight);
              return {
                end:
                  inline(at) && last
                    ? last.bottom - (Math.max(0, (last.height - line) / 2) || 0)
                    : at.getBoundingClientRect().top +
                      at.clientTop +
                      at.scrollHeight -
                      Number.parseFloat(getComputedStyle(at).paddingBottom),
                from: at,
              };
            }),
        ];
        // A box between that clips or scrolls its words down shows them down to its own bottom at most. `overflow` does
        // nothing on an inline box, though the style still gives it.
        const down = ends.map(({ end, from }) => {
          for (let at = from; at && at !== el; at = at.parentElement)
            if (getComputedStyle(at).overflowY !== "visible" && !inline(at))
              end = Math.min(end, at.getBoundingClientRect().top + at.clientTop + at.clientHeight);
          return Math.floor(end - bottom);
        });
        return { what: nameOf(el), past: Math.max(across, ...down) };
      })
      .filter(({ past }) => past > 1);
  });
  return over.map(({ what, past }): Problem => `overflow: ${what} runs ${past} px past its box`);
}

// A word split over two lines. A word may wrap at its own hyphen or dash. Only a word wider than the widest line it could
// have may wrap anywhere: it cannot fit. That line is its dialog's or card's content box (or else the screen), less the
// padding and border of each box between: what the word's own box would be if each box were as wide as it can be. Its
// own line counts where that is wider. A narrow box is no excuse, for the box can grow, or its row can wrap. An address
// (a link, or an email) may wrap anywhere once it is wider than its line, the content box of the block it is in. Each
// line is measured with every padding as it is with text at its normal size: a gutter that grows with large text takes
// the words' room, and is no excuse. A short word (10 letters or digits at most, as most words are) is never excused:
// the page can always make room for it, with less room between its letters or a smaller size ("SEND THE INVITATIO / N",
// 2026-11-26).
async function brokenWords(page: Page): Promise<Problem[]> {
  const broken = await page.evaluate(() => {
    const nameOf = (el: Element) =>
      el.id
        ? `#${el.id}`
        : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
    const contentOf = (box: Element) => {
      const style = getComputedStyle(box);
      return box.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    };
    const blockOf = (el: Element) => {
      let block: Element = el;
      while (block.parentElement && getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
      return block;
    };
    const roomOf = (el: Element) => {
      const frame = el.closest("dialog, .card") ?? document.documentElement;
      let room = contentOf(frame);
      for (let box = blockOf(el); box !== frame && box.parentElement; box = box.parentElement) {
        const style = getComputedStyle(box);
        for (const side of ["padding-left", "padding-right", "border-left-width", "border-right-width"])
          room -= Number.parseFloat(style.getPropertyValue(side));
      }
      return Math.max(contentOf(blockOf(el)), room);
    };
    const split: { el: Element; word: string; width: number }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (
        !el ||
        el.closest("svg, script, style") ||
        el.getBoundingClientRect().width <= 1 ||
        el.getBoundingClientRect().height <= 1 ||
        getComputedStyle(el).visibility !== "visible"
      )
        continue;
      for (const word of (node.textContent ?? "").matchAll(/\S{2,}/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
        const size = Number.parseFloat(getComputedStyle(el).fontSize);
        if (new Set(rects.map((rect) => Math.round(rect.top / (size / 2)))).size < 2) continue;
        // Where the word goes to the next line: the first letter whose line is not the first letter's.
        const top = (at: number) => {
          range.setStart(node, word.index + at);
          range.setEnd(node, word.index + at + 1);
          return range.getBoundingClientRect().top;
        };
        let at = 1;
        while (at < word[0].length && Math.abs(top(at) - top(0)) < size / 2) at++;
        if (!/[-­‐–—]/.test(word[0][at - 1])) split.push({ el, word: word[0], width: rects.reduce((sum, rect) => sum + rect.width, 0) });
      }
    }
    if (!split.length) return [];
    // Each box around a split word gets its padding at normal text size, with nothing set moving, while the rooms are
    // measured; then each gets its own back.
    const boxes = new Set<HTMLElement>();
    for (const { el } of split)
      for (let box: Element | null = blockOf(el); box; box = box.parentElement) if (box instanceof HTMLElement) boxes.add(box);
    const owns = [...boxes].map((box) => ({ box, own: box.getAttribute("style") }));
    const still = document.createElement("style");
    still.textContent = "*, *::before, *::after { transition: none !important }";
    document.head.append(still);
    const root = document.documentElement;
    try {
      const large = root.style.fontSize;
      root.style.fontSize = "";
      const pins = [...boxes].flatMap((box) =>
        ["padding-left", "padding-right"].map((side) => ({ box, side, normal: getComputedStyle(box).getPropertyValue(side) })),
      );
      root.style.fontSize = large;
      for (const { box, side, normal } of pins) box.style.setProperty(side, normal, "important");
      const address = (word: string) => /:\/\/|\w@\w/.test(word);
      const short = (word: string) => !address(word) && word.replace(/[^\p{L}\p{N}]/gu, "").length <= 10;
      return split
        .filter(({ el, word, width }) => short(word) || width <= (address(word) ? contentOf(blockOf(el)) : roomOf(el)) + 1)
        .map(({ el, word }) => `"${word}" in ${nameOf(el)}`);
    } finally {
      // A style the script changed is written back to its attribute late, as "", unless the attribute is written first.
      for (const { box, own } of owns) {
        box.setAttribute("style", own ?? "");
        if (own === null) box.removeAttribute("style");
      }
      // The browser takes the paddings back before the transitions come back, so that nothing moves.
      getComputedStyle(root).fontSize;
      still.remove();
    }
  });
  return [...new Set(broken)].map((what): Problem => `broken word: ${what}`);
}

// What a person may need to read or press: a label, a field, a button, a link. Each is scrolled to the middle of the
// screen, as far as the page lets it go, and at five points the topmost thing drawn there must be the control itself, its
// label, or what is inside it. A box that draws nothing (no colour, picture, border, or words) is looked through.
// Drawn art counts though it takes no tap: a label under it cannot be read. It does not count where it is see-through
// (under half strength): the corner art is that where the card is over it (scene.ts, stepAside). The crosser and the
// falling leaves do not count: they pass a spot in a moment, and a tap goes through them.
const PASSING = ".strutter, .flight-mascot, .leaf";
async function coveredControls(page: Page): Promise<Problem[]> {
  const covered = await page.evaluate(
    ({ controls, passing }) => {
      const nameOf = (el: Element) =>
        el.id
          ? `#${el.id}`
          : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
      const strength = (el: Element) => {
        let all = 1;
        for (let at: Element | null = el; at; at = at.parentElement) all *= Number(getComputedStyle(at).opacity);
        return all;
      };
      const draws = (el: Element) => {
        if (el.matches("img, svg, svg *, canvas, video, iframe, input, textarea, select, button")) return true;
        const style = getComputedStyle(el);
        if (style.backgroundImage !== "none" || !/rgba\(.*, 0\)|transparent/.test(style.backgroundColor)) return true;
        if (["top", "right", "bottom", "left"].some((side) => Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0))
          return true;
        return [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
      };
      const modal = document.querySelector("dialog:modal");
      const shown = [...document.querySelectorAll(controls)].filter((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.width >= 4 &&
          box.height >= 4 &&
          getComputedStyle(el).visibility === "visible" &&
          strength(el) >= 0.5 &&
          !el.closest("[inert], [aria-hidden='true']") &&
          (!modal || modal.contains(el))
        );
      });
      // Every box that scrolls, down or sideways, and the window, go back to where they were.
      const scrolled = [document.scrollingElement, ...document.querySelectorAll("*")]
        .filter(
          (el): el is Element =>
            !!el && (el.scrollTop !== 0 || el.scrollLeft !== 0 || el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth),
        )
        .map((el) => ({ el, top: el.scrollTop, left: el.scrollLeft }));
      const reach = document.createElement("style");
      reach.textContent = "* { pointer-events: auto !important } html { scroll-behavior: auto !important }";
      document.head.append(reach);
      const found: string[] = [];
      for (const el of shown) {
        el.scrollIntoView({ block: "center", inline: "center" });
        const box = el.getBoundingClientRect();
        const own = (hit: Element) =>
          hit === el ||
          el.contains(hit) ||
          hit.contains(el) ||
          (el instanceof HTMLLabelElement && !!el.control && (hit === el.control || el.control.contains(hit))) ||
          ("labels" in el && [...((el as HTMLInputElement).labels ?? [])].some((label) => label.contains(hit)));
        for (const [x, y] of [
          [0.5, 0.5],
          [0.2, 0.2],
          [0.8, 0.2],
          [0.2, 0.8],
          [0.8, 0.8],
        ]) {
          const [px, py] = [box.left + box.width * x, box.top + box.height * y];
          if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) continue;
          const over = document
            .elementsFromPoint(px, py)
            .find((hit) => own(hit) || (draws(hit) && strength(hit) >= 0.5 && !hit.closest(passing)));
          if (over && !own(over)) {
            const top = over.closest("svg") ?? over;
            found.push(`${nameOf(el)}, under ${nameOf(top)}`);
            break;
          }
        }
      }
      reach.remove();
      for (const { el, top, left } of scrolled) el.scrollTo({ top, left, behavior: "instant" });
      return found;
    },
    { controls: `label, ${CONTROLS}`, passing: PASSING },
  );
  return [...new Set(covered)].map((what): Problem => `covered control: ${what}`);
}

// A control drawn as a box (a border or a fill) has clear space around it: its edge never touches, and never comes
// within GAP px of, the edge of another drawn box that is not around it and not in it (a row, a card, a field, another
// control, a divider). Both are measured as drawn, border included. A box drawn behind the whole control, out of the
// page's flow (absolute or fixed), is a band it sits on: around it, though not its parent. A box in the flow that holds
// the whole control is drawn over by it, and crowded at 0 px. Two boxes are measured only when the same box keeps them
// put on the screen (a modal dialog is fixed, the Practice bar is sticky), or none does: where a box that stays put meets
// one that scrolls changes with each scroll, and the covered-control rule sees what it hides. Left out: the passing art,
// what is see-through (under half strength), and what is out of reach (inert, hidden, behind a modal dialog). A control's
// own label is part of it. The faults this rule was made for touch (0 to 1 px: Edit on the first row of Replies,
// 2026-11-29); the tightest gaps drawn on purpose are 4 px (the host's panel buttons) and more: 3 px is between them.
const GAP = 3;
// A fault is the pair of boxes, or the field: the sizes in its line change with the setup (1 px at its own size, 2 px at
// 200%).
const faultOf = (problem: string) =>
  problem
    .replace(/^((?:crowded control|control past its box): .+?), \d+ px (from|past) /, "$1 $2 ")
    .replace(/^(cut text in a field: .+?): \d+ px (across|down) in \d+ px$/, "$1");
async function crowdedControls(page: Page): Promise<Problem[]> {
  const crowded = await page.evaluate(
    ({ controls, passing, gap }) => {
      const nameOf = (el: Element) =>
        el.id
          ? `#${el.id}`
          : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
      const strength = (el: Element) => {
        let all = 1;
        for (let at: Element | null = el; at; at = at.parentElement) all *= Number(getComputedStyle(at).opacity);
        return all;
      };
      const clear = (colour: string) => /^rgba\(.*, 0\)$|\/ 0\)$|transparent/.test(colour);
      const drawn = (el: Element) => {
        const style = getComputedStyle(el);
        if (style.backgroundImage !== "none" || !clear(style.backgroundColor)) return true;
        return ["top", "right", "bottom", "left"].some(
          (side) =>
            Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
            style.getPropertyValue(`border-${side}-style`) !== "none" &&
            !clear(style.getPropertyValue(`border-${side}-color`)),
        );
      };
      const position = (el: Element) => getComputedStyle(el).position;
      const keptPutBy = (el: Element) => {
        for (let at: Element | null = el; at; at = at.parentElement) if (["fixed", "sticky"].includes(position(at))) return at;
        return null;
      };
      const modal = document.querySelector("dialog:modal");
      // A control is a box of 4 px or more; a divider of 1 px is drawn too.
      const reachable = (el: Element, least: number) => {
        const box = el.getBoundingClientRect();
        return (
          box.width >= least &&
          box.height >= least &&
          getComputedStyle(el).visibility === "visible" &&
          strength(el) >= 0.5 &&
          !el.closest(`[inert], ${passing}`) &&
          (!modal || modal.contains(el))
        );
      };
      const boxes = [...document.body.querySelectorAll("*")]
        .filter((el) => !el.matches("svg *") && drawn(el) && reachable(el, 1))
        .map((el) => ({ other: el, keeper: keptPutBy(el) }));
      const said = new Set<Element>();
      const found: string[] = [];
      for (const el of [...document.querySelectorAll(controls)].filter((one) => drawn(one) && reachable(one, 4))) {
        said.add(el);
        const a = el.getBoundingClientRect();
        const keeper = keptPutBy(el);
        const labels = "labels" in el ? [...((el as HTMLInputElement).labels ?? [])] : [];
        for (const { other, keeper: its } of boxes) {
          // Two controls side by side are one fault, said once.
          if (
            its !== keeper ||
            said.has(other) ||
            other.contains(el) ||
            el.contains(other) ||
            labels.some((label) => label.contains(other))
          )
            continue;
          const b = other.getBoundingClientRect();
          const behind = b.left <= a.left && b.top <= a.top && b.right >= a.right && b.bottom >= a.bottom;
          if (behind && ["absolute", "fixed"].includes(position(other))) continue;
          const across = Math.max(b.left - a.right, a.left - b.right);
          const down = Math.max(b.top - a.bottom, a.top - b.bottom);
          const apart = across > 0 && down > 0 ? Math.hypot(across, down) : Math.max(across, down);
          if (apart < gap) found.push(`${nameOf(el)}, ${Math.max(0, Math.round(apart))} px from ${nameOf(other)}`);
        }
      }
      return found;
    },
    { controls: CONTROLS, passing: PASSING, gap: GAP },
  );
  return [...new Set(crowded)].map((what): Problem => `crowded control: ${what}`);
}

// A control stays inside the boxes it is drawn in: its edge never runs past the inner edge of a box around it that is
// drawn (a border or a fill: a card, a row, a dialog) or that clips what it holds, out to the page. Not the screen's
// edge: the sideways-scroll rule sees that, unless the page clips it. A box that scrolls one way lets a control past its
// edges that way on purpose, for the scroll brings it in; so do the boxes around it. A control that is placed (absolute
// or fixed) is where it was put, on purpose: it is not measured, and nor is a box outside a placed box (a menu that hangs
// below its card). Neither the overflow rule nor the crowded-control rule sees this fault: the words of the control fit
// the control, and a box around a control is never crowded by it. The fault this rule was made for: "No" beside "Yes"
// ran 16 px past the guest's card at 320 px with text at 200% (2026-11-29). Left out as the other rules leave them out:
// the passing art, what is see-through, and what is out of reach. A box drawn only by a shadow or an outline is looked
// through: no box of the app is drawn that way. More than 1 px past is a fault.
async function controlsPastTheirBox(page: Page): Promise<Problem[]> {
  const past = await page.evaluate(
    ({ controls, passing }) => {
      const nameOf = (el: Element) =>
        el.id
          ? `#${el.id}`
          : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
      // A label has no name of its own but its words: two labels past one box are two faults.
      const labelOf = (el: Element) =>
        el.id || el.tagName !== "LABEL" ? nameOf(el) : `${nameOf(el)} "${(el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40)}"`;
      const strength = (el: Element) => {
        let all = 1;
        for (let at: Element | null = el; at; at = at.parentElement) all *= Number(getComputedStyle(at).opacity);
        return all;
      };
      const clear = (colour: string) => /^rgba\(.*, 0\)$|\/ 0\)$|transparent/.test(colour);
      const drawn = (style: CSSStyleDeclaration) =>
        style.backgroundImage !== "none" ||
        !clear(style.backgroundColor) ||
        ["top", "right", "bottom", "left"].some(
          (side) =>
            Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
            style.getPropertyValue(`border-${side}-style`) !== "none" &&
            !clear(style.getPropertyValue(`border-${side}-color`)),
        );
      const scrolls = (way: string) => ["auto", "scroll"].includes(way);
      const placed = (el: Element) => ["absolute", "fixed"].includes(getComputedStyle(el).position);
      const modal = document.querySelector("dialog:modal");
      const found: string[] = [];
      for (const el of document.querySelectorAll(controls)) {
        const a = el.getBoundingClientRect();
        if (
          a.width < 4 ||
          a.height < 4 ||
          getComputedStyle(el).visibility !== "visible" ||
          strength(el) < 0.5 ||
          el.closest(`[inert], ${passing}`) ||
          (modal && !modal.contains(el))
        )
          continue;
        let [across, down] = [true, true];
        for (let at: Element = el; !placed(at) && (across || down); ) {
          const box = at.parentElement;
          if (!box || box === document.body) break;
          at = box;
          const style = getComputedStyle(box);
          if (["inline", "contents"].includes(style.display)) continue;
          if (!drawn(style) && style.overflowX === "visible" && style.overflowY === "visible") continue;
          across &&= !scrolls(style.overflowX);
          down &&= !scrolls(style.overflowY);
          const b = box.getBoundingClientRect();
          const [left, top] = [b.left + box.clientLeft, b.top + box.clientTop];
          const most = Math.max(
            across ? Math.max(left - a.left, a.right - (left + box.clientWidth)) : 0,
            down ? Math.max(top - a.top, a.bottom - (top + box.clientHeight)) : 0,
          );
          if (most > 1) {
            found.push(`${labelOf(el)}, ${Math.round(most)} px past ${nameOf(box)}`);
            break;
          }
        }
      }
      return found;
    },
    { controls: `label, ${CONTROLS}`, passing: PASSING },
  );
  return [...new Set(past)].map((what): Problem => `control past its box: ${what}`);
}

// The words a field shows before a person types fit its box: the example (placeholder) of an empty field, and the words
// of a field that nobody types in (read-only). Nobody can scroll an example, and a read-only field's words are there to be
// read. Words a person types scroll by design, so the value of a field a person types in is not measured. A one-line
// field's words go across its content box; a text area's wrap, and go down it. An example has no box of its own to
// measure, so a hidden copy of its words, in the field's own font (the `::placeholder` style's, where the engine gives
// one), is measured instead: a copy takes its spacing and its case from the style, as the field does, and wraps as the
// text area does; a canvas does neither. Left out: what is hidden, inert, or behind a modal dialog. The line names the field and the
// sizes, not its words: a read-only field can hold a link, and a link holds its code.
async function cutFieldText(page: Page): Promise<Problem[]> {
  const cut = await page.evaluate(() => {
    const nameOf = (el: Element) =>
      el.id
        ? `#${el.id}`
        : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
    const FONT = [
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "font-stretch",
      "font-variant",
      "font-feature-settings",
      "font-variation-settings",
      "font-kerning",
      "letter-spacing",
      "word-spacing",
      "text-transform",
      "line-height",
      "tab-size",
    ];
    const ONE_LINE = ["", "text", "search", "email", "tel", "url", "number"];
    const modal = document.querySelector("dialog:modal");
    const fields = [...document.querySelectorAll("input, textarea")].filter(
      (el): el is HTMLInputElement | HTMLTextAreaElement =>
        (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ONE_LINE.includes(el.getAttribute("type") ?? ""))) &&
        el.clientWidth > 1 &&
        el.clientHeight > 1 &&
        getComputedStyle(el).visibility === "visible" &&
        !el.closest("[inert]") &&
        (!modal || modal.contains(el)),
    );
    const found: string[] = [];
    for (const field of fields) {
      const example = !field.value && field.placeholder;
      const words = example ? field.placeholder : field.readOnly ? field.value : "";
      if (!words.trim()) continue;
      const style = getComputedStyle(field);
      const own = example ? getComputedStyle(field, "::placeholder") : style;
      const font = own.fontSize ? own : style;
      const area = field instanceof HTMLTextAreaElement;
      const across = field.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      const down = field.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
      const copy = document.createElement("cut-text-copy");
      copy.style.setProperty("all", "initial");
      for (const name of FONT) copy.style.setProperty(name, font.getPropertyValue(name));
      copy.style.setProperty("position", "absolute");
      copy.style.setProperty("visibility", "hidden");
      copy.style.setProperty("display", area ? "block" : "inline-block");
      copy.style.setProperty("white-space", area ? style.whiteSpace : "pre");
      if (area) {
        copy.style.setProperty("width", `${across}px`);
        copy.style.setProperty("overflow-wrap", style.overflowWrap);
        copy.style.setProperty("word-break", style.wordBreak);
      }
      copy.textContent = words;
      document.body.append(copy);
      const box = copy.getBoundingClientRect();
      copy.remove();
      const [needs, has] = area ? [box.height, down] : [box.width, across];
      if (needs > has + 1)
        found.push(
          `${nameOf(field)} cuts its ${example ? "example" : "words"}: ${Math.ceil(needs)} px ${area ? "down" : "across"} in ${Math.floor(has)} px`,
        );
    }
    return found;
  });
  return [...new Set(cut)].map((what): Problem => `cut text in a field: ${what}`);
}

async function sidewaysScroll(page: Page): Promise<Problem[]> {
  const wide = await page.evaluate(() => {
    const clipped = [document.documentElement, document.body].some((el) => ["hidden", "clip"].includes(getComputedStyle(el).overflowX));
    const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (clipped || over <= 1) return null;
    const nameOf = (el: Element) =>
      el.id
        ? `#${el.id}`
        : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
    const out = [...document.body.querySelectorAll("*")]
      .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
      .filter((el) => !el.parentElement || el.parentElement.getBoundingClientRect().right <= innerWidth + 1)
      .slice(0, 3)
      .map(nameOf);
    return { over, out };
  });
  if (!wide) return [];
  return [`sideways scroll: the page is ${wide.over} px wider than the screen${wide.out.length ? ` (${wide.out.join(", ")})` : ""}`];
}

async function brokenImages(page: Page): Promise<Problem[]> {
  const broken = await page.evaluate(() =>
    [...document.images]
      .filter((image) => image.getClientRects().length && image.complete && image.naturalWidth === 0 && image.getAttribute("src"))
      .map((image) => image.alt || new URL(image.currentSrc || image.src, location.href).pathname),
  );
  return broken.map((what): Problem => `broken image: ${what} did not load`);
}

type Shown = { control: Locator; drawnOn: Locator; name: string; what: string };

// Each control a person can see, with the name a screen reader says for it, as Playwright's own roles read it.
async function shownControls(page: Page): Promise<Shown[]> {
  const found = await page.evaluate((selector) => {
    const nameOf = (el: Element) =>
      el.id
        ? `#${el.id}`
        : `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""}`;
    return [...document.querySelectorAll(selector)].map((el, index) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const shown =
        box.width > 0 &&
        box.height > 0 &&
        style.visibility !== "hidden" &&
        !(el as HTMLInputElement).disabled &&
        !el.closest("[inert], [aria-hidden='true']");
      // A box hidden behind its label (a radio drawn as a button) shows its ring on the label.
      const tiny = box.width < 4 || box.height < 4 || Number(style.opacity) === 0;
      const label = tiny && "labels" in el ? ((el as HTMLInputElement).labels?.[0] ?? null) : null;
      return { index, shown, onLabel: label ? [...document.querySelectorAll("label")].indexOf(label) : -1, what: nameOf(el) };
    });
  }, CONTROLS);
  const all = page.locator(CONTROLS);
  const shown: Shown[] = [];
  for (const { index, shown: visible, onLabel, what } of found) {
    if (!visible) continue;
    const control = all.nth(index);
    const first = (await control.ariaSnapshot().catch(() => "")).split("\n")[0];
    if (!first) continue;
    // A name with ": " in it makes the whole line a quoted YAML string: - 'button "Christmas: Santa''s sleigh"'. A name
    // that differs from the words inside has those words after it: - 'button "Look: Wedding"': Wedding.
    const quoted = first.match(/^- '(.*)'(?:: .*)?$/);
    const read = quoted ? `- ${quoted[1].replaceAll("''", "'")}` : first;
    const name = read.match(/^- [\w-]+ "(.*?)"/)?.[1] ?? read.match(/^- [\w-]+ \/(.*?)\//)?.[1] ?? "";
    shown.push({ control, drawnOn: onLabel >= 0 ? page.locator("label").nth(onLabel) : control, name, what: name ? `"${name}"` : what });
  }
  return shown;
}

async function faintRings(controls: Shown[]): Promise<Problem[]> {
  const faint: Problem[] = [];
  for (const { control, drawnOn, what } of controls) {
    const ring = await ringContrast(control, drawnOn).catch(() => null);
    if (!ring) continue;
    // Every control wears the page's own ring, not the browser's (`outline-style: auto`). A box drawn as its label has
    // its ring on the label.
    if (drawnOn === control && (await control.evaluate((el) => getComputedStyle(el).outlineStyle === "auto")))
      faint.push(`faint focus ring: ${what} shows the browser's own ring`);
    else if (!ring.shown || !ring.changed) faint.push(`faint focus ring: ${what} shows no ring`);
    else if (ring.median < RING) faint.push(`faint focus ring: ${ring.median.toFixed(2)}  ${what}`);
  }
  return faint;
}

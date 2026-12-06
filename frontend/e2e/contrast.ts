import type { Locator, Page } from "@playwright/test";

// Every piece of text on the page, measured against what is really drawn behind it: an element's own text, the typed
// words or the example in a box, and the look button's icon. Two pictures of each screenful, with the words and
// without them: the pixels that differ are the words' own, and each is measured against the same pixel without the
// words. A box drawn under the words by another element, a picture, or a gradient counts as it shows. Gives each one
// below its need, as "ratio  what", with its worst pixel's ratio. Large text (24 px, or 18.66 px and bold) needs 3 to
// 1, other text 4.5 to 1. Left out, as the rule leaves them out: a control that is switched off and its label, words
// for a screen reader only (a box of 1 px), and what the page hides from a screen reader as decoration
// (`aria-hidden`). While a modal dialog is open, only the text in it. A shadow behind the words does not count. Words
// in a box that scrolls or clips by itself (a line cut with "…") are measured as far as the box shows them. Text counts at the screenful that shows
// it best, of those that show it whole: a person scrolls words out from under the see-through corner art. Text that no
// screenful shows whole counts at its worst part. Text that a screenful shows whole but that changes none of its pixels
// counts as 1 to 1, unless a clip-path cuts them all away: then they are for a screen reader only. Words drawn with an
// outline of 1 px or more count at the better of their fill and their outline, for either one draws the letters; a
// thinner outline does not. Words drawn with a gradient (a layer with `background-clip: text`) are measured against a
// third picture, with the gradient over its whole box: the colour each pixel of a letter would have where it is drawn
// whole, under the words' own fill, which paints on top of it. The pictures hold every animation at rest.
export async function lowContrast(page: Page): Promise<string[]> {
  await settled(page);
  const start = await page.evaluate(() => {
    type Item = { el: Element; paints: string[]; drawn: boolean; clipped: boolean; need: number; name: string; parts: () => DOMRect[]; whole: number; cut: number };
    const visible = (el: Element) => {
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1 || getComputedStyle(el).visibility !== "visible") return false;
      for (let at: Element | null = el; at; at = at.parentElement) if (Number(getComputedStyle(at).opacity) === 0) return false;
      return true;
    };
    const modal = document.querySelector("dialog:modal");
    const nameOf = (el: Element) => (el.id ? `#${el.id}` : (typeof el.className === "string" && el.className) || el.tagName.toLowerCase());
    const need = (style: CSSStyleDeclaration) => {
      const size = Number.parseFloat(style.fontSize);
      return size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    };
    const inside = (el: Element) => () => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const side = (name: string) => Number.parseFloat(style.getPropertyValue(`border-${name}-width`)) + Number.parseFloat(style.getPropertyValue(`padding-${name}`));
      return [new DOMRect(box.x + side("left"), box.y + side("top"), box.width - side("left") - side("right"), box.height - side("top") - side("bottom"))];
    };
    // What draws the words: the colours of their fill and of their outline, and the box whose gradient is clipped to them.
    const paintsOf = (style: CSSStyleDeclaration) => [
      style.getPropertyValue("-webkit-text-fill-color") || style.color,
      ...(Number.parseFloat(style.getPropertyValue("-webkit-text-stroke-width")) >= 1 ? [style.getPropertyValue("-webkit-text-stroke-color")] : []),
    ];
    // A background's layers, or their clips: a list split at the commas outside brackets.
    const listOf = (value: string) => {
      const parts: string[] = [];
      let [depth, from] = [0, 0];
      for (let at = 0; at < value.length; at++) {
        if (value[at] === "(") depth++;
        else if (value[at] === ")") depth--;
        else if (value[at] === "," && !depth) {
          parts.push(value.slice(from, at).trim());
          from = at + 1;
        }
      }
      return [...parts, value.slice(from).trim()];
    };
    const textClips = (style: CSSStyleDeclaration) =>
      [style.backgroundClip, style.getPropertyValue("-webkit-background-clip")].map(listOf).find((clips) => clips.includes("text"));
    const above = (el: Element, holds: (style: CSSStyleDeclaration) => boolean) => {
      for (let at: Element | null = el; at; at = at.parentElement) if (holds(getComputedStyle(at))) return at;
      return null;
    };
    const items: Item[] = [];
    // For each box whose gradient draws words, its background without the layers clipped to them: what is behind the words.
    const behind: string[] = [];
    const add = (el: Element, paints: string[], need: number, name: string, parts: () => DOMRect[]) => {
      const drawer = above(el, (style) => !!textClips(style));
      if (drawer && !drawer.hasAttribute("data-draws-words")) {
        const style = getComputedStyle(drawer);
        const clips = textClips(style) as string[];
        const images = listOf(style.backgroundImage);
        const clipOf = (layer: number) => clips[layer % clips.length];
        const kept = images.map((image, layer) => (clipOf(layer) === "text" ? "none" : image)).join(", ");
        drawer.setAttribute("data-draws-words", String(behind.length));
        behind.push(
          `[data-draws-words="${behind.length}"] { background-image: ${kept} !important${clipOf(images.length - 1) === "text" ? "; background-color: transparent !important" : ""} }`,
        );
      }
      const clipped = !!above(el, (style) => style.clipPath !== "none");
      items.push({ el, paints, drawn: !!drawer, clipped, need, name, parts, whole: 0, cut: 21 });
    };
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("svg, [aria-hidden='true'], [inert], :disabled, label:has(:disabled)") || (modal && !modal.contains(el)) || !visible(el)) continue;
      const style = getComputedStyle(el);
      const words = [...el.childNodes].filter((node) => node.nodeType === 3 && node.textContent?.trim());
      // A box that clips its own words (a line cut with "…") shows them inside it: they are whole there.
      const own = style.overflowX !== "visible" || style.overflowY !== "visible";
      if (words.length)
        add(el, paintsOf(style), need(style), nameOf(el), () => {
          const box = el.getBoundingClientRect();
          return words.flatMap((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            const rects = [...range.getClientRects()];
            if (!own) return rects;
            return rects
              .map((rect) => {
                const [left, top] = [Math.max(rect.left, box.left), Math.max(rect.top, box.top)];
                return new DOMRect(left, top, Math.min(rect.right, box.right) - left, Math.min(rect.bottom, box.bottom) - top);
              })
              .filter((rect) => rect.width > 0 && rect.height > 0);
          });
        });
      const box = el.matches("textarea, input:not([type=checkbox]):not([type=radio]):not([type=hidden])") ? (el as HTMLInputElement) : null;
      if (box?.value) add(el, paintsOf(style), need(style), nameOf(el), inside(el));
      else if (box?.placeholder) add(el, [getComputedStyle(el, "::placeholder").color], need(style), `${nameOf(el)} (the example in the box)`, inside(el));
      const icon = el.matches(".look-button") ? el.querySelector("svg") : null;
      if (icon) add(el, [style.color], 3, "the look button's icon", () => [icon.getBoundingClientRect()]);
    }
    (window as unknown as { __words: Item[] }).__words = items;
    const drawn = items.some((item) => item.drawn);
    // Nothing moves between the two pictures, and the page scrolls at once.
    const still = document.createElement("style");
    still.id = "still-for-contrast";
    still.textContent = "*, *::before, *::after { transition: none !important } html { scroll-behavior: auto !important }";
    document.head.append(still);
    return { x: scrollX, y: scrollY, height: document.documentElement.scrollHeight, screen: innerHeight, drawn, behind: behind.join(" ") };
  });
  // The words as the page draws them, hidden, or hidden with each gradient that draws words over its whole box.
  const words = (state: "shown" | "hidden" | "painted") =>
    page.evaluate(([state, behind]) => {
      document.getElementById("words-hidden-for-contrast")?.remove();
      if (state === "shown") return;
      const hide = document.createElement("style");
      hide.id = "words-hidden-for-contrast";
      hide.textContent = `*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; -webkit-text-stroke-color: transparent !important; caret-color: transparent !important } * { text-shadow: none !important } ::placeholder { color: transparent !important } ${
        state === "hidden" ? behind : "[data-draws-words] { -webkit-background-clip: border-box !important; background-clip: border-box !important }"
      }`;
      document.head.append(hide);
    }, [state, start.behind]);
  // Half a screen at a time: each line of text shows whole, away from the edges, in one screenful at least.
  for (let top = 0; ; top += Math.ceil(start.screen / 2)) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    await settled(page);
    await words("shown");
    const withWords = await page.screenshot({ scale: "css", animations: "disabled" });
    await words("hidden");
    const without = await page.screenshot({ scale: "css", animations: "disabled" });
    if (start.drawn) await words("painted");
    const painted = start.drawn ? (await page.screenshot({ scale: "css", animations: "disabled" })).toString("base64") : "";
    await words("shown");
    await page.evaluate(
      async ([one, other, three]) => {
        const pixels = async (png: string) => {
          const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
          const canvas = new OffscreenCanvas(picture.width, picture.height);
          const brush = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
          brush.drawImage(picture, 0, 0);
          return brush.getImageData(0, 0, picture.width, picture.height);
        };
        const [inked, { data, width, height }, drawn] = [(await pixels(one)).data, await pixels(other), three ? (await pixels(three)).data : null];
        const parse = (text: string) => {
          const parts = (text.match(/[\d.]+/g) ?? ["0", "0", "0", "0"]).map(Number);
          return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
        };
        const part = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
        const light = (r: number, g: number, b: number) => 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
        // How see-through an element is, counting every box it sits in.
        const strength = (el: Element) => {
          let all = 1;
          for (let at: Element | null = el; at; at = at.parentElement) all *= Number(getComputedStyle(at).opacity);
          return all;
        };
        // The part of a rectangle on the screen, and inside each box that clips what it holds.
        const shown = (el: Element, rect: DOMRect) => {
          let [left, top, right, bottom] = [Math.max(rect.left, 0), Math.max(rect.top, 0), Math.min(rect.right, width), Math.min(rect.bottom, height)];
          for (let at = el.parentElement; at && at !== document.documentElement; at = at.parentElement) {
            const style = getComputedStyle(at);
            if (style.overflowX === "visible" && style.overflowY === "visible") continue;
            const box = at.getBoundingClientRect();
            [left, top, right, bottom] = [Math.max(left, box.left), Math.max(top, box.top), Math.min(right, box.right), Math.min(bottom, box.bottom)];
          }
          return { left: Math.ceil(left), top: Math.ceil(top), right: Math.floor(right), bottom: Math.floor(bottom) };
        };
        // A gradient's colour at a pixel, from the third picture: an item drawn by one has it.
        const gradient = (at: number): [number, number, number] => {
          const all = drawn as Uint8ClampedArray;
          return [all[at], all[at + 1], all[at + 2]];
        };
        // The browser finds no point of the words where a clip-path cuts them away.
        const cutAway = (el: Element, rects: DOMRect[]) => {
          const reach = document.createElement("style");
          reach.textContent = "* { pointer-events: auto !important }";
          document.head.append(reach);
          try {
            return !rects.some((rect) =>
              document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2).some((hit) => el === hit || el.contains(hit)),
            );
          } finally {
            reach.remove();
          }
        };
        type Seen = { el: Element; paints: string[]; drawn: boolean; clipped: boolean; parts: () => DOMRect[]; whole: number; cut: number };
        const items = (window as unknown as { __words: Seen[] }).__words;
        for (const item of items) {
          const own = strength(item.el);
          // Each paint's worst pixel: the fill, over the gradient that draws the words when one does, and the outline.
          const paints = item.paints.map(parse);
          const worsts = paints.map(() => 21);
          let [seen, whole, area] = [false, true, 0];
          for (const rect of item.parts()) {
            const { left, top, right, bottom } = shown(item.el, rect);
            whole &&= left <= Math.ceil(rect.left) && top <= Math.ceil(rect.top) && right >= Math.floor(rect.right) && bottom >= Math.floor(rect.bottom);
            area += Math.max(0, right - left) * Math.max(0, bottom - top);
            for (let y = top; y < bottom; y++)
              for (let x = left; x < right; x++) {
                const at = (y * width + x) * 4;
                if (Math.abs(inked[at] - data[at]) + Math.abs(inked[at + 1] - data[at + 1]) + Math.abs(inked[at + 2] - data[at + 2]) < 3) continue;
                const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
                const behind = light(r, g, b);
                paints.forEach((paint, index) => {
                  // The paint at its own strength over what is under it, and the box's see-through part over what is behind.
                  const [shade, alpha] = [paint.a * own, paint.a];
                  const under = index === 0 && item.drawn ? gradient(at) : [r, g, b];
                  const mix = (top: number, low: number, back: number) => top * shade + low * (1 - alpha) + back * (alpha - shade);
                  const words = light(mix(paint.r, under[0], r), mix(paint.g, under[1], g), mix(paint.b, under[2], b));
                  worsts[index] = Math.min(worsts[index], (Math.max(behind, words) + 0.05) / (Math.min(behind, words) + 0.05));
                });
                seen = true;
              }
          }
          let worst = Math.max(...worsts);
          // Words that change no pixel of a screenful that shows them whole are the colour of what is behind them, or under
          // a box that hides them: neither can be read. Words that a clip-path cuts away are not on the screen at all.
          if (!seen) {
            if (!whole || !area || (item.clipped && cutAway(item.el, item.parts()))) continue;
            worst = 1;
          }
          if (whole) item.whole = Math.max(item.whole, worst);
          else item.cut = Math.min(item.cut, worst);
        }
      },
      [withWords.toString("base64"), without.toString("base64"), painted],
    );
    if (top + start.screen >= start.height) break;
  }
  const found = await page.evaluate(({ x, y }) => {
    document.getElementById("still-for-contrast")?.remove();
    for (const el of document.querySelectorAll("[data-draws-words]")) el.removeAttribute("data-draws-words");
    window.scrollTo(x, y);
    const items = (window as unknown as { __words?: { need: number; name: string; whole: number; cut: number }[] }).__words ?? [];
    delete (window as unknown as { __words?: unknown }).__words;
    return [
      ...new Set(
        items
          .map((item) => ({ ...item, ratio: item.whole || item.cut }))
          .filter((item) => item.ratio < item.need)
          .map((item) => `${(Math.floor(item.ratio * 10) / 10).toFixed(1)}  ${item.name}`),
      ),
    ].sort();
  }, start);
  await settled(page);
  return found;
}

// Wait for what is fading in or moving to arrive: half-shown text would be measured as faint.
export function settled(page: Page): Promise<void> {
  return page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await Promise.all(
      document
        .getAnimations()
        .filter((one) => one.effect && one.effect.getComputedTiming().iterations !== Number.POSITIVE_INFINITY)
        .map((one) => one.finished.catch(() => {})),
    );
  });
}

// How well the keyboard's focus ring of a control can be seen: the screen around `drawnOn` without the focus and
// with it, after a key press, and each pixel that changed measured against the same pixel before. The key is F2,
// which does nothing here: Safari's engine counts no Shift, and Tab there skips a button. Gives the median,
// so that the soft edge of a curve does not count as the ring. A ring needs 3 to 1. A box a person types in shows the
// site's ring on any focus (#141), and Safari's engine never counts the focus of a day or a time box as the keyboard's.
// There, such a box counts as showing its ring only when it wears the site's own: solid, 2px or more, in the colour of
// the card's brown lines. The mark Safari's engine puts on the part of the date it focuses does not count.
export async function ringContrast(control: Locator, drawnOn: Locator = control) {
  const page = control.page();
  const safari = page.context().browser()?.browserType().name() === "webkit";
  await drawnOn.scrollIntoViewIfNeeded();
  const at = (await drawnOn.boundingBox()) as { x: number; y: number; width: number; height: number };
  const clip = { x: at.x - 10, y: at.y - 10, width: at.width + 20, height: at.height + 20 };
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const before = await page.screenshot({ clip, animations: "disabled" });
  await page.keyboard.press("F2");
  await control.focus();
  const shown = await control.evaluate((el, safari) => {
    if (el.matches(":focus-visible")) return true;
    if (!safari || !el.matches("input:focus, textarea:focus")) return false;
    const brown = document.createElement("i");
    brown.style.color = "var(--accent-text)";
    el.parentElement?.append(brown);
    const colour = getComputedStyle(brown).color;
    brown.remove();
    const ring = getComputedStyle(el);
    return ring.outlineStyle === "solid" && Number.parseFloat(ring.outlineWidth) >= 2 && ring.outlineColor === colour;
  }, safari);
  const after = await page.screenshot({ clip, animations: "disabled" });
  const { changed, median } = await page.evaluate(
    async ([one, other]) => {
      const pixels = async (png: string) => {
        const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const canvas = new OffscreenCanvas(picture.width, picture.height);
        const brush = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
        brush.drawImage(picture, 0, 0);
        return brush.getImageData(0, 0, picture.width, picture.height).data;
      };
      const [was, is] = [await pixels(one), await pixels(other)];
      const part = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
      const light = (data: Uint8ClampedArray, at: number) => 0.2126 * part(data[at]) + 0.7152 * part(data[at + 1]) + 0.0722 * part(data[at + 2]);
      const ratios: number[] = [];
      for (let at = 0; at < was.length; at += 4) {
        if (Math.abs(was[at] - is[at]) + Math.abs(was[at + 1] - is[at + 1]) + Math.abs(was[at + 2] - is[at + 2]) < 6) continue;
        const [then, now] = [light(was, at), light(is, at)];
        ratios.push((Math.max(then, now) + 0.05) / (Math.min(then, now) + 0.05));
      }
      ratios.sort((low, high) => low - high);
      return { changed: ratios.length, median: ratios[Math.floor(ratios.length / 2)] ?? 0 };
    },
    [before.toString("base64"), after.toString("base64")],
  );
  return { shown, changed, median: Math.round(median * 100) / 100 };
}

// The lowest contrast of a text against what is really on the screen behind it: each pixel of the text's own box,
// with the words themselves taken away. Whatever lies behind the words counts, a picture or a backing alike.
// It takes the words as fully shown: hold a fade at its height first.
export async function worstContrast(text: Locator): Promise<number> {
  const page = text.page();
  const { box, colour } = await text.evaluate((el: HTMLElement) => {
    const words = document.createRange();
    words.selectNodeContents(el);
    const { x, y, width, height } = words.getBoundingClientRect();
    const colour = getComputedStyle(el).color;
    el.style.setProperty("color", "transparent", "important");
    return { box: { x, y, width, height }, colour };
  });
  const shot = await page.screenshot({ clip: box });
  await text.evaluate((el: HTMLElement) => el.style.removeProperty("color"));
  const shown = (colour.match(/[\d.]+/g) ?? []).map(Number);
  return page.evaluate(
    async ({ png, shown: [red, green, blue, alpha = 1] }) => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const canvas = new OffscreenCanvas(picture.width, picture.height);
      const brush = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
      brush.drawImage(picture, 0, 0);
      const { data } = brush.getImageData(0, 0, picture.width, picture.height);
      const part = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
      const light = (r: number, g: number, b: number) => 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
      const mix = (top: number, under: number) => top * alpha + under * (1 - alpha);
      let worst = 21;
      for (let at = 0; at < data.length; at += 4) {
        const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
        const [behind, words] = [light(r, g, b), light(mix(red, r), mix(green, g), mix(blue, b))];
        worst = Math.min(worst, (Math.max(behind, words) + 0.05) / (Math.min(behind, words) + 0.05));
      }
      return worst;
    },
    { png: shot.toString("base64"), shown },
  );
}

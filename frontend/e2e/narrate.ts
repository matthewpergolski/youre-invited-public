import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { type Locator, type Page, test } from "@playwright/test";
import { mixArgs, mp4Args } from "../../.claude/skills/browser-demo/scripts/lib.mjs";
import { quiet, speak } from "../../.claude/skills/browser-demo/scripts/machine.mjs";
import { GUEST_CODE, HOST_CODE } from "../playwright.config";
import { aStoryEvent } from "./fresh";

// A demo is a story: a browser test with an opening and captions (`*.demo.ts`). In the suite, `say` only checks the
// screen, and nothing waits. Under tools/demo.py it speaks: first a rehearsal, which makes each sound, then the
// recording, with the sounds ready, so that the video holds no wait for the voice. Only the recording is paced.
const RUN = process.env.DEMO_RUN as "rehearse" | "record" | undefined;
const VOICE = process.env.DEMO_VOICE ?? "chatterbox";
const VOICE_SETUP = "node .claude/skills/browser-demo/scripts/voice-setup.mjs";
// Long enough for a slow voice to make each sound; finite, so that a broken story stops and says why.
const LONGEST_RUN = 10 * 60_000;
// About three lines on a phone. A longer caption covers the page.
const LONGEST_CAPTION = 110;
// An opening is a spoken card, not a talk: it has to fit one screen of a phone, and end soon.
const LONGEST_TLDR = 140;
const LONGEST_WHO = 80;
const LONGEST_HOW_LINE = 90;
const MOST_HOW_LINES = 3;

// How long a first-time viewer gets, in milliseconds. The story's author sets none of these.
const PACE = {
  // Silence after a caption's words, with the ring still on: longer words need longer to sink in.
  afterWords: (spoken: number) => Math.min(800, Math.max(400, spoken * 0.2)),
  // The ring on the thing, before anything happens to it. Shorter in a run of actions with no words between: filling in a form.
  aim: 600,
  nextAim: 400,
  // The mark of the press, on each side of the press.
  press: 200,
  // The result of an action, before the next thing starts.
  result: 1500,
  nextResult: 700,
  // The page by itself, when the opening's cards go.
  pageAppears: 800,
  // Silence between one card's sentences.
  betweenLines: 350,
  // The whole card, after its last words.
  cardEnd: 1000,
  // The last result, before the video ends.
  lastLook: 1500,
};

// The opening's first card takes this long to reach the screen, and the video's first frame must hold it.
const FIRST_FRAME = 300;

// The height the caption bar can take at the foot of the screen.
const BAR_ROOM = 120;

// A smooth scroll has ended when the thing has held still this long, in milliseconds. A thing that never holds still gets the ring anyway.
const SCROLL_STILL = 100;
const SCROLL_LONGEST = 5000;

const PHOTO = "/api/photo";
const REAL_NAME = /pergolski|matt?hew|\bmatt\b/i;
const REAL_TOWN = /decatur/i;
// Plain on purpose: a false stop is cheap. A page's counts and dates must still pass, so any case takes only a word
// that is rarely a plain noun after a number, and no small word before it: "2 on the road" passes.
const STREETS = [
  // A number, perhaps a direction, perhaps a name, and a word for a street.
  /\b\d{1,6}[ \t]+(?:[NSEW]\.?[ \t]+)?(?:[A-Z][\w'-]*[ \t]+){0,3}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Court|Ct|Boulevard|Blvd|Way|Place|Pl|Circle|Cir|Terrace|Trail|Parkway|Pkwy|Highway|Hwy|Route|Rte|Alley|Square|Sq|Crescent|Crossing|Pike|Turnpike|Loop|Path|Ridge|Row|Cove|Glen|Plaza|Expressway|Freeway|Broadway)\b/,
  // The same in any case, with one or two words for its name.
  /\b\d{1,6}[ \t]+(?:[nsew]\.?[ \t]+)?(?:(?!(?:a|an|at|by|down|for|from|in|of|off|on|the|to)\b)[a-z0-9][\w'-]*[ \t]+){1,2}(?:street|st|avenue|ave|road|rd|lane|ln|boulevard|blvd)\b/i,
  // A number with its direction first, as a rural address has it, and whatever name comes next.
  /\b(?:[NSEW]\d{3,6}|[NSEW]\d{1,3}[NSEW]\d{3,6})[ \t]+[A-Z0-9]/,
];
const A_LINK_CODE = new RegExp(`[?&]k=\\S|${GUEST_CODE}`);
const A_HOST_CODE = new RegExp(`[?&]host=\\S|${HOST_CODE}`);
// A confirm email's code (`backend/events/host_email.py`): the second it was made, a dash, and 43 letters.
const A_CONFIRM_CODE = /\d{1,12}-[A-Za-z0-9_-]{43}/;

// What a recording shows in place of the real thing: no maker's line, and the card on the plain night behind it.
export async function maskPrivate(page: Page) {
  await page.route(`**${PHOTO}**`, (route) => route.fulfill({ status: 404 }));
  // On the element itself, as it arrives: Safari's engine uses no stylesheet of the page, a rule of this mask too, until
  // the page's own stylesheet has come, and it lays the page out before that.
  await page.addInitScript(() => {
    const hide = () => {
      for (const line of document.querySelectorAll<HTMLElement>(".made-by")) line.style.setProperty("visibility", "hidden", "important");
    };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true });
  });
}

// A picture that a story made itself, shown at an address the page asks for a picture by. Its bytes are the story's
// own, never the server's: the guard knows the answer by its header, and does not count it as the house photo.
const MADE_UP = "x-made-up-by-the-story";
export async function madeUpPhoto(page: Page, address: string, bytes: Buffer) {
  await page.route(
    (url) => `${url.pathname}${url.search}` === address,
    (route) => route.fulfill({ status: 200, contentType: "image/png", body: bytes, headers: { [MADE_UP]: "1" } }),
  );
}

// The private things that plain words can hold. The caption, the screen, and an opening all pass through this.
function privateIn(words: string) {
  return [
    REAL_NAME.test(words) && "a real name",
    REAL_TOWN.test(words) && "the real town",
    STREETS.some((street) => street.test(words)) && "a street address",
    A_LINK_CODE.test(words) && "a link code",
    A_HOST_CODE.test(words) && "a host code",
    A_CONFIRM_CODE.test(words) && "a confirm code",
  ].filter((seen) => seen !== false);
}

// What the screen shows now that a recording must not. A check of each caption and, when recording, of each paced
// action's result, not of each frame: the developer's watch of the video stays the last guard.
export function privacyGuard(page: Page) {
  let photoShown = false;
  page.on("response", (response) => {
    if (response.url().includes(PHOTO) && response.status() < 400 && !response.headers()[MADE_UP]) photoShown = true;
  });
  return async (caption = "") => {
    const screen = await page.evaluate(() => ({
      // By its name, and by the button that opened it: a new name for one must not switch this check off.
      links:
        document.querySelector('section[aria-label="Links"]') !== null ||
        [...document.querySelectorAll('.hostbar button[aria-expanded="true"]')].some((button) => button.textContent?.trim() === "Links"),
      words: [
        document.body.innerText,
        location.href,
        ...[...document.images].map((image) => image.currentSrc),
        ...[...document.querySelectorAll("input, textarea, select")].flatMap((field) => [
          (field as HTMLInputElement).value,
          (field as HTMLInputElement).placeholder,
        ]),
      ].join("\n"),
    }));
    return [
      ...privateIn(`${caption}\n${screen.words}`),
      ...(photoShown ? ["the house photo"] : []),
      ...(screen.links ? ["the Links panel"] : []),
    ];
  };
}

// Where each private thing in plain words sits: the kind of place, and the nearest element with a class or a role. Never
// its words, so that a stop is safe to read in a log. "hidden": its element is not seen, and its words were read all the same.
export async function wherePrivate(page: Page, caption = "") {
  const places = await page.evaluate(() => {
    const named = (near: Element) => {
      const element = near.closest("[class], [role]") ?? near;
      const role = element.getAttribute("role");
      return `${element.localName}${[...element.classList].map((name) => `.${name}`).join("")}${role ? ` (role ${role})` : ""}`;
    };
    const hidden = (element: Element) => !element.checkVisibility({ visibilityProperty: true });
    const texts: { place: string; at: string; hidden: boolean; words: string }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent && !["script", "style"].includes(parent.localName))
        texts.push({ place: "on the screen", at: named(parent), hidden: hidden(parent), words: node.textContent ?? "" });
    }
    return [
      ...texts,
      { place: "in the page's address", at: "", hidden: false, words: location.href },
      ...[...document.images].map((image) => ({
        place: "in a picture's address",
        at: named(image),
        hidden: hidden(image),
        words: image.currentSrc,
      })),
      ...[...document.querySelectorAll("input, textarea, select")].flatMap((field) => [
        { place: "in a field", at: named(field), hidden: hidden(field), words: (field as HTMLInputElement).value },
        {
          place: "in a field's placeholder",
          at: named(field),
          hidden: hidden(field),
          words: (field as HTMLInputElement).placeholder ?? "",
        },
      ]),
    ];
  });
  const found = [{ place: "in the caption", at: "", hidden: false, words: caption }, ...places].flatMap(({ place, at, hidden, words }) =>
    privateIn(words).map((kind) => `${kind} ${place}${at ? ` at ${at}` : ""}${hidden ? ", hidden" : ""}`),
  );
  return [...new Set(found)];
}

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const captionBar = (text: string) =>
  `<div style="position:fixed;left:0;right:0;bottom:0;padding:12px 18px 14px;background:#14141aeb;color:#fff;font:600 clamp(17px,1.7vw,22px)/1.35 system-ui;text-align:center">${escaped(text)}</div>`;
type Box = { x: number; y: number; width: number; height: number };
const ring = (box: Box) =>
  `<div style="position:fixed;left:${box.x - 6}px;top:${box.y - 6}px;width:${box.width + 12}px;height:${box.height + 12}px;box-sizing:border-box;border:3px solid #ffb547;border-radius:10px"></div>`;
const pressMark = (box: Box) =>
  `<div style="position:fixed;left:${box.x + box.width / 2 - 11}px;top:${box.y + box.height / 2 - 11}px;width:22px;height:22px;box-sizing:border-box;border:3px solid #fff;border-radius:50%;background:#ffb54788;box-shadow:0 1px 6px #0008"></div>`;
const card = (label: string, body: string) =>
  `<div style="position:fixed;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 max(28px,12vw);background:#14141a;color:#fff;font:400 clamp(21px,2.6vw,32px)/1.4 system-ui"><div style="color:#ffb547;font-weight:700;font-size:.7em;letter-spacing:.14em;text-transform:uppercase;margin-bottom:.9em">${escaped(label)}</div>${body}</div>`;
const tldrCard = ({ tldr, who }: Opening) =>
  card(
    "TL;DR",
    `<div style="font-weight:600;font-size:1.25em;line-height:1.3">${escaped(tldr)}</div><div style="margin-top:.9em;color:#ffffffc4">${escaped(who)}</div>`,
  );
// Each line's place is kept before it is spoken, so that the card does not move as the lines arrive.
const howCard = ({ how }: Opening, spoken: number) =>
  card(
    "How it works",
    how
      .map(
        (line, index) =>
          `<div style="display:flex;gap:.6em;margin-bottom:.8em;visibility:${index < spoken ? "visible" : "hidden"}"><b style="color:#ffb547;min-width:.8em">${index + 1}</b><div>${escaped(line)}</div></div>`,
      )
      .join(""),
  );

// What every video starts with, before any clicking: the same order as a pull request's TL;DR and How it works.
export type Opening = {
  // What a person can see or do now.
  tldr: string;
  // Who it is for, as a whole sentence.
  who: string;
  // The idea, one spoken line at a time, in plain words. No code.
  how: readonly [string, ...string[]];
};

// Playwright runs a story without its types, so this is what stops a story with no opening, in the suite too.
function checkOpening(opening: Opening) {
  const fix = "Give demo() its opening: { tldr, who, how: [...] }, as in e2e/feedback.demo.ts.";
  if (typeof opening !== "object" || opening === null) throw new Error(`A story needs an opening. ${fix}`);
  const { tldr, who, how } = opening;
  if (!tldr?.trim() || !who?.trim() || !Array.isArray(how) || !how.length || how.some((line) => !line.trim()))
    throw new Error(`An opening needs a tldr, a who, and at least one how. ${fix}`);
  if (tldr.length > LONGEST_TLDR) throw new Error(`An opening's tldr has at most ${LONGEST_TLDR} characters: "${tldr}"`);
  if (who.length > LONGEST_WHO) throw new Error(`An opening's who has at most ${LONGEST_WHO} characters: "${who}"`);
  if (how.length > MOST_HOW_LINES) throw new Error(`An opening's how has at most ${MOST_HOW_LINES} lines.`);
  for (const line of how)
    if (line.length > LONGEST_HOW_LINE) throw new Error(`A how line has at most ${LONGEST_HOW_LINE} characters: "${line}"`);
  const found = privateIn([tldr, who, ...how].join("\n"));
  if (found.length) throw new Error(`The privacy guard stopped this story: its opening holds ${found.join(", ")}. Leave it out.`);
}

const HOW_HEADING = "How it works.";
const spokenLines = ({ tldr, who, how }: Opening) => [tldr, who, HOW_HEADING, ...how];

// The actions a story can take on a thing. A press has a mark; typing has only the ring.
const ACTIONS = {
  click: true,
  tap: true,
  check: true,
  uncheck: true,
  selectOption: true,
  fill: false,
  pressSequentially: false,
} as const;
type Action = keyof typeof ACTIONS;
type Pacer = { before: (thing: Locator, press: boolean) => Promise<void>; after: () => Promise<void> };

// Playwright names a failed call after the last call in its stack: here `apply`, or the `evaluate` that places the ring.
function namedFor(error: unknown, action: string) {
  if (error instanceof Error)
    for (const part of ["message", "stack"] as const) error[part] = error[part]?.replace(/\blocator\.\w+(?=: )/, `locator.${action}`);
  return error;
}

// Each action in ACTIONS, written the plain way (`thing.click()`), goes through the pacer, so a story cannot forget it,
// and a run of them with no caption cannot flash by. `setChecked` is paced too, because it calls `check` or `uncheck`.
// Any other action on a thing (`press`, `type`, `dblclick`, `hover`) has no pace. Returns what ends it.
export function paceActions(page: Page, pacer: Pacer) {
  const proto = Object.getPrototypeOf(page.locator("body"));
  const plain = Object.keys(ACTIONS).map((name) => [name, proto[name]] as const);
  for (const [name, action] of plain) {
    proto[name] = async function (this: Locator, ...args: unknown[]) {
      let result: unknown;
      try {
        await pacer.before(this, ACTIONS[name as Action]);
        result = await action.apply(this, args);
      } catch (error) {
        throw namedFor(error, name);
      }
      await pacer.after();
      return result;
    };
  }
  return () => {
    for (const [name, action] of plain) proto[name] = action;
  };
}

type Story = (tools: {
  page: Page;
  say: (caption: string, about?: Locator) => Promise<void>;
  asGuest: () => Promise<void>;
  asHost: () => Promise<void>;
}) => Promise<void>;

// `as: "host"` opens host mode. `asGuest()` in a story then turns the same page into a guest's, and `asHost()` back into
// the host's: one video needs one page.
export function demo(name: string, opening: Opening, story: Story, { as = "guest" }: { as?: "guest" | "host" } = {}) {
  checkOpening(opening);
  test(name, async ({ page }, info) => {
    if (RUN) test.setTimeout(LONGEST_RUN);
    aStoryEvent();
    await maskPrivate(page);
    const seen = privacyGuard(page);
    const stopIfPrivate = async (caption?: string) => {
      const found = await seen(caption);
      if (!found.length) return;
      const where = await wherePrivate(page, caption);
      throw new Error(
        `The privacy guard stopped this story: the screen shows ${found.join(", ")}. Hide it, or leave it out of the story.${where.length ? ` Where: ${where.join("; ")}.` : ""}`,
      );
    };
    const sound = async (caption: string) => {
      const made = await speak(caption, VOICE);
      if (!made.ok) throw new Error(`The voice ${VOICE} could not speak: ${made.how}. Set it up: ${VOICE_SETUP}`);
      return made as { file: string; ms: number };
    };

    await page.addInitScript(() => localStorage.setItem("flight", "seen"));
    if (RUN === "record") {
      // The caption bar lies over the foot of the page: room to scroll the foot above it.
      await page.addInitScript((room) => {
        addEventListener("DOMContentLoaded", () => {
          document.body.style.setProperty("padding-bottom", `${room}px`);
          // The walking turkey and the pumpkin stand above a two-line caption bar, not under it. One that flies keeps
          // clear above the pumpkin by itself.
          const style = document.createElement("style");
          style.textContent = ".strutter:not(.flies) { bottom: 78px !important } :root { --corner-foot: 86px !important }";
          document.head.append(style);
        });
      }, BAR_ROOM);
    }
    const open = async (link: string) => {
      await page.goto(link);
      await page.waitForURL((address) => !/[?&](k|host)=/.test(address.search));
      // The first frame and the first check of the screen must see the card, not an empty page.
      await page.getByRole("heading", { level: 1 }).waitFor();
    };
    const openAsHost = async () => {
      await open(`/?host=${HOST_CODE}`);
      // The host link opens on the list. A tap on a row loads the page again, with that invitation's panels.
      await page.getByRole("button", { name: /^Harvest Supper/ }).click();
      await page.getByText("Host mode", { exact: true }).waitFor();
    };
    if (as === "host") await openAsHost();
    else await open(`/?k=${GUEST_CODE}`);

    const clips: { file: string; at: number }[] = [];
    const size = info.project.name.replace("chrome-", "");
    const out = process.env.DEMO_OUT ?? "";
    const raw = join(out, `${size}.webm`);
    let started = 0;
    let shown: AsyncDisposable | null = null;
    let ringed: AsyncDisposable | null = null;
    // An action that a caption just announced: its result is what the viewer was told to look for.
    let announced = false;
    let captioned = false;
    const wait = (ms: number) => page.waitForTimeout(ms);
    // While the card is away (host mode's welcome, a reply's reveal) there is nothing to look at, and a ring would circle an empty place.
    const settled = () =>
      page.waitForFunction(() => !document.body.classList.contains("revealing") && !document.body.classList.contains("arriving"));
    const dropRing = async () => {
      await ringed?.[Symbol.asyncDispose]();
      ringed = null;
    };
    const putRing = async (thing: Locator) => {
      await dropRing();
      // Only when the caption bar hides it: a page that jumps for no reason is hard to follow.
      const scrolled = await thing.evaluate((element, bar) => {
        const { top, bottom } = element.getBoundingClientRect();
        const hidden = top < 0 || bottom > innerHeight - bar;
        if (hidden) element.scrollIntoView({ block: "center", behavior: "smooth" });
        return hidden;
      }, BAR_ROOM);
      if (scrolled) {
        await wait(500);
        await thing.evaluate(
          (element, { still, longest }) =>
            new Promise<void>((done) => {
              const began = performance.now();
              let top = Number.NaN;
              let since = began;
              const look = () => {
                const now = performance.now();
                const { top: at } = element.getBoundingClientRect();
                if (at !== top) {
                  top = at;
                  since = now;
                }
                if (now - since >= still || now - began >= longest) done();
                else requestAnimationFrame(look);
              };
              look();
            }),
          { still: SCROLL_STILL, longest: SCROLL_LONGEST },
        );
      }
      const box = await thing.boundingBox();
      // Not with `duration`: that makes the call take about two seconds, which the video shows as a stop.
      ringed = box ? await page.screencast.showOverlay(ring(box)) : null;
      return box;
    };
    const speakNow = async (line: string) => {
      const { file, ms } = await sound(line);
      clips.push({ file, at: Date.now() - started });
      await wait(ms);
      return ms;
    };
    const playOpening = async (first: AsyncDisposable) => {
      await speakNow(opening.tldr);
      await wait(PACE.betweenLines);
      await speakNow(opening.who);
      await wait(PACE.cardEnd);
      let showing = first;
      const showHow = async (spoken: number) => {
        const next = await page.screencast.showOverlay(howCard(opening, spoken));
        await showing[Symbol.asyncDispose]();
        showing = next;
      };
      await showHow(0);
      await speakNow(HOW_HEADING);
      for (const [index, line] of opening.how.entries()) {
        await showHow(index + 1);
        await speakNow(line);
        await wait(PACE.betweenLines);
      }
      await wait(PACE.cardEnd);
      await settled();
      await showing[Symbol.asyncDispose]();
      await wait(PACE.pageAppears);
    };

    const asGuest = async () => {
      await dropRing();
      await page.context().clearCookies();
      await open(`/?k=${GUEST_CODE}`);
      if (RUN === "record") {
        await settled();
        await wait(PACE.pageAppears);
      }
    };
    const asHost = async () => {
      await dropRing();
      await page.context().clearCookies();
      await openAsHost();
      if (RUN === "record") {
        await settled();
        await wait(PACE.pageAppears);
      }
    };

    await stopIfPrivate();
    let endPace = () => {};
    if (RUN === "rehearse") for (const line of spokenLines(opening)) await sound(line);
    if (RUN === "record") {
      const { width, height } = page.viewportSize() ?? { width: 390, height: 844 };
      // Before the first frame: a viewer never sees the page without its introduction.
      const first = await page.screencast.showOverlay(tldrCard(opening));
      await wait(FIRST_FRAME);
      await page.screencast.start({ path: raw, size: { width, height } });
      started = Date.now();
      await playOpening(first);
      let marked: AsyncDisposable | null = null;
      endPace = paceActions(page, {
        before: async (thing, press) => {
          const box = await putRing(thing);
          await wait(announced ? PACE.aim : PACE.nextAim);
          if (box && press) {
            marked = await page.screencast.showOverlay(pressMark(box));
            await wait(PACE.press);
          }
        },
        after: async () => {
          if (marked) await wait(PACE.press);
          await marked?.[Symbol.asyncDispose]();
          marked = null;
          // Gone before the result, which may have moved the thing it rings.
          await dropRing();
          await settled();
          await wait(announced ? PACE.result : PACE.nextResult);
          announced = false;
          // A panel can open and close between two captions. Here, after the hold: what arrives late is on the screen by now.
          await stopIfPrivate();
        },
      });
    }
    const say = async (caption: string, about?: Locator) => {
      captioned = true;
      if (caption.length > LONGEST_CAPTION) throw new Error(`A caption has at most ${LONGEST_CAPTION} characters: "${caption}"`);
      await stopIfPrivate(caption);
      if (RUN !== "record") {
        if (about) await about.scrollIntoViewIfNeeded();
        if (RUN === "rehearse") await sound(caption);
        return;
      }
      await settled();
      await dropRing();
      if (about) await putRing(about);
      await shown?.[Symbol.asyncDispose]();
      shown = await page.screencast.showOverlay(captionBar(caption));
      // The ring stays through this and the action's aim: the words name the thing, and the eye stays on it.
      await wait(PACE.afterWords(await speakNow(caption)));
      announced = true;
    };

    try {
      await story({ page, say, asGuest, asHost });
    } finally {
      endPace();
    }
    await stopIfPrivate();
    if (!captioned) throw new Error("A story needs a caption: a video with only its opening shows nothing happening.");
    quiet();
    if (RUN !== "record") return;

    await dropRing();
    await wait(PACE.lastLook);
    await page.screencast.stop();
    const silent = join(out, `${size}.silent.mp4`);
    const mixed = join(out, `${size}.mixed.mp4`);
    // The file name says when the voice is not Chatterbox.
    const final = join(out, VOICE === "say" ? `${size}-say.mp4` : `${size}.mp4`);
    // The voice comes out quiet (about -28 LUFS). A video at the usual level for speech does not need the volume up.
    const louder = [
      "-y",
      "-loglevel",
      "error",
      "-i",
      mixed,
      "-af",
      "loudnorm=I=-16:TP=-1.5:LRA=11",
      "-ar",
      "48000",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      final,
    ];
    for (const step of [mp4Args(raw, silent), mixArgs(silent, clips, mixed), louder]) {
      const done = spawnSync("ffmpeg", step, { encoding: "utf8" });
      if (done.status !== 0) throw new Error(`ffmpeg failed: ${done.stderr}`);
    }
    for (const leftover of [raw, silent, mixed]) rmSync(leftover, { force: true });
  });
}

import { expect, type Page, test } from "@playwright/test";
import { layoutProblems, pageChecks } from "./page-checks";

// The page-wide checks themselves, on made-up pages served by the test: a page that holds each rule reports
// nothing, and the same page with one fault planted reports that fault alone.

const SITE = "https://checks.example";
const A_DOT = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
// Each control has room around it, as the crowded-control rule asks: a planted control comes right after the last one.
// An example in a field is dark enough to read: Safari's own is not.
const CLEAN = {
  style:
    "button:focus-visible, input:focus-visible { outline: 3px solid #000; outline-offset: 2px } button, input, textarea, select { margin: 4px } ::placeholder { color: #555; opacity: 1 }",
  body: `<p>Words that can be read.</p><img alt="a dot" src="${A_DOT}" width="20" height="20"><label>Last name <input></label><button>Send</button>`,
};

async function open(page: Page, planted: { style?: string; body?: string; script?: string } = {}) {
  await page.route(`${SITE}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/answer") return route.fulfill({ status: 503, body: "busy" });
    if (path === "/missing.png") return route.fulfill({ status: 404, body: "" });
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><meta name="viewport" content="width=device-width"><style>body { margin: 0; background: #fff } .card { background: #fff; color: #222; padding: 16px } ${CLEAN.style} ${planted.style ?? ""}</style>
        <div class="card">${CLEAN.body}${planted.body ?? ""}</div><script>${planted.script ?? ""}</script>`,
    });
  });
  const checks = pageChecks(page);
  await page.goto(`${SITE}/page?k=made-up-code`);
  return checks;
}

// A shape without words that its box clips at the bottom, as a corner flourish is.
const DECORATION =
  '<span aria-hidden="true" style="position: absolute; left: 0; top: 10px; width: 40px; height: 40px; background: #eee"></span>';
const GRADIENT = (stops: string) =>
  `background: linear-gradient(90deg, ${stops}); -webkit-background-clip: text; background-clip: text; color: transparent`;

test("a page that holds every rule reports nothing", async ({ page }) => {
  expect(await (await open(page)).problems()).toEqual([]);
});

const FAULTS = [
  ["page error", { script: "throw new Error('a planted fault')" }, "page error: a planted fault"],
  ["server error", { script: "fetch('/answer')" }, "server error: 503 from GET /answer"],
  [
    "sideways scroll",
    { body: '<div id="wide" style="width: 2000px">wide</div>' },
    /^sideways scroll: the page is \d+ px wider than the screen \(#wide\)$/,
  ],
  ["faint words", { body: '<p id="faint" style="color: #bbb">Words too pale to read.</p>' }, "faint words: 1.9  #faint"],
  [
    "faint words over another box",
    {
      body: '<div style="position: relative"><div style="position: absolute; inset: 0; background: #333"></div><p id="ondark" style="position: relative; color: #222">Words on a dark box</p></div>',
    },
    /^faint words: 1\.\d {2}#ondark$/,
  ],
  ["faint small words", { body: '<p id="grey" style="font-size: 16px; color: #888">Grey words</p>' }, "faint words: 3.5  #grey"],
  [
    "words the colour of the card",
    { body: '<p id="same" style="color: #fff">Words the colour of the card</p>' },
    "faint words: 1.0  #same",
  ],
  ["near-white words", { body: '<p id="near" style="color: #f4f4f4">Words nearly the colour of the card</p>' }, "faint words: 1.0  #near"],
  [
    "overflow",
    { body: '<p id="cut" style="width: 80px; white-space: nowrap; overflow: hidden">A line far too long for its box</p>' },
    /^overflow: #cut runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom",
    { body: '<p id="short" style="width: 120px; height: 20px; overflow: hidden">Words that wrap to three lines in a short box</p>' },
    /^overflow: #short runs \d+ px past its box$/,
  ],
  [
    "overflow in an inline box",
    {
      body: '<p id="cut-span" style="width: 80px; white-space: nowrap; overflow: hidden"><span>A line far too long for its box</span></p>',
    },
    /^overflow: #cut-span runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom, in an inline box",
    {
      body: '<div id="short-span" style="width: 120px; height: 20px; overflow: hidden"><span>Words that wrap to three lines in a short box</span></div>',
    },
    /^overflow: #short-span runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom, beside a decoration the box clips",
    {
      body: `<div id="short-decor" style="position: relative; width: 120px; height: 20px; overflow: hidden">Words that wrap to three lines in a short box${DECORATION}</div>`,
    },
    /^overflow: #short-decor runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom, of a bigger word on a taller line",
    {
      body: '<p id="tall" style="overflow: hidden; line-height: 16px">Small <span style="font-size: 32px; line-height: 48px">BIG</span> small</p>',
      script:
        "const box = document.getElementById('tall'); box.style.height = `${box.querySelector('span').getBoundingClientRect().bottom - box.getBoundingClientRect().top - 6}px`",
    },
    /^overflow: #tall runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom, of a block in the box",
    {
      body: '<div id="cut-block" style="height: 30px; overflow: hidden">Own words<div>Block line one</div><div>Block line two</div></div>',
    },
    /^overflow: #cut-block runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom, of a box in it that clips",
    {
      body: '<div id="outer" style="height: 30px; overflow: hidden">Own words<div style="overflow: hidden">Inner one<br>Inner two<br>Inner three</div></div>',
    },
    /^overflow: #outer runs \d+ px past its box$/,
  ],
  [
    "overflow at the bottom, of a box in it that scrolls",
    {
      body: '<div id="outer-scroll" style="height: 30px; overflow: hidden">Own words<div style="overflow: auto">Inner one<br>Inner two<br>Inner three</div></div>',
    },
    /^overflow: #outer-scroll runs \d+ px past its box$/,
  ],
  [
    "faint gradient words",
    { body: `<p id="gradient" style="${GRADIENT("#bbb, #bbb")}">Words drawn with a gradient</p>` },
    "faint words: 1.9  #gradient",
  ],
  [
    "faint outlined words",
    { body: '<p id="outline" style="color: transparent; -webkit-text-stroke: 1px #bbb; font-size: 24px">Outlined words</p>' },
    "faint words: 1.9  #outline",
  ],
  [
    "faint words with a hairline outline",
    { body: '<p id="hair" style="color: #fff; -webkit-text-stroke: 0.1px #000">Words with a hairline outline</p>' },
    "faint words: 1.0  #hair",
  ],
  [
    "faint words that hide the gradient under them",
    {
      body: '<p id="opaque" style="background: linear-gradient(#000, #000); -webkit-background-clip: text; background-clip: text; color: #eee">Faint words over a dark gradient</p>',
    },
    "faint words: 1.1  #opaque",
  ],
  [
    "faint gradient words on a second layer of their box",
    {
      body: '<p id="layers" style="background: linear-gradient(#444, #444), linear-gradient(#222, #222); -webkit-background-clip: text, border-box; background-clip: text, border-box; color: transparent">Dark words on a dark layer</p>',
    },
    "faint words: 1.6  #layers",
  ],
  [
    "faint top layer of gradient words",
    {
      body: '<p id="twoimg" style="background: linear-gradient(#eee, #eee), linear-gradient(#000, #000); -webkit-background-clip: text; background-clip: text; color: transparent">Faint top layer words</p>',
    },
    "faint words: 1.1  #twoimg",
  ],
  [
    "faint gradient words on the colour of their box",
    {
      body: '<p id="layercolor" style="background-image: linear-gradient(#444, #444), none; -webkit-background-clip: text, border-box; background-clip: text, border-box; background-color: #222; color: transparent">Dark words on a dark box colour</p>',
    },
    "faint words: 1.6  #layercolor",
  ],
  [
    "faint words, half strength, over a gradient",
    {
      body: '<p id="opfill" style="opacity: 0.5; background: linear-gradient(#000, #000); -webkit-background-clip: text; background-clip: text; color: #000">Half-strength words over a gradient</p>',
    },
    "faint words: 3.9  #opfill",
  ],
  ["faded words", { body: '<p id="faded" style="opacity: 0.4; color: #000">Faded words</p>' }, "faint words: 2.8  #faded"],
  [
    "faint gradient words with a see-through outline",
    {
      body: `<p id="olfaint" style="${GRADIENT("#999, #999")}; -webkit-text-stroke: 3px rgba(0, 0, 0, 0.3); font-size: 24px">Gradient words, faint outline</p>`,
    },
    "faint words: 2.8  #olfaint",
  ],
  [
    "broken word",
    { body: '<p id="broken" style="width: 80px; word-break: break-all">Supper tonight</p>' },
    /^broken word: "(Supper|tonight)" in #broken$/,
  ],
  [
    "word broken in a box narrower than the word",
    { body: '<p id="narrow" style="width: 20px; overflow-wrap: anywhere">Yes</p>' },
    'broken word: "Yes" in #narrow',
  ],
  [
    "word broken in a line wider than the screen",
    {
      body: '<div style="overflow-x: auto"><p id="wide-line" style="width: 300vw; font: 12vw monospace; word-break: break-all">a a a a a a a a a a a a a a a Supercalifragilistic</p></div>',
    },
    'broken word: "Supercalifragilistic" in #wide-line',
  ],
  [
    "word broken in a dialog that is wider than the card it is in",
    {
      style: ".card { width: 40vw }",
      body: '<dialog open style="width: 90vw; padding: 0; border: 0"><p id="in-dialog" style="width: 20vw; font: 6vw monospace; overflow-wrap: anywhere">Wolfeschlegelstein</p></dialog>',
    },
    'broken word: "Wolfeschlegelstein" in #in-dialog',
  ],
  [
    // About 66vw wide in a line of about 54vw: it cannot fit, but a word of 10 letters can always be made to.
    "short word broken, though wider than the widest line it could have",
    {
      style: ".card { width: 60vw }",
      body: '<p id="short-word" style="font: 6vw monospace; letter-spacing: 0.5em; text-transform: uppercase; overflow-wrap: anywhere">invitation</p>',
    },
    'broken word: "invitation" in #short-word',
  ],
  [
    "word with a slash, and no address, broken in a narrow box",
    { body: '<p id="slash" style="width: 20px; overflow-wrap: anywhere">and/or</p>' },
    'broken word: "and/or" in #slash',
  ],
  [
    "covered control",
    {
      body: '<div style="position: relative; display: inline-block"><label id="under">Notes</label><span id="lid" style="position: absolute; top: 0; bottom: 0; left: 40%; width: 20%; background: #fff"></span></div>',
    },
    "covered control: #under, under #lid",
  ],
  [
    "crowded control",
    {
      body: '<div style="display: flow-root"><button id="edit" style="display: block; margin: 0">Edit</button><div id="row" style="height: 30px; border: 1px solid #555"></div></div>',
    },
    "crowded control: #edit, 0 px from #row",
  ],
  [
    "control past its box",
    {
      body: '<div id="box" style="width: 100px; border: 1px solid #555"><div style="display: flex"><button id="wide" style="flex: none; width: 150px; margin: 0">Wide</button></div></div>',
    },
    "control past its box: #wide, 50 px past #box",
  ],
  [
    "cut text in a field",
    { body: '<input id="name" aria-label="Last name" placeholder="Type your last name here" style="width: 60px">' },
    /^cut text in a field: #name cuts its example: \d+ px across in 60 px$/,
  ],
  ["faint focus ring", { body: '<button id="ringless" style="outline: none">Go</button>' }, 'faint focus ring: "Go" shows no ring'],
  [
    "control on the browser's own ring",
    { body: '<textarea aria-label="Note"></textarea>' },
    `faint focus ring: "Note" shows the browser's own ring`,
  ],
  ["broken image", { body: '<img alt="a yard" src="/missing.png" width="20" height="20">' }, "broken image: a yard did not load"],
  ["control with no name", { body: '<button id="blank"><svg width="10" height="10"></svg></button>' }, "control with no name: #blank"],
] as const;

for (const [check, planted, line] of FAULTS) {
  test(`a page with a ${check} reports it, and nothing else`, async ({ page }) => {
    const checks = await open(page, planted);
    // The answer comes after the page: wait for it to be heard.
    if (check === "server error") await expect.poll(async () => (await checks.problems({ rings: false })).length).toBe(1);
    const found = await checks.problems();
    expect(found).toHaveLength(1);
    if (typeof line === "string") expect(found[0]).toBe(line);
    else expect(found[0]).toMatch(line);
  });
}

// The day box of the Event panel: Safari's engine never counts its focus as the keyboard's, and the site's ring shows on
// any focus (#141).
test("a day box that shows the site's ring on any focus reports nothing", async ({ page }) => {
  const checks = await open(page, {
    style: ".card { --accent-text: #8a4e12 } input[type=date]:focus { outline: 2px solid var(--accent-text); outline-offset: 2px }",
    body: '<input type="date" aria-label="Day">',
  });
  expect(await checks.problems()).toEqual([]);
});

test("a control whose name holds a colon and an apostrophe has that name", async ({ page }) => {
  const checks = await open(page, { body: `<button id="ringless" style="outline: none">Christmas: Santa's sleigh</button>` });
  expect(await checks.problems()).toEqual([`faint focus ring: "Christmas: Santa's sleigh" shows no ring`]);
});

test("a control named apart from its words, with a colon in the name, has that name", async ({ page }) => {
  const checks = await open(page, {
    body: `<button id="ringless" style="outline: none" aria-label="Look: Santa's sleigh">Santa's sleigh</button>`,
  });
  expect(await checks.problems()).toEqual([`faint focus ring: "Look: Santa's sleigh" shows no ring`]);
});

test("no line holds the address's query, where a link's code is", async ({ page }) => {
  const checks = await open(page, { script: "fetch('/answer?k=made-up-code')" });
  await expect.poll(() => checks.problems({ rings: false })).toEqual(["server error: 503 from GET /answer"]);
});

// The layout of a page: the five rules at the setup the test runs, and the rules of shape again at 320 pixels wide, with
// the browser's text at 200%, and with both at once.
test("a page that holds every rule has a sound layout at each setup", async ({ page }) => {
  await open(page);
  expect(await layoutProblems(page)).toEqual([]);
});

test("large words need 3 to 1, not 4.5 to 1", async ({ page }) => {
  await open(page, { body: '<h2 id="big" style="font-size: 24px; color: #888">Large words</h2>' });
  expect(await layoutProblems(page)).toEqual([]);
});

// Words hidden whole under a box change no pixel, as words the colour of the card do.
test("words hidden under a box are reported at 1 to 1", async ({ page }) => {
  await open(page, {
    body: '<div style="position: relative"><p id="hidden">Words under a lid</p><div style="position: absolute; inset: 0; background: #fff"></div></div>',
  });
  expect(await layoutProblems(page)).toEqual(["faint words: 1.0  #hidden"]);
});

// A bar that never stops moves between the picture with the words and the one without: it is measured at rest, beside
// the words.
test("words over a bar that never stops moving are measured with the bar at rest", async ({ page }) => {
  await open(page, {
    style: "@keyframes slide { from { transform: translateX(50px) } to { transform: translateX(150px) } }",
    body: '<div style="position: relative"><div style="position: absolute; left: 0; top: 0; width: 30px; height: 100%; background: #000; animation: slide 0.15s linear infinite"></div><p id="calm" style="position: relative; margin: 0; padding-left: 40px; color: #222">Words over a moving bar</p></div>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

test("a row that fits the phone and not 320 pixels is reported at 320 pixels", async ({ page }) => {
  await open(page, { body: '<div id="stiff" style="min-width: 340px">A row that will not shrink</div>' });
  const found = await layoutProblems(page);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatch(/^at 320 px wide: sideways scroll: the page is \d+ px wider than the screen \(#stiff\)$/);
});

// 10rem is 160 px at normal text, which fits 320 px, and 320 px at 200%, which fits the phone and the desktop: only both at
// once leave it too little room.
test("a row that fits 320 pixels and fits large text, but not both at once, is reported once, with both", async ({ page }) => {
  await open(page, { body: '<div id="snug" style="min-width: 10rem">A row in rem</div>' });
  const found = await layoutProblems(page);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatch(/^with text at 200% at 320 px wide: sideways scroll: the page is \d+ px wider than the screen \(#snug\)$/);
});

test("a box sized in pixels that cuts its words when the text is large is reported with large text", async ({ page }) => {
  await open(page, { body: '<p id="fixed" style="width: 200px; white-space: nowrap; overflow: hidden">Bring a dish to share</p>' });
  const found = await layoutProblems(page);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatch(/^with text at 200%: overflow: #fixed runs \d+ px past its box$/);
});

// A line height below the font's own height lets the font's box stand out of the line, as it is meant to: no line is
// cut off.
test("words with a tight line height in a box that clips are not cut off", async ({ page }) => {
  await open(page, { body: '<p style="width: 300px; overflow: hidden; font: 32px Georgia, serif; line-height: 1">Big words, gently</p>' });
  expect(await layoutProblems(page)).toEqual([]);
});

test("words that the style adds to an inline box, with a tight line height, in a box that clips, are not cut off", async ({ page }) => {
  await open(page, {
    body: '<style>.x::after { content: "gently" }</style><p style="width: 300px; overflow: hidden; font: 32px Georgia, serif; line-height: 1">Big words, <span class="x"></span></p>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

test("a word wider than the screen, an address wider than its box, or a word that wraps at its hyphen, is not a broken word", async ({
  page,
}) => {
  await open(page, {
    body: `<p style="width: 50vw; font-size: 30vw; overflow-wrap: anywhere">Supercalifragilistic</p>
      <p style="width: 60px; overflow-wrap: anywhere">guest@example.com</p>
      <p style="width: 60px; overflow-wrap: anywhere">https://example.com/recipes</p><p id="hyphen" style="width: 90px; font: 16px serif">Our well-known supper</p>`,
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// The widest line a word in this box could have is the card's 60vw less the 20vw of padding around the box: 40vw. The
// word is about 58vw wide, so it cannot fit, though it is narrower than the card and the screen.
test("a word wider than the widest line it could have, in a box of fixed width, is not a broken word", async ({ page }) => {
  await open(page, {
    style: ".card { width: 60vw }",
    body: '<div style="padding: 0 10vw"><p style="width: 20vw; font: 7.5vw monospace; overflow-wrap: anywhere">Wolfeschlegel</p></div>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// A code of digits, or of letters and digits, is no short word: each character takes a place in it. These are about 90vw
// and 72vw wide, in the same 40vw line as above, so they cannot fit.
test("a code of digits, or of letters and digits, wider than the widest line it could have, is not a broken word", async ({ page }) => {
  await open(page, {
    style: ".card { width: 60vw }",
    body: '<div style="padding: 0 10vw"><p style="width: 20vw; font: 7.5vw monospace; overflow-wrap: anywhere">12345678901234567890</p><p style="width: 20vw; font: 7.5vw monospace; overflow-wrap: anywhere">a1b2c3d4e5f6g7h8</p></div>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// Drawn art is over the page and takes no tap. At full strength it covers a label: a person cannot read it. The corner
// art is see-through where the card is over it (scene.ts, stepAside), and then it does not count. The art here covers
// the middle of the label, so that its words still show at the sides.
const ART = (style: string, kind = "") =>
  `<div style="position: relative; display: inline-block"><label id="under">Notes</label><svg id="art" class="${kind}" aria-hidden="true" style="position: absolute; left: 40%; top: 0; width: 20%; height: 100%; pointer-events: none; ${style}"><rect width="100%" height="100%" fill="#fff"/></svg></div>`;

test("a picture that takes no tap, at full strength over a label, covers it", async ({ page }) => {
  await open(page, { body: ART("") });
  expect(await layoutProblems(page)).toEqual(["covered control: #under, under #art"]);
});

test("a see-through picture over a label does not cover it", async ({ page }) => {
  await open(page, { body: ART("opacity: 0.12") });
  expect(await layoutProblems(page)).toEqual([]);
});

// The crosser walks past: it is over a spot for a moment only, and a tap goes through it.
test("the crosser over a label does not cover it", async ({ page }) => {
  await open(page, { body: ART("", "strutter") });
  expect(await layoutProblems(page)).toEqual([]);
});

// A drawn control and a drawn row under it, `gap` px apart; `control` and `row` add to their style.
const STACK = ({ gap, control = "", row = "" }: { gap: number; control?: string; row?: string }) =>
  `<div style="display: flow-root"><button id="edit" style="display: block; margin: 0 0 ${gap}px; ${control}">Edit</button><div id="row" style="height: 30px; border: 1px solid #555; ${row}"></div></div>`;

test("a drawn control 3 px or more from a drawn row is not crowded, and one 2 px from it is", async ({ page }) => {
  await open(page, { body: STACK({ gap: 3 }) });
  expect(await layoutProblems(page)).toEqual([]);
  await open(page, { body: STACK({ gap: 2 }) });
  expect(await layoutProblems(page)).toEqual(["crowded control: #edit, 2 px from #row"]);
});

test("a control drawn over part of a box is crowded at 0 px", async ({ page }) => {
  await open(page, { body: STACK({ gap: 0, control: "position: relative; top: 10px" }) });
  expect(await layoutProblems(page)).toEqual(["crowded control: #edit, 0 px from #row"]);
});

test("two drawn controls that touch are said once", async ({ page }) => {
  await open(page, { body: '<div><button id="one" style="margin: 0">One</button><button id="two" style="margin: 0">Two</button></div>' });
  expect(await layoutProblems(page)).toEqual(["crowded control: #one, 0 px from #two"]);
});

// Two boxes that stay put together (a modal dialog is fixed, the Practice bar is sticky) move together with each scroll.
const TWO = '<button id="one" style="margin: 0">One</button><button id="two" style="margin: 0">Two</button>';
test("two drawn controls that touch in a modal dialog are crowded", async ({ page }) => {
  await open(page, { body: `<dialog id="modal">${TWO}</dialog>`, script: "document.getElementById('modal').showModal()" });
  expect(await layoutProblems(page)).toEqual(["crowded control: #one, 0 px from #two"]);
});

test("two drawn controls that touch in a bar that stays put are crowded", async ({ page }) => {
  await open(page, { body: `<div style="position: sticky; top: 0; background: #fff">${TWO}</div>` });
  expect(await layoutProblems(page)).toEqual(["crowded control: #one, 0 px from #two"]);
});

test("a control drawn wholly inside a row in the page's flow is crowded at 0 px", async ({ page }) => {
  await open(page, { body: STACK({ gap: 0, control: "position: relative; top: 40px; left: 8px", row: "height: 60px" }) });
  expect(await layoutProblems(page)).toEqual(["crowded control: #edit, 0 px from #row"]);
});

test("a drawn control on a divider of 2 px is crowded", async ({ page }) => {
  await open(page, { body: '<button id="edit" style="display: block; margin: 0">Edit</button><hr id="rule" style="margin: 0">' });
  expect(await layoutProblems(page)).toEqual(["crowded control: #edit, 0 px from #rule"]);
});

test("a control drawn beside a box that is hidden from a screen reader only is crowded", async ({ page }) => {
  await open(page, {
    body: '<div style="display: flex"><button id="edit" style="margin: 0">Edit</button><span id="chip" aria-hidden="true" style="border: 1px solid #555; padding: 4px">3</span></div>',
  });
  expect(await layoutProblems(page)).toEqual(["crowded control: #edit, 0 px from #chip"]);
});

// The gap is in rem: 1 px at the page's own text size, 2 px at 200%. One fault, one line.
test("a crowded control is said once, though its distance changes with the setup", async ({ page }) => {
  await open(page, { body: STACK({ gap: 0, control: "margin-bottom: 0.0625rem" }) });
  expect(await layoutProblems(page)).toEqual(["crowded control: #edit, 1 px from #row"]);
});

const NOT_CROWDED = [
  ["a control in a drawn card", '<div style="padding: 0; border: 1px solid #555"><button id="edit" style="margin: 0">Edit</button></div>'],
  [
    "a control on a band drawn behind it, not its parent",
    '<div style="position: relative; height: 60px"><div style="position: absolute; inset: 0; background: #eee"></div><button id="edit" style="position: relative; margin: 0">Edit</button></div>',
  ],
  ["a control with no border and no fill on a row", STACK({ gap: 0, control: "border: 0; background: none" })],
  ["a row that stays put on the screen, under a control", STACK({ gap: 0, row: "position: sticky; top: 0" })],
  ["a see-through row under a control", STACK({ gap: 0, row: "opacity: 0.3" })],
  ["a row with a clear oklch fill under a control", STACK({ gap: 0, row: "border: 0; background: oklch(0.5 0.1 200 / 0)" })],
  [
    "a row with a clear mixed fill under a control",
    STACK({ gap: 0, row: "border: 0; background: color-mix(in srgb, red 0%, transparent)" }),
  ],
  [
    "a drawn label on its own field",
    '<label for="notes" style="display: block; border: 1px solid #555">Notes</label><input id="notes" style="display: block; margin: 0">',
  ],
] as const;

for (const [what, body] of NOT_CROWDED) {
  test(`${what} is not crowded`, async ({ page }) => {
    await open(page, { body });
    expect(await layoutProblems(page)).toEqual([]);
  });
}

// Two pills on one line, sized in rem, in a box sized in pixels: they fit at the page's own text size, and "No" runs past
// the box with text at 200%, as the guest's Yes and No did in their card (2026-11-29).
const PAIR =
  '<div id="box" style="width: 150px; border: 1px solid #555"><div style="display: flex; gap: 10px"><label id="yes" style="flex: none; box-sizing: border-box; width: 4rem; margin: 0; padding: 0; border: 1px solid #555">Yes</label><label id="no" style="flex: none; box-sizing: border-box; width: 4rem; margin: 0; padding: 0; border: 1px solid #555">No</label></div></div>';

test("a control that runs past its box with large text only is reported once, with large text", async ({ page }) => {
  await open(page, { body: PAIR });
  expect(await layoutProblems(page)).toEqual(["with text at 200%: control past its box: #no, 116 px past #box"]);
});

// The box is 40% of the screen: the pair runs 10 px past it at 320 px, and further with text at 200%. One fault, one line.
test("a control past its box is said once, though its distance changes with the setup", async ({ page }) => {
  await open(page, { body: PAIR.replace("width: 150px", "width: 40vw") });
  expect(await layoutProblems(page)).toEqual(["at 320 px wide: control past its box: #no, 10 px past #box"]);
});

test("a control past a box that clips it, with no border and no fill, is past its box", async ({ page }) => {
  await open(page, {
    body: '<div id="clip" style="width: 100px; overflow: hidden"><button id="wide" style="width: 150px; margin: 0">Wide</button></div>',
  });
  expect(await layoutProblems(page)).toContain("control past its box: #wide, 50 px past #clip");
});

// A box that clips sideways only scrolls down (CSS gives it overflow-y: auto): it still cuts the control at its side.
const SIDEWAYS_CLIP = [
  [
    "that clips sideways only",
    '<div id="clip" style="width: 100px; overflow-x: hidden"><button id="wide" style="width: 150px; margin: 0">Wide</button></div>',
  ],
  [
    "drawn, that clips sideways and scrolls down",
    '<div id="clip" style="width: 100px; overflow: hidden auto; border: 1px solid #555"><button id="wide" style="width: 150px; margin: 0">Wide</button></div>',
  ],
] as const;

for (const [what, body] of SIDEWAYS_CLIP)
  test(`a control past the side of a box ${what} is past its box`, async ({ page }) => {
    await open(page, { body });
    expect(await layoutProblems(page)).toContain("control past its box: #wide, 50 px past #clip");
  });

// A sticky control stays in the flow of its box: it is measured as any other.
test("a sticky control wider than its drawn box is past its box", async ({ page }) => {
  await open(page, {
    body: '<div id="box" style="width: 100px; border: 1px solid #555"><button id="wide" style="position: sticky; left: 0; width: 150px; margin: 0">Wide</button></div>',
  });
  expect(await layoutProblems(page)).toContain("control past its box: #wide, 50 px past #box");
});

// The buttons fit their filled track, and the track runs past the card: the buttons are past the card too.
test("a control in a drawn row that runs past its card is past the card", async ({ page }) => {
  await open(page, {
    body: '<div id="card" style="width: 200px; border: 1px solid #555"><div style="display: flex; width: 250px; background: #eee"><button id="one" style="flex: none; width: 120px; margin: 0">One</button><button id="two" style="flex: none; width: 120px; margin: 0">Two</button></div></div>',
  });
  expect(await layoutProblems(page)).toContain("control past its box: #two, 40 px past #card");
});

test("two labels past one box are two faults, each named by its words", async ({ page }) => {
  await open(page, {
    body: '<div id="box" style="width: 50px; border: 1px solid #555"><div style="display: flex"><label style="flex: none; width: 80px">Yes</label><label style="flex: none; width: 80px">No</label></div></div>',
  });
  expect(await layoutProblems(page)).toEqual([
    'control past its box: label "Yes", 30 px past #box',
    'control past its box: label "No", 110 px past #box',
  ]);
});

// More than 1 px past is a fault: a part of a pixel from rounding is not, and a pill 2 px onto its panel's border is.
test("a control 2 px past its drawn box is past it, and one 1 px past is not", async ({ page }) => {
  const pastBy = (px: number) =>
    `<div id="box" style="width: 100px; border: 1px solid #555"><div style="display: flex"><button id="pill" style="flex: none; width: ${100 + px}px; margin: 0">Pill</button></div></div>`;
  const pastLines = async () => (await layoutProblems(page)).filter((line) => line.startsWith("control past its box"));
  await open(page, { body: pastBy(2) });
  expect(await pastLines()).toEqual(["control past its box: #pill, 2 px past #box"]);
  await open(page, { body: pastBy(1) });
  expect(await pastLines()).toEqual([]);
});

const IN_ITS_BOX = [
  [
    "a control past a box with no border and no fill, inside a drawn box that holds it",
    '<div style="width: 200px; border: 1px solid #555"><div style="width: 50px"><button style="width: 150px; margin: 0">Wide</button></div></div>',
  ],
  [
    "a control past the foot of a box that clips sideways and scrolls down",
    '<div style="width: 100px; height: 30px; overflow: hidden auto; border: 1px solid #555"><button style="width: 80px; height: 60px; margin: 0">Tall</button></div>',
  ],
  [
    "a control past the edge of a box that scrolls sideways",
    '<div style="width: 100px; overflow-x: auto; border: 1px solid #555"><div style="display: flex"><button style="flex: none; width: 150px; margin: 0">Wide</button></div></div>',
  ],
  [
    "a sticky control at the top of a box that scrolls down",
    '<div style="width: 120px; height: 60px; overflow: auto; border: 1px solid #555"><div style="height: 200px"><button style="position: sticky; top: 0; margin: 0">Top</button></div></div>',
  ],
  [
    "a control fixed to the screen, inside a drawn box",
    '<div style="width: 100px; height: 40px; border: 1px solid #555"><button style="position: fixed; right: 0; bottom: 0; margin: 0">Top</button></div>',
  ],
  [
    "a close button hung over the corner of its drawn box",
    '<div style="position: relative; width: 150px; margin: 40px 0 0 40px; padding: 8px; border: 1px solid #555">Words<button aria-label="Close" style="position: absolute; top: -12px; left: -12px; width: 24px; height: 24px; margin: 0"></button></div>',
  ],
  [
    "a control in a drawn menu that hangs below its card",
    '<div style="position: relative; width: 150px; height: 40px; border: 1px solid #555"><div style="position: absolute; top: 100%; left: 0; width: 200px; background: #eee"><button style="width: 190px; margin: 0">Item</button></div></div>',
  ],
  [
    "a control flush on the inner edge of its drawn box",
    '<div style="width: 150px; border: 1px solid #555"><button style="width: 150px; margin: 0">Wide</button></div>',
  ],
] as const;

for (const [what, body] of IN_ITS_BOX) {
  test(`${what} is in its box`, async ({ page }) => {
    await open(page, { body });
    expect(await layoutProblems(page)).toEqual([]);
  });
}

// A one-line field whose content box is `room` letters of a monospace font wide, with `example` as its example.
const FIELD = ({ room, example, style = "" }: { room: number; example: string; style?: string }) =>
  `<input id="field" aria-label="Field" placeholder="${example}" style="font: 16px monospace; width: ${room}ch; padding: 0 4px; box-sizing: content-box; ${style}">`;

test("an example as wide as its field is not cut, and one letter more is", async ({ page }) => {
  await open(page, { body: FIELD({ room: 10, example: "0123456789" }) });
  expect(await layoutProblems(page)).toEqual([]);
  await open(page, { body: FIELD({ room: 10, example: "0123456789A" }) });
  expect(await layoutProblems(page)).toEqual([
    expect.stringMatching(/^cut text in a field: #field cuts its example: \d+ px across in \d+ px$/),
  ]);
});

test("an example is measured in the style of its field's example, and in its field's spacing", async ({ page }) => {
  await open(page, { style: "#field::placeholder { letter-spacing: 4px }", body: FIELD({ room: 10, example: "0123456789" }) });
  expect(await layoutProblems(page)).toEqual([expect.stringMatching(/^cut text in a field: #field cuts its example/)]);
  await open(page, { body: FIELD({ room: 10, example: "0123456789", style: "letter-spacing: 4px" }) });
  expect(await layoutProblems(page)).toEqual([expect.stringMatching(/^cut text in a field: #field cuts its example/)]);
});

// The field is 45% of the screen wide: with text at 200% it is cut on a phone, with less room again at 320 px. One
// fault, one line.
test("an example cut only with text at 200% is said once, though its sizes change with the setup", async ({ page }) => {
  await open(page, { body: FIELD({ room: 10, example: "0123456789", style: "width: 45vw; font-size: 1rem" }) });
  expect(await layoutProblems(page)).toEqual([
    expect.stringMatching(/^with text at 200%( at 320 px wide)?: cut text in a field: #field cuts its example: \d+ px across in \d+ px$/),
  ]);
});

test("a text area's example that wraps past its height is cut down, and one that fits its lines is not", async ({ page }) => {
  const area = (rows: number) =>
    `<textarea id="names" aria-label="Names" rows="${rows}" placeholder="For example, Anna and Ben and Carl and Dora and Emil" style="font: 16px serif; width: 120px; resize: none; overflow: hidden"></textarea>`;
  await open(page, { body: area(1) });
  expect(await layoutProblems(page)).toEqual([
    expect.stringMatching(/^cut text in a field: #names cuts its example: \d+ px down in \d+ px$/),
  ]);
  await open(page, { body: area(12) });
  expect(await layoutProblems(page)).toEqual([]);
});

test("a read-only field that cuts its words is reported, with no words of it in the line", async ({ page }) => {
  await open(page, {
    body: '<input id="link" aria-label="Link" readonly value="https://checks.example/?k=made-up-code-in-a-field" style="width: 80px">',
  });
  const found = await layoutProblems(page);
  expect(found).toEqual([expect.stringMatching(/^cut text in a field: #link cuts its words: \d+ px across in 80 px$/)]);
  expect(found.join("\n")).not.toContain("made-up-code");
});

const NOT_CUT = [
  [
    "the words a person typed, past the field",
    '<input id="typed" aria-label="Typed" value="Wolfeschlegelsteinhausenberger" style="width: 60px">',
  ],
  [
    "a field with a value over its example",
    '<input id="typed" aria-label="Typed" value="Ann" placeholder="Type your last name here" style="width: 60px">',
  ],
  [
    "a hidden field's example",
    '<input aria-label="Hidden" placeholder="Type your last name here" style="width: 60px; visibility: hidden">',
  ],
  ["an inert field's example", '<div inert><input aria-label="Inert" placeholder="Type your last name here" style="width: 60px"></div>'],
  ["a day box", '<input type="date" aria-label="Day" style="width: 60px">'],
] as const;

for (const [what, body] of NOT_CUT) {
  test(`${what} is not cut`, async ({ page }) => {
    await open(page, { body });
    expect((await layoutProblems(page)).filter((line) => line.includes("cut text in a field"))).toEqual([]);
  });
}

test("an example cut behind an open modal dialog is not reported, and the same example with the dialog shut is", async ({ page }) => {
  const body =
    '<input id="behind" aria-label="Behind" placeholder="Type your last name here" style="width: 60px"><dialog id="modal"><p>A question</p></dialog>';
  const cutLines = async () => (await layoutProblems(page)).filter((line) => line.includes("cut text in a field"));
  await open(page, { body });
  expect(await cutLines()).toEqual([expect.stringMatching(/^cut text in a field: #behind cuts its example/)]);
  await open(page, { body, script: "document.getElementById('modal').showModal()" });
  expect(await cutLines()).toEqual([]);
});

test("words for a screen reader only, in a box of 1 px, are not measured", async ({ page }) => {
  await open(page, {
    body: '<span style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; color: #fff">Words for a screen reader only</span>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// Only the pixels under the words count: the corners of the words' box lie outside a round backing.
test("words on a round backing are measured against the backing", async ({ page }) => {
  await open(page, {
    body: '<span id="badge" style="display: inline-block; width: 20px; height: 20px; border-radius: 50%; background: #5b3a1a; color: #fff8e7; text-align: center; line-height: 19px">+</span>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// The corner art is fixed to the screen and see-through over the card: a person scrolls words out from under it.
test("words under see-through fixed art in one screenful, and clear in the next, can be read", async ({ page }) => {
  await open(page, {
    body: '<p id="under" style="position: absolute; top: 85vh; left: 16px; margin: 0; color: #6f6f6f">Words under the corner</p><div style="height: 300vh"></div><div aria-hidden="true" style="position: fixed; left: 0; bottom: 0; width: 100%; height: 25vh; background: #000; opacity: 0.12; pointer-events: none"></div>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// The planted page above holds a hyphen break only when the word wraps there: this says it does.
test("the hyphenated word of the planted page wraps at its hyphen", async ({ page }) => {
  await open(page, { body: '<p id="hyphen" style="width: 90px; font: 16px serif">Our well-known supper</p>' });
  const lines = await page.locator("#hyphen").evaluate((p) => {
    const range = document.createRange();
    const text = p.firstChild as Text;
    const start = (text.textContent ?? "").indexOf("well-known");
    range.setStart(text, start);
    range.setEnd(text, start + "well-known".length);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  });
  expect(lines).toBe(2);
});

// Words that `color` does not paint: drawn with a gradient, or as an outline. Each is measured by what draws it.
test("dark words drawn with a gradient can be read", async ({ page }) => {
  await open(page, { body: `<p style="${GRADIENT("#222, #444")}">Words drawn with a gradient</p>` });
  expect(await layoutProblems(page)).toEqual([]);
});

test("white words with a dark outline, on a white card, can be read", async ({ page }) => {
  await open(page, { body: '<p style="color: #fff; -webkit-text-stroke: 2px #000; font-size: 24px">Outlined words</p>' });
  expect(await layoutProblems(page)).toEqual([]);
});

// A clip-path that cuts away every word, in a box of full size, hides them as a box of 1 px does: for a screen reader only.
test("words that a clip-path hides whole are not measured", async ({ page }) => {
  await open(page, { body: '<p style="clip-path: inset(50%); color: #fff">Words for a screen reader only</p>' });
  expect(await layoutProblems(page)).toEqual([]);
});

test("words that a clip-path cuts in half are measured where they show", async ({ page }) => {
  await open(page, { body: '<p id="half" style="clip-path: inset(0 50% 0 0); color: #bbb">Words cut in half by a clip-path</p>' });
  expect(await layoutProblems(page)).toEqual(["faint words: 1.9  #half"]);
});

// A clip-path does not hide words that a box covers: the browser still finds them under it, so they are reported.
test("words under a box, in a clip-path box, are reported at 1 to 1", async ({ page }) => {
  await open(page, {
    body: `<div style="position: relative; clip-path: inset(0)"><p id="under">Words under a lid</p><p id="under2" style="pointer-events: none">Words under a lid, that take no tap</p><div style="position: absolute; inset: 0; background: #fff"></div></div>`,
  });
  expect(await layoutProblems(page)).toEqual(["faint words: 1.0  #under", "faint words: 1.0  #under2"]);
});

// A name mark of one line ends a long name in "…" (spec 2026-11-25-long-names). The same box with no "…" is a planted
// overflow above. The contrast of such a mark's words is checked on the site's own marks (long-names.spec.ts).
test('words that their box cuts sideways with a "…", its own or an inline box\'s in it, are not an overflow', async ({ page }) => {
  const cut = "width: 80px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis";
  await open(page, {
    body: `<p style="${cut}">A line far too long for its box</p><p style="${cut}"><span>A line far too long for its box</span></p>`,
  });
  expect(await layoutProblems(page)).toEqual([]);
});

test("a decoration that a box clips at the bottom is not an overflow of its words", async ({ page }) => {
  await open(page, { body: `<div style="position: relative; height: 40px; overflow: hidden">Short words${DECORATION}</div>` });
  expect(await layoutProblems(page)).toEqual([]);
});

// The inner box scrolls its last two lines out of sight: they end at its bottom, inside the outer box, so nothing is cut.
test("words that a box scrolls out of sight are not cut off by the box around it", async ({ page }) => {
  await open(page, {
    body: '<div style="height: 60px; overflow: hidden; line-height: 20px">Own words<div style="height: 20px; overflow: auto">One<br>Two<br>Three</div></div>',
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// Words that are not Text nodes: a field's value, a select's choice, and words that the style adds. And an inner box that
// clips only sideways lets its words out below, to the outer box's bottom.
const CUT = [
  [
    "a field's words",
    "field",
    '<div id="field" style="height: 24px; overflow: hidden; line-height: 20px">Name<br><input value="Smith"></div>',
  ],
  [
    "a select's words",
    "sel",
    '<div id="sel" style="height: 24px; overflow: hidden; line-height: 20px">Pick<br><select><option>Turkey</option></select></div>',
  ],
  [
    "words that the style adds",
    "pseudo",
    '<style>#pseudo::after { content: "Words the style adds"; display: block }</style><div id="pseudo" style="height: 20px; overflow: hidden; line-height: 20px">Label</div>',
  ],
  [
    "words of a box that clips only sideways",
    "xclip",
    '<div id="xclip" style="height: 45px; overflow: hidden; line-height: 20px">Own<div style="overflow-x: clip; height: 20px">One<br>Two<br>Three</div></div>',
  ],
  [
    "a textarea's words",
    "ta",
    '<div id="ta" style="height: 24px; overflow: hidden; line-height: 20px">Note<br><textarea rows="2">Hi</textarea></div>',
  ],
  [
    "an input button's words",
    "inbtn",
    '<div id="inbtn" style="height: 24px; overflow: hidden; line-height: 20px">Pick<br><input type="button" value="Send now"></div>',
  ],
  [
    "a button's words",
    "btn",
    '<div id="btn" style="height: 24px; overflow: hidden; line-height: 20px">Pick<br><button>Send now</button></div>',
  ],
  [
    "words that the style adds before a box in the box",
    "descp",
    '<style>#descp .x::before { content: "Words first"; display: block }</style><div id="descp" style="height: 20px; overflow: hidden; line-height: 20px">Label<div class="x"></div></div>',
  ],
  [
    "a counter that the style adds",
    "ctr",
    '<style>#ctr { counter-reset: n 41 } #ctr::after { content: counter(n); display: block; font-size: 40px; line-height: 40px }</style><div id="ctr" style="height: 20px; overflow: hidden; line-height: 20px">Label</div>',
  ],
  [
    "a quote mark that the style adds",
    "oq",
    '<style>#oq::after { content: open-quote; display: block; font-size: 40px; line-height: 40px }</style><div id="oq" style="height: 20px; overflow: hidden; line-height: 20px">Label</div>',
  ],
  [
    "words that the style adds to an inline box",
    "inlp2",
    '<style>#inlp2 .x::after { content: "Words the style adds" }</style><div id="inlp2" style="height: 24px; overflow: hidden; line-height: 20px">Own<br><span class="x"></span></div>',
  ],
  // `overflow` does nothing on an inline box, or on a box with `display: contents`: the box around them clips their lines.
  [
    "words of an inline box styled to clip and cut off with an ellipsis",
    "trunc2",
    '<div id="trunc2" style="height: 24px; overflow: hidden; line-height: 20px">Own<br><span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">Second line cut</span></div>',
  ],
  [
    "lines of an inline box styled to clip",
    "spanhid",
    '<div id="spanhid" style="height: 24px; overflow: hidden; line-height: 20px">Own <span style="overflow: hidden">one<br>two<br>three</span></div>',
  ],
  [
    "lines of a box of display: contents styled to clip",
    "dcont",
    '<div id="dcont" style="height: 24px; overflow: hidden; line-height: 20px">Own <div style="display: contents; overflow: hidden">one<br>two<br>three</div></div>',
  ],
] as const;
for (const [what, id, body] of CUT)
  test(`${what}, cut at the bottom of a box that clips, are reported`, async ({ page }) => {
    await open(page, { body });
    const found = await layoutProblems(page);
    const cut = new RegExp(`^(with text at 200%: )?overflow: #${id} runs \\d+ px past its box$`);
    expect(found.some((line) => cut.test(line))).toBe(true);
    // A control that the box cuts is past its box too.
    for (const line of found) expect(line).toMatch(new RegExp(`${cut.source}|^control past its box: [\\w.]+, \\d+ px past #${id}$`));
  });

// The inline box starts on the line that shows, and its second line is cut.
test("words that the style adds to an inline box, on two lines, are reported at normal text size", async ({ page }) => {
  await open(page, {
    body: '<style>#inlw .x::after { content: "Words\\A the style adds"; white-space: pre }</style><div id="inlw" style="height: 24px; overflow: hidden; line-height: 20px">Own <span class="x"></span></div>',
  });
  expect(await layoutProblems(page)).toContainEqual(expect.stringMatching(/^overflow: #inlw runs \d+ px past its box$/));
});

// The lines and the field are in a block inside the box that scrolls: they end at its bottom too. So do the lines in a
// span inside the box that scrolls, and the lines of an inline-block box that scrolls them itself.
test("words and a field that a box scrolls out of sight, in a block or a span in it, are not cut off by the box around it", async ({
  page,
}) => {
  await open(page, {
    body: `<div style="height: 60px; overflow: hidden; line-height: 20px">Own words<div style="height: 20px; overflow: auto"><p style="margin: 0">One<br>Two<br>Three<br><input value="Smith"></p></div></div>
      <div id="spanscroll" style="height: 60px; overflow: hidden; line-height: 20px">Own words<div style="height: 20px; overflow: auto"><span>One<br>Two<br>Three</span></div></div>
      <div id="ibscroll" style="height: 60px; overflow: hidden; line-height: 20px">Own words<br><span style="display: inline-block; height: 20px; overflow: auto; vertical-align: top">One<br>Two<br>Three</span></div>`,
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// An empty `content: ""` draws a shape, not words. Words in the bottom padding of their box are not cut off.
test("a shape that the style adds, or words that the style adds above their box's bottom padding, are not cut off", async ({ page }) => {
  await open(page, {
    body: `<style>#shape::after { content: ""; display: block; height: 40px } #padded .p::after { content: "Words"; display: block }</style>
      <div id="shape" style="height: 20px; overflow: hidden; line-height: 20px">Label</div>
      <div id="padded" style="height: 40px; overflow: hidden; line-height: 20px">Own<div class="p" style="padding-bottom: 30px"></div></div>`,
  });
  expect(await layoutProblems(page)).toEqual([]);
});

// The bigger word's font stands out of its own line by design, as in a box with one size of words.
test("a line with a bigger word, in a box that clips, is not cut off", async ({ page }) => {
  await open(page, { body: '<p style="overflow: hidden; line-height: 1">Small <span style="font-size: 32px">BIG</span> small</p>' });
  expect(await layoutProblems(page)).toEqual([]);
});

// With normal text the word fits its line, 154 px less the padding of 3rem a side. With large text the padding grows
// to 6rem a side, the line to 58 px, and the word breaks: the padding's growth is no excuse.
test("a word that a padding in rem squeezes with large text is reported", async ({ page }) => {
  await open(page, {
    style: ".card { width: 250px }",
    body: '<div style="padding: 0 3rem"><p id="squeezed" style="font: 16px monospace; overflow-wrap: break-word">Wolfeschlegel</p></div>',
  });
  expect(await layoutProblems(page)).toEqual(['with text at 200%: broken word: "Wolfeschlegel" in #squeezed']);
});

// Playwright's own pictures leave an empty style on a field, as they hide its caret: fields are left out.
test("the checks leave each box's own style as it was", async ({ page }) => {
  await open(page, {
    style: ".card { width: 250px }",
    body: '<div style="padding: 0 3rem"><p style="font: 16px monospace; overflow-wrap: break-word">Wolfeschlegel</p></div>',
  });
  const styles = () =>
    page.evaluate(() => [...document.querySelectorAll(":not(input)")].map((el) => `${el.tagName} ${el.getAttribute("style")}`));
  const before = await styles();
  await layoutProblems(page);
  expect(await styles()).toEqual(before);
});

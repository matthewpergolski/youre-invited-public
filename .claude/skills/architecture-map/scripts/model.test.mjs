// The rules of the architecture-map skill, with made-up models. No browser, no network.
//   node --test <skill>/scripts/model.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { crossings, docMarkdown, END, layout, parseArgs, putBlock, readmeBlock, secretsFrom, START, suggestOrder, titles, toMermaid, validate } from "./model.mjs";

const example = () => JSON.parse(readFileSync(new URL("../assets/example.json", import.meta.url), "utf8"));
const everything = { exists: () => true };

// A small model that is read from code: two parts, one wire.
const small = (change = {}) => ({
  title: "Small",
  views: [{
    id: "today", name: "Today", from: "code",
    lanes: [{ id: "a", title: "A" }, { id: "b", title: "B" }],
    frames: [],
    parts: [
      { id: "one", lane: "a", name: "One", sub: "first", what: "The first part.", knows: "Little.", files: ["src/one.py"] },
      { id: "two", lane: "b", name: "Two", sub: "second", what: "The second part.", knows: "Less.", files: ["src/two.py"] },
    ],
    wires: [{ from: "one", to: "two", label: "calls" }],
    ...change,
  }],
});

test("the bundled example is a good model", () => {
  assert.deepEqual(validate(example(), everything), []);
});

test("a part that is read from code must name a file, and the file must be there", () => {
  const none = small();
  none.views[0].parts[0].files = [];
  assert.match(validate(none, everything).join("\n"), /"one".*names no file/);
  const gone = validate(small(), { exists: (file) => file !== "src/two.py" });
  assert.equal(gone.length, 1);
  assert.match(gone[0], /"two".*src\/two\.py.*not there/);
});

test("people and outside services need no file, and a planned view's parts need none", () => {
  const model = small();
  model.views[0].parts.push({ id: "user", lane: "a", kind: "person", name: "User", sub: "", what: "A person.", knows: "" });
  model.views[0].parts.push({ id: "mail", lane: "b", kind: "outside", name: "Mail", sub: "", what: "A service.", knows: "" });
  assert.deepEqual(validate(model, everything), []);
  const planned = small({ from: "plan" });
  for (const part of planned.views[0].parts) delete part.files;
  assert.deepEqual(validate(planned, { exists: () => false }), []);
});

test("a wire must join two different parts that exist", () => {
  assert.match(validate(small({ wires: [{ from: "one", to: "three" }] }), everything).join("\n"), /wire.*"three".*no such part/);
  assert.match(validate(small({ wires: [{ from: "one", to: "one" }] }), everything).join("\n"), /wire.*itself/);
});

test("ids are not used twice, and a lane or a frame that is named must exist", () => {
  const twice = small();
  twice.views[0].parts[1].id = "one";
  twice.views[0].wires = [];
  assert.match(validate(twice, everything).join("\n"), /"one".*twice/);
  const lane = small();
  lane.views[0].parts[0].lane = "nowhere";
  assert.match(validate(lane, everything).join("\n"), /"one".*lane "nowhere"/);
  const frame = small();
  frame.views[0].parts[0].frame = "ghost";
  assert.match(validate(frame, everything).join("\n"), /"one".*frame "ghost"/);
  const across = small({ frames: [{ id: "f", title: "F", lane: "b" }] });
  across.views[0].parts[0].frame = "f";
  assert.match(validate(across, everything).join("\n"), /"one".*frame "f".*another lane/);
});

test("words that cannot fit their box, and a view too full to read, are refused", () => {
  const long = small();
  long.views[0].parts[0].name = "A name that goes on for much too long";
  assert.match(validate(long, everything).join("\n"), /"one".*name.*too long/);
  const full = small();
  for (let i = 0; i < 30; i++) full.views[0].parts.push({ id: `p${i}`, lane: "a", name: `P${i}`, sub: "", what: "x", knows: "", files: ["src/one.py"] });
  assert.match(validate(full, everything).join("\n"), /more than 24 parts/);
});

test("a secret's value in the model is refused, and the message does not print it", () => {
  const model = small();
  model.views[0].parts[0].knows = "The code is sesame-open-1234.";
  const problems = validate(model, { exists: () => true, secrets: [{ name: "ACCESS_CODE", value: "sesame-open-1234" }] });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /ACCESS_CODE/);
  assert.doesNotMatch(problems[0], /sesame/);
});

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (box, [x, y]) => x > box.x + 0.5 && x < box.x + box.w - 0.5 && y > box.y + 0.5 && y < box.y + box.h - 0.5;
const onEdge = (box, [x, y]) => x >= box.x - 0.5 && x <= box.x + box.w + 0.5 && y >= box.y - 0.5 && y <= box.y + box.h + 0.5 && !inside(box, [x, y]);

test("no box overlaps another, every frame holds its parts, and nothing is outside the drawing", () => {
  const view = example().views[0];
  const drawn = layout(view);
  const boxes = Object.entries(drawn.nodes);
  for (const [a, boxA] of boxes) for (const [b, boxB] of boxes) if (a < b) assert.equal(overlap(boxA, boxB), false, `${a} over ${b}`);
  for (const frame of drawn.frames) {
    for (const part of view.parts.filter((p) => p.frame === frame.id)) {
      const box = drawn.nodes[part.id];
      assert.ok(box.x >= frame.x && box.y >= frame.y && box.x + box.w <= frame.x + frame.w && box.y + box.h <= frame.y + frame.h, `${part.id} in ${frame.id}`);
    }
  }
  for (const [id, box] of boxes) assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= drawn.width && box.y + box.h <= drawn.height, id);
  assert.equal(drawn.lanes.length, 4);
});

test("a wire starts on its first box, ends on its second, and runs straight along or straight up and down", () => {
  const view = example().views[0];
  const drawn = layout(view);
  assert.equal(drawn.wires.length, view.wires.length);
  for (const wire of drawn.wires) {
    assert.ok(onEdge(drawn.nodes[wire.from], wire.pts[0]), `${wire.from} -> ${wire.to} starts off its box`);
    assert.ok(onEdge(drawn.nodes[wire.to], wire.pts.at(-1)), `${wire.from} -> ${wire.to} ends off its box`);
    for (let i = 1; i < wire.pts.length; i++) assert.ok(wire.pts[i][0] === wire.pts[i - 1][0] || wire.pts[i][1] === wire.pts[i - 1][1], `${wire.from} -> ${wire.to} runs at a slant`);
  }
});

// Every point of a wire, sampled along its length: does any fall inside a box that is not one of its ends?
function crossed(drawn, wire) {
  const hit = new Set();
  for (let i = 1; i < wire.pts.length; i++) {
    const [[x1, y1], [x2, y2]] = [wire.pts[i - 1], wire.pts[i]];
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 4));
    for (let s = 0; s <= steps; s++) {
      const point = [x1 + ((x2 - x1) * s) / steps, y1 + ((y2 - y1) * s) / steps];
      for (const [id, box] of Object.entries(drawn.nodes)) if (id !== wire.from && id !== wire.to && inside(box, point)) hit.add(id);
    }
  }
  return [...hit];
}

test("a wire goes round a box that stands between its ends", () => {
  // "left" and "right" sit at the same height, three lanes apart, with "wall" exactly between them.
  const view = {
    id: "v", name: "V", from: "plan",
    lanes: [{ id: "l", title: "L" }, { id: "m", title: "M" }, { id: "r", title: "R" }],
    frames: [],
    parts: [
      { id: "left", lane: "l", name: "Left", sub: "", what: "x", knows: "" },
      { id: "wall", lane: "m", name: "Wall", sub: "", what: "x", knows: "" },
      { id: "right", lane: "r", name: "Right", sub: "", what: "x", knows: "" },
    ],
    wires: [{ from: "left", to: "right" }, { from: "right", to: "left" }],
  };
  const drawn = layout(view);
  for (const wire of drawn.wires) assert.deepEqual(crossed(drawn, wire), [], `${wire.from} -> ${wire.to}`);
});

test("in the example, no wire runs through a box", () => {
  const drawn = layout(example().views[0]);
  for (const wire of drawn.wires) assert.deepEqual(crossed(drawn, wire), [], `${wire.from} -> ${wire.to}`);
});

test("a label is drawn only where its wire has room for it", () => {
  const drawn = layout(small().views[0]);
  const [wire] = drawn.wires;
  assert.equal(wire.label, "calls");
  if (wire.labelAt) {
    const longest = Math.max(...wire.pts.slice(1).map((p, i) => Math.abs(p[0] - wire.pts[i][0])));
    assert.ok(longest >= "calls".length * 6, "the label was placed on a wire too short for it");
  }
  const long = small({ wires: [{ from: "one", to: "two", label: "a label far too long for a gap between two lanes" }] });
  assert.equal(layout(long.views[0]).wires[0].labelAt, null);
});

test("a label never sits on a box", () => {
  const drawn = layout(example().views[0]);
  for (const wire of drawn.wires.filter((one) => one.labelAt)) {
    const half = (wire.label.length * 5.9 + 8) / 2;
    const label = { x: wire.labelAt[0] - half, y: wire.labelAt[1] - 11, w: half * 2, h: 13 };
    for (const [id, box] of Object.entries(drawn.nodes)) assert.equal(overlap(label, box), false, `"${wire.label}" sits on ${id}`);
  }
  // A wire that must leave from below, under a row of two boxes, has no room for its label there or in the short gap.
  const tight = { id: "v", name: "V", from: "plan", lanes: [{ id: "l", title: "L", cols: 2 }, { id: "r", title: "R" }], frames: [],
    parts: [{ id: "a", lane: "l", name: "A", sub: "", what: "x" }, { id: "b", lane: "l", name: "B", sub: "", what: "x" }, { id: "c", lane: "r", name: "C", sub: "", what: "x" }],
    wires: [{ from: "a", to: "c", label: "a long label here" }] };
  const under = layout(tight);
  assert.equal(under.wires[0].labelAt, null);
  assert.deepEqual(crossed(under, under.wires[0]), []);
});

test("the diagram for GitHub names every part and wire, and marks what is built to be swapped", () => {
  const text = toMermaid(example().views[0]);
  assert.match(text, /^flowchart LR/);
  for (const name of ["Reader", "Shop pages", "Sign-in", "Database", "The shop's app, one process", "In the browser"]) assert.ok(text.includes(name), name);
  assert.match(text, /n_pages -->\|"requests"\| n_signin/);
  assert.match(text, /n_signin --> n_routes/);
  assert.match(text, /class n_signin,n_pay,n_db swap/);
  // A quote in a name must not end the label early. A wire's label is in quotes too: a bracket or a pipe in
  // it, bare, stops Mermaid from drawing anything (found by drawing one).
  const quoted = small({ wires: [{ from: "one", to: "two", label: 'a "b" [c] | d' }] });
  quoted.views[0].parts[0].name = 'The "one"';
  const hard = toMermaid(quoted.views[0]);
  assert.ok(hard.includes("The #quot;one#quot;"));
  assert.ok(hard.includes('n_one -->|"a #quot;b#quot; [c] #124; d"| n_two'), hard);
});

test("the doc says it is generated, and lists each view's parts with their files", () => {
  const text = docMarkdown(example(), "docs/architecture.json");
  assert.match(text, /Generated from `docs\/architecture\.json`/);
  assert.match(text, /## Today/);
  assert.match(text, /```mermaid\nflowchart LR/);
  assert.match(text, /\| Sign-in \| The one place that knows who a request is from\. \| `app\/signin\.py` \| One module\./);
  assert.match(text, /## Easy to change, by design/);
});

test("only what is between the two markers of the README is rewritten", () => {
  const block = readmeBlock(example(), "docs/architecture.md");
  assert.ok(block.startsWith(START) && block.endsWith(END));
  assert.match(block, /docs\/architecture\.md/);
  const before = `# Shop\n\nWords above.\n\n${START}\nold diagram\n${END}\n\nWords below.\n`;
  const after = putBlock(before, block);
  assert.ok(after.startsWith("# Shop\n\nWords above.\n\n") && after.endsWith("\n\nWords below.\n"));
  assert.ok(after.includes("flowchart LR") && !after.includes("old diagram"));
  assert.equal(putBlock(after, block), after, "building twice changes nothing");
});

test("a README with no markers, or with one, is an error and not a guess", () => {
  const block = readmeBlock(example(), "docs/architecture.md");
  assert.throws(() => putBlock("# Shop\n\nNo markers here.\n", block), /markers/);
  assert.throws(() => putBlock(`# Shop\n${START}\nhalf\n`, block), /markers/);
  assert.throws(() => putBlock(`${END}\n${START}\n`, block), /markers/);
});

// ---- Added after the independent review. ----

test("a model that is not shaped like one is reported, not crashed on", () => {
  for (const broken of [null, {}, { title: "x", views: [null] }, { title: "x", views: "many" }, { title: "x", views: [{ id: "v", name: "V", lanes: "a", parts: {}, wires: 3 }] }]) {
    const problems = validate(broken, everything);
    assert.ok(Array.isArray(problems) && problems.length > 0, JSON.stringify(broken));
  }
  const bad = small();
  bad.views[0].parts.push(null);
  bad.views[0].wires.push({ from: "one", to: "two", label: 7 });
  const text = validate(bad, everything).join("\n");
  assert.match(text, /a part is not an object/);
  assert.match(text, /label.*must be words/);
});

test("a view with no part, a frame with no part, and a highlight with no part are faults", () => {
  assert.match(validate(small({ parts: [], wires: [] }), everything).join("\n"), /has no part/);
  assert.match(validate(small({ frames: [{ id: "f", title: "F", lane: "a" }] }), everything).join("\n"), /frame "f" has no part/);
  assert.match(validate(small({ highlights: [{ id: "h", name: "H", parts: [] }] }), everything).join("\n"), /highlight "h" names no part/);
});

test("the markers may not be in the model's own words", () => {
  const model = small();
  model.views[0].parts[0].what = `See ${START} for more.`;
  assert.match(validate(model, everything).join("\n"), /marker/);
});

test("a short code under a secret-looking name is a secret; a plain setting is not", () => {
  const found = secretsFrom([[".env.local", 'ACCESS_CODE=sesame26\nADMIN_CODE="k9x2pq"\nPORT=8080\nNODE_ENV=production\nSITE_NAME=dev\nSHARE_LINK=https://example.test/?k=sesame26&x=1\n# COMMENT_KEY=notasecret\nLONG_PLAIN_SETTING=a-value-of-some-length\nAPI_KEY=abc\n']]);
  const values = found.map((one) => one.value);
  for (const secret of ["sesame26", "k9x2pq", "a-value-of-some-length"]) assert.ok(values.includes(secret), secret);
  for (const plain of ["8080", "production", "dev", "notasecret", "abc", "1"]) assert.ok(!values.includes(plain), plain);
  assert.ok(found.every((one) => /\(\.env\.local\)$/.test(one.name)));
  const model = small();
  model.views[0].parts[0].knows = "The code is sesame26.";
  assert.equal(validate(model, { exists: () => true, secrets: found }).length, 1);
});

const inDrawing = (drawn) => {
  for (const wire of drawn.wires) for (const [x, y] of wire.pts) assert.ok(x >= 0 && x <= drawn.width && y >= 0 && y <= drawn.height, `${wire.from} -> ${wire.to} leaves the drawing at ${x},${y} (${drawn.width} by ${drawn.height})`);
};

test("a wire that runs beside the last lane stays inside the drawing", () => {
  // Three parts in one lane, the only lane: the first talks to the third, round the second.
  const view = { id: "v", name: "V", from: "plan", lanes: [{ id: "only", title: "Only" }], frames: [],
    parts: ["top", "mid", "low"].map((id) => ({ id, lane: "only", name: id, sub: "", what: "x" })),
    wires: [{ from: "top", to: "low" }] };
  const drawn = layout(view);
  inDrawing(drawn);
  assert.deepEqual(crossed(drawn, drawn.wires[0]), []);
  inDrawing(layout(example().views[0]));
});

test("many wires through one gap each get a way of their own, clear of the boxes", () => {
  const count = 9;
  const view = { id: "v", name: "V", from: "plan", lanes: [{ id: "l", title: "L" }, { id: "r", title: "R" }], frames: [],
    parts: [...Array(count).keys()].flatMap((i) => [{ id: `l${i}`, lane: "l", name: `L${i}`, sub: "", what: "x" }, { id: `r${i}`, lane: "r", name: `R${i}`, sub: "", what: "x" }]),
    // Each left box talks to a right box at another height, so every wire has an upright run in the gap.
    wires: [...Array(count).keys()].map((i) => ({ from: `l${i}`, to: `r${(i + 4) % count}` })) };
  const drawn = layout(view);
  const uprights = drawn.wires.map((wire) => wire.pts.find((point, index) => index > 0 && point[0] === wire.pts[index - 1][0])[0]);
  assert.equal(new Set(uprights).size, count, `the upright runs share a place: ${uprights}`);
  const gapStart = drawn.lanes[0].x + drawn.lanes[0].w;
  const gapEnd = drawn.lanes[1].x;
  for (const x of uprights) assert.ok(x >= gapStart + 10 && x <= gapEnd - 10, `${x} is not clear of the boxes (${gapStart} to ${gapEnd})`);
  inDrawing(drawn);
});

test("two ids that clean to the same name stay two boxes in the diagram for GitHub", () => {
  const view = small().views[0];
  view.parts[0].id = "a-b";
  view.parts[1].id = "a?b";
  view.wires = [{ from: "a-b", to: "a?b" }];
  const text = toMermaid(view);
  const [, from, to] = /^ {2}(n_\w+) --> (n_\w+)$/m.exec(text);
  assert.notEqual(from, to);
  assert.equal(text.split("\n").filter((line) => line.includes('["One"]') || line.includes('["Two"]')).length, 2);
});

test("the markers count only as whole lines outside a code block, and the README keeps its line endings", () => {
  const block = readmeBlock(example(), "docs/architecture.md");
  const fenced = `# Shop\n\n\`\`\`\n${START}\n${END}\n\`\`\`\n\nHow to: put ${START} in your README.\n\n${START}\nold\n${END}\n\nEnd.\n`;
  const after = putBlock(fenced, block);
  assert.ok(after.includes(`\`\`\`\n${START}\n${END}\n\`\`\``), "the example in the code block was touched");
  assert.ok(after.includes(`How to: put ${START} in your README.`));
  assert.ok(!after.includes("\nold\n") && after.endsWith("\n\nEnd.\n"));
  const windows = `# Shop\r\n\r\n${START}\r\nold\r\n${END}\r\n\r\nEnd.\r\n`;
  const kept = putBlock(windows, block);
  assert.ok(!/[^\r]\n/.test(kept), "a line of the block has a bare line ending");
  assert.equal(putBlock(kept, block), kept);
});

test("the command's options are read before anything is written", () => {
  assert.deepEqual(parseArgs(["m.json", "--doc", "d.md", "--readme", "R.md", "--check"]), { model: "m.json", root: null, html: null, doc: "d.md", readme: "R.md", fragment: false, check: true, suggestOrder: null });
  for (const bad of [[], ["--doc", "d.md"], ["m.json", "--doc", "--readme", "R.md"], ["m.json", "--doc"], ["m.json", "--readme", "R.md"], ["m.json", "--wat"], ["m.json", "extra.json"]]) {
    assert.throws(() => parseArgs(bad), /Usage|needs|not an option|one model/, JSON.stringify(bad));
  }
});

// ---- Added after the developer's look: "the lines do get crossed sometimes". ----

test("two wires on one side of a box each have a place of their own on it", () => {
  const view = example().views[0];
  const drawn = layout(view);
  const places = new Map();
  for (const wire of drawn.wires) {
    for (const [id, point] of [[wire.from, wire.pts[0]], [wire.to, wire.pts.at(-1)]]) {
      const key = `${id} ${point.join(",")}`;
      assert.ok(!places.has(key), `${places.get(key)} and ${wire.from} -> ${wire.to} meet ${id} at one point`);
      places.set(key, `${wire.from} -> ${wire.to}`);
    }
  }
});

test("crossings are counted: a wire over a wire, and two wires along one line", () => {
  const cross = [{ pts: [[0, 10], [100, 10]] }, { pts: [[50, 0], [50, 20]] }];
  const meet = [{ pts: [[0, 10], [100, 10]] }, { pts: [[50, 10], [50, 40]] }]; // one ends on the other: a joint, not a crossing
  const along = [{ pts: [[0, 10], [100, 10]] }, { pts: [[40, 10], [160, 10]] }];
  const apart = [{ pts: [[0, 10], [100, 10]] }, { pts: [[0, 30], [100, 30]] }];
  assert.deepEqual([cross, meet, along, apart].map(crossings), [1, 0, 1, 0]);
});

test("wires that share a gap are put in the order that crosses least", () => {
  // Each left box talks to the right box one row down. Taken in the order they are written, the first wire's
  // way would lie under the second's; in the other order nothing crosses.
  const rows = [0, 1, 2, 3];
  const view = { id: "v", name: "V", from: "plan", lanes: [{ id: "l", title: "L" }, { id: "r", title: "R" }], frames: [],
    parts: rows.flatMap((i) => [{ id: `l${i}`, lane: "l", name: `L${i}`, sub: "", what: "x" }, { id: `r${i}`, lane: "r", name: `R${i}`, sub: "", what: "x" }]),
    wires: [0, 1, 2].map((i) => ({ from: `l${i}`, to: `r${i + 1}` })) };
  assert.equal(crossings(layout(view).wires), 0);
  const up = { ...view, wires: [1, 2, 3].map((i) => ({ from: `l${i}`, to: `r${i - 1}` })) };
  assert.equal(crossings(layout(up).wires), 0);
});

test("in the example, no wire crosses another, and the layout says how many do", () => {
  const drawn = layout(example().views[0]);
  assert.equal(crossings(drawn.wires), 0);
  assert.equal(drawn.crossings, 0);
});

test("when two wires must cross whatever the order of the ways, the layout says so", () => {
  // Left boxes one above the other, each talking to the right box at the other height: an X.
  const view = { id: "v", name: "V", from: "plan", lanes: [{ id: "l", title: "L" }, { id: "r", title: "R" }], frames: [],
    parts: ["l0", "l1"].map((id) => ({ id, lane: "l", name: id, sub: "", what: "x" })).concat(["r0", "r1"].map((id) => ({ id, lane: "r", name: id, sub: "", what: "x" }))),
    wires: [{ from: "l0", to: "r1" }, { from: "l1", to: "r0" }] };
  assert.ok(layout(view).crossings >= 1);
});

// ---- Added after the second review. ----

test("a setting's value is read as a settings file means it: quotes, and a comment after it", () => {
  const found = secretsFrom([[".env", 'API_KEY="abcdef ghij" # the real one\nTOKEN=plain-token-1 # note\nPASSWORD=\'single quoted\'\nHASH_KEY=abc#def12\nexport SECRET_CODE="expo-rt-99"\n']]).map((one) => one.value);
  for (const secret of ["abcdef ghij", "plain-token-1", "single quoted", "abc#def12", "expo-rt-99"]) assert.ok(found.includes(secret), `${secret} in ${JSON.stringify(found)}`);
  assert.ok(!found.some((value) => value.includes("note") || value.includes("the real one")), JSON.stringify(found));
});

test("an id must be words, a highlight's parts a list, and a lane has one column or two", () => {
  const numbered = small();
  numbered.views[0].parts[0].id = 7;
  numbered.views[0].wires = [];
  assert.match(validate(numbered, everything).join("\n"), /id.*must be words/);
  const objects = small();
  objects.views[0].parts[0].id = { a: 1 };
  objects.views[0].parts[1].id = { b: 2 };
  objects.views[0].wires = [];
  assert.match(validate(objects, everything).join("\n"), /id.*must be words/);
  assert.match(validate(small({ highlights: [{ id: "h", name: "H", parts: "one" }] }), everything).join("\n"), /highlight "h".*not a list/);
  const three = small();
  three.views[0].lanes[0].cols = 3;
  assert.match(validate(three, everything).join("\n"), /lane "a".*one column or two/);
});

test("a marker that is indented as code is not a place to write", () => {
  const block = readmeBlock(example(), "docs/architecture.md");
  const readme = `# Shop\n\nAn example:\n\n    ${START}\n    ${END}\n\n${START}\nold\n${END}\n`;
  const after = putBlock(readme, block);
  assert.ok(after.includes(`    ${START}\n    ${END}`), "the indented example was touched");
  assert.ok(!after.includes("\nold\n"));
});

test("an option given twice is refused", () => {
  assert.throws(() => parseArgs(["m.json", "--doc", "a.md", "--doc", "b.md"]), /twice/);
  assert.throws(() => parseArgs(["m.json", "--check", "--check"]), /twice/);
});

test("looking for the best order of the wires has a limit, so a full drawing is still made at once", () => {
  // Four lanes with six wires through each gap: without a limit this would try every order of each, three times over.
  const lanes = ["a", "b", "c", "d"];
  const view = { id: "v", name: "V", from: "plan", lanes: lanes.map((id) => ({ id, title: id })), frames: [],
    parts: lanes.flatMap((lane) => [...Array(6).keys()].map((i) => ({ id: `${lane}${i}`, lane, name: `${lane}${i}`, sub: "", what: "x" }))),
    wires: [0, 1, 2].flatMap((gap) => [...Array(6).keys()].map((i) => ({ from: `${lanes[gap]}${i}`, to: `${lanes[gap + 1]}${(i * 5 + 2) % 6}` }))) };
  const started = Date.now();
  const drawn = layout(view);
  assert.ok(Date.now() - started < 1500, `it took ${Date.now() - started} ms`);
  assert.ok(drawn.tries <= 1500, `it drew the wires ${drawn.tries} times`);
  inDrawing(drawn);
});

// ---- Added with the fix for a wire and a label on top of a frame's title. ----

// A wire from the first lane to the third, across a lane whose only part sits in a frame at the top.
const acrossAFrame = (label) => ({ id: "v", name: "V", from: "plan",
  lanes: [{ id: "a", title: "A" }, { id: "b", title: "The lane in the middle" }, { id: "c", title: "C" }],
  frames: [{ id: "f", title: "A frame with a title", lane: "b" }],
  parts: [{ id: "a1", lane: "a", name: "A1", sub: "", what: "x" }, { id: "m", lane: "b", frame: "f", name: "M", sub: "", what: "x" }, { id: "c1", lane: "c", name: "C1", sub: "", what: "x" }],
  wires: [{ from: "a1", to: "c1", ...(label ? { label } : {}) }] });

// Every level run of every wire, as [x1, x2, y].
const levelRuns = (drawn) => drawn.wires.flatMap((wire) => wire.pts.slice(1).map((point, i) => [wire.pts[i], point]).filter(([p, q]) => p[1] === q[1]).map(([p, q]) => [Math.min(p[0], q[0]), Math.max(p[0], q[0]), p[1]]));

function clearOfTitles(drawn) {
  for (const frame of drawn.frames) {
    for (const [x1, x2, y] of levelRuns(drawn)) {
      const over = x1 < frame.x + frame.w && frame.x < x2;
      assert.ok(!(over && y >= frame.y - 3 && y <= frame.y + 30), `a wire runs at ${y}, along the title of the frame "${frame.id}" (${frame.y - 3} to ${frame.y + 30})`);
    }
  }
  for (const wire of drawn.wires) {
    if (!wire.labelAt) continue;
    const half = (wire.label.length * 6.3 + 8) / 2; // as wide as the page writes it when its wire is selected
    const [x, y] = wire.labelAt;
    for (const title of titles(drawn)) {
      const hit = x - half < title.x + title.w && title.x < x + half && y - 11 < title.y + title.h && title.y < y + 2;
      assert.ok(!hit, `the label "${wire.label}" lies on the title "${title.words}"`);
    }
  }
}

test("a wire that crosses a lane does not run along a frame's title", () => {
  clearOfTitles(layout(acrossAFrame()));
});

test("a label is not drawn on a frame's title or a lane's title", () => {
  const drawn = layout(acrossAFrame("saves a preference"));
  clearOfTitles(drawn);
  inDrawing(drawn);
});

test("the titles of a drawing are where the page writes them", () => {
  const drawn = layout(acrossAFrame());
  const found = titles(drawn);
  assert.deepEqual(found.map((one) => one.words), ["A", "The lane in the middle", "C", "A frame with a title"]);
  // The page writes a lane's title from the lane's left edge, on the line at 26, in letters 11 high.
  drawn.lanes.forEach((lane, i) => {
    assert.equal(found[i].x, lane.x);
    assert.ok(found[i].y <= 16 && found[i].y + found[i].h >= 28, `the lane title's box (${found[i].y} to ${found[i].y + found[i].h}) does not cover its line of words`);
    assert.ok(found[i].w >= lane.title.length * 7.5, "a lane's title is in wide capitals");
  });
  // And a frame's title 12 in from the frame's left edge, on the line 20 under its top, cut to the frame's width.
  const frame = drawn.frames[0];
  const title = found[3];
  assert.equal(title.x, frame.x + 12);
  assert.ok(title.y <= frame.y + 10 && title.y + title.h >= frame.y + 22);
  assert.ok(title.w <= frame.w - 24);
  const long = titles(layout({ ...acrossAFrame(), frames: [{ id: "f", title: "A frame with a title that is far too long for a frame so narrow", lane: "b" }] }))[3];
  assert.equal(long.w, frame.w - 24);
});

test("the page still writes the titles where the layout takes them to be", () => {
  // The layout cannot see the page. If the page moves a title, this fails, and `titles` in model.mjs moves with it.
  const page = readFileSync(new URL("../assets/page.html", import.meta.url), "utf8");
  assert.ok(page.includes('svg("text", { x: lane.x, y: 26, class: "lane-title" }'), "the lane title's place in page.html changed");
  assert.ok(page.includes('svg("text", { x: frame.x + 12, y: frame.y + 20, class: "frame-title" }'), "the frame title's place in page.html changed");
  assert.ok(page.includes("cut(frame.title, frame.w - 24, 7)"), "the cut of a long frame title in page.html changed");
});

test("a wire to the next row of one lane does not run along the title of a frame that starts there", () => {
  // A loose part beside another, and under them a frame: the wire's level run used to lie in the frame's title.
  const view = { id: "v", name: "V", from: "plan", lanes: [{ id: "l", title: "Lane", cols: 2 }], frames: [{ id: "f", title: "Frame title", lane: "l" }],
    parts: [{ id: "filler", lane: "l", name: "Filler", sub: "", what: "x" }, { id: "loose", lane: "l", name: "Loose", sub: "", what: "x" }, { id: "inside", lane: "l", frame: "f", name: "Inside", sub: "", what: "x" }],
    wires: [{ from: "loose", to: "inside", label: "call" }] };
  const drawn = layout(view);
  clearOfTitles(drawn);
  inDrawing(drawn);
  // The other way round, and from a frame down to a frame.
  clearOfTitles(layout({ ...view, wires: [{ from: "inside", to: "loose", label: "call" }] }));
  const two = { ...view, frames: [{ id: "f", title: "Frame title", lane: "l" }, { id: "g", title: "Another frame", lane: "l" }],
    parts: [{ id: "a", lane: "l", frame: "f", name: "A", sub: "", what: "x" }, { id: "b", lane: "l", frame: "f", name: "B", sub: "", what: "x" }, { id: "c", lane: "l", frame: "g", name: "C", sub: "", what: "x" }],
    wires: [{ from: "b", to: "c", label: "call" }] };
  clearOfTitles(layout(two));
});

test("the example and the X are still drawn clear of every title", () => {
  for (const view of example().views) clearOfTitles(layout(view));
});

// ---- Added with the search for a better order of the parts. ----

const theX = () => ({ id: "v", name: "V", from: "plan", lanes: [{ id: "l", title: "L" }, { id: "r", title: "R" }], frames: [],
  parts: ["l0", "l1"].map((id) => ({ id, lane: "l", name: id, sub: "", what: "x" })).concat(["r0", "r1"].map((id) => ({ id, lane: "r", name: id, sub: "", what: "x" }))),
  wires: [{ from: "l0", to: "r1" }, { from: "l1", to: "r0" }] });

test("the search for an order parts the X, and its order really gives that count", () => {
  const view = theX();
  const found = suggestOrder(view, { seconds: 5 });
  assert.ok(found.before >= 1);
  assert.equal(found.after, 0);
  // The same parts, each in its own lane, in another order.
  assert.deepEqual([...found.order].sort(), view.parts.map((part) => part.id).sort());
  const byId = new Map(view.parts.map((part) => [part.id, part]));
  assert.equal(layout({ ...view, parts: found.order.map((id) => byId.get(id)) }).crossings, 0);
  assert.deepEqual(view.parts.map((part) => part.id), ["l0", "l1", "r0", "r1"], "the model it was given is not changed");
});

test("with no time, the search gives back the order it was given", () => {
  const view = theX();
  const found = suggestOrder(view, { seconds: 0 });
  assert.deepEqual(found.order, ["l0", "l1", "r0", "r1"]);
  assert.equal(found.after, found.before);
});

test("the search stops at its time limit on a drawing that is full", () => {
  const lanes = ["a", "b", "c", "d"];
  const view = { id: "v", name: "V", from: "plan", lanes: lanes.map((id) => ({ id, title: id })), frames: [],
    parts: lanes.flatMap((lane) => [...Array(6).keys()].map((i) => ({ id: `${lane}${i}`, lane, name: `${lane}${i}`, sub: "", what: "x" }))),
    wires: [0, 1, 2].flatMap((gap) => [...Array(6).keys()].map((i) => ({ from: `${lanes[gap]}${i}`, to: `${lanes[gap + 1]}${(i * 5 + 2) % 6}` }))) };
  // One drawing of this view takes a good part of a second. The limit counts the first drawing and the last.
  const one = Date.now();
  layout(view);
  const single = Date.now() - one;
  const started = Date.now();
  const found = suggestOrder(view, { seconds: 1 });
  const took = Date.now() - started;
  assert.ok(took < 1000 + single, `it took ${took} ms for a limit of 1000 (one drawing takes ${single})`);
  assert.ok(found.after <= found.before);
  // With no time at all it makes the one drawing it needs to count, and nothing more.
  const again = Date.now();
  assert.equal(suggestOrder(view, { seconds: 0 }).tries, 0);
  assert.ok(Date.now() - again < single * 2 + 100);
});

test("a wire does not run on the very edge of a frame's title either", () => {
  // Here the free height nearest to the wire's end is exactly three under a frame's top: the edge of the band.
  const view = { id: "v", name: "V", from: "plan",
    lanes: [{ id: "a", title: "A" }, { id: "b", title: "B", cols: 2 }, { id: "c", title: "C" }],
    frames: [{ id: "fa", title: "FA", lane: "a" }, { id: "b1", title: "B1", lane: "b" }, { id: "b2", title: "B2", lane: "b" }, { id: "fc", title: "FC", lane: "c" }],
    parts: [{ id: "a", lane: "a", frame: "fa" }, { id: "b1a", lane: "b", frame: "b1" }, { id: "b2a", lane: "b", frame: "b2" }, { id: "b1b", lane: "b", frame: "b1", wide: true }, { id: "c1", lane: "c", frame: "fc" }, { id: "c2", lane: "c", frame: "fc" }, { id: "c3", lane: "c", frame: "fc" }]
      .map((part) => ({ ...part, name: part.id, sub: "", what: "x" })),
    wires: [{ from: "a", to: "c3" }] };
  clearOfTitles(layout(view));
});

test("the time limit of the search counts the drawing before it and the drawing after", () => {
  // A clock that the test moves: 400 ms pass while the first drawing is made, and 100 ms at each later look at it.
  const lanes = ["a", "b", "c", "d"];
  const view = { id: "v", name: "V", from: "plan", lanes: lanes.map((id) => ({ id, title: id })), frames: [],
    parts: lanes.flatMap((lane) => [...Array(6).keys()].map((i) => ({ id: `${lane}${i}`, lane, name: `${lane}${i}`, sub: "", what: "x" }))),
    wires: [0, 1, 2].flatMap((gap) => [...Array(6).keys()].map((i) => ({ from: `${lanes[gap]}${i}`, to: `${lanes[gap + 1]}${(i * 5 + 2) % 6}` }))) };
  // The test's own clock. Time passes while a drawing is made: 400 ms for a full one, 100 ms for one made while looking.
  let time = 0;
  let drawings = [];
  const now = () => time;
  const draw = (one, options = {}) => {
    time += options.limit ? 100 : 400;
    drawings.push(options.limit ? "look" : "full");
    return layout(one, options);
  };
  const found = suggestOrder(view, { seconds: 1, now, draw });
  // Of 1000 ms, 400 went on the first drawing and 400 are kept for the last. That leaves 200 ms: two looks, no more.
  assert.equal(found.tries, 2);
  assert.deepEqual(drawings.slice(0, 3), ["full", "look", "look"]);
  assert.ok(time <= 1000, `the clock stood at ${time} ms at the end, for a limit of 1000`);
  // A limit too short for a drawing before and one after: no looking at all, and the one drawing that gives the count.
  time = 0;
  drawings = [];
  assert.equal(suggestOrder(view, { seconds: 0.5, now, draw }).tries, 0);
  assert.deepEqual(drawings, ["full"]);
});

test("the option for the search takes a number of seconds, or none", () => {
  assert.equal(parseArgs(["m.json", "--suggest-order"]).suggestOrder, 10);
  assert.equal(parseArgs(["m.json", "--suggest-order", "30"]).suggestOrder, 30);
  assert.equal(parseArgs(["m.json", "--suggest-order", "--html", "a.html"]).suggestOrder, 10);
  assert.equal(parseArgs(["m.json"]).suggestOrder, null);
  assert.throws(() => parseArgs(["m.json", "--suggest-order", "soon"]), /seconds/);
  assert.throws(() => parseArgs(["m.json", "--suggest-order", "--suggest-order"]), /twice/);
});


// The rules of the architecture-map skill that need no browser and no disk: is a model sound, where does each
// box go, how does each wire run, and what is the model as text for GitHub. Everything takes its facts as
// arguments, so `model.test.mjs` can test it with made-up models. The model's form is in ../MODEL.md.

export const START = "<!-- architecture-map:start -->";
export const END = "<!-- architecture-map:end -->";

const MAX_PARTS = 24;
const MAX_NAME = 26;
const MAX_SUB = 44;

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// What is wrong with a model, as plain sentences. An empty list means it can be drawn. It never throws: a model
// that is not shaped like one is a fault to report.
// `exists(file)` says whether a file the model names is there. `secrets` is a list of { name, value }.
export function validate(model, { exists, secrets = [] }) {
  if (!isObject(model)) return ["The model is not an object."];
  const problems = [];
  if (typeof model.title !== "string" || !model.title.trim()) problems.push("The model has no title.");
  if (!Array.isArray(model.views)) problems.push("The model's views are not a list.");
  else if (!model.views.length) problems.push("The model has no view.");
  const viewIds = new Set();
  for (const view of Array.isArray(model.views) ? model.views : []) {
    if (!isObject(view)) {
      problems.push("A view is not an object.");
      continue;
    }
    const where = `View "${typeof view.id === "string" ? view.id : "?"}"`;
    // An id that is not words (a number, an object) cannot be told from another once it is a key.
    const words = (id, what) => {
      if (typeof id === "string" && id.trim()) return true;
      problems.push(`${where}: the id of ${what} must be words.`);
      return false;
    };
    words(view.id, "the view");
    if (viewIds.has(view.id)) problems.push(`${where} is there twice.`);
    viewIds.add(view.id);
    // A list of the view, or nothing with a fault when it is not a list.
    const list = (key) => {
      if (view[key] === undefined) return [];
      if (Array.isArray(view[key])) return view[key];
      problems.push(`${where}: its ${key} are not a list.`);
      return [];
    };
    const lanes = new Set();
    for (const lane of list("lanes")) {
      if (!isObject(lane)) {
        problems.push(`${where}: a lane is not an object.`);
        continue;
      }
      if (!words(lane.id, "a lane")) continue;
      if (lanes.has(lane.id)) problems.push(`${where}: the lane "${lane.id}" is there twice.`);
      lanes.add(lane.id);
      if (lane.cols !== undefined && lane.cols !== 1 && lane.cols !== 2) problems.push(`${where}: the lane "${lane.id}" has one column or two, not ${JSON.stringify(lane.cols)}.`);
    }
    if (!lanes.size) problems.push(`${where} has no lane.`);
    const frames = new Map();
    for (const frame of list("frames")) {
      if (!isObject(frame)) {
        problems.push(`${where}: a frame is not an object.`);
        continue;
      }
      if (!words(frame.id, "a frame")) continue;
      if (frames.has(frame.id)) problems.push(`${where}: the frame "${frame.id}" is there twice.`);
      frames.set(frame.id, frame.lane);
      if (!lanes.has(frame.lane)) problems.push(`${where}: the frame "${frame.id}" is in the lane "${frame.lane}", and there is no such lane.`);
    }
    const parts = new Set();
    const framed = new Set();
    const all = list("parts");
    if (all.length > MAX_PARTS) problems.push(`${where} has more than ${MAX_PARTS} parts. A drawing that full cannot be read: pick a level, or split the view.`);
    for (const part of all) {
      if (!isObject(part)) {
        problems.push(`${where}: a part is not an object.`);
        continue;
      }
      if (!words(part.id, "a part")) continue;
      const who = `${where}: the part "${part.id}"`;
      if (parts.has(part.id)) problems.push(`${who} is there twice.`);
      parts.add(part.id);
      if (!lanes.has(part.lane)) problems.push(`${who} is in the lane "${part.lane}", and there is no such lane.`);
      if (part.frame !== undefined && part.frame !== null) {
        framed.add(part.frame);
        if (!frames.has(part.frame)) problems.push(`${who} is in the frame "${part.frame}", and there is no such frame.`);
        else if (frames.get(part.frame) !== part.lane) problems.push(`${who} is in the frame "${part.frame}", which is in another lane.`);
      }
      if (typeof part.name !== "string" || !part.name.trim()) problems.push(`${who} has no name.`);
      else if (part.name.length > MAX_NAME) problems.push(`${who}: its name is too long for its box (${MAX_NAME} characters at most).`);
      if (typeof (part.sub ?? "") !== "string" || (part.sub || "").length > MAX_SUB) problems.push(`${who}: the line under its name is too long for its box (${MAX_SUB} characters at most).`);
      if (typeof part.what !== "string" || !part.what.trim()) problems.push(`${who} does not say what it is.`);
      const files = Array.isArray(part.files) ? part.files : [];
      if (part.files !== undefined && !Array.isArray(part.files)) problems.push(`${who}: its files are not a list.`);
      if (view.from === "code") {
        // A person and an outside service are not in the repo. Every other part of a view that is read from the code is.
        if ((part.kind || "part") === "part" && !files.length) problems.push(`${who} names no file. A part that is read from the code names the files it stands for.`);
        for (const file of files) if (typeof file !== "string" || !exists(file)) problems.push(`${who} names ${file}, which is not there.`);
      }
    }
    if (!parts.size) problems.push(`${where} has no part.`);
    for (const id of frames.keys()) if (!framed.has(id)) problems.push(`${where}: the frame "${id}" has no part. A frame is drawn round its parts.`);
    for (const wire of list("wires")) {
      if (!isObject(wire)) {
        problems.push(`${where}: a wire is not an object.`);
        continue;
      }
      for (const end of [wire.from, wire.to]) if (!parts.has(end)) problems.push(`${where}: a wire names "${end}", and there is no such part.`);
      if (wire.from === wire.to) problems.push(`${where}: a wire joins "${wire.from}" to itself.`);
      if (wire.label !== undefined && typeof wire.label !== "string") problems.push(`${where}: the label of the wire from "${wire.from}" to "${wire.to}" must be words.`);
    }
    for (const mark of list("highlights")) {
      if (!isObject(mark)) {
        problems.push(`${where}: a highlight is not an object.`);
        continue;
      }
      if (!words(mark.id, "a highlight")) continue;
      if (mark.parts !== undefined && !Array.isArray(mark.parts)) problems.push(`${where}: the parts of the highlight "${mark.id}" are not a list.`);
      const named = Array.isArray(mark.parts) ? mark.parts : [];
      if (!named.length) problems.push(`${where}: the highlight "${mark.id}" names no part.`);
      for (const id of named) if (!parts.has(id)) problems.push(`${where}: the highlight "${mark.id}" names "${id}", and there is no such part.`);
    }
  }
  const text = JSON.stringify(model);
  // The next build looks for these two lines in the README. In the diagram's own words they would be found twice.
  if (text.includes(START) || text.includes(END)) problems.push("The model holds one of the README's markers in its words. Take it out.");
  // Never print the secret: only its name.
  for (const secret of secrets) if (secret.value && text.includes(secret.value)) problems.push(`The model holds the value of ${secret.name}. Take it out.`);
  return problems;
}

// The values in a repo's local settings files that must never be in a drawing. `files` is a list of
// [file name, its text]. A name that looks like a secret's makes a short value count too.
const SECRET_NAME = /(SECRET|TOKEN|PASSWORD|PASSWD|KEY|CODE|CREDENTIAL|AUTH)/i;
const PLAIN = new Set(["true", "false", "yes", "no", "on", "off", "none", "null", "production", "development", "preview", "test", "local", "localhost"]);

// A setting's value as a settings file means it: what is inside a pair of quotes, or else the words up to a
// comment (a "#" after a space). A "#" inside a bare value is part of it.
function settingValue(raw) {
  const text = raw.trim();
  const quoted = /^(["'])((?:\\.|(?!\1).)*)\1/.exec(text);
  if (quoted) return quoted[2];
  return text.replace(/\s+#.*$/, "").trim();
}

export function secretsFrom(files) {
  const found = new Map();
  const add = (value, name) => {
    if (!found.has(value)) found.set(value, name);
  };
  for (const [file, text] of files) {
    for (const line of text.split(/\r?\n/)) {
      const [, key, raw] = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line) || [];
      if (!key) continue; // a comment, or not a setting
      const value = settingValue(raw);
      const name = `${key} (${file})`;
      const least = SECRET_NAME.test(key) ? 6 : 12;
      if (value.length >= least && !PLAIN.has(value.toLowerCase()) && !/^\d+$/.test(value)) add(value, name);
      // In a link, the secret is the code after the "?".
      for (const [, code] of value.matchAll(/[?&][^=&]+=([^&#]{6,})/g)) add(code, name);
    }
  }
  return [...found].map(([value, name]) => ({ name, value }));
}

// The drawing's measures. A lane is a column; a lane with "cols": 2 holds two narrow boxes side by side.
const G = { pad: 20, top: 44, gapX: 60, gapY: 22, boxH: 64, wide: 200, narrow: 150, colGap: 20, framePad: 16, frameTop: 30, way: 8, wayEdge: 14 };

// Where everything goes: { width, height, lanes, frames, nodes: { id: box }, wires }.
// It is done twice: once to learn how many wires want a way of their own through each gap, and once more with
// each gap as wide as its wires need. Which way a wire takes does not depend on how wide a gap is.
// `limit` is how many times the wires may be drawn while the best order of their ways is looked for.
export function layout(view, { limit = 1500 } = {}) {
  const lanesOf = view.lanes.length;
  const first = place(view, Array(lanesOf).fill(G.gapX));
  const count = Array(lanesOf).fill(0);
  route(view, first, (gap) => {
    count[gap]++;
    return 0;
  });
  const need = (gap) => 2 * G.wayEdge + G.way * count[gap];
  // The space beside the last lane is there only when a wire runs in it.
  const gaps = count.map((_, gap) => (gap === lanesOf - 1 ? (count[gap] ? need(gap) : 0) : Math.max(G.gapX, need(gap))));
  const placed = place(view, gaps);
  // Wires that share a gap run side by side in it, each in a way of its own, spread about the gap's middle.
  // `order[gap]` says which way the first wire to ask gets, which the second, and so on.
  const order = count.map((n) => [...Array(n).keys()]);
  let tries = 0;
  const draw = () => {
    tries++;
    const asked = Array(lanesOf).fill(0);
    return route(view, placed, (gap) => {
      const lane = placed.lanes[gap];
      return lane.x + lane.w + gaps[gap] / 2 + (order[gap][asked[gap]++] - (count[gap] - 1) / 2) * G.way;
    });
  };
  // For each gap in turn, keep the order of its ways that crosses least. A gap with few wires has every order
  // tried; a fuller one has pairs swapped, which can stop short of the best.
  const orders = (list) => (list.length < 2 ? [list] : list.flatMap((one, index) => orders([...list.slice(0, index), ...list.slice(index + 1)]).map((rest) => [one, ...rest])));
  let wires = draw();
  let fewest = crossings(wires);
  // A limit on the looking: a drawing with many full gaps is made at once, with the best order found so far.
  const LIMIT = limit;
  for (let pass = 0; pass < 3 && fewest > 0 && tries < LIMIT; pass++) {
    let better = false;
    const keep = (tried) => {
      const crossed = crossings(tried);
      if (crossed >= fewest) return false;
      fewest = crossed;
      wires = tried;
      better = true;
      return true;
    };
    order.forEach((ways, gap) => {
      if (ways.length < 2) return;
      if (ways.length <= 6) {
        let best = [...ways];
        for (const tried of orders([...ways])) {
          if (tries >= LIMIT || fewest === 0) break;
          order[gap] = tried;
          if (keep(draw())) best = tried;
        }
        order[gap] = best;
        return;
      }
      for (let i = 0; i < ways.length; i++) {
        for (let j = i + 1; j < ways.length; j++) {
          if (tries >= LIMIT) break;
          [ways[i], ways[j]] = [ways[j], ways[i]];
          if (!keep(draw())) [ways[i], ways[j]] = [ways[j], ways[i]];
        }
      }
    });
    if (!better) break;
  }
  let { width, height } = placed;
  for (const wire of wires) {
    for (const [x, y] of wire.pts) {
      width = Math.max(width, x + G.pad);
      height = Math.max(height, y + G.pad);
    }
  }
  return { width, height, lanes: placed.lanes, frames: placed.frames, nodes: placed.nodes, wires, crossings: fewest, tries };
}

// How many times wires cross: one over another, or two along the same line. A wire that ends on another is a
// joint, not a crossing. The layout uses this to choose between two ways of drawing the same thing.
export function crossings(wires) {
  const runs = wires.map((wire) => wire.pts.slice(1).map((point, index) => [wire.pts[index], point]));
  const span = (run, axis) => [Math.min(run[0][axis], run[1][axis]), Math.max(run[0][axis], run[1][axis])];
  let count = 0;
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      for (const one of runs[i]) {
        for (const two of runs[j]) {
          const level = [one, two].map((run) => run[0][1] === run[1][1]);
          if (level[0] !== level[1]) {
            const [flat, upright] = level[0] ? [one, two] : [two, one];
            const [x1, x2] = span(flat, 0);
            const [y1, y2] = span(upright, 1);
            if (upright[0][0] > x1 && upright[0][0] < x2 && flat[0][1] > y1 && flat[0][1] < y2) count++;
          } else {
            const axis = level[0] ? 0 : 1; // the direction both run in
            if (one[0][1 - axis] !== two[0][1 - axis]) continue; // side by side, not on one line
            const [a1, a2] = span(one, axis);
            const [b1, b2] = span(two, axis);
            if (Math.min(a2, b2) - Math.max(a1, b1) > 1) count++;
          }
        }
      }
    }
  }
  return count;
}

// The boxes: lanes side by side with the given gaps, each lane a stack of blocks.
function place(view, gaps) {
  const lanes = [];
  const frames = [];
  const nodes = {};
  let x = G.pad;
  let bottomMost = G.top;
  view.lanes.forEach((lane, index) => {
    const cols = lane.cols === 2 ? 2 : 1;
    const boxW = cols === 2 ? G.narrow : G.wide;
    const inner = cols * boxW + (cols - 1) * G.colGap;
    const inset = (view.frames || []).some((frame) => frame.lane === lane.id) ? G.framePad : 0;
    const w = inner + 2 * inset;
    // A block is a run of loose parts, or a frame with its parts, in the order they first appear.
    const blocks = [];
    for (const part of view.parts.filter((one) => one.lane === lane.id)) {
      const frame = part.frame ?? null;
      const last = blocks.at(-1);
      let block = frame ? blocks.find((one) => one.frame === frame) : last && last.frame === null ? last : null;
      if (!block) {
        block = { frame, parts: [] };
        blocks.push(block);
      }
      block.parts.push(part);
    }
    let y = G.top;
    for (const block of blocks) {
      const top = y;
      if (block.frame) y += G.frameTop;
      let col = 0;
      let bottom = y;
      for (const part of block.parts) {
        const full = cols === 1 || part.wide === true;
        if (full && col !== 0) {
          y += G.boxH + G.gapY;
          col = 0;
        }
        nodes[part.id] = { x: x + inset + (full ? 0 : col * (boxW + G.colGap)), y, w: full ? inner : boxW, h: G.boxH, lane: index };
        bottom = y + G.boxH;
        col = full ? 0 : col + 1;
        if (full || col === cols) {
          y += G.boxH + G.gapY;
          col = 0;
        }
      }
      y = bottom;
      if (block.frame) {
        y += G.framePad;
        const frame = view.frames.find((one) => one.id === block.frame);
        frames.push({ id: frame.id, title: frame.title, x, y: top, w, h: y - top, lane: index });
      }
      bottomMost = Math.max(bottomMost, y);
      y += G.gapY + (block.frame ? 8 : 0);
    }
    lanes.push({ id: lane.id, title: lane.title, x, w });
    x += w + gaps[index];
  });
  return { width: x + G.pad, height: bottomMost + G.pad, lanes, frames, nodes };
}

// Where the page writes each title: a lane's above its column, a frame's inside its top edge. A wire's label
// must keep off them, and so must a wire that crosses a lane. The page (assets/page.html) writes them here.
export function titles({ lanes, frames }) {
  return [
    ...lanes.map((lane) => ({ words: lane.title, x: lane.x, y: 15, w: lane.title.length * 7.9, h: 14 })),
    ...frames.map((frame) => ({ words: frame.title, x: frame.x + 12, y: frame.y + 9, w: Math.min(frame.title.length * 7, frame.w - 24), h: 14 })),
  ];
}

// Wires run straight along or straight up and down: out of a box, through the gap beside a lane, into the other
// box. A box in the way is passed in the gap between two rows. `way(gap)` gives the place of the next upright
// run in the gap after a lane.
function route(view, { nodes, frames, lanes }, way) {
  const wires = view.wires || [];
  const written = titles({ lanes, frames });
  const others = (box) => Object.values(nodes).filter((one) => one !== box);
  const sameRow = (a, b) => a.lane === b.lane && Math.abs(a.y - b.y) < G.boxH;
  const overlapX = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
  const cx = (box) => box.x + box.w / 2;
  const cy = (box) => box.y + box.h / 2;
  // A box beside this one in its row stands in the way of leaving it level: such a wire leaves from below.
  const blocked = (box, side) => others(box).some((one) => sameRow(box, one) && (side > 0 ? one.x > box.x : one.x < box.x));

  // First, how each wire runs and which side of each box it uses. None of this depends on where the ways are.
  const plans = wires.map((wire) => {
    const a = nodes[wire.from];
    const b = nodes[wire.to];
    if (a.lane !== b.lane) {
      const side = b.lane > a.lane ? 1 : -1;
      return { kind: "across", side, aSide: blocked(a, side) ? "bottom" : side > 0 ? "right" : "left", bSide: blocked(b, -side) ? "bottom" : side > 0 ? "left" : "right" };
    }
    if (sameRow(a, b)) return { kind: "straight", aSide: b.x > a.x ? "right" : "left", bSide: b.x > a.x ? "left" : "right" };
    const down = b.y > a.y;
    const [upper, lower] = down ? [a, b] : [b, a];
    const nextRow = lower.y - (upper.y + upper.h) <= G.gapY + G.frameTop + 8 + 0.5;
    const nothingBetween = !others(a).some((one) => one !== b && one.lane === a.lane && one.y > upper.y && one.y < lower.y && (overlapX(one, a) || overlapX(one, b)));
    const sides = { aSide: down ? "bottom" : "top", bSide: down ? "top" : "bottom" };
    if (overlapX(a, b) && nothingBetween) return { kind: "straight", ...sides }; // one above the other
    if (nextRow && nothingBetween) return { kind: "between", ...sides }; // the next row, another column
    return { kind: "beside", aSide: blocked(a, 1) ? "bottom" : "right", bSide: blocked(b, 1) ? "bottom" : "right" }; // further apart in one lane
  });

  // Then a place of its own for each wire on the side of a box it uses, in the order of where the wires go, so
  // that two wires from one side fan out and do not share a line.
  const shift = plans.map(() => ({ a: 0, b: 0 }));
  const bySide = new Map();
  plans.forEach((plan, index) => {
    for (const [end, id, other] of [["a", wires[index].from, wires[index].to], ["b", wires[index].to, wires[index].from]]) {
      const side = end === "a" ? plan.aSide : plan.bSide;
      const level = side === "left" || side === "right";
      const key = JSON.stringify([id, side]);
      if (!bySide.has(key)) bySide.set(key, { box: nodes[id], level, ports: [] });
      bySide.get(key).ports.push({ index, end, toward: level ? cy(nodes[other]) : cx(nodes[other]) });
    }
  });
  for (const { box, level, ports } of bySide.values()) {
    const step = Math.min(12, ((level ? box.h : box.w) - 20) / ports.length);
    ports.sort((one, two) => one.toward - two.toward || one.index - two.index);
    ports.forEach((port, n) => {
      shift[port.index][port.end] = (n - (ports.length - 1) / 2) * step;
    });
  }
  const at = (box, side, by) => (side === "right" ? [box.x + box.w, cy(box) + by] : side === "left" ? [box.x, cy(box) + by] : side === "bottom" ? [cx(box) + by, box.y + box.h] : [cx(box) + by, box.y]);
  // The gap under a box's row, for a wire that leaves or arrives from below. Two such wires at one box keep apart.
  const under = (box, by) => box.y + box.h + G.gapY / 2 + Math.max(-6, Math.min(6, by * 0.5));
  // The points at a box, and the height at which the wire meets the gap beside the lane.
  const leave = (box, side, by) => (side === "bottom" ? { pts: [at(box, side, by), [cx(box) + by, under(box, by)]], y: under(box, by) } : { pts: [at(box, side, by)], y: cy(box) + by });
  const arrive = (box, side, by) => (side === "bottom" ? { pts: [[cx(box) + by, under(box, by)], at(box, side, by)], y: under(box, by) } : { pts: [at(box, side, by)], y: cy(box) + by });

  // A height at which a wire can cross the lanes between two others without running through a box.
  const clear = (want, low, high) => {
    const between = Object.values(nodes).filter((one) => one.lane > low && one.lane < high);
    // A frame's top edge and the title under it are in the way too: a wire along them cannot be read, nor can the title.
    const bands = frames.filter((one) => one.lane > low && one.lane < high);
    const free = (y) => !between.some((one) => y > one.y - 8 && y < one.y + one.h + 8) && !bands.some((one) => y >= one.y - 3 && y <= one.y + G.frameTop);
    for (let step = 0; step < 60; step++) {
      for (const y of [want + step * 11, want - step * 11]) if (y > G.top - 14 && free(y)) return y;
    }
    return want;
  };

  const tidy = (pts) => {
    const kept = [];
    for (const point of pts) {
      const last = kept.at(-1);
      if (last && last[0] === point[0] && last[1] === point[1]) continue;
      const before = kept.at(-2);
      // Three points in one line: the middle one says nothing.
      if (before && ((before[0] === last[0] && last[0] === point[0]) || (before[1] === last[1] && last[1] === point[1]))) kept.pop();
      kept.push(point);
    }
    return kept;
  };

  return wires.map((wire, index) => {
    const a = nodes[wire.from];
    const b = nodes[wire.to];
    const plan = plans[index];
    const by = shift[index];
    let pts;
    if (plan.kind === "across") {
      const head = leave(a, plan.aSide, by.a);
      const tail = arrive(b, plan.bSide, by.b);
      const first = way(plan.side > 0 ? a.lane : a.lane - 1);
      if (Math.abs(b.lane - a.lane) === 1) pts = [...head.pts, [first, head.y], [first, tail.y], ...tail.pts];
      else {
        const last = way(plan.side > 0 ? b.lane - 1 : b.lane);
        const across = clear(tail.y, Math.min(a.lane, b.lane), Math.max(a.lane, b.lane));
        pts = [...head.pts, [first, head.y], [first, across], [last, across], [last, tail.y], ...tail.pts];
      }
    } else if (plan.kind === "straight") {
      // One line, so both ends take the first box's place on its side, kept within what the two boxes share.
      if (plan.aSide === "right" || plan.aSide === "left") {
        const y = cy(a) + by.a;
        pts = [[at(a, plan.aSide, 0)[0], y], [at(b, plan.bSide, 0)[0], y]];
      } else {
        const low = Math.max(a.x, b.x) + 10;
        const high = Math.min(a.x + a.w, b.x + b.w) - 10;
        const x = Math.max(low, Math.min(high, (low + high) / 2 + by.a));
        pts = [[x, at(a, plan.aSide, 0)[1]], [x, at(b, plan.bSide, 0)[1]]];
      }
    } else if (plan.kind === "between") {
      const [upper, lower] = b.y > a.y ? [a, b] : [b, a];
      const under = upper.y + upper.h;
      let along = under + (lower.y - under) / 2;
      // A frame that starts between the two rows: the run keeps above its top edge and its title.
      const starts = frames.find((one) => one.lane === a.lane && one.y >= under && along >= one.y - 3 && along <= one.y + G.frameTop);
      if (starts) along = under + (starts.y - under) / 2;
      pts = [at(a, plan.aSide, by.a), [cx(a) + by.a, along], [cx(b) + by.b, along], at(b, plan.bSide, by.b)];
    } else {
      const head = leave(a, plan.aSide, by.a);
      const tail = arrive(b, plan.bSide, by.b);
      const beside = way(a.lane);
      pts = [...head.pts, [beside, head.y], [beside, tail.y], ...tail.pts];
    }
    pts = tidy(pts);
    // A label goes above the longest level run of its wire, when that run has room for it.
    let labelAt = null;
    if (wire.label) {
      let best = null;
      const half = (wire.label.length * 5.9 + 8) / 2;
      // The label's own box must be clear of every part: a run just under a row of boxes has no room for words.
      const onBox = (x, y) => Object.values(nodes).some((one) => x - half < one.x + one.w && one.x < x + half && y - 17 < one.y + one.h && one.y < y - 4);
      // Nor may it lie on a title: two lines of words on one place are both lost.
      // (A selected wire's label is in heavier letters, so it is taken a little wider here.)
      const wide = (wire.label.length * 6.3 + 8) / 2;
      const onTitle = (x, y) => written.some((one) => x - wide < one.x + one.w && one.x < x + wide && y - 17 < one.y + one.h && one.y < y - 4);
      for (let i = 1; i < pts.length; i++) {
        const length = Math.abs(pts[i][0] - pts[i - 1][0]);
        const x = (pts[i][0] + pts[i - 1][0]) / 2;
        if (pts[i][1] !== pts[i - 1][1] || length < wire.label.length * 6.2 + 14 || onBox(x, pts[i][1]) || onTitle(x, pts[i][1])) continue;
        if (!best || length > best.length) best = { length, x, y: pts[i][1] };
      }
      if (best) labelAt = [best.x, best.y - 6];
    }
    return { from: wire.from, to: wire.to, label: wire.label || "", pts, labelAt };
  });
}

// Look for an order of the parts that crosses fewer wires: swap two parts of one lane, keep the swap when it
// helps, and go on until nothing helps or the time is up. It gives back { before, after, order, tries }, where
// `order` is every part's id. The view it was given is not changed. It can stop short of the best order.
// The time is for everything: the drawing that counts the crossings before, the looking, and the drawing that
// counts them after. It is a limit on starting: no new try starts after the time is up, but a drawing that is
// being made cannot be stopped, and one drawing is always made, to have a count at all. So it can run over by
// the time of a drawing. (`now` is the clock and `draw` the layout; a test gives its own.)
export function suggestOrder(view, { seconds = 10, now = Date.now, draw = layout } = {}) {
  const started = now();
  // While looking, each drawing is made with a low limit, so that many orders can be tried in the time.
  const count = (parts, limit) => draw({ ...view, parts }, limit ? { limit } : {}).crossings;
  let parts = [...view.parts];
  const before = count(parts);
  // What a full drawing costs here. As much is kept back for the one after.
  const until = started + seconds * 1000 - (now() - started);
  let best = before;
  let tries = 0;
  let better = true;
  while (better && best > 0 && now() < until) {
    better = false;
    for (const lane of view.lanes) {
      const at = parts.map((part, index) => (part.lane === lane.id ? index : -1)).filter((index) => index >= 0);
      for (let i = 0; i < at.length; i++) {
        for (let j = i + 1; j < at.length; j++) {
          if (now() >= until || best === 0) break;
          const tried = [...parts];
          [tried[at[i]], tried[at[j]]] = [tried[at[j]], tried[at[i]]];
          tries++;
          const got = count(tried, 200);
          if (got < best) {
            best = got;
            parts = tried;
            better = true;
          }
        }
      }
    }
  }
  // The count that is reported is the one a full drawing of that order gives.
  const after = best < before ? Math.min(before, count(parts)) : before;
  return { before, after, order: (after < before ? parts : view.parts).map((part) => part.id), tries };
}

// The same view as a Mermaid diagram, which GitHub draws inside a markdown file.
const safe = (id) => String(id).replace(/[^A-Za-z0-9_]/g, "_");
// Inside a quoted label, Mermaid reads a quote and a pipe as its own marks: write them as codes.
const quote = (text) => String(text).replace(/"/g, "#quot;").replace(/\|/g, "#124;");

// A name for each id that Mermaid can read. Two ids that clean to the same name ("a-b", "a?b") stay two names.
function names(prefix, ids) {
  const taken = new Set();
  const given = new Map();
  for (const id of ids) {
    let name = `${prefix}_${safe(id)}`;
    for (let n = 2; taken.has(name); n++) name = `${prefix}_${safe(id)}_${n}`;
    taken.add(name);
    given.set(id, name);
  }
  return given;
}

export function toMermaid(view) {
  const part = names("n", view.parts.map((one) => one.id));
  const lane = names("L", view.lanes.map((one) => one.id));
  const frame = names("F", (view.frames || []).map((one) => one.id));
  const node = (one) => {
    const name = `"${quote(one.name)}"`;
    if (one.kind === "person") return `${part.get(one.id)}([${name}])`;
    if (one.kind === "outside") return `${part.get(one.id)}(${name})`;
    return `${part.get(one.id)}[${name}]`;
  };
  const lines = ["flowchart LR"];
  for (const one of view.lanes) {
    lines.push(`  subgraph ${lane.get(one.id)}["${quote(one.title)}"]`);
    const parts = view.parts.filter((each) => each.lane === one.id);
    const done = new Set();
    for (const each of parts) {
      if (done.has(each.id)) continue;
      if (!each.frame) {
        lines.push(`    ${node(each)}`);
        done.add(each.id);
        continue;
      }
      const around = view.frames.find((any) => any.id === each.frame);
      lines.push(`    subgraph ${frame.get(around.id)}["${quote(around.title)}"]`);
      for (const inside of parts.filter((any) => any.frame === each.frame)) {
        lines.push(`      ${node(inside)}`);
        done.add(inside.id);
      }
      lines.push("    end");
    }
    lines.push("  end");
  }
  for (const wire of view.wires || []) lines.push(`  ${part.get(wire.from)} -->${wire.label ? `|"${quote(wire.label)}"|` : ""} ${part.get(wire.to)}`);
  const swap = view.parts.filter((one) => one.swap).map((one) => part.get(one.id));
  if (swap.length) lines.push("  classDef swap stroke:#a8690a,stroke-width:2px,stroke-dasharray:6 3;", `  class ${swap.join(",")} swap;`);
  return lines.join("\n");
}

const cell = (text) => String(text ?? "").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

// The fuller doc: each view's diagram, and a table of its parts with the files each stands for.
export function docMarkdown(model, modelPath) {
  const out = [
    "# Architecture",
    "",
    `<!-- Generated from \`${modelPath}\` by the architecture-map skill. Do not edit by hand: change the model, then build again. -->`,
    "",
  ];
  if (model.about) out.push(model.about, "");
  for (const view of model.views) {
    out.push(`## ${view.name}`, "");
    if (view.note) out.push(view.note, "");
    out.push("```mermaid", toMermaid(view), "```", "");
    if (view.parts.some((part) => part.swap)) out.push("A dashed outline marks a part that is built to be swapped.", "");
    out.push("| Part | What it is | Files | To swap it |", "|---|---|---|---|");
    for (const part of view.parts) {
      const files = (part.files || []).map((file) => `\`${file}\``).join(", ");
      out.push(`| ${cell(part.name)}${part.unsure ? " (not sure)" : ""} | ${cell(part.what)} | ${files} | ${cell(part.swap)} |`);
    }
    out.push("");
    for (const mark of view.highlights || []) out.push(`- **${cell(mark.name)}:** ${cell(mark.note)}`);
    if ((view.highlights || []).length) out.push("");
  }
  for (const table of model.tables || []) {
    out.push(`## ${table.title}`, "", `| ${table.head.map(cell).join(" | ")} |`, `|${table.head.map(() => "---").join("|")}|`);
    for (const row of table.rows) out.push(`| ${row.map(cell).join(" | ")} |`);
    out.push("");
    if (table.note) out.push(table.note, "");
  }
  return `${out.join("\n").trimEnd()}\n`;
}

// What goes between the two markers of the README: the first view's diagram, and where the rest is.
export function readmeBlock(model, docPath) {
  const view = model.views[0];
  return [START, "```mermaid", toMermaid(view), "```", "", `The parts, the files each one stands for, and what is built to be swapped: [${docPath}](${docPath}).`, END].join("\n");
}

// Put the block in the README, between its markers. Nothing else in the README is touched, and its line
// endings are kept. A marker counts only as a whole line, outside a code block: a README may show the two
// markers as an example without them being the place to write.
export function putBlock(readme, block) {
  const eol = readme.includes("\r\n") ? "\r\n" : "\n";
  const lines = readme.split(/\r?\n/);
  const starts = [];
  const ends = [];
  let fenced = false;
  lines.forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    else if (fenced || /^( {4}|\t)/.test(line)) return; // inside a code block, or indented as one
    else if (line.trim() === START) starts.push(index);
    else if (line.trim() === END) ends.push(index);
  });
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) {
    throw new Error(`The README has no pair of markers to write between. Put these two lines where the diagram belongs, each on a line of its own, the first above the second:\n${START}\n${END}`);
  }
  return [...lines.slice(0, starts[0]), ...block.split("\n"), ...lines.slice(ends[0] + 1)].join(eol);
}

// The build command's options, read and checked before anything is done. It throws with a plain sentence.
export const USAGE = "Usage: node build.mjs <model.json> [--root <dir>] [--html <file>] [--fragment] [--doc <file>] [--readme <file>] [--check] [--suggest-order [seconds]]";

export function parseArgs(argv) {
  const found = { model: null, root: null, html: null, doc: null, readme: null, fragment: false, check: false, suggestOrder: null };
  const takesValue = { "--root": "root", "--html": "html", "--doc": "doc", "--readme": "readme" };
  const flags = { "--fragment": "fragment", "--check": "check" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (takesValue[arg]) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a ${arg === "--root" ? "folder" : "file"} name after it. (For a name that begins with "--", write "./" before it.)`);
      if (found[takesValue[arg]] !== null) throw new Error(`${arg} is given twice.`);
      found[takesValue[arg]] = value;
      i++;
    } else if (arg === "--suggest-order") {
      // The number of seconds may be left out.
      if (found.suggestOrder !== null) throw new Error(`${arg} is given twice.`);
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) found.suggestOrder = 10;
      else if (!/^\d+(\.\d+)?$/.test(value)) throw new Error(`${arg} takes a number of seconds after it, not "${value}". Put the model file before the option.`);
      else {
        found.suggestOrder = Number(value);
        i++;
      }
    } else if (flags[arg]) {
      if (found[flags[arg]]) throw new Error(`${arg} is given twice.`);
      found[flags[arg]] = true;
    }
    else if (arg.startsWith("--")) throw new Error(`${arg} is not an option.\n${USAGE}`);
    else if (found.model) throw new Error(`Give one model file, not two (${found.model}, ${arg}).`);
    else found.model = arg;
  }
  if (!found.model) throw new Error(USAGE);
  if (found.readme && !found.doc) throw new Error("--readme needs --doc: the block in the README links to the doc.");
  return found;
}

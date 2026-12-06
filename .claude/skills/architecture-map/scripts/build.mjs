// Check a model, and make from it the page, the doc, and the block in the README.
//
//   node <skill>/scripts/build.mjs <model.json> [--root <dir>] [--html <file>] [--fragment]
//                                               [--doc <file>] [--readme <file>] [--check]
//                                               [--suggest-order [seconds]]
//
// The options are read first, then the model is checked, then everything is worked out, and only then is
// anything written. With a fault anywhere, nothing is written and the exit code is 1.
//   --root      the repo the model's files are looked for in (default: the folder the command runs from)
//   --html      write the clickable page, one file that needs nothing else
//   --fragment  write the page without the document round it (for a host that adds its own)
//   --doc       write the markdown doc: each view as a diagram that GitHub draws, and a table of its parts
//   --readme    rewrite the block between the two markers in this file (needs --doc, which it links to)
//   --check     write nothing: say whether the doc and the README block match the model (exit 1 when not)
//   --suggest-order  write nothing: look for an order of the parts in each lane that crosses fewer wires, for
//               about the given seconds (10 when none is given; no new try starts after that, but a drawing
//               that is being made is finished), and print the best order found
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { docMarkdown, layout, parseArgs, putBlock, readmeBlock, secretsFrom, suggestOrder, validate } from "./model.mjs";

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (err) {
  stop(err.message);
}
const root = resolve(options.root || process.cwd());
// A file's name as the repo sees it; a file outside the repo keeps the name it was given.
const shown = (file) => {
  const inside = relative(root, resolve(file));
  return inside && !inside.startsWith("..") ? inside : file;
};

// The repo's local settings files (.env and the like): their values must stay out of a drawing.
const settings = (existsSync(root) ? readdirSync(root) : [])
  .filter((name) => name.startsWith(".env") && name !== ".env.example" && statSync(join(root, name)).isFile())
  .map((name) => [name, readFileSync(join(root, name), "utf8")]);

let model;
try {
  model = JSON.parse(readFileSync(options.model, "utf8"));
} catch (err) {
  stop(`The model could not be read: ${err.message}`);
}
const problems = validate(model, { exists: (file) => existsSync(join(root, file)), secrets: secretsFrom(settings) });
if (problems.length) stop(`The model has ${problems.length === 1 ? "a fault" : `${problems.length} faults`}. Nothing was written.\n${problems.map((one) => `- ${one}`).join("\n")}`);

if (options.suggestOrder !== null) {
  // Only a look: the order goes into the model by hand, where its reason can be seen.
  const times = (count) => (count === 0 ? "no wire crosses another" : count === 1 ? "wires cross once" : `wires cross ${count} times`);
  for (const view of model.views) {
    const found = suggestOrder(view, { seconds: options.suggestOrder / model.views.length });
    if (found.before === 0) console.log(`View "${view.name}": ${times(0)}. Nothing to look for.`);
    else if (found.after >= found.before) console.log(`View "${view.name}": ${times(found.before)}, and no better order was found (${found.tries} tried).`);
    else {
      console.log(`View "${view.name}": ${times(found.before)} now; in this order, ${times(found.after)} (${found.tries} tried). Put the parts in this order in the model:`);
      const lane = new Map(view.parts.map((part) => [part.id, part.lane]));
      for (const one of view.lanes) console.log(`  ${one.id}: ${found.order.filter((id) => lane.get(id) === one.id).join(", ")}`);
    }
  }
  console.log("This is the best order found in the time, not surely the best there is. Nothing was written.");
  process.exit(0);
}

// Work everything out first. A README with no markers must not leave a new doc behind it.
const outputs = [];
if (options.doc) outputs.push([options.doc, docMarkdown(model, shown(options.model))]);
if (options.readme) {
  if (!existsSync(options.readme)) stop(`${options.readme} is not there. Nothing was written.`);
  try {
    outputs.push([options.readme, putBlock(readFileSync(options.readme, "utf8"), readmeBlock(model, relative(dirname(resolve(options.readme)), resolve(options.doc))))]);
  } catch (err) {
    stop(`${err.message}\nNothing was written.`);
  }
}
// Where every box and wire goes, once for each view: for the page, and to say when wires cross.
const layouts = options.check ? {} : Object.fromEntries(model.views.map((view) => [view.id, layout(view)]));
if (options.html && !options.check) {
  const [head, body] = readFileSync(join(SKILL, "assets", "page.html"), "utf8").split("<!--body-->");
  const data = { model, layouts, built: new Date().toISOString().slice(0, 10) };
  // A "<" in the data must not be read as the end of the script it sits in.
  const filled = (text) => text.replace("__TITLE__", () => `${model.title} architecture`.replace(/[<&]/g, "")).replace("__DATA__", () => JSON.stringify(data).replace(/</g, "\\u003c"));
  outputs.push([
    options.html,
    options.fragment
      ? filled(head) + filled(body)
      : `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n${filled(head)}</head>\n<body>\n${filled(body)}</body>\n</html>\n`,
  ]);
}

const changed = outputs.filter(([file, text]) => !existsSync(file) || readFileSync(file, "utf8") !== text);
const parts = model.views.reduce((sum, view) => sum + view.parts.length, 0);
const sound = `The model is sound (${model.views.length} view${model.views.length === 1 ? "" : "s"}, ${parts} parts)`;
if (options.check) {
  if (changed.length) stop(`Stale: ${changed.map(([file]) => shown(file)).join(", ")}. The model changed and these did not. Run the build again without --check.`);
  console.log(`${sound}, and what was made from it is current.`);
} else {
  for (const [file, text] of changed) writeFileSync(file, text);
  // Wires that cross although every order of their ways was tried: only another order of the boxes can part them.
  for (const view of model.views) {
    const crossed = layouts[view.id].crossings;
    if (crossed) console.log(`In the view "${view.name}", wires cross ${crossed === 1 ? "once" : `${crossed} times`}. The order of the parts in a lane is yours: another order may part them.`);
  }
  console.log(`${sound}.${outputs.length ? ` Made: ${outputs.map(([file]) => shown(file)).join(", ")}.` : " Nothing was asked for, so nothing was written."}`);
}

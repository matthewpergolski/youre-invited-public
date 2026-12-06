// The setup check: can this machine run a browser-driven demo, and can it record one? It installs nothing.
//   node <skill>/scripts/check.mjs
// Run it from the folder that has the browser library when the skill's own folder does not.
// The exit code is 1 only when a live demo cannot run.
import { verdict } from "./lib.mjs";
import { machine } from "./machine.mjs";

const result = verdict(machine());
console.log(result.lines.join("\n"));
process.exit(result.code);

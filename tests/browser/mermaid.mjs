// Parses each ```mermaid block of the given Markdown files with Mermaid itself, in one Chrome page.
// GitHub draws a diagram with Mermaid, and shows "Unable to render rich display" when Mermaid cannot parse it.
//   node tests/browser/mermaid.mjs <file.md> ...   the named files
//   node tests/browser/mermaid.mjs --tracked       every tracked Markdown file that holds a diagram
// Exit 0: each diagram parses. Exit 1: a diagram does not. Exit 2: Mermaid or Chrome could not be loaded.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { CHROME, ROOT } from "./chrome.mjs";

const MERMAID =
	process.env.MERMAID_URL ||
	"https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js";
// Each fence GitHub draws: backticks or tildes, three or more, indented (as in a list), and "mermaid" in any case.
const OPEN = /^(\s*)(`{3,}|~{3,})\s*mermaid\s*$/i;

function blocksIn(raw) {
	const lines = raw.replace(/\r\n?/g, "\n").split("\n");
	const found = [];
	for (let i = 0; i < lines.length; i++) {
		const open = lines[i].match(OPEN);
		if (!open) continue;
		const [, indent, fence] = open;
		const close = new RegExp(
			`^\\s*${fence[0] === "`" ? "`" : "~"}{${fence.length},}\\s*$`,
		);
		const body = [];
		let j = i + 1;
		while (j < lines.length && !close.test(lines[j]))
			body.push(lines[j++].replace(new RegExp(`^ {0,${indent.length}}`), ""));
		found.push({ line: i + 1, diagram: `${body.join("\n")}\n` });
		i = j;
	}
	return found;
}

function tracked() {
	const names = execFileSync("git", ["ls-files", "-z", "*.md"], {
		cwd: ROOT,
		encoding: "utf8",
	})
		.split("\0")
		.filter(Boolean);
	return names.filter(
		(name) => blocksIn(readFileSync(`${ROOT}/${name}`, "utf8")).length,
	);
}

function blocks(file) {
	return blocksIn(readFileSync(file, "utf8"));
}

const args = process.argv.slice(2);
const files = args.includes("--tracked")
	? tracked().map((name) => `${ROOT}/${name}`)
	: args;
const found = files
	.map((file) => ({ file, blocks: blocks(file) }))
	.filter((f) => f.blocks.length);
if (!found.length) {
	console.log("No Mermaid diagram to check.");
	process.exit(0);
}

// A busy CI machine can take more than the default 30 s to start Chrome (seen once in 23 runs), so the check
// waits up to 60 s and tries a second time before it fails.
let browser;
for (const attempt of [1, 2]) {
	try {
		browser = await puppeteer.launch({
			executablePath: CHROME,
			headless: true,
			timeout: 60000,
		});
		break;
	} catch (error) {
		if (attempt === 2) {
			console.log(
				`Could not start Chrome at ${CHROME}: ${error.message.split("\n")[0]}\nSet CHROME_PATH to Chrome's program file.`,
			);
			process.exit(2);
		}
	}
}
const page = await browser.newPage();
try {
	await page.addScriptTag({ url: MERMAID });
	await page.waitForFunction(() => window.mermaid, { timeout: 10000 });
} catch {
	console.log(
		`Could not load Mermaid from ${MERMAID}. The diagrams were not checked.\nCheck the network, then run the check again.`,
	);
	await browser.close();
	process.exit(2);
}

let failed = 0;
let checked = 0;
for (const { file, blocks: list } of found) {
	for (const { line, diagram } of list) {
		checked++;
		const error = await page.evaluate(async (text) => {
			try {
				await window.mermaid.parse(text);
				return null;
			} catch (e) {
				return String(e.message || e);
			}
		}, diagram);
		if (error) {
			failed++;
			const shown = file.startsWith(`${ROOT}/`)
				? file.slice(ROOT.length + 1)
				: file;
			console.log(
				`${shown}:${line}: Mermaid cannot parse this diagram.\n  ${error.split("\n").slice(0, 4).join("\n  ")}`,
			);
		}
	}
}
await browser.close();
console.log(
	failed
		? `${failed} of ${checked} diagrams do not parse. GitHub shows "Unable to render rich display" for each.`
		: `${checked} diagrams in ${found.length} files parse.`,
);
process.exit(failed ? 1 : 0);

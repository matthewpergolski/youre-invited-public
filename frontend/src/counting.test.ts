import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { aCounter } from "./counting";

const VALUES = { script: "https://counts.example.com/script.js", website: "made-up-site-id" };
// The test browser loads no script from another address. So the page's script tags are held here in place of the
// document's head, and a test says when one has loaded or has failed.
let held: HTMLScriptElement[] = [];
const tags = () => held;
beforeEach(() => {
  held = [];
  spyOn(document.head, "append").mockImplementation((...added) => {
    held.push(...(added as HTMLScriptElement[]));
  });
});
// Umami's script, as far as the page knows it: it puts `umami.track` on the window.
function loads(sent: unknown[][]) {
  (window as { umami?: unknown }).umami = { track: (...what: unknown[]) => sent.push(what) };
  tags()[0].onload?.(new Event("load"));
}
afterEach(() => {
  (document.head.append as unknown as { mockRestore: () => void }).mockRestore();
  delete (window as { umami?: unknown }).umami;
});

test("the script is loaded once, from the address the server gave, and told to leave out what follows the question mark", () => {
  const counter = aCounter();
  counter.start(VALUES);
  counter.start(VALUES);
  expect(tags().map((tag) => [tag.src, tag.dataset.websiteId, tag.dataset.excludeSearch, tag.defer])).toEqual([
    ["https://counts.example.com/script.js", "made-up-site-id", "true", true],
  ]);
});

test("a count made before the script has loaded is kept and sent when it loads; a later one goes at once", () => {
  const [counter, sent]: [ReturnType<typeof aCounter>, unknown[][]] = [aCounter(), []];
  counter.count("reply-started");
  counter.start(VALUES);
  counter.count("reply-sent", { answer: "coming" });
  expect(sent).toEqual([]);
  loads(sent);
  expect(sent).toEqual([
    ["reply-started", undefined],
    ["reply-sent", { answer: "coming" }],
  ]);
  counter.count("plate-tapped");
  expect(sent.length).toBe(3);
});

test("twenty counts at most are kept while the script loads", () => {
  const [counter, sent]: [ReturnType<typeof aCounter>, unknown[][]] = [aCounter(), []];
  counter.start(VALUES);
  for (let n = 0; n < 30; n++) counter.count("plate-tapped");
  loads(sent);
  expect(sent.length).toBe(20);
});

test("a thing counted once for each load of the page is counted once", () => {
  const [counter, sent]: [ReturnType<typeof aCounter>, unknown[][]] = [aCounter(), []];
  counter.start(VALUES);
  loads(sent);
  counter.countOnce("reply-started");
  counter.countOnce("reply-started");
  expect(sent).toEqual([["reply-started", undefined]]);
});

test("with no counting values no script is loaded, and nothing is counted or kept: a site without counting, or the host", () => {
  for (const values of [null, undefined]) {
    const [counter, sent]: [ReturnType<typeof aCounter>, unknown[][]] = [aCounter(), []];
    counter.count("reply-started");
    counter.start(values);
    expect(tags()).toEqual([]);
    // Not even when the values arrive later: this page never counts.
    counter.start(VALUES);
    expect(tags()).toEqual([]);
    (window as { umami?: unknown }).umami = { track: (...what: unknown[]) => sent.push(what) };
    counter.count("reply-sent", { answer: "coming" });
    expect(sent).toEqual([]);
  }
});

test("a script that cannot load, or that is not Umami's, changes nothing and counts nothing", () => {
  const [blocked, sent]: [ReturnType<typeof aCounter>, unknown[][]] = [aCounter(), []];
  blocked.count("reply-started");
  blocked.start(VALUES);
  tags()[0].onerror?.(new Event("error"));
  (window as { umami?: unknown }).umami = { track: (...what: unknown[]) => sent.push(what) };
  expect(() => blocked.count("reply-sent", { answer: "coming" })).not.toThrow();
  expect(sent).toEqual([]);
  // A script that loads and gives the page no `umami`.
  delete (window as { umami?: unknown }).umami;
  const other = aCounter();
  other.start(VALUES);
  tags()[1].onload?.(new Event("load"));
  (window as { umami?: unknown }).umami = { track: (...what: unknown[]) => sent.push(what) };
  other.count("plate-tapped");
  expect(sent).toEqual([]);
});

test("a counting tool that throws never reaches the invitation", () => {
  const counter = aCounter();
  counter.start(VALUES);
  (window as { umami?: unknown }).umami = {
    track: () => {
      throw new Error("down");
    },
  };
  tags()[0].onload?.(new Event("load"));
  expect(() => counter.count("reply-sent", { answer: "not coming" })).not.toThrow();
});

test("a page that stops counting sends nothing more, and drops what it kept", () => {
  const [counter, sent]: [ReturnType<typeof aCounter>, unknown[][]] = [aCounter(), []];
  counter.count("reply-started");
  counter.stop();
  counter.start(VALUES);
  expect(tags()).toEqual([]);
  (window as { umami?: unknown }).umami = { track: (...what: unknown[]) => sent.push(what) };
  counter.count("plate-tapped");
  expect(sent).toEqual([]);
});

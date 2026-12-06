import { afterEach, beforeEach, expect, test } from "bun:test";
import { arrival, endReveal, reveal, sceneAtRest, TIMES } from "./scene";

// The motion itself. The other tests of the page run with reduced motion (test-setup.ts); these ask for motion,
// and make the reveal short so that they need not wait for it.
const real = { ...TIMES };
const asked = window.matchMedia;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const body = () => document.body.className;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  Object.assign(TIMES, { reveal: 120, swap: 60, arrival: 100 });
  document.body.innerHTML = '<div class="encore"><div id="encore-fx"></div><p id="encore-title"></p><p id="encore-line"></p></div>';
});
afterEach(() => {
  sceneAtRest();
  window.matchMedia = asked;
  Object.assign(TIMES, real);
  document.body.innerHTML = "";
});

test("after a reply the card is away, the words are over the house, and the change happens while the card is out of sight", async () => {
  const done: string[] = [];
  reveal("See you at Harvest Supper!", "The Birch family · 2 coming", () => done.push("thanks"));
  expect([body(), done]).toEqual(["revealing", []]);
  expect([document.getElementById("encore-title")?.textContent, document.getElementById("encore-line")?.textContent]).toEqual([
    "See you at Harvest Supper!",
    "The Birch family · 2 coming",
  ]);
  // Sparks and a shower of leaves, while the card is away.
  expect([document.querySelectorAll("#encore-fx .spark").length, document.querySelectorAll("#encore-fx .shower").length]).toEqual([30, 22]);
  await wait(80);
  // The change to the thanks has happened, and the card is still away.
  expect([body(), done]).toEqual(["revealing", ["thanks"]]);
  await wait(80);
  expect([body(), done, document.getElementById("encore-fx")?.children.length]).toEqual(["", ["thanks"], 0]);
  // Its words are gone with it.
  expect(document.querySelector(".encore")?.textContent).toBe("");
});

test("a tap ends a reveal early, and the change still happens, once", async () => {
  const done: string[] = [];
  reveal("We'll miss you", "The Birch family", () => done.push("thanks"));
  // The tap that sent the reply is not the tap that ends the reveal.
  document.dispatchEvent(new Event("pointerdown"));
  expect([body(), done]).toEqual(["revealing", []]);
  await wait(55);
  document.dispatchEvent(new Event("pointerdown"));
  expect([body(), done]).toEqual(["", ["thanks"]]);
  await wait(150);
  expect(done).toEqual(["thanks"]);
  // A later tap is nothing to the scene.
  document.dispatchEvent(new Event("pointerdown"));
  expect(done).toEqual(["thanks"]);
});

test("a second reveal ends the first properly: the first change happens before the second begins", async () => {
  const done: string[] = [];
  reveal("One", "", () => done.push("one"));
  reveal("Two", "", () => done.push("two"));
  expect([done, body(), document.getElementById("encore-title")?.textContent]).toEqual([["one"], "revealing", "Two"]);
  await wait(150);
  expect([done, body()]).toEqual([["one", "two"], ""]);
});

test("a person who asked for less motion gets the change at once, with no reveal", () => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  const done: string[] = [];
  reveal("See you at Harvest Supper!", "", () => done.push("thanks"));
  expect([body(), done, document.querySelectorAll(".spark").length]).toEqual(["", ["thanks"], 0]);
  arrival("Welcome back", "5 days to go");
  expect(body()).toBe("");
});

test("an arrival opens on the house with its words, and the card comes up after it; a tap ends it early", async () => {
  arrival("Welcome back", "5 days to go");
  expect([body(), document.getElementById("encore-title")?.textContent, document.getElementById("encore-line")?.textContent]).toEqual([
    "arriving",
    "Welcome back",
    "5 days to go",
  ]);
  await wait(130);
  expect(body()).toBe("");
  arrival("You're in host mode", "No replies yet");
  // The tap that ended the opening flight is not the tap that ends the welcome after it.
  document.dispatchEvent(new Event("pointerdown"));
  expect(body()).toBe("arriving");
  await wait(55);
  document.dispatchEvent(new Event("pointerdown"));
  expect(body()).toBe("");
});

test("with no scene on the page a reveal still makes the change, and nothing fails", async () => {
  document.body.innerHTML = "";
  const done: string[] = [];
  expect(() => reveal("One", "two", () => done.push("thanks"))).not.toThrow();
  endReveal();
  expect(done).toEqual(["thanks"]);
});

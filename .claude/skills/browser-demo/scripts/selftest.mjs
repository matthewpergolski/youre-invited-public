// The test demo: it drives a small page that is part of this skill, so it needs no app and no network.
//   node <skill>/scripts/selftest.mjs [--size=desktop|phone] [--rehearse] [--record=<file>.mp4] [--speed=1] [--name=<words>] [--narrate]
// --rehearse runs it with no window. --record does too, and writes a video. --narrate speaks each caption.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openDemo, speed } from "./demo.mjs";
import { SKILL } from "./machine.mjs";

const option = (name) => (process.argv.find((arg) => arg.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=") || null;
const record = option("record");
const rehearse = process.argv.includes("--rehearse") || Boolean(record);

const demo = await openDemo({ size: option("size"), headed: !rehearse, record, name: option("name"), narrate: process.argv.includes("--narrate") });
const { page } = demo;
let made = null;
try {
  await page.goto(pathToFileURL(join(SKILL, "assets", "selftest.html")).href);
  await demo.startRecording();

  await demo.say("This is the test demo. A caption like this one says what is happening. It has a strip of its own under the page.");
  await demo.expect("#name", "the box for a name");
  await demo.say("First the caption, then the ring: it shows what the caption is about. Here: a box for a name.", "#name");
  await page.type("#name", "Ada", { delay: 90 / speed });
  // The page says "Say hello" twice: in a sentence, and on the button. The words alone must find the button.
  await demo.say("A thing can be named by the words a person sees. Next, the button that says Say hello.", { text: "Say hello" });
  const ringed = await page.$eval("[data-demo-ring]", (el) => el.id);
  if (ringed !== "greet") throw new Error(`The demo stopped: the words "Say hello" put the ring on "${ringed || "a thing with no name"}", not on the button.`);
  await (await demo.find({ text: "Say hello" })).click();
  await demo.expect("#result.shown", "the greeting");
  const words = await page.$eval("#result", (el) => el.textContent.trim());
  if (words !== "Hello, Ada.") throw new Error(`The demo stopped: the page said "${words}".`);
  await demo.say(`The page answered: “${words}” When a step like this does not happen, a demo stops and says so.`, "#result");
  await demo.say("The page ends above the strip. Its last line can still be seen.", "#last");
  await new Promise((done) => setTimeout(done, 700)); // the page is still moving to it
  const [bottom, limit] = await page.evaluate(() => [document.getElementById("last").getBoundingClientRect().bottom, document.getElementById("demo-chin").getBoundingClientRect().top]);
  if (bottom > limit + 0.5) throw new Error(`The demo stopped: the last line of the page ends at ${Math.round(bottom)}, under the caption's strip, which starts at ${Math.round(limit)}.`);
  await demo.say("That is all. This machine can run a browser-driven demo.");
} finally {
  made = await demo.close(); // also when a step threw: no Chrome is left running
}
console.log(`demo: finished, every step happened${made ? `; the recording is ${made}` : ""}`);

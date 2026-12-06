// This app's demos: the helper of the browser-demo skill, with this app's own start of Chrome and its two
// link codes as the addresses that must never be in a recording. The `demo` skill says what to show
// (.claude/skills/demo/SKILL.md); the helper says how (.claude/skills/browser-demo/).
//
//   import { openDemo } from "./demo.mjs";
//   const demo = await openDemo();                      // a phone: this app's guests are on phones
//   const demo = await openDemo({ size: "desktop" });   // then a desktop
//   await demo.say("You are the host. This is your own card.", "#thanks");
//   await demo.expect("#feast", "the dinner table");
//   await demo.close();
//
// To record, with no window: openDemo({ headed: false, record: "<scratch>/phone.mp4" }), then
// demo.startRecording() once the page has taken the code out of the address bar.
import { openDemo as open } from "../../.claude/skills/browser-demo/scripts/demo.mjs";
import { launch } from "./chrome.mjs";

// This app's standard size is a phone, then a desktop: the one place where this project says so to the helper.
// `launch` and `refuse` come last: a script cannot switch off the guard on this app's link codes.
export const openDemo = (options = {}) => open({ standard: "phone", ...options, launch, refuse: /[?&](k|host)=/ });

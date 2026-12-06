// Get the voice for narration: say what it needs, and, with --yes, download it. Nothing else downloads it.
//   node <skill>/scripts/voice-setup.mjs          what is there, what is missing, how large, from where
//   node <skill>/scripts/voice-setup.mjs --yes    download what is missing, then speak one test sentence
//   node <skill>/scripts/voice-setup.mjs --forget remove every kept sound of every demo; the voice itself stays
//   node <skill>/scripts/voice-setup.mjs --need=chatterbox   exit 1 unless that voice (or `say`) is here
// Ask the user before --yes: it is their machine, and it is about 1.3 GB.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { soundFolder, voiceFor } from "./lib.mjs";
import { quiet, SKILL, speak, voiceEnv, voiceModels, voiceReady, which } from "./machine.mjs";

// A kept sound holds what a caption said. When a demo is deleted, its sounds go too.
if (process.argv.includes("--forget")) {
  const sounds = soundFolder({ home: homedir(), env: process.env });
  const count = existsSync(sounds) ? readdirSync(sounds).length : 0;
  rmSync(sounds, { recursive: true, force: true });
  console.log(`${count} kept sound${count === 1 ? " was" : "s were"} removed (${sounds}). The voice itself stays.`);
  process.exit(0);
}
// A question for a tool that must not record with any other voice: is this voice here? It downloads nothing.
const needed = process.argv.find((arg) => arg.startsWith("--need="))?.slice("--need=".length);
if (needed) {
  const { env, models } = voiceReady();
  const here = needed === "say" ? Boolean(which("say")) : needed === "chatterbox" && env && models;
  console.log(here ? `The voice ${needed} is here.` : `The voice ${needed} is not here.`);
  process.exit(here ? 0 : 1);
}
const could = voiceFor({ platform: process.platform, arch: process.arch, uv: which("uv"), say: which("say"), ready: true });
if (could.voice !== "chatterbox") {
  console.log(`Chatterbox cannot run on this machine: it needs a Mac with Apple's own chip, and uv (https://docs.astral.sh/uv/).\n${could.ok ? "Narration uses the Mac's own voice here. There is nothing to download." : could.how}`);
  process.exit(0);
}
const folder = join(SKILL, "voice");
const models = voiceModels();
const before = voiceReady();
console.log("The voice for narration is Chatterbox (MIT licence). It runs on this machine; after the download nothing is sent anywhere.");
console.log(`  ${before.env ? "there   " : "missing "} the speech package and what it needs, at the versions in voice/uv.lock: about 0.45 GB, from PyPI, into ${voiceEnv()}`);
console.log(`  ${before.models ? "there   " : "missing "} two models, at the revisions in voice/models.json: about 0.9 GB, from Hugging Face (${Object.keys(models.revisions).join(", ")}), into the Hugging Face cache in the home folder`);
// With --yes both steps run, also when the folders are there: each step is safe to run again, and it is what
// repairs a download that was cut short (its folders are there, and it is not whole).
if (process.argv.includes("--yes")) {
  const env = { ...process.env, UV_PROJECT_ENVIRONMENT: voiceEnv() };
  const step = (what, args) => {
    console.log(`\n${what} ...`);
    const done = spawnSync("uv", args, { stdio: "inherit", env });
    if (done.status !== 0) {
      console.log(`${what}: it failed. Nothing else was tried. Narration uses the Mac's own voice until this works.`);
      process.exit(1);
    }
  };
  step("Getting the speech package, at its locked versions", ["sync", "--frozen", "--project", folder]);
  step("Getting the two models, at their fixed revisions", ["run", "--quiet", "--frozen", "--project", folder, "python", join(folder, "speak.py"), "--fetch"]);
} else if (!(before.env && before.models)) {
  console.log("Nothing was downloaded. To download what is missing: run this again with --yes.");
  process.exit(0);
}
const after = voiceReady();
if (!(after.env && after.models)) {
  console.log("The download ended, and something is still missing. Run the check: node <skill>/scripts/check.mjs");
  process.exit(1);
}
// The folders being there does not show that the voice is whole. One sentence, made now, does.
const test = await speak("The voice for narration is ready.", "chatterbox", { keep: false });
quiet();
if (test.ok) console.log(`\nA test sentence was spoken into a file (${(test.ms / 1000).toFixed(1)} seconds of sound). Narration is ready.`);
else console.log(`\nThe voice is there and could not speak: ${test.how}\nA download may have been cut short. To get it again: run this with --yes. Until then, narration uses the Mac's own voice.`);
console.log(`To remove it all: delete ${join(voiceEnv(), "..")} and the two models--mlx-community--... folders in the Hugging Face cache.`);
process.exit(test.ok ? 0 : 1);

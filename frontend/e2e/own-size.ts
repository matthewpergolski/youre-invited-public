import { test } from "@playwright/test";

// For a test that gives every page it checks a size of its own: each page comes from a context made with a `viewport`,
// and the test reads nothing of the setup (its page, its size, its name). In one engine the phone and desktop setups
// differ only in their size, so its desktop run repeats its phone run: the desktop setup skips it. (Measured
// 2026-11-26: a context made with a `viewport` keeps that size in every setup; one made with none takes the setup's,
// so a test with such a context does not call this.) Call it first in the test.
export function ownSizeOnly() {
  const setup = test.info().project.name;
  const phone = setup.replace(/-desktop$/, "-phone");
  test.skip(setup.endsWith("-desktop"), `every page here has its own size, so ${phone} runs this test the same way`);
}

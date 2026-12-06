// Less motion: what the person's device asks for, or what the practice page's switch says over it. Each part that
// moves asks here (the scene, the flight, a scroll). The styles follow the same answer: a style for less motion, or for
// full motion, sits under the device's own question (`@media (prefers-reduced-motion: ...)`). So the switch rewrites
// that question, in each rule that asks it, to a plain yes or no, and puts it back when it lets go.

const QUESTION = /\(\s*prefers-reduced-motion\s*:\s*(reduce|no-preference)\s*\)/g;
// A media query that is always true, and one that is never true.
const ALWAYS = "(min-width: 0px)";
const NEVER = "(max-width: -1px)";

// The switch: null while the device decides.
let asked: boolean | null = null;

export function lessMotion(): boolean {
  return asked ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

// Each rule's own question, as its stylesheet had it before the switch rewrote it.
const own = new WeakMap<CSSMediaRule, string>();

function rewrite(rules: CSSRuleList) {
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSMediaRule) {
      const question = own.get(rule) ?? rule.media.mediaText;
      if (question.match(QUESTION)) {
        own.set(rule, question);
        const now =
          asked === null ? question : question.replace(QUESTION, (_, wants: string) => ((wants === "reduce") === asked ? ALWAYS : NEVER));
        if (rule.media.mediaText !== now) rule.media.mediaText = now;
      }
    }
    if ("cssRules" in rule) rewrite((rule as CSSGroupingRule).cssRules);
  }
}

function rewriteAll() {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      rewrite(sheet.cssRules);
    } catch {
      // A stylesheet from another site cannot be read. This site loads none.
    }
  }
}

// A look's art brings its own styles as it is drawn, and a new theme brings new ones: each is rewritten as it comes.
const isStyle = (node: Node | null) =>
  node instanceof HTMLStyleElement || node instanceof SVGStyleElement || node instanceof HTMLLinkElement;
// A style's own words changed, or a style came: inside a drawing that came, too.
const bringsStyle = (change: MutationRecord) =>
  isStyle(change.target) ||
  isStyle(change.target.parentNode) ||
  Array.from(change.addedNodes).some((node) => isStyle(node) || (node instanceof Element && node.querySelector("style, link") !== null));
// Made at the first switch: a page with no switch, and code that runs with no page (the theme generator), make none.
let watching: MutationObserver | null = null;
const watch = () =>
  new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of Array.from(change.addedNodes))
        if (node instanceof HTMLLinkElement) node.addEventListener("load", rewriteAll, { once: true });
    if (changes.some(bringsStyle)) rewriteAll();
  });

// The practice page's switch: true or false holds over the device; null gives the choice back to the device.
export function askForLessMotion(less: boolean | null) {
  asked = less;
  rewriteAll();
  if (less === null) watching?.disconnect();
  else {
    watching ??= watch();
    watching.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
}

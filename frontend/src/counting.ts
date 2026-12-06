// Counting visits with Umami, the host's own counting tool. No name, no code, and nothing a guest typed is ever
// in a count. The page loads Umami's script only when the server said that this is a guest and gave the script's
// address; the host's page is given none. A count never throws: counting must not reach the invitation.

export type Counting = { script: string; website: string };
type Data = Record<string, string>;
type Tool = { track: (name: string, data?: Data) => void };

// A count made before the script has loaded is kept, up to this many, and sent when it loads.
const KEPT = 20;

export function aCounter() {
  // "waiting": the page does not know yet. "on": the script is loaded. "off": no counting on this page, for good.
  let state: "waiting" | "on" | "off" = "waiting";
  let asked = false;
  const kept: [string, Data | undefined][] = [];
  const done = new Set<string>();

  function count(name: string, data?: Data) {
    try {
      if (state === "on") (window as { umami?: Tool }).umami?.track(name, data);
      else if (state === "waiting" && kept.length < KEPT) kept.push([name, data]);
    } catch {
      // a counting error must never reach the invitation
    }
  }
  // For a thing that is counted once for each load of the page.
  function countOnce(name: string) {
    if (done.has(name)) return;
    done.add(name);
    count(name);
  }
  function stop() {
    state = "off";
    kept.length = 0;
  }
  // Load the script, once. With no counting values (a site without counting, or the host's page) the page never counts.
  function start(counting: Counting | null | undefined) {
    if (asked || state !== "waiting") return;
    if (!counting) return stop();
    asked = true;
    const tag = document.createElement("script");
    tag.defer = true;
    tag.src = counting.script;
    tag.dataset.websiteId = counting.website;
    // Umami leaves out everything after the "?" of the page's address.
    tag.dataset.excludeSearch = "true";
    tag.onload = () => {
      if (!(window as { umami?: Tool }).umami) return stop();
      state = "on";
      for (const [name, data] of kept.splice(0)) count(name, data);
    };
    // An ad blocker, or Umami is down: the invitation works as before, and counts nothing.
    tag.onerror = stop;
    document.head.append(tag);
  }
  return { count, countOnce, start, stop };
}

// The page's one counter.
export const { count, countOnce, start: startCounting, stop: stopCounting } = aCounter();

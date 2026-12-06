// Give the tests a page to draw into, and empty it after each test.
import { afterEach } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://127.0.0.1/" });

// The page's tests run as for a person who asked for less motion: a reveal then changes the card at once, with
// no clock to wait for. The motion itself has tests of its own (scene.test.ts), which ask for it.
const ask = window.matchMedia.bind(window);
window.matchMedia = ((query: string) =>
  query.includes("prefers-reduced-motion")
    ? { matches: true, media: query, addEventListener() {}, removeEventListener() {} }
    : ask(query)) as typeof window.matchMedia;

const { cleanup } = await import("@testing-library/react");
afterEach(() => cleanup());

// A page waits for its art before it draws (main.tsx). So the art is here before any test draws one.
const { loadTheme, THEMES } = await import("./themes");
await Promise.all(THEMES.map(({ key }) => loadTheme(key)));

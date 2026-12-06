import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import {
  bumpWhenMet,
  callNowAndThen,
  FIRST_WALK,
  goble,
  makeRoomWhenNear,
  onStrut,
  setCall,
  stepAside,
  stillPlease,
  strut,
  unlockSound,
} from "../scene";
import { useTheme } from "../themes";
import type { CornerPass } from "../themes/theme";
import { WelcomeMascot } from "./Mascot";

// What is around the card: the house photo behind it, the falling leaves and treats, the pumpkin in the corner,
// the large turkey that walks across the bottom, and the words that show over the house during a reveal; or what
// another theme has in their places (`themes/`). All of it is for the eye only.

// One thing that falls. Its path and its pace come from its number, so that no two fall alike and none is random:
// the leaves look the same on every visit.
function Floater({ nth, size, left, says, children }: { nth: number; size: number; left?: number; says?: string; children: ReactNode }) {
  const side = nth % 2 ? 1 : -1;
  const style = {
    left: `${left ?? 4 + ((nth * 17) % 90)}%`,
    width: size,
    height: size,
    "--dx": `${side * (18 + (nth % 5) * 14)}px`,
    "--spin": `${side * (size > 34 ? 36 : 70 + (nth % 4) * 28)}deg`,
    "--peak": size > 36 ? "0.62" : "0.78",
    animationDuration: `${16 + (nth % 7) * 2.1}s`,
    animationDelay: `${-nth * 2.3}s`,
  } as CSSProperties;
  return (
    <div className="leaf" style={style}>
      {says && <span className="speech">{says}</span>}
      <svg className="sprite" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        {children}
      </svg>
    </div>
  );
}

// What watches a pass for the corner, by what the pass does with it (`CornerPass`). A crosser that flies over the corner,
// or passes behind it, does nothing with it: nothing watches.
const WATCHES: Partial<Record<CornerPass, (crosser: Element, corner: Element) => () => void>> = {
  bumped: bumpWhenMet,
  "makes-room": makeRoomWhenNear,
};

// `seen` is false while the opening flight is over the page. `greets`: the mascot pops up beside the welcome's words;
// false on a visit that had its flight, which has greeted already.
export function Scene({ seen = true, greets = true }: { seen?: boolean; greets?: boolean }) {
  const theme = useTheme();
  const turkey = useRef<HTMLDivElement>(null);
  // How many passes the one that crosses has begun: what it says goes in turn, one each pass.
  const [walks, setWalks] = useState(0);
  const pumpkin = useRef<SVGSVGElement>(null);
  // The theme's call, and what a pass does with its corner, as the passes read them.
  const pass = useRef(theme.corner.pass);
  pass.current = theme.corner.pass;
  useEffect(() => {
    setCall(theme.call);
    return () => setCall(goble);
  }, [theme.call]);
  // A new theme's sayings start from their first: Thanksgiving's turkey says "Goble! Goble!" first again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the count starts again when the theme changes
  useEffect(() => setWalks(0), [theme.key]);

  // The large turkey walks now and then, and when the page asks; it calls at some of its walks. At the end of
  // its walk it bumps the pumpkin; another look's corner may make room for its crosser (`WATCHES`). The next walk
  // comes 26 s after the last one, whoever asked for that one: a walk after a yes gets its whole way across.
  useEffect(() => {
    let endWatch = () => {};
    let next: ReturnType<typeof setTimeout>;
    const walk = () => {
      clearTimeout(next);
      next = setTimeout(walk, 26000);
      const el = turkey.current;
      if (!el || stillPlease()) return;
      el.classList.remove("go");
      void el.offsetWidth; // start the walk again
      el.classList.add("go");
      setWalks((now) => now + 1);
      callNowAndThen();
      endWatch();
      const watch = WATCHES[pass.current];
      if (pumpkin.current && watch) endWatch = watch(el, pumpkin.current);
    };
    onStrut(walk);
    next = setTimeout(walk, 26000);
    return () => {
      onStrut(null);
      endWatch();
      clearTimeout(next);
    };
  }, []);

  // Its first walk comes soon after the page can be seen: after the opening flight, when there is one. One
  // walk, and here only: a walk behind the flight would be for no one. Art that comes later waits for no next walk:
  // its first one follows it.
  const crosses = Boolean(theme.crosser.art);
  useEffect(() => {
    if (!seen || !crosses) return;
    const first = setTimeout(strut, FIRST_WALK);
    return () => clearTimeout(first);
  }, [seen, crosses]);

  // A browser plays no sound before the person has tapped or typed.
  useEffect(() => {
    document.addEventListener("pointerdown", unlockSound, true);
    document.addEventListener("keydown", unlockSound, true);
    return () => {
      document.removeEventListener("pointerdown", unlockSound, true);
      document.removeEventListener("keydown", unlockSound, true);
    };
  }, []);

  // The pumpkin stays in front, in its corner, and fades out of the card's way (`stepAside`).
  useEffect(() => {
    const look = () => {
      if (pumpkin.current) stepAside(pumpkin.current);
    };
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    const often = setInterval(look, 400); // the card also changes under it without a scroll
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
      clearInterval(often);
    };
  }, []);

  return (
    <div className="scene" aria-hidden="true">
      <div className="bg" />
      <div className="leaves">
        {Array.from({ length: 8 }, (_, nth) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the eight leaves are told apart by their number alone
          <Floater key={`leaf-${nth}`} nth={nth} size={16 + (nth % 4) * 7}>
            {theme.small(nth)}
          </Floater>
        ))}
        {theme.falling.map(([drawing, size, left, says], nth) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is fixed
          <Floater key={`treat-${nth}`} nth={nth + 8} size={size} left={left} says={says}>
            {drawing}
          </Floater>
        ))}
      </div>
      {theme.crosser.art && (
        <div
          className={[
            "strutter",
            theme.crosser.wide && "wide",
            theme.crosser.flies && "flies",
            theme.crosser.glides && "glides",
            theme.crosser.rolls && "rolls",
          ]
            .filter(Boolean)
            .join(" ")}
          ref={turkey}
        >
          <span className="speech">{theme.crosser.says[Math.max(0, walks - 1) % theme.crosser.says.length]}</span>
          <svg className="strutter-turkey" viewBox={theme.crosser.box} aria-hidden="true">
            {theme.crosser.art}
          </svg>
        </div>
      )}
      <svg className="pumpkin" ref={pumpkin} viewBox="0 0 64 64" aria-hidden="true">
        {theme.corner.art}
      </svg>
      {/* The words over the house while the card is away. scene.ts fills them and the sparks. */}
      <div className="encore">
        <div className="encore-fx" id="encore-fx" />
        <div className="encore-words words-on-picture">
          <p className="encore-title" id="encore-title" />
          <p className="encore-line" id="encore-line" />
        </div>
        {greets && <WelcomeMascot />}
      </div>
    </div>
  );
}

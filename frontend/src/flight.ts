// The flight: the opening of a first visit. From the stars down to Earth, down to the city, through the clouds
// to the house; then the card. It plays the first time a browser opens each invitation; a later visit to that
// invitation goes straight to the card, and "Watch the flight again" at the foot of the card plays it once more.
//
// Ported from today's app (private/index.html) with its numbers unchanged. It is plain code that draws on three
// canvases by its own clock; Flight.tsx gives it the elements. Every picture is this site's own, served behind
// the link (/api/map, /api/earth.jpg): the flight sends no request to anyone else.
import type { Town } from "./api/client";
import { count } from "./counting";
import { lessMotion } from "./motion";
import { drawnTheme } from "./themes";

// The flight lands on the event's town (the host picks it: `Town`), as a town. The house's own location is never
// on this site. Until the town is known the flight waits on the stars; a flight that starts without it turns
// toward the middle of the country, and shows no ground pictures.
const MIDDLE = { lat: 39.83, lon: -98.58 };
const LEVELS = [0, 2, 4, 6, 8, 10, 12, 14];
// This site's pictures: one per level, its tiles already joined. Each size reaches this many tiles left-and-right
// and up-and-down of the middle one. tools/fetch_map.py and backend/events/townmap.py have the same numbers. A
// town that the host picked has no large size.
const SIZES: [string, number, number][] = [
  ["s", 1, 2],
  ["m", 3, 3],
  ["l", 5, 3],
];
const ZOOM = 5000; // the way down takes this long, in thousandths of a second
const RAD = Math.PI / 180;
const HANDOVER = 4.2; // the zoom at which the globe starts to give way to the map

type Tile = {
  z: number;
  tx: number;
  ty: number;
  cols: number;
  rows: number;
  img: HTMLImageElement;
  ok: boolean;
  done: boolean;
  at: number;
};

// The names in the browser's storage that say this page's opening was seen; the first is the one to write. The
// server draws them (`flight_marks`, shell.py), because the page must decide before the invitation comes: one name
// for each invitation, so that no tab rewrites what another tab wrote. None: a page with no opening of its own.
const marks = () => document.querySelector<HTMLMetaElement>('meta[name="flight-marks"]')?.content.split(" ") ?? [];

// The opening of this visit: none; this page's first, which its marks ask for; or once more, which the address
// asks for (?flight=1). None on a page with no theme (the host's list, a stranger's page), also when the address
// asks. None for a person who asked for less motion. None when this browser has seen this page's opening, unless
// the address asks for it again. A browser that keeps nothing sees the first each time.
export type Opening = "none" | "first" | "again";

export function opening(): Opening {
  if (drawnTheme() === null) return "none";
  if (lessMotion()) return "none";
  if (new URLSearchParams(window.location.search).has("flight")) return "again";
  const names = marks();
  if (names.length === 0) return "none";
  try {
    return names.some((name) => localStorage.getItem(name) === "seen") ? "none" : "first";
  } catch {
    return "first";
  }
}

export const shouldFly = (): boolean => opening() !== "none";

// A request to play the flight again has done its job once the page is open: a refresh must not play it once more.
export function forgetTheAsk() {
  if (new URLSearchParams(window.location.search).has("flight")) window.history.replaceState(null, "", window.location.pathname);
}

function merc(z: number, { lat, lon }: { lat: number; lon: number }) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const s = Math.sin(lat * RAD);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  return { x, y, n };
}

// How far level z has faded in. Each level dissolves in over the one below it as the zoom passes it, so there is
// no jump in sharpness or colour.
const fadeOf = (z: number, zoom: number) => (z <= 2 ? 1 : Math.max(0, Math.min(1, (zoom - z) / 0.6)));

// Play the flight in `voyage` (the element Flight.tsx draws). `onDone` runs once, when it has ended by itself or
// by a tap or a key. `tell` counts it (a test gives its own). `town` says the event's town once the invitation has
// come: undefined until then, null when there is none. Returns what stops it and cleans up (the page left, or the
// element is gone).
export function fly(
  voyage: HTMLElement,
  onDone: () => void,
  tell: (name: string) => void = count,
  town: () => Town | null | undefined = () => undefined,
): () => void {
  const find = <T extends Element>(name: string) => voyage.querySelector<T>(name) as T;
  const [label, stars, map, globeCanvas] = [
    find<HTMLElement>(".voyage-label"),
    find<HTMLCanvasElement>(".stars"),
    find<HTMLCanvasElement>(".earthmap"),
    find<HTMLCanvasElement>(".globe"),
  ];
  let timers: ReturnType<typeof setTimeout>[] = [];
  let finished = false;
  let raf = 0;
  const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));

  // This browser has seen this page's opening. A browser that keeps nothing will see it again next time.
  function seen() {
    const [own] = marks();
    if (!own) return;
    try {
      localStorage.setItem(own, "seen");
    } catch {
      // nothing to do
    }
  }

  function finish(event?: Event) {
    if (finished) return;
    finished = true;
    // A tap or a key is the person's own choice, also on the stars before the way down began: no flight next time.
    if (event?.type) seen();
    // By itself: watched. By a tap or a key: skipped.
    tell(event?.type ? "flight-skipped" : "flight-watched");
    if (raf) cancelAnimationFrame(raf);
    for (const timer of timers) clearTimeout(timer);
    voyage.classList.add("voyage-done");
    voyage.setAttribute("aria-hidden", "true");
    voyage.removeAttribute("tabindex"); // no longer a button to reach
    onDone();
  }

  function paintStars() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    stars.width = Math.floor(window.innerWidth * dpr);
    stars.height = Math.floor(window.innerHeight * dpr);
    const ctx = stars.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#05060d";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    for (let i = 0; i < 140; i++) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(246,239,226,${0.35 + Math.random() * 0.65})`;
      ctx.arc(Math.random() * window.innerWidth, Math.random() * window.innerHeight, Math.random() * 1.4 + 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) find<HTMLElement>(".skip-hint").textContent = "Click to skip";

  // ---- The ground pictures: one for each level, of the size that covers this window, once the town is known. ----
  const tiles: Tile[] = [];
  // The town, once known; and the point the flight goes down to.
  let place: Town | null | undefined;
  let point = MIDDLE;
  // A window larger than the largest pictures keeps one level more in view, so its edges are soft, not blank.
  let covered = true;
  function know() {
    if (place !== undefined) return;
    place = town();
    if (place) load(place);
  }
  function load(at: Town) {
    point = at;
    // Enough 256px tiles each way to cover the screen, so a wide desktop window gets no blurry edges.
    const radX = Math.ceil(window.innerWidth / 512);
    const radY = Math.ceil(window.innerHeight / 512);
    const sizes = at.large ? SIZES : SIZES.filter((one) => one[0] !== "l");
    const size = sizes.find((one) => radX <= one[1] && radY <= one[2]) ?? sizes[sizes.length - 1];
    covered = radX <= size[1] && radY <= size[2];
    for (const z of LEVELS) {
      const m = merc(z, point);
      const cy = Math.floor(m.y);
      // The world does not repeat up and down, so far out a picture stops at its edge.
      const top = Math.max(0, cy - size[2]);
      const bottom = Math.min(m.n - 1, cy + size[2]);
      const img = new Image();
      const tile: Tile = {
        z,
        tx: Math.floor(m.x) - size[1],
        ty: top,
        cols: 2 * size[1] + 1,
        rows: bottom - top + 1,
        img,
        ok: false,
        done: false,
        at: 0,
      };
      img.onload = () => {
        tile.ok = true;
        tile.done = true;
        tile.at = performance.now();
      };
      img.onerror = () => {
        tile.done = true;
      };
      img.src = `/api/map/${size[0]}/${z}.jpg`;
      tiles.push(tile);
    }
  }

  // ---- A real globe for the far-out view, drawn with WebGL from one picture of Earth that this site serves.
  // Without WebGL, the flat-map planet in drawZoom is used instead. ----
  // A browser or a graphics driver may refuse here in its own way. Whatever goes wrong, the flat map is used.
  const gl = (() => {
    try {
      return globeCanvas.getContext("webgl", { antialias: false });
    } catch {
      return null;
    }
  })();
  // On the globe, one radian of ground covers this many pixels at zoom 0. It matches the flat map's scale at the
  // town, so the hand-over from globe to map lines up. The flight starts with the globe about a third of the
  // screen across. Both follow the town's point, as the way down begins (`begin`).
  let globeScale = 1;
  let globeStart = 0;
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  let globeOn = false;
  let earthDone = !gl;
  let earthOk = false;
  let zoomOrigin = 0;

  if (gl) {
    try {
      const vertex = "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }";
      // Where the picture's left and right edges meet, the graphics card would blur a thin line. With this
      // extension the shader can tell, and reads the picture the other way round there.
      const seamFix = Boolean(gl.getExtension("OES_standard_derivatives"));
      const fragment = [
        seamFix ? "#extension GL_OES_standard_derivatives : enable" : "",
        "precision highp float;",
        "uniform vec2 uCenter;",
        "uniform float uRadius;",
        "uniform float uLat;",
        "uniform float uLon;",
        "uniform float uFlat;",
        "uniform sampler2D uEarth;",
        "const float PI = 3.141592653589793;",
        "void main() {",
        "  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;",
        "  float d = length(p);",
        // Outside the disc: a thin glow of air, fading into space.
        "  float air = smoothstep(1.16, 1.0, d) * 0.5 * (1.0 - uFlat);",
        "  vec4 sky = vec4(vec3(0.45, 0.68, 1.0) * air, air);",
        "  if (d >= 1.0) { gl_FragColor = sky; return; }",
        "  float z = sqrt(1.0 - d * d);",
        // Turn the point under this pixel into a latitude and longitude.
        "  float y = p.y * cos(uLat) + z * sin(uLat);",
        "  float depth = z * cos(uLat) - p.y * sin(uLat);",
        "  float lon = uLon + atan(p.x, depth);",
        "  float lat = asin(clamp(y, -1.0, 1.0));",
        "  float u = fract(lon / (2.0 * PI) + 0.5);",
        seamFix ? "  float shifted = fract(u + 0.5) - 0.5; if (fwidth(shifted) < fwidth(u) - 0.001) u = shifted;" : "",
        "  vec3 land = texture2D(uEarth, vec2(u, 0.5 - lat / PI)).rgb;",
        // Sunlight from the upper left, a dark far side, a blue rim. All ease away (uFlat) as the globe fills the
        // screen, to match the evenly lit map that takes over.
        "  float sun = smoothstep(-0.3, 0.7, dot(vec3(p, z), normalize(vec3(-0.5, 0.4, 0.77))));",
        "  vec3 lit = land * mix(0.16 + 0.94 * sun, 1.0, uFlat);",
        "  lit += vec3(0.3, 0.5, 1.0) * pow(1.0 - z, 3.0) * 0.7 * (1.0 - uFlat);",
        "  float edge = clamp((1.0 - d) * uRadius, 0.0, 1.0);",
        "  gl_FragColor = mix(sky, vec4(lit, 1.0), edge);",
        "}",
      ].join("\n");
      const program = gl.createProgram();
      if (program) {
        for (const [kind, source] of [
          [gl.VERTEX_SHADER, vertex],
          [gl.FRAGMENT_SHADER, fragment],
        ] as [number, string][]) {
          const shader = gl.createShader(kind);
          if (!shader) continue;
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook
        gl.useProgram(program);
        // One rectangle over the whole screen; the shader draws the sphere inside it.
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const corner = gl.getAttribLocation(program, "a");
        gl.enableVertexAttribArray(corner);
        gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
        for (const name of ["uCenter", "uRadius", "uLat", "uLon", "uFlat"]) uniforms[name] = gl.getUniformLocation(program, name);
        const usable = gl.getProgramParameter(program, gl.LINK_STATUS) && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
        const earth = new Image();
        earth.onload = () => {
          gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, earth);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          earthOk = Boolean(usable);
          earthDone = true;
        };
        earth.onerror = () => {
          earthDone = true;
        };
        earth.src = "/api/earth.jpg";
      } else earthDone = true;
    } catch {
      // The set-up of the globe failed part of the way: no globe.
      earthDone = true;
    }
  }

  function drawGlobe(zoom: number, now: number) {
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.floor(window.innerWidth * dpr);
    const bh = Math.floor(window.innerHeight * dpr);
    if (globeCanvas.width !== bw || globeCanvas.height !== bh) {
      globeCanvas.width = bw;
      globeCanvas.height = bh;
    }
    // The globe fades in from the stars, and gives way to the flat map after the hand-over.
    const given = Math.max(0, Math.min(1, (zoom - HANDOVER) / 0.8));
    globeCanvas.style.opacity = String((1 - given) * Math.min(1, (now - zoomOrigin) / 450));
    if (given >= 1) return;
    // It turns toward the town as it comes closer, and faces it square-on by the hand-over.
    const left = Math.max(0, 1 - (zoom - globeStart) / (HANDOVER - globeStart));
    const turn = left * left;
    gl.viewport(0, 0, bw, bh);
    gl.uniform2f(uniforms.uCenter, bw / 2, bh / 2);
    gl.uniform1f(uniforms.uRadius, globeScale * 2 ** zoom * dpr);
    gl.uniform1f(uniforms.uLat, (point.lat - 26 * turn) * RAD);
    gl.uniform1f(uniforms.uLon, (point.lon + 80 * turn) * RAD);
    gl.uniform1f(uniforms.uFlat, Math.max(0, Math.min(1, (zoom - (HANDOVER - 1.2)) / 1.2)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function drawZoom(zoom: number, now: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bw = Math.floor(w * dpr);
    const bh = Math.floor(h * dpr);
    if (map.width !== bw || map.height !== bh) {
      map.width = bw;
      map.height = bh;
    }
    const ctx = map.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // While the globe is up, the flat map waits until just before the hand-over.
    if (globeOn && zoom < HANDOVER - 0.3) return;

    // Far out, the flat map is clipped to a disc, so Earth is a planet among the stars and not a square. The disc
    // grows with the zoom until it covers the screen.
    const north = merc(0, point).y;
    const globe = Math.min(north, 1 - north) * 256 * 2 ** zoom;
    const cover = Math.hypot(w, h) / 2;
    const planet = !globeOn && globe < cover;
    if (planet) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, globe, 0, Math.PI * 2);
      ctx.clip();
    }

    // The highest level that is fully faded in and fully loaded hides everything below it.
    let base = 0;
    for (const z of LEVELS) {
      if (fadeOf(z, zoom) < 1) break;
      if (tiles.every((tile) => tile.z !== z || tile.ok)) base = z;
    }
    if (!covered) base = Math.max(0, base - 2);

    for (const z of LEVELS) {
      const fade = fadeOf(z, zoom);
      if (z < base || fade <= 0) continue;
      const m = merc(z, point);
      const tilePx = 256 * 2 ** (zoom - z);
      for (const tile of tiles) {
        if (tile.z !== z || !tile.ok) continue;
        const left = w / 2 + (tile.tx - m.x) * tilePx;
        const topPx = h / 2 + (tile.ty - m.y) * tilePx;
        const wide = tile.cols * tilePx + 1;
        const tall = tile.rows * tilePx + 1;
        if (left > w || topPx > h || left + wide < 0 || topPx + tall < 0) continue;
        // A picture that arrives late fades in too, so it does not pop.
        ctx.globalAlpha = Math.min(fade, (now - tile.at) / 250);
        ctx.drawImage(tile.img, left, topPx, wide, tall);
      }
    }
    ctx.globalAlpha = 1;

    if (planet) {
      // Shade the far side and add a thin band of air. Both ease away as the planet fills the screen.
      const strength = Math.min(1, (cover - globe) / (cover * 0.5));
      const shade = ctx.createRadialGradient(w / 2 - globe * 0.4, h / 2 - globe * 0.4, globe * 0.2, w / 2, h / 2, globe * 1.05);
      shade.addColorStop(0, "rgba(5, 6, 13, 0)");
      shade.addColorStop(1, `rgba(5, 6, 13, ${0.62 * strength})`);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      const air = ctx.createRadialGradient(w / 2, h / 2, globe, w / 2, h / 2, globe * 1.14);
      air.addColorStop(0, `rgba(130, 180, 255, ${0.45 * strength})`);
      air.addColorStop(1, "rgba(130, 180, 255, 0)");
      ctx.fillStyle = air;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, globe * 1.14, 0, Math.PI * 2);
      ctx.arc(w / 2, h / 2, globe, 0, Math.PI * 2, true);
      ctx.fill();
    }
  }

  function zoomFrame(now: number) {
    if (finished) return;
    const p = Math.min(1, Math.max(0, (now - zoomOrigin) / ZOOM));
    // Ease in and out: a slow turn of the globe at the start, and a soft landing.
    const eased = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
    const from = globeOn ? globeStart : 0.9;
    const zoom = from + eased * (14.7 - from);
    if (globeOn) drawGlobe(zoom, now);
    drawZoom(zoom, now);
    const says = zoom < from + 0.5 ? "Somewhere above it all" : zoom < 7.5 || !place ? "Earth" : place.says;
    if (label.textContent !== says) label.textContent = says;
    if (p < 1) raf = requestAnimationFrame(zoomFrame);
  }

  function begin() {
    // The flight counts as seen from here, not from the wait before it: a page that was closed on the stars
    // shows it next time.
    seen();
    // A town that comes later than this is not used: the way down has begun.
    if (place === undefined) place = null;
    globeScale = 256 / (2 * Math.PI * Math.cos(point.lat * RAD));
    globeStart = Math.log2((0.36 * Math.min(window.innerWidth, window.innerHeight)) / globeScale);
    globeOn = earthOk;
    globeCanvas.dataset.on = globeOn ? "1" : "0";
    voyage.classList.add("show-earth");
    zoomOrigin = performance.now();
    raf = requestAnimationFrame(zoomFrame);
    later(ZOOM - 500, () => voyage.classList.add("in-clouds"));
    later(ZOOM + 400, () => voyage.classList.add("show-house"));
    later(ZOOM + 2400, finish);
  }

  // Hold on the stars until the town is known and its first map pictures are in (3 seconds at most), so the flight
  // does not start on a blank or half-drawn Earth.
  const opened = performance.now();
  function waitForMap() {
    if (finished) return;
    know();
    const waited = performance.now() - opened;
    const ready = earthDone && place !== undefined && tiles.every((tile) => tile.z > 6 || tile.done);
    if (waited < 800 || (waited < 3000 && !ready)) {
      raf = requestAnimationFrame(waitForMap);
      return;
    }
    begin();
  }

  paintStars();
  know();
  label.textContent = "Somewhere above it all";
  raf = requestAnimationFrame(waitForMap);

  const key = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") finish(event);
  };
  voyage.addEventListener("pointerdown", finish);
  voyage.addEventListener("keydown", key);

  return () => {
    // The element is going away: stop the clocks. This is not an end of the flight, so nothing is counted.
    finished = true;
    if (raf) cancelAnimationFrame(raf);
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    voyage.removeEventListener("pointerdown", finish);
    voyage.removeEventListener("keydown", key);
  };
}

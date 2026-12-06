// The host's own picture behind the card, as the host's browser makes it before it is sent: shrunk, with the
// evening look and the hidden spots in its pixels. The file that the host chose never leaves this browser;
// what is sent is the picture as it shows here. The server makes it anew once more (`backend/events/picture.py`).

// The long side of what is sent, at most. The built-in picture is this large.
export const LONGEST = 2000;
// Under this, on its long side, a picture can look soft behind the card of a large screen.
const SMALL = 1200;
export const MOST_SPOTS = 5;

// A box over a part of the picture that guests must not read: a house number, a licence plate. Each number is
// a part of the picture's width or height, from 0 to 1, so that a spot stays in its place at any size.
export type Spot = { x: number; y: number; w: number; h: number };
// A new spot: in the middle, in the shape of a number plate.
export const A_SPOT: Spot = { x: 0.44, y: 0.47, w: 0.12, h: 0.06 };
// The smallest a spot may be, and how far one press of an arrow key moves or sizes it.
const LEAST = 0.02;
export const STEP = 0.01;

const within = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

// How the picture is framed behind the card on one screen: where it sits across the room it has to move, from 0
// (its left or top edge shows) to 1 (its right or bottom edge shows), and how many times larger than the size that
// just fills the screen. Any such frame fills the screen: none can show a gap (`backend/events/picture.py`).
export type Frame = { x: number; y: number; zoom: number };
// A window taller than it is wide is a phone's; any other is a computer's (`.bg` in styles.css).
export type Screen = "phone" | "computer";
export type Framing = Record<Screen, Frame>;
export const SCREENS: Screen[] = ["phone", "computer"];
export const MIDDLE: Frame = { x: 0.5, y: 0.5, zoom: 1 };
export const IN_THE_MIDDLE: Framing = { phone: MIDDLE, computer: MIDDLE };
export const MOST_ZOOM = 3;
// How far one press of an arrow key moves the picture: a part of the room it has to move.
export const PAN_STEP = 0.05;

// A frame moved by this much and zoomed to this, kept where it fills the screen. To a ten-thousandth: finer
// than a point on any screen, and steps of a key add up to round numbers.
const fine = (value: number) => Math.round(value * 10_000) / 10_000;
export function reframed(frame: Frame, by: { x?: number; y?: number; zoom?: number }): Frame {
  return {
    x: fine(within(frame.x + (by.x ?? 0), 0, 1)),
    y: fine(within(frame.y + (by.y ?? 0), 0, 1)),
    zoom: fine(within(by.zoom ?? frame.zoom, 1, MOST_ZOOM)),
  };
}

// A framing as it was kept, or the middle for each screen that is not one.
export function asFraming(kept: unknown): Framing {
  const one = (frame: unknown): Frame => {
    const { x, y, zoom } = (typeof frame === "object" && frame !== null ? frame : {}) as Record<string, unknown>;
    if (![x, y, zoom].every((part) => typeof part === "number" && Number.isFinite(part))) return MIDDLE;
    return { x: within(x as number, 0, 1), y: within(y as number, 0, 1), zoom: within(zoom as number, 1, MOST_ZOOM) };
  };
  const framing = (typeof kept === "object" && kept !== null ? kept : {}) as Record<string, unknown>;
  return { phone: one(framing.phone), computer: one(framing.computer) };
}

// The room, in points, that a picture of this size has to move on a screen of that size, framed so: none in the
// way that the picture just fills.
function room(frame: Frame, screen: { width: number; height: number }, picture: { width: number; height: number }) {
  const fill = Math.max(screen.width / picture.width, screen.height / picture.height) * frame.zoom;
  return { x: picture.width * fill - screen.width, y: picture.height * fill - screen.height };
}

// A frame dragged by this many points on a screen of that size: the picture follows the finger, and stops at its edge.
export function dragged(
  frame: Frame,
  by: { x: number; y: number },
  screen: { width: number; height: number },
  picture: { width: number; height: number },
): Frame {
  const has = room(frame, screen, picture);
  return reframed(frame, { x: has.x > 0.5 ? -by.x / has.x : 0, y: has.y > 0.5 ? -by.y / has.y : 0 });
}

// A frame moved one step of an arrow key, the way the arrow points; not in a way that it has no room to move.
export function stepped(
  frame: Frame,
  way: { x: number; y: number },
  screen: { width: number; height: number },
  picture: { width: number; height: number },
): Frame {
  const has = room(frame, screen, picture);
  return reframed(frame, { x: has.x > 0.5 ? -way.x * PAN_STEP : 0, y: has.y > 0.5 ? -way.y * PAN_STEP : 0 });
}

const isMiddle = (frame: Frame) => frame.x === MIDDLE.x && frame.y === MIDDLE.y && frame.zoom === MIDDLE.zoom;

// The page's root says how the picture behind the card is framed, as the server says it in the page itself
// (`picture.framed` there, in the same numbers): the stylesheet frames it from these. A screen in the middle needs none.
export function frameRoot(root: HTMLElement, framing: Framing) {
  for (const screen of SCREENS) {
    const frame = framing[screen];
    if (isMiddle(frame)) {
      root.style.removeProperty(`--${screen}-at`);
      root.style.removeProperty(`--${screen}-zoom`);
    } else {
      root.style.setProperty(`--${screen}-at`, `${(frame.x * 100).toFixed(2)}% ${(frame.y * 100).toFixed(2)}%`);
      root.style.setProperty(`--${screen}-zoom`, frame.zoom.toFixed(3));
    }
  }
}

// A spot moved by this much, and made this much larger. It stays inside the picture.
export function moved(spot: Spot, by: { x?: number; y?: number; w?: number; h?: number }): Spot {
  const w = within(spot.w + (by.w ?? 0), LEAST, 1);
  const h = within(spot.h + (by.h ?? 0), LEAST, 1);
  return { x: within(spot.x + (by.x ?? 0), 0, 1 - w), y: within(spot.y + (by.y ?? 0), 0, 1 - h), w, h };
}

// The size the picture is sent at: its own shape, with its long side at `LONGEST` at most. Never larger than it is.
export function fitted(width: number, height: number): { width: number; height: number } {
  const by = Math.min(1, LONGEST / Math.max(width, height));
  return { width: Math.round(width * by), height: Math.round(height * by) };
}

// What the host is told of the picture as it is: nothing stops the host from using it.
export function notes(width: number, height: number): string[] {
  return [
    ...(Math.max(width, height) < SMALL ? [`This picture is small (${width} by ${height}). It can look soft on a large screen.`] : []),
    ...(height > width ? ["This picture is tall. A computer's screen shows only its middle band."] : []),
  ];
}

// Where the page asks for the picture behind the card. The mark changes when the host changes the picture, so
// that a page that shows the one before asks again; the page's own first load needs none.
export const photoAt = (mark: string) => `/api/photo?v=${mark || "built-in"}`;
// The name of the picture in use when the host downloads it: the event's name, in letters, numbers and dashes.
export function fileName(event: string): string {
  const words = event
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return words ? `${words}-picture.jpg` : "picture.jpg";
}

// Sky to ground: how far down the picture, and what each colour is multiplied by there. Deep blue overhead, a
// warm band low in the sky, the house and the lawn in evening shade. The built-in picture got the same grade
// (the tool that made it has these numbers for a picture 1500 high).
const DUSK: Array<[number, [number, number, number]]> = [
  [0, [0.2, 0.25, 0.48]],
  [430 / 1500, [0.52, 0.42, 0.58]],
  [700 / 1500, [1.0, 0.68, 0.48]],
  [860 / 1500, [0.68, 0.54, 0.54]],
  [1100 / 1500, [0.52, 0.48, 0.57]],
  [1, [0.42, 0.4, 0.49]],
];

// The middle one of some numbers: a few odd points (a leaf, a digit's edge) do not pull it.
function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[values.length >> 1] ?? 0;
}

// Paint a spot with the colour around it: what was there is replaced, not smeared, so nothing of it can be
// read back from what is sent.
function hide(ctx: CanvasRenderingContext2D, spot: Spot) {
  const { width, height } = ctx.canvas;
  const [x, y, w, h] = [Math.round(spot.x * width), Math.round(spot.y * height), Math.round(spot.w * width), Math.round(spot.h * height)];
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.2));
  // The band just outside the box, as four strips; a strip that is off the picture gives nothing.
  const strips = [
    [x - band, y - band, w + 2 * band, band],
    [x - band, y + h, w + 2 * band, band],
    [x - band, y, band, h],
    [x + w, y, band, h],
  ];
  const [reds, greens, blues]: number[][] = [[], [], []];
  for (const [left, top, wide, high] of strips) {
    const [l, t] = [Math.max(0, left), Math.max(0, top)];
    const [r, b] = [Math.min(width, left + wide), Math.min(height, top + high)];
    if (r <= l || b <= t) continue;
    const points = ctx.getImageData(l, t, r - l, b - t).data;
    // Every few points are enough for a middle colour.
    for (let at = 0; at < points.length; at += 4 * Math.max(1, Math.round(points.length / 4 / 600))) {
      reds.push(points[at]);
      greens.push(points[at + 1]);
      blues.push(points[at + 2]);
    }
  }
  ctx.fillStyle = `rgb(${middle(reds)}, ${middle(greens)}, ${middle(blues)})`;
  ctx.fillRect(x, y, w, h);
}

// Draw the picture as it will be sent: the chosen picture at the canvas's own size, then the hidden spots, then
// the evening look over all of it (so that a painted spot is in evening shade too).
export function draw(canvas: HTMLCanvasElement, source: CanvasImageSource, look: { evening: boolean; spots: Spot[] }) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const spot of look.spots) hide(ctx, spot);
  if (!look.evening) return;
  const grade = ctx.createLinearGradient(0, 0, 0, canvas.height);
  for (const [at, colour] of DUSK) grade.addColorStop(at, `rgb(${colour.map((part) => Math.round(part * 255)).join(", ")})`);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-over";
}

// The part of the picture that a screen of the canvas's shape shows behind the card, framed as `at` says: the
// page lays the picture over the whole window, as `.bg` in styles.css does.
export function frame(into: HTMLCanvasElement, from: HTMLCanvasElement, at: Frame = MIDDLE) {
  const ctx = into.getContext("2d");
  if (!ctx) return;
  const by = Math.max(into.width / from.width, into.height / from.height) * at.zoom;
  const [wide, high] = [into.width / by, into.height / by];
  ctx.drawImage(from, at.x * (from.width - wide), at.y * (from.height - high), wide, high, 0, 0, into.width, into.height);
}

// The file that the host chose, as a picture this browser can draw, with the size it has as a file. It fails
// for a file that this browser cannot read as a picture. What is held is a copy at the size that is sent, and
// the file's own points are let go: a phone's photo of 48 million points would hold some 190 MB for as long
// as the editor is open.
// A chosen picture as its editor holds it: what was read of the file, and what the host chose for it.
export type Edited = { read: Awaited<ReturnType<typeof read>>; evening: boolean; spots: Spot[]; framing: Framing };
// The host's own picture in use, framed anew: its file does not change, and is not sent again.
export type Reframed = { framing: Framing };
// A picture as the page shows it and "Save changes" sends it: how it is framed, and the JPEG of a chosen one. With
// no JPEG, it is the picture in use.
export type Framed = Reframed & { picture?: Blob };
// A picture on trial: the editor's picture, and the JPEG of it that "Save changes" would send.
export type Trial = Edited & { picture: Blob };

export async function read(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  const whole = new Image();
  whole.src = URL.createObjectURL(file);
  try {
    // A browser turns a camera's picture upright by itself here, and when it is drawn.
    await whole.decode();
  } finally {
    URL.revokeObjectURL(whole.src);
  }
  const [width, height] = [whole.naturalWidth, whole.naturalHeight];
  const source = document.createElement("canvas");
  Object.assign(source, fitted(width, height));
  source.getContext("2d")?.drawImage(whole, 0, 0, source.width, source.height);
  whole.removeAttribute("src");
  return { source, width, height };
}

// The canvas as the JPEG that is sent.
export function asJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((done, failed) =>
    canvas.toBlob((made) => (made ? done(made) : failed(new Error("no picture was made"))), "image/jpeg", 0.9),
  );
}

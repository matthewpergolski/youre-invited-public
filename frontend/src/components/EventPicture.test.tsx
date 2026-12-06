import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  asFraming,
  dragged,
  type Frame,
  type Framing,
  fileName,
  fitted,
  frame,
  IN_THE_MIDDLE,
  MIDDLE,
  moved,
  notes,
  photoAt,
  type Reframed,
  reframed,
  type Spot,
  stepped,
  type Trial,
} from "../picture";
import { EventPicture } from "./EventPicture";

afterEach(cleanup);

const aFile = (name = "yard.jpg") => new File(["made-up"], name, { type: "image/jpeg" });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
// Where a spot is, as the panel places it over the picture: in parts of a hundred.
const placeOf = (spot: HTMLElement) =>
  ["left", "top", "width", "height"].map((side) => Math.round(Number.parseFloat(spot.style.getPropertyValue(side))));

// The tests' page has no canvas: these stand in for the browser's own tools, and say what they were asked to do.
function tools(size = { width: 1600, height: 1200 }, readable = true) {
  const drawn: Array<{ evening: boolean; spots: Spot[] }> = [];
  // Each frame as it was last drawn, by its screen: the phone's canvas is 156 points wide, the computer's 384.
  const framed: Record<string, Frame> = {};
  return {
    drawn,
    framed,
    read: mock(async (_file: Blob) => {
      if (!readable) throw new Error("not a picture");
      return { source: document.createElement("canvas"), ...size };
    }),
    draw: mock((_canvas: HTMLCanvasElement, _source: CanvasImageSource, look: { evening: boolean; spots: Spot[] }) => {
      drawn.push(look);
    }),
    frame: mock((into: HTMLCanvasElement, _from: HTMLCanvasElement, at?: Frame) => {
      framed[into.width === 156 ? "phone" : "computer"] = at ?? MIDDLE;
    }),
    asJpeg: mock(async () => new Blob(["the picture as it shows"], { type: "image/jpeg" })),
  };
}

// The picture's part of the Event panel, in a draft. `drafted`: the draft's picture so far. `framing`: how the
// picture in use is framed.
function panel(
  mark: string,
  more: { with?: ReturnType<typeof tools>; drafted?: Trial | Reframed | "built-in" | null; name?: string; framing?: Framing } = {},
) {
  const using = more.with ?? tools();
  const opened = mock((_open: boolean) => {});
  // What went into the draft: a chosen picture's trial, or a new framing of the picture in use.
  const tried = mock((_trial: Trial) => {});
  const builtIn = mock(() => {});
  const notThis = mock(() => {});
  const draw = (undecided = 0) => (
    <EventPicture
      mark={mark}
      name={more.name ?? "Thanksgiving"}
      framing={more.framing ?? IN_THE_MIDDLE}
      drafted={more.drafted ?? null}
      undecided={undecided}
      onOpen={opened}
      onTry={tried as (picked: Trial | Reframed) => void}
      onBuiltIn={builtIn}
      onNotThis={notThis}
      tools={using}
    />
  );
  const view = render(draw());
  const choose = async (file = aFile()) => {
    const before = using.drawn.length;
    fireEvent.change(screen.getByLabelText("A picture from this phone or computer"), { target: { files: [file] } });
    await screen.findByRole("button", { name: "Try it on the page" });
    // The editor draws in an effect, which can run after this button is on the page.
    await waitFor(() => expect(using.drawn.length).toBeGreaterThan(before));
  };
  // Done was tapped in the panel, this many times.
  const doneTapped = (times: number) => view.rerender(draw(times));
  return { using, choose, opened, doneTapped, tried, builtIn, notThis };
}

test("the sizes and the notes: a picture is sent in its own shape, 2000 on its long side at most, and never made larger", () => {
  expect(fitted(4032, 3024)).toEqual({ width: 2000, height: 1500 });
  expect(fitted(3024, 4032)).toEqual({ width: 1500, height: 2000 });
  expect(fitted(800, 600)).toEqual({ width: 800, height: 600 });
  expect(notes(4032, 3024)).toEqual([]);
  expect(notes(1000, 750)).toEqual(["This picture is small (1000 by 750). It can look soft on a large screen."]);
  expect(notes(3024, 4032)).toEqual(["This picture is tall. A computer's screen shows only its middle band."]);
  expect(notes(600, 900)).toHaveLength(2);
  // The page asks for the picture by its mark; the built-in one has a name of its own there.
  expect([photoAt("0a1b2c3d4e5f"), photoAt("")]).toEqual(["/api/photo?v=0a1b2c3d4e5f", "/api/photo?v=built-in"]);
});

test("a spot stays inside the picture, and is never smaller than a finger can find", () => {
  const spot = { x: 0.44, y: 0.47, w: 0.12, h: 0.06 };
  expect(moved(spot, { x: 2 })).toEqual({ x: 0.88, y: 0.47, w: 0.12, h: 0.06 });
  expect(moved(spot, { x: -2, y: -2 })).toEqual({ x: 0, y: 0, w: 0.12, h: 0.06 });
  expect(moved(spot, { w: -1, h: -1 })).toEqual({ x: 0.44, y: 0.47, w: 0.02, h: 0.02 });
  // Made as wide as the picture: it starts at the picture's left edge.
  expect(moved(spot, { w: 2 })).toEqual({ x: 0, y: 0.47, w: 1, h: 0.06 });
});

test("the downloaded file is named for the event, in letters, numbers and dashes alone", () => {
  expect(fileName("Thanksgiving")).toBe("thanksgiving-picture.jpg");
  expect(fileName("  Harvest Supper, 2026!  ")).toBe("harvest-supper-2026-picture.jpg");
  expect(fileName("Café Noël / Year's end")).toBe("cafe-noel-year-s-end-picture.jpg");
  expect(fileName("!!!")).toBe("picture.jpg");
});

test("the picture in use can be downloaded: the built-in one and the host's own; not while a chosen picture is open, or the draft has another", async () => {
  const link = () => screen.queryByRole("link", { name: "Download this picture" });
  panel("");
  expect(link()?.getAttribute("href")).toBe(photoAt(""));
  expect(link()?.getAttribute("download")).toBe("thanksgiving-picture.jpg");
  // A computer downloads it: there is no line about Photos, and the tap is the link's own.
  expect(screen.queryByText("Save Image puts it in Photos.")).toBeNull();
  expect(fireEvent.click(link() as HTMLElement)).toBe(true);
  cleanup();
  panel("0a1b2c3d4e5f", { name: "Harvest Supper" });
  expect(link()?.getAttribute("href")).toBe(photoAt("0a1b2c3d4e5f"));
  expect(link()?.getAttribute("download")).toBe("harvest-supper-picture.jpg");
  cleanup();
  // A chosen picture open in the editor is not the picture in use: the link would give the other one.
  const two = panel("0a1b2c3d4e5f");
  await two.choose();
  expect(link()).toBeNull();
  press("Not this one");
  expect(link()).toBeTruthy();
  cleanup();
  panel("0a1b2c3d4e5f", { drafted: "built-in" });
  expect(link()).toBeNull();
});

// A phone's browser that can share a picture file, with its share sheet, and the server's picture: stand-ins
// that keep what they were given. `read` false: the picture cannot be read (no connection).
const realFetch = globalThis.fetch;
// The sheet opens only from a tap, as Safari's does: a share that comes later, after a wait, is refused.
let inTap = false;
function tap(element: HTMLElement) {
  inTap = true;
  try {
    return fireEvent.click(element);
  } finally {
    inTap = false;
  }
}
function aPhone({ read = true, closed = false, refused = false, slow = false } = {}) {
  const shared: File[][] = [];
  const asked: string[] = [];
  // A slow connection: the picture comes when the test says so.
  let arrive = () => {};
  const arrived = new Promise<void>((done) => {
    arrive = done;
  });
  // A finger, not a mouse: the share sheet is a phone's and a tablet's.
  window.matchMedia = ((query: string) => ({ matches: query === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
  Object.defineProperty(navigator, "canShare", { configurable: true, value: (data: ShareData) => (data.files ?? []).length > 0 });
  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: mock(async (data: ShareData) => {
      if (!inTap || refused) throw new DOMException("not from a tap", "NotAllowedError");
      if (closed) throw new DOMException("closed", "AbortError");
      shared.push(data.files ?? []);
    }),
  });
  globalThis.fetch = mock(async (input: RequestInfo | URL) => {
    asked.push(String(input));
    if (!read) throw new TypeError("no connection");
    if (slow) await arrived;
    return new Response(new Blob(["the picture in use"], { type: "image/jpeg" }));
  }) as unknown as typeof fetch;
  return { shared, asked, arrive };
}
const realMatchMedia = window.matchMedia;
afterEach(() => {
  window.matchMedia = realMatchMedia;
  Reflect.deleteProperty(navigator, "canShare");
  Reflect.deleteProperty(navigator, "share");
  globalThis.fetch = realFetch;
});
const theLink = () => screen.getByRole("link", { name: "Download this picture" });

test("on a phone that can share it, the link opens the share sheet with the picture in use, read before the tap and named for the event", async () => {
  const phone = aPhone();
  panel("0a1b2c3d4e5f", { name: "Harvest Supper" });
  expect(screen.getByText("Save Image puts it in Photos.")).toBeTruthy();
  // Read when the row opens, so that the tap can open the sheet at once.
  await waitFor(() => expect(phone.asked).toEqual([photoAt("0a1b2c3d4e5f")]));
  await act(async () => {});
  // The tap does not download: it shares.
  expect(tap(theLink())).toBe(false);
  await waitFor(() => expect(phone.shared).toHaveLength(1));
  const [file] = phone.shared[0];
  expect([file.name, file.type, await file.text()]).toEqual(["harvest-supper-picture.jpg", "image/jpeg", "the picture in use"]);
  // A second tap shares the same picture, with no second read.
  tap(theLink());
  await waitFor(() => expect(phone.shared).toHaveLength(2));
  expect(phone.asked).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a computer downloads the picture, also where its browser could share it", () => {
  aPhone();
  window.matchMedia = ((query: string) => ({ matches: query !== "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
  panel("");
  expect(screen.queryByText("Save Image puts it in Photos.")).toBeNull();
  expect(tap(theLink())).toBe(true);
});

test("on a phone, a sheet closed with no choice says nothing; a sheet that refuses, or a picture that cannot be read, says so", async () => {
  aPhone({ closed: true });
  panel("");
  await act(async () => {});
  tap(theLink());
  await act(async () => {});
  expect(screen.queryByRole("alert")).toBeNull();
  cleanup();
  const phone = aPhone({ read: false });
  panel("");
  await act(async () => {});
  tap(theLink());
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "The picture could not be read. Check your connection, then try again.",
  );
  expect(phone.shared).toEqual([]);
  cleanup();
  aPhone({ refused: true });
  panel("");
  await act(async () => {});
  tap(theLink());
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Tap again to share the picture.");
});

test("on a phone, a tap before the picture was read reads it, asks for another tap, and that tap shares it", async () => {
  const phone = aPhone({ slow: true });
  panel("");
  tap(theLink());
  await act(async () => phone.arrive());
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Tap again to share the picture.");
  expect(phone.shared).toEqual([]);
  tap(theLink());
  await waitFor(() => expect(phone.shared).toHaveLength(1));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("with the built-in picture: one button; no button puts back what is there already", () => {
  panel("");
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Choose a picture"]);
  cleanup();
  panel("0a1b2c3d4e5f", { drafted: "built-in" });
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Choose a picture"]);
});

test("Use the built-in picture is a change of the draft: for a picture of the host's own, and for one the draft has", async () => {
  const own = panel("0a1b2c3d4e5f");
  press("Use the built-in picture");
  expect(own.builtIn).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status").textContent).toBe("The built-in picture is in your changes.");
  cleanup();
  const read = { source: document.createElement("canvas"), width: 1600, height: 1200 };
  const chosen = panel("", { drafted: { read, evening: false, spots: [], framing: IN_THE_MIDDLE, picture: new Blob(["jpeg"]) } });
  press("Not this one");
  expect(chosen.notThis).toHaveBeenCalledTimes(1);
  press("Use the built-in picture");
  expect(chosen.builtIn).toHaveBeenCalledTimes(1);
});

test("the host chooses a picture, switches the evening look on, hides a spot, and tries it: what the browser made goes into the draft", async () => {
  const { tried, using, choose } = panel("");
  await choose();
  // The picture is drawn as it is, with nothing changed yet. The reminder is there before anything is sent.
  expect(using.drawn.at(-1)).toEqual({ evening: false, spots: [] });
  expect(screen.getByText("Guests see this picture. Check for a house number, a licence plate, a face.")).toBeTruthy();
  expect(screen.getByRole("img", { name: "The picture as guests will see it" }).getAttribute("width")).toBe("1600");
  expect(screen.getAllByRole("img", { name: /the part of the picture behind the card/ })).toHaveLength(2);
  fireEvent.click(screen.getByLabelText("Evening look"));
  press("Hide a spot");
  expect(using.drawn.at(-1)).toEqual({ evening: true, spots: [{ x: 0.44, y: 0.47, w: 0.12, h: 0.06 }] });
  // No button saves it here: "Save changes" does, with the rest of the draft.
  expect(screen.queryAllByRole("button", { name: /Use this picture|Save/ })).toHaveLength(0);
  press("Try it on the page");
  await waitFor(() => expect(tried).toHaveBeenCalledTimes(1));
  // What goes into the draft is the canvas as a JPEG: the file that the host chose is not.
  expect(using.asJpeg).toHaveBeenCalledTimes(1);
  expect(await tried.mock.calls[0][0].picture.text()).toBe("the picture as it shows");
});

test("a spot is moved and sized with the keyboard, and by a finger; five at most, and each can be removed", async () => {
  const { using, choose } = panel("");
  await choose();
  press("Hide a spot");
  const spot = screen.getByRole("button", { name: "Hidden spot 1: the arrow keys move it, and Shift with an arrow key sizes it" });
  expect(placeOf(spot)).toEqual([44, 47, 12, 6]);
  fireEvent.keyDown(spot, { key: "ArrowRight" });
  fireEvent.keyDown(spot, { key: "ArrowDown" });
  fireEvent.keyDown(spot, { key: "ArrowDown", shiftKey: true });
  fireEvent.keyDown(spot, { key: "ArrowLeft", shiftKey: true });
  expect(placeOf(spot)).toEqual([45, 48, 11, 7]);
  // Any other key is the page's own: Tab moves on.
  expect(fireEvent.keyDown(spot, { key: "Tab" })).toBe(true);
  expect(using.drawn.at(-1)?.spots[0].x).toBeCloseTo(0.45);
  for (let more = 0; more < 4; more += 1) press("Hide a spot");
  expect((screen.getByRole("button", { name: "Hide a spot" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getAllByRole("button", { name: /^Hidden spot/ })).toHaveLength(5);
  press("Remove spot 1");
  expect(screen.getAllByRole("button", { name: /^Hidden spot/ })).toHaveLength(4);
  // The one that was moved is the one that went.
  expect(placeOf(screen.getByRole("button", { name: /^Hidden spot 1/ }))).toEqual([44, 47, 12, 6]);
});

test("a small or tall picture is said to be so, and can be tried all the same", async () => {
  const { choose, tried } = panel("", { with: tools({ width: 600, height: 900 }) });
  await choose();
  expect(screen.getByText("This picture is small (600 by 900). It can look soft on a large screen.")).toBeTruthy();
  expect(screen.getByText("This picture is tall. A computer's screen shows only its middle band.")).toBeTruthy();
  press("Try it on the page");
  await waitFor(() => expect(tried).toHaveBeenCalledTimes(1));
});

test("a file that the browser cannot read says so, and nothing goes into the draft", async () => {
  const unread = panel("", { with: tools(undefined, false) });
  fireEvent.change(screen.getByLabelText("A picture from this phone or computer"), { target: { files: [aFile("notes.txt")] } });
  expect((await screen.findByRole("alert")).textContent).toBe("This browser cannot read that picture. Try a JPEG or a PNG.");
  expect(screen.queryAllByRole("button", { name: "Try it on the page" })).toHaveLength(0);
  press("Not this one");
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  expect(unread.tried).not.toHaveBeenCalled();
});

test("Not this one on a new choice closes the editor, and leaves the draft's picture as it was; the same file can be chosen again", async () => {
  const { tried, notThis, choose } = panel("");
  await choose();
  press("Not this one");
  expect(screen.queryAllByRole("button", { name: "Try it on the page" })).toHaveLength(0);
  await choose();
  expect(tried).not.toHaveBeenCalled();
  expect(notThis).not.toHaveBeenCalled();
});

test("a chosen picture that waits is known to the panel, and says what to do when Done is tapped", async () => {
  const { choose, opened, doneTapped } = panel("");
  // A file that cannot be read is no picture that waits.
  expect(opened).not.toHaveBeenCalled();
  await choose();
  expect(opened.mock.calls).toEqual([[true]]);
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  doneTapped(1);
  expect(screen.getByRole("alert").textContent).toBe('Tap "Try it on the page" to put this picture in your changes, or "Not this one".');
  press("Not this one");
  // It is gone: nothing waits any more.
  expect(opened.mock.calls).toEqual([[true], [false]]);
});

test("a picture that is still read waits too: the panel knows of it from the choice on, and Done says so; one that cannot be read does not wait", async () => {
  // A slow phone: the picture is read only when the test says so.
  let done: (got: { source: HTMLCanvasElement; width: number; height: number }) => void = () => {};
  const slow = tools();
  slow.read = mock(() => new Promise((got) => (done = got)));
  const { opened, doneTapped } = panel("", { with: slow });
  fireEvent.change(screen.getByLabelText("A picture from this phone or computer"), { target: { files: [aFile()] } });
  expect(screen.getByText("Reading the picture…")).toBeTruthy();
  expect(opened.mock.calls).toEqual([[true]]);
  doneTapped(1);
  expect(screen.getByRole("alert").textContent).toBe("This picture is not in your changes yet. It is still being read: one moment.");
  await act(async () => done({ source: document.createElement("canvas"), width: 1600, height: 1200 }));
  // Read now: the words name the two buttons, and the panel was told of nothing new.
  expect(screen.getByRole("alert").textContent).toBe('Tap "Try it on the page" to put this picture in your changes, or "Not this one".');
  expect(opened.mock.calls).toEqual([[true]]);
  cleanup();
  // A file that cannot be read: nothing waits.
  const broken = panel("", { with: tools(undefined, false) });
  fireEvent.change(screen.getByLabelText("A picture from this phone or computer"), { target: { files: [aFile("notes.txt")] } });
  await screen.findByRole("alert");
  expect(broken.opened.mock.calls.at(-1)).toEqual([false]);
});

test("Try it on the page hands over what the editor holds and the JPEG that Save would send; the draft's picture opens as it was left", async () => {
  const { using, choose, tried, opened } = panel("");
  await choose();
  fireEvent.click(screen.getByLabelText("Evening look"));
  press("Hide a spot");
  fireEvent.keyDown(screen.getByRole("button", { name: /^Hidden spot 1/ }), { key: "ArrowRight" });
  // Two taps make one picture.
  press("Try it on the page");
  press("Try it on the page");
  await waitFor(() => expect(tried).toHaveBeenCalledTimes(1));
  await act(async () => {});
  expect(tried).toHaveBeenCalledTimes(1);
  expect(using.asJpeg).toHaveBeenCalledTimes(1);
  const [trial] = tried.mock.calls[0];
  expect([trial.evening, trial.spots, trial.read.width]).toEqual([true, [{ x: 0.45, y: 0.47, w: 0.12, h: 0.06 }], 1600]);
  expect(await trial.picture.text()).toBe("the picture as it shows");
  cleanup();

  // The draft's picture: a new panel, given what the editor held. No file is read again.
  const back = panel("", { drafted: trial });
  expect(screen.getByRole("button", { name: "Try it on the page" })).toBeTruthy();
  expect((screen.getByLabelText("Evening look") as HTMLInputElement).checked).toBe(true);
  expect(placeOf(screen.getByRole("button", { name: /^Hidden spot 1/ }))).toEqual([45, 47, 12, 6]);
  expect(back.using.read).not.toHaveBeenCalled();
  expect(back.using.drawn.at(-1)).toEqual({ evening: true, spots: [{ x: 0.45, y: 0.47, w: 0.12, h: 0.06 }] });
  // It waits to be tried or not, as any chosen picture: the panel is told.
  expect(back.opened.mock.calls).toEqual([[true]]);
  expect(using.read).toHaveBeenCalledTimes(1);
  expect(opened.mock.calls[0]).toEqual([true]);
  // A picture that cannot be made says so, and nothing goes into the draft.
  back.using.asJpeg = mock(async () => {
    throw new Error("no picture was made");
  });
  press("Try it on the page");
  expect((await screen.findByRole("alert")).textContent).toBe("This browser cannot read that picture. Try a JPEG or a PNG.");
  expect(back.tried).not.toHaveBeenCalled();
});

test("a framing always fills the screen: zoom stays from 1 to 3, the picture moves no further than its edge, and a kept one that is not a framing is the middle", () => {
  expect(reframed(MIDDLE, { zoom: 0.4 })).toEqual(MIDDLE);
  expect(reframed(MIDDLE, { zoom: 9 })).toEqual({ x: 0.5, y: 0.5, zoom: 3 });
  expect(reframed(MIDDLE, { x: 2, y: -2 })).toEqual({ x: 1, y: 0, zoom: 1 });
  // The part of the picture a screen shows, for the edges and the corners of every framing, on both shapes of screen
  // and both shapes of picture: always inside the picture, so a guest never sees a gap.
  for (const [wide, high] of [
    [156, 338],
    [384, 240],
  ])
    for (const [pictureWide, pictureHigh] of [
      [2000, 1500],
      [1500, 2000],
    ])
      for (const x of [0, 0.3, 1])
        for (const y of [0, 0.7, 1])
          for (const zoom of [1, 1.7, 3]) {
            const shown: number[][] = [];
            const into = {
              width: wide,
              height: high,
              getContext: () => ({ drawImage: (...parts: number[]) => shown.push(parts.slice(1, 5)) }),
            };
            frame(into as unknown as HTMLCanvasElement, { width: pictureWide, height: pictureHigh } as HTMLCanvasElement, { x, y, zoom });
            const [left, top, across, down] = shown[0];
            expect(left).toBeGreaterThanOrEqual(-1e-9);
            expect(top).toBeGreaterThanOrEqual(-1e-9);
            expect(left + across).toBeLessThanOrEqual(pictureWide + 1e-9);
            expect(top + down).toBeLessThanOrEqual(pictureHigh + 1e-9);
            // In the shape of the screen.
            expect(across / down).toBeCloseTo(wide / high);
          }
  // What a reload finds in the tab is checked: numbers out of range are brought in, and anything else is the middle.
  expect(asFraming({ phone: { x: 0.2, y: 0.4, zoom: 2 }, computer: { x: -1, y: 5, zoom: 0 } })).toEqual({
    phone: { x: 0.2, y: 0.4, zoom: 2 },
    computer: { x: 0, y: 1, zoom: 1 },
  });
  expect(asFraming({ phone: { x: "0.2", y: 0.4, zoom: 2 } })).toEqual(IN_THE_MIDDLE);
  expect(asFraming(undefined)).toEqual(IN_THE_MIDDLE);
});

test("a drag moves the picture with the finger, and an arrow key the way it points; neither moves it where it has no room", () => {
  const phone = { width: 78, height: 169 };
  const picture = { width: 1600, height: 1200 };
  // A wide picture on an upright phone has room sideways only. Dragged right, the picture shows more of its left.
  const right = dragged(MIDDLE, { x: 20, y: 30 }, phone, picture);
  expect(right.x).toBeLessThan(0.5);
  expect(right.y).toBe(0.5);
  expect(dragged(MIDDLE, { x: -5000, y: 0 }, phone, picture).x).toBe(1);
  expect(stepped(MIDDLE, { x: -1, y: 0 }, phone, picture)).toEqual({ x: 0.55, y: 0.5, zoom: 1 });
  expect(stepped(MIDDLE, { x: 0, y: -1 }, phone, picture)).toEqual(MIDDLE);
  // Zoomed in, it has room up and down too.
  expect(stepped({ ...MIDDLE, zoom: 2 }, { x: 0, y: -1 }, phone, picture)).toEqual({ x: 0.5, y: 0.55, zoom: 2 });
});

test("each screen is framed on its own, by the keyboard and the Zoom slider; Reset puts it back in the middle; the trial holds the framing, and the draft's picture opens framed", async () => {
  const { using, choose, tried } = panel("");
  await choose();
  expect(using.framed).toEqual({ phone: MIDDLE, computer: MIDDLE });
  // The test's page lays nothing out: each frame gets the size it has on the page.
  const sized = spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const phone = (this.getAttribute("aria-label") ?? "").includes("on a phone");
    return { width: phone ? 78 : 192, height: phone ? 169 : 120, left: 0, top: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) };
  });
  try {
    const phone = screen.getByRole("button", { name: "Move the picture on a phone: drag it, or use the arrow keys" });
    fireEvent.keyDown(phone, { key: "ArrowLeft" });
    fireEvent.keyDown(phone, { key: "ArrowLeft" });
    fireEvent.change(screen.getByRole("slider", { name: "Zoom on a phone" }), { target: { value: "2" } });
    fireEvent.keyDown(phone, { key: "ArrowDown" });
    // Any other key is the page's own: Tab moves on.
    expect(fireEvent.keyDown(phone, { key: "Tab" })).toBe(true);
    await waitFor(() => expect(using.framed.phone).toEqual({ x: 0.6, y: 0.45, zoom: 2 }));
    // The computer's frame did not move.
    expect(using.framed.computer).toEqual(MIDDLE);
    fireEvent.change(screen.getByRole("slider", { name: "Zoom on a computer" }), { target: { value: "1.5" } });
    fireEvent.keyDown(screen.getByRole("button", { name: /^Move the picture on a computer/ }), { key: "ArrowRight" });
    await waitFor(() => expect(using.framed.computer).toEqual({ x: 0.45, y: 0.5, zoom: 1.5 }));
  } finally {
    sized.mockRestore();
  }
  press("Reset on a computer");
  await waitFor(() => expect(using.framed.computer).toEqual(MIDDLE));
  expect(using.framed.phone).toEqual({ x: 0.6, y: 0.45, zoom: 2 });
  // The picture that is sent is the same picture: a framing changes no point of it.
  expect(using.drawn.at(-1)).toEqual({ evening: false, spots: [] });
  press("Try it on the page");
  await waitFor(() => expect(tried).toHaveBeenCalledTimes(1));
  const [trial] = tried.mock.calls[0];
  expect(trial.framing).toEqual({ phone: { x: 0.6, y: 0.45, zoom: 2 }, computer: MIDDLE });
  cleanup();
  const back = panel("", { drafted: trial });
  await waitFor(() => expect(back.using.framed.phone).toEqual({ x: 0.6, y: 0.45, zoom: 2 }));
  expect((screen.getByRole("slider", { name: "Zoom on a phone" }) as HTMLInputElement).value).toBe("2");
  press("Reset on a phone");
  await waitFor(() => expect(back.using.framed.phone).toEqual(MIDDLE));
});

test("two fingers on a frame zoom it as they move apart and together, never below the size that fills the screen; one finger then moves it", async () => {
  const { using, choose } = panel("");
  await choose();
  const mover = screen.getByRole("button", { name: /^Move the picture on a phone/ });
  const sized = spyOn(mover, "getBoundingClientRect").mockReturnValue({
    width: 78,
    height: 169,
    left: 0,
    top: 0,
    right: 78,
    bottom: 169,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  mover.setPointerCapture = () => {};
  const finger = (kind: "pointerDown" | "pointerMove" | "pointerUp", pointerId: number, clientX: number) =>
    fireEvent[kind](mover, { pointerId, clientX, clientY: 80 });
  finger("pointerDown", 1, 30);
  finger("pointerDown", 2, 50);
  finger("pointerMove", 2, 70);
  await waitFor(() => expect(using.framed.phone).toEqual({ x: 0.5, y: 0.5, zoom: 2 }));
  // Together, past where they began: the frame stays filled.
  finger("pointerMove", 2, 31);
  await waitFor(() => expect(using.framed.phone.zoom).toBe(1));
  finger("pointerMove", 2, 90);
  await waitFor(() => expect(using.framed.phone.zoom).toBe(3));
  // One finger lifted: the other moves the picture, from the zoom the two left it at.
  finger("pointerUp", 2, 90);
  finger("pointerMove", 1, 40);
  await waitFor(() => expect(using.framed.phone.x).toBeLessThan(0.5));
  expect(using.framed.phone.zoom).toBe(3);
  expect(using.framed.computer).toEqual(MIDDLE);
  sized.mockRestore();
});

test("the same file chosen again while its editor is open is a new choice: no spot and no switch of the one before", async () => {
  const { choose } = panel("");
  await choose();
  fireEvent.click(screen.getByLabelText("Evening look"));
  press("Hide a spot");
  await choose();
  expect((screen.getByLabelText("Evening look") as HTMLInputElement).checked).toBe(false);
  expect(screen.queryAllByRole("button", { name: /^Hidden spot/ })).toHaveLength(0);
});

// The test's page lays nothing out: each frame gets the size it has on the page.
function sizedFrames() {
  return spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const phone = (this.getAttribute("aria-label") ?? "").includes("on a phone");
    return { width: phone ? 78 : 192, height: phone ? 169 : 120, left: 0, top: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) };
  });
}

test("the host's own picture in use is framed anew: the editor opens on it as it is framed now, with the framing's controls alone, and Try hands over the framing and no picture", async () => {
  const saved = { phone: { x: 0.2, y: 0.5, zoom: 1.4 }, computer: MIDDLE };
  const asked: string[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL) => {
    asked.push(String(input));
    return new Response(new Blob(["the picture in use"], { type: "image/jpeg" }));
  }) as unknown as typeof fetch;
  const { using, tried, opened, notThis } = panel("0a1b2c3d4e5f", { framing: saved });
  press("Frame this picture");
  await waitFor(() => expect(using.framed).toEqual(saved));
  // The picture read is the one in use, as guests get it.
  expect(asked).toEqual([photoAt("0a1b2c3d4e5f")]);
  expect(await using.read.mock.calls[0][0].text()).toBe("the picture in use");
  expect(opened.mock.calls.at(-1)).toEqual([true]);
  // Its file does not change: nothing in the editor changes a point of it.
  expect(screen.queryByLabelText("Evening look")).toBeNull();
  expect(screen.queryByRole("button", { name: "Hide a spot" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Download this picture" })).toBeNull();
  expect((screen.getByRole("slider", { name: "Zoom on a phone" }) as HTMLInputElement).value).toBe("1.4");
  const sized = sizedFrames();
  try {
    fireEvent.change(screen.getByRole("slider", { name: "Zoom on a computer" }), { target: { value: "2" } });
    fireEvent.keyDown(screen.getByRole("button", { name: /^Move the picture on a computer/ }), { key: "ArrowRight" });
    await waitFor(() => expect(using.framed.computer).toEqual({ x: 0.45, y: 0.5, zoom: 2 }));
  } finally {
    sized.mockRestore();
  }
  press("Try it on the page");
  await waitFor(() => expect(tried).toHaveBeenCalledTimes(1));
  const [picked] = tried.mock.calls[0] as unknown as [Reframed];
  expect(picked).toEqual({ framing: { phone: saved.phone, computer: { x: 0.45, y: 0.5, zoom: 2 } } });
  expect(using.asJpeg).not.toHaveBeenCalled();
  // The draft's framing opens as the host left it; "Not this framing" takes it out of the draft.
  cleanup();
  const back = panel("0a1b2c3d4e5f", { framing: saved, drafted: picked });
  await waitFor(() => expect(back.using.framed.computer).toEqual({ x: 0.45, y: 0.5, zoom: 2 }));
  press("Not this framing");
  expect(back.notThis).toHaveBeenCalledTimes(1);
  expect(notThis).not.toHaveBeenCalled();
});

test("Frame this picture is for the host's own picture in use alone: not the built-in one, nor while the draft has another", () => {
  const frameIt = () => screen.queryByRole("button", { name: "Frame this picture" });
  panel("");
  expect(frameIt()).toBeNull();
  cleanup();
  panel("0a1b2c3d4e5f", { drafted: "built-in" });
  expect(frameIt()).toBeNull();
  cleanup();
  panel("0a1b2c3d4e5f");
  expect(frameIt()).toBeTruthy();
});

test("the picture in use that cannot be fetched says so, and nothing goes into the draft", async () => {
  globalThis.fetch = mock(async () => {
    throw new TypeError("no connection");
  }) as unknown as typeof fetch;
  const { tried } = panel("0a1b2c3d4e5f");
  press("Frame this picture");
  expect((await screen.findByRole("alert")).textContent).toBe("The picture could not be read. Check your connection, then try again.");
  press("Not this framing");
  expect(tried).not.toHaveBeenCalled();
});

test("a move by key is said in words, for a screen reader: which way, and where the picture is now; a move with no room says so", async () => {
  const { choose } = panel("");
  await choose();
  const sized = sizedFrames();
  try {
    const phone = screen.getByRole("button", { name: /^Move the picture on a phone/ });
    fireEvent.keyDown(phone, { key: "ArrowLeft" });
    await waitFor(() => expect(screen.getByText("Picture moved left; 55% across, 50% down")).toBeTruthy());
    expect(screen.getByText("Picture moved left; 55% across, 50% down").getAttribute("aria-live")).toBe("polite");
    // A wide picture fills a phone's height at its smallest: it has no room to move up or down.
    fireEvent.keyDown(phone, { key: "ArrowUp" });
    await waitFor(() => expect(screen.getByText("Picture cannot move up; 55% across, 50% down")).toBeTruthy());
  } finally {
    sized.mockRestore();
  }
});

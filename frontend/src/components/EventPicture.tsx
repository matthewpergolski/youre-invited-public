import { type KeyboardEvent, type MouseEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as picture from "../picture";
import {
  A_SPOT,
  dragged,
  type Edited,
  type Frame,
  type Framing,
  IN_THE_MIDDLE,
  MIDDLE,
  MOST_SPOTS,
  MOST_ZOOM,
  moved,
  type Reframed,
  reframed,
  type Screen,
  type Spot,
  STEP,
  stepped,
  type Trial,
} from "../picture";

const CANNOT_READ = "This browser cannot read that picture. Try a JPEG or a PNG.";
const NOT_READ = "The picture could not be read. Check your connection, then try again.";
// A tap before the picture was read: it is read now, but the sheet opens only from a tap.
const TAP_AGAIN = "Tap again to share the picture.";

// Whether this is a phone or a tablet whose browser can hand a picture file to the share sheet, where "Save
// Image" puts it in Photos. A computer downloads it, as a computer does, also where its browser could share.
function canShareAPicture(): boolean {
  try {
    return (
      window.matchMedia("(pointer: coarse)").matches &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [new File([], "picture.jpg", { type: "image/jpeg" })] })
    );
  } catch {
    return false;
  }
}

// The picture in use, as guests get it, as a file named for the event.
async function pictureInUse(mark: string, name: string): Promise<File> {
  const response = await fetch(picture.photoAt(mark), { credentials: "same-origin" });
  if (!response.ok) throw new Error(`the picture: ${response.status}`);
  return new File([await response.blob()], picture.fileName(name), { type: "image/jpeg" });
}
// The shapes of the two frames that show what a guest sees behind the card: a phone held upright, a computer's
// screen. Each is framed on its own.
const FRAMES: Array<{ screen: Screen; name: string; on: string; width: number; height: number }> = [
  { screen: "phone", name: "On a phone", on: "on a phone", width: 78, height: 169 },
  { screen: "computer", name: "On a computer", on: "on a computer", width: 192, height: 120 },
];

// What reads a file, draws it, and makes the JPEG: this browser's own (`picture.ts`). A test gives its own,
// because the tests' page has no canvas.
type Tools = Pick<typeof picture, "read" | "draw" | "frame" | "asJpeg">;

// The picture in use, framed anew: its mark and name, to read it as guests get it, and the framing it opens with.
type InUse = { mark: string; name: string; framing: Framing };
// What the editor is open on, with the number of the choice: a file the host chose (the same file chosen again is a
// new choice); the draft's chosen picture, which has no file any more, but what was read of it; or the picture in
// use, framed anew, from its framing in the draft or in use.
type Open = { nth: number } & ({ file: File } | { start: Edited } | { inUse: InUse; drafted: boolean });

// The picture behind the card, in the Event panel's open Picture row, while the host edits the event: a button to
// choose another, one to go back to the built-in picture, and a link that downloads the picture in use. A chosen
// file opens the editor under them; so does "Frame this picture", on the host's own picture in use. A picture
// chosen, the built-in one, or a new framing of the picture in use is a change of the draft, as a box's words are:
// it is saved with them, by "Save changes" (`HostMode.tsx`).
export function EventPicture({
  mark,
  name,
  framing,
  drafted,
  undecided,
  onOpen,
  onTry,
  onBuiltIn,
  onNotThis,
  tools = picture,
}: {
  // The mark of the picture in use; empty while the event shows the built-in one.
  mark: string;
  // The event's name: the downloaded picture is named for it.
  name: string;
  // How the picture in use is framed now.
  framing: Framing;
  // The draft's picture: one the host chose, the built-in one again, a new framing of the picture in use, or none
  // when the picture does not change. A chosen one, and a framing, open in the editor as the host left them.
  drafted: Trial | Reframed | "built-in" | null;
  // How many times Done was tapped while a chosen picture waits to go into the draft or not: the editor says so.
  undecided: number;
  // A chosen picture is open in the editor, or is no more.
  onOpen: (open: boolean) => void;
  // The chosen picture, or the new framing, goes into the draft, and the page shows it.
  onTry: (trial: Trial | Reframed) => void;
  // "Use the built-in picture": the draft's picture is the built-in one.
  onBuiltIn: () => void;
  // "Not this one" on the draft's chosen picture, or "Not this framing": the draft's picture is the one in use
  // again, framed as it is.
  onNotThis: () => void;
  tools?: Tools;
}) {
  const [chosen, setChosen] = useState<Open | null>(
    drafted === null || drafted === "built-in"
      ? null
      : "picture" in drafted
        ? { nth: 0, start: drafted }
        : { nth: 0, inUse: { mark, name, framing: drafted.framing }, drafted: true },
  );
  const choices = useRef(0);
  const [fault, setFault] = useState("");
  const [said, setSaid] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [sharing] = useState(canShareAPicture);
  // The picture in use, read when the row opens on a device that shares it: the share sheet opens only from the
  // tap itself, and a read after the tap can take that away.
  const ready = useRef<{ of: string; file: File } | null>(null);
  const which = `${mark} ${name}`;
  useEffect(() => {
    if (!sharing || chosen) return;
    pictureInUse(mark, name).then(
      (file) => {
        ready.current = { of: `${mark} ${name}`, file };
      },
      () => {},
    );
  }, [sharing, chosen, mark, name]);

  // On a device that shares it, the tap opens the share sheet in place of a download. A sheet closed with no
  // choice is no fault.
  function share(tap: MouseEvent) {
    if (!sharing) return;
    tap.preventDefault();
    setFault("");
    const now = ready.current?.of === which ? ready.current.file : null;
    const shared = now
      ? navigator.share({ files: [now] })
      : pictureInUse(mark, name).then((file) => {
          ready.current = { of: which, file };
          return navigator.share({ files: [file] });
        });
    shared.catch((why: unknown) => {
      if (why instanceof DOMException && why.name === "AbortError") return;
      setFault(why instanceof DOMException && why.name === "NotAllowedError" && ready.current?.of === which ? TAP_AGAIN : NOT_READ);
    });
  }

  // The picture that guests will see once the draft is saved: the built-in one is "".
  const willBe = drafted === "built-in" ? "" : drafted ? "chosen" : mark;

  return (
    <div className="event-picture">
      {/* The words on the button name it; the file box behind it is the browser's own. */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="A picture from this phone or computer"
        onChange={(picked) => {
          const file = picked.target.files?.[0];
          choices.current += 1;
          setChosen(file ? { file, nth: choices.current } : null);
          setFault("");
          setSaid("");
          // The same file can be chosen again after "Not this one".
          picked.target.value = "";
        }}
      />
      <div className="event-picture-buttons">
        <button type="button" className="open" onClick={() => input.current?.click()}>
          Choose a picture
        </button>
        {willBe && !chosen && (
          <button
            type="button"
            className="open"
            onClick={() => {
              onBuiltIn();
              setSaid("The built-in picture is in your changes.");
            }}
          >
            Use the built-in picture
          </button>
        )}
        {/* The host's own picture in use, framed anew. Its file stays as it is. */}
        {mark && !chosen && drafted === null && (
          <button
            type="button"
            className="open"
            onClick={() => {
              choices.current += 1;
              setChosen({ nth: choices.current, inUse: { mark, name, framing }, drafted: false });
              setFault("");
              setSaid("");
            }}
          >
            Frame this picture
          </button>
        )}
        {/* The picture in use, as guests get it. Not while the draft has another one: that one is not in use. */}
        {!chosen && drafted === null && (
          <a className="open" href={picture.photoAt(mark)} download={picture.fileName(name)} onClick={share}>
            Download this picture
          </a>
        )}
      </div>
      {!chosen && drafted === null && sharing && <p className="help">Save Image puts it in Photos.</p>}
      {fault && (
        <p className="step-msg" role="alert">
          {fault}
        </p>
      )}
      <p className="help menu-hint" role="status">
        {said}
      </p>
      {chosen && (
        <PictureEditor
          // A new choice is a new editor: no picture, no spot and no switch of the one before.
          key={chosen.nth}
          file={"file" in chosen ? chosen.file : undefined}
          start={"start" in chosen ? chosen.start : undefined}
          inUse={"inUse" in chosen ? chosen.inUse : undefined}
          onTry={onTry}
          tools={tools}
          undecided={undecided}
          onOpen={onOpen}
          onClose={() => {
            // The draft's own picture or framing leaves the draft. A new choice leaves the draft as it was.
            if ("start" in chosen || ("inUse" in chosen && chosen.drafted)) onNotThis();
            setChosen(null);
          }}
        />
      )}
    </div>
  );
}

// The chosen picture before it goes into the draft: as it will be sent, with the evening look and the hidden
// spots, and what a phone and a computer will show of it. Nothing leaves this browser until "Save changes".
// On the picture in use, the editor frames it alone: nothing changes a point of it, and only the framing is sent.
function PictureEditor({
  file,
  start,
  inUse,
  onTry,
  tools,
  undecided,
  onOpen,
  onClose,
}: {
  // The file to read; or, for the draft's own picture, what was read and chosen before; or the picture in use.
  file?: File;
  start?: Edited;
  inUse?: InUse;
  onTry: (trial: Trial | Reframed) => void;
  tools: Tools;
  undecided: number;
  onOpen: (open: boolean) => void;
  onClose: () => void;
}) {
  const [read, setRead] = useState<Edited["read"] | null>(start?.read ?? null);
  const [evening, setEvening] = useState(start?.evening ?? false);
  const [spots, setSpots] = useState<Spot[]>(start?.spots ?? []);
  const [framing, setFraming] = useState<Framing>(start?.framing ?? inUse?.framing ?? IN_THE_MIDDLE);
  const notThis = inUse ? "Not this framing" : "Not this one";
  const [fault, setFault] = useState("");
  // Set at the tap itself, before the page is drawn again: two taps make one picture.
  const sending = useRef(false);
  const there = useRef(true);
  useEffect(() => {
    there.current = true;
    return () => {
      there.current = false;
    };
  }, []);
  const asked = useRef<HTMLParagraphElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<Partial<Record<Screen, HTMLCanvasElement | null>>>({});
  // The spot that a finger or the mouse holds, and where the hold began.
  const held = useRef<{ nth: number; size: boolean; x: number; y: number; from: Spot } | null>(null);

  useEffect(() => {
    const reading = file ? tools.read(file) : inUse ? pictureInUse(inUse.mark, inUse.name).then(tools.read) : null;
    if (!reading) return;
    let current = true;
    reading.then(
      (got) => current && setRead(got),
      () => current && setFault(file ? CANNOT_READ : NOT_READ),
    );
    return () => {
      current = false;
    };
  }, [file, inUse, tools]);

  // The picture as it will be sent after each change; and the two frames from it, after that and after each move
  // of a frame. A frame is drawn from the picture as it will be sent: it changes no point of it.
  useEffect(() => {
    if (!read || !canvas.current) return;
    tools.draw(canvas.current, read.source, { evening, spots });
  }, [read, evening, spots, tools]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new drawing of the picture is drawn into the frames again
  useEffect(() => {
    if (!read || !canvas.current) return;
    for (const { screen } of FRAMES) {
      const one = frames.current[screen];
      if (one) tools.frame(one, canvas.current, framing[screen]);
    }
  }, [read, evening, spots, framing, tools]);

  // A chosen picture is open until this editor goes, also while it is read: Done does not drop it without a
  // word. One that cannot be read is not open: there is nothing to use. The panel knows it as the editor is
  // drawn, before a tap on Done can come.
  const open = read !== null || !fault;
  useLayoutEffect(() => {
    if (!open) return;
    onOpen(true);
    return () => onOpen(false);
  }, [open, onOpen]);
  // Done was tapped: the words that say what to do are brought into view, each time.
  useEffect(() => {
    if (undecided > 0) asked.current?.scrollIntoView({ block: "nearest" });
  }, [undecided]);

  if (fault && !read)
    return (
      <div className="picture-editor">
        <p className="step-msg" role="alert">
          {fault}
        </p>
        <button type="button" className="change-reply" onClick={onClose}>
          {notThis}
        </button>
      </div>
    );
  if (!read)
    return (
      <div className="picture-editor">
        <p className="help">Reading the picture…</p>
        {undecided > 0 && (
          <p className="step-msg" role="alert" ref={asked}>
            {inUse ? "This framing" : "This picture"} is not in your changes yet. {inUse ? "The picture" : "It"} is still being read: one
            moment.
          </p>
        )}
      </div>
    );

  const size = picture.fitted(read.width, read.height);
  const change = (nth: number, to: Spot) => setSpots(spots.map((spot, at) => (at === nth ? to : spot)));

  function hold(event: PointerEvent<HTMLElement>, nth: number, size: boolean) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = { nth, size, x: event.clientX, y: event.clientY, from: spots[nth] };
  }
  function drag(event: PointerEvent<HTMLElement>) {
    const now = held.current;
    const over = canvas.current?.getBoundingClientRect();
    if (!now || !over) return;
    const [x, y] = [(event.clientX - now.x) / over.width, (event.clientY - now.y) / over.height];
    change(now.nth, moved(now.from, now.size ? { w: x, h: y } : { x, y }));
  }
  // The arrow keys move a spot; with Shift they size it.
  function nudge(event: KeyboardEvent, nth: number) {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!way) return;
    event.preventDefault();
    const [x, y] = [way[0] * STEP, way[1] * STEP];
    change(nth, moved(spots[nth], event.shiftKey ? { w: x, h: y } : { x, y }));
  }

  // The picture as it shows now goes into the draft: the JPEG that "Save changes" would send, and what the editor
  // holds, so that it can open again as it is.
  async function tryIt() {
    if (inUse) return onTry({ framing });
    if (!canvas.current || !read || sending.current) return;
    sending.current = true;
    setFault("");
    const made = await tools.asJpeg(canvas.current).catch(() => null);
    sending.current = false;
    // The host pressed Not this one, or chose another picture, while this was made: the draft does not get it.
    if (!there.current) return;
    if (!made) return setFault(CANNOT_READ);
    onTry({ read, evening, spots, framing, picture: made });
  }

  return (
    <div className="picture-editor">
      <div className="picture-whole">
        <canvas ref={canvas} width={size.width} height={size.height} role="img" aria-label="The picture as guests will see it" />
        {spots.map((spot, nth) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a spot has no name but its place in the list
            key={nth}
            type="button"
            className="spot"
            aria-label={`Hidden spot ${nth + 1}: the arrow keys move it, and Shift with an arrow key sizes it`}
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` }}
            onPointerDown={(event) => hold(event, nth, false)}
            onPointerMove={drag}
            onPointerUp={() => (held.current = null)}
            onPointerCancel={() => (held.current = null)}
            onKeyDown={(event) => nudge(event, nth)}
          >
            {/* The corner that sizes the spot. A keyboard sizes it with Shift and the arrow keys. */}
            <span className="spot-corner" aria-hidden="true" onPointerDown={(event) => hold(event, nth, true)} />
          </button>
        ))}
      </div>
      <div className="picture-frames">
        {FRAMES.map((one) => (
          <ScreenFrame
            key={one.screen}
            {...one}
            frame={framing[one.screen]}
            size={size}
            onFrame={(frame) => setFraming((now) => ({ ...now, [one.screen]: frame }))}
            canvas={(made) => {
              frames.current[one.screen] = made;
            }}
          />
        ))}
      </div>
      <p className="help">Drag the picture on each screen to move it. Pinch it, or use Zoom, to show it larger.</p>
      {!inUse && (
        <>
          <label className="picture-switch">
            <input type="checkbox" checked={evening} onChange={(input) => setEvening(input.target.checked)} />
            Evening look
          </label>
          <div className="event-picture-buttons">
            <button type="button" className="open" disabled={spots.length >= MOST_SPOTS} onClick={() => setSpots([...spots, A_SPOT])}>
              Hide a spot
            </button>
            {spots.map((_, nth) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a spot has no name but its place in the list
              <button key={nth} type="button" className="change-reply" onClick={() => setSpots(spots.filter((_, at) => at !== nth))}>
                Remove spot {nth + 1}
              </button>
            ))}
          </div>
          {spots.length > 0 && <p className="help">Drag a spot over a house number or a licence plate. Drag its corner to size it.</p>}
          {picture.notes(read.width, read.height).map((note) => (
            <p className="help" key={note}>
              {note}
            </p>
          ))}
          <p className="picture-reminder">Guests see this picture. Check for a house number, a licence plate, a face.</p>
        </>
      )}
      {fault && (
        <p className="step-msg" role="alert">
          {fault}
        </p>
      )}
      {undecided > 0 && (
        <p className="step-msg" role="alert" ref={asked}>
          Tap "Try it on the page" to put this {inUse ? "framing" : "picture"} in your changes, or "{notThis}".
        </p>
      )}
      <div className="event-picture-buttons">
        <button type="button" className="next" onClick={tryIt}>
          Try it on the page
        </button>
        <button type="button" className="change-reply" onClick={onClose}>
          {notThis}
        </button>
      </div>
    </div>
  );
}

// The arrow keys, the way each moves the picture, and that way in words.
const WAYS: Record<string, { x: number; y: number; says: string } | undefined> = {
  ArrowLeft: { x: -1, y: 0, says: "left" },
  ArrowRight: { x: 1, y: 0, says: "right" },
  ArrowUp: { x: 0, y: -1, says: "up" },
  ArrowDown: { x: 0, y: 1, says: "down" },
};

// What a guest sees behind the card on one screen, and how the host frames it there: a drag or the arrow keys move
// the picture, a pinch or the slider zooms it, and Reset puts it in the middle again. The frame never shows a gap.
function ScreenFrame({
  name,
  on,
  width,
  height,
  frame,
  size,
  onFrame,
  canvas,
}: {
  name: string;
  on: string;
  width: number;
  height: number;
  frame: Frame;
  // The picture's own size, as it is sent.
  size: { width: number; height: number };
  onFrame: (frame: Frame) => void;
  canvas: (made: HTMLCanvasElement | null) => void;
}) {
  // The fingers on the frame (or the mouse), where each is now; and the frame and the fingers as the hold began.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const held = useRef<{ from: Frame; x: number; y: number; apart: number } | null>(null);
  // A finger more or less begins a new hold, from the frame as it is now.
  function begin() {
    const [first, second] = [...fingers.current.values()];
    held.current = first ? { from: frame, ...first, apart: second ? Math.hypot(first.x - second.x, first.y - second.y) : 0 } : null;
  }
  function down(event: PointerEvent<HTMLElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    begin();
  }
  function drag(event: PointerEvent<HTMLElement>) {
    const now = held.current;
    if (!now || !fingers.current.has(event.pointerId)) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const [first, second] = [...fingers.current.values()];
    if (second && now.apart > 0)
      return onFrame(reframed(now.from, { zoom: (now.from.zoom * Math.hypot(first.x - second.x, first.y - second.y)) / now.apart }));
    onFrame(dragged(now.from, { x: first.x - now.x, y: first.y - now.y }, event.currentTarget.getBoundingClientRect(), size));
  }
  function up(event: PointerEvent<HTMLElement>) {
    fingers.current.delete(event.pointerId);
    begin();
  }
  // What a screen reader says after a move by key: which way, and where the picture is now.
  const [said, setSaid] = useState("");
  // The arrow keys move the picture the way they point.
  function nudge(event: KeyboardEvent<HTMLElement>) {
    const way = WAYS[event.key];
    if (!way) return;
    event.preventDefault();
    const now = stepped(frame, way, event.currentTarget.getBoundingClientRect(), size);
    onFrame(now);
    const moves = now.x !== frame.x || now.y !== frame.y;
    setSaid(`Picture ${moves ? "moved" : "cannot move"} ${way.says}; ${Math.round(now.x * 100)}% across, ${Math.round(now.y * 100)}% down`);
  }

  return (
    <figure>
      {/* Its own size, or less where the row is narrower: the shape stays. */}
      <div className="picture-frame" style={{ width, aspectRatio: `${width} / ${height}` }}>
        <canvas
          ref={canvas}
          width={width * 2}
          height={height * 2}
          role="img"
          aria-label={`${name}: the part of the picture behind the card`}
        />
        <button
          type="button"
          className="frame-mover"
          aria-label={`Move the picture ${on}: drag it, or use the arrow keys`}
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={nudge}
        />
      </div>
      <figcaption>{name}</figcaption>
      <p className="frame-said" aria-live="polite">
        {said}
      </p>
      <label className="frame-zoom">
        Zoom
        <input
          type="range"
          min={1}
          max={MOST_ZOOM}
          step={0.05}
          value={frame.zoom}
          aria-label={`Zoom ${on}`}
          aria-valuetext={`${Math.round(frame.zoom * 100)}%`}
          onChange={(input) => onFrame(reframed(frame, { zoom: Number(input.target.value) }))}
        />
      </label>
      <button type="button" className="change-reply frame-reset" aria-label={`Reset ${on}`} onClick={() => onFrame(MIDDLE)}>
        Reset
      </button>
    </figure>
  );
}

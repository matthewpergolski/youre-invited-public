import type { EventChange } from "./api/client";
import { asFraming, type Framed } from "./picture";

// The draft of the event, kept in this browser tab so that a reload brings it back: Safari on a phone reloads a
// tab by itself after a while in another app (Photos, while a picture is chosen), and may not ask first. The
// words go in the tab's session storage; the picture, which is too large for it, in the browser's own database,
// as its bytes: Safari's engine can refuse a picture file there, in a private window at least. The picture's
// framing is a few numbers, and goes with the words.
// A new tab, and another device, start with no draft. Nothing here is a secret: it is what the host typed.
export type Kept = { tried: EventChange; picture: Framed | "built-in" | null };

// How host mode keeps a draft and reads it back. A test gives its own, because the tests' page has no database.
export type Keeper = {
  keep: (draft: Kept) => Promise<void>;
  // "unread": something may be kept, and this browser cannot read it just now. It stays kept.
  kept: () => Promise<Kept | null | "unread">;
  forget: () => Promise<void>;
};

const BASE = "event-draft";
const SHELF = "picture";
const wordsOf = (id: number) => `event-draft:${id}`;

// The browser's own database, with one shelf for the picture. It can be missing or refused (a private window):
// then the picture is not kept, and the words still are.
function base(): Promise<IDBDatabase> {
  return new Promise((done, failed) => {
    const opening = indexedDB.open(BASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(SHELF);
    opening.onsuccess = () => done(opening.result);
    opening.onerror = () => failed(opening.error);
  });
}

async function onShelf<T>(mode: IDBTransactionMode, act: (shelf: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const opened = await base();
  try {
    return await new Promise<T>((done, failed) => {
      const asked = act(opened.transaction(SHELF, mode).objectStore(SHELF));
      asked.onsuccess = () => done(asked.result);
      asked.onerror = () => failed(asked.error);
    });
  } finally {
    opened.close();
  }
}

// Each keep and forget waits for the one before it: a picture's bytes take a moment to read, and a later draft
// must not be overwritten by an earlier one that finished last. A step that has not ended after this long is
// given up, with `otherwise` as its answer, so that the browser's storage cannot stop every later step.
const LONGEST = 10_000;
let inOrder: Promise<unknown> = Promise.resolve();
function after<T>(step: () => Promise<T>, otherwise: T): Promise<T> {
  const bounded = () => Promise.race([step().catch(() => otherwise), new Promise<T>((done) => setTimeout(() => done(otherwise), LONGEST))]);
  const done = inOrder.then(bounded, bounded);
  inOrder = done;
  return done;
}

// The slot belongs to the invitation and the words to one tab: another tab's words can name what is in the slot. A
// tab takes the picture out of the slot only when its own words name it.
function holdsAPicture(words: string): boolean {
  try {
    return JSON.parse(sessionStorage.getItem(words) ?? "null")?.chosen === true;
  } catch {
    return false;
  }
}

// The picture first, then the words that say whether it was kept: a reload between the two finds the words of
// the draft before, which name no picture that is not there.
async function keep(words: string, slot: string, { tried, picture }: Kept): Promise<void> {
  let chosen = false;
  const framing = picture !== null && picture !== "built-in" ? picture.framing : undefined;
  try {
    if (picture !== null && picture !== "built-in" && picture.picture) {
      const jpeg = picture.picture;
      const bytes = await jpeg.arrayBuffer();
      await onShelf("readwrite", (shelf) => shelf.put({ type: jpeg.type, bytes }, slot));
      chosen = true;
    } else if (holdsAPicture(words)) await onShelf("readwrite", (shelf) => shelf.delete(slot));
  } catch {
    // The words are kept without the picture: it is not brought back.
  }
  // A framing made for a chosen picture that was not kept would come back as a new framing of the picture in use.
  const lost = picture !== null && picture !== "built-in" && picture.picture !== undefined && !chosen;
  try {
    sessionStorage.setItem(words, JSON.stringify({ tried, builtIn: picture === "built-in", chosen, framing: lost ? undefined : framing }));
  } catch {
    // Nothing is kept: a reload starts with no draft.
  }
}

async function forget(words: string, slot: string): Promise<void> {
  const itsPicture = holdsAPicture(words);
  try {
    sessionStorage.removeItem(words);
  } catch {
    // Nothing was kept.
  }
  if (itsPicture) await onShelf("readwrite", (shelf) => shelf.delete(slot)).catch(() => {});
}

// A database that does not answer rejects, or runs out of time: "unread" (`draftKeeper`), not "nothing is kept".
async function read(words: string, slot: string): Promise<Kept | null> {
  let held: { tried?: unknown; builtIn?: unknown; chosen?: unknown; framing?: unknown } | null;
  try {
    held = JSON.parse(sessionStorage.getItem(words) ?? "null");
  } catch {
    return null;
  }
  if (!held || typeof held.tried !== "object" || held.tried === null) return null;
  let picture: Kept["picture"] = held.builtIn === true ? "built-in" : null;
  if (held.chosen === true) {
    const found = await onShelf<{ type?: unknown; bytes?: unknown } | undefined>("readonly", (shelf) => shelf.get(slot));
    if (found?.bytes instanceof ArrayBuffer)
      picture = {
        picture: new Blob([found.bytes], { type: typeof found.type === "string" ? found.type : "image/jpeg" }),
        framing: asFraming(held.framing),
      };
  } else if (held.builtIn !== true && held.framing !== undefined) picture = { framing: asFraming(held.framing) };
  const tried = Object.fromEntries(Object.entries(held.tried).filter(([, value]) => typeof value === "string")) as EventChange;
  return { tried, picture };
}

export function draftKeeper(id: number): Keeper {
  const words = wordsOf(id);
  const slot = String(id);
  return {
    keep: (draft) => after(() => keep(words, slot, draft), undefined),
    forget: () => after(() => forget(words, slot), undefined),
    kept: () => after<Kept | null | "unread">(() => read(words, slot), "unread"),
  };
}

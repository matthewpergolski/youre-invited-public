import { useRef, useState } from "react";
import type { Host, HostAnswer } from "./api/client";

// Why a change was refused, or what the host must still be told about one that was taken; and the item that was
// open when it was sent: the words go under that item.
export type Note = { about: string | null; words: string } | null;

// The host's changes in a panel that saves each one at once (the menu, the questions). They are sent one
// after the other, so that the panel is never drawn from an older answer.
export function useChanges<Change>(change: (change: Change) => Promise<HostAnswer>, onChanged: (host: Host) => void) {
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  // The changes that are sent, one after the other.
  const line = useRef<Promise<unknown>>(Promise.resolve());

  // `about`: the item the change is about. A button's change is dropped while another is on its way: the
  // button is off then. Something typed waits its turn (`waits`): the host can type and leave a box at any
  // moment, and what was typed must not be lost.
  function send(what: Change, about: string | null, waits = false): Promise<boolean> {
    if (busy && !waits) return Promise.resolve(false);
    const mine = line.current.then(async () => {
      setNote(null);
      setBusy(true);
      try {
        const answer = await change(what);
        if ("refused" in answer) {
          setNote({ about, words: answer.refused });
          return false;
        }
        onChanged(answer.host);
        if (answer.note) setNote({ about, words: answer.note });
        return true;
      } finally {
        setBusy(false);
      }
    });
    line.current = mine.catch(() => {});
    return mine;
  }

  return { busy, note, forget: () => setNote(null), send };
}

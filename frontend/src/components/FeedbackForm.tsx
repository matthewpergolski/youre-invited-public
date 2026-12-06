import { useId, useRef, useState } from "react";
import { FEEDBACK_MAX, type FeedbackNote, sendFeedback } from "../api/client";
import { count } from "../counting";
import type { Panel } from "./HostBar";

// Phone vs computer: the same split the host browser tests use for layout.
const PHONE_WIDTH = 700;

function sizeNow(): "phone" | "computer" {
  return typeof window !== "undefined" && window.innerWidth < PHONE_WIDTH ? "phone" : "computer";
}

function browserLabel(): string {
  try {
    return (navigator.userAgent || "").slice(0, 120);
  } catch {
    return "";
  }
}

// One form for both doors. `panel` is sent only from the host foot door; the guest door always sends none.
// `startOpen` / `onClose`: optional controlled open (tests, or a parent that mounts the form open).
export function FeedbackForm({
  openLabel,
  panel = null,
  guestDoor = false,
  startOpen = false,
  onClose,
  onSent,
}: {
  openLabel: string;
  panel?: Panel | null;
  guestDoor?: boolean;
  startOpen?: boolean;
  onClose?: () => void;
  onSent?: (note: FeedbackNote) => void;
}) {
  const formId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState("");
  const [alert, setAlert] = useState("");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  function close() {
    setOpen(false);
    setAlert("");
    setText("");
    onClose?.();
  }

  async function send() {
    const trimmed = text.trim();
    if (!trimmed) {
      setAlert("Please write something.");
      box.current?.focus();
      return;
    }
    if (trimmed.length > FEEDBACK_MAX) {
      setAlert(`A note can have at most ${FEEDBACK_MAX} characters.`);
      box.current?.focus();
      return;
    }
    setAlert("");
    setSending(true);
    const answer = await sendFeedback({
      text: trimmed,
      panel: guestDoor ? null : (panel ?? null),
      size: sizeNow(),
      browser: browserLabel(),
    });
    setSending(false);
    if ("refused" in answer) {
      setAlert(answer.refused);
      box.current?.focus();
      return;
    }
    setText("");
    setOpen(false);
    setStatus("Sent. Thank you.");
    onSent?.(answer.note);
    onClose?.();
    if (guestDoor) count("feedback-sent");
  }

  return (
    <div className="feedback">
      {!open && !startOpen && (
        <button
          type="button"
          className="feedback-open"
          onClick={() => {
            setStatus("");
            setAlert("");
            setOpen(true);
          }}
        >
          {openLabel}
        </button>
      )}
      {status && (
        <p className="feedback-status" role="status">
          {status}
        </p>
      )}
      {open && (
        <fieldset className="feedback-form" aria-labelledby={`${formId}-title`}>
          <legend id={`${formId}-title`}>Feedback</legend>
          <label className="feedback-label" htmlFor={`${formId}-box`}>
            Your note
          </label>
          <textarea
            id={`${formId}-box`}
            ref={box}
            className="feedback-box"
            rows={4}
            maxLength={FEEDBACK_MAX + 1}
            placeholder="What happened, or what you wish were different?"
            value={text}
            onChange={(event) => setText(event.target.value)}
            // 16px on a phone so iOS does not zoom the field.
            style={{ fontSize: "16px" }}
          />
          {alert && (
            <p className="feedback-alert" role="alert">
              {alert}
            </p>
          )}
          <div className="feedback-actions">
            <button type="button" className="feedback-send" disabled={sending} onClick={send}>
              Send
            </button>
            <button type="button" className="feedback-cancel" disabled={sending} onClick={close}>
              Cancel
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}

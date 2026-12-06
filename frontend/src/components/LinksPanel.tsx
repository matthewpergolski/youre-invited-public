import { Fragment, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import type { FeedbackNote, Host } from "../api/client";
import { type Gathering, WORDS } from "../gathering";
import { ReminderButton } from "./ReminderButton";
import { ADMIN_MESSAGE, COPIED_HOST_LINK, copy, hostMessage, shareLink } from "./shareLink";

// What the panel says after a tap: the words, which control's place they go in, and whether the tap failed. A tap that
// failed to copy also gives the text, which then shows whole in a box to select (`byHand`), with the words a screen
// reader hears for the box.
type ByHand = { text: string; name: string };
type Say = (words: string, failed?: boolean, byHand?: ByHand) => void;
type Note = { words: string; at: string; failed: boolean; byHand?: ByHand };

// A note shows beside the control that made it, so that on a phone it is not far below the screen. A failure is an
// alert. The note scrolls into sight, as little as it needs. Both lines are there, empty, before their words come: some
// screen readers say nothing of a live region that comes filled.
function Said({ note, at }: { note: Note | null; at: string }) {
  const status = useRef<HTMLParagraphElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const words = note?.at === at ? note.words : "";
  const failed = Boolean(note?.failed);
  // Each new note scrolls, also one with the same words as the last.
  useEffect(() => {
    if (note?.at === at && note.words) (note.failed ? alert : status).current?.scrollIntoView?.({ block: "nearest" });
  }, [note, at]);
  return (
    <>
      <p className="help said" role="status" ref={status}>
        {failed ? "" : words}
      </p>
      <p className="help said" role="alert" ref={alert}>
        {failed ? words : ""}
      </p>
      {note?.at === at && note.byHand && <ByHandBox byHand={note.byHand} />}
    </>
  );
}

// The whole text, where a Copy failed: the one place a link shows whole. It wraps, and is as tall as its words at every
// width and text size, so none of it is cut off: a hidden copy of the words (`data-text`) gives the box its height. Each
// refused Copy (each new `byHand`, also with the same text) gives it the focus with all of it selected, so the next step
// is the phone's own Copy. It scrolls only as little as it needs, so the alert just over it stays in sight.
function ByHandBox({ byHand }: { byHand: ByHand }) {
  const box = useRef<HTMLTextAreaElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each refused Copy is a new byHand, and takes the focus again.
  useEffect(() => {
    const field = box.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView?.({ block: "nearest" });
    field.setSelectionRange(0, field.value.length);
  }, [byHand]);
  return (
    <div className="link-by-hand" data-text={byHand.text}>
      <textarea readOnly rows={1} aria-label={byHand.name} value={byHand.text} ref={box} />
    </div>
  );
}

const NOT_COPIED = "This browser did not copy it. The link is below: select it, then copy it.";

// A link as the panel shows it: its site and path, with a mask in place of each code. The link itself is the
// element's machine-readable value, never its words.
export function masked(link: string): string {
  try {
    const url = new URL(link);
    const codes = [...url.searchParams.keys()].map((key) => `${key}=••••`).join("&");
    return `${url.host}${url.pathname}${codes ? `?${codes}` : ""}`;
  } catch {
    return "••••";
  }
}

// The masked link on the screen: its site and its codes, each kept whole on one line where it fits. A long site name
// goes to the next line before it breaks, and breaks only where it is wider than its line. A screen reader hears each
// mask as "code hidden", not as its four dots.
function MaskedLink({ link }: { link: string }) {
  const [site, query] = masked(link).split("?");
  return (
    <>
      <span className="masked-part">{site}</span>
      <wbr />
      <span className="masked-part">
        {query?.split("&").map((pair, at) => {
          const key = pair.replace("=••••", "");
          return (
            <Fragment key={key}>
              {at ? "&" : "?"}
              {key}=
              <span role="img" aria-label="code hidden">
                ••••
              </span>
            </Fragment>
          );
        })}
      </span>
    </>
  );
}

// The words of a selection as a copy takes them, with each masked link it touches (`masks`, each a `<data>` with the
// whole link as its value) whole in the mask's place: the mask alone would give a guest a locked site. Null when it
// touches no mask. For the moment of the copy, each mask it touches is in the selection whole and shows its link, so
// the browser itself gives the words their spaces and lines. Then each mask and the selection are as they were.
function wholeLinksIn(selection: Selection, masks: readonly HTMLDataElement[]): string | null {
  if (selection.isCollapsed) return null;
  const ranges = Array.from({ length: selection.rangeCount }, (_, at) => selection.getRangeAt(at).cloneRange());
  const touched = masks.filter((mask) => ranges.some((range) => range.intersectsNode(mask)));
  if (touched.length === 0) return null;
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  for (const range of ranges)
    for (const mask of touched) {
      if (mask.contains(range.startContainer)) range.setStartBefore(mask);
      if (mask.contains(range.endContainer)) range.setEndAfter(mask);
    }
  const shown = touched.map((mask) => [...mask.childNodes]);
  selection.removeAllRanges();
  for (const range of ranges) selection.addRange(range);
  for (const mask of touched) mask.replaceChildren(mask.value);
  const text = selection.toString();
  for (const [at, mask] of touched.entries()) mask.replaceChildren(...shown[at]);
  if (anchorNode && focusNode) selection.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
  return text;
}

// A copy by hand (a selection, then the phone's or the computer's own Copy) that takes in any part of the panel's
// masked links copies them whole. The browser sends a copy to where its selection starts, which can be outside the
// panel, so the page listens for every copy. A copy that takes in no mask is the browser's own.
function useWholeLinksOnCopy(panel: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onCopy = (event: ClipboardEvent) => {
      const selection = document.getSelection();
      const text = selection && wholeLinksIn(selection, [...(panel.current?.querySelectorAll("data") ?? [])]);
      if (text === null || !event.clipboardData) return;
      event.preventDefault();
      event.clipboardData.setData("text/plain", text);
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, [panel]);
}

// A question in the panel, opened by a button: it takes the focus when it opens, and gives it back to that button when
// it closes. Escape closes it from inside the question, and from the page itself (a click on the question's empty part
// puts the focus there), so it never holds the keyboard. An Escape elsewhere (in another question, or in a note at the
// page's foot) is not about this question. While its answer runs (`busy`), Escape does nothing: the answer closes it.
function useQuestion(busy = false) {
  const [asking, setAsking] = useState(false);
  const group = useRef<HTMLFieldSetElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const back = useRef(false);
  useEffect(() => {
    if (asking) question.current?.focus();
    else if (back.current) {
      back.current = false;
      opener.current?.focus();
    }
  }, [asking]);
  const close = () => {
    back.current = true;
    setAsking(false);
  };
  useEffect(() => {
    if (!asking || busy) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (event.target !== document.body && !group.current?.contains(event.target as Node)) return;
      back.current = true;
      setAsking(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [asking, busy]);
  return { asking, ask: () => setAsking(true), close, group, question, opener };
}

// A Copy button says "Copied" for a moment after the last tap, then goes back to its own word. `name` is its full name
// for a screen reader, when the panel has other Copy buttons. It starts with the words on it, so a voice command of
// those words finds it. `look`: its class names.
function CopyButton({
  label,
  name,
  text,
  look = "copy",
  onDone,
}: {
  label: string;
  name?: string;
  text: string;
  look?: string;
  onDone: (ok: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={copied ? `${look} copied` : look}
      aria-label={copied ? undefined : name}
      onClick={async () => {
        const ok = await copy(text);
        onDone(ok);
        if (!ok) return;
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}

// The kinds of link, one card each. "mine": the host link of the one who reads it. "theirs": the admin reads an
// invitation's own host link, which is for that invitation's host. "admin": this site's own host link. "otherGuest"
// and "otherAdmin": the other site's two. A card has its name, whom the link is for, and one main button, full width:
// filled for the links a host sends, outlined for the rest. The other buttons are quiet words under it. A lock marks a
// link to keep to yourself. `what`: what a screen reader hears on the card's buttons ("Copy link: this site's guest link").
// `called`: the link in the box after a Copy that failed.
type Kind = "guest" | "mine" | "theirs" | "admin" | "otherGuest" | "otherAdmin";
type Quiet = "seeAsGuest" | "shareAdmin" | "open";
type KindOf = {
  name: string;
  says: (site: string) => string;
  what: string;
  called: string;
  copied: string;
  filled: boolean;
  lock: boolean;
  quiet: readonly Quiet[];
};
const KEEP_IT = "Copied. Keep it to yourself.";
const KINDS: Record<Kind, KindOf> = {
  guest: {
    name: "Guest link",
    says: () => "For your guests. It opens the invitation, and they reply.",
    what: "this site's guest link",
    called: "The guest link",
    copied: "Copied. Paste it into your message.",
    filled: true,
    lock: false,
    quiet: ["seeAsGuest"],
  },
  mine: {
    name: "Your host link",
    says: () => "Only for you. It opens host mode for this invitation on another phone or computer.",
    what: "this invitation's host link",
    called: "Your host link",
    copied: KEEP_IT,
    filled: false,
    lock: true,
    quiet: [],
  },
  // Its buttons are HostLinkButtons: Share is the main one, as the link is for another person.
  theirs: {
    name: "Host link",
    says: () => "For the person who hosts this invitation. It opens this one only.",
    what: "this invitation's host link",
    called: "The host link",
    copied: COPIED_HOST_LINK,
    filled: true,
    lock: false,
    quiet: [],
  },
  admin: {
    name: "Admin link",
    says: () => "It opens every invitation, with every reply. Keep it to yourself.",
    what: "this site's admin link",
    called: "The admin link",
    copied: KEEP_IT,
    filled: false,
    lock: true,
    quiet: ["shareAdmin"],
  },
  otherGuest: {
    name: "Guest link",
    says: (site) => `The guest link of ${site}.`,
    what: "the other site's guest link",
    called: "The guest link",
    copied: "Copied. Paste it into your message.",
    filled: false,
    lock: false,
    quiet: ["open"],
  },
  otherAdmin: {
    name: "Admin link",
    says: (site) => `The admin link of ${site}. Keep it to yourself.`,
    what: "the other site's admin link",
    called: "The admin link",
    copied: KEEP_IT,
    filled: false,
    lock: true,
    quiet: ["open"],
  },
};

// The main button's class names: filled or outlined, full width.
const mainLook = (kind: Kind) => `${KINDS[kind].filled ? "copy" : "open"} link-main`;

// A plain lock, in the colour of the words, before the name of a link to keep to yourself.
function Lock() {
  return (
    <svg className="link-lock" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="3" y="7" width="10" height="7.5" rx="1.5" fill="currentColor" />
    </svg>
  );
}

// One link's card: a named group, so a screen reader tells the cards apart. `link` is empty for a host link not made
// yet: the card then has no link line.
function LinkCard({
  id,
  kind,
  link,
  site: siteName,
  children,
}: {
  id: string;
  kind: Kind;
  link: string;
  site: string;
  children: ReactNode;
}) {
  const { name, says, lock } = KINDS[kind];
  return (
    <fieldset className="link-card" aria-labelledby={`${id}-name`}>
      <p className="link-name" id={`${id}-name`}>
        {lock && <Lock />}
        {name}
      </p>
      <p className="link-says">{says(siteName)}</p>
      {link && (
        <p className="link-masked">
          <data value={link}>
            <MaskedLink link={link} />
          </data>
        </p>
      )}
      {children}
    </fieldset>
  );
}

// The admin's buttons for an invitation's own host link: Share, the main one, and Copy and a new link under it. The
// first share makes the link. A new link asks first, because the old one stops at once and its host then needs the new
// one. A new link keeps the host's confirmed address, so after a leak the question says where replies still go, and can
// stop them.
function HostLinkButtons({
  name,
  made,
  copyButton,
  onHostLink,
  say,
  replyTo,
  onClearReplyTo,
}: {
  name: string;
  made: boolean;
  copyButton: ReactNode;
  onHostLink: (fresh: boolean) => Promise<{ link: string } | { refused: string }>;
  say: Say;
  replyTo?: Host["reply_to"];
  onClearReplyTo?: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const { asking, ask, close, group, question, opener } = useQuestion(busy);

  async function share() {
    setBusy(true);
    const got = await onHostLink(false);
    setBusy(false);
    if ("refused" in got) return say(got.refused, true);
    const words = await shareLink({ link: got.link, message: hostMessage(name) }, NOT_COPIED, KINDS.theirs.copied);
    if (words === NOT_COPIED) say(words, true, { text: got.link, name: `${KINDS.theirs.called}, to copy by hand` });
    else say(words);
  }

  async function makeNew() {
    setBusy(true);
    const got = await onHostLink(true);
    setBusy(false);
    close();
    if ("refused" in got) say(got.refused, true);
    else say("A new host link is made. The old one no longer opens this invitation.");
  }

  async function stopEmails(clear: () => Promise<string | null>) {
    setBusy(true);
    const refused = await clear();
    setBusy(false);
    say(refused ?? STOPPED, refused !== null);
    question.current?.focus();
  }

  if (asking)
    return (
      <fieldset className="host-link-ask" aria-labelledby="host-link-ask" ref={group}>
        <p id="host-link-ask" tabIndex={-1} ref={question}>
          Make a new host link? The old one stops working at once. The host of this invitation then needs the new one.
        </p>
        {replyTo?.state === "confirmed" && onClearReplyTo && (
          <div className="reply-to-line">
            <p className="help">Replies to this invitation also go to {replyTo.to}.</p>
            <button type="button" className="open" onClick={() => stopEmails(onClearReplyTo)} disabled={busy}>
              Stop the host's emails
            </button>
          </div>
        )}
        <button type="button" className="copy" onClick={makeNew} disabled={busy}>
          Make the new link
        </button>
        <button type="button" className="open" onClick={close} disabled={busy}>
          Keep the old link
        </button>
      </fieldset>
    );
  return (
    <>
      <button type="button" className={mainLook("theirs")} onClick={share} disabled={busy}>
        Share the host link
      </button>
      {made ? (
        <div className="link-quiet">
          {copyButton}
          <button type="button" className="quiet" ref={opener} onClick={ask} disabled={busy}>
            Make a new host link
          </button>
        </div>
      ) : (
        <p className="help">The first share makes it.</p>
      )}
    </>
  );
}

// The admin link's Share, under its Copy. The link opens every invitation and has been sent by mistake, so Share
// asks first. The focus goes to the question, and back to Share after either answer.
function AdminShareButton({ link, say }: { link: string; say: Say }) {
  const { asking, ask, close, group, question, opener } = useQuestion();

  function answer(share: boolean) {
    // The sheet opens only from the tap itself, so the share starts before anything else.
    const sent = share ? shareLink({ link, message: ADMIN_MESSAGE }, NOT_COPIED, KINDS.admin.copied) : null;
    close();
    sent?.then((words) =>
      words === NOT_COPIED ? say(words, true, { text: link, name: `${KINDS.admin.called}, to copy by hand` }) : say(words),
    );
  }

  if (asking)
    return (
      <fieldset className="host-link-ask admin-share-ask" aria-labelledby="admin-share-ask" ref={group}>
        <p id="admin-share-ask" tabIndex={-1} ref={question}>
          This link opens every invitation, with every guest's reply. Share it?
        </p>
        <button type="button" className="copy" onClick={() => answer(true)}>
          Share it
        </button>
        <button type="button" className="open" onClick={() => answer(false)}>
          Keep it
        </button>
      </fieldset>
    );
  return (
    <button type="button" className="quiet" aria-label="Share the admin link" ref={opener} onClick={ask}>
      Share
    </button>
  );
}

// "See it as a guest", under the guest link's Copy. One browser is the host's or a guest's, not both: to see the
// invitation as a guest is to leave host mode here, and the host's own link is the only way back: the admin link for
// the admin. So it asks first, as the admin link's Share does, with a Copy of that link in the question. Escape is
// "Stay". `wayBack`: the host's own link.
function GuestViewButton({
  admin,
  wayBack,
  note,
  say,
  onGuest,
}: {
  admin: boolean;
  wayBack: string;
  note: Note | null;
  say: Say;
  onGuest: () => void;
}) {
  const { asking, ask, close, group, question, opener } = useQuestion();
  const kind = admin ? "admin" : "mine";

  // Both answers give the focus back to the button: a leave that fails leaves this page as it was.
  const answer = (leave: boolean) => {
    close();
    if (leave) onGuest();
  };

  if (asking)
    return (
      <fieldset className="host-link-ask guest-view-ask" aria-labelledby="guest-view-ask" ref={group}>
        <p id="guest-view-ask" tabIndex={-1} ref={question}>
          This leaves host mode in this browser. To come back, open your {admin ? "admin" : "host"} link again. Copy it first if you need
          it.
        </p>
        {wayBack && (
          <CopyButton
            label={`Copy your ${admin ? "admin" : "host"} link`}
            text={wayBack}
            look="open"
            onDone={(ok) =>
              ok
                ? say(KINDS[kind].copied)
                : say(NOT_COPIED, true, { text: wayBack, name: `Your ${admin ? "admin" : "host"} link, to copy by hand` })
            }
          />
        )}
        <Said note={note} at="guest-view" />
        <button type="button" className="copy" onClick={() => answer(true)}>
          Leave host mode
        </button>
        <button type="button" className="open" onClick={() => answer(false)}>
          Stay
        </button>
      </fieldset>
    );
  return (
    <button type="button" className="quiet" ref={opener} onClick={ask}>
      See it as a guest
    </button>
  );
}

const STOPPED = "The host's emails are stopped. That address gets no more.";

// The admin's view of the host's own address for the email about a reply, at the foot of the host link's card:
// masked, as the admin's own is. The admin may stop it, and cannot set one: the address is the host's, confirmed by its
// owner.
function HostAddress({ replyTo, onClear }: { replyTo: Host["reply_to"]; onClear: () => Promise<string | null> }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (replyTo.state === "none") return note ? <p className="help reply-to-line">{note}</p> : null;
  const words =
    replyTo.state === "confirmed"
      ? `Each reply also goes to this invitation's host, at ${replyTo.to}.`
      : `A confirm email went to the host's address, ${replyTo.to}. Nothing goes there until it is confirmed.`;
  return (
    <div className="reply-to-line">
      <p className="help">{words}</p>
      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const refused = await onClear();
          setBusy(false);
          setNote(refused ?? STOPPED);
        }}
      >
        Stop the host's emails
      </button>
    </div>
  );
}

// A card of the panel: its id (the id of its name, and the place of its notes), its kind, and its link.
type Card = { id: string; kind: Kind; link: string };

// The Links panel only sends: the message for guests, and the links. Who was invited is in Replies.
// `site`: this site's name. `onGuest`: the host goes to the invitation as a guest sees it, which ends host mode
// in this browser. `onHostLink`: the admin's only (`links.admin` is set): this invitation's own host link, made at
// its first share, or a new one.
export function LinksPanel({
  site,
  links,
  message,
  gathering = "families",
  feedback = [],
  when,
  onKeepDates,
  onGuest,
  onHostLink,
  replyTo,
  onClearReplyTo,
}: {
  site: string;
  links: Host["links"];
  onHostLink?: (fresh: boolean) => Promise<{ link: string } | { refused: string }>;
  // The admin's only: the host's own address for the email about a reply, and a way to stop it.
  replyTo?: Host["reply_to"];
  onClearReplyTo?: () => Promise<string | null>;
  message: Host["message"];
  // Whom the event is for: the words of the reminder's message.
  gathering?: Gathering;
  feedback?: FeedbackNote[];
  // The day and time as a guest reads them. `onKeepDates`: the words when the dates were not kept; else nothing.
  when: string;
  onKeepDates: () => Promise<string | null>;
  onGuest: () => void;
}) {
  const [note, setNote] = useState<Note | null>(null);
  const panel = useRef<HTMLElement>(null);
  useWholeLinksOnCopy(panel);
  const sayAt =
    (at: string): Say =>
    (words, failed = false, byHand) =>
      setNote({ words, at, failed, byHand });
  const held = Boolean(links.share_hold) || links.guest === "";
  const whole = `${message.text} ${links.guest}`;
  const admin = links.admin ?? null;
  // The parts of the panel. This invitation's own links: its guest link, and its host link (the admin's, which the
  // admin shares, or the host's own). The admin's own link, under its own title. The other site's two, folded: the
  // admin copies them from either site. Each part is a named group.
  const guestCard: Card[] = held ? [] : [{ id: "guest-link", kind: "guest", link: links.guest }];
  const own: Card[] =
    admin === null
      ? [...guestCard, ...(links.host ? [{ id: "host-link", kind: "mine", link: links.host } as Card] : [])]
      : [...guestCard, { id: "host-link", kind: "theirs", link: links.host }];
  const other: Card[] = links.other
    ? [
        { id: "other-guest-link", kind: "otherGuest", link: links.other.guest },
        { id: "other-host-link", kind: "otherAdmin", link: links.other.host },
      ]
    : [];

  const copyOf = ({ id, kind, link }: Card, look: string) => (
    <CopyButton
      label="Copy link"
      name={`Copy link: ${KINDS[kind].what}`}
      text={link}
      look={look}
      onDone={(ok) =>
        ok ? sayAt(id)(KINDS[kind].copied) : sayAt(id)(NOT_COPIED, true, { text: link, name: `${KINDS[kind].called}, to copy by hand` })
      }
    />
  );
  const quietOf = (card: Card, quiet: Quiet) => {
    if (quiet === "seeAsGuest")
      return (
        <GuestViewButton
          key={quiet}
          admin={admin !== null}
          wayBack={admin ?? links.host}
          note={note}
          say={sayAt("guest-view")}
          onGuest={onGuest}
        />
      );
    if (quiet === "shareAdmin") return <AdminShareButton key={quiet} link={card.link} say={sayAt(card.id)} />;
    return (
      <a
        key={quiet}
        className="quiet"
        aria-label={`Open ${KINDS[card.kind].what}`}
        href={card.link}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open
      </a>
    );
  };
  const cardOf = (card: Card) => {
    const { quiet } = KINDS[card.kind];
    return (
      <LinkCard key={card.id} {...card} site={card.kind.startsWith("other") ? (links.other?.site ?? "") : site}>
        {card.kind === "theirs" && onHostLink ? (
          <HostLinkButtons
            name={message.subject}
            made={Boolean(card.link)}
            copyButton={copyOf(card, "quiet")}
            onHostLink={onHostLink}
            say={sayAt(card.id)}
            replyTo={replyTo}
            onClearReplyTo={onClearReplyTo}
          />
        ) : (
          card.link && (
            <>
              {copyOf(card, mainLook(card.kind))}
              {quiet.length > 0 && <div className="link-quiet">{quiet.map((one) => quietOf(card, one))}</div>}
            </>
          )
        )}
        <Said note={note} at={card.id} />
        {card.kind === "theirs" && replyTo && onClearReplyTo && <HostAddress replyTo={replyTo} onClear={onClearReplyTo} />}
      </LinkCard>
    );
  };
  return (
    <section className="hostpanel links-panel" aria-label="Links" ref={panel}>
      <p className="links-title">Send the invitation</p>
      {held ? (
        <>
          <p className="hold" role="status">
            {links.share_hold || "Set the name and dates before you share this link."}
          </p>
          {!links.dates_set && (
            <p className="keep-dates">
              <span className="help">The date now set: {when}.</span>
              <button
                type="button"
                className="copy"
                onClick={async () => {
                  const refused = await onKeepDates();
                  setNote(refused === null ? null : { words: refused, at: "dates", failed: true });
                }}
              >
                Use these dates
              </button>
            </p>
          )}
          <Said note={note} at="dates" />
        </>
      ) : (
        <>
          <p className="send-text">
            {message.text}{" "}
            <data value={links.guest}>
              <MaskedLink link={links.guest} />
            </data>
          </p>
          <div className="send-row send-ways">
            {/* A phone's own sheet for sending, where the browser has one. */}
            {typeof navigator.share === "function" && (
              <button
                type="button"
                className="copy"
                aria-label="Share message"
                onClick={() => navigator.share({ title: message.subject, text: message.text, url: links.guest }).catch(() => {})}
              >
                Share
              </button>
            )}
            <a className="open" href={`mailto:?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(whole)}`}>
              Email
            </a>
            {/* Short words on the two buttons; a screen reader still hears what each one sends or copies. */}
            <a className="open" aria-label="Text message" href={`sms:?&body=${encodeURIComponent(whole)}`}>
              Text
            </a>
            <CopyButton
              label="Copy"
              name="Copy message"
              text={whole}
              onDone={(ok) =>
                ok
                  ? sayAt("send")("Copied. Paste it where you like.")
                  : sayAt("send")("This browser did not copy it. The message is below: select it, then copy it.", true, {
                      text: whole,
                      name: "The message, to copy by hand",
                    })
              }
            />
          </div>
          <Said note={note} at="send" />
          {/* A reminder, closer to the day: the look's moving picture with the day and time, sent from the host's phone.
              Under its own title and outlined, so it does not read as the first thing to send. */}
          {!links.reminder_hold && (
            <fieldset className="reminder-row" aria-labelledby="reminder-title">
              <p className="reminder-title" id="reminder-title">
                Closer to the day
              </p>
              <ReminderButton
                label="Send a reminder"
                line={WORDS[gathering].almostHere(message.subject)}
                link={links.guest}
                say={sayAt("reminder")}
              />
              <span className="help">A moving picture with the day and time. Send it alone, or with a line and the guest link.</span>
              <Said note={note} at="reminder" />
            </fieldset>
          )}
        </>
      )}
      <fieldset className="link-part" aria-labelledby="this-site-title">
        <div className="links-rule" />
        <p className="links-title" id="this-site-title">
          {/* The site's name is for the admin, who has two sites. The host of one invitation has only these links. */}
          {admin === null ? "Your links" : `This invitation · ${site}`}
        </p>
        {own.map(cardOf)}
      </fieldset>
      {admin !== null && (
        <fieldset className="link-part" aria-labelledby="admin-part-title">
          <p className="links-title" id="admin-part-title">
            Only for you
          </p>
          {cardOf({ id: "admin-link", kind: "admin", link: admin })}
        </fieldset>
      )}
      {links.other && (
        <details className="link-part other-site" aria-labelledby="other-site-title">
          <summary className="links-title" id="other-site-title">
            The other site: {links.other.site}
          </summary>
          {other.map(cardOf)}
        </details>
      )}
      {/* The counts of visits are in the host's own counting tool. Only a site that has one shows the link. */}
      {links.numbers && (
        <p className="numbers-line">
          <a className="open" href={links.numbers} target="_blank" rel="noopener noreferrer">
            Analytics
          </a>
          <span className="help">How many visits and replies, in another tab. Host mode is never counted.</span>
        </p>
      )}
      {/* Notes sent with "Submit feedback", at the page's foot. With none, the part is not here at all. */}
      {feedback.length > 0 && (
        <>
          <div className="links-rule" />
          <p className="links-title" id="feedback-list-title">
            Feedback
          </p>
          <ul className="feedback-list" aria-labelledby="feedback-list-title">
            {feedback.map((row) => (
              <li key={`${row.when}-${row.who}-${row.body.slice(0, 40)}`} className="feedback-row">
                <p className="feedback-meta">
                  {row.when} · {row.who}
                </p>
                <p className="feedback-body">{row.body}</p>
                {/* The version and the browser are for the developer, who reads them as the admin. */}
                {admin !== null && (
                  <p className="feedback-context">
                    {row.version} · {row.panel} · {row.size} · {row.browser || "(none)"}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

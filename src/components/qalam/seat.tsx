import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as Y from "yjs";
import { useP2PRoom } from "@/lib/multiplayer/use-p2p-room";
import { useLocale } from "@/lib/collab/locale";
import { loadDoc, loadName, saveDoc, saveName, touchRecent } from "@/lib/collab/storage";
import {
  emitBytes,
  initial,
  measureCaret,
  peerClass,
  unpackUpdate,
  packUpdate,
  wordCount,
  type Wire,
} from "@/lib/collab/text";
import { BoundField } from "./bound-field";

type Care = { field: "title" | "body"; i: number; a: number; n: string; at: number };
type Point = { top: number; left: number; height: number };

type Presence = {
  id: string;
  name: string;
  mode: "direct" | "nearby" | "connecting" | "failed";
};

function parseWire(data: unknown): Wire | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Partial<Wire>;
  if (row.t === "hello" && typeof row.from === "string") return { t: "hello", from: row.from };
  if (row.t === "u" && typeof row.from === "string" && typeof row.u === "string") {
    return { t: "u", from: row.from, u: row.u };
  }
  if (
    row.t === "c" &&
    typeof row.from === "string" &&
    typeof row.id === "string" &&
    typeof row.i === "number" &&
    typeof row.n === "number" &&
    typeof row.u === "string"
  ) {
    return { t: "c", from: row.from, id: row.id, i: row.i, n: row.n, u: row.u };
  }
  if (
    row.t === "a" &&
    typeof row.from === "string" &&
    (row.field === "title" || row.field === "body") &&
    typeof row.i === "number" &&
    typeof row.a === "number" &&
    typeof row.n === "string"
  ) {
    return { t: "a", from: row.from, field: row.field, i: row.i, a: row.a, n: row.n };
  }
  return null;
}

export function Seat({ code, guest = false }: { code: string; guest?: boolean }) {
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  if (!live) return <Sheet guest={guest} />;
  return <LiveSeat code={code} guest={guest} />;
}

function Sheet({ guest, children }: { guest: boolean; children?: ReactNode }) {
  const { t } = useLocale();
  return (
    <section className="qalam-sheet" data-seat={guest ? "guest" : "primary"} aria-busy={children ? undefined : true}>
      {guest ? <p className="qalam-guest-tag">{t.guestTag}</p> : null}
      {children}
    </section>
  );
}

function LiveSeat({ code, guest }: { code: string; guest: boolean }) {
  const { t, lang } = useLocale();
  const [doc] = useState(() => {
    const next = new Y.Doc();
    if (!guest) {
      const saved = loadDoc(code);
      if (saved) {
        try {
          Y.applyUpdate(next, unpackUpdate(saved), "hydrate");
        } catch {
          /* ignore a corrupt local copy */
        }
      }
    }
    return next;
  });
  const yTitle = useMemo(() => doc.getText("title"), [doc]);
  const yBody = useMemo(() => doc.getText("body"), [doc]);
  const [name, setName] = useState(() => (guest ? "" : loadName()));
  const displayName = (guest ? t.guestName : name.trim() || t.defaultName).slice(0, 64);
  const p2p = useP2PRoom({ room: code, name: displayName });
  const [rev, setRev] = useState(0);
  const [cares, setCares] = useState<Record<string, Care>>({});
  const [titlePt, setTitlePt] = useState<Record<string, Point>>({});
  const [bodyPt, setBodyPt] = useState<Record<string, Point>>({});
  const titleRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const bodyRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const chunksRef = useRef(new Map<string, { n: number; parts: string[] }>());
  const publishRef = useRef<(msg: Wire) => void>(() => {});
  const selfRef = useRef(p2p.selfId);
  const nameRef = useRef(displayName);
  const sendFullRef = useRef(() => {});
  selfRef.current = p2p.selfId;
  nameRef.current = displayName;

  const title = yTitle.toString();
  const body = yBody.toString();
  void rev;

  publishRef.current = (msg) => {
    p2p.send(msg);
    try {
      bcRef.current?.postMessage(msg);
    } catch {
      /* channel closed */
    }
  };

  const sendFull = useCallback(() => {
    emitBytes(Y.encodeStateAsUpdate(doc), (msg) => publishRef.current(msg), selfRef.current);
  }, [doc]);
  sendFullRef.current = sendFull;

  const applyRemote = useCallback(
    (b64: string) => {
      try {
        Y.applyUpdate(doc, unpackUpdate(b64), "remote");
      } catch {
        /* malformed update */
      }
    },
    [doc],
  );

  const ingestRef = useRef<(data: unknown) => void>(() => {});
  ingestRef.current = (data: unknown) => {
    const msg = parseWire(data);
    if (!msg || msg.from === selfRef.current) return;
    if (msg.t === "hello") {
      sendFullRef.current();
      return;
    }
    if (msg.t === "u") {
      applyRemote(msg.u);
      return;
    }
    if (msg.t === "c") {
      let bag = chunksRef.current.get(msg.id);
      if (!bag) {
        bag = { n: msg.n, parts: [] };
        chunksRef.current.set(msg.id, bag);
      }
      bag.parts[msg.i] = msg.u;
      if (bag.parts.filter((part) => part.length > 0).length >= bag.n) {
        applyRemote(bag.parts.join(""));
        chunksRef.current.delete(msg.id);
      }
      return;
    }
    setCares((prev) => ({
      ...prev,
      [msg.from]: { field: msg.field, i: msg.i, a: msg.a, n: msg.n, at: Date.now() },
    }));
  };

  useEffect(() => {
    let timer: number | null = null;
    const onUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin !== "remote" && origin !== "hydrate") {
        emitBytes(update, (msg) => publishRef.current(msg), selfRef.current);
      }
      if (!guest) {
        if (timer) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          saveDoc(code, packUpdate(Y.encodeStateAsUpdate(doc)));
          touchRecent(code, doc.getText("title").toString().trim());
        }, 350);
      }
      setRev((n) => n + 1);
    };
    doc.on("update", onUpdate);
    return () => {
      if (timer) window.clearTimeout(timer);
      if (!guest) {
        saveDoc(code, packUpdate(Y.encodeStateAsUpdate(doc)));
        touchRecent(code, doc.getText("title").toString().trim());
      }
      doc.off("update", onUpdate);
      doc.destroy();
    };
  }, [doc, guest, code]);

  useEffect(() => p2p.onMessage((_from, data) => ingestRef.current(data)), [p2p.onMessage]);

  useEffect(() => {
    const bc = new BroadcastChannel(`qalam-${code}`);
    bcRef.current = bc;
    const onMsg = (ev: MessageEvent) => ingestRef.current(ev.data);
    bc.addEventListener("message", onMsg);
    publishRef.current({ t: "hello", from: selfRef.current });
    const retry = window.setTimeout(() => {
      publishRef.current({ t: "hello", from: selfRef.current });
    }, 500);
    return () => {
      window.clearTimeout(retry);
      bc.removeEventListener("message", onMsg);
      bc.close();
      if (bcRef.current === bc) bcRef.current = null;
    };
  }, [code]);

  useEffect(() => {
    if (p2p.joined) sendFull();
  }, [p2p.joined, sendFull]);

  const connectedKey = p2p.peers
    .filter((peer) => peer.connectionState === "connected")
    .map((peer) => peer.id)
    .sort()
    .join("|");

  useEffect(() => {
    if (!connectedKey) return;
    sendFull();
    const a = window.setTimeout(sendFull, 400);
    const b = window.setTimeout(sendFull, 1400);
    const c = window.setInterval(sendFull, 8000);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
      window.clearInterval(c);
    };
  }, [connectedKey, sendFull]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setCares((prev) => {
        let changed = false;
        const next: Record<string, Care> = {};
        for (const [key, care] of Object.entries(prev)) {
          if (now - care.at < 7000) next[key] = care;
          else changed = true;
        }
        return changed ? next : prev;
      });
      const caret = caretRef.current;
      if (!caret) return;
      publishRef.current({
        t: "a",
        from: selfRef.current,
        field: caret.field,
        i: caret.i,
        a: caret.a,
        n: nameRef.current,
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (guest) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.querySelector("[data-seat=guest]")?.scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "nearest",
      });
      return;
    }
    const narrow = window.matchMedia("(max-width: 767px)").matches;
    if (!narrow) bodyRef.current?.focus();
  }, [guest]);

  useEffect(() => {
    if (guest) return;
    const label = title.trim() || code;
    document.title = `${label} · Qalam`;
    return () => {
      document.title = "Qalam";
    };
  }, [guest, title, code]);

  const caretRef = useRef<{ field: "title" | "body"; i: number; a: number } | null>(null);
  const queueCaret = useCallback((field: "title" | "body", start: number, end: number) => {
    caretRef.current = { field, i: start, a: end };
    publishRef.current({
      t: "a",
      from: selfRef.current,
      field,
      i: start,
      a: end,
      n: nameRef.current,
    });
  }, []);

  const onTitle = useCallback((start: number, end: number) => queueCaret("title", start, end), [queueCaret]);
  const onBody = useCallback((start: number, end: number) => queueCaret("body", start, end), [queueCaret]);

  const fresh = Object.entries(cares).filter(([, care]) => Date.now() - care.at < 7000);

  useLayoutEffect(() => {
    const titles: Record<string, Point> = {};
    const bodies: Record<string, Point> = {};
    for (const [id, care] of fresh) {
      const el = care.field === "title" ? titleRef.current : bodyRef.current;
      if (!el) continue;
      const point = measureCaret(el, care.i);
      if (care.field === "title") titles[id] = point;
      else bodies[id] = point;
    }
    setTitlePt(titles);
    setBodyPt(bodies);
    // fresh is derived each render; rev tracks document edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cares, rev, title, body]);

  const people = presence(p2p.joined ? p2p.peers.map(peer => ({ ...peer, connectionState: "connected" })) : p2p.peers, fresh, t.guestName);
  const failed = people.some((person) => person.mode === "failed");
  const showInvite = !guest && p2p.joined && people.length === 0;
  const words = wordCount(body);
  const chars = Array.from(body).length;
  const number = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en");

  return (
    <Sheet guest={guest}>
      <header className="mb-4 flex min-w-0 items-center gap-3">
        <span className={`qalam-avatar ${peerClass(p2p.selfId)}`} aria-hidden>
          {initial(displayName)}
        </span>
        {guest ? (
          <p className="min-w-0 flex-1 truncate font-medium">{displayName}</p>
        ) : (
          <input
            className="qalam-name"
            value={name}
            placeholder={t.defaultName}
            maxLength={40}
            aria-label={t.nameLabel}
            dir="auto"
            onChange={(event) => {
              setName(event.target.value);
              saveName(event.target.value);
            }}
          />
        )}
        <ul className="flex items-center gap-1" aria-label={t.presence}>
          {people.map((person) => (
            <li key={person.id} title={`${person.name} · ${modeLabel(person.mode, t)}`}>
              <span className={`qalam-avatar ${peerClass(person.id)}`} data-mode={person.mode}>
                {initial(person.name)}
              </span>
            </li>
          ))}
        </ul>
      </header>

      <div className="qalam-field">
        <BoundField
          ytext={yTitle}
          multiline={false}
          placeholder={t.titlePh}
          className="qalam-title"
          testId={guest ? "title-guest" : "title-primary"}
          inputRef={titleRef}
          onActivity={onTitle}
        />
        <CaretLayer points={titlePt} cares={cares} />
      </div>
      <div className="qalam-rule" />
      <div className="qalam-field">
        <BoundField
          ytext={yBody}
          multiline
          placeholder={guest ? t.guestBodyPh : t.bodyPh}
          className="qalam-body"
          testId={guest ? "body-guest" : "body-primary"}
          inputRef={bodyRef}
          onActivity={onBody}
        />
        <CaretLayer points={bodyPt} cares={cares} />
      </div>

      <footer className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted">
        <p>
          {number(words)} {t.words}
          <span aria-hidden> · </span>
          {number(chars)} {t.chars}
        </p>
        <p>{guest ? t.guestNote : t.saved}</p>
      </footer>
      {showInvite ? (
        <div className="qalam-invite" data-testid="status-primary">
          <p>{t.alone}</p>
          <button
            type="button"
            className="qalam-btn"
            data-testid="invite-share"
            onClick={() => window.dispatchEvent(new Event("qalam-share"))}
          >
            {t.share}
          </button>
        </div>
      ) : (
        <p className="qalam-status" data-testid={guest ? "status-guest" : "status-primary"}>
          {!p2p.joined && people.length === 0
            ? t.booting
            : people.length === 0
              ? t.alone
              : people.map((person) => `${person.name} · ${modeLabel(person.mode, t)}`).join("  ·  ")}
        </p>
      )}
      {failed ? <p className="qalam-status qalam-status-warn">{t.failedHint}</p> : null}
    </Sheet>
  );
}

function CaretLayer({ points, cares }: { points: Record<string, Point>; cares: Record<string, Care> }) {
  const ids = Object.keys(points);
  if (ids.length === 0) return null;
  return (
    <div className="qalam-carets" aria-hidden>
      {ids.map((id) => {
        const point = points[id];
        const care = cares[id];
        if (!point || !care) return null;
        return (
          <span
            key={id}
            className={`qalam-caret ${peerClass(id)}`}
            style={{ top: point.top, left: point.left, height: point.height }}
          >
            <span className="qalam-flag">{care.n}</span>
          </span>
        );
      })}
    </div>
  );
}

function presence(
  peers: { id: string; name: string; connectionState: string }[],
  fresh: [string, Care][],
  fallback: string,
): Presence[] {
  const map = new Map<string, Presence>();
  for (const peer of peers) {
    const mode =
      peer.connectionState === "connected"
        ? "direct"
        : peer.connectionState === "failed"
          ? "failed"
          : "connecting";
    map.set(peer.id, { id: peer.id, name: peer.name || fallback, mode });
  }
  for (const [id, care] of fresh) {
    const existing = map.get(id);
    if (existing) {
      if (care.n) existing.name = care.n;
    } else {
      map.set(id, { id, name: care.n || fallback, mode: "nearby" });
    }
  }
  return [...map.values()];
}

function modeLabel(mode: Presence["mode"], t: { nearby: string; direct: string; connecting: string; failed: string }) {
  if (mode === "direct") return t.direct;
  if (mode === "nearby") return t.nearby;
  if (mode === "failed") return t.failed;
  return t.connecting;
}

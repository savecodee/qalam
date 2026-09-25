import * as Y from "yjs";

export type DeltaOp = {
  retain?: number;
  insert?: string | object;
  delete?: number;
};

export type Wire =
  | { t: "hello"; from: string }
  | { t: "u"; from: string; u: string }
  | { t: "c"; from: string; id: string; i: number; n: number; u: string }
  | { t: "a"; from: string; field: "title" | "body"; i: number; a: number; n: string };

const CHUNK = 8000;

export function peerClass(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return `qalam-peer-${h % 4}`;
}

export function initial(name: string): string {
  const ch = Array.from(name.trim())[0];
  return ch ?? "·";
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function packUpdate(bytes: Uint8Array): string {
  let s = "";
  const step = 0x2000;
  for (let i = 0; i < bytes.length; i += step) {
    s += String.fromCharCode(...bytes.subarray(i, Math.min(i + step, bytes.length)));
  }
  return btoa(s);
}

export function unpackUpdate(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function mapIndex(index: number, delta: DeltaOp[]): number {
  let oldPos = 0;
  let newPos = 0;
  for (const op of delta) {
    if (typeof op.retain === "number") {
      if (index < oldPos + op.retain) return newPos + (index - oldPos);
      oldPos += op.retain;
      newPos += op.retain;
    } else if (op.insert !== undefined) {
      const len = typeof op.insert === "string" ? op.insert.length : 1;
      newPos += len;
    } else if (typeof op.delete === "number") {
      if (index < oldPos + op.delete) return newPos;
      oldPos += op.delete;
    }
  }
  return newPos + (index - oldPos);
}

export function applyLocalDiff(ytext: Y.Text, prev: string, next: string) {
  if (prev === next) return;
  let start = 0;
  const a = prev.length;
  const b = next.length;
  while (start < a && start < b && prev.charCodeAt(start) === next.charCodeAt(start)) start += 1;
  let endA = a;
  let endB = b;
  while (endA > start && endB > start && prev.charCodeAt(endA - 1) === next.charCodeAt(endB - 1)) {
    endA -= 1;
    endB -= 1;
  }
  const doc = ytext.doc;
  if (!doc) return;
  doc.transact(() => {
    if (endA > start) ytext.delete(start, endA - start);
    if (endB > start) ytext.insert(start, next.slice(start, endB));
  }, "local");
}

export function emitBytes(bytes: Uint8Array, publish: (msg: Wire) => void, from: string) {
  if (bytes.byteLength === 0) return;
  const b64 = packUpdate(bytes);
  if (b64.length <= CHUNK) {
    publish({ t: "u", from, u: b64 });
    return;
  }
  const id = `${from}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const n = Math.ceil(b64.length / CHUNK);
  for (let i = 0; i < n; i += 1) {
    publish({ t: "c", from, id, i, n, u: b64.slice(i * CHUNK, (i + 1) * CHUNK) });
  }
}

export function newCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += alphabet[b % alphabet.length]!;
  return s;
}

const MIRROR_PROPS = [
  "direction",
  "boxSizing",
  "width",
  "overflowX",
  "overflowY",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "fontStyle",
  "fontVariant",
  "fontWeight",
  "fontStretch",
  "fontSize",
  "lineHeight",
  "fontFamily",
  "textAlign",
  "textTransform",
  "textIndent",
  "letterSpacing",
  "wordSpacing",
  "tabSize",
] as const;

export function measureCaret(
  el: HTMLInputElement | HTMLTextAreaElement,
  index: number,
): { top: number; left: number; height: number } {
  const computed = getComputedStyle(el);
  const div = document.createElement("div");
  const style = div.style;
  style.position = "absolute";
  style.visibility = "hidden";
  style.whiteSpace = el.tagName === "TEXTAREA" ? "pre-wrap" : "pre";
  style.wordWrap = "break-word";
  style.overflowWrap = "anywhere";
  for (const prop of MIRROR_PROPS) {
    style.setProperty(prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`), computed[prop]);
  }
  style.width = `${el.clientWidth}px`;
  const at = Math.max(0, Math.min(index, el.value.length));
  div.textContent = el.value.slice(0, at);
  const span = document.createElement("span");
  span.textContent = "\u200b";
  div.appendChild(span);
  document.body.appendChild(div);
  const borderTop = parseFloat(computed.borderTopWidth) || 0;
  const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
  let height = parseFloat(computed.lineHeight);
  if (!Number.isFinite(height)) height = (parseFloat(computed.fontSize) || 16) * 1.6;
  const top = span.offsetTop + borderTop - el.scrollTop;
  const left = span.offsetLeft + borderLeft - el.scrollLeft;
  document.body.removeChild(div);
  return { top, left, height };
}

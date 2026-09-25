import { useLayoutEffect, useRef, type MutableRefObject } from "react";
import type * as Y from "yjs";
import { applyLocalDiff, mapIndex, type DeltaOp } from "@/lib/collab/text";

type Props = {
  ytext: Y.Text;
  multiline: boolean;
  placeholder: string;
  className: string;
  testId: string;
  inputRef: MutableRefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  onActivity: (start: number, end: number) => void;
};

function grow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export function BoundField({ ytext, multiline, placeholder, className, testId, inputRef, onActivity }: Props) {
  const snap = useRef("");
  const sel = useRef({ start: 0, end: 0 });
  const applying = useRef(false);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const commit = () => {
      if (!el || applying.current) return;
      const raw = multiline ? el.value : el.value.replace(/\r?\n/g, " ");
      applyLocalDiff(ytext, snap.current, raw);
      snap.current = ytext.toString();
      if (el.value !== snap.current) {
        const at = el.selectionStart ?? snap.current.length;
        applying.current = true;
        el.value = snap.current;
        const next = Math.min(at, snap.current.length);
        el.setSelectionRange(next, next);
        applying.current = false;
      }
      if (el instanceof HTMLTextAreaElement) grow(el);
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? start;
      sel.current = { start, end };
      onActivity(start, end);
    };

    applying.current = true;
    el.value = ytext.toString();
    snap.current = el.value;
    if (el instanceof HTMLTextAreaElement) grow(el);
    applying.current = false;

    const onObs = (event: { delta: DeltaOp[] }, tr: Y.Transaction) => {
      if (tr.origin === "local") {
        snap.current = ytext.toString();
        return;
      }
      const start = mapIndex(sel.current.start, event.delta);
      const end = mapIndex(sel.current.end, event.delta);
      applying.current = true;
      el.value = ytext.toString();
      snap.current = el.value;
      const a = Math.max(0, Math.min(start, el.value.length));
      const b = Math.max(0, Math.min(end, el.value.length));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      if (document.activeElement === el) el.setSelectionRange(lo, hi);
      sel.current = { start: lo, end: hi };
      if (el instanceof HTMLTextAreaElement) grow(el);
      applying.current = false;
    };

    ytext.observe(onObs);
    const onSelect = () => {
      sel.current = { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 };
      onActivity(sel.current.start, sel.current.end);
    };
    el.addEventListener("input", commit);
    el.addEventListener("select", onSelect);
    el.addEventListener("keyup", onSelect);
    el.addEventListener("click", onSelect);
    return () => {
      ytext.unobserve(onObs);
      el.removeEventListener("input", commit);
      el.removeEventListener("select", onSelect);
      el.removeEventListener("keyup", onSelect);
      el.removeEventListener("click", onSelect);
    };
  }, [ytext, multiline, inputRef, onActivity]);

  if (multiline) {
    return (
      <textarea
        ref={(node) => {
          inputRef.current = node;
        }}
        className={className}
        placeholder={placeholder}
        dir="auto"
        spellCheck
        data-testid={testId}
        aria-label={placeholder}
      />
    );
  }

  return (
    <input
      ref={(node) => {
        inputRef.current = node;
      }}
      className={className}
      placeholder={placeholder}
      dir="auto"
      maxLength={180}
      data-testid={testId}
      aria-label={placeholder}
    />
  );
}

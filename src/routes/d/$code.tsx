import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, Copy, Download, PenLine } from "lucide-react";
import { useLocale } from "@/lib/collab/locale";
import { Seat } from "@/components/qalam/seat";

export const Route = createFileRoute("/d/$code")({
  component: DocumentPage,
  head: () => ({
    meta: [{ title: "Qalam" }],
  }),
});

function pagePlain(): string {
  const title = document.querySelector<HTMLInputElement>('[data-testid="title-primary"]')?.value.trim() ?? "";
  const body = document.querySelector<HTMLTextAreaElement>('[data-testid="body-primary"]')?.value ?? "";
  if (title && body) return `${title}\n\n${body}`;
  return title || body;
}

function fileName(title: string, code: string): string {
  const base = (title.trim() || code).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "").slice(0, 60);
  return `${base || code}.txt`;
}

function DocumentPage() {
  const { code } = Route.useParams();
  const clean = code.trim().toLowerCase();
  const ok = /^[a-z0-9_-]{2,32}$/.test(clean);
  const navigate = useNavigate();
  const { t, lang, toggle } = useLocale();
  const [split, setSplit] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const [copied, setCopied] = useState<"link" | "text" | null>(null);
  const [copyNote, setCopyNote] = useState("");
  const [link, setLink] = useState("");

  useEffect(() => {
    if (ok && clean !== code) {
      void navigate({ to: "/d/$code", params: { code: clean }, replace: true });
    }
  }, [ok, clean, code, navigate]);

  useEffect(() => {
    setLink(window.location.href);
  }, [clean]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty("--kb", `${Math.round(inset)}px`);
    };
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    sync();
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      document.documentElement.style.removeProperty("--kb");
    };
  }, []);

  useEffect(() => {
    const narrow = () => window.matchMedia("(max-width: 767px)").matches;
    const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onFocusIn = (event: FocusEvent) => {
      if (!narrow()) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches(".qalam-title, .qalam-body")) return;
      window.setTimeout(() => {
        target.scrollIntoView({ block: "center", behavior: reduce() ? "auto" : "smooth" });
      }, 60);
    };
    const onInput = (event: Event) => {
      if (!narrow()) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches(".qalam-title, .qalam-body")) return;
      setFocus(true);
      setShareOpen(false);
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("input", onInput);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("input", onInput);
    };
  }, []);

  useEffect(() => {
    const open = () => {
      setFocus(false);
      setShareOpen(true);
      window.setTimeout(() => {
        document.querySelector(".qalam-share")?.scrollIntoView({ block: "nearest" });
      }, 40);
    };
    window.addEventListener("qalam-share", open);
    return () => window.removeEventListener("qalam-share", open);
  }, []);

  if (!ok) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-start justify-center gap-4 px-6">
        <h1 className="font-display text-3xl font-medium">{t.badRoom}</h1>
        <Link to="/" className="qalam-btn">
          {t.home}
        </Link>
      </main>
    );
  }

  if (clean !== code) return <main className="min-h-dvh" />;

  const waText = lang === "ar" ? `اكتب معايا على نفس الصفحة:\n${link}` : `Write with me on the same page:\n${link}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(waText)}`;

  async function copyValue(value: string, kind: "link" | "text") {
    try {
      await navigator.clipboard.writeText(value);
      setCopyNote("");
      setCopied(kind);
      window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 1600);
    } catch {
      setCopyNote(t.copyFailed);
    }
  }

  function download() {
    const title = document.querySelector<HTMLInputElement>('[data-testid="title-primary"]')?.value ?? "";
    const text = pagePlain();
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName(title, clean);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <main
      data-share={shareOpen ? "open" : "closed"}
      className={`qalam-doc mx-auto w-full min-w-0 max-w-6xl overflow-x-clip px-4 sm:px-6 ${focus ? "qalam-focus" : ""}`}
    >
      {focus ? (
        <div className="qalam-tools-bar">
          <button type="button" className="qalam-btn qalam-btn-ghost" data-testid="exit-write" onClick={() => setFocus(false)}>
            {t.tools}
          </button>
        </div>
      ) : (
        <>
          <div className="qalam-toolbar">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Link to="/" className="qalam-btn qalam-btn-ghost" aria-label={t.back}>
                <ArrowLeft className="qalam-back-icon size-4" />
                <span className="hidden sm:inline">{t.back}</span>
              </Link>
              <span className="qalam-code" dir="ltr">
                {clean}
              </span>
              <button type="button" className="qalam-btn qalam-btn-ghost ms-auto" onClick={toggle}>
                {t.langOther}
              </button>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                className="qalam-btn"
                data-testid="share-toggle"
                aria-expanded={shareOpen}
                onClick={() => setShareOpen((open) => !open)}
              >
                {t.share}
              </button>
              <button
                type="button"
                className="qalam-btn qalam-btn-ghost"
                data-testid="write-mode"
                aria-pressed={focus}
                onClick={() => {
                  setShareOpen(false);
                  setFocus(true);
                }}
              >
                <PenLine className="size-4" />
                {t.write}
              </button>
              <button
                type="button"
                className="qalam-btn qalam-btn-ghost"
                data-testid="second-seat"
                aria-pressed={split}
                onClick={() => setSplit((value) => !value)}
              >
                {split ? t.secondClose : t.second}
              </button>
            </div>
          </div>
          {shareOpen ? (
            <section className="qalam-share" aria-label={t.share}>
              <p className="text-sm font-medium text-muted">{t.codePh}</p>
              <p className="qalam-share-code" dir="ltr">
                {clean}
              </p>
              <p className="mt-2 max-w-prose text-sm leading-normal text-muted">{t.shareLead}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="qalam-btn" href={wa} target="_blank" rel="noopener noreferrer" data-testid="share-whatsapp">
                  {t.whatsapp}
                </a>
                <button
                  type="button"
                  className="qalam-btn qalam-btn-ghost"
                  data-testid="copy-link"
                  onClick={() => void copyValue(link, "link")}
                >
                  {copied === "link" ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied === "link" ? t.copied : t.copyLink}
                </button>
                <button
                  type="button"
                  className="qalam-btn qalam-btn-ghost"
                  data-testid="copy-text"
                  onClick={() => void copyValue(pagePlain(), "text")}
                >
                  {copied === "text" ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied === "text" ? t.textCopied : t.copyText}
                </button>
                <button type="button" className="qalam-btn qalam-btn-ghost" data-testid="download-text" onClick={download}>
                  <Download className="size-4" />
                  {t.download}
                </button>
              </div>
              {copyNote ? <p className="mt-2 text-sm text-brass">{copyNote}</p> : null}
            </section>
          ) : null}
          {split ? <p className="mb-4 max-w-2xl text-sm text-muted">{t.secondHint}</p> : null}
        </>
      )}
      <div className={split ? "grid min-w-0 items-start gap-4 lg:grid-cols-2" : "grid min-w-0 gap-4"}>
        <Seat code={clean} />
        {split ? <Seat key="guest" code={clean} guest /> : null}
      </div>
    </main>
  );
}

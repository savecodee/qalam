import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useLocale } from "@/lib/collab/locale";
import { newCode } from "@/lib/collab/text";
import { forgetPage, loadName, loadRecent, saveName, touchRecent, type RecentPage } from "@/lib/collab/storage";

function ago(at: number, lang: "ar" | "en"): string {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 1) return lang === "ar" ? "الآن" : "Just now";
  if (minutes < 60) return lang === "ar" ? `منذ ${minutes} د` : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return lang === "ar" ? `منذ ${hours} س` : `${hours}h ago`;
  const days = Math.round(hours / 24);
  return lang === "ar" ? `منذ ${days} ي` : `${days}d ago`;
}

export function Lobby() {
  const { t, lang, toggle } = useLocale();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<RecentPage[]>([]);
  const [ready, setReady] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);

  useEffect(() => {
    setName(loadName());
    setRecent(loadRecent());
    setReady(true);
  }, []);

  const go = (next: string) => {
    const writer = name.trim();
    saveName(writer);
    touchRecent(next);
    void navigate({ to: "/d/$code", params: { code: next } });
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:items-end lg:gap-16 lg:py-16">
      <header>
        <div className="mb-8 flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-medium text-brass">
            <span className="qalam-mark" aria-hidden />
            {t.kicker}
          </p>
          <button type="button" className="qalam-btn qalam-btn-ghost" onClick={toggle}>
            {t.langOther}
          </button>
        </div>
        <p className="mb-3 text-sm font-medium text-muted">
          {t.app}
          <span className="px-2 text-line" aria-hidden>
            /
          </span>
          <span dir="ltr">{t.latin}</span>
        </p>
        <h1 className="font-display text-5xl leading-tight font-medium md:text-6xl">
          {t.line1}
          <br />
          {t.line2}
        </h1>
        <p className="mt-5 max-w-md text-lg leading-normal text-muted">{t.lede}</p>
      </header>

      <div className="qalam-sheet">
        <label className="mb-4 block">
          <span className="mb-2 block text-sm font-medium">{t.nameLabel}</span>
          <input
            className="qalam-input"
            value={name}
            placeholder={t.namePh}
            maxLength={40}
            dir="auto"
            data-testid="writer-name"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            go(newCode());
          }}
        >
          <button type="submit" className="qalam-btn w-full" data-testid="start-page">
            {t.start}
          </button>
        </form>
        <p className="my-4 text-center text-sm text-muted">{t.or}</p>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = code.trim().toLowerCase();
            if (!/^[a-z0-9_-]{2,32}$/.test(next)) {
              setError(t.badCode);
              return;
            }
            setError("");
            go(next);
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">{t.codePh}</span>
            <input
              className="qalam-input"
              value={code}
              placeholder={t.codePh}
              dir="ltr"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-testid="join-code"
              onChange={(event) => {
                setCode(event.target.value);
                setError("");
              }}
            />
          </label>
          <button type="submit" className="qalam-btn qalam-btn-ghost shrink-0" data-testid="join-page">
            {t.join}
          </button>
        </form>
        {error ? <p className="mt-2 text-sm text-brass">{error}</p> : null}

        <div className="mt-8">
          <h2 className="mb-2 text-sm font-medium">{t.recent}</h2>
          {!ready || recent.length === 0 ? (
            <p className="text-sm text-muted">{t.recentEmpty}</p>
          ) : (
            <ul className="flex flex-col">
              {recent.map((page) => (
                <li key={page.code} className="qalam-recent-row">
                  {armed === page.code ? (
                    <div className="qalam-recent-confirm">
                      <p className="min-w-0 flex-1 text-sm">{t.removeAsk}</p>
                      <button
                        type="button"
                        className="qalam-btn"
                        data-testid="confirm-remove"
                        onClick={() => {
                          forgetPage(page.code);
                          setRecent(loadRecent());
                          setArmed(null);
                        }}
                      >
                        {t.removeYes}
                      </button>
                      <button type="button" className="qalam-btn qalam-btn-ghost" onClick={() => setArmed(null)}>
                        {t.removeNo}
                      </button>
                    </div>
                  ) : (
                    <>
                      <button type="button" className="qalam-recent" onClick={() => go(page.code)}>
                        <span className="min-w-0 truncate font-medium">{page.title || page.code}</span>
                        <span className="flex shrink-0 items-center gap-3 text-sm text-muted">
                          <span dir="ltr">{page.code}</span>
                          <span>{ago(page.at, lang)}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="qalam-icon-btn"
                        aria-label={`${t.remove} ${page.title || page.code}`}
                        data-testid="remove-page"
                        onClick={() => setArmed(page.code)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

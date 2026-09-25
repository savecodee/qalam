import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { copy, type Lang } from "./copy";

type Pack = (typeof copy)[Lang];

type Ctx = {
  lang: Lang;
  t: Pack;
  toggle: () => void;
};

const LocaleContext = createContext<Ctx | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("ar");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("qalam-lang");
    if (saved === "en" || saved === "ar") setLang(saved);
    setHydrated(true);
  }, []);

  useEffect(() => {
    const pack = copy[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = pack.dir;
    if (hydrated) localStorage.setItem("qalam-lang", lang);
  }, [lang, hydrated]);

  const value: Ctx = {
    lang,
    t: copy[lang],
    toggle: () => setLang((current) => (current === "ar" ? "en" : "ar")),
  };

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Ctx {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale outside provider");
  return ctx;
}

export type RecentPage = { code: string; title: string; at: number };

const NAME = "qalam-name";
const RECENT = "qalam-recent";
const docKey = (code: string) => `qalam-doc:${code}`;

export function loadName(): string {
  try {
    return localStorage.getItem(NAME) ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME, name.slice(0, 40));
  } catch {
    /* private mode */
  }
}

export function loadRecent(): RecentPage[] {
  try {
    const raw = localStorage.getItem(RECENT);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (row): row is RecentPage =>
        !!row &&
        typeof row === "object" &&
        typeof (row as RecentPage).code === "string" &&
        typeof (row as RecentPage).title === "string" &&
        typeof (row as RecentPage).at === "number",
    );
  } catch {
    return [];
  }
}

export function touchRecent(code: string, title?: string) {
  const prev = loadRecent();
  const old = prev.find((row) => row.code === code);
  const next: RecentPage = {
    code,
    title: title !== undefined ? title : (old?.title ?? ""),
    at: Date.now(),
  };
  const list = [next, ...prev.filter((row) => row.code !== code)].slice(0, 8);
  try {
    localStorage.setItem(RECENT, JSON.stringify(list));
  } catch {
    /* quota */
  }
}

export function forgetPage(code: string) {
  const list = loadRecent().filter((row) => row.code !== code);
  try {
    localStorage.setItem(RECENT, JSON.stringify(list));
    localStorage.removeItem(docKey(code));
  } catch {
    /* private mode */
  }
}

export function loadDoc(code: string): string | null {
  try {
    return localStorage.getItem(docKey(code));
  } catch {
    return null;
  }
}

export function saveDoc(code: string, b64: string) {
  try {
    localStorage.setItem(docKey(code), b64);
  } catch {
    /* quota */
  }
}

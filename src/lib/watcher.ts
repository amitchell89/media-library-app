/**
 * Household identity, no accounts: the site assumes Aaron unless this device
 * has been claimed. Opening any page with ?u=georgia claims the device for
 * Georgia (share that link once and her phone stays hers), and the chip in
 * the nav can flip it manually.
 */
export const WATCHERS = ["Aaron", "Georgia"] as const;
export type Watcher = (typeof WATCHERS)[number];

const KEY = "watcher";

function normalize(value: string | null): Watcher | null {
  if (!value) return null;
  const match = WATCHERS.find((w) => w.toLowerCase() === value.toLowerCase());
  return match || null;
}

export function currentWatcher(): Watcher {
  if (typeof window === "undefined") return "Aaron";
  try {
    const fromUrl = normalize(new URLSearchParams(window.location.search).get("u"));
    if (fromUrl) {
      localStorage.setItem(KEY, fromUrl);
      return fromUrl;
    }
    return normalize(localStorage.getItem(KEY)) || "Aaron";
  } catch {
    return "Aaron";
  }
}

export function setWatcher(watcher: Watcher) {
  try {
    localStorage.setItem(KEY, watcher);
  } catch {
    // storage unavailable — the chip just won't stick
  }
}

import { accountKey } from "./account-storage";

const marker = "cv-spruce-private-tab";
export const privateMode = window.sessionStorage.getItem(marker) === "1";

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: i => Array.from(map.keys())[i] ?? null,
    clear: () => map.clear(),
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
  };
}

export const localStorage = privateMode ? memory() : window.localStorage;
export const sessionStorage = privateMode ? memory() : window.sessionStorage;

export function switchPrivacy() {
  if (privateMode) window.sessionStorage.removeItem(marker);
  else window.sessionStorage.setItem(marker, "1");
  window.location.replace(import.meta.env.BASE_URL);
}

const credentials = /^(?:(?:save-)?(?:gemini|openai|claude)-key(?:-expires)?|cv-spruce-(?:adzuna-app-(?:id|key)|reed-api-key))$/;
const workspace = /^(?:saved-cvs|save-cv-pref|saved-job-spec|remember-job-spec|cv-spruce-(?:(?:career-profile|applications|watchers|discovered-jobs)-v1|last-active-at|profile-pending|pending-app-[a-zA-Z0-9_-]+))$/;
const guestDraft = /^cv-spruce-(?:batch-|form-)/;

export function inventory(userId?: string, keysOnly = false) {
  const prefix = accountKey("", userId);
  const items: { storage: Storage; key: string }[] = [];
  for (const storage of [localStorage, sessionStorage]) {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      const name = key.startsWith(prefix) ? key.slice(prefix.length) : "";
      const draft = userId
        ? ["cv-spruce-draft-", "cv-spruce-draft-sync-"].some(p => key.startsWith(p + userId + "-cv-spruce-"))
        : guestDraft.test(key);
      if (credentials.test(name) || (!keysOnly && (workspace.test(name) || draft))) items.push({ storage, key });
    }
  }
  return items;
}

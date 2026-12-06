import { useEffect, useState } from "react";

/** Device-only drafts. Never include API keys in the value. */
export function useLocalDraft<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>, string] {
  const [value, setValue] = useState<T>(() => {
    try { const stored = localStorage.getItem(key); return stored ? JSON.parse(stored) as T : initial; }
    catch { return initial; }
  });
  const [error, setError] = useState("");
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); setError(""); }
    catch { setError("Could not save this draft on this device. Copy your work before leaving."); }
  }, [key, value]);
  return [value, setValue, error];
}

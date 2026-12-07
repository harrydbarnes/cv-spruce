import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

const supported = /^(cv-spruce-batch-(jobs|groups|results|saved)-v1|cv-spruce-form-(questions|instructions|tone|answers)-[a-zA-Z0-9_-]+)$/;
interface SyncBase { revision: string; value: string }

/** Save immediately on this device. Authenticated drafts sync with conflict detection. */
export function useLocalDraft<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>, string] {
  const { user } = useAuth();
  const initialRaw = useRef<string | null>(null);
  const [value, setValue] = useState<T>(() => {
    try { initialRaw.current = localStorage.getItem(key); return initialRaw.current ? JSON.parse(initialRaw.current) as T : initial; }
    catch { return initial; }
  });
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [syncTick, setSyncTick] = useState(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const base = useRef<SyncBase | null>(null);
  const current = useRef(value);
  current.current = value;
  const currentUser = user?.id;
  const owner = useRef(currentUser);
  owner.current = currentUser;
  const baseKey = `cv-spruce-draft-sync-${currentUser}-${key}`;

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { setError("Could not save this draft on this device. Copy your work before leaving."); }
  }, [key, value]);

  useEffect(() => {
    if (!currentUser || !supabase || !supported.test(key)) { setReady(false); return; }
    let active = true;
    setReady(false); setConflict(false);
    try { base.current = JSON.parse(localStorage.getItem(baseKey) || "null") as SyncBase | null; }
    catch { base.current = null; }
    const startValue = JSON.stringify(current.current);
    const hadLocal = initialRaw.current !== null;
    void supabase.from("workspace_drafts").select("content, revision").eq("user_id", currentUser).eq("draft_key", key).maybeSingle().then(({ data, error: readError }) => {
      if (!active) return;
      if (readError) { setError("Draft cloud sync is unavailable. Work remains on this device. Check account setup and retry by reopening this page."); return; }
      const local = JSON.stringify(current.current);
      if (data) {
        const remote = JSON.stringify(data.content);
        const baseline = base.current;
        const localChanged = baseline ? local !== baseline.value : hadLocal;
        const remoteChanged = baseline ? data.revision !== baseline.revision : true;
        if (remote !== local && localChanged && remoteChanged) {
          setConflict(true); setError("This draft differs from the cloud copy. Your local draft is safe; export a backup before resolving the conflict."); return;
        }
        if (remote !== local && !localChanged && local === startValue) setValue(data.content as T);
        base.current = { revision: data.revision as string, value: remote };
        try { localStorage.setItem(baseKey, JSON.stringify(base.current)); } catch { setError("Could not store sync metadata on this device."); return; }
      } else if (base.current) {
        setConflict(true); setError("The cloud copy is missing. Your local draft is safe; export a backup before resolving the conflict."); return;
      }
      setError(""); setReady(true);
    }).catch(() => { if (active) setError("Draft cloud sync is unavailable. Work remains on this device."); });
    return () => { active = false; };
  }, [currentUser, key, baseKey]);

  useEffect(() => {
    if (!currentUser || !supabase || !ready || conflict || inFlight.current || !supported.test(key)) return;
    const serialized = JSON.stringify(value);
    if (base.current?.value === serialized) return;
    const timer = window.setTimeout(async () => {
      if (!supabase) return;
      inFlight.current = true;
      const old = base.current;
      const revision = crypto.randomUUID();
      try {
        const query = old
          ? supabase.from("workspace_drafts").update({ content: value, revision, updated_at: new Date().toISOString() }).eq("user_id", currentUser).eq("draft_key", key).eq("revision", old.revision).select("revision").maybeSingle()
          : supabase.from("workspace_drafts").insert({ user_id: currentUser, draft_key: key, content: value, revision }).select("revision").maybeSingle();
        const { data, error: writeError } = await query;
        if (owner.current !== currentUser) return;
        if (writeError || !data) {
          if (mounted.current) { setConflict(true); setError("Draft could not sync or changed on another device. Your local copy is safe; export a backup before resolving it."); } return;
        }
        base.current = { revision, value: serialized };
        localStorage.setItem(baseKey, JSON.stringify(base.current));
        if (mounted.current) setError("");
      } catch { if (mounted.current && owner.current === currentUser) { setConflict(true); setError("Draft could not sync. Work remains on this device; reopen the page to retry."); } }
      finally { inFlight.current = false; if (mounted.current) setSyncTick(t => t + 1); }
    }, 1000);
    return () => { window.clearTimeout(timer); };
  }, [value, currentUser, key, baseKey, ready, conflict, syncTick]);
  return [value, setValue, error];
}

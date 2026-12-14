import { localStorage } from "@/lib/workspace-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

const SUPPORTED_DRAFT_KEY =
  /^(cv-spruce-batch-(workspace|jobs|groups|results|saved)-v1|cv-spruce-form-(draft|questions|instructions|tone|answers)-[a-zA-Z0-9_-]+)$/;

interface SyncBase {
  revision: string;
  value: string;
}

interface DraftState<T> {
  storageKey: string;
  value: T;
  dirty: boolean;
  hasStored: boolean;
}

interface DraftConflict<T> {
  cloudContent: T | null;
  cloudRevision: string | null;
}

export interface DraftSyncControls<T> {
  conflict: boolean;
  hasCloudCopy: boolean;
  cloudValue: T | null;
  keepLocal: () => Promise<void>;
  useCloud: () => void;
  retrySync: () => void;
}

export interface UseLocalDraftOptions<T> {
  readLegacyGuest?: () => T | null;
}

function getStorageKey(key: string, userId?: string): string {
  return userId ? `cv-spruce-draft-${userId}-${key}` : key;
}

function getBaseKey(key: string, userId?: string): string {
  return userId ? `cv-spruce-draft-sync-${userId}-${key}` : "";
}

function readSyncBase(baseKey: string): SyncBase | null {
  if (!baseKey) return null;
  try {
    const raw = localStorage.getItem(baseKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SyncBase>;
    if (typeof parsed.revision === "string" && typeof parsed.value === "string") {
      return { revision: parsed.revision, value: parsed.value };
    }
    return null;
  } catch {
    return null;
  }
}

function writeSyncBase(baseKey: string, next: SyncBase): boolean {
  if (!baseKey) return true;
  try {
    localStorage.setItem(baseKey, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

function loadDraftState<T>(
  storageKey: string,
  initial: T,
  isGuest: boolean,
  readLegacyGuest?: () => T | null
): DraftState<T> {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored !== null) {
      return { storageKey, value: JSON.parse(stored) as T, dirty: false, hasStored: true };
    }
    if (isGuest && readLegacyGuest) {
      const legacy = readLegacyGuest();
      if (legacy !== null) {
        return { storageKey, value: legacy, dirty: true, hasStored: true };
      }
    }
  } catch {
    // Fall back to initial value if localStorage or JSON parsing fails.
  }
  return { storageKey, value: initial, dirty: false, hasStored: false };
}

function isUniqueViolation(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "23505" || /duplicate key|unique constraint/i.test(err.message ?? "");
}

/** Save immediately on this device. Authenticated drafts are account-isolated and sync with conflict resolution. */
export function useLocalDraft<T>(
  key: string,
  initial: T,
  options?: UseLocalDraftOptions<T>
): [T, React.Dispatch<React.SetStateAction<T>>, string, DraftSyncControls<T>] {
  const { user } = useAuth();
  const currentUser = user?.id;
  const storageKey = getStorageKey(key, currentUser);
  const baseKey = getBaseKey(key, currentUser);

  const initialRef = useRef(initial);
  initialRef.current = initial;
  const readLegacyRef = useRef(options?.readLegacyGuest);
  readLegacyRef.current = options?.readLegacyGuest;

  const [state, setState] = useState<DraftState<T>>(() =>
    loadDraftState(storageKey, initial, !currentUser, options?.readLegacyGuest)
  );
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [conflict, setConflict] = useState<DraftConflict<T> | null>(null);
  const [syncTick, setSyncTick] = useState(0);
  const [hydrateTick, setHydrateTick] = useState(0);

  const inFlight = useRef(false);
  const mounted = useRef(true);
  const base = useRef<SyncBase | null>(null);
  const editEpochRef = useRef(0);
  const activeContextRef = useRef("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Derive active state synchronously when storageKey changes (route key or signed-in account switched).
  let activeState = state;
  if (state.storageKey !== storageKey) {
    activeState = loadDraftState(storageKey, initial, !currentUser, options?.readLegacyGuest);
  }

  const latestValueRef = useRef<T>(activeState.value);
  const latestHasStoredRef = useRef<boolean>(activeState.hasStored);
  if (state.storageKey !== storageKey) {
    latestValueRef.current = activeState.value;
    latestHasStoredRef.current = activeState.hasStored;
  }

  useEffect(() => {
    if (state.storageKey !== storageKey) {
      const next = loadDraftState(storageKey, initialRef.current, !currentUser, readLegacyRef.current);
      latestValueRef.current = next.value;
      latestHasStoredRef.current = next.hasStored;
      base.current = null;
      inFlight.current = false;
      setState(next);
      setConflict(null);
      setError("");
      setReady(false);
    }
  }, [state.storageKey, storageKey, currentUser]);

  // Persist to localStorage only when the draft has been edited or already existed in storage.
  useEffect(() => {
    if (state.storageKey !== storageKey || !state.dirty) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state.value));
      if (!currentUser) setError("");
    } catch {
      setError("Could not save this draft on this device. Copy your work before leaving.");
    }
  }, [storageKey, state, currentUser]);

  // Reconcile local draft with Supabase when signed in.
  useEffect(() => {
    const contextId = `${currentUser ?? "guest"}:${storageKey}`;
    activeContextRef.current = contextId;

    if (!currentUser || !supabase || !SUPPORTED_DRAFT_KEY.test(key)) {
      setReady(false);
      setConflict(null);
      base.current = null;
      if (!currentUser) setError("");
      return;
    }

    let active = true;
    setReady(false);
    setConflict(null);
    base.current = readSyncBase(baseKey);

    const startEditEpoch = editEpochRef.current;
    const startValue = JSON.stringify(latestValueRef.current);
    let startHasStored = latestHasStoredRef.current;
    try {
      startHasStored = startHasStored || localStorage.getItem(storageKey) !== null;
    } catch {
      // Ignore storage read errors.
    }

    void Promise.resolve(
      supabase
        .from("workspace_drafts")
        .select("content, revision")
        .eq("user_id", currentUser)
        .eq("draft_key", key)
        .maybeSingle()
    )
      .then(({ data, error: readError }) => {
        if (!active || activeContextRef.current !== contextId) return;
        if (readError) {
          setError(
            "Draft cloud sync is unavailable. Work remains on this device. Check account setup or retry."
          );
          return;
        }

        const localValue = latestValueRef.current;
        const local = JSON.stringify(localValue);
        const editedDuringFetch = editEpochRef.current !== startEditEpoch || local !== startValue;
        const baseline = base.current;
        const localChanged = baseline
          ? local !== baseline.value || editedDuringFetch
          : startHasStored || editedDuringFetch;

        if (data) {
          const remote = JSON.stringify(data.content);
          const remoteChanged = baseline ? data.revision !== baseline.revision : true;

          if (remote !== local && localChanged && remoteChanged) {
            setConflict({
              cloudContent: data.content as T,
              cloudRevision: data.revision as string,
            });
            setError(
              "This draft differs from the cloud copy. Your local draft is safe; choose which copy to keep or export a backup."
            );
            return;
          }

          if (remote !== local && !localChanged) {
            const hydrated = data.content as T;
            latestValueRef.current = hydrated;
            latestHasStoredRef.current = true;
            setState({ storageKey, value: hydrated, dirty: false, hasStored: true });
            try {
              localStorage.setItem(storageKey, remote);
            } catch {
              setError("Could not store cloud draft on this device.");
              return;
            }
          }

          const nextBase: SyncBase = { revision: data.revision as string, value: remote };
          base.current = nextBase;
          if (!writeSyncBase(baseKey, nextBase)) {
            setError("Could not store sync metadata on this device.");
            return;
          }
        } else if (baseline) {
          setConflict({ cloudContent: null, cloudRevision: null });
          setError(
            "The cloud copy is missing. Your local draft is safe; you can keep this draft or export a backup."
          );
          return;
        }

        setConflict(null);
        setError("");
        setReady(true);
      })
      .catch(() => {
        if (active && activeContextRef.current === contextId) {
          setError("Draft cloud sync is unavailable. Work remains on this device.");
        }
      });

    return () => {
      active = false;
    };
  }, [currentUser, key, storageKey, baseKey, hydrateTick]);

  // Debounced cloud upload with optimistic revision checking.
  useEffect(() => {
    if (
      !currentUser ||
      !supabase ||
      !ready ||
      conflict ||
      inFlight.current ||
      !SUPPORTED_DRAFT_KEY.test(key) ||
      activeState.storageKey !== storageKey
    ) {
      return;
    }

    if (!activeState.dirty && !activeState.hasStored) return;
    const serialized = JSON.stringify(activeState.value);
    if (base.current?.value === serialized) return;

    const contextId = `${currentUser}:${storageKey}`;
    const valueToSync = activeState.value;

    const timer = window.setTimeout(async () => {
      if (!supabase || activeContextRef.current !== contextId) return;
      inFlight.current = true;
      const old = base.current;
      const revision = crypto.randomUUID();
      try {
        const query = old
          ? supabase
              .from("workspace_drafts")
              .update({ content: valueToSync, revision, updated_at: new Date().toISOString() })
              .eq("user_id", currentUser)
              .eq("draft_key", key)
              .eq("revision", old.revision)
              .select("revision")
              .maybeSingle()
          : supabase
              .from("workspace_drafts")
              .insert({ user_id: currentUser, draft_key: key, content: valueToSync, revision })
              .select("revision")
              .maybeSingle();

        const { data, error: writeError } = await query;
        if (activeContextRef.current !== contextId || !mounted.current) return;

        if (!writeError && data) {
          const nextBase: SyncBase = { revision, value: serialized };
          base.current = nextBase;
          writeSyncBase(baseKey, nextBase);
          setError("");
          return;
        }

        const isConflict = (!writeError && !data) || (!old && isUniqueViolation(writeError));
        if (isConflict) {
          let cloudContent: T | null = null;
          let cloudRevision: string | null = null;
          try {
            const latest = await supabase
              .from("workspace_drafts")
              .select("content, revision")
              .eq("user_id", currentUser)
              .eq("draft_key", key)
              .maybeSingle();
            if (activeContextRef.current !== contextId || !mounted.current) return;
            if (!latest.error && latest.data) {
              cloudContent = latest.data.content as T;
              cloudRevision = latest.data.revision as string;
            }
          } catch {
            // Keep conflict even if fetching latest copy fails.
          }
          setConflict({ cloudContent, cloudRevision });
          setError(
            "This draft changed on another device. Choose whether to keep your local copy or load the cloud copy."
          );
          return;
        }

        setError("Could not sync draft right now. Your work remains saved on this device.");
      } catch {
        if (mounted.current && activeContextRef.current === contextId) {
          setError("Could not sync draft right now. Your work remains saved on this device.");
        }
      } finally {
        if (activeContextRef.current === contextId) {
          inFlight.current = false;
          if (mounted.current) setSyncTick((t) => t + 1);
        }
      }
    }, 1000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeState, currentUser, key, storageKey, baseKey, ready, conflict, syncTick]);

  const setValue: React.Dispatch<React.SetStateAction<T>> = useCallback(
    (action) => {
      editEpochRef.current += 1;
      setState((prev) => {
        const baseState =
          prev.storageKey === storageKey
            ? prev
            : loadDraftState(storageKey, initialRef.current, !currentUser, readLegacyRef.current);
        const nextValue =
          typeof action === "function"
            ? (action as (curr: T) => T)(baseState.value)
            : action;
        latestValueRef.current = nextValue;
        latestHasStoredRef.current = true;
        return {
          storageKey,
          value: nextValue,
          dirty: true,
          hasStored: true,
        };
      });
    },
    [storageKey, currentUser]
  );

  const keepLocal = useCallback(async () => {
    if (!currentUser || !supabase || !SUPPORTED_DRAFT_KEY.test(key)) return;
    const contextId = `${currentUser}:${storageKey}`;
    const valueToSync = latestValueRef.current;
    const serialized = JSON.stringify(valueToSync);
    const revision = crypto.randomUUID();
    const targetRevision = conflict?.cloudRevision ?? base.current?.revision ?? null;

    try {
      const query = targetRevision
        ? supabase
            .from("workspace_drafts")
            .update({ content: valueToSync, revision, updated_at: new Date().toISOString() })
            .eq("user_id", currentUser)
            .eq("draft_key", key)
            .eq("revision", targetRevision)
            .select("revision")
            .maybeSingle()
        : supabase
            .from("workspace_drafts")
            .insert({ user_id: currentUser, draft_key: key, content: valueToSync, revision })
            .select("revision")
            .maybeSingle();

      const { data, error: writeError } = await query;
      if (activeContextRef.current !== contextId || !mounted.current) return;

      if (!writeError && data) {
        try {
          localStorage.setItem(storageKey, serialized);
        } catch {
          // Non-fatal if storage quota is tight.
        }
        const nextBase: SyncBase = { revision, value: serialized };
        base.current = nextBase;
        writeSyncBase(baseKey, nextBase);
        latestHasStoredRef.current = true;
        setConflict(null);
        setError("");
        setReady(true);
        return;
      }

      const isConflict = (!writeError && !data) || (!targetRevision && isUniqueViolation(writeError));
      if (isConflict) {
        const latest = await supabase
          .from("workspace_drafts")
          .select("content, revision")
          .eq("user_id", currentUser)
          .eq("draft_key", key)
          .maybeSingle();
        if (activeContextRef.current !== contextId || !mounted.current) return;
        setConflict({
          cloudContent: (latest.data?.content as T) ?? null,
          cloudRevision: (latest.data?.revision as string) ?? null,
        });
        setError(
          "A newer cloud copy appeared while saving. Review and choose again, or export a backup."
        );
        return;
      }

      setError("Could not upload your local draft right now. Try again when back online.");
    } catch {
      if (mounted.current && activeContextRef.current === contextId) {
        setError("Could not upload your local draft right now. Try again when back online.");
      }
    }
  }, [currentUser, key, storageKey, baseKey, conflict]);

  const useCloud = useCallback(() => {
    if (!conflict || conflict.cloudContent === null || !conflict.cloudRevision) return;
    const remote = JSON.stringify(conflict.cloudContent);
    latestValueRef.current = conflict.cloudContent;
    latestHasStoredRef.current = true;
    setState({
      storageKey,
      value: conflict.cloudContent,
      dirty: false,
      hasStored: true,
    });
    try {
      localStorage.setItem(storageKey, remote);
    } catch {
      setError("Could not store cloud draft on this device.");
      return;
    }
    const nextBase: SyncBase = { revision: conflict.cloudRevision, value: remote };
    base.current = nextBase;
    writeSyncBase(baseKey, nextBase);
    setConflict(null);
    setError("");
    setReady(true);
  }, [conflict, storageKey, baseKey]);

  const retrySync = useCallback(() => {
    setError("");
    setHydrateTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!currentUser || !supabase || conflict || !SUPPORTED_DRAFT_KEY.test(key)) return;
    const refresh = () => {
      if (document.visibilityState === "visible") retrySync();
    };
    window.addEventListener("online", retrySync);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("online", retrySync);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [currentUser, conflict, key, retrySync]);

  const syncControls: DraftSyncControls<T> = {
    conflict: conflict !== null,
    hasCloudCopy: Boolean(conflict && conflict.cloudContent !== null && conflict.cloudRevision),
    cloudValue: conflict?.cloudContent ?? null,
    keepLocal,
    useCloud,
    retrySync,
  };

  return [activeState.value, setValue, error, syncControls];
}

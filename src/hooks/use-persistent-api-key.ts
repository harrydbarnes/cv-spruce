import { localStorage, sessionStorage } from "@/lib/workspace-storage";
import { useAuth } from "@/contexts/AuthContext";
import { accountKey } from "@/lib/account-storage";
import { useState, useEffect } from "react";
import { useDebounce } from "@/hooks/use-debounce";

export function usePersistentApiKey(keyPrefix: string = "gemini") {
  const { user } = useAuth();
  const saveKeyName = accountKey(`save-${keyPrefix}-key`, user?.id);
  const keyName = accountKey(`${keyPrefix}-key`, user?.id);

  const expiry = keyName + "-expires";
  const [saveKey, setSaveKey] = useState(() => {
    if (typeof window === "undefined") {
      return false; // Default to false for security
    }
    // Only true if explicitly set to "true"
    return localStorage.getItem(saveKeyName) === "true";
  });

  const [apiKey, setApiKey] = useState(() => {
    if (typeof window === "undefined") return "";

    const until = Number(localStorage.getItem(expiry));
    if (until && until <= Date.now()) {
      localStorage.removeItem(keyName);
      localStorage.removeItem(expiry);
      return "";
    }
    // Only load persistent credentials with explicit opt-in.
    // Prioritise based on current preference, but allow fallback during init
    if (localStorage.getItem(saveKeyName) === "true") {
      return localStorage.getItem(keyName) || sessionStorage.getItem(keyName) || "";
    }
    return sessionStorage.getItem(keyName) || "";
  });

  const debouncedApiKey = useDebounce(apiKey, 500);

  useEffect(() => {
    localStorage.setItem(saveKeyName, String(saveKey));
  }, [saveKey, saveKeyName]);

  useEffect(() => {
    const targetStorage = saveKey ? localStorage : sessionStorage;
    const otherStorage = saveKey ? sessionStorage : localStorage;

    if (!saveKey || !debouncedApiKey) localStorage.removeItem(expiry);
    if (debouncedApiKey) {
      if (saveKey && (!localStorage.getItem(expiry) || localStorage.getItem(keyName) !== debouncedApiKey)) {
        localStorage.setItem(expiry, String(Date.now() + 7 * 86400000));
      }
      targetStorage.setItem(keyName, debouncedApiKey);
    } else {
      targetStorage.removeItem(keyName);
    }

    // Always clear the other storage to avoid confusion and ensure strict separation
    otherStorage.removeItem(keyName);
  }, [debouncedApiKey, saveKey, keyName, expiry]);

  useEffect(() => {
    if (!saveKey || !debouncedApiKey) return;
    const check = () => {
      if (Number(localStorage.getItem(expiry)) <= Date.now()) {
        localStorage.removeItem(keyName);
        localStorage.removeItem(expiry);
        setApiKey("");
        setSaveKey(false);
      }
    };
    const timer = window.setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [saveKey, debouncedApiKey, keyName, expiry]);

  return { apiKey, setApiKey, saveKey, setSaveKey };
}

import { describe, it, expect, beforeEach, vi } from "vitest";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
import { act, renderHook } from "@testing-library/react";
import { useLocalDraft } from "./use-local-draft";

describe("device drafts", () => {
  beforeEach(() => localStorage.clear());
  it("restores saved answers after leaving and returning", () => {
    const first = renderHook(() => useLocalDraft("draft-test", ""));
    act(() => first.result.current[1]("My answer"));
    first.unmount();
    const reopened = renderHook(() => useLocalDraft("draft-test", ""));
    expect(reopened.result.current[0]).toBe("My answer");
  });
  it("reports when storage is unavailable", () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error("quota"); };
    try {
      const draft = renderHook(() => useLocalDraft("draft-test", ""));
      expect(draft.result.current[2]).toMatch(/Could not save/);
    } finally { Storage.prototype.setItem = original; }
  });
});

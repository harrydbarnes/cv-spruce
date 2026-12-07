import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useLocalDraft } from "./use-local-draft";

const state = vi.hoisted(() => ({ row: null as null | { content: unknown; revision: string } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "user-1" } }) }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row, error: null }) }) }) }) }) } }));

describe("cloud draft reconciliation", () => {
  const key = "cv-spruce-form-answers-app-1";
  beforeEach(() => { localStorage.clear(); state.row = null; });
  it("loads a cloud draft onto a new device", async () => {
    state.row = { content: [{ answer: "Cloud answer" }], revision: "r1" };
    const draft = renderHook(() => useLocalDraft<unknown[]>(key, []));
    await waitFor(() => expect(draft.result.current[0]).toEqual([{ answer: "Cloud answer" }]));
  });
  it("keeps local edits and reports a conflicting cloud revision", async () => {
    localStorage.setItem(key, JSON.stringify([{ answer: "Local edit" }]));
    localStorage.setItem(`cv-spruce-draft-sync-user-1-${key}`, JSON.stringify({ revision: "r0", value: JSON.stringify([{ answer: "Original" }]) }));
    state.row = { content: [{ answer: "Other device" }], revision: "r1" };
    const draft = renderHook(() => useLocalDraft<unknown[]>(key, []));
    await waitFor(() => expect(draft.result.current[2]).toContain("differs from the cloud"));
    expect(draft.result.current[0]).toEqual([{ answer: "Local edit" }]);
  });
});

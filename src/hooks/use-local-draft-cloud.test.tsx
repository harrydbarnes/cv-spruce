import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useLocalDraft } from "./use-local-draft";

type DbRow = { content: unknown; revision: string };

const mockState = vi.hoisted(() => ({
  userId: "user-1" as string | null,
  rows: new Map<string, DbRow>(),
  selectDeferred: null as null | {
    promise: Promise<{ data: DbRow | null; error: { message: string } | null }>;
    resolve: (v: { data: DbRow | null; error: { message: string } | null }) => void;
  },
  writeError: null as null | { code?: string; message: string },
  insertCalls: [] as Array<{ user_id: string; draft_key: string; content: unknown; revision: string }>,
  updateCalls: [] as Array<{
    user_id: string;
    draft_key: string;
    revisionEq: string;
    content: unknown;
    revision: string;
  }>,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockState.userId ? { id: mockState.userId } : null }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_col1: string, userId: string) => ({
          eq: (_col2: string, draftKey: string) => ({
            maybeSingle: async () => {
              if (mockState.selectDeferred) {
                return mockState.selectDeferred.promise;
              }
              return {
                data: mockState.rows.get(`${userId}:${draftKey}`) ?? null,
                error: null,
              };
            },
          }),
        }),
      }),
      insert: (payload: {
        user_id: string;
        draft_key: string;
        content: unknown;
        revision: string;
      }) => ({
        select: () => ({
          maybeSingle: async () => {
            mockState.insertCalls.push(payload);
            if (mockState.writeError) {
              return { data: null, error: mockState.writeError };
            }
            const storeKey = `${payload.user_id}:${payload.draft_key}`;
            if (mockState.rows.has(storeKey)) {
              return { data: null, error: { code: "23505", message: "duplicate key" } };
            }
            mockState.rows.set(storeKey, {
              content: payload.content,
              revision: payload.revision,
            });
            return { data: { revision: payload.revision }, error: null };
          },
        }),
      }),
      update: (patch: { content: unknown; revision: string; updated_at: string }) => ({
        eq: (_col1: string, userId: string) => ({
          eq: (_col2: string, draftKey: string) => ({
            eq: (_col3: string, revisionEq: string) => ({
              select: () => ({
                maybeSingle: async () => {
                  mockState.updateCalls.push({
                    user_id: userId,
                    draft_key: draftKey,
                    revisionEq,
                    content: patch.content,
                    revision: patch.revision,
                  });
                  if (mockState.writeError) {
                    return { data: null, error: mockState.writeError };
                  }
                  const storeKey = `${userId}:${draftKey}`;
                  const existing = mockState.rows.get(storeKey);
                  if (!existing || existing.revision !== revisionEq) {
                    return { data: null, error: null };
                  }
                  mockState.rows.set(storeKey, {
                    content: patch.content,
                    revision: patch.revision,
                  });
                  return { data: { revision: patch.revision }, error: null };
                },
              }),
            }),
          }),
        }),
      }),
    }),
  },
}));

describe("cloud draft reconciliation", () => {
  const key = "cv-spruce-form-draft-app-1";

  beforeEach(() => {
    localStorage.clear();
    mockState.userId = "user-1";
    mockState.rows.clear();
    mockState.selectDeferred = null;
    mockState.writeError = null;
    mockState.insertCalls = [];
    mockState.updateCalls = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("loads a cloud draft onto a new device under account-scoped storage", async () => {
    const cloudDraft = {
      questions: [{ id: "q1", question: "Why us?", details: "" }],
      instructions: "",
      tone: "concise",
      answers: [{ id: "q1", question: "Why us?", answer: "Cloud answer", keyPointsUsed: [] }],
    };
    mockState.rows.set(`user-1:${key}`, { content: cloudDraft, revision: "r1" });

    const draft = renderHook(() => useLocalDraft(key, { questions: [], instructions: "", tone: "concise", answers: [] }));
    await waitFor(() => expect(draft.result.current[0]).toEqual(cloudDraft));
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(`cv-spruce-draft-user-1-${key}`)).toBe(JSON.stringify(cloudDraft));
  });

  it("does not write untouched initial defaults to localStorage or cloud", async () => {
    vi.useFakeTimers();
    const initial = { questions: [{ id: "q1", question: "", details: "" }], instructions: "", tone: "concise", answers: [] };
    renderHook(() => useLocalDraft(key, initial));

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(1500);
    });

    expect(localStorage.getItem(`cv-spruce-draft-user-1-${key}`)).toBeNull();
    expect(mockState.insertCalls).toHaveLength(0);
  });

  it("detects a conflict when the user types while cloud fetch is still in flight", async () => {
    let resolveSelect!: (v: { data: DbRow | null; error: null }) => void;
    const promise = new Promise<{ data: DbRow | null; error: null }>((res) => {
      resolveSelect = res;
    });
    mockState.selectDeferred = { promise, resolve: resolveSelect };

    const initial = { questions: [{ id: "q1", question: "", details: "" }], instructions: "", tone: "concise" as const, answers: [] };
    const draft = renderHook(() => useLocalDraft(key, initial));

    act(() => {
      draft.result.current[1]({ ...initial, instructions: "Typed while loading" });
    });

    await act(async () => {
      resolveSelect({
        data: { content: { ...initial, instructions: "Cloud copy" }, revision: "r-cloud" },
        error: null,
      });
      await Promise.resolve();
    });

    await waitFor(() => expect(draft.result.current[3].conflict).toBe(true));
    expect(draft.result.current[0].instructions).toBe("Typed while loading");
    expect(mockState.updateCalls).toHaveLength(0);
  });

  it("keeps local edits on conflict and allows resolving with keepLocal or useCloud", async () => {
    const original = { questions: [], instructions: "Original", tone: "concise", answers: [] };
    const localEdit = { questions: [], instructions: "Local edit", tone: "concise", answers: [] };
    const cloudEdit = { questions: [], instructions: "Other device", tone: "concise", answers: [] };

    localStorage.setItem(`cv-spruce-draft-user-1-${key}`, JSON.stringify(localEdit));
    localStorage.setItem(
      `cv-spruce-draft-sync-user-1-${key}`,
      JSON.stringify({ revision: "r0", value: JSON.stringify(original) })
    );
    mockState.rows.set(`user-1:${key}`, { content: cloudEdit, revision: "r1" });

    const draft = renderHook(() => useLocalDraft(key, original));
    await waitFor(() => expect(draft.result.current[3].conflict).toBe(true));
    expect(draft.result.current[0]).toEqual(localEdit);

    // Resolve by keeping local copy
    await act(async () => {
      await draft.result.current[3].keepLocal();
    });
    expect(draft.result.current[3].conflict).toBe(false);
    expect(draft.result.current[2]).toBe("");
    expect(mockState.rows.get(`user-1:${key}`)?.content).toEqual(localEdit);

    // Trigger another conflict and resolve with cloud copy
    localStorage.setItem(`cv-spruce-draft-user-2-${key}`, JSON.stringify(localEdit));
    localStorage.setItem(
      `cv-spruce-draft-sync-user-2-${key}`,
      JSON.stringify({ revision: "r0", value: JSON.stringify(original) })
    );
    mockState.rows.set(`user-2:${key}`, { content: cloudEdit, revision: "r2" });
    mockState.userId = "user-2";
    draft.rerender();

    await waitFor(() => expect(draft.result.current[3].conflict).toBe(true));
    act(() => {
      draft.result.current[3].useCloud();
    });
    expect(draft.result.current[3].conflict).toBe(false);
    expect(draft.result.current[0]).toEqual(cloudEdit);
  });

  it("isolates drafts between accounts on the same browser", async () => {
    const initial = { questions: [], instructions: "", tone: "concise", answers: [] };
    const draft = renderHook(() => useLocalDraft(key, initial));
    await waitFor(() => expect(draft.result.current[2]).toBe(""));

    act(() => {
      draft.result.current[1]({ ...initial, instructions: "User 1 secret" });
    });

    // Sign out and sign in as user-2
    mockState.userId = null;
    draft.rerender();
    expect(draft.result.current[0].instructions).toBe("");

    mockState.userId = "user-2";
    draft.rerender();

    await waitFor(() => expect(draft.result.current[0].instructions).toBe(""));
    expect(mockState.insertCalls.filter((c) => c.user_id === "user-2")).toHaveLength(0);
  });

  it("treats transient write errors as retryable rather than a permanent conflict", async () => {
    vi.useFakeTimers();
    const initial = { questions: [], instructions: "", tone: "concise", answers: [] };
    const draft = renderHook(() => useLocalDraft(key, initial));

    await act(async () => {
      await Promise.resolve();
    });

    mockState.writeError = { message: "Failed to fetch" };
    act(() => {
      draft.result.current[1]({ ...initial, instructions: "Offline edit" });
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(draft.result.current[3].conflict).toBe(false);
    expect(draft.result.current[2]).toContain("Could not sync draft");

    // Reconnecting retries automatically.
    mockState.writeError = null;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    expect(draft.result.current[2]).toBe("");
    expect(mockState.rows.get(`user-1:${key}`)?.content).toEqual({
      ...initial,
      instructions: "Offline edit",
    });
  });
});

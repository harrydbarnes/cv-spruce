import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useApplications } from "./use-applications";

const mockAppState = vi.hoisted(() => ({
  user: { id: "user-1" },
  operations: [] as string[],
  remoteRows: [] as Array<Record<string, unknown>>,
  selectDeferred: null as null | {
    promise: Promise<{ data: Array<Record<string, unknown>>; error: null }>;
    resolve: (v: { data: Array<Record<string, unknown>>; error: null }) => void;
  },
  upsertGate: null as null | Promise<void>,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockAppState.user }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => {
            if (mockAppState.selectDeferred) {
              return mockAppState.selectDeferred.promise;
            }
            return { data: mockAppState.remoteRows, error: null };
          },
        }),
      }),
      upsert: async (row: Record<string, unknown>) => {
        if (mockAppState.upsertGate) {
          await mockAppState.upsertGate;
        }
        mockAppState.operations.push(`upsert:${row.id}:${row.notes}`);
        return { error: null };
      },
      delete: () => ({
        eq: (_col1: string, id: string) => ({
          eq: async () => {
            mockAppState.operations.push(`delete:${id}`);
            return { error: null };
          },
        }),
      }),
    }),
  },
}));

describe("useApplications write ordering and hydration", () => {
  beforeEach(() => {
    localStorage.clear();
    mockAppState.operations = [];
    mockAppState.remoteRows = [];
    mockAppState.selectDeferred = null;
    mockAppState.upsertGate = null;
  });

  it("serializes create, update, and delete so updates never execute after delete", async () => {
    const hook = renderHook(() => useApplications());
    await waitFor(() => expect(hook.result.current.loading).toBe(false));

    let releaseUpsert!: () => void;
    mockAppState.upsertGate = new Promise((res) => {
      releaseUpsert = res;
    });

    let createPromise!: Promise<{ id: string }>;
    act(() => {
      createPromise = hook.result.current.createApplication({
        company: "Acme",
        roleTitle: "Engineer",
        notes: "v1",
      });
    });

    const firstId = hook.result.current.applications[0].id;
    let updatePromise!: Promise<void>;
    let deletePromise!: Promise<void>;
    act(() => {
      updatePromise = hook.result.current.updateApplication(firstId, { notes: "v2" });
      deletePromise = hook.result.current.deleteApplication(firstId);
    });

    await act(async () => {
      releaseUpsert();
      await Promise.all([createPromise, updatePromise, deletePromise]);
    });

    expect(hook.result.current.applications).toHaveLength(0);
    expect(mockAppState.operations).toEqual([`delete:${firstId}`]);
  });

  it("serializes create followed immediately by update in creation-then-update order", async () => {
    const hook = renderHook(() => useApplications());
    await waitFor(() => expect(hook.result.current.loading).toBe(false));

    let releaseUpsert!: () => void;
    mockAppState.upsertGate = new Promise((res) => {
      releaseUpsert = res;
    });

    let createPromise!: Promise<{ id: string }>;
    act(() => {
      createPromise = hook.result.current.createApplication({
        company: "Acme",
        roleTitle: "Engineer",
        notes: "v1",
      });
    });

    const firstId = hook.result.current.applications[0].id;
    let updatePromise!: Promise<void>;
    act(() => {
      updatePromise = hook.result.current.updateApplication(firstId, { notes: "v2" });
    });

    await act(async () => {
      releaseUpsert();
      await Promise.all([createPromise, updatePromise]);
    });

    expect(mockAppState.operations).toEqual([`upsert:${firstId}:v1`, `upsert:${firstId}:v2`]);
  });

  it("preserves local edits made while initial cloud applications fetch is in flight", async () => {
    let resolveSelect!: (v: { data: Array<Record<string, unknown>>; error: null }) => void;
    const promise = new Promise<{ data: Array<Record<string, unknown>>; error: null }>((res) => {
      resolveSelect = res;
    });
    mockAppState.selectDeferred = { promise, resolve: resolveSelect };

    localStorage.setItem(
      "cv-spruce-account-user-1:cv-spruce-applications-v1",
      JSON.stringify([
        {
          id: "app-1",
          company: "Acme",
          roleTitle: "Engineer",
          location: "",
          jobSpecText: "",
          status: "drafting",
          matchingHighlights: [],
          missingSkills: [],
          tailoredCv: "",
          coverLetter: "",
          interviewQna: [],
          industryUpdates: [],
          cvVersions: [],
          chatHistory: [],
          notes: "Old note",
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ])
    );

    const hook = renderHook(() => useApplications());

    await act(async () => {
      await hook.result.current.updateApplication("app-1", { notes: "Fresh local edit" });
    });

    await act(async () => {
      resolveSelect({
        data: [
          {
            id: "app-1",
            company: "Acme",
            role_title: "Engineer",
            location: "",
            job_spec_text: "",
            status: "drafting",
            matching_highlights: [],
            missing_skills: [],
            tailored_cv: "",
            cover_letter: "",
            interview_qna: [],
            industry_updates: [],
            cv_versions: [],
            chat_history: [],
            notes: "Stale cloud note",
            created_at: "2026-12-01T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
          },
        ],
        error: null,
      });
      await Promise.resolve();
    });

    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    expect(hook.result.current.applications[0].notes).toBe("Fresh local edit");
  });
});

import { localStorage } from "@/lib/workspace-storage";
import { accountKey } from "@/lib/account-storage";
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import type { ApplicationRecord, ApplicationStatus } from "@/lib/application-utils";

const LOCAL_KEY = "cv-spruce-applications-v1";

function loadLocalApps(userId?: string): ApplicationRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(accountKey(LOCAL_KEY, userId));
    return raw ? (JSON.parse(raw) as ApplicationRecord[]) : [];
  } catch {
    return [];
  }
}

export function useApplications() {
  const { user } = useAuth();
  const userId = user?.id;
  const pendingPrefix = accountKey("cv-spruce-pending-app-", userId);
  const [applications, setApplications] = useState<ApplicationRecord[]>(() => loadLocalApps(userId));
  const [loading, setLoading] = useState(false);
  const applicationsRef = useRef(applications);
  applicationsRef.current = applications;
  const pendingWrites = useRef<Record<string, Promise<void>>>({});
  const dirtyIdsRef = useRef<Set<string>>(new Set());
  const deletedIdsRef = useRef<Set<string>>(new Set());

  const enqueueWrite = useCallback((id: string, task: () => Promise<void>) => {
    const previous = pendingWrites.current[id] || Promise.resolve();
    const write = previous.catch(() => {}).then(task);
    pendingWrites.current[id] = write;
    return write;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(accountKey(LOCAL_KEY, userId), JSON.stringify(applications));
    } catch {
      // Ignore storage quota errors
    }
  }, [applications, userId]);

  useEffect(() => {
    if (!userId || !supabase) return;
    let active = true;
    setLoading(true);
    dirtyIdsRef.current.clear();
    for (const app of applicationsRef.current) {
      if (localStorage.getItem(pendingPrefix + app.id)) dirtyIdsRef.current.add(app.id);
    }
    if (dirtyIdsRef.current.size) {
      window.dispatchEvent(new CustomEvent("cv-spruce-sync-error", {
        detail: "Some Board changes are unconfirmed. Local versions have been kept. Review and edit the affected entries to retry.",
      }));
    }
    deletedIdsRef.current.clear();

    void Promise.resolve(
      supabase
        .from("applications")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
    )
      .then(({ data, error }) => {
        if (!active) return;
        setLoading(false);
        if (error) {
          window.dispatchEvent(
            new CustomEvent("cv-spruce-sync-error", {
              detail: "Applications could not be loaded from the cloud. Local data is still available.",
            })
          );
          return;
        }
        if (data && data.length > 0) {
          const remoteApps: ApplicationRecord[] = data.map((row) => ({
            id: row.id,
            jobId: row.job_id ?? undefined,
            company: row.company,
            roleTitle: row.role_title,
            location: row.location ?? "",
            salary: row.salary ?? undefined,
            jobUrl: row.job_url ?? undefined,
            jobSpecText: row.job_spec_text ?? "",
            status: row.status as ApplicationStatus,
            matchPercentage: row.match_percentage ?? undefined,
            matchingHighlights: row.matching_highlights ?? [],
            missingSkills: row.missing_skills ?? [],
            tailoredCv: row.tailored_cv ?? "",
            coverLetter: row.cover_letter ?? "",
            interviewQna: Array.isArray(row.interview_qna) ? row.interview_qna : [],
            industryUpdates: Array.isArray(row.industry_updates) ? row.industry_updates : [],
            cvVersions: Array.isArray(row.cv_versions) ? row.cv_versions : [],
            chatHistory: Array.isArray(row.chat_history) ? row.chat_history : [],
            notes: row.notes ?? "",
            appliedAt: row.applied_at ?? undefined,
            nextFollowUpAt: row.next_follow_up_at ?? undefined,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          }));

          // Preserve local mutations or deletions made while the cloud fetch was in flight.
          const localById = new Map(applicationsRef.current.map((app) => [app.id, app]));
          const merged: ApplicationRecord[] = [];
          const seen = new Set<string>();

          for (const localApp of applicationsRef.current) {
            if (dirtyIdsRef.current.has(localApp.id) && !deletedIdsRef.current.has(localApp.id)) {
              merged.push(localApp);
              seen.add(localApp.id);
            }
          }

          for (const remoteApp of remoteApps) {
            if (deletedIdsRef.current.has(remoteApp.id) || seen.has(remoteApp.id)) continue;
            const localApp = localById.get(remoteApp.id);
            merged.push(
              localApp && dirtyIdsRef.current.has(remoteApp.id) ? localApp : remoteApp
            );
            seen.add(remoteApp.id);
          }

          applicationsRef.current = merged;
          setApplications(merged);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
        window.dispatchEvent(
          new CustomEvent("cv-spruce-sync-error", {
            detail: "Applications could not be loaded from the cloud. Local data is still available.",
          })
        );
      });

    return () => {
      active = false;
    };
  }, [userId, pendingPrefix]);

  const upsertToCloud = useCallback(
    async (app: ApplicationRecord) => {
      if (!userId || !supabase || deletedIdsRef.current.has(app.id)) return;
      const pending = pendingPrefix + app.id;
      const ticket = crypto.randomUUID();
      localStorage.setItem(pending, ticket);
      const { error } = await supabase.from("applications").upsert(
        {
          id: app.id,
          user_id: userId,
          company: app.company,
          role_title: app.roleTitle,
          location: app.location,
          salary: app.salary ?? null,
          job_url: app.jobUrl ?? null,
          job_spec_text: app.jobSpecText,
          status: app.status,
          match_percentage: app.matchPercentage ?? null,
          matching_highlights: app.matchingHighlights,
          missing_skills: app.missingSkills,
          tailored_cv: app.tailoredCv,
          cover_letter: app.coverLetter,
          interview_qna: app.interviewQna,
          industry_updates: app.industryUpdates,
          cv_versions: app.cvVersions,
          chat_history: app.chatHistory,
          notes: app.notes,
          applied_at: app.appliedAt ?? null,
          next_follow_up_at: app.nextFollowUpAt ?? null,
        },
        { onConflict: "id" }
      );
      if (!error && localStorage.getItem(pending) === ticket) localStorage.removeItem(pending);
      if (error) {
        window.dispatchEvent(
          new CustomEvent("cv-spruce-sync-error", {
            detail:
              "An application could not sync. Your latest work may only be on this device. Check your connection and try again.",
          })
        );
      }
    },
    [userId, pendingPrefix]
  );

  const createApplication = useCallback(
    async (
      input: Partial<ApplicationRecord> & { company: string; roleTitle: string }
    ): Promise<ApplicationRecord> => {
      const now = new Date().toISOString();
      const created: ApplicationRecord = {
        id: crypto.randomUUID ? crypto.randomUUID() : `app-${Date.now()}`,
        company: input.company,
        roleTitle: input.roleTitle,
        location: input.location ?? "",
        salary: input.salary,
        jobUrl: input.jobUrl,
        jobId: input.jobId,
        jobSpecText: input.jobSpecText ?? "",
        status: input.status ?? "drafting",
        matchPercentage: input.matchPercentage,
        matchingHighlights: input.matchingHighlights ?? [],
        missingSkills: input.missingSkills ?? [],
        tailoredCv: input.tailoredCv ?? "",
        coverLetter: input.coverLetter ?? "",
        interviewQna: input.interviewQna ?? [],
        industryUpdates: input.industryUpdates ?? [],
        cvVersions: input.cvVersions ?? [],
        chatHistory: input.chatHistory ?? [],
        notes: input.notes ?? "",
        appliedAt: input.appliedAt,
        nextFollowUpAt: input.nextFollowUpAt,
        createdAt: now,
        updatedAt: now,
      };

      deletedIdsRef.current.delete(created.id);
      dirtyIdsRef.current.add(created.id);
      applicationsRef.current = [created, ...applicationsRef.current];
      setApplications(applicationsRef.current);
      await enqueueWrite(created.id, () => upsertToCloud(created));
      return created;
    },
    [enqueueWrite, upsertToCloud]
  );

  const updateApplication = useCallback(
    async (
      id: string,
      patch: Partial<ApplicationRecord> | ((prev: ApplicationRecord) => ApplicationRecord)
    ) => {
      if (deletedIdsRef.current.has(id)) return;
      const current = applicationsRef.current.find((app) => app.id === id);
      if (!current) return;
      const next =
        typeof patch === "function"
          ? patch(current)
          : {
              ...current,
              ...patch,
              appliedAt:
                patch.status === "applied" && !current.appliedAt
                  ? new Date().toISOString()
                  : patch.appliedAt ?? current.appliedAt,
              updatedAt: new Date().toISOString(),
            };
      if (next.status === "interviewing" || next.status === "offer") {
        next.cvVersions = next.cvVersions.map(v => v.sent ? { ...v, reachedInterview: true } : v);
      }
      dirtyIdsRef.current.add(id);
      applicationsRef.current = applicationsRef.current.map((app) => (app.id === id ? next : app));
      setApplications(applicationsRef.current);
      await enqueueWrite(id, () => upsertToCloud(next));
    },
    [enqueueWrite, upsertToCloud]
  );

  const deleteApplication = useCallback(
    async (id: string) => {
      deletedIdsRef.current.add(id);
      localStorage.removeItem(pendingPrefix + id);
      dirtyIdsRef.current.delete(id);
      applicationsRef.current = applicationsRef.current.filter((a) => a.id !== id);
      setApplications(applicationsRef.current);
      await enqueueWrite(id, async () => {
        if (userId && supabase) {
          const { error } = await supabase
            .from("applications")
            .delete()
            .eq("id", id)
            .eq("user_id", userId);
          if (error) {
            window.dispatchEvent(
              new CustomEvent("cv-spruce-sync-error", {
                detail: "Could not delete the application from the cloud.",
              })
            );
          }
        }
      });
    },
    [enqueueWrite, userId, pendingPrefix]
  );

  return {
    applications,
    loading,
    createApplication,
    updateApplication,
    deleteApplication,
  };
}

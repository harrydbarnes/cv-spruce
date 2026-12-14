import { localStorage } from "@/lib/workspace-storage";
import { accountKey } from "@/lib/account-storage";
export interface WorkspaceBackupV1 {
  schemaVersion: 1;
  exportedAt: string;
  careerProfile: unknown;
  watchers: unknown;
  discoveredJobs: unknown;
  applications: unknown;
  lastActiveAt: string | null;
  drafts?: Record<string, unknown>;
}

const KEYS = {
  careerProfile: "cv-spruce-career-profile-v1",
  watchers: "cv-spruce-watchers-v1",
  discoveredJobs: "cv-spruce-discovered-jobs-v1",
  applications: "cv-spruce-applications-v1",
  lastActiveAt: "cv-spruce-last-active-at",
} as const;

const DRAFT_KEYS =
  /^(cv-spruce-batch-(workspace|jobs|groups|results|saved)-v1|cv-spruce-form-(draft|questions|instructions|tone|answers)-[a-zA-Z0-9_-]+)$/;

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidDraftEntry(key: string, value: unknown): boolean {
  if (!DRAFT_KEYS.test(key)) return false;
  if (key === "cv-spruce-batch-workspace-v1") {
    return isPlainObject(value) && Array.isArray(value.jobs);
  }
  if (key.startsWith("cv-spruce-form-draft-")) {
    return isPlainObject(value) && Array.isArray(value.questions);
  }
  if (key.includes("instructions-") || key.includes("tone-")) {
    return typeof value === "string";
  }
  if (key.includes("results-v1")) {
    return isPlainObject(value);
  }
  return Array.isArray(value);
}

export function createWorkspaceBackup(userId?: string): WorkspaceBackupV1 {
  const drafts: Record<string, unknown> = {};
  const userPrefix = userId ? `cv-spruce-draft-${userId}-` : "";

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (userPrefix) {
      if (!key.startsWith(userPrefix)) continue;
      const draftKey = key.slice(userPrefix.length);
      if (DRAFT_KEYS.test(draftKey)) {
        const value = safeParse(localStorage.getItem(key));
        if (value !== null) drafts[draftKey] = value;
      }
    } else if (DRAFT_KEYS.test(key)) {
      const value = safeParse(localStorage.getItem(key));
      if (value !== null) drafts[key] = value;
    }
  }

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    careerProfile: safeParse(localStorage.getItem(accountKey(KEYS.careerProfile, userId))),
    watchers: safeParse(localStorage.getItem(accountKey(KEYS.watchers, userId))),
    discoveredJobs: safeParse(localStorage.getItem(accountKey(KEYS.discoveredJobs, userId))),
    applications: safeParse(localStorage.getItem(accountKey(KEYS.applications, userId))),
    lastActiveAt: localStorage.getItem(accountKey(KEYS.lastActiveAt, userId)),
    drafts,
  };
}

export function downloadWorkspaceBackup(userId?: string): string {
  const backup = createWorkspaceBackup(userId);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `cv-spruce-backup-${dateStamp}.json`;
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

export function restoreWorkspaceBackup(rawJson: string): {
  restoredSections: string[];
} {
  let parsed: Partial<WorkspaceBackupV1>;
  try {
    parsed = JSON.parse(rawJson) as Partial<WorkspaceBackupV1>;
  } catch {
    throw new Error("Invalid JSON file. Please choose a valid CV Spruce backup file.");
  }

  if (parsed.schemaVersion !== 1) {
    throw new Error("Unsupported backup format or schema version.");
  }

  const restoredSections: string[] = [];

  if (parsed.careerProfile && typeof parsed.careerProfile === "object") {
    localStorage.setItem(KEYS.careerProfile, JSON.stringify(parsed.careerProfile));
    restoredSections.push("Master Profile");
  }
  if (Array.isArray(parsed.watchers)) {
    localStorage.setItem(KEYS.watchers, JSON.stringify(parsed.watchers));
    restoredSections.push(`${parsed.watchers.length} Watchers`);
  }
  if (Array.isArray(parsed.discoveredJobs)) {
    localStorage.setItem(KEYS.discoveredJobs, JSON.stringify(parsed.discoveredJobs));
    restoredSections.push(`${parsed.discoveredJobs.length} Discovered Jobs`);
  }
  if (Array.isArray(parsed.applications)) {
    localStorage.setItem(KEYS.applications, JSON.stringify(parsed.applications));
    restoredSections.push(`${parsed.applications.length} Applications`);
  }
  if (typeof parsed.lastActiveAt === "string") {
    localStorage.setItem(KEYS.lastActiveAt, parsed.lastActiveAt);
  }

  if (parsed.drafts && typeof parsed.drafts === "object" && !Array.isArray(parsed.drafts)) {
    let count = 0;
    for (const [key, value] of Object.entries(parsed.drafts)) {
      if (isValidDraftEntry(key, value)) {
        localStorage.setItem(key, JSON.stringify(value));
        count++;
      }
    }
    if (count) restoredSections.push(`${count} Draft sections`);
  }

  if (restoredSections.length === 0) {
    throw new Error("Backup file did not contain any CV Spruce workspace data.");
  }

  return { restoredSections };
}

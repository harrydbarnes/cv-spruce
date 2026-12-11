import { describe, it, expect, beforeEach } from "vitest";
import { createWorkspaceBackup, restoreWorkspaceBackup } from "./workspace-backup";

describe("workspace-backup", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("exports and restores workspace JSON cleanly", () => {
    localStorage.setItem("cv-spruce-career-profile-v1", JSON.stringify({ summary: "UK Engineer" }));
    localStorage.setItem("cv-spruce-watchers-v1", JSON.stringify([{ id: "w1", name: "Monzo" }]));
    localStorage.setItem("cv-spruce-applications-v1", JSON.stringify([{ id: "a1", company: "Monzo" }]));

    const exported = createWorkspaceBackup();
    expect(exported.schemaVersion).toBe(1);

    localStorage.clear();
    const { restoredSections } = restoreWorkspaceBackup(JSON.stringify(exported));

    expect(restoredSections).toContain("Master Profile");
    expect(restoredSections).toContain("1 Watchers");
    expect(restoredSections).toContain("1 Applications");
    expect(JSON.parse(localStorage.getItem("cv-spruce-career-profile-v1") || "{}").summary).toBe(
      "UK Engineer"
    );
  });

  it("backs up and restores drafts without exporting unrelated data or API keys", () => {
    localStorage.setItem("cv-spruce-form-draft-app-1", JSON.stringify({ questions: [{ id: "q1", question: "Why?", details: "" }], instructions: "", tone: "concise", answers: [{ id: "q1", question: "Why?", answer: "Saved", keyPointsUsed: [] }] }));
    localStorage.setItem("cv-spruce-batch-workspace-v1", JSON.stringify({ jobs: [{ id: "job" }], groups: [], results: {}, saved: [] }));
    localStorage.setItem("gemini-key", "secret");
    const backup = createWorkspaceBackup();
    expect(JSON.stringify(backup)).not.toContain("secret");
    localStorage.clear();
    restoreWorkspaceBackup(JSON.stringify(backup));
    expect(JSON.parse(localStorage.getItem("cv-spruce-form-draft-app-1") || "{}").answers[0].answer).toBe("Saved");
    expect(JSON.parse(localStorage.getItem("cv-spruce-batch-workspace-v1") || "{}").jobs[0].id).toBe("job");
  });

  it("exports only the signed-in user's account-scoped drafts", () => {
    localStorage.setItem("cv-spruce-draft-user-1-cv-spruce-batch-workspace-v1", JSON.stringify({ jobs: [{ id: "u1-job" }], groups: [], results: {}, saved: [] }));
    localStorage.setItem("cv-spruce-draft-user-2-cv-spruce-batch-workspace-v1", JSON.stringify({ jobs: [{ id: "u2-job" }], groups: [], results: {}, saved: [] }));
    const backup = createWorkspaceBackup("user-1");
    expect(JSON.stringify(backup.drafts)).toContain("u1-job");
    expect(JSON.stringify(backup.drafts)).not.toContain("u2-job");
  });

  it("rejects invalid JSON or wrong schema version", () => {
    expect(() => restoreWorkspaceBackup("not-json")).toThrow("Invalid JSON");
    expect(() => restoreWorkspaceBackup(JSON.stringify({ schemaVersion: 99 }))).toThrow(
      "Unsupported backup format"
    );
  });
});

it("keeps guest and other accounts out of a signed-in backup", () => {
  localStorage.clear();
  localStorage.setItem("cv-spruce-career-profile-v1", JSON.stringify({ summary: "guest" }));
  localStorage.setItem("cv-spruce-account-a:cv-spruce-career-profile-v1", JSON.stringify({ summary: "mine" }));
  localStorage.setItem("cv-spruce-account-b:cv-spruce-applications-v1", JSON.stringify([{ company: "private" }]));
  expect(createWorkspaceBackup("a").careerProfile).toEqual({ summary: "mine" });
  expect(createWorkspaceBackup("a").applications).toBeNull();
  expect(createWorkspaceBackup().careerProfile).toEqual({ summary: "guest" });
});

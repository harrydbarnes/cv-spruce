import { agenda, changeClosing, closing, comparison, qualityChecks } from "./today";
import { outcomes, titleSignals } from "./outcomes";
import { describe, it, expect } from "vitest";
import {
  isFollowUpDue,
  findMatchingApplication,
  buildFollowUpIcs,
  markdownToPlainText,
  applicationsToCsv,
  buildStandalonePrintHtml,
  isApplicationStale,
  type ApplicationRecord,
} from "./application-utils";
import { parseJsonFromModel } from "./ai-client";

const baseApp = (overrides: Partial<ApplicationRecord> = {}): ApplicationRecord => ({
  id: "app-1",
  company: "Stripe",
  roleTitle: "Staff Engineer",
  location: "Remote",
  jobSpecText: "Build financial infrastructure.",
  status: "applied",
  matchingHighlights: [],
  missingSkills: [],
  tailoredCv: "",
  coverLetter: "",
  interviewQna: [],
  industryUpdates: [],
  cvVersions: [],
  chatHistory: [],
  notes: "",
  createdAt: "2026-11-01T12:00:00Z",
  updatedAt: "2026-11-01T12:00:00Z",
  ...overrides,
});

describe("application-utils", () => {
  it("flags due follow-ups only for active applications", () => {
    const now = new Date("2026-11-24T12:00:00Z");
    const dueApp = baseApp({ nextFollowUpAt: "2026-11-20T00:00:00Z", status: "applied" });
    const futureApp = baseApp({ nextFollowUpAt: "2026-11-30T00:00:00Z", status: "applied" });
    const closedApp = baseApp({ nextFollowUpAt: "2026-11-20T00:00:00Z", status: "rejected" });

    expect(isFollowUpDue(dueApp, now)).toBe(true);
    expect(isFollowUpDue(futureApp, now)).toBe(false);
    expect(isFollowUpDue(closedApp, now)).toBe(false);
  });

  it("flags applied roles with no update for 7+ days as stale", () => {
    const now = new Date("2026-11-24T12:00:00Z");
    const stale = baseApp({ status: "applied", appliedAt: "2026-11-10T12:00:00Z" });
    const fresh = baseApp({ status: "applied", appliedAt: "2026-11-22T12:00:00Z" });

    expect(isApplicationStale(stale, now)).toBe(true);
    expect(isApplicationStale(fresh, now)).toBe(false);
  });

  it("parses JSON wrapped in markdown fences cleanly", () => {
    const parsed = parseJsonFromModel<{ ok: boolean }>('```json\n{"ok": true}\n```');
    expect(parsed.ok).toBe(true);
  });
});

describe("matching discovered jobs to applications", () => {
  it("prefers an exact job ID, then a normalised posting URL, then company and role", () => {
    const byName = baseApp();
    const byUrl = baseApp({ company: "Other", jobUrl: "https://jobs.example/role/?ref=old#details" });
    const byId = baseApp({ company: "Other", jobId: "job-123" });
    const job = { id: "job-123", url: "https://jobs.example/role?ref=new", company: " Stripe ", title: "staff engineer " };
    expect(findMatchingApplication(job, [byName, byUrl, byId])).toBe(byId);
    expect(findMatchingApplication(job, [byName, byUrl])).toBe(byUrl);
    expect(findMatchingApplication(job, [byName])).toBe(byName);
  });

  it("ignores invalid URLs and blank company and role names", () => {
    const app = baseApp({ company: "", roleTitle: "", jobUrl: "javascript:alert(1)" });
    expect(findMatchingApplication({ url: app.jobUrl, company: " ", title: "" }, [app])).toBeUndefined();
    expect(findMatchingApplication({ company: "Stripe", title: "Engineer" }, [])).toBeUndefined();
  });
});

describe("application exports", () => {
  it("creates a calendar event with UTC dates, escaped text and CRLF line endings", () => {
    const ics = buildFollowUpIcs({
      id: "app-1",
      company: "Stripe, UK",
      roleTitle: "Engineer; Platform",
      notes: "Bring CV\r\nAsk about team\\scope",
      nextFollowUpAt: "2026-12-11T09:00:00+01:00",
      jobUrl: "https://jobs.example/role",
    }, new Date("2026-12-10T13:00:00Z"));
    expect(ics).toContain("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n");
    expect(ics).toContain("UID:app-1@cv-spruce\r\nDTSTAMP:20261210T130000Z\r\nDTSTART:20261211T080000Z\r\n");
    expect(ics).toContain("SUMMARY:Follow up: Engineer\\; Platform at Stripe\\, UK\r\n");
    expect(ics).toContain("DESCRIPTION:Bring CV\\nAsk about team\\\\scope\r\n");
    expect(ics).toContain("URL:https://jobs.example/role\r\n");
    expect(ics).toMatch(/END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  });

  it("folds UTF-8 calendar lines without splitting characters and omits unsafe URLs", () => {
    const notes = "\u00e9".repeat(65);
    const ics = buildFollowUpIcs({
      id: "long", roleTitle: "Engineer", company: "Stripe", notes,
      nextFollowUpAt: "2026-12-11", jobUrl: "javascript:alert(1)",
    });
    expect(ics).not.toContain("URL:");
    expect(ics.replace(/\r\n /g, "")).toContain("DESCRIPTION:" + notes + "\r\n");
    expect(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });

  it("quotes commas, quotes and line breaks in CSV", () => {
    const csv = applicationsToCsv([baseApp({ company: 'Stripe, "UK"', notes: "One\r\nTwo", matchPercentage: 0 })]);
    expect(csv).toContain('"Stripe, ""UK"""');
    expect(csv).toContain('"One\r\nTwo","0"');
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(applicationsToCsv([]).trim().split("\r\n")).toHaveLength(1);
  });

  it.each(["=", "+", "-", "@", "\t", "\r"])("neutralises CSV formula prefix %j", (prefix) => {
    const csv = applicationsToCsv([baseApp({ company: prefix + "example" })]);
    expect(csv.split("\r\n")[1]).toMatch(/^"'/);
    expect(csv).toContain('"' + "'" + prefix + 'example"');
  });

  it("converts CV Markdown while preserving paragraphs and lists", () => {
    expect(markdownToPlainText("# CV\n\n- **React** and *TypeScript*\n* [Portfolio](https://example.com/a(b))\n\nNext paragraph"))
      .toBe("CV\n\n\u2022 React and TypeScript\n\u2022 Portfolio\n\nNext paragraph");
    expect(markdownToPlainText("")).toBe("");
  });

  it("builds a standalone themed HTML export with escaped content", () => {
    const html = buildStandalonePrintHtml("<script>CV</script>", "# Candidate\n\n- **React** <img>", "compact");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<h1>Candidate</h1>");
    expect(html).toContain("<li><strong>React</strong> &lt;img&gt;</li>");
    expect(html).not.toContain("<script>");
  });
});

it("excludes drafts and preserves confirmed interview outcomes after rejection", () => {
  const sent = { id: "1", label: "Technical", sent: true, reachedInterview: true, strategy: "Referral", tailoredCv: "", coverLetter: "", createdAt: "" };
  const results = new Map(outcomes([baseApp({ status: "drafting" }), baseApp(), baseApp({ status: "rejected", cvVersions: [sent] })]));
  expect(results.get("All submissions")).toEqual({ total: 2, interviews: 1 });
  expect(results.get("Strategy: referral")?.interviews).toBe(1);
  expect(results.get("CV: Technical")?.total).toBe(1);
});

it("limits ranking changes and does not transfer seniority alone", () => {
  const score = titleSignals([], Array.from({ length: 6 }, () => baseApp({ status: "offer", roleTitle: "Senior Operations Manager" })));
  expect(score("Operations Director").adjustment).toBe(5);
  expect(score("Senior Design Manager").adjustment).toBe(0);
  expect(titleSignals([], [baseApp({ status: "rejected" })])("Engineer").adjustment).toBe(-1);
});

describe("Today", () => {
  it("keeps deadlines separate from reminders and excludes closed applications", () => {
    const now = new Date(2026, 11, 11, 14);
    const due = baseApp({ status: "saved", notes: "Closing: 2026-12-11" });
    const stale = baseApp({ appliedAt: "2026-11-11" });
    const result = agenda([due, stale, baseApp({status:"rejected", nextFollowUpAt:"2026-12-01"}),
      baseApp({ status: "saved", notes: "Closing: 2026-12-10" }), baseApp({ nextFollowUpAt:"2027-01-01" })], now);
    expect(result.urgent).toEqual([due]);
    expect(result.reminders).toEqual([stale]);
  });
  it("edits a batch deadline without losing private notes", () => {
    const notes = changeClosing("Posted: 2026-12-01\nClosing: 2026-12-19\nAsk about benefits", "2026-12-20");
    expect(closing(notes)).toBe("2026-12-20");
    expect(changeClosing(notes, "")).toBe("Posted: 2026-12-01\nAsk about benefits");
  });
  it("distinguishes hybrid arrangements and missing pay", () => {
    const rows = new Map(comparison(baseApp({jobSpecText:"Hybrid: remote on Fridays", location:"London"})).map(([k,v]) => [k,v]));
    expect(rows.get("Working pattern")).toBe("Hybrid · London");
    expect(rows.get("Salary")).toBe("Not listed");
  });
  it("identifies unsupported numbers, repeats and vague bullets", () => {
    const bullet = "- Responsible for managing campaign budgets of £50,000";
    const checks = qualityChecks([bullet,bullet,"Cut waste by 20%"].join("\n"), "Budget £50000").join("\n");
    expect(checks).toContain("source: 20%");
    expect(checks).toContain("Repeated line");
    expect(checks).toContain("Name your contribution");
  });
});

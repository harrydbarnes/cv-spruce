import { dateFlags } from "./batch-tailor";
import { isApplicationStale, isFollowUpDue, type ApplicationRecord } from "./application-utils";

export function closing(notes: string) {
  return notes.match(/^Closing: (\d{4}-\d{2}-\d{2})\s*$/m)?.[1] ?? "";
}

export function changeClosing(notes: string, date: string) {
  const rest = notes.split("\n").filter(line => !/^Closing: \d{4}-\d{2}-\d{2}\s*$/.test(line)).join("\n");
  return [rest, date && "Closing: " + date].filter(Boolean).join("\n");
}

export function deadline(app: ApplicationRecord, now = new Date()) {
  const date = closing(app.notes);
  return date ? dateFlags({ closingDate: date, postedDate: "" }, now)[0] || "Closes " + date : "";
}

export function agenda(apps: ApplicationRecord[], now = new Date()) {
  const shortlist = apps.filter(a => a.status === "saved" || a.status === "drafting")
    .sort((a,b) => (closing(a.notes) || "z").localeCompare(closing(b.notes) || "z"));
  const urgent = shortlist.filter(a => /^Closes (today|in )/.test(deadline(a, now)));
  const reminders = apps.filter(a => isFollowUpDue(a, now) ||
    (!a.nextFollowUpAt && isApplicationStale(a, now)))
    .sort((a,b) => (a.nextFollowUpAt || a.updatedAt).localeCompare(b.nextFollowUpAt || b.updatedAt));
  return { shortlist, urgent, reminders };
}

export function comparison(app: ApplicationRecord) {
  const spec = app.jobSpecText;
  const progression = spec.split(/[\n.!?]+/).find(line =>
    /\b(promotion|progression|career path|professional development|mentoring|training budget)\b/i.test(line));
  const work = /\bhybrid\b/i.test(spec) ? "Hybrid" : /\b(on[- ]?site|office.based|no remote|not remote)\b/i.test(spec) ? "On site"
    : /\bremote\b/i.test(spec) ? "Remote mentioned" : "Unspecified";
  const tasks = [!app.tailoredCv.trim() && "CV", !app.coverLetter.trim() && "letter",
    /\b(portfolio|work samples)\b/i.test(spec) && "portfolio check",
    /\b(assessment|case study|take.home)\b/i.test(spec) && "assessment check"].filter(Boolean);
  return [
    ["Salary", app.salary || spec.match(/£[\d,]+k?(?:\s*(?:-|–|to)\s*£?[\d,]+k?)?/i)?.[0] || "Not listed"],
    ["Working pattern", [work, app.location].filter(Boolean).join(" · ")],
    ["Progression", progression?.trim().slice(0, 170) || "Ask at interview"],
    ["Fit", [app.matchPercentage == null ? "Not scored" : app.matchPercentage + "% match", ...app.missingSkills.slice(0,2).map(s => "Check: " + s)].join(" · ")],
    ["Still to check", tasks.join(", ") || "Review documents"],
    ["Closing date", closing(app.notes) || "Not listed"],
  ];
}

export function qualityChecks(cv: string, source: string) {
  const issues: string[] = [];
  const seen = new Set<string>();
  const metrics = (text: string) => text.match(/(?:[£$€]\s?\d[\d,.]*[kmb]?|\b\d+(?:\.\d+)?\s?%)/gi) ?? [];
  const normal = (s: string) => s.toLowerCase().replace(/[,\s]/g, "");
  const known = new Set(metrics(source).map(normal));
  const unknown = [...new Set(metrics(cv).filter(m => !known.has(normal(m))))];
  if (unknown.length && source.trim()) issues.push("Verify figures missing from the source: " + unknown.join(", "));
  if (!source.trim()) issues.push("No source CV or profile available to cross-check figures.");
  for (const row of cv.split("\n")) {
    const line = row.replace(/^[\s*•-]+/, "").trim();
    if (!line) continue;
    const key = line.toLowerCase().replace(/\s+/g, " ");
    if (line.length > 25 && seen.has(key)) issues.push("Repeated line: " + line.slice(0,90));
    seen.add(key);
    if (/^(responsible for|helped (with|to)|worked on|involved in|assisted with)\b/i.test(line))
      issues.push("Name your contribution and its outcome: " + line.slice(0,90));
    if (/\b(TBC|TODO|TBD|XX%)|\[(insert|your |company name|metric)/i.test(line))
      issues.push("Replace placeholder: " + line.slice(0,90));
  }
  if (!/\d%|\b(reduced|improved|increased|saved|delivered|launched|grew|cut|prevented)\b/i.test(cv))
    issues.push("Add an example of what changed as a result of your work.");
  return [...new Set(issues)];
}

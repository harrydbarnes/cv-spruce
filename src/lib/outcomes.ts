import type { DiscoveredJob } from "./job-feeds";
import type { ApplicationRecord } from "./application-utils";

export function outcomes(apps: ApplicationRecord[]) {
  const groups = new Map<string, { total: number; interviews: number }>();
  for (const app of apps) {
    const sent = app.cvVersions.find(v => v.sent);
    const interview = app.status === "interviewing" || app.status === "offer" || !!sent?.reachedInterview;
    if (!sent && !app.appliedAt && !interview && app.status !== "applied" && app.status !== "rejected") continue;
    const keys = ["All submissions", "Role: " + app.roleTitle.trim().toLowerCase()];
    if (sent) keys.push("CV: " + sent.label);
    if (sent?.strategy) keys.push("Strategy: " + sent.strategy.toLowerCase());
    for (const key of keys) {
      const row = groups.get(key) ?? { total: 0, interviews: 0 };
      row.total++;
      if (interview) row.interviews++;
      groups.set(key, row);
    }
  }
  return Array.from(groups);
}

// Keep interest separate from the provider's fit score. A single rejection is weak evidence.
export function titleSignals(jobs: DiscoveredJob[], apps: ApplicationRecord[]) {
  const weights = new Map<string, number>();
  const words = (title: string) => new Set(title.toLowerCase().match(/[a-z]{4,}/g)?.filter(
    word => !["senior", "junior", "lead", "head", "manager", "director", "remote", "hybrid", "with", "from"].includes(word)
  ));
  function add(title: string, weight: number) {
    for (const word of words(title)) weights.set(word, (weights.get(word) ?? 0) + weight);
  }
  for (const job of jobs) {
    if (job.feedback) add(job.title, { liked: 2, saved: 2, disliked: -2, hidden: -1 }[job.feedback] ?? 0);
  }
  for (const app of apps) {
    if (app.status === "interviewing" || app.status === "offer" || app.cvVersions.some(v => v.reachedInterview)) add(app.roleTitle, 3);
    else if (app.status === "rejected") add(app.roleTitle, -1);
    else if (app.status === "saved" || app.status === "applied") add(app.roleTitle, 1);
  }
  return (title: string) => {
    const matches = [...words(title)].filter(word => weights.get(word));
    const sum = matches.reduce((total, word) => total + weights.get(word)!, 0);
    return { adjustment: Math.max(-5, Math.min(5, sum)), matches };
  };
}

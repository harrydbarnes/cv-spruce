import type { CareerProfile } from "./profile-types";
import type { DiscoveredJob } from "./job-feeds";

function phrases(items: string[]) {
  const seen = new Set<string>();
  return items.flatMap(raw => {
    const label = raw.trim().replace(/\s+/g, " ");
    const key = label.toLowerCase();
    if (!label || seen.has(key)) return [];
    seen.add(key);
    const literal = label.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
    const pattern = new RegExp("(?<![\\p{L}\\p{N}_+#])" + literal + "(?![\\p{L}\\p{N}_+#])", "iu");
    return [{ label, pattern }];
  });
}

export function careerFit(profile: CareerProfile) {
  const skills = phrases(profile.skills);
  const targets = phrases(profile.preferences.targetRoles);
  const avoid = phrases(profile.preferences.dealbreakers);
  const examples = (profile.preferences.evidence ?? []).filter(e => e.verified && e.action.trim() && e.result.trim())
    .map(item => ({ item, skills: skills.filter(s => s.pattern.test(item.action + " " + item.result)) }));
  return (job: Pick<DiscoveredJob, "title" | "description" | "tags" | "location" | "company" | "remote">) => {
    const text = [job.title, ...job.tags, job.description].join("\n").replace(/[ \t]+/g, " ");
    const matches = skills.filter(s => s.pattern.test(text));
    const roles = targets.filter(t => t.pattern.test(job.title)).map(t => t.label);
    const conflicts = avoid.filter(t => t.pattern.test(text + "\n" + job.location + "\n" + job.company)).map(t => t.label);
    let example: typeof examples[number] | undefined;
    let overlap = 0;
    for (const candidate of examples) {
      const count = candidate.skills.filter(s => matches.includes(s)).length;
      if (count > overlap) { example = candidate; overlap = count; }
    }
    const adjacent = targets.length > 0 && !roles.length && matches.length >= 2 && !conflicts.length
      && (profile.preferences.workMode !== "remote" || job.remote);
    return { skills: matches.map(s => s.label), roles, conflicts, adjacent, example: example?.item };
  };
}

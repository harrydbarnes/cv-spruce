import { qualityChecks } from "@/lib/today";

export function CvReview({ cv, source }: { cv: string; source: string }) {
  if (!cv.trim()) return null;
  const issues = qualityChecks(cv, source);
  return (
    <details className="rounded-xl border bg-card p-4 text-sm print:hidden">
      <summary className="cursor-pointer font-semibold">CV quality check · {issues.length ? issues.length + " to review" : "No obvious issues"}</summary>
      <p className="my-2 text-xs text-muted-foreground">Local checks for weak wording, repetition, placeholders and new currency or percentage figures. Confirm all claims against your own records.</p>
      <ul className="list-disc space-y-2 pl-5 break-words">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>
    </details>
  );
}

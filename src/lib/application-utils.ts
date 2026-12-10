import { callStructuredAi } from "./ai-client";
import type { IndustryUpdate, ModelType, ThinkingLevel } from "./types";

export type ApplicationStatus =
  | "saved"
  | "drafting"
  | "applied"
  | "interviewing"
  | "offer"
  | "rejected"
  | "archived";

export interface CvVersionSnapshot {
  id: string;
  label: string;
  tailoredCv: string;
  coverLetter: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface ApplicationRecord {
  id: string;
  jobId?: string;
  company: string;
  roleTitle: string;
  location: string;
  salary?: string;
  jobUrl?: string;
  jobSpecText: string;
  status: ApplicationStatus;
  matchPercentage?: number;
  matchingHighlights: string[];
  missingSkills: string[];
  tailoredCv: string;
  coverLetter: string;
  interviewQna: Array<{ question: string; answer: string }>;
  industryUpdates: IndustryUpdate[];
  cvVersions: CvVersionSnapshot[];
  chatHistory: ChatMessage[];
  notes: string;
  appliedAt?: string;
  nextFollowUpAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const APPLICATION_STATUS_META: Array<{
  id: ApplicationStatus;
  label: string;
  description: string;
}> = [
  { id: "saved", label: "Saved", description: "Bookmarked roles to review" },
  { id: "drafting", label: "Drafting", description: "Tailoring CV & cover letter" },
  { id: "applied", label: "Applied", description: "Submitted & waiting" },
  { id: "interviewing", label: "Interviewing", description: "Active stages" },
  { id: "offer", label: "Offer", description: "Offer received" },
  { id: "rejected", label: "Rejected", description: "Closed / unsuccessful" },
  { id: "archived", label: "Archived", description: "Paused or withdrawn" },
];

/**
 * Returns true if the application has a follow-up date that is due now or overdue.
 */
export function isFollowUpDue(app: ApplicationRecord, now = new Date()): boolean {
  if (!app.nextFollowUpAt) return false;
  if (app.status === "archived" || app.status === "rejected" || app.status === "offer") {
    return false;
  }
  const dueTime = new Date(app.nextFollowUpAt).getTime();
  return !Number.isNaN(dueTime) && dueTime <= now.getTime();
}

/**
 * Returns true if an 'applied' role has had no status update for >= 7 days.
 */
export function isApplicationStale(
  app: ApplicationRecord,
  now = new Date(),
  staleDays = 7
): boolean {
  if (app.status !== "applied") return false;
  const ref = app.appliedAt || app.updatedAt;
  const diffMs = now.getTime() - new Date(ref).getTime();
  return diffMs >= staleDays * 24 * 60 * 60 * 1000;
}

/**
 * Refines either the tailored CV or cover letter via Bruce chat while strictly
 * remaining grounded in the candidate's verified profile facts.
 */
export async function refineDocumentWithBruce(params: {
  provider: ModelType;
  modelId?: string;
  thinkingLevel?: ThinkingLevel;
  apiKey: string;
  target: "cv" | "cover_letter";
  currentDocument: string;
  masterProfileText: string;
  jobSpecText: string;
  userInstruction: string;
}): Promise<{ updatedDocument: string; reply: string }> {
  const docLabel = params.target === "cv" ? "Tailored CV" : "Cover Letter";
  const systemPrompt = `You are Bruce, the CV Spruce career agent. The user wants to refine their ${docLabel} for a specific job application.
STRICT FACTUAL GROUNDING: Never invent roles, companies, dates, degrees, metrics, or skills not present in <verified_profile>.
Use UK English spelling.
Return JSON:
{
  "updatedDocument": "Full updated ${docLabel} in clean Markdown",
  "reply": "Brief 1-2 sentence confirmation explaining what you changed"
}`;

  const userPrompt = `<verified_profile>
${params.masterProfileText}
</verified_profile>

<job_specification>
${params.jobSpecText.slice(0, 6000)}
</job_specification>

<current_${params.target}>
${params.currentDocument}
</current_${params.target}>

<user_instruction>
${params.userInstruction}
</user_instruction>`;

  return callStructuredAi<{ updatedDocument: string; reply: string }>({
    provider: params.provider,
    modelId: params.modelId,
    thinkingLevel: params.thinkingLevel,
    apiKey: params.apiKey,
    systemPrompt,
    userPrompt,
    temperature: 0.4,
  });
}

/**
 * Triggers a clean browser download of a Markdown file.
 */
export function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".md") ? filename : `${filename}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Converts basic Markdown into clean semantic HTML for ATS-friendly PDF printing and live preview.
 */
export function markdownToPrintHtml(md: string): string {
  const escape = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;

  const formatInline = (text: string) =>
    escape(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      continue;
    }

    if (line.startsWith("### ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h3>${formatInline(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h2>${formatInline(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h1>${formatInline(line.slice(2))}</h1>`);
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${formatInline(line.slice(2))}</li>`);
    } else {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<p>${formatInline(line)}</p>`);
    }
  }

  if (inList) out.push("</ul>");
  return out.join("\n");
}

const STOP_WORDS = new Set([
  "about", "above", "across", "after", "again", "against", "almost", "along", "already", "also",
  "among", "another", "anyone", "around", "because", "before", "being", "between", "build",
  "building", "company", "could", "current", "degree", "deliver", "design", "develop", "drive",
  "ensure", "every", "excellent", "experience", "experienced", "first", "focus", "future",
  "great", "growth", "having", "helps", "highly", "ideal", "including", "industry", "inside",
  "joins", "knowledge", "large", "learn", "level", "looking", "major", "making", "manage",
  "mission", "month", "months", "needs", "offer", "office", "opportunity", "other", "people",
  "place", "please", "position", "possible", "preferred", "problems", "process", "product",
  "products", "proven", "provide", "quality", "related", "remote", "required", "requirements",
  "responsibilities", "results", "right", "roles", "salary", "scale", "service", "services",
  "share", "should", "similar", "since", "skills", "small", "solutions", "someone", "standards",
  "start", "strong", "support", "system", "systems", "teams", "technical", "technology", "their",
  "there", "these", "thing", "think", "those", "three", "through", "today", "together", "tools",
  "under", "understanding", "using", "values", "various", "where", "which", "while", "within",
  "without", "working", "works", "world", "would", "years", "youll", "youre", "yours",
]);

/**
 * Extracts high-signal keywords from a Job Specification and checks which ones
 * appear in the current Tailored CV so users can spot ATS keyword coverage live.
 */
export function extractAtsKeywordCoverage(
  jobSpecText: string,
  cvText: string,
  maxKeywords = 16
): { matched: string[]; missing: string[]; coveragePct: number } {
  if (!jobSpecText.trim()) return { matched: [], missing: [], coveragePct: 0 };

  const tokens = jobSpecText.match(/[A-Za-z][A-Za-z0-9.+#/-]{2,}/g) ?? [];
  const freq = new Map<string, { display: string; count: number }>();

  for (const raw of tokens) {
    const clean = raw.replace(/[.,/]+$/, "");
    const lower = clean.toLowerCase();
    if (lower.length < 3 || STOP_WORDS.has(lower)) continue;
    const isTechnicalOrProper =
      /[A-Z]/.test(clean[0]) || /[0-9.+#]/.test(clean) || clean.length >= 6;
    if (!isTechnicalOrProper) continue;

    const existing = freq.get(lower);
    if (existing) {
      existing.count += 1;
    } else {
      freq.set(lower, { display: clean, count: 1 });
    }
  }

  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, maxKeywords)
    .map(([lower, info]) => ({ lower, display: info.display }));

  if (topKeywords.length === 0) return { matched: [], missing: [], coveragePct: 0 };

  const cvLower = cvText.toLowerCase();
  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of topKeywords) {
    if (cvLower.includes(kw.lower)) {
      matched.push(kw.display);
    } else {
      missing.push(kw.display);
    }
  }

  const coveragePct = Math.round((matched.length / topKeywords.length) * 100);
  return { matched, missing, coveragePct };
}

export type PdfTheme = "classic" | "modern" | "compact" | "executive";

export const PDF_THEME_OPTIONS: Array<{ id: PdfTheme; label: string; description: string }> = [
  { id: "classic", label: "Classic ATS", description: "Clean sans-serif, crisp section dividers" },
  { id: "modern", label: "Modern Minimal", description: "Generous spacing, subtle accent bar" },
  { id: "compact", label: "Technical Compact", description: "Dense 1-page layout for engineers" },
  { id: "executive", label: "Executive Serif", description: "Editorial Georgia/serif typography" },
];

const PDF_THEME_CSS: Record<PdfTheme, string> = {
  classic: `
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #111; font-size: 10.5pt; line-height: 1.45; }
    h1 { font-size: 18pt; margin: 0 0 4px; letter-spacing: -0.01em; }
    h2 { font-size: 11.5pt; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #d4d4d4; padding-bottom: 3px; margin: 16px 0 8px; }
    h3 { font-size: 10.5pt; margin: 10px 0 2px; }
  `,
  modern: `
    body { font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18181b; font-size: 10pt; line-height: 1.55; }
    h1 { font-size: 20pt; font-weight: 700; margin: 0 0 6px; letter-spacing: -0.02em; border-left: 4px solid #111827; padding-left: 10px; }
    h2 { font-size: 10.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #3f3f46; margin: 18px 0 8px; }
    h3 { font-size: 10.5pt; font-weight: 600; margin: 10px 0 2px; }
  `,
  compact: `
    @page { margin: 11mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 9.5pt; line-height: 1.35; }
    h1 { font-size: 15.5pt; margin: 0 0 2px; }
    h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1.5px solid #0f172a; padding-bottom: 2px; margin: 11px 0 5px; }
    h3 { font-size: 9.8pt; margin: 7px 0 1px; }
    ul { margin: 2px 0 6px; padding-left: 15px; }
    li { margin-bottom: 2px; }
  `,
  executive: `
    body { font-family: Georgia, "Times New Roman", Times, serif; color: #1c1917; font-size: 10.5pt; line-height: 1.5; }
    h1 { font-size: 20pt; font-weight: normal; text-align: center; margin: 0 0 6px; letter-spacing: 0.02em; }
    h2 { font-size: 11pt; font-variant: small-caps; letter-spacing: 0.08em; border-bottom: 1px solid #a8a29e; padding-bottom: 3px; margin: 16px 0 8px; }
    h3 { font-size: 10.5pt; font-weight: bold; margin: 10px 0 2px; }
  `,
};

/**
 * Drafts a fact-grounded answer to a custom ATS application question
 * (e.g. "Why do you want to work here?" or "Tell us about a complex problem you solved").
 */
export async function draftApplicationAnswerWithBruce(params: {
  provider: ModelType;
  modelId?: string;
  thinkingLevel?: ThinkingLevel;
  apiKey: string;
  question: string;
  company: string;
  roleTitle: string;
  masterProfileText: string;
  careerStory: string;
  jobSpecText: string;
  tone?: "concise" | "detailed";
}): Promise<{ answer: string; keyPointsUsed: string[] }> {
  const lengthHint =
    params.tone === "detailed"
      ? "2-3 well-structured paragraphs (approx. 180-250 words)"
      : "1 concise, high-impact paragraph (approx. 80-130 words)";

  const systemPrompt = `You are Bruce, the CV Spruce career agent. Draft an authentic, human-sounding answer to a job application screening question for ${params.roleTitle} at ${params.company}.
STRICT FACTUAL GROUNDING: Only cite projects, roles, achievements, and skills explicitly present in <verified_profile> or <career_story>. Never invent experience.
Length: ${lengthHint}. Use UK English spelling. Avoid cliché AI phrasing.
Return JSON:
{
  "answer": "The ready-to-paste answer text",
  "keyPointsUsed": ["2-3 short bullets of which verified facts were highlighted"]
}`;

  const userPrompt = `<question>
${params.question}
</question>

<verified_profile>
${params.masterProfileText}
</verified_profile>

<career_story>
${params.careerStory}
</career_story>

<job_specification>
${params.jobSpecText.slice(0, 5000)}
</job_specification>`;

  return callStructuredAi<{ answer: string; keyPointsUsed: string[] }>({
    provider: params.provider,
    modelId: params.modelId,
    thinkingLevel: params.thinkingLevel,
    apiKey: params.apiKey,
    systemPrompt,
    userPrompt,
    temperature: 0.5,
  });
}

export interface MockInterviewEvaluation {
  score: number;
  strengths: string[];
  improvements: string[];
  refinedAnswer: string;
}

/**
 * Evaluates a candidate's live practice answer for a given interview question
 * using STAR framing and verified facts from their Master Profile.
 */
export async function evaluateMockInterviewAnswerWithBruce(params: {
  provider: ModelType;
  modelId?: string;
  thinkingLevel?: ThinkingLevel;
  apiKey: string;
  question: string;
  userAnswer: string;
  company: string;
  roleTitle: string;
  masterProfileText: string;
  jobSpecText: string;
}): Promise<MockInterviewEvaluation> {
  const systemPrompt = `You are Bruce, an executive UK interview coach. Evaluate the candidate's practice answer for ${params.roleTitle} at ${params.company} using STAR structure (Situation, Task, Action, Result) and factual grounding from <verified_profile>.
Use UK English spelling. Be constructive, specific, and never invent metrics not in their answer or profile.
Return JSON:
{
  "score": 8,
  "strengths": ["1-2 concrete things that worked well"],
  "improvements": ["1-2 specific gaps or STAR improvements"],
  "refinedAnswer": "A tightened, natural 1-paragraph version they can use"
}`;

  const userPrompt = `<question>
${params.question}
</question>

<candidate_answer>
${params.userAnswer}
</candidate_answer>

<verified_profile>
${params.masterProfileText}
</verified_profile>

<job_specification>
${params.jobSpecText.slice(0, 4000)}
</job_specification>`;

  return callStructuredAi<MockInterviewEvaluation>({
    provider: params.provider,
    modelId: params.modelId,
    thinkingLevel: params.thinkingLevel,
    apiKey: params.apiKey,
    systemPrompt,
    userPrompt,
    temperature: 0.4,
  });
}

export interface UkSalaryCoachPlan {
  targetRangeGuidance: string;
  leveragePoints: string[];
  totalCompLevers: string[];
  recruiterScript: string;
  counterOfferScript: string;
}

/**
 * Generates a UK-calibrated salary & total-comp negotiation brief for the target role.
 */
export async function generateUkSalaryCoachWithBruce(params: {
  provider: ModelType;
  modelId?: string;
  thinkingLevel?: ThinkingLevel;
  apiKey: string;
  company: string;
  roleTitle: string;
  location: string;
  listedSalary?: string;
  targetFloor: string;
  masterProfileText: string;
  jobSpecText: string;
}): Promise<UkSalaryCoachPlan> {
  const systemPrompt = `You are Bruce, a UK compensation & career negotiation coach. Prepare a practical UK salary & offer negotiation brief for ${params.roleTitle} at ${params.company} (${params.location || "UK"}).
Use UK market norms (GBP £, pension match, holiday allowance, hybrid flexibility, bonus/equity) and UK English spelling.
Return JSON:
{
  "targetRangeGuidance": "Brief 2-3 sentence assessment of positioning given listed salary and candidate target floor",
  "leveragePoints": ["2-3 verified strengths from their profile that justify upper-band comp"],
  "totalCompLevers": ["3-4 UK non-base levers to negotiate if base is capped (pension, sign-on, WFH/hybrid, L&D, review cycle)"],
  "recruiterScript": "Polite, confident UK script for handling 'What are your salary expectations?' early in the process",
  "counterOfferScript": "Polite, collaborative email template for negotiating once an initial offer arrives"
}`;

  const userPrompt = JSON.stringify({
    company: params.company,
    roleTitle: params.roleTitle,
    location: params.location,
    listedSalary: params.listedSalary || "Not listed",
    candidateTargetFloor: params.targetFloor || "Not specified",
    profileSummary: params.masterProfileText.slice(0, 3500),
    jobSpecExcerpt: params.jobSpecText.slice(0, 3500),
  });

  return callStructuredAi<UkSalaryCoachPlan>({
    provider: params.provider,
    modelId: params.modelId,
    thinkingLevel: params.thinkingLevel,
    apiKey: params.apiKey,
    systemPrompt,
    userPrompt,
    temperature: 0.4,
  });
}

/**
 * Opens an ATS-friendly monochrome print sheet so the user can Save as PDF
 * cleanly without any site chrome or neon background colors.
 */
export function printCleanDocument(
  title: string,
  markdownContent: string,
  theme: PdfTheme = "classic"
) {
  const win = window.open("", "_blank", "noopener,noreferrer,width=850,height=1000");
  if (!win) return;

  const bodyHtml = markdownToPrintHtml(markdownContent);
  const safeTitle = title.replace(/[<>&"]/g, "");

  win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { margin: 16mm; }
    body {
      background: #fff;
      max-width: 780px;
      margin: 0 auto;
      padding: 24px;
    }
    p { margin: 4px 0 8px; }
    ul { margin: 4px 0 10px; padding-left: 18px; }
    li { margin-bottom: 3px; }
    ${PDF_THEME_CSS[theme]}
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`);
  win.document.close();
  win.focus();
  win.print();
}

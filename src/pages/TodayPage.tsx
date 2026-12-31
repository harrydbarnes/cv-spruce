import { Folio } from "@/components/Folio";
import Footer from "@/components/Footer";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, ArrowUpRight, Bell, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CvReview } from "@/components/CvReview";
import { useApplications } from "@/hooks/use-applications";
import { useCareerProfile } from "@/hooks/use-career-profile";
import { useJobDiscovery } from "@/hooks/use-job-discovery";
import { useAiPreferences } from "@/hooks/use-ai-preferences";
import { usePersistentApiKey } from "@/hooks/use-persistent-api-key";
import { agenda, comparison, deadline } from "@/lib/today";
import { findMatchingApplication, isFollowUpDue, type ApplicationRecord } from "@/lib/application-utils";
import { profileToCvMarkdown } from "@/lib/profile-types";
import { titleSignals } from "@/lib/outcomes";
import { getModelOptionLabel } from "@/lib/constants";
import { callGeminiApi } from "@/lib/gemini-api";
import { callClaudeApi } from "@/lib/claude-api";
import { callOpenAiApi } from "@/lib/openai-api";
import type { AiResponse } from "@/lib/types";

const panel = "paper p-4 sm:p-5 space-y-3 min-w-0";
const link = "text-sm font-semibold underline underline-offset-4";
type Preview = { result: AiResponse; source: string; updated: string; model: string };

function RoleLink({ app }: { app: ApplicationRecord }) {
  return <Link className="flex items-center justify-between gap-2 py-1 font-semibold break-words" to={"/applications/" + app.id}>
    <span className="min-w-0">{app.roleTitle} · {app.company}</span><ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
  </Link>;
}

export default function TodayPage() {
  const { applications, updateApplication, loading } = useApplications();
  const { profile, loading: profileLoading } = useCareerProfile();
  const { jobs } = useJobDiscovery(profile);
  const { provider, modelId, thinkingLevel } = useAiPreferences();
  const key = { gemini: usePersistentApiKey("gemini"), openai: usePersistentApiKey("openai"), claude: usePersistentApiKey("claude") }[provider].apiKey;
  const [selected, select] = useState<string[]>([]);
  const [previews, setPreviews] = useState<Record<string, Preview>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const stopped = useRef(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => { stopped.current = true; window.clearInterval(timer); };
  }, []);

  const { shortlist, urgent, reminders } = agenda(applications, now);
  const signals = titleSignals(jobs, applications);
  const rank = (job: typeof jobs[number]) => (job.matchScore ?? 0) + signals(job.title).adjustment;
  const picks = jobs.filter(job => !["hidden", "disliked"].includes(job.feedback ?? "") &&
    !findMatchingApplication(job, applications)).sort((a,b) => rank(b) - rank(a)).slice(0,3);
  const chosen = shortlist.filter(app => selected.includes(app.id));
  const pending = chosen.filter(app => !previews[app.id] && app.jobSpecText.trim() && deadline(app, now) !== "Closing date passed");
  const source = profileToCvMarkdown(profile);
  const model = getModelOptionLabel(provider, modelId);

  async function prepare() {
    stopped.current = false;
    setNotice("");
    const call = { gemini: callGeminiApi, openai: callOpenAiApi, claude: callClaudeApi }[provider];
    for (const app of pending) {
      if (stopped.current) break;
      setBusy(app.id);
      setErrors(prev => ({ ...prev, [app.id]: "" }));
      try {
        const result = await call(key, source, app.jobSpecText, "", ["Precision"], "Middle", "Normal", modelId, thinkingLevel);
        if (!result.tailored_cv?.trim()) throw new Error("No CV returned. Please retry.");
        setPreviews(prev => ({ ...prev, [app.id]: { result, source, updated: app.updatedAt, model } }));
      } catch {
        setErrors(prev => ({ ...prev, [app.id]: "Could not prepare this role. Check the key, provider limits and connection, then retry." }));
      }
    }
    setBusy("");
  }

  function discard(id: string) {
    setPreviews(prev => { const next = { ...prev }; delete next[id]; return next; });
  }

  async function approve(app: ApplicationRecord, preview: Preview) {
    const r = preview.result;
    setBusy(app.id);
    try {
      const createdAt = new Date().toISOString();
      const snapshot = (label: string, tailoredCv: string, coverLetter: string) =>
        ({ id: crypto.randomUUID(), createdAt, label, tailoredCv, coverLetter, sent: false });
      const versions = [...app.cvVersions];
      if ((app.tailoredCv || app.coverLetter) && !versions.some(v => v.tailoredCv === app.tailoredCv && v.coverLetter === app.coverLetter))
        versions.unshift(snapshot("Before shortlist preparation", app.tailoredCv, app.coverLetter));
      const letter = r.cover_letter?.trim() || app.coverLetter;
      versions.unshift(snapshot("Shortlist · " + preview.model, r.tailored_cv, letter));
      await updateApplication(app.id, {
        status: "drafting", tailoredCv: r.tailored_cv, coverLetter: letter, cvVersions: versions,
        matchPercentage: r.match_percentage, matchingHighlights: r.matching_highlights ?? [],
        missingSkills: r.missing_skills ?? [], interviewQna: r.interview_qna ?? app.interviewQna,
        industryUpdates: r.industry_updates ?? app.industryUpdates,
      });
      discard(app.id);
      select(ids => ids.filter(id => id !== app.id));
      setNotice("Draft saved for " + app.roleTitle + " at " + app.company + ". Nothing has been submitted.");
    } catch {
      setNotice("Could not confirm the save. Check the Board before retrying.");
    } finally { setBusy(""); }
  }

  return <>
    <main id="main-content" tabIndex={-1} className="container mx-auto max-w-6xl space-y-5 px-4 py-7 pb-20 outline-none">
      <Folio label={now.toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long" })} title="Today">
        <p>{urgent.length || reminders.length
          ? urgent.length + " closing soon · " + reminders.length + " to follow up"
          : "No urgent deadlines or follow-ups. Ready to explore?"}</p>
        <div className="mt-4 flex flex-wrap gap-4 items-center">
          <Button asChild className="bg-hero-500 text-hero-800 hover:bg-hero-600"><Link to="/board?new=1">+ Add a role</Link></Button>
          <a href="#shortlist" className={link}>Shortlist ({shortlist.length})</a>
        </div>
      </Folio>
      {!loading && applications.length === 0 && jobs.length === 0 && (
        <section className="paper flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-bold">Get your workspace moving</h2>
            <p className="text-sm text-muted-foreground">
              Import your CV into your Master Profile or scan free job boards to populate Today.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button asChild size="sm">
              <Link to="/profile">Import CV into Profile</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/discover">Scan free job boards</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/">Quick Tailor a CV</Link>
            </Button>
          </div>
        </section>
      )}
      <div className="agenda grid gap-4 md:grid-cols-3">
        <section className={panel}>
          <h2 className="flex items-center gap-2 font-bold"><CalendarClock size={18} aria-hidden="true" /> Closing this week · {urgent.length}</h2>
          {urgent.map(app => <div key={app.id}><RoleLink app={app}/><p className="text-sm">{deadline(app, now)}</p></div>)}
          {!urgent.length && <p className="text-sm">No recorded deadlines in the next seven days. Set dates in Monitoring &amp; Notes.</p>}
        </section>
        <section className={panel}>
          <h2 className="flex items-center gap-2 font-bold"><Bell size={18} aria-hidden="true" /> Follow up · {reminders.length}</h2>
          {reminders.map(app => <div key={app.id}><RoleLink app={app}/><p className="text-sm">{isFollowUpDue(app, now) ? "Due " + app.nextFollowUpAt?.slice(0,10) : "Applied at least a week ago"}</p></div>)}
          {!reminders.length && <p className="text-sm">No reminders due. <Link className={link} to="/board">View your Board</Link></p>}
        </section>
        <section className={panel}>
          <h2 className="flex items-center gap-2 font-bold"><ListChecks size={18} aria-hidden="true" /> Recommended roles</h2>
          {picks.map(job => <Link key={job.id} className="block break-words text-sm hover:underline" to={"/discover?q=" + encodeURIComponent(job.title)}>
            <strong>{job.title}</strong> · {job.company} {job.matchScore != null && " · " + job.matchScore + "%"}
          </Link>)}
          {!picks.length && <p className="text-sm">Scan your feeds for new matches.</p>}
          <Link className={link} to="/discover">Discover jobs</Link>
        </section>
      </div>
      <section className={panel}>
        <h2 id="shortlist" className="text-xl font-bold">Your shortlist · {shortlist.length}</h2>
        <p className="text-sm">Select up to three saved roles or drafts to compare and prepare.</p>
        {!shortlist.length && !loading && <Link className={link} to="/discover">Save a job in Discover</Link>}
        <div className="max-h-80 divide-y overflow-auto">
          {shortlist.map(app => {
            const checkboxId = `shortlist-${app.id}`;
            return <div key={app.id} className="flex items-center gap-3 py-2">
              <div className="flex min-w-0 flex-1 items-center gap-3 py-1">
                <input id={checkboxId} type="checkbox" className="h-4 w-4 shrink-0" checked={selected.includes(app.id)}
                  disabled={!!busy || !!previews[app.id] || (selected.length >= 3 && !selected.includes(app.id))}
                  onChange={e => select(e.target.checked ? [...selected, app.id] : selected.filter(id => id !== app.id))}/>
                <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer break-words"><strong>{app.roleTitle}</strong> · {app.company}
                  <span className="block text-xs text-muted-foreground">{app.status === "saved" ? "Saved" : "Draft"} · {deadline(app, now) || "No closing date"}{!app.jobSpecText.trim() && " · Add a description to prepare"}</span>
                </label>
              </div>
              <Link className={link} to={"/applications/" + app.id}>Open</Link>
            </div>;
          })}
        </div>
      </section>
      {chosen.length > 0 && <>
        <section className={panel}>
          <h2 className="text-xl font-bold">Compare roles</h2>
          <p className="text-sm">These clues come from saved descriptions and documents. Check pay, working arrangements and requirements against the listing.</p>
          <div className="responsive-table-wrap" role="region" aria-labelledby="compare-roles-caption" tabIndex={0}>
            <table className="responsive-table text-left text-sm">
              <caption id="compare-roles-caption" className="sr-only">Side-by-side comparison of selected roles</caption>
              <thead>
                <tr>
                  <th scope="col" className="p-2">Factor</th>
                  {chosen.map(app => <th scope="col" className="min-w-40 max-w-64 break-words p-2" key={app.id}>{app.roleTitle} · {app.company}</th>)}
                </tr>
              </thead>
              <tbody>{comparison(chosen[0]).map(([label], i) => <tr key={label} className="border-t align-top">
                <th scope="row" className="py-3 pr-3 text-left">{label}</th>
                {chosen.map(app => <td key={app.id} data-label={`${app.roleTitle} · ${app.company}`} className="max-w-64 break-words p-2">{comparison(app)[i][1]}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-xl font-bold">Prepare for review</h2>
          <p className="text-sm">Send your Master Profile and each eligible description to {model}. One request per role, which may incur charges. Expired roles and missing descriptions are skipped. Previews are temporary until saved. Nothing is submitted.</p>
          {!source.trim() && <p><Link className={link} to="/profile">Complete your Master Profile first</Link></p>}
          {!key.trim() && (
            <p className="text-sm">
              <button
                type="button"
                className={link}
                onClick={() => window.dispatchEvent(new CustomEvent("cv-spruce-open-keys"))}
              >
                Add an AI API key to prepare drafts
              </button>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!!busy || loading || profileLoading || !source.trim() || !key.trim() || !pending.length} onClick={prepare}>
              {busy ? "Working…" : "Prepare drafts (" + pending.length + ")"}
            </Button>
            {busy && <Button variant="outline" onClick={() => { stopped.current = true; setNotice("Stopping after the current role."); }}>Stop after this role</Button>}
          </div>
          {chosen.map(app => {
            const preview = previews[app.id];
            if (!preview) return <p key={app.id} role="status" className="text-sm">{busy === app.id ? "Preparing " + app.roleTitle + " at " + app.company : errors[app.id] && app.company + ": " + errors[app.id]}</p>;
            const changed = preview.updated !== app.updatedAt || preview.source !== source;
            return <article key={app.id} className="space-y-3 rounded-xl border bg-background p-4">
              <h3 className="font-bold">{app.roleTitle} · {app.company}</h3>
              <CvReview cv={preview.result.tailored_cv} source={preview.source}/>
              {[["CV", preview.result.tailored_cv], ["Cover letter", preview.result.cover_letter]].map(([label,text]) =>
                text && <details key={label}><summary className="cursor-pointer font-semibold">{label}</summary>
                  <div className="max-h-96 overflow-auto whitespace-pre-wrap break-words py-3 text-sm">{text}</div></details>)}
              <p className="text-xs">Saving updates the Board draft, including match and interview material. Previous documents stay in version history.</p>
              {changed && <p role="alert">Inputs changed. Discard this preview and prepare again.</p>}
              <div className="flex flex-wrap gap-2">
                <Button disabled={!!busy || changed} onClick={() => approve(app, preview)}>Save to Board</Button>
                <Button disabled={!!busy} variant="outline" onClick={() => discard(app.id)}>Discard preview</Button>
              </div>
            </article>;
          })}
        </section>
      </>}
      {notice && <p className="rounded-xl border p-4" role="status">{notice}</p>}
    </main>
    <Footer />
  </>;
}

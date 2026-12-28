import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Vacancy } from "../../supabase/functions/treg-jobs/search";

export function TregSearch({ tracked, save }: {
  tracked: (job: Vacancy) => string | undefined;
  save: (job: Vacancy) => Promise<void>;
}) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [jobs, setJobs] = useState<Vacancy[]>([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    void supabase?.functions.invoke("treg-jobs", { body: { check: true } })
      .then(({ data }) => { if (active && data?.enabled) setEnabled(true); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  if (!enabled) return null;

  async function search() {
    if (!supabase || busy) return;
    setBusy(true);
    setJobs([]);
    setMessage("Searching LinkedIn…");
    try {
      const { data, error } = await supabase.functions.invoke("treg-jobs", { body: { query } });
      if (error || !Array.isArray(data?.jobs)) throw new Error();
      setJobs(data.jobs);
      setMessage(data.jobs.length ? data.jobs.length + " roles found" : "No results. Try a broader job title.");
    } catch {
      setMessage("Free search unavailable. Try again later or scan your usual watchers.");
    } finally { setBusy(false); }
  }

  return <details className="rounded-xl border bg-card p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Search LinkedIn with Treg Free</summary>
    <p className="my-2 text-muted-foreground">Only the words you enter go to Treg and its search provider. Use a role and location, without personal details. Free calls are limited.</p>
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void search(); }}>
      <Input aria-label="Job title and location" placeholder="Operations manager, London" className="min-w-0 flex-1 basis-48"
        value={query} maxLength={120} disabled={busy} onChange={e => setQuery(e.target.value)} />
      <Button disabled={busy || query.trim().length < 2}>Search for free</Button>
    </form>
    <p role="status" className="mt-2">{message}</p>
    {jobs.map(job => {
      const id = tracked(job);
      return <article key={job.url} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
          <a href={job.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{job.title}</a>
          <p>{[job.company, job.location].filter(Boolean).join(" · ")}</p>
        </div>
        {id ? <Link to={"/applications/" + id}>View on board</Link> :
          <Button variant="outline" onClick={() => void save(job)}>Save to board</Button>}
      </article>;
    })}
  </details>;
}

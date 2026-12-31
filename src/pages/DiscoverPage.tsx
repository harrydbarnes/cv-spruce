import { TregSearch } from "@/components/TregSearch";
import type { Vacancy } from "../../supabase/functions/treg-jobs/search";
import { careerFit } from "@/lib/career-fit";
import { sessionStorage } from "@/lib/workspace-storage";
import { useAuth } from "@/contexts/AuthContext";
import { accountKey } from "@/lib/account-storage";
import { titleSignals } from "@/lib/outcomes";
import { findMatchingApplication } from "@/lib/application-utils";
import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Compass,
  RefreshCw,
  Sparkles,
  Plus,
  Trash2,
  ThumbsUp,
  ThumbsDown,
  ExternalLink,
  MapPin,
  Building2,
  Loader2,
  SlidersHorizontal,
  ArrowRight,
  AlertCircle,
  Clock,
  Wand2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCareerProfile } from "@/hooks/use-career-profile";
import { useJobDiscovery } from "@/hooks/use-job-discovery";
import { useApplications } from "@/hooks/use-applications";
import { usePersistentApiKey } from "@/hooks/use-persistent-api-key";
import { useAiPreferences } from "@/hooks/use-ai-preferences";
import {
  JOB_SOURCE_LABELS,
  readBoardKey,
  ADZUNA_APP_ID_KEY,
  ADZUNA_APP_KEY_KEY,
  REED_API_KEY_KEY,
  type DiscoveredJob,
  type JobSource,
} from "@/lib/job-feeds";
import { computeScanCadence } from "@/lib/scan-cadence";
import type { ModelType } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { getSafeHttpUrl } from "@/lib/validation-utils";
import { Folio } from "@/components/Folio";
import Footer from "@/components/Footer";

const UK_QUICK_PRESETS: Array<{
  label: string;
  source: JobSource;
  slug?: string;
  query: string;
}> = [
  { label: "Monzo (UK)", source: "greenhouse", slug: "monzo", query: "" },
  { label: "Deliveroo (UK)", source: "greenhouse", slug: "deliveroo", query: "" },
  { label: "Synthesia (Ashby UK)", source: "ashby", slug: "synthesia", query: "" },
];

export default function DiscoverPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile, lastActiveAt, touchActivity, recordFeedbackSignal } = useCareerProfile();
  const {
    provider: scoreModel,
    modelId: activeModelId,
    thinkingLevel,
    setProvider: setScoreModel,
  } = useAiPreferences();

  useEffect(() => {
    void touchActivity();
  }, [touchActivity]);

  const scanCadence = useMemo(
    () => computeScanCadence(lastActiveAt, profile.preferences.searchStatus),
    [lastActiveAt, profile.preferences.searchStatus]
  );

  const {
    watchers,
    jobs,
    scanning,
    aiScoring,
    scanErrors,
    addWatcher,
    toggleWatcher,
    deleteWatcher,
    runScan,
    runAiDeepScore,
    setJobFeedback,
  } = useJobDiscovery(profile, (signal) => {
    void recordFeedbackSignal(signal);
  });
  const { user } = useAuth();
  const { applications, createApplication } = useApplications();
  const addingJob = useRef(new Set<string>());
  const [passReasonsJobId, setPassReasonsJobId] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newSource, setNewSource] = useState<JobSource>("remotive");
  const [newQuery, setNewQuery] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newLocation, setNewLocation] = useState("London");
  const [newRemoteOnly, setNewRemoteOnly] = useState(false);

  const [adzunaAppId, setAdzunaAppId] = useState(() =>
    typeof window !== "undefined" ? readBoardKey(accountKey(ADZUNA_APP_ID_KEY, user?.id)) || "" : ""
  );
  const [adzunaAppKey, setAdzunaAppKey] = useState(() =>
    typeof window !== "undefined" ? readBoardKey(accountKey(ADZUNA_APP_KEY_KEY, user?.id)) || "" : ""
  );
  const [reedApiKey, setReedApiKey] = useState(() =>
    typeof window !== "undefined" ? readBoardKey(accountKey(REED_API_KEY_KEY, user?.id)) || "" : ""
  );

  const [filterText, setFilterText] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [onlyRemote, setOnlyRemote] = useState(false);
  const [hideDisliked, setHideDisliked] = useState(true);

  const gemini = usePersistentApiKey("gemini");
  const openai = usePersistentApiKey("openai");
  const claude = usePersistentApiKey("claude");
  const activeKey = { gemini, openai, claude }[scoreModel].apiKey;

  const needsSlug = newSource === "greenhouse" || newSource === "lever" || newSource === "ashby";
  const isUkBoard = newSource === "adzuna" || newSource === "reed";

  const saveAdzunaKeys = () => {
    sessionStorage.setItem(accountKey(ADZUNA_APP_ID_KEY, user?.id), adzunaAppId.trim());
    sessionStorage.setItem(accountKey(ADZUNA_APP_KEY_KEY, user?.id), adzunaAppKey.trim());
    toast({
      title: "Adzuna UK Keys Saved",
      description: "Saved for this tab only for UK job board searches.",
    });
  };

  const saveReedKey = () => {
    sessionStorage.setItem(accountKey(REED_API_KEY_KEY, user?.id), reedApiKey.trim());
    toast({
      title: "Reed.co.uk Key Saved",
      description: "Saved for this tab only for Reed UK searches.",
    });
  };

  const handleAddWatcher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsSlug && !newSlug.trim()) {
      toast({
        title: "Company slug required",
        description: "Enter a company board slug (e.g. monzo, deliveroo, synthesia).",
        variant: "destructive",
      });
      return;
    }

    const label =
      newName.trim() ||
      (needsSlug
        ? `${newSlug.trim()} (${newSource})`
        : isUkBoard
          ? `${newQuery.trim() || "UK Roles"} • ${newLocation.trim() || "UK"} (${newSource})`
          : `${newQuery.trim() || "All"} on ${newSource}`);

    await addWatcher({
      name: label,
      source: newSource,
      query: newQuery.trim(),
      companySlug: needsSlug ? newSlug.trim() : undefined,
      location: isUkBoard ? newLocation.trim() : undefined,
      remoteOnly: newRemoteOnly,
      enabled: true,
    });

    setNewName("");
    setNewQuery("");
    setNewSlug("");
    toast({ title: "Watcher Added", description: `Ready to scan ${label}.` });
  };

  const handleScan = async () => {
    const found = await runScan();
    toast({
      title: "Scan Complete",
      description: `Scored ${found.length} roles against your Master Career Profile.`,
    });
  };

  const handleAiDeepScore = async () => {
    if (!activeKey.trim()) {
      toast({
        title: "API Key Needed",
        description: "Tap the 🔑 button in the top bar to add a Gemini, Claude, or OpenAI key.",
        variant: "destructive",
      });
      return;
    }
    try {
      await runAiDeepScore(scoreModel, activeKey, activeModelId, thinkingLevel);
      toast({
        title: "Bruce AI Ranking Updated",
        description: "Top roles have been deeply scored against your career story & feedback.",
      });
    } catch (err) {
      toast({
        title: "AI Scoring Failed",
        description: err instanceof Error ? err.message : "Could not score roles.",
        variant: "destructive",
      });
    }
  };

  const handleTrackJob = async (job: DiscoveredJob | Vacancy, status: "drafting" | "saved") => {
    const existing = findMatchingApplication(job, applications);
    if (existing) {
      if (status === "drafting") navigate("/applications/" + existing.id);
      return;
    }

    const key = JSON.stringify([job.company.trim().toLowerCase(), job.title.trim().toLowerCase()]);
    if (addingJob.current.has(key)) return;
    addingJob.current.add(key);

    try {
      const app = await createApplication({
        jobId: "id" in job ? job.id : undefined,
        company: job.company,
        roleTitle: job.title,
        location: job.location,
        salary: "salary" in job ? job.salary : undefined,
        jobUrl: getSafeHttpUrl(job.url) ?? undefined,
        jobSpecText: job.title + " at " + job.company + "\nLocation: " + job.location + "\n\n" + job.description,
        status,
        matchPercentage: "matchScore" in job ? job.matchScore : undefined,
        matchingHighlights: "matchReasons" in job ? job.matchReasons : [],
        missingSkills: "skillGaps" in job ? job.skillGaps : [],
      });
      if ("id" in job) await setJobFeedback(job, "saved");
      if (status === "drafting") navigate("/applications/" + app.id);
      else toast({ title: "Bookmarked", description: "Saved to your Application Board." });
    } catch {
      toast({ title: "Could not finish tracking this job", variant: "destructive" });
    } finally {
      addingJob.current.delete(key);
    }
  };

  const handleSyncFromProfile = async () => {
    const roles = profile.preferences.targetRoles.filter(Boolean);
    const locations = profile.preferences.preferredLocations.filter(Boolean);
    const remoteOnly = profile.preferences.workMode === "remote";

    if (roles.length === 0 && !profile.basics.headline.trim()) {
      toast({
        title: "Add Target Roles in Profile First",
        description: "Set your headline or target roles on the Profile tab so Bruce can build watchers for you.",
        variant: "destructive",
      });
      return;
    }

    const queries = roles.length > 0 ? roles.slice(0, 3) : [profile.basics.headline.trim()];
    const hasAdzuna = Boolean(adzunaAppId.trim() && adzunaAppKey.trim());
    const hasReed = Boolean(reedApiKey.trim());
    const chosenSource: JobSource = hasAdzuna ? "adzuna" : hasReed ? "reed" : "remotive";
    let added = 0;

    for (const q of queries) {
      const exists = watchers.some(
        (w) => w.query.toLowerCase() === q.toLowerCase() && w.source === chosenSource
      );
      if (exists) continue;
      await addWatcher({
        name: `${q}${locations[0] ? ` • ${locations[0]}` : ""}`,
        source: chosenSource,
        query: q,
        location: chosenSource === "adzuna" || chosenSource === "reed" ? locations[0] || "UK" : undefined,
        remoteOnly,
        enabled: true,
      });
      added += 1;
    }

    toast({
      title: added > 0 ? `Added ${added} Profile Watcher${added > 1 ? "s" : ""}` : "Watchers Already Synced",
      description: added > 0
        ? "Click 'Scan Watchers Now' to pull roles matching your Master Profile."
        : "Your current watchers already match your Profile target roles.",
    });
  };

  const [personalise, setPersonalise] = useState(true);
  const signals = useMemo(() => titleSignals(jobs, applications), [jobs, applications]);
  const [adjacentOnly, setAdjacentOnly] = useState(false);
  const [limit, setLimit] = useState(20);
  const ranked = useMemo(() => {
    const analyse = careerFit(profile);
    const rows = jobs.map(job => {
      const signal = signals(job.title);
      return { job, signal, fit: analyse(job), rank: (job.matchScore ?? 0) + signal.adjustment,
        search: [job.title, job.company, job.location, ...job.tags].join(" ").toLowerCase() };
    });
    return personalise ? rows.sort((a, b) => b.rank - a.rank) : rows;
  }, [profile, jobs, signals, personalise]);
  const query = filterText.trim().toLowerCase();
  const filtered = useMemo(() => ranked.filter(({ job, search }) =>
    !(hideDisliked && (job.feedback === "disliked" || job.feedback === "hidden"))
    && (!onlyRemote || job.remote) && search.includes(query)
  ), [ranked, query, onlyRemote, hideDisliked]);
  const adjacent = useMemo(() => filtered.filter(row => row.fit.adjacent), [filtered]);
  const visibleJobs = adjacentOnly ? adjacent : filtered;
  useEffect(() => setLimit(20), [query, onlyRemote, hideDisliked, adjacentOnly, personalise]);

  return (
    <div className="min-h-screen bg-background">
      <main id="main-content" tabIndex={-1} className="container mx-auto max-w-6xl space-y-6 px-4 py-8 pb-20 outline-none">
        {/* Header */}
        <Folio
          compact
          label={`Free watchers · Auto-scan ${scanCadence.label}`}
          title="Discover Jobs"
          actions={
            <>
              <a href="#watchers" className="py-2 text-sm font-semibold underline underline-offset-4 lg:hidden">Edit watchers</a>
              <Button variant="secondary" onClick={() => navigate("/profile?nextMove=1")}>Find my next move</Button>
              <Button onClick={handleScan} disabled={scanning} className="gap-2 bg-hero-500 text-hero-800 hover:bg-hero-600">
                {scanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                {scanning ? "Scanning Feeds..." : "Scan Watchers Now"}
              </Button>
              <div className="flex items-center gap-1.5">
                <Select value={scoreModel} onValueChange={(v) => setScoreModel(v as ModelType)}>
                  <SelectTrigger aria-label="AI scoring provider" className="h-10 w-28 bg-card text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gemini">Gemini</SelectItem>
                    <SelectItem value="claude">Claude</SelectItem>
                    <SelectItem value="openai">OpenAI</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="secondary"
                  onClick={handleAiDeepScore}
                  disabled={aiScoring || visibleJobs.length === 0}
                  className="gap-2"
                >
                  {aiScoring ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  AI Re-Rank
                </Button>
              </div>
            </>
          }
        >
          <p>
            Find roles that fit your profile — no API key needed to scan. {scanCadence.reason}.
          </p>
        </Folio>

        {/* Watchers Panel (below results on mobile, left sidebar on desktop) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card id="watchers" className="order-2 border-border bg-card lg:order-1 lg:col-span-1">
            <CardHeader>
              <CardTitle as="h2" className="flex items-center gap-2 text-lg">
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                Job Watchers ({watchers.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Watch open boards, UK Adzuna listings, or Greenhouse / Lever / Ashby company slugs (e.g. <code>monzo</code>, <code>deliveroo</code>, <code>synthesia</code>).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleSyncFromProfile()}
                className="w-full gap-1.5 text-xs font-semibold"
              >
                <Wand2 className="h-3.5 w-3.5 text-primary" />
                Sync from profile
              </Button>
              {/* UK Quick-Add Presets */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Quick-Add UK Company Boards
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {UK_QUICK_PRESETS.map((preset) => (
                    <Button
                      key={preset.label}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        void addWatcher({
                          name: preset.label,
                          source: preset.source,
                          companySlug: preset.slug,
                          query: preset.query,
                          remoteOnly: false,
                          enabled: true,
                        });
                        toast({ title: "Watcher Added", description: `Added ${preset.label}.` });
                      }}
                    >
                      + {preset.label}
                    </Button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddWatcher} className="space-y-3 rounded-xl border border-border bg-background/60 p-3">
                <div className="space-y-1">
                  <Label htmlFor="watcher-source" className="text-xs">Source</Label>
                  <Select value={newSource} onValueChange={(v) => setNewSource(v as JobSource)}>
                    <SelectTrigger id="watcher-source" className="bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="adzuna">{JOB_SOURCE_LABELS.adzuna}</SelectItem>
                      <SelectItem value="reed">{JOB_SOURCE_LABELS.reed}</SelectItem>
                      <SelectItem value="ashby">{JOB_SOURCE_LABELS.ashby}</SelectItem>
                      <SelectItem value="greenhouse">{JOB_SOURCE_LABELS.greenhouse}</SelectItem>
                      <SelectItem value="lever">{JOB_SOURCE_LABELS.lever}</SelectItem>
                      <SelectItem value="remotive">{JOB_SOURCE_LABELS.remotive}</SelectItem>
                      <SelectItem value="arbeitnow">{JOB_SOURCE_LABELS.arbeitnow}</SelectItem>
                      <SelectItem value="hn_yc">{JOB_SOURCE_LABELS.hn_yc}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {needsSlug && (
                  <div className="space-y-1">
                    <Label htmlFor="watcher-company-slug" className="text-xs">Company Board Slug</Label>
                    <Input
                      id="watcher-company-slug"
                      placeholder="e.g. monzo, deliveroo, synthesia"
                      value={newSlug}
                      onChange={(e) => setNewSlug(e.target.value)}
                      className="bg-background"
                    />
                  </div>
                )}

                {isUkBoard && (
                  <div className="space-y-2 rounded-lg border border-border bg-card/70 p-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="watcher-uk-location" className="text-xs">UK Location (e.g. London, Manchester, UK)</Label>
                      <Input
                        id="watcher-uk-location"
                        placeholder="London"
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        className="bg-background h-8 text-xs"
                      />
                    </div>
                    {newSource === "adzuna" ? (
                      <>
                        <p className="text-[11px] font-semibold text-muted-foreground">
                          Adzuna UK Free API Keys (this tab only)
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="space-y-1">
                            <Label htmlFor="adzuna-app-id" className="sr-only">Adzuna App ID</Label>
                            <Input
                              id="adzuna-app-id"
                              placeholder="App ID"
                              value={adzunaAppId}
                              onChange={(e) => setAdzunaAppId(e.target.value)}
                              className="bg-background h-8 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="adzuna-app-key" className="sr-only">Adzuna App Key</Label>
                            <Input
                              id="adzuna-app-key"
                              type="password"
                              autoComplete="off"
                              placeholder="App Key"
                              value={adzunaAppKey}
                              onChange={(e) => setAdzunaAppKey(e.target.value)}
                              className="bg-background h-8 text-xs"
                            />
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={saveAdzunaKeys}
                          className="h-7 w-full text-xs"
                        >
                          Save Adzuna UK Keys
                        </Button>
                      </>
                    ) : (
                      <>
                        <p className="text-[11px] font-semibold text-muted-foreground">
                          Reed.co.uk Free API Key (this tab only)
                        </p>
                        <Label htmlFor="reed-api-key" className="sr-only">Reed API Key</Label>
                        <Input
                          id="reed-api-key"
                          type="password"
                          autoComplete="off"
                          placeholder="Reed API Key"
                          value={reedApiKey}
                          onChange={(e) => setReedApiKey(e.target.value)}
                          className="bg-background h-8 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={saveReedKey}
                          className="h-7 w-full text-xs"
                        >
                          Save Reed UK Key
                        </Button>
                      </>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="watcher-keyword-filter" className="text-xs">Keyword Filter (optional)</Label>
                  <Input
                    id="watcher-keyword-filter"
                    placeholder="e.g. frontend, typescript, product"
                    value={newQuery}
                    onChange={(e) => setNewQuery(e.target.value)}
                    className="bg-background"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="watcher-label" className="text-xs">Watcher Label (optional)</Label>
                  <Input
                    id="watcher-label"
                    placeholder="e.g. Senior React Roles UK"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="bg-background"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Label htmlFor="new-remote" className="text-xs">
                    Remote only
                  </Label>
                  <Switch
                    id="new-remote"
                    checked={newRemoteOnly}
                    onCheckedChange={setNewRemoteOnly}
                  />
                </div>

                <Button type="submit" variant="outline" size="sm" className="w-full gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  Add Watcher
                </Button>
              </form>

              <div className="space-y-2">
                {watchers.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 p-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{w.name}</p>
                      <p className="truncate text-muted-foreground">
                        {w.source}
                        {w.companySlug ? ` • ${w.companySlug}` : ""}
                        {w.query ? ` • "${w.query}"` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Switch
                        checked={w.enabled}
                        onCheckedChange={() => void toggleWatcher(w.id)}
                        aria-label={`Toggle ${w.name}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={() => void deleteWatcher(w.id)}
                        aria-label={`Delete ${w.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Feed Results (shown first on mobile, right 2 columns on desktop) */}
          <div className="order-1 min-w-0 space-y-4 lg:order-2 lg:col-span-2">
            {user && import.meta.env.VITE_TREG_ENABLED === "true" && (
              <TregSearch key={user.id} tracked={job => findMatchingApplication(job, applications)?.id}
                save={job => handleTrackJob(job, "saved")} />
            )}
            {/* Filter bar */}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={personalise} onChange={e => setPersonalise(e.target.checked)} className="mt-1" />
              <span>Personalise order using saves, passes and application outcomes
                <span className="block text-xs text-muted-foreground">Shared title words move ranking by up to five points. Match scores stay unchanged.</span>
              </span>
            </label>
            <search aria-label="Filter discovered jobs" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
              <Input
                aria-label="Filter discovered roles"
                placeholder="Filter discovered roles..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="flex-1 min-w-[180px] bg-background"
              />
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={onlyRemote} onCheckedChange={setOnlyRemote} />
                Remote only
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={hideDisliked} onCheckedChange={setHideDisliked} />
                Hide passed
              </label>
            </search>

            {scanErrors.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Some watchers had issues:</p>
                  <ul className="list-disc pl-4">
                    {scanErrors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {(adjacent.length > 0 || adjacentOnly) && (
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-4">
                <Switch checked={adjacentOnly} onCheckedChange={setAdjacentOnly} />
                <span className="text-sm font-semibold">Explore other job titles ({adjacent.length})
                  <span className="block text-xs font-normal text-muted-foreground">Outside your target titles, mentioning at least two of your skills. Check the requirements before applying.</span>
                </span>
              </label>
            )}
            {visibleJobs.length === 0 && jobs.length > 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center">
                <p role="status">No roles match these filters.</p>
                <Button className="mt-3" onClick={() => {
                  setFilterText(""); setOnlyRemote(false); setHideDisliked(false); setAdjacentOnly(false);
                }}>Clear filters</Button>
              </div>
            ) : visibleJobs.length === 0 ? (
              <Card className="border-dashed border-border bg-card/60">
                <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                  <Compass className="mb-3 h-10 w-10 text-primary/70" />
                  <h2 className="text-lg font-semibold">No jobs scanned yet</h2>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Click <strong>Scan Watchers Now</strong> to pull fresh roles from Remotive, HN/YC, Arbeitnow, or your target company Greenhouse/Lever boards.
                  </p>
                  <Button onClick={handleScan} disabled={scanning} className="mt-4 gap-2">
                    <RefreshCw className="h-4 w-4" />
                    Scan Watchers Now
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                <h2 className="text-sm font-medium" role="status">Showing {Math.min(limit, visibleJobs.length)} of {visibleJobs.length} matching roles</h2>
                {visibleJobs.slice(0, limit).map(({ job, fit, signal }, idx) => {
                  const safeJobUrl = getSafeHttpUrl(job.url);
                  const existing = findMatchingApplication(job, applications);
                  const showSavedPassReasons = !hideDisliked && job.feedback === "disliked";
                  const showPassReasons = showSavedPassReasons || passReasonsJobId === job.id;
                  return (
                  <Card
                    key={job.id}
                    className={`${idx >= 3 ? "discover-job-card " : ""}[overflow-wrap:anywhere] border-border bg-card transition-shadow hover:neon-glow`}
                  >
                    <CardContent className="p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold leading-snug">{job.title}</h3>
                            <Badge variant="outline" className="text-[11px] uppercase">
                              {job.source}
                            </Badge>
                            {personalise && signal.adjustment !== 0 && (
                              <Badge variant="outline" className="whitespace-normal break-all">
                                Rank {signal.adjustment > 0 ? "+" : ""}{signal.adjustment} · {signal.matches.join(", ")}
                              </Badge>
                            )}
                            {existing && (
                              <Link to={"/applications/" + existing.id} className="rounded-full focus-visible:ring-2 focus-visible:ring-ring">
                                <Badge variant="secondary">On Board ({existing.status})</Badge>
                              </Link>
                            )}
                            {job.remote && (
                              <Badge variant="secondary" className="text-[11px]">
                                Remote
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1 font-medium text-foreground">
                              <Building2 className="h-3.5 w-3.5 text-primary" />
                              {job.company}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {job.location}
                            </span>
                            {job.salary && <span>{job.salary}</span>}
                          </div>
                        </div>

                        {typeof job.matchScore === "number" && (
                          <div className="flex shrink-0 flex-col items-center rounded-xl bg-background/70 px-3 py-1.5 text-center border border-border">
                            <span className="text-xl font-bold text-primary">
                              {job.matchScore}%
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Match
                            </span>
                          </div>
                        )}
                      </div>

                      {(fit.adjacent || fit.example || fit.conflicts.length > 0) && (
                        <div className="mt-3 space-y-2 rounded-lg bg-background/70 p-3 text-sm [overflow-wrap:anywhere]">
                          {fit.adjacent && <p><strong>Transferable skills:</strong> {fit.skills.slice(0, 5).join(", ")}</p>}
                          {fit.conflicts.length > 0 && <p><strong>Check your dealbreakers:</strong> {fit.conflicts.join(", ")}</p>}
                          {fit.example && <details>
                            <summary className="cursor-pointer py-1 font-medium">Verified example to use in your application</summary>
                            <p>{fit.example.action}</p>
                            <p className="mt-1 font-medium">{fit.example.result}</p>
                          </details>}
                        </div>
                      )}
                      {(job.matchReasons.length > 0 || job.skillGaps.length > 0) && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {job.matchReasons.map((r, idx) => (
                            <Badge
                              key={`r-${idx}`}
                              variant="secondary"
                              className="text-xs font-normal"
                            >
                              ✓ {r}
                            </Badge>
                          ))}
                          {job.skillGaps.map((g, idx) => (
                            <Badge
                              key={`g-${idx}`}
                              variant="outline"
                              className="text-xs font-normal opacity-80"
                            >
                              Gap: {g}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <p className="mt-3 line-clamp-2 text-xs text-card-foreground/80">
                        {job.description}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant={job.feedback === "liked" ? "default" : "ghost"}
                            onClick={() => void setJobFeedback(job, "liked")}
                            className="h-8 gap-1 text-xs"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            More like this
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={job.feedback === "disliked" ? "destructive" : "ghost"}
                            onClick={() => void setJobFeedback(job, "disliked")}
                            className="h-8 gap-1 text-xs"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            Pass
                          </Button>
                          {safeJobUrl && (
                            <a
                              href={safeJobUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-primary hover:underline"
                            >
                              Posting
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {!showSavedPassReasons && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-expanded={showPassReasons}
                              onClick={() => setPassReasonsJobId(showPassReasons ? null : job.id)}
                            >
                              Pass with reason
                            </Button>
                          )}
                          {!existing && (
                            <Button type="button" size="sm" variant="outline" onClick={() => void handleTrackJob(job, "saved")}>
                              Bookmark
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleTrackJob(job, "drafting")}
                            className="gap-1.5"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            Spruce &amp; Apply
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      {showPassReasons && (
                        <div role="group" aria-label="Optional pass reason" className="mt-2 flex flex-wrap gap-2">
                          {["Too senior", "Wrong stack", "Salary", "Location/Hybrid"].map((reason) => (
                            <Button
                              key={reason}
                              type="button"
                              size="sm"
                              variant={job.feedbackNote === reason ? "secondary" : "outline"}
                              aria-pressed={job.feedbackNote === reason}
                              onClick={() => {
                                setPassReasonsJobId(null);
                                void setJobFeedback(job, "disliked", reason);
                              }}
                            >
                              {reason}
                            </Button>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                  );
                })}
                {visibleJobs.length > limit && (
                  <Button variant="outline" className="min-h-11 w-full" onClick={() => setLimit(n => n + 20)}>
                    Show {Math.min(20, visibleJobs.length - limit)} more roles
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

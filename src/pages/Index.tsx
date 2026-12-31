import { localStorage } from "@/lib/workspace-storage";
import { useAuth } from "@/contexts/AuthContext";
import { accountKey } from "@/lib/account-storage";
import { Textarea } from "@/components/ui/textarea";
import { getModelOptionLabel } from "@/lib/constants";
import { JobPreferenceWarnings } from "@/components/cv-optimiser/JobPreferenceWarnings";
import { getSafeHttpUrl } from "@/lib/validation-utils";
import { useState, useCallback, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, UserCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Header from "@/components/cv-optimiser/Header";
import ApiKeyInput from "@/components/cv-optimiser/ApiKeyInput";
import FileUpload, { type SavedCV } from "@/components/cv-optimiser/FileUpload";
import JobSpecInput from "@/components/cv-optimiser/JobSpecInput";
import LoadingSkeleton from "@/components/cv-optimiser/LoadingSkeleton";
const ResultsDisplay = lazy(() => import("@/components/cv-optimiser/ResultsDisplay"));
import TailorSection from "@/components/cv-optimiser/TailorSection";
import GenerateButton from "@/components/cv-optimiser/GenerateButton";
import Footer from "@/components/Footer";
import ModelSelector from "@/components/cv-optimiser/ModelSelector";
const BatchTailor = lazy(() => import("@/components/cv-optimiser/BatchTailor"));
import {
  callGeminiApi,
  type TailorStyle,
  type CoverLetterStyle,
  type ApiWorkload
} from "@/lib/gemini-api";
import { callOpenAiApi } from "@/lib/openai-api";
import { callClaudeApi } from "@/lib/claude-api";
import { type AiResponse, type ModelType, type ThinkingLevel } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";
import { usePersistentApiKey } from "@/hooks/use-persistent-api-key";
import { useCareerProfile } from "@/hooks/use-career-profile";
import { profileToCvMarkdown } from "@/lib/profile-types";
import { useApplications } from "@/hooks/use-applications";
import { useAiPreferences } from "@/hooks/use-ai-preferences";

const EMPTY_ARRAY: string[] = [];

type ApiCaller = (
  apiKey: string,
  cvText: string,
  jobSpecText: string,
  keywords: string,
  styles: TailorStyle[],
  coverLetterStyle: CoverLetterStyle,
  apiWorkload: ApiWorkload,
  modelId?: string,
  thinkingLevel?: ThinkingLevel
) => Promise<AiResponse>;

const apiCallers: Record<ModelType, ApiCaller> = {
  gemini: callGeminiApi,
  openai: callOpenAiApi,
  claude: callClaudeApi,
};

const Index = () => {
  const { user } = useAuth();
  const {
    provider: selectedModel,
    modelId: selectedModelId,
    thinkingLevel,
    setProvider: handleProviderChange,
    setModelId: setSelectedModelId,
    setThinkingLevel,
  } = useAiPreferences();

  // While creating a custom hook for multiple keys would be cleaner,
  // calling usePersistentApiKey three times is simple and robust.
  // The overhead of 3 string states is negligible.
  const gemini = usePersistentApiKey("gemini");
  const openai = usePersistentApiKey("openai");
  const claude = usePersistentApiKey("claude");

  const currentApi = {
    gemini,
    openai,
    claude
  }[selectedModel];

  const [savedCVs, setSavedCVs] = useState<SavedCV[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem(accountKey("saved-cvs", user?.id));
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [saveCV, setSaveCV] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(accountKey("save-cv-pref", user?.id)) === "true";
  });
  const [editingCv, setEditingCv] = useState(false);
  const [cvDraft, setCvDraft] = useState("");
  const [cvText, setCvText] = useState("");
  const [currentFileName, setCurrentFileName] = useState<string | null>(null);
  const [rememberJobSpec, setRememberJobSpec] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(accountKey("remember-job-spec", user?.id)) === "true";
  });
  const [params] = useSearchParams();
  // Web Share providers may put a URL in text when they omit the URL field.
  const [clip] = useState(() => {
    const sharedText = params.get("text")?.trim() ?? "";
    const sharedUrl = getSafeHttpUrl(sharedText);
    return {
      url: getSafeHttpUrl(params.get("url")) ?? sharedUrl ?? "",
      spec: params.get("spec")?.trim() || (sharedUrl ? "" : sharedText),
      title: params.get("title")?.trim() ?? "",
      company: params.get("company")?.trim() ?? "",
    };
  });
  const [jobUrl, setJobUrl] = useState(clip.url);
  const [jobSpecText, setJobSpecText] = useState(() => {
    if (clip.spec || clip.url) return clip.spec;
    if (typeof window === "undefined") return "";
    const shouldRemember = localStorage.getItem(accountKey("remember-job-spec", user?.id)) === "true";
    return shouldRemember ? localStorage.getItem(accountKey("saved-job-spec", user?.id)) || "" : "";
  });
  const debouncedJobSpecText = useDebounce(jobSpecText, 500);
  const [keywords, setKeywords] = useState("");
  const [styles, setStyles] = useState<TailorStyle[]>(["Precision"]);
  const [coverLetterStyle, setCoverLetterStyle] = useState<CoverLetterStyle>("Middle");
  const [apiWorkload, setApiWorkload] = useState<ApiWorkload>("Normal");

  const [showGettingStarted, setShowGettingStarted] = useState(() => localStorage.getItem("cv-spruce-hide-start") !== "true");
  const [batchMode, setBatchMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState({ cvText, jobSpecText, jobUrl, selectedModel });
  const [results, setResults] = useState<AiResponse | null>(null);
  const [savedToBoard, setSavedToBoard] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveCompany, setSaveCompany] = useState("");
  const [saveRoleTitle, setSaveRoleTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const { profile } = useCareerProfile();
  const { createApplication } = useApplications();
  const masterProfileCv = useMemo(() => profileToCvMarkdown(profile), [profile]);


  useEffect(() => {
    localStorage.setItem(accountKey("save-cv-pref", user?.id), String(saveCV));
    if (!saveCV) {
      localStorage.removeItem(accountKey("saved-cvs", user?.id));
      setSavedCVs([]);
    }
  }, [saveCV, user?.id]);

  useEffect(() => {
    localStorage.setItem(accountKey("saved-cvs", user?.id), JSON.stringify(savedCVs));
  }, [savedCVs, user?.id]);

  useEffect(() => {
    localStorage.setItem(accountKey("remember-job-spec", user?.id), String(rememberJobSpec));
    if (rememberJobSpec) {
      localStorage.setItem(accountKey("saved-job-spec", user?.id), debouncedJobSpecText);
    } else {
      localStorage.removeItem(accountKey("saved-job-spec", user?.id));
    }
  }, [debouncedJobSpecText, rememberJobSpec, user?.id]);

  useEffect(() => {
    if (saveCV && savedCVs.length > 0 && !cvText && !currentFileName) {
      const sorted = savedCVs.toSorted((a, b) => b.date - a.date);
      const last = sorted[0];
      setCvText(last.content);
      setCurrentFileName(last.name);
    }
  }, []);

  // Memoized handlers to prevent child components (like FileUpload) from re-rendering
  // when unrelated state changes (e.g. typing in job spec)
  const handleCvExtracted = useCallback(
    (text: string, fileName: string) => {
      setCvText(text);
      setCurrentFileName(fileName || null);

      if (text && fileName && saveCV) {
        setSavedCVs((prev) => {
          const existingIndex = prev.findIndex((c) => c.name === fileName);
          const newCV = { name: fileName, content: text, date: Date.now() };
          if (existingIndex >= 0) {
            const newArr = [...prev];
            newArr[existingIndex] = newCV;
            return newArr;
          }
          return [...prev, newCV];
        });
      }
    },
    [saveCV]
  );

  const handleSelectCV = useCallback((cv: SavedCV) => {
    setCvText(cv.content);
    setCurrentFileName(cv.name);
  }, []);

  const handleDeleteCV = useCallback(
    (name: string) => {
      setSavedCVs((prev) => prev.filter((c) => c.name !== name));
      if (currentFileName === name) {
        setCvText("");
        setCurrentFileName(null);
      }
    },
    [currentFileName]
  );

  const handleError = useCallback(
    (message: string) => {
      setError(message);
      toast({ title: "Error", description: message, variant: "destructive" });
    },
    [toast]
  );

  const handleGenerate = async () => {
    setError(null);
    setResults(null);
    setSavedToBoard(false);
    setLoading(true);

    try {
      const apiKey = currentApi.apiKey;

      const data = await apiCallers[selectedModel](
        apiKey,
        cvText,
        jobSpecText,
        keywords,
        styles,
        coverLetterStyle,
        apiWorkload,
        selectedModelId,
        thinkingLevel
      );

      setSource({ cvText, jobSpecText, jobUrl, selectedModel });
      setResults(data);
      toast({ title: "Success", description: "Your optimised content is ready." });
    } catch (err: unknown) {
      handleError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenSaveDialog = useCallback(() => {
    if (!results) return;
    const firstLine =
      source.jobSpecText.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || "Target Role";
    const shared = source.jobUrl ? source.jobUrl === clip.url : source.jobSpecText === clip.spec;
    setSaveRoleTitle(((shared && clip.title) || firstLine).slice(0, 80));
    setSaveCompany(shared ? clip.company : "");
    setSaveDialogOpen(true);
  }, [results, source, clip]);

  const handleConfirmSaveToBoard = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!results) return;
      await createApplication({
        company: saveCompany.trim() || "Target Company",
        roleTitle: saveRoleTitle.trim() || "Target Role",
        jobSpecText: source.jobSpecText,
        jobUrl: source.jobUrl || undefined,
        status: "drafting",
        matchPercentage: results.match_percentage,
        matchingHighlights: results.matching_highlights,
        missingSkills: results.missing_skills,
        tailoredCv: results.tailored_cv,
        coverLetter: results.cover_letter ?? "",
        interviewQna: results.interview_qna ?? [],
        industryUpdates: results.industry_updates ?? [],
        cvVersions: [
          {
            id: `ver-${Date.now()}`,
            label: `Quick Tailor (${source.selectedModel.toUpperCase()})`,
            tailoredCv: results.tailored_cv,
            coverLetter: results.cover_letter ?? "",
            createdAt: new Date().toISOString(),
          },
        ],
      });
      setSaveDialogOpen(false);
      setSavedToBoard(true);
      toast({
        title: "Saved to Application Board",
        description: "Track status, refine with Bruce, and export PDF from the Board tab.",
      });
    },
    [results, saveCompany, saveRoleTitle, source, createApplication, toast]
  );

  // Stable handler pattern to prevent GenerateButton re-renders
  const handleGenerateRef = useRef<typeof handleGenerate>();
  handleGenerateRef.current = handleGenerate;

  const onGenerate = useCallback(() => {
    // The ref is always populated during render, so it's safe to use the non-null assertion.
    handleGenerateRef.current!();
  }, []);

  // Derived state for missing requirements.
  // Using a string key to ensure stable array reference when contents are identical
  // (prevents re-renders of GenerateButton when typing in inputs that don't change validity).
  const missingReqsKey = [
    !currentApi.apiKey.trim() ? "API Key" : "",
    editingCv ? "Confirm CV edits" : !cvText.trim() ? "CV" : "",
    !jobSpecText.trim() ? "Job Specification" : "",
  ]
    .filter(Boolean)
    .join("|");

  const missingRequirements = useMemo(() => {
    return missingReqsKey ? missingReqsKey.split("|") : EMPTY_ARRAY;
  }, [missingReqsKey]);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" tabIndex={-1} className="container mx-auto max-w-3xl px-4 pb-20 lg:max-w-5xl outline-none">
        {showGettingStarted && (
          <section aria-label="Getting started" className="paper mb-5 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-foreground">
                  New here? Start free in local mode — no sign-up required.
                </p>
                <p className="text-xs text-muted-foreground">
                  Profile, Discover, and Board are 100% free. Add a free Gemini key when you&apos;re ready to tailor with Bruce.
                </p>
              </div>
              <button
                className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                type="button"
                onClick={() => {
                  localStorage.setItem("cv-spruce-hide-start", "true");
                  setShowGettingStarted(false);
                }}
              >
                Dismiss
              </button>
            </div>
            <ol className="mt-3 grid gap-2 sm:grid-cols-3">
              <li>
                <Link to="/profile" className="block rounded-xl border border-border bg-background/70 p-3 transition-colors hover:border-primary/60">
                  <span className="text-xs font-semibold text-primary">1. Build your Profile</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Import your CV once (free)</span>
                </Link>
              </li>
              <li>
                <Link to="/discover" className="block rounded-xl border border-border bg-background/70 p-3 transition-colors hover:border-primary/60">
                  <span className="text-xs font-semibold text-primary">2. Discover roles</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Scan open &amp; UK boards (free)</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("cv-spruce-open-keys"))}
                  className="block w-full rounded-xl border border-border bg-background/70 p-3 text-left transition-colors hover:border-primary/60"
                >
                  <span className="text-xs font-semibold text-primary">3. Add a free AI key</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Tailor CVs &amp; track on your Board</span>
                </button>
              </li>
            </ol>
          </section>
        )}

        {/* Input section */}
        <motion.section
          className="paper space-y-5 p-4 md:p-6"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Tailoring mode" className="flex rounded-2xl bg-muted p-1">

            <Button type="button" aria-pressed={!batchMode} variant={!batchMode ? "default" : "ghost"} onClick={() => setBatchMode(false)}>One job</Button>
            <Button type="button" aria-pressed={batchMode} variant={batchMode ? "default" : "ghost"} onClick={() => setBatchMode(true)}>Multiple jobs</Button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-medium" aria-label="Preparation checklist">
            {[
              { label: "CV", ready: !!cvText.trim() && !editingCv, id: "cv-input" },
              ...(batchMode ? [] : [{ label: "Job", ready: !!jobSpecText.trim(), id: "role-input" }]),
              { label: "API key", ready: !!currentApi.apiKey.trim(), id: "ai-options" },
            ].map(step => <button key={step.id} type="button" className="rounded-lg px-2 py-2 hover:bg-muted" onClick={() => {
              if (step.id === "ai-options" && !step.ready) {
                window.dispatchEvent(new CustomEvent("cv-spruce-open-keys"));
                return;
              }
              const target = document.getElementById(step.id);
              if (target instanceof HTMLDetailsElement) target.open = true;
              target?.scrollIntoView({ block: "start" });
              const input = step.id === "ai-options" ? "#api-key" : "textarea, input[type=url]";
              const focus = target?.querySelector<HTMLElement>(input) ?? target?.querySelector<HTMLElement>("button:not([role=switch])");
              focus?.focus();
            }}>
              <span aria-hidden className="mr-1 text-primary">{step.ready ? "✓" : "○"}</span>
              {step.label}<span className="sr-only">{step.ready ? " ready" : " required"}</span>
            </button>)}
          </div>
          </div>
          <div className={batchMode ? "grid gap-6" : "grid gap-5 md:grid-cols-2"}>
            <div id="cv-input" className="min-w-0 space-y-2 rounded-xl bg-background p-3 sm:p-4">
              {masterProfileCv.trim().length > 0 && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs"
                    onClick={() => {
                      setCvText(masterProfileCv);
                      setCurrentFileName("Master Career Profile");
                      toast({
                        title: "Loaded Master Profile",
                        description: "Using your verified career profile facts for tailoring.",
                      });
                    }}
                  >
                    <UserCircle2 className="h-3.5 w-3.5 text-primary" />
                    Use Master Profile
                  </Button>
                </div>
              )}
              <FileUpload
                label="Upload Your CV"
                onTextExtracted={handleCvExtracted}
                onError={handleError}
                saveCV={saveCV}
                onSaveCVChange={setSaveCV}
                savedCVs={savedCVs}
                onSelectCV={handleSelectCV}
                onDeleteCV={handleDeleteCV}
                fileName={currentFileName}
                selectedModel={selectedModel}
              />
              {editingCv ? (
                <div className="space-y-2">
                  <Textarea aria-label="CV text" autoFocus className="min-h-52" value={cvDraft}
                    placeholder="Paste your CV here" onChange={e => setCvDraft(e.target.value)} />
                  <p className="text-xs text-muted-foreground">Changes apply to this session only. Saved files and your profile stay unchanged.</p>
                  <div className="flex gap-2">
                    <Button type="button" disabled={!cvDraft.trim()} onClick={() => {
                      setCvText(cvDraft.trim());
                      setCurrentFileName("CV text (this session)");
                      setEditingCv(false);
                      setCvDraft("");
                    }}>Use this CV</Button>
                    <Button variant="outline" type="button" onClick={() => {
                      setEditingCv(false);
                      setCvDraft("");
                    }}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="outline" className="w-full" onClick={() => {
                  setCvDraft(cvText);
                  setEditingCv(true);
                }}>{cvText ? "Review or edit CV text" : "Paste CV text"}</Button>
              )}
            </div>

            {!batchMode && (
              <div id="role-input" className="min-w-0 space-y-3 rounded-xl bg-background p-3 sm:p-4">
                <JobSpecInput
                  value={jobSpecText}
                  onChange={text => {
                    setJobSpecText(text);
                    setJobUrl("");
                  }}
                  onImportedUrl={setJobUrl}
                  onError={handleError}
                  rememberJobSpec={rememberJobSpec}
                  onRememberChange={setRememberJobSpec}
                  initialUrl={clip.url}
                />
                <JobPreferenceWarnings spec={jobSpecText} preferences={profile.preferences} />
              </div>
            )}
          </div>

          <details id="ai-options" className="rounded-xl border p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              AI settings · {getModelOptionLabel(selectedModel, selectedModelId)}
              <span className="block mt-1 text-xs font-normal text-muted-foreground">
                {currentApi.apiKey.trim() ? "Key entered · Change provider or key" : "Add your API key to generate with Gemini, Claude or ChatGPT"}
              </span>
            </summary>
            <div className="mt-4 space-y-4">
              <ModelSelector
                selectedModel={selectedModel}
                onModelChange={handleProviderChange}
                selectedModelId={selectedModelId}
                onModelIdChange={setSelectedModelId}
                thinkingLevel={thinkingLevel}
                onThinkingLevelChange={setThinkingLevel}
                apiWorkload={apiWorkload}
              />

              <ApiKeyInput
                value={currentApi.apiKey}
                onChange={currentApi.setApiKey}
                saveKey={currentApi.saveKey}
                onSaveKeyChange={currentApi.setSaveKey}
                provider={selectedModel}
              />
            </div>
          </details>
          <details className="rounded-xl border bg-background/40 p-4">
            <summary className="cursor-pointer text-sm font-semibold">Customise output · Keywords, writing style and workload</summary>
            <div className="mt-4">
              <TailorSection
                keywords={keywords}
                setKeywords={setKeywords}
                selectedStyles={styles}
                setSelectedStyles={setStyles}
                coverLetterStyle={coverLetterStyle}
                setCoverLetterStyle={setCoverLetterStyle}
                apiWorkload={apiWorkload}
                setApiWorkload={setApiWorkload}
              />
            </div>
          </details>

          {batchMode && (
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading multi-job workspace...</p>}>
              <BatchTailor
                apiKey={currentApi.apiKey}
                provider={selectedModel}
                modelId={selectedModelId}
                thinkingLevel={thinkingLevel}
                cvText={editingCv ? "" : cvText}
                preferences={profile.preferences}
                generate={(spec) => apiCallers[selectedModel](currentApi.apiKey, cvText, spec, keywords, styles, coverLetterStyle, apiWorkload, selectedModelId, thinkingLevel)}
                save={async (job, result, groupLabel) => {
                  await createApplication({
                    company: job.company.trim() || "Target Company",
                    roleTitle: job.title.trim() || "Target Role",
                    jobUrl: job.url.trim() || undefined, jobSpecText: job.text, status: "drafting",
                    matchPercentage: result.match_percentage, matchingHighlights: result.matching_highlights, missingSkills: result.missing_skills,
                    tailoredCv: result.tailored_cv, coverLetter: result.cover_letter ?? "", interviewQna: result.interview_qna ?? [], industryUpdates: result.industry_updates ?? [],
                    notes: [job.postedDate && `Posted: ${job.postedDate}`, job.closingDate && `Closing: ${job.closingDate}`].filter(Boolean).join("\n"),
                    cvVersions: [{ id: crypto.randomUUID(), label: groupLabel, tailoredCv: result.tailored_cv, coverLetter: result.cover_letter ?? "", createdAt: new Date().toISOString() }],
                  });
                  toast({ title: "Saved to Application Board", description: "Your job and tailored results have been saved." });
                }}
              />
            </Suspense>
          )}

          {/* Error banner */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Generate button */}
          {!batchMode && <div className="w-full">
            <GenerateButton
              loading={loading}
              missingRequirements={missingRequirements}
              onGenerate={onGenerate}
            />
          </div>}
        </motion.section>

        {/* Output section */}
        {!batchMode && <section className="mt-10">
          {results && (source.cvText !== cvText || source.jobSpecText !== jobSpecText) && (
            <p role="status" className="mb-4 rounded-xl border p-4 text-sm">
              These results use your previous inputs. Generate again to include your changes.
            </p>
          )}
          <AnimatePresence mode="wait">
            {loading && (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                <LoadingSkeleton />
              </motion.div>
            )}

            {results && !loading && (
              <motion.div
                key="results"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                <Suspense fallback={<p role="status">Opening your documents…</p>}>
                <ResultsDisplay
                  data={results}
                  originalCvText={source.cvText}
                  onSaveToBoard={handleOpenSaveDialog}
                  savedToBoard={savedToBoard}
                />
                </Suspense>
              </motion.div>
            )}
          </AnimatePresence>
        </section>}
      </main>

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="sm:max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle>Save to Application Board</DialogTitle>
            <DialogDescription className="text-xs">
              Name this application so it&apos;s easy to spot on your Kanban board.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmSaveToBoard} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="quick-save-company">Company Name</Label>
              <Input
                id="quick-save-company"
                required
                placeholder="e.g. Monzo"
                value={saveCompany}
                onChange={(e) => setSaveCompany(e.target.value)}
                className="bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quick-save-role">Role Title</Label>
              <Input
                id="quick-save-role"
                required
                placeholder="e.g. Senior Frontend Engineer"
                value={saveRoleTitle}
                onChange={(e) => setSaveRoleTitle(e.target.value)}
                className="bg-background"
              />
            </div>
            <Button type="submit" className="w-full">
              Save Application
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
};

export default Index;

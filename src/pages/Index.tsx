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
import ResultsDisplay from "@/components/cv-optimiser/ResultsDisplay";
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
      const saved = localStorage.getItem("saved-cvs");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [saveCV, setSaveCV] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("save-cv-pref") === "true";
  });
  const [cvText, setCvText] = useState("");
  const [currentFileName, setCurrentFileName] = useState<string | null>(null);
  const [rememberJobSpec, setRememberJobSpec] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("remember-job-spec") === "true";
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
  const [jobSpecText, setJobSpecText] = useState(() => {
    if (clip.spec || clip.url) return clip.spec;
    if (typeof window === "undefined") return "";
    const shouldRemember = localStorage.getItem("remember-job-spec") === "true";
    return shouldRemember ? localStorage.getItem("saved-job-spec") || "" : "";
  });
  const debouncedJobSpecText = useDebounce(jobSpecText, 500);
  const [keywords, setKeywords] = useState("");
  const [styles, setStyles] = useState<TailorStyle[]>(["Precision"]);
  const [coverLetterStyle, setCoverLetterStyle] = useState<CoverLetterStyle>("Middle");
  const [apiWorkload, setApiWorkload] = useState<ApiWorkload>("Normal");

  const [showGettingStarted, setShowGettingStarted] = useState(() => localStorage.getItem("cv-spruce-hide-start") !== "true");
  const [batchMode, setBatchMode] = useState(false);
  const [loading, setLoading] = useState(false);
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
    localStorage.setItem("save-cv-pref", String(saveCV));
    if (!saveCV) {
      localStorage.removeItem("saved-cvs");
      setSavedCVs([]);
    }
  }, [saveCV]);

  useEffect(() => {
    localStorage.setItem("saved-cvs", JSON.stringify(savedCVs));
  }, [savedCVs]);

  useEffect(() => {
    localStorage.setItem("remember-job-spec", String(rememberJobSpec));
    if (rememberJobSpec) {
      localStorage.setItem("saved-job-spec", debouncedJobSpecText);
    } else {
      localStorage.removeItem("saved-job-spec");
    }
  }, [debouncedJobSpecText, rememberJobSpec]);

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
      jobSpecText.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || "Target Role";
    setSaveRoleTitle((clip.title || firstLine).slice(0, 80));
    setSaveCompany(clip.company);
    setSaveDialogOpen(true);
  }, [results, jobSpecText, clip.title, clip.company]);

  const handleConfirmSaveToBoard = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!results) return;
      await createApplication({
        company: saveCompany.trim() || "Target Company",
        roleTitle: saveRoleTitle.trim() || "Target Role",
        jobSpecText,
        jobUrl: clip.url || undefined,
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
            label: `Quick Tailor (${selectedModel.toUpperCase()})`,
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
    [results, saveCompany, saveRoleTitle, jobSpecText, clip.url, createApplication, selectedModel, toast]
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
    !cvText.trim() ? "CV Upload" : "",
    !jobSpecText.trim() ? "Job Specification" : "",
  ]
    .filter(Boolean)
    .join("|");

  const missingRequirements = useMemo(() => {
    return missingReqsKey ? missingReqsKey.split("|") : EMPTY_ARRAY;
  }, [missingReqsKey]);

  return (
    <div className="min-h-screen bg-background">
      <Header selectedModel={selectedModel} selectedModelId={selectedModelId} />

      <main id="main-content" className="container mx-auto max-w-3xl px-4 pb-20 lg:max-w-5xl">
        {showGettingStarted && <section aria-label="Getting started" className="mb-6 rounded-2xl border bg-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Start wherever you are</h2><p className="text-sm text-muted-foreground">Build your profile, explore roles or tailor an application. You can skip any step.</p></div><button className="text-xs underline" type="button" onClick={() => { localStorage.setItem("cv-spruce-hide-start", "true"); setShowGettingStarted(false); }}>Dismiss</button></div>
          <div className="flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link to="/profile">1. Add your CV or profile</Link></Button><Button asChild size="sm" variant="outline"><Link to="/profile?nextMove=1">2. Explore job ideas</Link></Button><Button asChild size="sm" variant="outline"><Link to="/discover">3. Find jobs</Link></Button><Button asChild size="sm" variant="outline"><Link to="/board">4. Track applications</Link></Button></div>
          <p className="text-xs text-muted-foreground">Already have a job in mind? Use Quick Tailor below. AI features need your own API key.</p>
        </section>}
        {/* Input section */}
        <motion.section
          className="space-y-6 rounded-2xl border border-border bg-card p-6 md:p-8 shadow-sm"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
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

          <div role="group" aria-label="Tailoring mode" className="flex flex-wrap gap-2">
            <Button type="button" aria-pressed={!batchMode} variant={!batchMode ? "default" : "outline"} onClick={() => setBatchMode(false)}>One job</Button>
            <Button type="button" aria-pressed={batchMode} variant={batchMode ? "default" : "outline"} onClick={() => setBatchMode(true)}>Multiple jobs</Button>
          </div>

          <div className={batchMode ? "grid gap-6" : "grid gap-6 lg:grid-cols-2 lg:items-start"}>
            <div className="min-w-0 space-y-2">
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
                description="Upload your current CV to be optimised for the target role."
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
            </div>

            {!batchMode && (
              <div className="space-y-3">
                <JobSpecInput
                  value={jobSpecText}
                  onChange={setJobSpecText}
                  onError={handleError}
                  rememberJobSpec={rememberJobSpec}
                  onRememberChange={setRememberJobSpec}
                  initialUrl={clip.url}
                />
                <JobPreferenceWarnings spec={jobSpecText} preferences={profile.preferences} />
              </div>
            )}
          </div>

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

          {batchMode && (
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading multi-job workspace...</p>}>
              <BatchTailor
                apiKey={currentApi.apiKey}
                provider={selectedModel}
                modelId={selectedModelId}
                thinkingLevel={thinkingLevel}
                cvText={cvText}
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
                <ResultsDisplay
                  data={results}
                  originalCvText={cvText}
                  onSaveToBoard={handleOpenSaveDialog}
                  savedToBoard={savedToBoard}
                />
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

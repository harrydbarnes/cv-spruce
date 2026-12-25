import { Link } from "react-router-dom";
import { useState } from "react";
import {
  UserCircle2,
  Sparkles,
  Plus,
  Trash2,
  Upload,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  Save,
  Briefcase,
  GraduationCap,
  Code2,
  Brain,
  Download,
  HardDrive,
  MessageCircle,
} from "lucide-react";
import { downloadWorkspaceBackup, restoreWorkspaceBackup } from "@/lib/workspace-backup";
import { NextMoveDialog } from "@/components/profile/NextMoveDialog";
import { BruceInterviewDialog } from "@/components/profile/BruceInterviewDialog";
import { useAiPreferences } from "@/hooks/use-ai-preferences";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useCareerProfile } from "@/hooks/use-career-profile";
import { usePersistentApiKey } from "@/hooks/use-persistent-api-key";
import { extractTextFromFile } from "@/lib/extract-text";
import {
  parseCvToProfileWithAi,
  type CareerProfile,
  type WorkModePreference,
} from "@/lib/profile-types";
import type { ModelType } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import Footer from "@/components/Footer";

const csvToList = (val: string) =>
  val
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export default function ProfilePage() {
  const { profile, saving, strength, updateProfile, removeFeedbackSignal } = useCareerProfile();
  const { user } = useAuth();
  const { toast } = useToast();
  const {
    provider: importModel,
    modelId: activeModelId,
    thinkingLevel,
    setProvider: setImportModel,
  } = useAiPreferences();

  const [draft, setDraft] = useState<CareerProfile>(profile);
  const [syncedProfileRef, setSyncedProfileRef] = useState(profile);
  if (profile !== syncedProfileRef) {
    setSyncedProfileRef(profile);
    setDraft(profile);
  }

  const [interviewOpen, setInterviewOpen] = useState(false);
  const [nextMoveOpen, setNextMoveOpen] = useState(() => new URLSearchParams(window.location.search).get("nextMove") === "1");
  const gemini = usePersistentApiKey("gemini");
  const openai = usePersistentApiKey("openai");
  const claude = usePersistentApiKey("claude");
  const activeKey = { gemini, openai, claude }[importModel].apiKey;

  const [importing, setImporting] = useState(false);
  const [skillInput, setSkillInput] = useState("");
  const [targetRoleInput, setTargetRoleInput] = useState("");
  const [locationInput, setLocationInput] = useState("");
  const [dealbreakerInput, setDealbreakerInput] = useState("");

  const evidence = Array.isArray(draft.preferences.evidence) ? draft.preferences.evidence : [];
  const setEvidence = (items: typeof evidence) => setDraft(prev => ({
    ...prev, preferences: { ...prev.preferences, evidence: items },
  }));

  const handleSave = async () => {
    await updateProfile(draft);
    toast({
      title: "Master Profile Saved",
      description: "Bruce will use these verified facts for all future CV tailoring & job matching.",
    });
  };

  const handleImportCvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setImporting(true);
    try {
      const rawText = await extractTextFromFile(file);
      if (!activeKey.trim()) {
        // Still store raw CV text even without an API key
        const updated = { ...draft, rawCvText: rawText };
        setDraft(updated);
        await updateProfile(updated);
        toast({
          title: "CV Text Stored",
          description: "Tap the 🔑 button in the top bar to add an AI key for auto-extraction.",
        });
        return;
      }

      const extracted = await parseCvToProfileWithAi(
        importModel,
        activeKey,
        rawText,
        activeModelId,
        thinkingLevel
      );
      const merged: CareerProfile = {
        ...draft,
        basics: { ...draft.basics, ...(extracted.basics ?? {}) },
        summary: extracted.summary || draft.summary,
        experience: extracted.experience?.length ? extracted.experience : draft.experience,
        skills: extracted.skills?.length ? extracted.skills : draft.skills,
        projects: extracted.projects?.length ? extracted.projects : draft.projects,
        education: extracted.education?.length ? extracted.education : draft.education,
        certifications: extracted.certifications?.length
          ? extracted.certifications
          : draft.certifications,
        rawCvText: rawText,
      };
      setDraft(merged);
      await updateProfile(merged);
      toast({
        title: "Profile Imported!",
        description: `Bruce extracted ${merged.experience.length} roles and ${merged.skills.length} skills from ${file.name}.`,
      });
    } catch (err) {
      toast({
        title: "Import failed",
        description: err instanceof Error ? err.message : "Could not parse CV file.",
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  };

  const addExperience = () => {
    setDraft((prev) => ({
      ...prev,
      experience: [
        {
          id: `exp-${Date.now()}`,
          role: "",
          company: "",
          location: "",
          startDate: "",
          endDate: "",
          current: false,
          highlights: [""],
        },
        ...prev.experience,
      ],
    }));
  };

  const addEducation = () => {
    setDraft((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        {
          id: `edu-${Date.now()}`,
          institution: "",
          degree: "",
          field: "",
          graduationYear: "",
        },
      ],
    }));
  };

  return (
    <div className="min-h-screen bg-background">
      <main id="main-content" tabIndex={-1} className="container mx-auto max-w-4xl space-y-6 px-4 py-8 pb-20 outline-none">
        {/* Header + Save */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="workspace-title flex items-center gap-3">
              <UserCircle2 className="h-8 w-8 text-primary" />
              Master Career Profile
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Add the facts Bruce can use in your CV, applications and interviews.
            </p>
          </div>
          <Button onClick={handleSave} disabled={saving} className="gap-2 self-start sm:self-auto">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Profile
          </Button>
        </div>

        <nav aria-label="Profile sections" className="jump-links paper p-1">
          <Link to="/privacy">Privacy centre</Link>
          {["Goals", "Basics", "Skills", "Evidence", "Experience", "Education", "Backup"].map(name =>
            <a key={name} href={"#" + name.toLowerCase()}>{name}</a>)}
        </nav>
        {/* Profile Strength Meter + 1-Click CV Import */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle as="h2" className="text-base">Profile Strength</CardTitle>
                <span className="text-xl font-bold text-primary">{strength.score}%</span>
              </div>
              <Progress value={strength.score} className="h-2.5" />
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {strength.missing.length === 0 ? (
                <p className="font-medium text-foreground">
                  Your Master Profile is complete — Bruce is ready for 1-click bespoke applications!
                </p>
              ) : (
                <p>Add to boost match accuracy: {strength.missing.join(" • ")}</p>
              )}
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle as="h2" className="flex items-center gap-2 text-base">
                <Upload className="h-4 w-4 text-primary" />
                Import from Existing CV
              </CardTitle>
              <CardDescription className="text-xs">
                Upload PDF, DOCX, or TXT and let Bruce populate your structured history.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Select value={importModel} onValueChange={(v) => setImportModel(v as ModelType)}>
                <SelectTrigger className="w-32 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gemini">Gemini</SelectItem>
                  <SelectItem value="claude">Claude</SelectItem>
                  <SelectItem value="openai">OpenAI</SelectItem>
                </SelectContent>
              </Select>
              <label className="min-w-40 flex-1">
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={handleImportCvFile}
                  className="sr-only"
                  disabled={importing}
                  aria-label="Upload existing CV file"
                />
                <Button type="button" variant="outline" className="w-full gap-2" asChild>
                  <span>
                    {importing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Parsing CV...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Upload &amp; Parse CV
                      </>
                    )}
                  </span>
                </Button>
              </label>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border bg-card">
          <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><CardTitle as="h2" className="flex items-center gap-2 text-lg"><Sparkles className="h-5 w-5 text-primary" />Find my next move</CardTitle><CardDescription>Not sure which job titles to search for? Tell Bruce about your work, what you enjoy and what you want to change.</CardDescription></div>
            <Button type="button" variant="outline" onClick={() => setNextMoveOpen(true)}>Explore job ideas</Button>
          </CardHeader>
        </Card>

        {/* Bruce Career Story & Preferences (Jack & Jill-inspired) */}
        <Card id="goals" className="border-border bg-card">
          <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle as="h2" className="flex items-center gap-2 text-lg">
                <Brain className="h-5 w-5 text-primary" />
                Bruce&apos;s Career Brief &amp; Preferences
              </CardTitle>
              <CardDescription>
                Tell Bruce what your CV leaves out — what you want next, your ideal environment, and hard dealbreakers.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setInterviewOpen(true)}
              className="gap-1.5 self-start sm:self-auto"
            >
              <MessageCircle className="h-4 w-4 text-primary" />
              2-Min Chat with Bruce
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="career-story">Your Career Story &amp; Next Move</Label>
              <Textarea
                id="career-story"
                rows={3}
                placeholder="e.g. I'm a Senior Full-Stack Engineer looking to step into Staff/Lead roles at high-trust product companies working on developer tools or AI workflows..."
                value={draft.careerStory}
                onChange={(e) => setDraft({ ...draft, careerStory: e.target.value })}
                className="bg-background"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Search Mode</Label>
                <Select
                  value={draft.preferences.searchStatus}
                  onValueChange={(v) =>
                    setDraft({
                      ...draft,
                      preferences: {
                        ...draft.preferences,
                        searchStatus: v as CareerProfile["preferences"]["searchStatus"],
                      },
                    })
                  }
                >
                  <SelectTrigger className="bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="actively_looking">Actively Looking</SelectItem>
                    <SelectItem value="preparing">Preparing to Move</SelectItem>
                    <SelectItem value="open_passively">Happily Employed (Passive)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Work Mode</Label>
                <Select
                  value={draft.preferences.workMode}
                  onValueChange={(v) =>
                    setDraft({
                      ...draft,
                      preferences: {
                        ...draft.preferences,
                        workMode: v as WorkModePreference,
                      },
                    })
                  }
                >
                  <SelectTrigger className="bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any</SelectItem>
                    <SelectItem value="remote">Remote Only</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="onsite">On-site</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="min-salary">Target Salary Floor</Label>
                <Input
                  id="min-salary"
                  placeholder="e.g. £95,000 or $160k"
                  value={draft.preferences.minSalary}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferences: { ...draft.preferences, minSalary: e.target.value },
                    })
                  }
                  className="bg-background"
                />
              </div>
            </div>

            {/* Target Roles */}
            <div className="space-y-2">
              <Label htmlFor="target-role-input">Target Roles</Label>
              <div className="flex gap-2">
                <Input
                  id="target-role-input"
                  placeholder="Add roles (comma-separated, e.g. Staff Engineer, Frontend Lead)"
                  value={targetRoleInput}
                  onChange={(e) => setTargetRoleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.nativeEvent.isComposing &&
                      e.keyCode !== 229 &&
                      targetRoleInput.trim()
                    ) {
                      e.preventDefault();
                      setDraft({
                        ...draft,
                        preferences: {
                          ...draft.preferences,
                          targetRoles: Array.from(
                            new Set([...draft.preferences.targetRoles, ...csvToList(targetRoleInput)])
                          ),
                        },
                      });
                      setTargetRoleInput("");
                    }
                  }}
                  className="bg-background"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!targetRoleInput.trim()) return;
                    setDraft({
                      ...draft,
                      preferences: {
                        ...draft.preferences,
                        targetRoles: Array.from(
                          new Set([...draft.preferences.targetRoles, ...csvToList(targetRoleInput)])
                        ),
                      },
                    });
                    setTargetRoleInput("");
                  }}
                >
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {draft.preferences.targetRoles.map((role) => (
                  <Badge key={role} variant="secondary" className="gap-1">
                    {role}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          preferences: {
                            ...draft.preferences,
                            targetRoles: draft.preferences.targetRoles.filter((r) => r !== role),
                          },
                        })
                      }
                      aria-label={`Remove ${role}`}
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            {/* Preferred Locations & Dealbreakers */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="preferred-location-input">Preferred Locations</Label>
                <div className="flex gap-2">
                  <Input
                    id="preferred-location-input"
                    placeholder="London, UK Remote, Europe..."
                    value={locationInput}
                    onChange={(e) => setLocationInput(e.target.value)}
                    className="bg-background"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!locationInput.trim()) return;
                      setDraft({
                        ...draft,
                        preferences: {
                          ...draft.preferences,
                          preferredLocations: Array.from(
                            new Set([
                              ...draft.preferences.preferredLocations,
                              ...csvToList(locationInput),
                            ])
                          ),
                        },
                      });
                      setLocationInput("");
                    }}
                  >
                    Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.preferences.preferredLocations.map((loc) => (
                    <Badge key={loc} variant="outline" className="gap-1">
                      {loc}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            preferences: {
                              ...draft.preferences,
                              preferredLocations: draft.preferences.preferredLocations.filter(
                                (l) => l !== loc
                              ),
                            },
                          })
                        }
                        aria-label={`Remove ${loc}`}
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="dealbreaker-input">Dealbreakers</Label>
                <div className="flex gap-2">
                  <Input
                    id="dealbreaker-input"
                    placeholder="e.g. 5 days in-office, crypto, on-call"
                    value={dealbreakerInput}
                    onChange={(e) => setDealbreakerInput(e.target.value)}
                    className="bg-background"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!dealbreakerInput.trim()) return;
                      setDraft({
                        ...draft,
                        preferences: {
                          ...draft.preferences,
                          dealbreakers: Array.from(
                            new Set([
                              ...draft.preferences.dealbreakers,
                              ...csvToList(dealbreakerInput),
                            ])
                          ),
                        },
                      });
                      setDealbreakerInput("");
                    }}
                  >
                    Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.preferences.dealbreakers.map((db) => (
                    <Badge key={db} variant="destructive" className="gap-1">
                      {db}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            preferences: {
                              ...draft.preferences,
                              dealbreakers: draft.preferences.dealbreakers.filter((d) => d !== db),
                            },
                          })
                        }
                        aria-label={`Remove ${db}`}
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            {/* Learned Feedback Memory */}
            {draft.feedbackMemory.length > 0 && (
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Learned Signals from Discover ({draft.feedbackMemory.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {draft.feedbackMemory.slice(0, 12).map((fb) => (
                    <Badge
                      key={fb.id}
                      variant={fb.signal === "liked" ? "default" : "outline"}
                      className="gap-1.5"
                    >
                      {fb.signal === "liked" ? (
                        <ThumbsUp className="h-3 w-3" />
                      ) : (
                        <ThumbsDown className="h-3 w-3" />
                      )}
                      {fb.jobTitle} @ {fb.company}
                      {fb.reason ? ` (${fb.reason})` : ""}
                      <button
                        type="button"
                        onClick={() => void removeFeedbackSignal(fb.id)}
                        className="ml-1 opacity-70 hover:opacity-100"
                        aria-label={`Remove feedback for ${fb.jobTitle} at ${fb.company}`}
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Basics & Summary */}
        <Card id="basics" className="border-border bg-card">
          <CardHeader>
            <CardTitle as="h2" className="text-lg">Basics &amp; Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profile-full-name">Full Name</Label>
                <Input
                  id="profile-full-name"
                  autoComplete="name"
                  value={draft.basics.fullName}
                  onChange={(e) =>
                    setDraft({ ...draft, basics: { ...draft.basics, fullName: e.target.value } })
                  }
                  placeholder="Alex Mercer"
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-headline">Headline</Label>
                <Input
                  id="profile-headline"
                  value={draft.basics.headline}
                  onChange={(e) =>
                    setDraft({ ...draft, basics: { ...draft.basics, headline: e.target.value } })
                  }
                  placeholder="Senior Software Engineer"
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  value={draft.basics.email}
                  onChange={(e) =>
                    setDraft({ ...draft, basics: { ...draft.basics, email: e.target.value } })
                  }
                  placeholder="alex@example.com"
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-location">Location</Label>
                <Input
                  id="profile-location"
                  autoComplete="address-level2"
                  value={draft.basics.location}
                  onChange={(e) =>
                    setDraft({ ...draft, basics: { ...draft.basics, location: e.target.value } })
                  }
                  placeholder="London, UK"
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-linkedin">LinkedIn URL</Label>
                <Input
                  id="profile-linkedin"
                  type="url"
                  autoComplete="url"
                  value={draft.basics.linkedinUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, basics: { ...draft.basics, linkedinUrl: e.target.value } })
                  }
                  placeholder="https://linkedin.com/in/..."
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-github">GitHub / Portfolio URL</Label>
                <Input
                  id="profile-github"
                  type="url"
                  autoComplete="url"
                  value={draft.basics.githubUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, basics: { ...draft.basics, githubUrl: e.target.value } })
                  }
                  placeholder="https://github.com/..."
                  className="bg-background"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-summary">Professional Summary</Label>
              <Textarea
                id="profile-summary"
                rows={3}
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder="Concise overview of your career impact and core domains..."
                className="bg-background"
              />
            </div>
          </CardContent>
        </Card>

        {/* Skills */}
        <Card id="skills" className="border-border bg-card">
          <CardHeader>
            <CardTitle as="h2" className="flex items-center gap-2 text-lg">
              <Code2 className="h-5 w-5 text-primary" />
              Verified Skills
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                aria-label="Add verified skills"
                placeholder="Add skills (comma-separated, e.g. TypeScript, React, PostgreSQL, AWS)"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229 &&
                    skillInput.trim()
                  ) {
                    e.preventDefault();
                    setDraft({
                      ...draft,
                      skills: Array.from(new Set([...draft.skills, ...csvToList(skillInput)])),
                    });
                    setSkillInput("");
                  }
                }}
                className="bg-background"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (!skillInput.trim()) return;
                  setDraft({
                    ...draft,
                    skills: Array.from(new Set([...draft.skills, ...csvToList(skillInput)])),
                  });
                  setSkillInput("");
                }}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {draft.skills.map((skill) => (
                <Badge key={skill} variant="secondary" className="gap-1">
                  {skill}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, skills: draft.skills.filter((s) => s !== skill) })
                    }
                    aria-label={`Remove ${skill}`}
                  >
                    ×
                  </button>
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <section className="space-y-4 rounded-xl border bg-card p-5" id="evidence" aria-label="Evidence library">
          <h2 className="text-lg font-semibold">Evidence library</h2>
          <p className="text-sm text-muted-foreground">Keep examples for your CV and interviews. Confirm each example and save your profile to include it when Bruce uses your Master Profile. Editing an example resets confirmation.</p>
          {evidence.map((item, index) => (
            <fieldset key={item.id} className="space-y-3 rounded-lg border p-4">
              <legend className="px-1 text-sm font-semibold">Example {index + 1}</legend>
              {(["context", "action", "result"] as const).map(field => (
                <label key={field} className="block text-sm">
                  {{context: "Role or project", action: "What you personally did", result: "What changed and how you know"}[field]}
                  <Input className="mt-1" maxLength={500} value={item[field]} onChange={e => setEvidence(evidence.map(row =>
                    row.id === item.id ? { ...row, [field]: e.target.value, verified: false } : row
                  ))} />
                </label>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={item.verified}
                    disabled={![item.context, item.action, item.result].every(v => v?.trim())}
                    onChange={e => setEvidence(evidence.map(row => row.id === item.id ? { ...row, verified: e.target.checked } : row))} />
                  I confirm these facts
                </label>
                <Button type="button" variant="ghost" onClick={() => setEvidence(evidence.filter(row => row.id !== item.id))}>Remove example</Button>
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setEvidence([...evidence, {
              id: crypto.randomUUID(), context: "", action: "", result: "", verified: false,
            }])}>Add achievement</Button>
            <Button type="button" onClick={handleSave}>Save profile and evidence</Button>
          </div>
        </section>

        {/* Experience */}
        <Card id="experience" className="border-border bg-card">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle as="h2" className="flex items-center gap-2 text-lg">
              <Briefcase className="h-5 w-5 text-primary" />
              Work Experience
            </CardTitle>
            <Button type="button" variant="outline" size="sm" onClick={addExperience} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Role
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {draft.experience.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No experience entries yet. Import your CV above or click &ldquo;Add Role&rdquo;.
              </p>
            ) : (
              draft.experience.map((exp, idx) => (
                <div key={exp.id} className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase text-muted-foreground">
                      Role #{idx + 1}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          experience: draft.experience.filter((e) => e.id !== exp.id),
                        })
                      }
                      aria-label={`Remove role ${exp.role || idx + 1}`}
                      className="h-7 text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      placeholder="Role / Title"
                      value={exp.role}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          experience: draft.experience.map((item) =>
                            item.id === exp.id ? { ...item, role: e.target.value } : item
                          ),
                        })
                      }
                    />
                    <Input
                      placeholder="Company"
                      value={exp.company}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          experience: draft.experience.map((item) =>
                            item.id === exp.id ? { ...item, company: e.target.value } : item
                          ),
                        })
                      }
                    />
                    <Input
                      placeholder="Start Date (e.g. Jan 2022)"
                      value={exp.startDate}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          experience: draft.experience.map((item) =>
                            item.id === exp.id ? { ...item, startDate: e.target.value } : item
                          ),
                        })
                      }
                    />
                    <Input
                      placeholder="End Date (or Present)"
                      value={exp.current ? "Present" : exp.endDate}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          experience: draft.experience.map((item) =>
                            item.id === exp.id
                              ? {
                                  ...item,
                                  endDate: e.target.value,
                                  current: e.target.value.toLowerCase() === "present",
                                }
                              : item
                          ),
                        })
                      }
                    />
                  </div>
                  <Textarea
                    rows={3}
                    placeholder="Key achievements & metrics (one bullet per line)..."
                    value={exp.highlights.join("\n")}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        experience: draft.experience.map((item) =>
                          item.id === exp.id
                            ? { ...item, highlights: e.target.value.split("\n") }
                            : item
                        ),
                      })
                    }
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Education */}
        <Card id="education" className="border-border bg-card">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle as="h2" className="flex items-center gap-2 text-lg">
              <GraduationCap className="h-5 w-5 text-primary" />
              Education
            </CardTitle>
            <Button type="button" variant="outline" size="sm" onClick={addEducation} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Education
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {draft.education.map((edu) => (
              <div key={edu.id} className="grid gap-3 rounded-xl border border-border bg-background/60 p-3 sm:grid-cols-4">
                <Input
                  placeholder="Institution"
                  value={edu.institution}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: draft.education.map((item) =>
                        item.id === edu.id ? { ...item, institution: e.target.value } : item
                      ),
                    })
                  }
                />
                <Input
                  placeholder="Degree"
                  value={edu.degree}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: draft.education.map((item) =>
                        item.id === edu.id ? { ...item, degree: e.target.value } : item
                      ),
                    })
                  }
                />
                <Input
                  placeholder="Field of Study"
                  value={edu.field}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: draft.education.map((item) =>
                        item.id === edu.id ? { ...item, field: e.target.value } : item
                      ),
                    })
                  }
                />
                <div className="flex gap-2">
                  <Input
                    placeholder="Year"
                    value={edu.graduationYear}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        education: draft.education.map((item) =>
                          item.id === edu.id ? { ...item, graduationYear: e.target.value } : item
                        ),
                      })
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        education: draft.education.filter((i) => i.id !== edu.id),
                      })
                    }
                    aria-label={`Remove education ${edu.institution || "entry"}`}
                    className="text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Workspace JSON Backup & Restore (Guest Mode Safety Net) */}
        <Card id="backup" className="border-border bg-card">
          <CardHeader>
            <CardTitle as="h2" className="flex items-center gap-2 text-lg">
              <HardDrive className="h-5 w-5 text-primary" />
              Workspace Backup &amp; Portability
            </CardTitle>
            <CardDescription className="text-xs">
              Export your local workspace, including your profile, applications, application question drafts and multiple-job drafts, as a JSON file. API keys are not included. Importing a backup replaces the included sections on this device and is only available while signed out (guest mode), because signing in syncs from your cloud account.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => {
                const file = downloadWorkspaceBackup(user?.id);
                toast({
                  title: "Backup Exported",
                  description: `Saved ${file} to your downloads folder.`,
                });
              }}
            >
              <Download className="h-4 w-4" />
              Export Workspace JSON
            </Button>

            <label className={user ? "cursor-not-allowed" : undefined}>
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                disabled={Boolean(user)}
                aria-label="Import workspace JSON backup"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (user) {
                    toast({ title: "Sign out before restoring", description: "Cloud data can overwrite a local restore. Sign out first and export a backup of your current workspace.", variant: "destructive" });
                    return;
                  }
                  try {
                    const text = await file.text();
                    const { restoredSections } = restoreWorkspaceBackup(text);
                    toast({
                      title: "Workspace Restored",
                      description: `Imported: ${restoredSections.join(", ")}. Reloading...`,
                    });
                    setTimeout(() => window.location.reload(), 600);
                  } catch (err) {
                    toast({
                      title: "Import Failed",
                      description: err instanceof Error ? err.message : "Invalid backup file.",
                      variant: "destructive",
                    });
                  }
                }}
              />
              <Button type="button" variant="outline" className="gap-2" disabled={Boolean(user)} asChild={!user}>
                <span>
                  <Upload className="h-4 w-4" />
                  Import Workspace JSON
                </span>
              </Button>
            </label>
            {user && (
              <p className="w-full text-xs text-muted-foreground">
                Signed in as {user.email}. Sign out to restore a JSON backup into guest mode (note: signing back into an existing account will re-sync from the cloud).
              </p>
            )}
          </CardContent>
        </Card>
      </main>

      <NextMoveDialog open={nextMoveOpen} onOpenChange={setNextMoveOpen} profile={draft} provider={importModel} modelId={activeModelId} thinkingLevel={thinkingLevel} apiKey={activeKey} onApply={async (roles) => {
        const existing = new Set(draft.preferences.targetRoles.map(role => role.trim().toLowerCase()));
        const additions = roles.map(role => role.trim()).filter(role => { const key = role.toLowerCase(); if (!key || existing.has(key)) return false; existing.add(key); return true; });
        const updated = { ...draft, preferences: { ...draft.preferences, targetRoles: [...draft.preferences.targetRoles, ...additions] } };
        setDraft(updated);
        await updateProfile(updated);
        toast({ title: "Target roles updated", description: "Use Sync Watchers from My Profile in Discover to search for your selected titles." });
      }} />
      <BruceInterviewDialog
        open={interviewOpen}
        onOpenChange={setInterviewOpen}
        provider={importModel}
        modelId={activeModelId}
        thinkingLevel={thinkingLevel}
        apiKey={activeKey}
        onComplete={async (patch) => {
          const merged: CareerProfile = {
            ...draft,
            careerStory: patch.careerStory ?? draft.careerStory,
            preferences: { ...draft.preferences, ...(patch.preferences ?? {}) },
          };
          setDraft(merged);
          await updateProfile(merged);
        }}
      />

      <Footer />
    </div>
  );
}

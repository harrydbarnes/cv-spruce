import { outcomes } from "@/lib/outcomes";
import { Switch } from "@/components/ui/switch";
import { useState, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Kanban,
  Plus,
  Clock,
  AlertTriangle,
  Building2,
  ExternalLink,
  Trash2,
  ArrowUpRight,
  Sparkles,
  Calendar,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApplications } from "@/hooks/use-applications";
import {
  APPLICATION_STATUS_META,
  applicationsToCsv,
  downloadTextFile,
  isFollowUpDue,
  isApplicationStale,
  type ApplicationRecord,
  type ApplicationStatus,
} from "@/lib/application-utils";
import { useToast } from "@/hooks/use-toast";
import { getSafeHttpUrl } from "@/lib/validation-utils";
import { Folio } from "@/components/Folio";
import Footer from "@/components/Footer";

const BOARD_COLUMNS: ApplicationStatus[] = [
  "saved",
  "drafting",
  "applied",
  "interviewing",
  "offer",
  "archived",
];

const STATUS_DOT_CLASS: Record<ApplicationStatus, string> = {
  saved: "status-dot status-dot-saved",
  drafting: "status-dot status-dot-drafting",
  applied: "status-dot status-dot-applied",
  interviewing: "status-dot status-dot-interviewing",
  offer: "status-dot status-dot-offer",
  archived: "status-dot status-dot-archived",
  rejected: "status-dot status-dot-rejected",
};

export default function BoardPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { toast } = useToast();
  const { applications, createApplication, updateApplication, deleteApplication } = useApplications();

  const [newOpen, setNewOpen] = useState(() => params.get("new") === "1");
  const [deleteTarget, setDeleteTarget] = useState<ApplicationRecord | null>(null);
  const [company, setCompany] = useState(() => params.get("company")?.trim() ?? "");
  const [roleTitle, setRoleTitle] = useState(() => params.get("title")?.trim() ?? "");
  const [jobUrl, setJobUrl] = useState(() => getSafeHttpUrl(params.get("url")) ?? "");
  const [jobSpecText, setJobSpecText] = useState(() => params.get("spec")?.trim() ?? "");
  const [query, setQuery] = useState("");
  const [needsAttention, setNeedsAttention] = useState(false);
  const [activeOnly, setActiveOnly] = useState(false);

  const searchTerm = query.trim().toLowerCase();
  const visibleApplications = applications.filter((app) =>
    (!activeOnly || (app.status !== "rejected" && app.status !== "archived"))
    && (!needsAttention || isFollowUpDue(app) || isApplicationStale(app))
    && (!searchTerm || [app.company, app.roleTitle, app.location, app.notes]
      .some((field) => field?.toLowerCase().includes(searchTerm)))
  );

  const metrics = useMemo(() => {
    const active = applications.filter(
      (a) => !["rejected", "archived"].includes(a.status)
    );
    const interviewing = applications.filter((a) => a.status === "interviewing").length;
    const dueCount = applications.filter((a) => isFollowUpDue(a) || isApplicationStale(a)).length;
    const scored = applications.filter((a) => typeof a.matchPercentage === "number");
    const avgMatch =
      scored.length > 0
        ? Math.round(scored.reduce((acc, a) => acc + (a.matchPercentage ?? 0), 0) / scored.length)
        : null;
    return { activeCount: active.length, interviewing, dueCount, avgMatch };
  }, [applications]);

  const outcomeRows = useMemo(() => outcomes(visibleApplications), [visibleApplications]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !roleTitle.trim()) return;
    const created = await createApplication({
      company: company.trim(),
      roleTitle: roleTitle.trim(),
      jobUrl: getSafeHttpUrl(jobUrl) ?? undefined,
      jobSpecText: jobSpecText.trim(),
      status: "drafting",
    });
    setCompany("");
    setRoleTitle("");
    setJobUrl("");
    setJobSpecText("");
    setNewOpen(false);
    toast({ title: "Application Added", description: "Opening bespoke tailoring studio." });
    navigate(`/applications/${created.id}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <main id="main-content" tabIndex={-1} className="container mx-auto max-w-7xl space-y-6 px-4 py-8 pb-20 outline-none">
        {/* Header */}
        <Folio
          compact
          label="Application pipeline · Free"
          title="Application board"
          actions={
            <Dialog open={newOpen} onOpenChange={setNewOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 bg-hero-500 text-hero-800 hover:bg-hero-600">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New Application
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg border-border bg-card">
                <DialogHeader>
                  <DialogTitle>Track New Application</DialogTitle>
                  <DialogDescription>
                    Paste a job posting to create a bespoke CV &amp; cover letter workspace.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="app-company">Company</Label>
                      <Input
                        id="app-company"
                        required
                        placeholder="e.g. Linear"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        className="bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="app-role">Role Title</Label>
                      <Input
                        id="app-role"
                        required
                        placeholder="e.g. Staff Frontend Engineer"
                        value={roleTitle}
                        onChange={(e) => setRoleTitle(e.target.value)}
                        className="bg-background"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-url">Posting URL (optional)</Label>
                    <Input
                      id="app-url"
                      type="url"
                      placeholder="https://..."
                      value={jobUrl}
                      onChange={(e) => setJobUrl(e.target.value)}
                      className="bg-background"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-spec">Job Specification</Label>
                    <Textarea
                      id="app-spec"
                      rows={5}
                      placeholder="Paste the job description here..."
                      value={jobSpecText}
                      onChange={(e) => setJobSpecText(e.target.value)}
                      className="bg-background"
                    />
                  </div>
                  <Button type="submit" className="w-full gap-2">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Create &amp; Open Studio
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          }
        >
          <p>
            Track progress from first save to final offer, tailor bespoke kits, and export ATS PDFs.
          </p>
        </Folio>

        {applications.length === 0 && (
          <section className="paper flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-base font-bold">Start your pipeline in one click</h2>
              <p className="text-sm text-muted-foreground">
                Your board is empty. Scan free job boards, import your CV into your Master Profile, or add a role manually.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button asChild size="sm">
                <Link to="/discover">Scan free job boards</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/profile">Import CV into Profile</Link>
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setNewOpen(true)}>
                Add a role manually
              </Button>
            </div>
          </section>
        )}

        {/* KPI Monitoring Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Active Pipeline
              </p>
              <p className="kpi-value mt-1 text-3xl font-bold text-foreground">{metrics.activeCount}</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Interviewing
              </p>
              <p className="kpi-value mt-1 text-3xl font-bold text-primary">{metrics.interviewing}</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Average Match
              </p>
              <p className="kpi-value mt-1 text-3xl font-bold text-foreground">
                {metrics.avgMatch !== null ? `${metrics.avgMatch}%` : "—"}
              </p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Follow-ups / Stale
              </p>
              <p className="kpi-value mt-1 flex items-center gap-2 text-3xl font-bold text-foreground">
                {metrics.dueCount}
                {metrics.dueCount > 0 && <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />}
              </p>
            </CardContent>
          </Card>
        </div>

        <search aria-label="Filter applications" className="paper p-3 flex flex-wrap items-center gap-4">
          <Input
            aria-label="Search applications"
            placeholder="Search by company, role, location or notes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full sm:max-w-sm"
          />
          <div className="flex items-center gap-2">
            <Switch id="board-attention" checked={needsAttention} onCheckedChange={setNeedsAttention} />
            <Label htmlFor="board-attention">Needs attention</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="board-active" checked={activeOnly} onCheckedChange={setActiveOnly} />
            <Label htmlFor="board-active">Active only</Label>
          </div>
          <Button
            variant="outline"
            disabled={!visibleApplications.length}
            onClick={() => downloadTextFile("cv-spruce-applications.csv", applicationsToCsv(visibleApplications), "text/csv")}
          >
            Export CSV
          </Button>
          {(searchTerm || activeOnly || needsAttention) && (
            <>
              <span role="status" className="text-sm">{visibleApplications.length} of {applications.length} applications</span>
              <Button variant="ghost" onClick={() => {
                setQuery("");
                setActiveOnly(false);
                setNeedsAttention(false);
              }}>Clear filters</Button>
            </>
          )}
        </search>

        <details className="rounded-xl border bg-card p-4">
          <summary className="cursor-pointer font-semibold">Interview outcomes by role, CV and strategy</summary>
          <p className="my-3 text-sm text-muted-foreground">
            Based on filtered submissions, including pending applications and rejections. Offers count as interviews.
            Mark the CV you sent and add a strategy in Refine → Version History to keep interview credit after rejection.
            Older records may undercount interviews. Small samples are indicative only.
          </p>
          <div
            className="responsive-table-wrap max-h-72"
            role="region"
            aria-labelledby="outcomes-table-caption"
            tabIndex={0}
          >
            <table className="responsive-table text-left text-sm">
              <caption id="outcomes-table-caption" className="sr-only">Interview outcomes by role, CV, and strategy</caption>
              <thead>
                <tr>
                  <th scope="col" className="p-2">Group</th>
                  <th scope="col" className="p-2">Interviews / sent</th>
                  <th scope="col" className="p-2">Rate</th>
                </tr>
              </thead>
              <tbody>{outcomeRows.map(([name, row]) => (
                <tr key={name} className="border-t">
                  <th scope="row" className="p-2 text-left font-medium break-words">{name}</th>
                  <td data-label="Interviews / sent" className="p-2">{row.interviews} / {row.total}</td>
                  <td data-label="Rate" className="p-2">{Math.round(100 * row.interviews / row.total)}%</td>
                </tr>
              ))}</tbody>
            </table>
            {!outcomeRows.length && <p className="py-3 text-sm">Mark your first application as applied to see results.</p>}
          </div>
        </details>

        {/* Kanban Columns */}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {BOARD_COLUMNS.map((colStatus) => {
            const meta = APPLICATION_STATUS_META.find((m) => m.id === colStatus)!;
            const colItems = visibleApplications.filter((a) =>
              colStatus === "archived"
                ? a.status === "archived" || a.status === "rejected"
                : a.status === colStatus
            );

            return (
              <Card key={colStatus} className="flex flex-col border-border bg-card/90">
                <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                  <div>
                    <CardTitle as="h2" className="text-base font-bold">
                      <span className={STATUS_DOT_CLASS[colStatus]} aria-hidden="true" />
                      {meta.label}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">{meta.description}</p>
                  </div>
                  <Badge variant="secondary" className="font-mono">
                    {colItems.length}
                  </Badge>
                </CardHeader>
                <CardContent className="flex-1 space-y-3">
                  {colItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/80 p-6 text-center text-xs text-muted-foreground">
                      No applications here yet
                    </div>
                  ) : (
                    colItems.map((app) => {
                      const due = isFollowUpDue(app);
                      const stale = isApplicationStale(app);
                      const safeJobUrl = getSafeHttpUrl(app.jobUrl);
                      return (
                        <div
                          key={app.id}
                          className="space-y-2.5 rounded-xl border border-border bg-background/70 p-3.5 transition-colors hover:border-primary/60"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/applications/${app.id}`}
                                className="inline-flex items-center gap-1 font-bold leading-snug hover:text-primary hover:underline"
                              >
                                <span className="truncate">{app.roleTitle}</span>
                                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              </Link>
                              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Building2 className="h-3 w-3" aria-hidden="true" />
                                {app.company}
                              </p>
                            </div>
                            {typeof app.matchPercentage === "number" && (
                              <Badge variant="default" className="shrink-0 font-mono text-xs">
                                {app.matchPercentage}%
                              </Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {app.tailoredCv && (
                              <Badge variant="secondary" className="text-[10px]">
                                CV Ready
                              </Badge>
                            )}
                            {app.coverLetter && (
                              <Badge variant="secondary" className="text-[10px]">
                                Cover Letter
                              </Badge>
                            )}
                            {due && (
                              <Badge variant="destructive" className="gap-1 text-[10px]">
                                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                Follow-up due
                              </Badge>
                            )}
                            {!due && stale && (
                              <Badge variant="outline" className="gap-1 text-[10px]">
                                <Calendar className="h-2.5 w-2.5" aria-hidden="true" />
                                7d+ no update
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-2">
                            <Select
                              value={app.status}
                              onValueChange={(val) =>
                                void updateApplication(app.id, { status: val as ApplicationStatus })
                              }
                            >
                              <SelectTrigger aria-label={`Status for ${app.roleTitle}`} className="h-8 w-32 bg-card text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {APPLICATION_STATUS_META.map((opt) => (
                                  <SelectItem key={opt.id} value={opt.id} className="text-xs">
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            <div className="flex items-center gap-1">
                              {safeJobUrl && (
                                <a
                                  href={safeJobUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                                  aria-label={`Open job posting for ${app.roleTitle} at ${app.company}`}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive"
                                onClick={() => setDeleteTarget(app)}
                                aria-label={`Delete ${app.roleTitle}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete application?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{deleteTarget?.roleTitle}</strong> at{" "}
              <strong>{deleteTarget?.company}</strong> and its tailored versions. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTarget) {
                  void deleteApplication(deleteTarget.id);
                }
                setDeleteTarget(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
}

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Sparkles,
  Compass,
  Kanban,
  UserCircle2,
  KeyRound,
  HelpCircle,
  CheckCircle2,
  Palette,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  getStoredTheme,
  getSystemDark,
  setThemePreference,
  THEME_CHANGE_EVENT,
  type ThemePreference,
} from "@/lib/theme";

interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TABS_GUIDE = [
  {
    icon: Sparkles,
    title: "Quick Tailor",
    badge: "AI Key Needed",
    summary:
      "The fast 1-screen studio. Upload a CV (or load from your Master Profile), paste or fetch a job spec, choose Gemini / Claude / ChatGPT + thinking level, and get a match score, skill gaps, tailored CV, cover letter, and interview Q&As.",
  },
  {
    icon: Compass,
    title: "Discover",
    badge: "Free Watchers",
    summary:
      "Scan open feeds (Remotive, HN/YC, Arbeitnow) and live UK company boards (Monzo, Deliveroo, Synthesia, or any Greenhouse/Lever/Ashby slug + optional Adzuna UK) with zero API key needed. Rate roles 👍/👎 to train Bruce, then click Spruce & Apply.",
  },
  {
    icon: Kanban,
    title: "Board",
    badge: "Free Tracker",
    summary:
      "Your Kanban application pipeline (Saved → Drafting → Applied → Interviewing → Offer). Open any card for the Bespoke Studio: 1-click tailored kit, custom ATS Form Q&A drafter, Bruce refinement chat with version undo, and ATS PDF export.",
  },
  {
    icon: UserCircle2,
    title: "Profile",
    badge: "Source of Truth",
    summary:
      "Import your existing CV once, fill in Bruce's Career Brief (target roles, work mode, dealbreakers), and inspect learned feedback. Bruce only uses verified facts from here — never inventing experience. Also includes 1-click JSON backup export/import.",
  },
];

export function HelpDialog({ open, onOpenChange }: HelpDialogProps) {
  const { toast } = useToast();
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredTheme());
  const systemDark = getSystemDark();

  useEffect(() => {
    const onThemeChange = (e: Event) => {
      setThemePref((e as CustomEvent<ThemePreference>).detail);
    };
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
  }, []);

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: null, label: `System (${systemDark ? "dark" : "light"})` },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "lime", label: "OG Lime" },
  ];

  const appUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const bookmarklet = "javascript:(()=>{const u=new URL(" + JSON.stringify(appUrl.href)
    + ");u.searchParams.set('url',location.href);u.searchParams.set('title',document.title);window.open(u.href,'_blank','noopener,noreferrer')})();";

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarklet);
      toast({ title: "Bookmarklet copied" });
    } catch {
      toast({ title: "Copy failed", description: "Select and copy the code manually.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl border-border bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <HelpCircle className="h-5 w-5 text-primary" aria-hidden="true" />
            How CV Spruce Works
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Your career co-pilot powered by Bruce — works instantly in Local Mode, or syncs across devices when signed in.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <section className="rounded-xl border border-border bg-background/70 p-3.5 space-y-2" aria-labelledby="appearance-heading">
            <h3 id="appearance-heading" className="flex items-center gap-2 font-semibold text-foreground text-xs uppercase tracking-wider">
              <Palette className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Appearance
            </h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Color theme">
              {themeOptions.map((opt) => (
                <Button
                  key={opt.value ?? "system"}
                  type="button"
                  size="sm"
                  variant={themePref === opt.value ? "default" : "outline"}
                  aria-pressed={themePref === opt.value}
                  onClick={() => setThemePreference(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </section>

          {/* API Key vs Free clarity */}
          <div className="rounded-xl border border-border bg-background/70 p-3.5 space-y-1.5">
            <p className="flex items-center gap-2 font-semibold text-foreground text-xs uppercase tracking-wider">
              <KeyRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              When is an API Key needed?
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              <strong>Free without any key:</strong> Job Discovery scanning (Watchers), Profile editing, Kanban Board tracking, PDF/Markdown export, and Workspace JSON backups.
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              <strong>Uses your AI key (Quick Tailor, AI Re-Rank, Bespoke Kit, Form Q&amp;A, Bruce Chat):</strong>{" "}
              Google Gemini (<strong>Gemini 4 Hydrogen</strong> / <strong>3.8 Flash</strong>) has a free tier in Google AI Studio; Claude &amp; ChatGPT use pay-as-you-go API keys.
            </p>
          </div>

          <section className="space-y-2 rounded-xl border border-border bg-background/70 p-3.5">
            <h3 className="text-sm font-semibold">Quick-Clip Bookmarklet</h3>
            <p className="text-xs text-muted-foreground">
              Paste the code into a browser bookmark’s URL field. Open the bookmark while viewing a job posting to bring its URL and title into CV Spruce.
            </p>
            <code className="block break-all rounded bg-muted p-2 text-xs">{bookmarklet}</code>
            <Button type="button" size="sm" variant="outline" onClick={() => void copyBookmarklet()}>
              Copy bookmarklet
            </Button>
          </section>

          {/* Tab-by-tab guide */}
          <div className="space-y-2.5">
            {TABS_GUIDE.map(({ icon: Icon, title, badge, summary }) => (
              <div
                key={title}
                className="rounded-xl border border-border bg-background/50 p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-bold text-foreground">
                    <Icon className="h-4 w-4 text-primary" />
                    {title}
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    {badge}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-card-foreground/85">{summary}</p>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-primary/10 p-3 text-xs text-foreground">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong>Recommended first flow:</strong> 1) Fill or import your <strong>Profile</strong> → 2) Scan roles in <strong>Discover</strong> → 3) Click <strong>Spruce &amp; Apply</strong> to tailor &amp; track on your <strong>Board</strong>.
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

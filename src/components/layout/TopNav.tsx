import { privateMode, localStorage } from "@/lib/workspace-storage";
import { useState, useEffect, lazy, Suspense } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Sparkles,
  Compass,
  Kanban,
  UserCircle2,
  LogIn,
  LogOut,
  Moon,
  Sun,
  Citrus,
  HelpCircle,
  KeyRound,
} from "lucide-react";
import { SpruceLogo } from "@/components/layout/SpruceLogo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

const AuthDialog = lazy(() =>
  import("@/components/auth/AuthDialog").then((m) => ({ default: m.AuthDialog }))
);
const HelpDialog = lazy(() =>
  import("@/components/layout/HelpDialog").then((m) => ({ default: m.HelpDialog }))
);
const ApiKeysDialog = lazy(() =>
  import("@/components/layout/ApiKeysDialog").then((m) => ({ default: m.ApiKeysDialog }))
);

const NAV_ITEMS = [
  { to: "/today", label: "Today", icon: CalendarDays },
  { to: "/", label: "Quick Tailor", icon: Sparkles },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/board", label: "Board", icon: Kanban },
  { to: "/profile", label: "Profile", icon: UserCircle2 },
];

function parseTheme(value: string | null) {
  return value === "dark" || value === "light" || value === "lime" ? value : null;
}

export function TopNav() {
  const location = useLocation();
  const { user, signOut, isSupabaseConfigured } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [syncError, setSyncError] = useState("");
  useEffect(() => {
    const onError = (event: Event) => setSyncError((event as CustomEvent<string>).detail);
    window.addEventListener("cv-spruce-sync-error", onError);
    return () => window.removeEventListener("cv-spruce-sync-error", onError);
  }, []);
  const getSystemDark = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;

  const [themeOverride, setThemeOverride] = useState<"light" | "dark" | "lime" | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = localStorage.getItem("cv-spruce-theme");
    return parseTheme(stored);
  });
  const [systemDark, setSystemDark] = useState(getSystemDark);
  const isDark = themeOverride ? themeOverride === "dark" : systemDark;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    const onStorage = (e: StorageEvent) => {
      if (privateMode || e.key !== "cv-spruce-theme") return;
      setThemeOverride(parseTheme(e.newValue));
    };
    mql.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      mql.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    let colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (!colorSchemeMeta && document.head) {
      colorSchemeMeta = document.createElement("meta");
      colorSchemeMeta.setAttribute("name", "color-scheme");
      document.head.appendChild(colorSchemeMeta);
    }

    document.documentElement.classList.toggle("dark", isDark);
    const lime = themeOverride === "lime";
    document.documentElement.classList.toggle("og-lime", lime);
    themeMeta?.setAttribute("content", lime ? "#CCFF00" : isDark ? "#111C18" : "#F6F7F2");
    colorSchemeMeta?.setAttribute("content", lime ? "light" : themeOverride ?? "light dark");

    if (themeOverride) {
      localStorage.setItem("cv-spruce-theme", themeOverride);
    } else {
      localStorage.removeItem("cv-spruce-theme");
    }
  }, [isDark, themeOverride]);

  const nextTheme = isDark ? "lime" : themeOverride === "lime" ? "light" : "dark";
  const ThemeIcon = { dark: Moon, lime: Citrus, light: Sun }[nextTheme];
  const themeLabel = "Switch to " + (nextTheme === "lime" ? "OG lime" : nextTheme) + " mode";
  const handleToggleTheme = () => {
    setThemeOverride(nextTheme === (systemDark ? "dark" : "light") ? null : nextTheme);
  };

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>
      <nav
        aria-label="Primary"
        className="sticky top-0 z-40 w-full overflow-x-hidden border-b border-border/80 bg-background/85 backdrop-blur-md print:hidden"
      >
        <div className="container mx-auto flex min-h-14 py-2 flex-wrap md:flex-nowrap max-w-6xl items-center justify-between gap-1.5 px-2.5 sm:gap-3 sm:px-4">
          {/* Brand */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 font-bold tracking-tight text-foreground transition-opacity hover:opacity-80"
          >
            <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <SpruceLogo className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
            </span>
            <span className="md:hidden lg:inline text-base min-[375px]:text-lg">CV Spruce</span>
          </Link>

          {/* Animated Mode Tabs */}
          <div className="order-last md:order-none flex w-full md:w-auto justify-between min-w-0 items-center gap-0.5 rounded-full border border-border bg-card/70 p-0.5 sm:gap-1 sm:p-1 shadow-sm">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active =
                to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(to) ||
                    (to === "/board" && location.pathname.startsWith("/applications"));
              return (
                <Link
                  key={to}
                  to={to}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 rounded-full px-1.5 py-2.5 text-[11px] min-[365px]:text-xs font-semibold transition-colors sm:px-3 md:px-2 lg:px-3.5",
                    active
                      ? "text-primary-foreground"
                      : "text-foreground/80 hover:text-foreground"
                  )}
                >
                  {active && (
                    <motion.div
                      layoutId="activeNavTab"
                      className="absolute inset-0 rounded-full bg-primary shadow-sm"
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 30,
                        mass: 0.8,
                      }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <Icon className="hidden sm:block h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{label}</span>
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Right Utilities */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setKeysOpen(true)}
              aria-label="Manage AI API keys"
              title="Manage AI API keys"
              className="h-9 w-9 rounded-full"
            >
              <KeyRound className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setHelpOpen(true)}
              aria-label="How CV Spruce works"
              title="How CV Spruce works"
              className="h-9 w-9 rounded-full"
            >
              <HelpCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleToggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="h-9 w-9 rounded-full"
            >
              <ThemeIcon className="h-4 w-4" />
            </Button>

            {privateMode ? <Link to="/privacy" className="rounded-full bg-primary text-primary-foreground p-2 text-xs">Private</Link> : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 sm:h-8 gap-1.5 rounded-full border-primary/40 px-2 sm:px-3"
                  >
                    <UserCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                    <span className="hidden max-w-[110px] truncate sm:inline text-xs">
                      {user.user_metadata?.full_name || user.email?.split("@")[0]}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate text-xs">{user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/profile">Master Career Profile</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/board">Application Board</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => signOut()} className="text-destructive">
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => setAuthOpen(true)}
                aria-label={isSupabaseConfigured ? "Sign In" : "Sync or Account"}
                className="h-9 shrink-0 gap-1.5 rounded-full px-2 sm:px-3 text-xs"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline whitespace-nowrap">
                  {isSupabaseConfigured ? "Sign In" : "Sync / Account"}
                </span>
              </Button>
            )}
          </div>
        </div>
      </nav>

      {privateMode && <div className="bg-secondary p-2 text-center text-xs">Private session · Work clears on reload. <Link className="underline" to="/privacy">End session</Link></div>}
      {syncError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-background px-4 py-2 text-sm text-destructive"><span>{syncError}</span><button type="button" className="underline" onClick={() => setSyncError("")}>Dismiss</button></div>}
      <Suspense fallback={null}>
        {authOpen && <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />}
        {helpOpen && <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />}
        {keysOpen && <ApiKeysDialog open={keysOpen} onOpenChange={setKeysOpen} />}
      </Suspense>
    </>
  );
}

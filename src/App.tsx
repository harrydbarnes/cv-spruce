import { useEffect, useRef } from "react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { AuthProvider } from "@/contexts/AuthContext";
import { TopNav } from "@/components/layout/TopNav";

const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="flex min-h-[60vh] items-center justify-center text-sm font-medium text-muted-foreground">
    Loading workspace...
  </div>
);

const getPageTitle = (pathname: string): string => {
  if (pathname === "/privacy") return "Privacy centre | CV Spruce";
  if (pathname === "/today") return "Today | CV Spruce";
  if (pathname === "/") return "Quick Tailor | CV Spruce";
  if (pathname.startsWith("/discover")) return "Discover Jobs | CV Spruce";
  if (pathname.startsWith("/board")) return "Application Board | CV Spruce";
  if (pathname.startsWith("/applications/")) return "Application Studio | CV Spruce";
  if (pathname.startsWith("/profile")) return "Master Career Profile | CV Spruce";
  return "Page Not Found | CV Spruce";
};

const RootLayout = () => {
  const location = useLocation();
  const navigation = useNavigationType();
  const hasMountedRef = useRef(false);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    document.title = getPageTitle(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    if (navigation === "PUSH" && !location.hash) window.scrollTo(0, 0);

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      prevPathRef.current = location.pathname;
      return;
    }

    if (prevPathRef.current === location.pathname) return;
    prevPathRef.current = location.pathname;

    // Move focus to the new route heading or main landmark after navigation.
    const focusTimer = window.setTimeout(() => {
      const heading = document.querySelector<HTMLElement>("main h1, h1");
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      } else {
        document.getElementById("main-content")?.focus({ preventScroll: true });
      }
    }, 0);

    return () => window.clearTimeout(focusTimer);
  }, [location.pathname, location.hash, navigation]);

  return (
    <>
      <TopNav />
      <Outlet />
    </>
  );
};

// Use React Router lazy route loaders so chunks resolve before View Transitions snapshot the DOM.
const router = createBrowserRouter(
  [
    {
      element: <RootLayout />,
      hydrateFallbackElement: <RouteFallback />,
      children: [
        { path: "/", lazy: async () => ({ Component: (await import("./pages/Index")).default }) },
        { path: "/discover", lazy: async () => ({ Component: (await import("./pages/DiscoverPage")).default }) },
        { path: "/privacy", lazy: async () => ({ Component: (await import("./pages/PrivacyPage")).default }) },
        { path: "/today", lazy: async () => ({ Component: (await import("./pages/TodayPage")).default }) },
        { path: "/board", lazy: async () => ({ Component: (await import("./pages/BoardPage")).default }) },
        { path: "/applications/:id", lazy: async () => ({ Component: (await import("./pages/ApplicationDetailPage")).default }) },
        { path: "/profile", lazy: async () => ({ Component: (await import("./pages/ProfilePage")).default }) },
        { path: "*", lazy: async () => ({ Component: (await import("./pages/NotFound")).default }) },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL }
);

const App = () => (
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <RouterProvider router={router} />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </MotionConfig>
);

export default App;

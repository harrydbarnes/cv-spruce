import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, useNavigationType } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AuthProvider } from "@/contexts/AuthContext";
import { TopNav } from "@/components/layout/TopNav";
const Index = lazy(() => import("./pages/Index"));

// Route-level code splitting so Quick Tailor (/) loads fast
const DiscoverPage = lazy(() => import("./pages/DiscoverPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const TodayPage = lazy(() => import("./pages/TodayPage"));
const BoardPage = lazy(() => import("./pages/BoardPage"));
const ApplicationDetailPage = lazy(() => import("./pages/ApplicationDetailPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const NotFound = lazy(() => import("./pages/NotFound"));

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

const AnimatedRoutes = () => {
  const location = useLocation();
  const navigation = useNavigationType();
  useEffect(() => {
    if (navigation === "PUSH" && !location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash, navigation]);

  useEffect(() => {
    document.title = getPageTitle(location.pathname);
  }, [location.pathname]);

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location}>
            <Route path="/" element={<Index />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/board" element={<BoardPage />} />
            <Route path="/applications/:id" element={<ApplicationDetailPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
};

const App = () => (
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <TopNav />
            <AnimatedRoutes />
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </MotionConfig>
);

export default App;

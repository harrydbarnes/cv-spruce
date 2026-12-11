import { memo } from "react";
import { Sparkles } from "lucide-react";

const Header = () => (
  <header className="container mx-auto max-w-3xl px-4 py-5 lg:max-w-5xl lg:py-7">
    <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
      <Sparkles aria-hidden className="h-6 w-6 text-primary" /> Quick Tailor
    </h1>
    <p className="mt-1 text-sm text-muted-foreground md:text-base">
      Match your CV to a role or compare several jobs to see which can share a CV.
    </p>
  </header>
);

export default memo(Header);

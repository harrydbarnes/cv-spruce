import { useRef, memo } from "react";
import { motion } from "framer-motion";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export const TabSelector = memo(({
  options,
  value,
  onChange,
  disabled,
  layoutId,
  ariaLabel,
}: {
  options: { id: string; label: string; description?: string }[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  layoutId: string;
  ariaLabel?: string;
}) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasDescriptions = options.some((opt) => Boolean(opt.description));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (disabled || options.length === 0) return;
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (index + 1) % options.length;
    else if (e.key === "ArrowLeft") nextIndex = (index - 1 + options.length) % options.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = options.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    onChange(options[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div data-testid="tab-selector" className="space-y-1.5">
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="grid w-full grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-muted-foreground"
      >
        {options.map((opt, index) => {
          const isSelected = value === opt.id;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(opt.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              disabled={disabled}
              aria-selected={isSelected}
              className={cn(
                "relative z-10 flex min-h-9 items-center justify-center rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
                isSelected
                  ? "text-foreground"
                  : "hover:bg-background/50 hover:text-foreground"
              )}
            >
              {isSelected && (
                <motion.span
                  layoutId={layoutId}
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-md border-b-2 border-primary bg-background shadow-sm"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
              <span className="text-center leading-tight">
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {hasDescriptions && (
        <div className="grid grid-cols-3 gap-1 px-1">
          {options.map((opt) => (
            <div key={opt.id} className="flex justify-center">
              {opt.description && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`Information about ${opt.label}`}
                      className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                    >
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    className="w-auto max-w-[90vw] border-tooltip-blue bg-tooltip-blue p-2 text-xs text-white shadow-none"
                  >
                    <p>{opt.description}</p>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

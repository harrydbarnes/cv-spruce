import { markdownToPlainText } from "@/lib/application-utils";
import { useState, useMemo, memo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Copy, Check, Eye, EyeOff } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import * as Diff from "diff";

interface OutputCardProps {
  title: string;
  icon: React.ReactNode;
  content: React.ReactNode;
  copyText: string;
  index: number;
  originalText?: string;
  showPlainTextCopy?: boolean;
}

const yieldToMain = (): Promise<void> => {
  const win = window as Window & { scheduler?: { yield?: () => Promise<void> } };
  if (typeof win.scheduler?.yield === "function") {
    return win.scheduler.yield();
  }
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
};

let lastCopyAnnouncement = "";

/** Expressive Material card for displaying a section of the output */
const OutputCard = ({ title, icon, content, copyText, index, originalText, showPlainTextCopy }: OutputCardProps) => {
  const [copied, setCopied] = useState<"original" | "plain" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [showDiff, setShowDiff] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const announce = (text: string) => {
    // VoiceOver skips identical consecutive live-region updates even after clearing.
    const next = text === lastCopyAnnouncement ? `${text}\u00A0` : text;
    lastCopyAnnouncement = text;
    setAnnouncement("");
    window.requestAnimationFrame(() => setAnnouncement(next));
  };

  const handleCopy = async (format: "original" | "plain") => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(format === "plain" ? markdownToPlainText(copyText) : copyText);
      setCopied(format);
      announce(format === "plain" ? "Copied plain text" : "Copied");
      copyTimerRef.current = window.setTimeout(() => {
        setCopied((current) => (current === format ? null : current));
        setAnnouncement("");
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      announce("Copy failed");
      toast({
        title: "Copy failed",
        description: "Clipboard access was blocked. Please select and copy the text manually.",
        variant: "destructive",
      });
    }
  };

  // Calculate diff lazily only when the user actually toggles "Show Changes"
  const [diff, setDiff] = useState<Diff.Change[] | null>(null);

  useEffect(() => {
    if (!showDiff || !originalText) {
      return;
    }

    let cancelled = false;
    void yieldToMain().then(() => {
      if (!cancelled) {
        setDiff(Diff.diffWords(originalText, copyText));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [showDiff, originalText, copyText]);

  // Render diff elements only when showing diff or when diff changes
  const diffElements = useMemo(() => {
    if (!showDiff || !diff) return null;

    return (
      <div className="font-mono text-xs whitespace-pre-wrap leading-relaxed">
        {diff.map((part, i) => {
          const color = part.added
            ? "text-green-800 bg-green-100 dark:bg-green-900/30 dark:text-green-300"
            : part.removed
              ? "text-red-800 bg-red-100 dark:bg-red-900/30 dark:text-red-300 line-through decoration-red-700 dark:decoration-red-400"
              : "text-muted-foreground opacity-80";
          return (
            <span key={i} className={color}>
              {part.added && <span className="sr-only">Added: </span>}
              {part.removed && <span className="sr-only">Removed: </span>}
              {part.value}
            </span>
          );
        })}
      </div>
    );
  }, [showDiff, diff]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 40, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.5,
        delay: index * 0.1,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <Card className="group relative overflow-hidden transition-[transform,box-shadow] duration-300 hover:neon-glow hover:-translate-y-1">
        {/* Top accent border */}
        <div className="absolute left-0 right-0 top-0 h-1 gradient-neon" />

        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-110">
              {icon}
            </div>
            <CardTitle className="text-lg">{title}</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {originalText && (
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={showDiff}
                onClick={() => setShowDiff(!showDiff)}
                className="gap-2 text-xs transition-colors duration-200"
              >
                {showDiff ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide Changes
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    Show Changes
                  </>
                )}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleCopy("original")}
              aria-label={`Copy ${title}`}
              className="gap-2 text-xs transition-colors duration-200"
            >
              {copied === "original" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Copy
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </Button>
            {showPlainTextCopy && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs transition-colors duration-200"
                aria-label={`Copy ${title} as plain text`}
                onClick={() => void handleCopy("plain")}
              >
                {copied === "plain" ? (
                  <>
                    <Check className="mr-1 h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Copy Plain Text
                  </>
                ) : (
                  "Copy Plain Text"
                )}
              </Button>
            )}
            <span role="status" className="text-xs font-medium text-primary min-w-0">
              {announcement}
            </span>
          </div>
        </CardHeader>

        <CardContent className="text-sm leading-relaxed text-card-foreground/90 whitespace-pre-wrap">
          {diffElements || content}
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default memo(OutputCard);

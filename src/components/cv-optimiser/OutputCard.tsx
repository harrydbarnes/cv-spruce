import { markdownToPlainText } from "@/lib/application-utils";
import { useState, useMemo, memo, useEffect } from "react";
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

/** Expressive Material card for displaying a section of the output */
const OutputCard = ({ title, icon, content, copyText, index, originalText, showPlainTextCopy }: OutputCardProps) => {
  const [copied, setCopied] = useState<"original" | "plain" | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const { toast } = useToast();

  const handleCopy = async (format: "original" | "plain") => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(format === "plain" ? markdownToPlainText(copyText) : copyText);
      setCopied(format);
      setTimeout(() => setCopied((current) => current === format ? null : current), 2000);
    } catch {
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

    const timer = setTimeout(() => {
      setDiff(Diff.diffWords(originalText, copyText));
    }, 0);

    return () => clearTimeout(timer);
  }, [showDiff, originalText, copyText]);

  // Render diff elements only when showing diff or when diff changes
  const diffElements = useMemo(() => {
    if (!showDiff || !diff) return null;

    return (
      <div className="font-mono text-xs whitespace-pre-wrap leading-relaxed">
        {diff.map((part, i) => {
          const color = part.added
            ? "text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400"
            : part.removed
              ? "text-red-600 bg-red-100 dark:bg-red-900/30 dark:text-red-400 line-through decoration-red-500"
              : "text-muted-foreground opacity-70";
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
      <Card className="group relative overflow-hidden transition-all duration-300 hover:neon-glow hover:-translate-y-1">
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
                onClick={() => setShowDiff(!showDiff)}
                className="gap-2 text-xs transition-all duration-200"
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
              className="gap-2 text-xs transition-all duration-200"
            >
              {copied === "original" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-secondary" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </Button>
            {showPlainTextCopy && (
              <Button variant="ghost" size="sm" className="text-xs" onClick={() => void handleCopy("plain")}>
                {copied === "plain" ? "Copied" : "Copy Plain Text"}
              </Button>
            )}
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

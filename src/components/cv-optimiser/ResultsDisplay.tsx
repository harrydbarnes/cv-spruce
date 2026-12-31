import { CvReview } from "@/components/CvReview";
import { memo, useState } from "react";
import { FileText, Mail, MessageSquare, TrendingUp, Target, ExternalLink, Kanban, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import OutputCard from "./OutputCard";
import type { GeminiResponse } from "@/lib/gemini-api";
import {
  printCleanDocument,
  PDF_THEME_OPTIONS,
  type PdfTheme,
} from "@/lib/application-utils";
import { getSafeHttpUrl } from "@/lib/validation-utils";

interface ResultsDisplayProps {
  data: GeminiResponse;
  originalCvText: string;
  onSaveToBoard?: () => void;
  savedToBoard?: boolean;
}

/** Renders the output sections as expressive Material cards */
const ResultsDisplay = ({
  data,
  originalCvText,
  onSaveToBoard,
  savedToBoard,
}: ResultsDisplayProps) => {
  const [pdfTheme, setPdfTheme] = useState<PdfTheme>("classic");

  // Format interview Q&As as readable text for copy
  const qnaCopyText = data.interview_qna
    ?.map((item, i) => `Q${i + 1}: ${item.question}\nA${i + 1}: ${item.answer}`)
    .join("\n\n") || "";

  // Format industry updates as readable text for copy
  const updatesCopyText = data.industry_updates
    ?.map((item, i) => `${i + 1}. ${item.update}${item.source ? ` (Source: ${item.source})` : ""}`)
    .join("\n\n") || "";

  return (
    <div className="space-y-6">
      <div className="bg-card rounded-xl border border-border p-6 shadow-sm mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <Target className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold">Match Analysis</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={pdfTheme} onValueChange={(v) => setPdfTheme(v as PdfTheme)}>
              <SelectTrigger aria-label="CV PDF theme" className="h-8 w-36 bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PDF_THEME_OPTIONS.map((t) => (
                  <SelectItem key={t.id} value={t.id} className="text-xs">
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => printCleanDocument("Tailored CV", data.tailored_cv, pdfTheme)}
              className="gap-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Export CV PDF
            </Button>
            {onSaveToBoard && (
              <Button
                type="button"
                size="sm"
                onClick={onSaveToBoard}
                disabled={savedToBoard}
                className="gap-1.5 text-xs"
              >
                <Kanban className="h-3.5 w-3.5" />
                {savedToBoard ? "Saved to Board" : "Save to Application Board"}
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-col md:flex-row gap-6">
          <div className="flex-shrink-0 flex flex-col items-center justify-center p-4 bg-muted rounded-lg w-full md:w-32 h-fit">
            <span className="kpi-value text-3xl font-bold text-primary">{data.match_percentage}%</span>
            <span className="text-xs text-muted-foreground text-center mt-1">Initial Match</span>
          </div>

          <div className="flex-grow space-y-6">
            {/* Positives Section */}
            {data.matching_highlights && data.matching_highlights.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2 text-green-700 dark:text-green-400 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-green-700 dark:bg-green-400" aria-hidden="true" />
                  Key Strengths (Positives)
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  {data.matching_highlights.map((highlight, index) => (
                    <li key={`pos-${index}`} className="text-sm text-card-foreground/80">
                      {highlight}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Gaps Section */}
            <div>
              <h3 className="text-sm font-semibold mb-2 text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-700 dark:bg-amber-400" aria-hidden="true" />
                Identified Skill Gaps to Address
              </h3>
              {data.missing_skills.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1">
                  {data.missing_skills.map((skill, index) => (
                    <li key={`gap-${index}`} className="text-sm text-card-foreground/80">
                      {skill}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-card-foreground/80">No significant skill gaps identified. Strong match!</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <CvReview cv={data.tailored_cv} source={originalCvText} />
      <OutputCard
        title="Tailored CV"
        icon={<FileText className="h-5 w-5" />}
        content={data.tailored_cv}
        copyText={data.tailored_cv}
        showPlainTextCopy
        index={0}
        // Pass original text for diffing.
        // Note: Comparing raw extracted text with markdown output might be noisy,
        // but it provides the requested functionality.
        originalText={originalCvText}
      />

      {data.cover_letter && (
        <OutputCard
          title="Cover Letter"
          icon={<Mail className="h-5 w-5" />}
          content={data.cover_letter}
          copyText={data.cover_letter}
          showPlainTextCopy
          index={1}
        />
      )}

      {data.interview_qna && (
        <OutputCard
          title="Interview Q&amp;As"
          icon={<MessageSquare className="h-5 w-5" />}
          content={
            <div className="space-y-5">
              {data.interview_qna.map((item, i) => (
                <div key={i} className="space-y-1.5">
                  <p className="font-semibold text-foreground">
                    Q{i + 1}: {item.question}
                  </p>
                  <p className="text-card-foreground/80 pl-4 border-l-2 border-primary/30">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          }
          copyText={qnaCopyText}
          index={2}
        />
      )}

      {data.industry_updates && (
        <OutputCard
          title="Industry Updates"
          icon={<TrendingUp className="h-5 w-5" />}
          content={
            <ol className="list-decimal space-y-3 pl-5">
              {data.industry_updates.map((item, i) => {
                const safeSourceUrl = getSafeHttpUrl(item.source);
                return (
                <li key={i} className="text-card-foreground/80">
                  <span>{item.update}</span>
                  {safeSourceUrl && (
                    <a
                      href={safeSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 inline-flex items-center text-xs text-primary hover:underline gap-0.5"
                    >
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </li>
                );
              })}
            </ol>
          }
          copyText={updatesCopyText}
          index={3}
        />
      )}
    </div>
  );
};

export default memo(ResultsDisplay);

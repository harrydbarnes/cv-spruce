import { useCallback, useId, useState, memo } from "react";
import { motion } from "framer-motion";
import { Upload, FileText, X, Loader2, Trash2, ChevronDown } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { extractTextFromFile } from "@/lib/extract-text";
import { ModelType } from "@/lib/types";
import { MODEL_PROVIDER_NAMES } from "@/lib/constants";

export interface SavedCV {
  name: string;
  content: string;
  date: number;
}

interface FileUploadProps {
  label: string;
  description?: string;
  onTextExtracted: (text: string, fileName: string) => void;
  onError: (error: string) => void;
  saveCV?: boolean;
  onSaveCVChange?: (checked: boolean) => void;
  savedCVs?: SavedCV[];
  onSelectCV?: (cv: SavedCV) => void;
  onDeleteCV?: (name: string) => void;
  fileName?: string | null;
  selectedModel?: ModelType;
}

/** Drag-and-drop file upload with text extraction */
const FileUpload = ({
  label,
  description,
  onTextExtracted,
  onError,
  saveCV = false,
  onSaveCVChange,
  savedCVs = [],
  onSelectCV,
  onDeleteCV,
  fileName: externalFileName,
  selectedModel,
}: FileUploadProps) => {
  const saveCvId = useId();
  const [internalFileName, setInternalFileName] = useState<string | null>(null);
  const fileName = externalFileName !== undefined ? externalFileName : internalFileName;

  const [extracting, setExtracting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [savedMenuOpen, setSavedMenuOpen] = useState(false);

  const handleFile = useCallback(
    async (file: File) => {
      if (externalFileName === undefined) setInternalFileName(file.name);
      setExtracting(true);
      try {
        const text = await extractTextFromFile(file);
        onTextExtracted(text, file.name);
      } catch (err: unknown) {
        onError(err instanceof Error ? err.message : "Failed to extract text from the file.");
        if (externalFileName === undefined) setInternalFileName(null);
      } finally {
        setExtracting(false);
      }
    },
    [onTextExtracted, onError, externalFileName]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const clear = () => {
    if (externalFileName === undefined) setInternalFileName(null);
    onTextExtracted("", "");
  };

  const handleSelectCV = (value: string) => {
    const cv = savedCVs.find((c) => c.name === value);
    if (cv) {
      if (externalFileName === undefined) setInternalFileName(cv.name);
      onSelectCV?.(cv);
      setSavedMenuOpen(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <Label className="flex items-center gap-2 text-sm font-semibold">
          <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
          {label}
        </Label>
        {onSaveCVChange && (
          <div className="flex items-center gap-2">
            <Label htmlFor={saveCvId} className="text-xs cursor-pointer">
              Save CV
            </Label>
            <Switch
              id={saveCvId}
              checked={saveCV}
              onCheckedChange={onSaveCVChange}
            />
          </div>
        )}
      </div>

      {description && (
        <p className="mb-2 text-xs text-muted-foreground">{description}</p>
      )}

      {selectedModel && (
        <p className="mb-2 text-xs text-muted-foreground">
          Text extraction runs in your browser. Generating sends the CV to {MODEL_PROVIDER_NAMES[selectedModel]}.
        </p>
      )}

      {fileName ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3"
        >
          {extracting ? (
            <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
          ) : (
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
          )}
          <span className="flex-1 truncate text-sm font-medium">{fileName}</span>
          {!extracting && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={clear}
                  aria-label="Remove file"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Remove file</p>
              </TooltipContent>
            </Tooltip>
          )}
        </motion.div>
      ) : (
        <div className="space-y-4">
          {savedCVs.length > 0 && (
            <Popover open={savedMenuOpen} onOpenChange={setSavedMenuOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-between font-normal"
                  aria-label="Select saved CV"
                  aria-expanded={savedMenuOpen}
                >
                  <span className="truncate">Select a saved CV</span>
                  <ChevronDown className="ml-2 h-4 w-4 opacity-50" aria-hidden="true" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[var(--radix-popover-trigger-width)] p-1"
              >
                <ul className="space-y-0.5" aria-label="Saved CVs">
                  {savedCVs.map((cv) => (
                    <li key={cv.name} className="flex items-center gap-1 rounded-sm hover:bg-accent">
                      <button
                        type="button"
                        className="min-h-8 flex-1 truncate rounded-sm px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => handleSelectCV(cv.name)}
                      >
                        {cv.name}
                      </button>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="mr-0.5 h-7 w-7 shrink-0 hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => {
                              setSavedMenuOpen(false);
                              setDeleteId(cv.name);
                            }}
                            aria-label={`Delete ${cv.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Delete {cv.name}</p>
                        </TooltipContent>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          )}

          <label
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors duration-300 focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background ${
              dragOver
                ? "border-hero-500 bg-hero-100/20"
                : "border-border hover:border-hero-500 hover:bg-hero-100/10"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <Upload className="mb-2 h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-medium text-muted-foreground">
              Drop a file here or click to browse
            </span>
            <span className="mt-1 text-xs text-muted-foreground">
              PDF (up to 50 pages), DOCX or TXT · 5 MB max
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              className="sr-only"
              onChange={handleInputChange}
            />
          </label>
        </div>
      )}

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Saved CV?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteId}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.stopPropagation();
                if (deleteId) onDeleteCV?.(deleteId);
                setDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

// Memoized to prevent re-renders when parent state changes (e.g. typing in job spec)
export default memo(FileUpload);

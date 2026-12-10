import { Button } from "@/components/ui/button";
import type { DraftSyncControls } from "@/hooks/use-local-draft";

interface DraftSyncBannerProps<T> {
  error: string;
  sync: DraftSyncControls<T>;
}

export function DraftSyncBanner<T>({ error, sync }: DraftSyncBannerProps<T>) {
  if (!error && !sync.conflict) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
    >
      <span>{error || "This draft differs from the cloud copy."}</span>
      <div className="flex flex-wrap gap-2">
        {sync.conflict ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void sync.keepLocal()}
            >
              Keep this device&apos;s draft
            </Button>
            {sync.hasCloudCopy && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={sync.useCloud}
              >
                Use cloud draft
              </Button>
            )}
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={sync.retrySync}
          >
            Retry sync
          </Button>
        )}
      </div>
    </div>
  );
}

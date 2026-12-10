import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { checkJobSpecAgainstPreferences, type CareerPreferences } from "@/lib/profile-types";

export function JobPreferenceWarnings({ spec, preferences }: { spec: string; preferences: CareerPreferences }) {
  const warnings = checkJobSpecAgainstPreferences(spec, preferences);
  if (!warnings.length) return null;

  return (
    <Alert role="status" className="border-amber-600">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Check against your preferences</AlertTitle>
      <AlertDescription>
        <ul className="list-disc space-y-1 pl-4">
          {warnings.map((warning) => <li key={warning}>{warning}</li>)}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

import { privateMode } from "@/lib/workspace-storage";
import { useState, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Key, Info, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ModelType } from "@/lib/types";
import { MODEL_PROVIDER_NAMES } from "@/lib/constants";

interface ApiKeyInputProps {
  value: string;
  onChange: (value: string) => void;
  saveKey: boolean;
  onSaveKeyChange: (save: boolean) => void;
  provider?: ModelType;
}

const providerConfig: Record<ModelType, { label: string; link: string; linkText: string; placeholder: string }> = {
  gemini: {
    label: "Gemini API Key",
    link: "https://aistudio.google.com/app/apikey",
    linkText: "Google AI Studio",
    placeholder: "Enter your Gemini API key"
  },
  claude: {
    label: "Claude API Key",
    link: "https://console.anthropic.com/settings/keys",
    linkText: "Anthropic Console",
    placeholder: "Enter your Claude API key"
  },
  openai: {
    label: "OpenAI API Key",
    link: "https://platform.openai.com/api-keys",
    linkText: "OpenAI Platform",
    placeholder: "Enter your OpenAI API key"
  }
};

/** Password-masked input for the API key */
const ApiKeyInput = ({ value, onChange, saveKey, onSaveKeyChange, provider = "gemini" }: ApiKeyInputProps) => {
  const [visible, setVisible] = useState(false);
  const config = providerConfig[provider];
  const providerName = MODEL_PROVIDER_NAMES[provider];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="api-key" className="flex items-center gap-2 text-sm font-semibold">
            <Key className="h-4 w-4 text-primary" />
            {config.label}
          </Label>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="cursor-pointer rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                aria-label="Where to find your API key"
              >
                <Info className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="bg-tooltip-blue border-tooltip-blue text-white w-auto p-2 shadow-none text-xs">
              <p>
                Get your API key from{" "}
                <a
                  href={config.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold"
                >
                  {config.linkText}
                </a>
              </p>
            </PopoverContent>
          </Popover>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="save-key" className="text-xs cursor-pointer">Save API Key</Label>
          <Switch
            disabled={privateMode}
            id="save-key"
            checked={saveKey}
            onCheckedChange={onSaveKeyChange}
          />
        </div>
      </div>
      <p className="mb-2 text-xs text-muted-foreground">
        {privateMode ? "Private session: your key is held in memory only." : saveKey
          ? `Your key is stored in your browser's local storage for seven days and never sent to any server other than the ${providerName} API.`
          : `Your key is stored only in this browser session and never sent to any server other than the ${providerName} API.`}
      </p>
      <div className="relative">
        <Input
          id="api-key"
          type={visible ? "text" : "password"}
          placeholder={config.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pr-24 transition-[border-color,box-shadow] duration-200 focus:neon-glow"
        />
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-2">
          <AnimatePresence>
            {saveKey && (
              <motion.span
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                className="text-xs text-primary flex items-center gap-1 font-medium pointer-events-none select-none"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                Saved
              </motion.span>
            )}
          </AnimatePresence>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setVisible(!visible)}
            aria-pressed={visible}
            aria-label="Show API key"
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </motion.div>
  );
};

export default memo(ApiKeyInput);

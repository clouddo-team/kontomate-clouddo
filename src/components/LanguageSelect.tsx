import { useId } from "react";
import { Globe } from "lucide-react";
import { LANGUAGES, isLang, t } from "@/i18n";
import { useLanguage } from "@/i18n/provider";
import { useAuth } from "@/contexts/AuthContext";
import { finance } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Language picker (Radix Select styled with the app tokens: keyboard and screen-reader friendly). The choice is saved in
 * this browser and, for the owner, as the server setting "language" — so notifications and monthly
 * reports use it too.
 */
export function LanguageSelect({ variant = "inline", className }: { variant?: "inline" | "row"; className?: string }) {
  const { lang, setLanguage } = useLanguage();
  const { user } = useAuth();
  const id = useId();

  const change = async (value: string) => {
    if (!isLang(value)) return;
    await setLanguage(value);
    if (user?.role === "owner") finance("settings.set", { key: "language", value }).catch(() => { /* offline: local choice still applies */ });
  };

  const picker = (
    <Select value={lang} onValueChange={change}>
      <SelectTrigger
        id={id}
        aria-label={t("common.language")}
        className={cn(
          "text-sm font-medium text-foreground",
          variant === "row"
            ? "h-11 w-full gap-3 border-0 bg-transparent px-3 text-muted-foreground shadow-none hover:bg-sidebar-accent hover:text-foreground focus:ring-sidebar-ring focus:ring-offset-0"
            : "h-10 w-auto min-w-[9rem] gap-2 bg-background",
          className,
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Globe className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          <SelectValue />
        </div>
      </SelectTrigger>
      <SelectContent className="max-h-[min(24rem,var(--radix-select-content-available-height))] border-border">
        {LANGUAGES.map((l) => (
          <SelectItem key={l.code} value={l.code} className="h-10 cursor-pointer text-sm">{l.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return picker;
}

export default LanguageSelect;

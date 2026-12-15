// "How KontoMate works" in three steps (04.12.2026): new users didn't see that the app knows only what they
// import, and kept asking. Shown in the welcome guide and, until closed, at the top of the Import page.
// Quiet by design: numbered steps, side by side and joined by a hairline from lg (at 768 px the sidebar leaves too little width), no tinted boxes.
import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { DataSafetyLink } from "@/components/DataSafety";

const STEPS = [
  { title: "howItWorks.step1", text: "howItWorks.step1Text" },
  { title: "howItWorks.step2", text: "howItWorks.step2Text" },
  { title: "howItWorks.step3", text: "howItWorks.step3Text" },
] as const;

const HIDDEN_KEY = "kontomate-how-it-works-hidden";

/** `bare`: inside another card (the welcome guide), a top hairline instead of a card of its own. */
export function HowItWorks({ closable = false, safetyLink = true, bare = false, className }: { closable?: boolean; safetyLink?: boolean; bare?: boolean; className?: string }) {
  const [hidden, setHidden] = useState(() => closable && localStorage.getItem(HIDDEN_KEY) === "1");
  if (hidden) return null;
  return (
    <section aria-labelledby="how-title" className={cn("relative", bare ? "border-t border-border pt-5" : "card-soft rounded-lg border border-border bg-card p-4 sm:p-5", className)}>
      <h2 id="how-title" className="pr-10 text-[17px] font-semibold leading-tight tracking-tight">{t("howItWorks.title")}</h2>
      {closable && (
        <Button size="icon" variant="ghost" className="absolute right-2 top-2 h-10 w-10 text-muted-foreground" aria-label={t("howItWorks.hide")}
          onClick={() => { localStorage.setItem(HIDDEN_KEY, "1"); setHidden(true); }}><X /></Button>
      )}
      <ol className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        {STEPS.map(({ title, text }, i) => (
          <li key={title} className="flex items-start gap-3 lg:flex-col lg:items-stretch">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-foreground/20 text-xs font-semibold tabular-nums" aria-hidden>{i + 1}</span>
              {i < STEPS.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-border lg:block" />}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium leading-snug">{t(title)}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(text)}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <p className="text-sm text-muted-foreground">{t("howItWorks.note")}</p>
        {safetyLink && <DataSafetyLink className="shrink-0 self-start lg:self-auto" />}
      </div>
    </section>
  );
}

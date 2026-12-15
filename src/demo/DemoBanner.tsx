// Demo build only: the permanent "Demo: nothing is saved" bar across the top of every page.
// demo.css shifts the fixed sidebar, sticky page headers and the mobile menu button below it.
import { Info } from "lucide-react";
import { t } from "@/i18n";
import { DOWNLOAD_URL } from "@/lib/app";
import { useLanguage } from "@/i18n/provider";
import "./demo.css";


export function DemoBanner() {
  useLanguage(); // re-render when the language changes
  return (
    <div role="status" className="demo-bar fixed inset-x-0 top-0 z-[45] flex items-center justify-center gap-2 bg-primary px-3 text-xs font-semibold text-primary-foreground sm:text-sm">
      <Info className="h-4 w-4 shrink-0" aria-hidden />
      <span className="truncate">{t("demo.banner")}</span>
      <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer" className="tap-target shrink-0 underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">
        {t("demo.download")}
      </a>
    </div>
  );
}

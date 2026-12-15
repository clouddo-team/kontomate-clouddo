import { useEffect } from "react";
import { Sparkles, TrendingUp, Wrench, type LucideIcon } from "lucide-react";
import { Page, Panel } from "@/components/finance/ui";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLanguage, t, type MessageKey } from "@/i18n";
import { BUILD_ID, LATEST_VERSION, RELEASES, type ReleaseKind } from "@/content/releases";
import { markReleasesSeen } from "@/lib/releases-seen";

const KIND: Record<ReleaseKind, { label: MessageKey; icon: LucideIcon; tone: string }> = {
  new: { label: "releases.kind.new", icon: Sparkles, tone: "bg-primary text-primary-foreground" },
  improved: { label: "releases.kind.improved", icon: TrendingUp, tone: "bg-success/15 text-success" },
  fixed: { label: "releases.kind.fixed", icon: Wrench, tone: "bg-secondary text-foreground" },
};

/** What's new: the release notes, newest first, and the build this browser is running. */
const Releases = () => {
  const lang = getLanguage();
  useEffect(() => { markReleasesSeen(); }, []);
  return (
    <Page title={t("releases.title")} subtitle={t("releases.subtitle")}>
      <div className="space-y-4">
        {RELEASES.map((r) => (
          <Panel key={r.version}
            title={<span className="flex flex-wrap items-center gap-2">{t("releases.version", { version: r.version })}
              {r.version === LATEST_VERSION && <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{t("releases.latest")}</span>}</span>}
            description={formatDate(r.date)}>
            <ul className="space-y-3">
              {r.items.map((it, i) => {
                const { label, icon: Icon, tone } = KIND[it.kind];
                return (
                  <li key={i} className="grid grid-cols-1 items-start gap-1.5 text-sm sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-3">
                    {/* Phones: the label sits above its text; wider: a fixed label column, so every text starts on one line
                        (labels of different widths pushed them about). */}
                    <span className={cn("inline-flex items-center gap-1 justify-self-start rounded-sm px-1.5 py-0.5 text-xs font-bold sm:mt-0.5", tone)}>
                      <Icon className="h-3.5 w-3.5" aria-hidden /> {t(label)}
                    </span>
                    <span className="min-w-0">{it.text[lang] ?? it.text.en}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
        <p className="text-center text-xs text-muted-foreground">{t("releases.build", { build: BUILD_ID })}</p>
      </div>
    </Page>
  );
};

export default Releases;

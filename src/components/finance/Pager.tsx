// Previous / next with "Page x of y", for lists shown a page at a time (admin user list, activity log).
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function Pager({ page, pages, onPage, className }: { page: number; pages: number; onPage: (p: number) => void; className?: string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={t("pager.label")} className={className ?? "flex items-center justify-between gap-3 pt-3"}>
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft /> {t("pager.prev")}
      </Button>
      <span className="text-sm text-muted-foreground" aria-live="polite">{t("pager.page", { page, pages })}</span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t("pager.next")} <ChevronRight />
      </Button>
    </nav>
  );
}

// Pages are separate files (lazy routes). After a new deploy, a tab opened before it still asks for the old file
// names, which no longer exist: the server answers with index.html, the import fails, and the page stayed empty
// until a manual reload. lazyPage() (src/lib/lazy-page.ts) reloads once by itself in that case; PageBoundary catches anything else a page
// throws while loading or rendering, so the rest of the app (menu, other pages) keeps working.
import { Component, useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("Page failed:", error); }
  componentDidUpdate(prev: { resetKey: string }) {
    // Opening another page tries again.
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto grid min-h-[60vh] max-w-sm place-items-center px-4 text-center">
        <div className="space-y-3">
          <AlertTriangle className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="font-semibold">{t("common.pageFailedTitle")}</p>
          <p className="text-sm text-muted-foreground">{t("common.pageFailedText")}</p>
          <Button onClick={() => window.location.reload()}><RotateCw /> {t("common.reload")}</Button>
        </div>
      </div>
    );
  }
}

/** Error boundary for the routed page; also scrolls to the top when the page changes. */
export function PageBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // A new page starts at its top: the browser kept the old page's scroll, so a short page could open on empty space.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return <Boundary resetKey={pathname}>{children}</Boundary>;
}

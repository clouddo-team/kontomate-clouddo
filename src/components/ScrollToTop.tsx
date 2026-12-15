import { useState, useEffect } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Floating "scroll to top" bubble button.
 * Appears in the bottom-right corner after scrolling down 300px.
 */
export function ScrollToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 300);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    // Check initial position
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <button
      onClick={scrollToTop}
      aria-label={t("common.scrollTop")}
      className={cn(
        "fixed bottom-6 right-6 z-50",
        "h-12 w-12 rounded-full",
        "bg-primary",
        "text-primary-foreground border border-primary",
        "flex items-center justify-center",
        "transition-all duration-300 ease-out",
        "hover:bg-primary/90",
        "active:scale-95",
        visible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-4 pointer-events-none"
      )}
    >
      <ArrowUp className="h-5 w-5" />
    </button>
  );
}

import { cn } from "@/lib/utils";

/** KontoMate: a bold "K" whose upper arm is a rising arrow. Same drawing as public/favicon.svg and
 * scripts/generate-icons.mjs. */
const LOGO_STEM = "M17 13H27V51H17Z";
const LOGO_LEG = "M27 33 47.5 51H35.5L27 43.5Z";
const LOGO_ARROW = "M22.3 35.6 37.1 18.9 33.8 16.1 47 13 45.8 26.5 42.5 23.7 27.7 40.4Z";

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-9 w-9 shrink-0", className)} aria-hidden focusable="false">
      <rect width="64" height="64" rx="14" fill="#fcd535" />
      <path d={LOGO_STEM} fill="#181a20" />
      <path d={LOGO_LEG} fill="#181a20" />
      <path d={LOGO_ARROW} fill="#181a20" />
    </svg>
  );
}

export default Logo;

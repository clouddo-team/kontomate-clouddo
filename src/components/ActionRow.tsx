// One row of a settings list (Settings → Your data): title and one line of text on the left, the action on the
// right from sm, stacked below that. Rows sit in a `divide-y` list, so they line up with each other whatever
// their text length (04.12.2026; the earlier side-by-side blocks never shared a baseline).
import type { ReactNode } from "react";

export function ActionRow({ title, text, children }: { title: ReactNode; text: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0 max-w-prose">
        <p className="font-medium leading-snug">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}

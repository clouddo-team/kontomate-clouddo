// "Is my data safe?" (04.12.2026, rewritten for the local app 15.12.2026): six short reassurances, not an inventory
// of what is stored. Each must stay true of the code:
//   - read-only by design: no payment, transfer or order feature; platform keys must be read-only (Binance, Kraken,
//     Coinbase and Bybit refuse keys that can trade; Trading 212 and eToro can't be checked, the steps say so; an IBKR
//     Flex token only reads); MCP tools can't delete or move money;
//   - local: the database is a folder on this computer (server/app.ts); there's no account or KontoMate server, and
//     nothing is sent to us (prices, the user's own AI, bank and platform calls only);
//   - keys: connections.json and ai.json, encrypted with the OS key store, never in the database, backups or exports;
//   - files: imported_files keeps name + SHA-256 only; with AI on, the file goes only to the user's own AI provider;
//   - the optional app lock and the hide-amounts toggle;
//   - MIT code; backups, export and delete-all in Settings.
// Change the texts when one of those changes.
// Quiet by design: no boxes inside boxes, one shield mark, neutral line icons, hairline dividers.
// Shown in Settings → Your data, and as a link on the Import page and in "How KontoMate works".
import { Ban, Code2, FileX2, HardDrive, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { t, type MessageKey } from "@/i18n";

const POINTS: { icon: typeof Ban; title: MessageKey; text: MessageKey }[] = [
  { icon: HardDrive, title: "safety.local", text: "safety.localText" },
  { icon: Ban, title: "safety.money", text: "safety.moneyText" },
  { icon: KeyRound, title: "safety.keys", text: "safety.keysText" },
  { icon: FileX2, title: "safety.files", text: "safety.filesText" },
  { icon: Lock, title: "safety.lock", text: "safety.lockText" },
  { icon: Code2, title: "safety.open", text: "safety.openText" },
];

/** The shield mark: a neutral round tile. */
function Mark() {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground" aria-hidden>
      <ShieldCheck className="h-5 w-5" />
    </span>
  );
}

/** The six reassurances: an icon, a short title and one sentence each, in an open grid. */
export function DataSafety({ wide = true, className }: { wide?: boolean; className?: string }) {
  return (
    // wide (a page with the sidebar): 2 columns from lg, 3 from xl; in the dialog (no sidebar) 2 from sm.
    <ul className={cn("grid grid-cols-1 gap-x-8 gap-y-5", wide ? "lg:grid-cols-2 xl:grid-cols-3" : "sm:grid-cols-2", className)}>
      {POINTS.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex gap-3">
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-medium leading-snug">{t(title)}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(text)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Settings → Your data: the mark, title and lead above the grid. */
export function DataSafetySection({ className }: { className?: string }) {
  return (
    <section aria-labelledby="safety-title" className={className}>
      <div className="flex items-start gap-3">
        <Mark />
        <div className="min-w-0">
          <h3 id="safety-title" className="font-semibold tracking-tight">{t("safety.title")}</h3>
          <p className="text-sm text-muted-foreground">{t("safety.lead")}</p>
        </div>
      </div>
      <DataSafety className="mt-6" />
    </section>
  );
}

/** A small "Is my data safe?" link that opens the reassurances in a dialog. */
export function DataSafetyLink({ className }: { className?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="link" className={cn("tap-target h-auto gap-1.5 p-0 text-sm font-normal text-muted-foreground hover:text-foreground", className)}>
          <ShieldCheck className="h-4 w-4" aria-hidden /> {t("safety.link")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 px-0 pr-10 text-left sm:pr-8">
          <Mark />
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="tracking-tight">{t("safety.title")}</DialogTitle>
            <DialogDescription>{t("safety.lead")}</DialogDescription>
          </div>
        </DialogHeader>
        <DataSafety wide={false} className="mt-2" />
      </DialogContent>
    </Dialog>
  );
}

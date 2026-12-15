import { useEffect, useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { setLimitAsker, type LimitAsk } from "@/lib/ai-limit";
import { t, tMaybe } from "@/i18n";

/** The question withAiLimit() (src/lib/ai-limit.ts) asks when a daily AI limit is reached. Mounted once in App. */
export function AiLimitPromptHost() {
  const [ask, setAsk] = useState<LimitAsk | null>(null);
  useEffect(() => {
    setLimitAsker(setAsk);
    return () => setLimitAsker(null);
  }, []);
  const close = (ok: boolean) => {
    ask?.answer(ok);
    setAsk(null);
  };
  const feature = ask ? tMaybe(`ai.limitKind.${ask.kind}`) ?? ask.kind : "";
  return (
    <AlertDialog open={!!ask} onOpenChange={(open) => { if (!open) close(false); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("ai.limitReachedTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("ai.limitReachedText", { feature })}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => close(false)}>{t("ai.limitStop")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => close(true)}>{t("ai.limitAllow")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

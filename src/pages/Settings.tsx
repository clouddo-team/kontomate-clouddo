import { useEffect, useState, type ReactNode } from "react";
import { Download, FolderInput, FolderOpen, HardDriveDownload, History, Loader2, Monitor, Moon, Sun, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiPost, finance, useFinance, useFinanceMutation, useRefreshFinance } from "@/lib/api";
import { config } from "@/lib/config";
import type { Settings as SettingsData } from "@/lib/finance-types";
import { ConfirmAction, ErrorState, Field, LoadingRows, Page, Panel } from "@/components/finance/ui";
import { useTheme, type ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t, tMaybe, type MessageKey } from "@/i18n";
import { LanguageSelect } from "@/components/LanguageSelect";
import { formatDate } from "@/lib/format";
import { useOnboarding } from "@/lib/onboarding";
import { DOWNLOAD_URL } from "@/lib/app";
import { DemoDataSettings, GuideSettings } from "@/components/onboarding/Onboarding";
import { DataSafetySection } from "@/components/DataSafety";
import { ActionRow } from "@/components/ActionRow";
import { AppLockPanel } from "@/components/AppLock";
import { useLockStatus } from "@/lib/app-lock";
import { AiPanel } from "@/components/AiSettings";
import { McpPanel } from "@/components/McpSettings";
import { UpdatePanel } from "@/components/UpdateSettings";

/** The server's fixed confirmation token for delete-all; the user types the translated word. */
const DELETE_TOKEN = "ИЗТРИЙ";

const THEME_OPTIONS: { value: ThemePreference; label: MessageKey; icon: React.ElementType }[] = [
  { value: "light", label: "settings.themeLight", icon: Sun },
  { value: "dark", label: "settings.themeDark", icon: Moon },
  { value: "system", label: "settings.themeSystem", icon: Monitor },
];

/** Light / dark / follow the device. Saved in this browser only. */
function AppearancePanel() {
  const { preference, setPreference } = useTheme();
  const { toast } = useToast();
  const settings = useFinance<SettingsData>("settings.get");
  const setNav = useFinanceMutation("settings.set");
  return (
    <Panel title={t("settings.appearance")} description={t("settings.appearanceText")}>
      <fieldset>
        <legend className="sr-only">{t("settings.theme")}</legend>
        <div className="grid grid-cols-3 gap-2 rounded-md bg-secondary p-1">
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
            <label key={value} className={cn(
              "flex cursor-pointer flex-col items-center gap-1.5 rounded-sm px-2 py-2.5 text-center text-sm font-semibold transition-colors",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              preference === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}>
              <input type="radio" name="theme" value={value} checked={preference === value} onChange={() => setPreference(value)} className="sr-only" />
              <Icon className={cn("h-5 w-5", preference === value && "text-primary")} aria-hidden />
              {t(label)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <LanguageSelect />
        <p className="text-sm text-muted-foreground">{t("settings.languageText")}</p>
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={settings.data?.settings.nav_show_all === true} disabled={!settings.data || setNav.isPending}
            onCheckedChange={(v) => setNav.mutate({ key: "nav_show_all", value: v }, { onError: (e) => toast({ title: e.message, variant: "destructive" }) })}
            aria-label={t("settings.navShowAll")} aria-describedby="nav-show-all-text" />
          {t("settings.navShowAll")}
        </label>
        <p id="nav-show-all-text" className="mt-1.5 text-sm text-muted-foreground">{t("settings.navShowAllText")}</p>
      </div>
    </Panel>
  );
}

const Settings = () => {
  const q = useFinance<SettingsData>("settings.get");
  // Links from the welcome guide (/settings#lock, #mcp, #ai): the panels above load at their own pace and push the
  // target down, so scroll again a little later (unless the user scrolled meanwhile).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!q.data || !id) return;
    const go = () => document.getElementById(id)?.scrollIntoView({ block: "start" });
    go();
    let moved = false;
    const stop = () => { moved = true; };
    window.addEventListener("wheel", stop, { once: true });
    window.addEventListener("touchmove", stop, { once: true });
    const timers = [300, 900].map((ms) => window.setTimeout(() => { if (!moved) go(); }, ms));
    return () => { timers.forEach(clearTimeout); window.removeEventListener("wheel", stop); window.removeEventListener("touchmove", stop); };
  }, [q.data]);
  return (
    <Page title={t("settings.title")} subtitle={t("settings.subtitle")}>
      <AppearancePanel />
      <div className="h-4" />
      {q.isLoading ? <LoadingRows rows={8} /> : q.error || !q.data ? <Panel><ErrorState error={q.error} onRetry={() => q.refetch()} /></Panel> : (
        <div className="space-y-4">
          <NotificationsPanel data={q.data} />
          {/* The public demo has no AI key, AI apps, app lock, backups or updates: those need the desktop app. */}
          {__DEMO__ ? <DemoDesktopOnly /> : (
            <>
              <AiPanel />
              <McpPanel />
              <div id="lock" className="scroll-mt-20"><AppLockPanel /></div>
              <BackupPanel />
              <UpdatePanel />
            </>
          )}
          <DataPanel />
        </div>
      )}
    </Page>
  );
};

/** In-app notifications are always on; the desktop app also shows them as system notifications while it runs. */
function NotificationsPanel({ data }: { data: SettingsData }) {
  const s = data.settings;
  const set = useFinanceMutation("settings.set");
  const { toast } = useToast();

  const save = (key: string, value: unknown, label: string) =>
    set.mutate({ key, value }, {
      onSuccess: () => toast({ title: t("settings.saved", { label }) }),
      onError: (e) => toast({ title: t("settings.notSaved", { label }), description: e.message, variant: "destructive" }),
    });

  return (
    <Panel title={t("settings.notifications")} description={t("settings.notificationsText")}>
      <div className="divide-y divide-border">
        <SettingRow id="set-report" title={t("settings.monthlyReportText")}>
          <Switch id="set-report" checked={s.monthly_report_enabled !== false}
            onCheckedChange={(v) => save("monthly_report_enabled", v, t("settings.monthlyReport"))} />
        </SettingRow>
        <SettingRow id="set-insights" title={t("settings.insightsTitle")} hint={t("settings.insightsHint")}>
          <Switch id="set-insights" aria-describedby="set-insights-hint" checked={s.insights_enabled === true}
            onCheckedChange={(v) => save("insights_enabled", v, t("settings.insights"))} />
        </SettingRow>
      </div>
    </Panel>
  );
}

/** One settings line: the label (and a hint) on the left, its control on the right; the label names the control. */
function SettingRow({ id, title, hint, compact = false, children }: { id: string; title: string; hint?: string; compact?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex items-start justify-between gap-4", compact ? "py-3" : "py-4", "first:pt-0 last:pb-0")}>
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium">{title}</label>
        {hint && <p id={`${id}-hint`} className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

/** Demo only: one line where the desktop-only panels would be. */
function DemoDesktopOnly() {
  return (
    <Panel title={t("demo.desktopTitle")} description={t("demo.desktopText")}>
      <Button asChild><a href={DOWNLOAD_URL} target="_blank" rel="noreferrer"><Download /> {t("demo.download")}</a></Button>
    </Panel>
  );
}

interface BackupStatus {
  data_dir: string;
  backups: { name: string; size: number; created: string }[];
  can_reveal: boolean;
  can_restore?: boolean;
  can_move?: boolean;
  /** What happened at this start: a restored backup, or a restore/move that failed. */
  last_start?: { restored?: string; failed?: string };
}

/** Backups (server/backup.ts): made every day on this computer; "Back up now" and the folder. */
function BackupPanel() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["backup-status"], queryFn: () => apiPost<BackupStatus>(config.routes.backup, { action: "status" }) });
  const [busy, setBusy] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [pick, setPick] = useState("");
  /** A move into a cloud-synced folder: the server waits for a second yes (move_confirm). */
  const [cloudMove, setCloudMove] = useState<{ cloud: string; target: string } | null>(null);
  const last = status.data?.backups[0];
  const note = status.data?.last_start;
  const chosen = pick || last?.name || "";

  // Restore and Move restart the app; the server answers first, then this window closes.
  const restart = async (body: Record<string, unknown>) => {
    try {
      const r = await apiPost<{ cancelled?: boolean; restarting?: boolean; cloud?: string; target?: string }>(config.routes.backup, body);
      if (r.restarting) setRestarting(true);
      else if (r.cloud && r.target) setCloudMove({ cloud: r.cloud, target: r.target });
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  };

  const backupNow = async () => {
    setBusy(true);
    try {
      await apiPost(config.routes.backup, { action: "now" });
      toast({ title: t("settings.backupDone") });
      qc.invalidateQueries({ queryKey: ["backup-status"] });
    } catch (e) {
      toast({ title: t("settings.backupFailed"), description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t("settings.backups")} description={t("settings.backupsText")}>
      {(note?.restored || note?.failed) && (
        <p role="status" className={cn("mb-3 rounded-md px-3 py-2 text-sm", note.failed ? "bg-destructive/10 text-destructive" : "bg-secondary")}>
          {note.restored ? t("settings.restoredFrom", { name: note.restored }) : tMaybe(`error.${note.failed}`) ?? note.failed}
        </p>
      )}
      {restarting && <p role="status" className="mb-3 rounded-md bg-secondary px-3 py-2 text-sm">{t("settings.restarting")}</p>}
      <ul className="divide-y divide-border">
        <ActionRow title={t("settings.backupNow")}
          text={last ? t("settings.lastBackup", { date: formatDate(last.created, true), count: status.data?.backups.length ?? 0 }) : t("settings.noBackupYet")}>
          <Button variant="outline" onClick={backupNow} disabled={busy || !status.data}>
            {busy ? <Loader2 className="animate-spin" /> : <HardDriveDownload />} {t("settings.backupNow")}
          </Button>
        </ActionRow>
        {status.data?.can_restore && (
          <ActionRow title={t("settings.restore")} text={t("settings.restoreText")}>
            <div className="flex flex-wrap items-center gap-2">
              {status.data.backups.length > 0 && (
                <>
                  <label htmlFor="restore-pick" className="sr-only">{t("settings.restorePick")}</label>
                  <select id="restore-pick" value={chosen} onChange={(e) => setPick(e.target.value)}
                    className="h-10 rounded-sm border border-input bg-background px-3 text-sm">
                    {status.data.backups.map((b) => <option key={b.name} value={b.name}>{formatDate(b.created, true)}</option>)}
                  </select>
                  <ConfirmAction
                    trigger={<Button variant="outline" disabled={restarting || !chosen}><History /> {t("settings.restoreButton")}</Button>}
                    title={t("settings.restoreConfirmTitle")} description={t("settings.restoreConfirmText")}
                    confirmLabel={t("settings.restoreButton")} onConfirm={() => void restart({ action: "restore", name: chosen })} />
                </>
              )}
              <ConfirmAction
                trigger={<Button variant="outline" disabled={restarting}>{t("settings.restoreFile")}</Button>}
                title={t("settings.restoreConfirmTitle")} description={t("settings.restoreConfirmText")}
                confirmLabel={t("settings.restoreFile")} onConfirm={() => void restart({ action: "restore" })} />
            </div>
          </ActionRow>
        )}
        {status.data && (
          <ActionRow title={t("settings.dataFolder")} text={status.data.data_dir}>
            <div className="flex flex-wrap gap-2">
              {status.data.can_reveal && (
                <Button variant="outline" onClick={() => apiPost(config.routes.backup, { action: "reveal" }).catch(() => {})}>
                  <FolderOpen /> {t("settings.openDataFolder")}
                </Button>
              )}
              {status.data.can_move && (
                <ConfirmAction
                  trigger={<Button variant="outline" disabled={restarting}><FolderInput /> {t("settings.moveData")}</Button>}
                  title={t("settings.moveConfirmTitle")} description={t("settings.moveConfirmText")}
                  confirmLabel={t("settings.moveData")} onConfirm={() => void restart({ action: "move" })} />
              )}
              <AlertDialog open={!!cloudMove} onOpenChange={(open) => { if (!open) setCloudMove(null); }}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("settings.moveCloudTitle", { cloud: cloudMove?.cloud ?? "" })}</AlertDialogTitle>
                    <AlertDialogDescription>{t("settings.moveCloudText", { cloud: cloudMove?.cloud ?? "", folder: cloudMove?.target ?? "" })}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void restart({ action: "move_confirm" })} className="bg-destructive text-destructive-foreground hover:brightness-110">
                      {t("settings.moveCloudConfirm")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </ActionRow>
        )}
      </ul>
    </Panel>
  );
}

function DataPanel() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const refresh = useRefreshFinance();
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  // With the app lock on, deleting everything also needs its password (routes.ts, data-delete).
  const lockOn = useLockStatus().data?.enabled === true;
  const onboarding = useOnboarding();

  const exportData = async () => {
    setBusy("export");
    try {
      const data = await finance("data.export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `kontomate-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast({ title: t("settings.exportFailed"), description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const deleteAll = async () => {
    setBusy("delete");
    try {
      await apiPost(config.routes.dataDelete, lockOn ? { confirm: DELETE_TOKEN, password } : { confirm: DELETE_TOKEN });
      toast({ title: t("settings.deleted"), description: t("settings.deletedText") });
      setConfirm("");
      setPassword("");
      refresh();
      qc.invalidateQueries({ queryKey: ["backup-status"] });
    } catch (e) {
      toast({ title: t("settings.deleteFailed"), description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel title={t("settings.yourData")}>
      <div className="space-y-6">
        <DataSafetySection className="border-b border-border pb-6" />
        <ul className="divide-y divide-border">
          {onboarding.data && <GuideSettings status={onboarding.data} />}
          {onboarding.data && <DemoDataSettings status={onboarding.data} />}
          <ActionRow title={t("settings.export")} text={t("settings.exportText")}>
            <Button variant="outline" onClick={exportData} disabled={busy !== null}>{busy === "export" ? <Loader2 className="animate-spin" /> : <Download />} {t("settings.download")}</Button>
          </ActionRow>
        </ul>
        <form className="space-y-3 rounded-lg border border-destructive/40 p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); deleteAll(); }}>
          <div className="max-w-prose">
            <p className="font-medium text-destructive">{t("settings.deleteAllTitle")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("settings.deleteAllText")}</p>
            {!__DEMO__ && <p className="mt-1 text-sm text-muted-foreground">{t("settings.deleteAllBackup")}</p>}
          </div>
          <div className="max-w-sm">
            <Field id="del" label={t("settings.typeToConfirm", { word: t("settings.deleteWord") })}>
              <Input id="del" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </Field>
            {lockOn && (
              <Field id="del-password" label={t("settings.deletePassword")} className="mt-3">
                <Input id="del-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </Field>
            )}
          </div>
          <Button type="submit" variant="destructive" disabled={confirm.trim().toUpperCase() !== t("settings.deleteWord").toUpperCase() || (lockOn && !password) || busy !== null}>
            {busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />} {t("settings.deleteAll")}
          </Button>
        </form>
      </div>
    </Panel>
  );
}

export default Settings;

/** The shape of the desktop updater (electron/updater.ts) as the local server sees it: Settings → Updates. */
export interface UpdateStatus {
  version: string;
  enabled: boolean;
  /** unsupported: development or a .deb/.rpm install; latest: checked, nothing new. */
  state: "idle" | "unsupported" | "checking" | "latest" | "available" | "downloading" | "ready" | "error";
  /** install: downloads and installs itself; notify: only tells, and links to the download (unsigned releases). */
  mode: "install" | "notify";
  available?: string;
  progress?: number;
  checked_at?: string;
  error?: string;
  releases_url: string;
}

export interface UpdateHooks {
  status(): UpdateStatus;
  check(): Promise<UpdateStatus>;
  setEnabled(on: boolean): void;
  /** Restart now and install a downloaded update. */
  install(): void;
}

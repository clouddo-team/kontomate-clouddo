// "Hide amounts" (like an exchange app's eye icon). The flag lives in lib/format.ts so every
// formatEur / formatMoney / formatQuantity call masks without extra wiring; App subscribes to
// this context so a toggle re-renders the whole tree with the new flag.
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { setHideValues } from "@/lib/format";

const STORAGE_KEY = "kontomate-hide-values";

interface PrivacyContextValue {
  hidden: boolean;
  toggle: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

function readHidden(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(() => {
    const h = readHidden();
    setHideValues(h);
    return h;
  });

  const toggle = useCallback(() => {
    setHidden((prev) => {
      const next = !prev;
      setHideValues(next); // before the re-render that reads it
      try {
        if (next) localStorage.setItem(STORAGE_KEY, "1");
        else localStorage.removeItem(STORAGE_KEY);
      } catch { /* storage blocked: lasts for this visit */ }
      return next;
    });
  }, []);

  return <PrivacyContext.Provider value={{ hidden, toggle }}>{children}</PrivacyContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error("usePrivacy must be used inside PrivacyProvider");
  return ctx;
}

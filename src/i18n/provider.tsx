import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { activate, getLanguage, saveLanguage, type Lang } from "@/i18n";

interface LanguageContextValue {
  lang: Lang;
  setLanguage: (lang: Lang) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(getLanguage);

  const setLanguage = useCallback(async (next: Lang) => {
    await activate(next);
    saveLanguage(next);
    setLang(next);
  }, []);

  return <LanguageContext.Provider value={{ lang, setLanguage }}>{children}</LanguageContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider");
  return ctx;
}

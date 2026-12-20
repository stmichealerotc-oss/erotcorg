"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Language } from "@/models/types";

const LANGUAGE_STORAGE_KEY = "orthodox-library-reading-language";

interface LibraryLanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
}

const LibraryLanguageContext = createContext<LibraryLanguageContextValue | null>(null);

function isLanguage(value: string | null): value is Language {
  return value === "gez" || value === "ti" || value === "en";
}

export function LibraryLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("gez");

  useEffect(() => {
    const savedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(savedLanguage)) setLanguageState(savedLanguage);
  }, []);

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
  }, []);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);

  return (
    <LibraryLanguageContext.Provider value={value}>
      {children}
    </LibraryLanguageContext.Provider>
  );
}

export function useLibraryLanguage() {
  const context = useContext(LibraryLanguageContext);
  if (!context) {
    throw new Error("useLibraryLanguage must be used within LibraryLanguageProvider");
  }
  return context;
}

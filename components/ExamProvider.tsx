"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { data, type Exam, type Suggestion } from "./exam-data";

type Filters = {
  q: string; inst: string; spec: string; year: string; type: string;
  moduleFilter: string; level: string; onlyCorr: boolean;
};

type ExamContextValue = {
  allExams: Exam[];
  favorites: string[];
  toggleFav: (id: string) => void;
  suggestions: Suggestion[];
  addSuggestion: (s: Suggestion) => void;
  viewer: Exam | null;
  setViewer: (e: Exam | null) => void;
  filters: Filters;
  setFilters: (patch: Partial<Filters>) => void;
};

const ExamContext = createContext<ExamContextValue | null>(null);

export function useExams() {
  const ctx = useContext(ExamContext);
  if (!ctx) throw new Error("useExams must be used inside ExamProvider");
  return ctx;
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function ExamProvider({ children }: { children: React.ReactNode }) {
  const [published, setPublished] = useState<Exam[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [viewer, setViewer] = useState<Exam | null>(null);
  const [filters, setFiltersState] = useState<Filters>({
    q: "", inst: "الكل", spec: "الكل", year: "الكل", type: "all",
    moduleFilter: "الكل", level: "الكل", onlyCorr: false,
  });

  const loadLocal = useCallback(() => {
    setFavorites(readJSON<string[]>("exam-favorites", []));
    setSuggestions(readJSON<Suggestion[]>("exam-suggestions", []));
    // Published exams come from the backend API; seed/local fallback if it fails.
    fetch("/api/exams")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("api"))))
      .then((j: { exams: Exam[] }) => {
        const seedIds = new Set(data.exams.map((e) => e.id));
        setPublished(j.exams.filter((e) => !seedIds.has(e.id)));
      })
      .catch(() => setPublished(readJSON<Exam[]>("exam-published", [])));
  }, []);

  useEffect(() => {
    loadLocal();
    // Admin page writes localStorage then fires this so lists refresh without reload.
    window.addEventListener("exam-local-updated", loadLocal);
    window.addEventListener("storage", loadLocal);
    return () => {
      window.removeEventListener("exam-local-updated", loadLocal);
      window.removeEventListener("storage", loadLocal);
    };
  }, [loadLocal]);

  const allExams = useMemo(() => {
    const ids = new Set(data.exams.map((e) => e.id));
    return [...published.filter((e) => !ids.has(e.id)), ...data.exams];
  }, [published]);

  const toggleFav = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
      try { localStorage.setItem("exam-favorites", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const addSuggestion = useCallback((item: Suggestion) => {
    setSuggestions((prev) => {
      const next = [item, ...prev];
      try { localStorage.setItem("exam-suggestions", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const setFilters = useCallback((patch: Partial<Filters>) => {
    setFiltersState((prev) => ({ ...prev, ...patch }));
  }, []);

  const value: ExamContextValue = {
    allExams, favorites, toggleFav, suggestions, addSuggestion,
    viewer, setViewer, filters, setFilters,
  };

  return (
    <ExamContext.Provider value={value}>
      {children}
      {viewer && (
        <div className="viewer-overlay" role="dialog" aria-modal="true" aria-label={viewer.title} onClick={() => setViewer(null)}>
          <div className="viewer" onClick={(ev) => ev.stopPropagation()}>
            <div className="viewer-head">
              <b dir="auto">{viewer.title}</b>
              <button type="button" className="viewer-close" onClick={() => setViewer(null)} aria-label="إغلاق">✕</button>
            </div>
            <iframe src={viewer.sourceUrl} title={viewer.title} className="viewer-frame" />
            <p className="viewer-note">
              إلا ما بانش الامتحان هنا (بعض المصادر كتمنع العرض داخل المواقع)، فتحو مباشرة من المصدر:
              {" "}<a href={viewer.sourceUrl} target="_blank" rel="noopener noreferrer">فتح / تحميل من {viewer.sourceName}</a>
            </p>
          </div>
        </div>
      )}
    </ExamContext.Provider>
  );
}

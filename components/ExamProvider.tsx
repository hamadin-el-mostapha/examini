"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  data, similarExams, examCreatedTime, examShareUrl, whatsappShareUrl, postExamStat,
  type Exam, type Suggestion,
} from "./exam-data";
import { useLang, typeLabel } from "./i18n";
import { CloseIcon, StarIcon, WhatsAppIcon, LinkIcon, CheckIcon, BookOpenIcon, ExternalIcon } from "./icons";

type Filters = {
  q: string; inst: string; spec: string; year: string; type: string;
  moduleFilter: string; level: string; onlyCorr: boolean;
};

type ExamContextValue = {
  allExams: Exam[];
  favorites: string[];
  toggleFav: (id: string) => void;
  /** Derniers examens consultés (ids, plus récent d'abord, max 10). */
  recent: string[];
  clearRecent: () => void;
  suggestions: Suggestion[];
  addSuggestion: (s: Suggestion) => void;
  viewer: Exam | null;
  setViewer: (e: Exam | null) => void;
  filters: Filters;
  setFilters: (patch: Partial<Filters>) => void;
  /** Examens ajoutés après la dernière visite (createdAt > examini-last-visit). */
  newExams: Exam[];
  newCount: number;
  /** Première visite : pas de badge "nouveau", on montre les derniers ajouts. */
  isFirstVisit: boolean;
  markNotificationsSeen: () => void;
};

const ExamContext = createContext<ExamContextValue | null>(null);

export function useExams() {
  const ctx = useContext(ExamContext);
  if (!ctx) throw new Error("useExams must be used inside ExamProvider");
  return ctx;
}

export const FAVS_KEY = "examini-favs";
const LEGACY_FAVS_KEY = "exam-favorites";
export const RECENT_KEY = "examini-recent";
export const LAST_VISIT_KEY = "examini-last-visit";
const VIEWED_SESSION_KEY = "examini-viewed-session";

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

/** Boutons de partage rapides : WhatsApp + copier le lien. */
export function ShareButtons({ exam, compact = false }: { exam: Exam; compact?: boolean }) {
  const { lang } = useLang();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copyLink() {
    const url = examShareUrl(exam);
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch { ok = false; }
    }
    if (ok) {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    }
  }

  const waLabel = lang === "ar" ? "شارك في واتساب" : "Partager sur WhatsApp";
  const copyLabel = copied
    ? (lang === "ar" ? "تنسخ الرابط" : "Lien copié")
    : (lang === "ar" ? "نسخ الرابط" : "Copier le lien");

  return (
    <span className={`share-btns ${compact ? "compact" : ""}`}>
      <a
        className="share-btn wa"
        href={whatsappShareUrl(exam, lang)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={waLabel}
        title={waLabel}
      >
        <WhatsAppIcon size={17} />
        {!compact && <span>{lang === "ar" ? "واتساب" : "WhatsApp"}</span>}
      </a>
      <button type="button" className={`share-btn ${copied ? "copied" : ""}`} onClick={copyLink} aria-label={copyLabel} title={copyLabel}>
        {copied ? <CheckIcon size={17} /> : <LinkIcon size={17} />}
        {!compact && <span>{copyLabel}</span>}
      </button>
      {copied && compact && <span className="copied-note" role="status">{copyLabel}</span>}
    </span>
  );
}

export default function ExamProvider({ children }: { children: React.ReactNode }) {
  const { lang, t } = useLang();
  const [published, setPublished] = useState<Exam[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [viewer, setViewerState] = useState<Exam | null>(null);
  const [showCorrection, setShowCorrection] = useState(false);
  const [lastVisit, setLastVisit] = useState<number | null>(null);
  const [isFirstVisit, setIsFirstVisit] = useState(false);
  const [filters, setFiltersState] = useState<Filters>({
    q: "", inst: "الكل", spec: "الكل", year: "الكل", type: "all",
    moduleFilter: "الكل", level: "الكل", onlyCorr: false,
  });
  const viewedThisSession = useRef<Set<string>>(new Set());
  const deepLinkDone = useRef(false);
  const viewerScrollRef = useRef<HTMLDivElement | null>(null);

  const loadLocal = useCallback(() => {
    // Favoris : nouvelle clé examini-favs, migration depuis exam-favorites.
    const storedFavs = readJSON<string[] | null>(FAVS_KEY, null);
    if (Array.isArray(storedFavs)) {
      setFavorites(storedFavs);
    } else {
      const legacy = readJSON<string[]>(LEGACY_FAVS_KEY, []);
      setFavorites(legacy);
      if (legacy.length > 0) writeJSON(FAVS_KEY, legacy);
    }
    setRecent(readJSON<string[]>(RECENT_KEY, []).slice(0, 10));
    setSuggestions(readJSON<Suggestion[]>("exam-suggestions", []));
    // Dernière visite (notifications) : première visite -> maintenant,
    // pour ne pas inonder le badge avec les examens déjà en ligne.
    try {
      const rawVisit = localStorage.getItem(LAST_VISIT_KEY);
      const parsed = rawVisit ? Number(rawVisit) : NaN;
      if (rawVisit && !Number.isNaN(parsed)) {
        setLastVisit(parsed);
      } else {
        const now = Date.now();
        localStorage.setItem(LAST_VISIT_KEY, String(now));
        setLastVisit(now);
        setIsFirstVisit(true);
      }
    } catch { /* ignore */ }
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

  const newExams = useMemo(() => {
    if (lastVisit === null || isFirstVisit) return [];
    return allExams.filter((e) => examCreatedTime(e) > lastVisit);
  }, [allExams, lastVisit, isFirstVisit]);

  const markNotificationsSeen = useCallback(() => {
    const now = Date.now();
    try { localStorage.setItem(LAST_VISIT_KEY, String(now)); } catch { /* ignore */ }
    setLastVisit(now);
    setIsFirstVisit(false);
  }, []);

  const toggleFav = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
      writeJSON(FAVS_KEY, next);
      writeJSON(LEGACY_FAVS_KEY, next); // compatibilité avec l'ancienne clé
      return next;
    });
  }, []);

  const clearRecent = useCallback(() => {
    setRecent([]);
    writeJSON(RECENT_KEY, []);
  }, []);

  const addSuggestion = useCallback((item: Suggestion) => {
    setSuggestions((prev) => {
      const next = [item, ...prev];
      writeJSON("exam-suggestions", next);
      return next;
    });
  }, []);

  const setFilters = useCallback((patch: Partial<Filters>) => {
    setFiltersState((prev) => ({ ...prev, ...patch }));
  }, []);

  /* Ouverture de la visionneuse : récents + statistique "view" (1x/session). */
  const openViewer = useCallback((exam: Exam | null) => {
    setViewerState(exam);
    setShowCorrection(false);
    if (viewerScrollRef.current) viewerScrollRef.current.scrollTop = 0;
    try {
      const url = new URL(window.location.href);
      if (exam) url.searchParams.set("exam", exam.id);
      else url.searchParams.delete("exam");
      window.history.replaceState(null, "", url.toString());
    } catch { /* ignore */ }
    if (!exam) return;
    setRecent((prev) => {
      const next = [exam.id, ...prev.filter((id) => id !== exam.id)].slice(0, 10);
      writeJSON(RECENT_KEY, next);
      return next;
    });
    if (!viewedThisSession.current.has(exam.id)) {
      let alreadyCounted = false;
      try {
        const seen = JSON.parse(sessionStorage.getItem(VIEWED_SESSION_KEY) ?? "[]") as string[];
        alreadyCounted = seen.includes(exam.id);
        if (!alreadyCounted) sessionStorage.setItem(VIEWED_SESSION_KEY, JSON.stringify([...seen, exam.id]));
      } catch { /* ignore */ }
      viewedThisSession.current.add(exam.id);
      if (!alreadyCounted) postExamStat(exam.id, "view");
    }
  }, []);

  const setViewer = useCallback((exam: Exam | null) => {
    deepLinkDone.current = true; // l'utilisateur pilote : plus de deep-link auto
    openViewer(exam);
  }, [openViewer]);

  /* Lien partagé ?exam=<id> (ou #exam-<id>) : ouvrir directement l'examen. */
  useEffect(() => {
    if (deepLinkDone.current) return;
    let examId: string | null = null;
    try {
      examId = new URLSearchParams(window.location.search).get("exam");
      if (!examId && window.location.hash.startsWith("#exam-")) {
        examId = decodeURIComponent(window.location.hash.slice("#exam-".length));
      }
    } catch { /* ignore */ }
    if (!examId) { deepLinkDone.current = true; return; }
    const found = allExams.find((e) => e.id === examId);
    if (found) {
      deepLinkDone.current = true;
      openViewer(found);
    }
    // sinon : attendre le chargement des examens publiés, réessayer au prochain rendu
  }, [allExams, openViewer]);

  /* Échap pour fermer + blocage du scroll de fond. */
  useEffect(() => {
    if (!viewer) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") setViewer(null); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [viewer, setViewer]);

  const value: ExamContextValue = {
    allExams, favorites, toggleFav, recent, clearRecent,
    suggestions, addSuggestion,
    viewer, setViewer, filters, setFilters,
    newExams, newCount: newExams.length, isFirstVisit, markNotificationsSeen,
  };

  const similar = viewer ? similarExams(allExams, viewer, 6) : [];
  const viewerFav = viewer ? favorites.includes(viewer.id) : false;

  return (
    <ExamContext.Provider value={value}>
      {children}
      {viewer && (
        <div className="viewer-overlay" role="dialog" aria-modal="true" aria-label={viewer.title} onClick={() => setViewer(null)}>
          <div className="viewer" ref={viewerScrollRef} onClick={(ev) => ev.stopPropagation()}>
            <div className="viewer-head">
              <b dir="auto">{viewer.title}</b>
              <div className="viewer-head-actions">
                <button
                  type="button"
                  className={`viewer-fav ${viewerFav ? "active" : ""}`}
                  aria-label={viewerFav ? t.favRemove : t.favAdd}
                  aria-pressed={viewerFav}
                  onClick={() => toggleFav(viewer.id)}
                >
                  <StarIcon size={19} filled={viewerFav} />
                </button>
                <button type="button" className="viewer-close" onClick={() => setViewer(null)} aria-label={t.close}><CloseIcon size={20} /></button>
              </div>
            </div>
            <div className="viewer-meta" dir="auto">
              {viewer.institution} · {viewer.specialty}
              {viewer.module ? ` · ${viewer.module}` : ""}
              {viewer.session || viewer.year ? ` · ${viewer.session} ${viewer.year ?? ""}` : ""}
              {viewer.variant ? ` · ${viewer.variant}` : ""}
            </div>
            {viewer.pdfUrl ? (
              <iframe src={viewer.pdfUrl} title={viewer.title} className="viewer-frame" />
            ) : viewer.embedUrl ? (
              <iframe src={viewer.embedUrl} title={viewer.title} className="viewer-frame" allowFullScreen />
            ) : (
              <div className="viewer-fallback">
                <p>{t.viewerFallback}</p>
                <a className="btn" href={viewer.sourceUrl} target="_blank" rel="noopener noreferrer">{t.viewerOpen(viewer.sourceName)}</a>
              </div>
            )}

            {/* Correction : fichier séparé masqué par défaut, ou incluse dans le PDF */}
            {viewer.correctionUrl ? (
              <div className="viewer-correction">
                <button
                  type="button"
                  className="btn ghost correction-toggle"
                  aria-expanded={showCorrection}
                  onClick={() => setShowCorrection((v) => !v)}
                >
                  <BookOpenIcon size={17} />
                  {showCorrection
                    ? (lang === "ar" ? "خبي التصحيح" : "Masquer la correction")
                    : (lang === "ar" ? "بيّن التصحيح" : "Afficher la correction")}
                </button>
                {showCorrection && (
                  <div className="correction-body">
                    <iframe src={viewer.correctionUrl} title={lang === "ar" ? "التصحيح" : "Correction"} className="viewer-frame correction-frame" />
                    <a className="btn ghost" href={viewer.correctionUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalIcon size={16} />
                      {lang === "ar" ? "فتح التصحيح في صفحة جديدة" : "Ouvrir la correction dans un nouvel onglet"}
                    </a>
                  </div>
                )}
              </div>
            ) : viewer.hasCorrection ? (
              <p className="correction-included">
                <BookOpenIcon size={17} />
                {lang === "ar"
                  ? "التصحيح موجود داخل نفس ملف PDF ديال الامتحان."
                  : "La correction est incluse dans le même PDF que l'examen."}
              </p>
            ) : null}

            <div className="viewer-note">
              {viewer.pdfUrl && (
                <a
                  className="btn ghost"
                  href={viewer.pdfUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => postExamStat(viewer.id, "download")}
                >
                  {t.downloadPdf}
                </a>
              )}
              <ShareButtons exam={viewer} />
              <span className="src">{t.source}: <a href={viewer.sourceUrl} target="_blank" rel="noopener noreferrer">{viewer.sourceName}</a></span>
            </div>

            {/* Examens similaires */}
            {similar.length > 0 && (
              <div className="viewer-similar">
                <h3>{lang === "ar" ? "امتحانات مشابهة" : "Examens similaires"}</h3>
                <div className="similar-grid">
                  {similar.map((e) => (
                    <button key={e.id} type="button" className="similar-card" onClick={() => setViewer(e)}>
                      <span className="badges">
                        <span className={`badge type type-${e.type}`}>{typeLabel(e.type, t)}</span>
                        {e.module && <span className="badge" dir="ltr">{e.module}</span>}
                        {e.variant && <span className="badge">{e.variant}</span>}
                        {(e.hasCorrection || e.correctionUrl) && <span className="badge corr">{t.withCorrection}</span>}
                      </span>
                      <span className="similar-title" dir="auto">{e.title}</span>
                      <span className="similar-meta" dir="auto">
                        {e.specialty}{(e.session || e.year) ? ` · ${e.session} ${e.year ?? ""}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </ExamContext.Provider>
  );
}

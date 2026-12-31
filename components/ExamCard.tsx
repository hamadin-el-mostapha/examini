"use client";

import { postExamStat, type Exam } from "./exam-data";
import { useExams, ShareButtons } from "./ExamProvider";
import { useLang, typeLabel, institutionNameByValue, sessionLabel } from "./i18n";
import { StarIcon, EyeIcon, ExternalIcon } from "./icons";

export default function ExamCard({ exam: e }: { exam: Exam }) {
  const { favorites, toggleFav, setViewer, newExams } = useExams();
  const { lang, t } = useLang();
  const fav = favorites.includes(e.id);
  const isNew = newExams.some((n) => n.id === e.id);
  return (
    <article className="card">
      <div className="badges">
        <span className={`badge type type-${e.type}`}>{typeLabel(e.type, t)}</span>
        {isNew && <span className="badge new-badge">{lang === "ar" ? "جديد" : "Nouveau"}</span>}
        {e.variant && <span className="badge">{e.variant}</span>}
        {(e.hasCorrection || e.correctionUrl) && <span className="badge corr">{t.withCorrection}</span>}
        {e.module && <span className="badge" dir="ltr">{e.module}</span>}
        {e.level ? <span className="badge">{e.level === 1 ? t.level1 : t.level2}</span> : null}
      </div>
      <h3 dir="auto">{e.title}</h3>
      <div className="meta">
        {institutionNameByValue(e.institution, lang)} · <span dir="auto">{e.specialty}</span>
        {(e.session || e.year) && <> · {sessionLabel(e.session, lang)} {e.year ?? ""}</>}
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={() => setViewer(e)}><EyeIcon size={17} />{t.view}</button>
        {e.pdfUrl && (
          <a
            className="btn ghost"
            href={e.pdfUrl}
            download
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => postExamStat(e.id, "download")}
          >
            <ExternalIcon size={16} />{t.downloadPdf}
          </a>
        )}
        <button
          type="button"
          className={`fav-btn ${fav ? "active" : ""}`}
          aria-label={fav ? t.favRemove : t.favAdd}
          aria-pressed={fav}
          onClick={() => toggleFav(e.id)}
        >
          <StarIcon size={21} filled={fav} />
        </button>
        <ShareButtons exam={e} compact />
        <span className="src">{t.source}: {e.sourceName}</span>
      </div>
    </article>
  );
}

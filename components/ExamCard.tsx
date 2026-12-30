"use client";

import { type Exam } from "./exam-data";
import { useExams } from "./ExamProvider";
import { useLang, typeLabel, institutionNameByValue, sessionLabel } from "./i18n";

export default function ExamCard({ exam: e }: { exam: Exam }) {
  const { favorites, toggleFav, setViewer } = useExams();
  const { lang, t } = useLang();
  const fav = favorites.includes(e.id);
  return (
    <article className="card">
      <div className="badges">
        <span className="badge type">{typeLabel(e.type, t)}</span>
        {e.variant && <span className="badge">{e.variant}</span>}
        {e.hasCorrection && <span className="badge corr">{t.withCorrection}</span>}
        {e.module && <span className="badge" dir="ltr">{e.module}</span>}
        {e.level ? <span className="badge">{e.level === 1 ? t.level1 : t.level2}</span> : null}
      </div>
      <h3 dir="auto">{e.title}</h3>
      <div className="meta">
        {institutionNameByValue(e.institution, lang)} · <span dir="auto">{e.specialty}</span>
        {(e.session || e.year) && <> · {sessionLabel(e.session, lang)} {e.year ?? ""}</>}
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={() => setViewer(e)}>{t.view}</button>
        <a className="btn ghost" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{t.openDownload}</a>
        <button
          type="button"
          className={`fav-btn ${fav ? "active" : ""}`}
          aria-label={fav ? t.favRemove : t.favAdd}
          aria-pressed={fav}
          onClick={() => toggleFav(e.id)}
        >
          {fav ? "★" : "☆"}
        </button>
        <span className="src">{t.source}: {e.sourceName}</span>
      </div>
    </article>
  );
}

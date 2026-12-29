"use client";

import { TYPE_LABEL, type Exam } from "./exam-data";
import { useExams } from "./ExamProvider";

export default function ExamCard({ exam: e }: { exam: Exam }) {
  const { favorites, toggleFav, setViewer } = useExams();
  const fav = favorites.includes(e.id);
  return (
    <article className="card">
      <div className="badges">
        <span className="badge type">{TYPE_LABEL[e.type] ?? e.type}</span>
        {e.variant && <span className="badge">{e.variant}</span>}
        {e.hasCorrection && <span className="badge corr">مع التصحيح</span>}
        {e.module && <span className="badge" dir="ltr">{e.module}</span>}
        {e.level ? <span className="badge">{e.level === 1 ? "السنة الأولى" : "السنة الثانية"}</span> : null}
      </div>
      <h3 dir="auto">{e.title}</h3>
      <div className="meta">
        {e.institution} · <span dir="auto">{e.specialty}</span>
        {(e.session || e.year) && <> · {e.session} {e.year ?? ""}</>}
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={() => setViewer(e)}>مشاهدة</button>
        <a className="btn ghost" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">فتح / تحميل</a>
        <button
          type="button"
          className={`fav-btn ${fav ? "active" : ""}`}
          aria-label={fav ? "حذف من المفضلة" : "إضافة إلى المفضلة"}
          aria-pressed={fav}
          onClick={() => toggleFav(e.id)}
        >
          {fav ? "★" : "☆"}
        </button>
        <span className="src">المصدر: {e.sourceName}</span>
      </div>
    </article>
  );
}

"use client";

import Link from "next/link";
import { useMemo } from "react";
import ExamCard from "@/components/ExamCard";
import { useExams } from "@/components/ExamProvider";
import { examMatchesSpecialty, type Exam } from "@/components/exam-data";
import { useLang, typeLabel } from "@/components/i18n";

/* Champs ajoutés par un autre agent dans exam-data (optionnels). */
type ExamExt = Exam & { correctionUrl?: string; createdAt?: string };

/* Même algorithme que specialtySlug (exam-data) : accents supprimés,
   minuscules, tirets. */
function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const TYPE_ORDER = ["controle", "efm", "eff", "concours"];

export default function SpecialtyClient({
  name, slug, others,
}: {
  name: string;
  slug: string;
  others: { name: string; slug: string; count: number }[];
}) {
  const { t } = useLang();
  const { allExams } = useExams();

  const exams = useMemo<ExamExt[]>(() => {
    const matched = (allExams as ExamExt[]).filter(
      (e) =>
        examMatchesSpecialty(e, name) ||
        slugify(e.specialty) === slug ||
        slugify(e.cmcSpecialty ?? "") === slug
    );
    return [...matched].sort(
      (a, b) =>
        (b.year ?? 0) - (a.year ?? 0) ||
        TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
        a.title.localeCompare(b.title)
    );
  }, [allExams, name, slug]);

  const withCorrection = exams.filter((e) => e.hasCorrection || e.correctionUrl).length;
  const byType = TYPE_ORDER
    .map((type) => ({ type, count: exams.filter((e) => e.type === type).length }))
    .filter((x) => x.count > 0);
  const otherTypes = [...new Set(exams.map((e) => e.type))]
    .filter((type) => !TYPE_ORDER.includes(type))
    .map((type) => ({ type, count: exams.filter((e) => e.type === type).length }));

  return (
    <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <h1 className="title" dir="auto" style={{ fontSize: 28, color: "#0F172A" }}>{name}</h1>
      <p className="sub">{t.specialtySub(name)}</p>

      <div className="stats" style={{ marginBottom: 8 }}>
        <div className="stat" style={{ background: "#0F172A" }}>
          <b>{exams.length}</b>
          <small>{t.statExams}</small>
        </div>
        <div className="stat" style={{ background: "#0F172A" }}>
          <b>{withCorrection}</b>
          <small>{t.statCorrection}</small>
        </div>
        {[...byType, ...otherTypes].map(({ type, count }) => (
          <div className="stat" key={type} style={{ background: "#0F172A" }}>
            <b>{count}</b>
            <small>{t.specialtyByType} : {typeLabel(type, t)}</small>
          </div>
        ))}
      </div>

      <h2 className="title" style={{ fontSize: 20, marginTop: 28 }}>{t.specialtyExams}</h2>
      {exams.length === 0 ? (
        <div className="empty">
          {t.specialtyEmpty}{" "}
          <Link href="/envoyer">{t.emptyAllLink}</Link>
        </div>
      ) : (
        <div className="cards">
          {exams.map((e) => (
            <div key={e.id} style={{ display: "grid", gap: 6 }}>
              <ExamCard exam={e} />
              {e.correctionUrl && (
                <a
                  className="btn ghost"
                  href={e.correctionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ justifySelf: "start", borderColor: "#0EA57A", color: "#0EA57A" }}
                >
                  {t.correctionLink}
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {others.length > 0 && (
        <>
          <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.specialtyOthers}</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {others.map((o) => (
              <Link
                key={o.slug}
                href={`/specialites/${o.slug}`}
                className="badge"
                dir="auto"
                style={{ textDecoration: "none", padding: "6px 12px", fontSize: 13 }}
              >
                {o.name} · {o.count}
              </Link>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

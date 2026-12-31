"use client";

import { useState } from "react";
import { data } from "@/components/exam-data";
import { useLang } from "@/components/i18n";

type QuizQuestion = {
  q: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
};

export default function QuizClient() {
  const { lang, t } = useLang();
  const [topic, setTopic] = useState("");
  const [lessonText, setLessonText] = useState("");
  const [count, setCount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [checked, setChecked] = useState(false);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim() && !lessonText.trim()) { setError(t.quizNeedInput); return; }
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim() || undefined,
          lessonText: lessonText.trim() || undefined,
          lang,
          count: Number(count) || 10,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 503) { setError(t.quizBusy); return; }
      if (!r.ok || !Array.isArray(j.questions) || j.questions.length === 0) {
        setError(typeof j.error === "string" && j.error ? j.error : t.quizError);
        return;
      }
      const qs = (j.questions as QuizQuestion[]).filter(
        (q) => q && typeof q.q === "string" && Array.isArray(q.options) && q.options.length > 0
      );
      if (qs.length === 0) { setError(t.quizError); return; }
      setQuestions(qs);
      setAnswers(qs.map(() => null));
      setChecked(false);
    } catch {
      setError(t.aiNetworkError);
    } finally {
      setBusy(false);
    }
  }

  const answered = answers.filter((a) => a !== null).length;
  const score = questions
    ? questions.reduce((sum, q, i) => sum + (answers[i] === q.answerIndex ? 1 : 0), 0)
    : 0;

  function check() {
    if (!questions) return;
    if (answered < questions.length) { setError(t.quizAnswerAll); return; }
    setError("");
    setChecked(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function retake() {
    if (!questions) return;
    setAnswers(questions.map(() => null));
    setChecked(false);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newQuiz() {
    setQuestions(null);
    setAnswers([]);
    setChecked(false);
    setError("");
  }

  return (
    <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <h1 className="title" style={{ fontSize: 28, color: "#0F172A" }}>{t.quizTitle}</h1>
      <p className="sub">{t.quizSub}</p>
      {error && <p className="ai-error">{error}</p>}

      {!questions ? (
        <form className="suggest ai-form" onSubmit={generate}>
          <label>{t.quizTopic}
            <input
              dir="auto"
              list="quiz-specialties"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t.quizTopicPlaceholder}
            />
            <datalist id="quiz-specialties">
              {[...data.specialties, ...data.cmcSpecialties.map((c) => c.name)].map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label>{t.quizLesson}
            <textarea
              dir="auto"
              rows={8}
              value={lessonText}
              onChange={(e) => setLessonText(e.target.value)}
              placeholder={t.quizLessonPlaceholder}
            />
          </label>
          <label>{t.quizCount}
            <select value={count} onChange={(e) => setCount(e.target.value)}>
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="15">15</option>
              <option value="20">20</option>
            </select>
          </label>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? t.quizGenerating : t.quizGenerate}
          </button>
        </form>
      ) : (
        <>
          {checked ? (
            <p className="ok" style={{ fontSize: 18 }}>{t.quizScore(score, questions.length)}</p>
          ) : (
            <p className="sub">{t.quizAnswered(answered, questions.length)}</p>
          )}
          <div className="cards" style={{ gridTemplateColumns: "1fr" }}>
            {questions.map((q, qi) => {
              const isCorrect = answers[qi] === q.answerIndex;
              return (
                <article className="card" key={qi}>
                  <div className="badges">
                    <span className="badge">{t.quizQuestion(qi + 1, questions.length)}</span>
                    {checked && (
                      <span
                        className="badge"
                        style={isCorrect
                          ? { background: "#0EA57A", color: "#fff" }
                          : { background: "#DC2626", color: "#fff" }}
                      >
                        {isCorrect ? t.quizCorrect : t.quizWrong}
                      </span>
                    )}
                  </div>
                  <h3 dir="auto">{q.q}</h3>
                  <div style={{ display: "grid", gap: 8 }}>
                    {q.options.map((option, oi) => {
                      const selected = answers[qi] === oi;
                      const isAnswer = q.answerIndex === oi;
                      const style: React.CSSProperties = {
                        textAlign: "start",
                        justifyContent: "flex-start",
                        whiteSpace: "normal",
                        height: "auto",
                      };
                      if (checked && isAnswer) {
                        style.borderColor = "#0EA57A";
                        style.background = "#ECFDF5";
                        style.color = "#065F46";
                      } else if (checked && selected && !isAnswer) {
                        style.borderColor = "#DC2626";
                        style.background = "#FEF2F2";
                        style.color = "#991B1B";
                      } else if (selected) {
                        style.borderColor = "#0EA57A";
                        style.background = "#ECFDF5";
                      }
                      return (
                        <button
                          key={oi}
                          type="button"
                          className="btn ghost"
                          dir="auto"
                          aria-pressed={selected}
                          disabled={checked}
                          style={style}
                          onClick={() =>
                            setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)))
                          }
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {checked && q.explanation && (
                    <p className="meta" dir="auto" style={{ margin: 0 }}>
                      <b>{t.quizExplanation} :</b> {q.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            {!checked ? (
              <button type="button" className="btn" onClick={check}>{t.quizCheck}</button>
            ) : (
              <>
                <button type="button" className="btn" onClick={retake}>{t.quizRetake}</button>
                <button type="button" className="btn ghost" onClick={newQuiz}>{t.quizNew}</button>
              </>
            )}
          </div>
        </>
      )}
    </main>
  );
}

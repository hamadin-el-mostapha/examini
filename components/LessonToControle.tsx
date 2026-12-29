"use client";

import { useRef, useState } from "react";

type Question = { question: string; type: string; points: number; correction: string };
type Result = { keyPoints: string[]; questions: Question[] };

const MAX_CHARS = 20000;

export default function LessonToControle({ specialties }: { specialties: string[] }) {
  const [lesson, setLesson] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [moduleName, setModuleName] = useState("");
  const [difficulty, setDifficulty] = useState("متوسط");
  const [count, setCount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [raw, setRaw] = useState("");
  const [showCorrection, setShowCorrection] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name)) {
      setError("الملف خاصو يكون .txt أو .md. إلا كان PDF، نسخ النص ديالو ولصقو في الخانة.");
      return;
    }
    const text = await file.text();
    setError("");
    setLesson(text.slice(0, MAX_CHARS));
  }

  async function generate(ev: React.FormEvent) {
    ev.preventDefault();
    setError("");
    setResult(null);
    setRaw("");
    setShowCorrection(false);
    setCopied(false);
    setLoading(true);
    try {
      const res = await fetch("/api/generate-controle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lesson,
          specialty,
          module: moduleName,
          difficulty,
          questions: count,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        keyPoints?: string[];
        questions?: Question[];
        raw?: string;
      };
      if (!res.ok) {
        setError(data.error || "وقع مشكل. عاود المحاولة.");
        return;
      }
      if (data.raw) {
        setRaw(data.raw);
        return;
      }
      setResult({ keyPoints: data.keyPoints ?? [], questions: data.questions ?? [] });
    } catch {
      setError("ما قدرناش نتواصلو مع السيرفر. تأكد من الاتصال وعاود المحاولة.");
    } finally {
      setLoading(false);
    }
  }

  function asText(): string {
    if (raw) return raw;
    if (!result) return "";
    const lines: string[] = [];
    lines.push("Contrôle — فرض تجريبي من الدرس");
    if (specialty) lines.push(`الشعبة: ${specialty}`);
    if (moduleName) lines.push(`الوحدة: ${moduleName}`);
    lines.push(`الصعوبة: ${difficulty} — المجموع: /20`, "");
    if (result.keyPoints.length) {
      lines.push("النقاط المهمة:", ...result.keyPoints.map((p) => `- ${p}`), "");
    }
    lines.push("الأسئلة:");
    result.questions.forEach((q, i) => {
      lines.push(`${i + 1}. (${q.points} pts) ${q.question}`);
    });
    lines.push("", "التصحيح:");
    result.questions.forEach((q, i) => {
      lines.push(`${i + 1}. ${q.correction}`);
    });
    return lines.join("\n");
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(asText());
      setCopied(true);
    } catch {
      setError("النسخ ما خدمش في هاد المتصفح. حمّل الملف بدل ذلك.");
    }
  }

  function downloadResult() {
    const blob = new Blob([asText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "controle.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPoints = result?.questions.reduce((s, q) => s + q.points, 0) ?? 0;

  return (
    <section className="block" id="lesson-controle">
      <h2 className="title">حوّل الدرس إلى Contrôle</h2>
      <p className="sub">
        لصق الدرس أو ارفع ملف .txt/.md، والذكاء الاصطناعي غادي ياخد غير النقاط المهمة
        والمتوقع تتحط في الفرض، ويصايب ليك Contrôle بالتنقيط على 20 مع التصحيح.
      </p>

      <form className="suggest ai-form" onSubmit={generate}>
        {error && <div className="ai-error" role="alert">{error}</div>}

        <div className="selects" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label>الشعبة / التخصص
            <input
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="مثال: Développement Digital"
              list="specialties-list"
            />
            <datalist id="specialties-list">
              {specialties.map((s) => <option key={s} value={s} />)}
            </datalist>
          </label>
          <label>الوحدة / Module
            <input
              value={moduleName}
              onChange={(e) => setModuleName(e.target.value)}
              placeholder="مثال: M104 — Développer des sites Web statiques"
            />
          </label>
        </div>

        <div className="selects" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label>الصعوبة
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option>سهل</option>
              <option>متوسط</option>
              <option>صعب</option>
            </select>
          </label>
          <label>عدد الأسئلة
            <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>

        <label>الدرس
          <textarea
            required
            dir="auto"
            rows={10}
            maxLength={MAX_CHARS}
            value={lesson}
            onChange={(e) => setLesson(e.target.value)}
            placeholder="لصق نص الدرس هنا…"
          />
        </label>
        <div className="ai-row">
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
            ارفع ملف .txt / .md
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            hidden
            onChange={onFile}
          />
          <span className="src">{lesson.length} / {MAX_CHARS} حرف</span>
        </div>

        <button className="btn" type="submit" disabled={loading} style={{ justifySelf: "start" }}>
          {loading ? "كيتصايب الـ Contrôle…" : "صايب الـ Contrôle"}
        </button>
      </form>

      {(result || raw) && (
        <div className="ai-result">
          <div className="ai-row" style={{ justifyContent: "space-between" }}>
            <b className="ai-result-title">
              Contrôle تجريبي{result ? ` — المجموع ${totalPoints}/20` : ""}
            </b>
            <div className="ai-row">
              <button type="button" className="btn ghost" onClick={copyResult}>
                {copied ? "تنسخ ✓" : "نسخ"}
              </button>
              <button type="button" className="btn ghost" onClick={downloadResult}>
                تحميل .txt
              </button>
            </div>
          </div>

          {raw && <pre dir="auto" className="ai-raw">{raw}</pre>}

          {result && result.keyPoints.length > 0 && (
            <>
              <h3 className="ai-h3">النقاط المهمة في الدرس</h3>
              <ul className="ai-keypoints">
                {result.keyPoints.map((p, i) => <li key={i} dir="auto">{p}</li>)}
              </ul>
            </>
          )}

          {result && (
            <>
              <h3 className="ai-h3">الأسئلة</h3>
              <ol className="ai-questions">
                {result.questions.map((q, i) => (
                  <li key={i}>
                    <div className="ai-q-head">
                      <span dir="auto">{q.question}</span>
                      <span className="badge corr">{q.points} pts</span>
                      <span className="badge">{q.type === "pratique" ? "تطبيقي" : "نظري"}</span>
                    </div>
                    {showCorrection && q.correction && (
                      <div className="ai-correction" dir="auto">
                        <b>التصحيح:</b> {q.correction}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="btn"
                onClick={() => setShowCorrection((v) => !v)}
              >
                {showCorrection ? "خبي التصحيح" : "بيّن التصحيح"}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

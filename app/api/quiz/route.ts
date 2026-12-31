import { createHmac } from "crypto";
import { NextResponse } from "next/server";
import { aiChatJson, aiConfigured } from "@/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

/* Quiz QCM généré par AI (Groq puis Gemini, voir lib/ai.ts).
   POST /api/quiz { topic?, examTitle?, lessonText?, lang?: "ar"|"fr", count? }
     -> { questions: [{ q, options: [4 strings], answerIndex, explanation }] }
   topic ou lessonText obligatoire. count borné 3..10 (défaut 5).
   Limite : 5 requêtes / heure / IP (hashée, en mémoire). */

const MAX_TOPIC_CHARS = 200;
const MAX_LESSON_CHARS = 12000;
const MIN_LESSON_CHARS = 50;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;

const hits = new Map<string, number[]>();

function rateLimited(key: string): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_WINDOW) {
    hits.set(key, arr);
    return true;
  }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) {
    for (const [k, ts] of hits) if (!ts.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  }
  return false;
}

function ipHash(req: Request): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  return createHmac("sha256", process.env.ADMIN_SECRET || "examini-quiz")
    .update(ip)
    .digest("hex")
    .slice(0, 32);
}

type Lang = "ar" | "fr";
const MSG: Record<Lang, { needInput: string; lessonShort: string; lessonLong: string; rate: string; busy: string; badOutput: string }> = {
  ar: {
    needInput: "خاص موضوع ولا نص الدرس باش نصايبو الكويز.",
    lessonShort: `نص الدرس قصير بزاف. لصق على الأقل ${MIN_LESSON_CHARS} حرف ولا عطي موضوع.`,
    lessonLong: `نص الدرس طويل بزاف. الحد الأقصى ${MAX_LESSON_CHARS} حرف — قسّمو على أجزاء.`,
    rate: "وصلتي للحد ديال الكويزات دابا (5 في الساعة). تسنّى شوية وعاود المحاولة.",
    busy: "الخدمة مشغولة دابا. تسنّى شوية وعاود المحاولة من بعد.",
    badOutput: "ما قدرناش نصايبو كويز صالح دابا. عاود المحاولة.",
  },
  fr: {
    needInput: "Un sujet ou le texte du cours est requis pour générer le quiz.",
    lessonShort: `Le texte du cours est trop court. Collez au moins ${MIN_LESSON_CHARS} caractères ou donnez un sujet.`,
    lessonLong: `Le texte du cours est trop long. Maximum ${MAX_LESSON_CHARS} caractères — découpez-le.`,
    rate: "Limite de quiz atteinte (5 par heure). Réessayez plus tard.",
    busy: "Le service est occupé pour le moment. Réessayez dans un instant.",
    badOutput: "Impossible de générer un quiz valide pour le moment. Réessayez.",
  },
};

export type QuizQuestion = {
  q: string;
  options: string[];
  answerIndex: number;
  explanation: string;
};

/** Valide la sortie AI : ne garde que les questions bien formées. */
function validateQuestions(raw: unknown, count: number): QuizQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: QuizQuestion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const q = typeof o.q === "string" ? o.q.trim() : "";
    const options = Array.isArray(o.options)
      ? o.options.map((x) => (typeof x === "string" ? x.trim() : ""))
      : [];
    const answerIndex = Number(o.answerIndex);
    if (!q || options.length !== 4 || options.some((x) => !x)) continue;
    if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) continue;
    out.push({
      q,
      options,
      answerIndex,
      explanation: typeof o.explanation === "string" ? o.explanation.trim() : "",
    });
    if (out.length >= count) break;
  }
  return out;
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") {
    return NextResponse.json({ error: MSG.ar.needInput }, { status: 400 });
  }
  const lang: Lang = b.lang === "fr" ? "fr" : "ar";
  const msg = MSG[lang];

  const topic = typeof b.topic === "string" ? b.topic.trim().slice(0, MAX_TOPIC_CHARS) : "";
  const examTitle =
    typeof b.examTitle === "string" ? b.examTitle.trim().slice(0, MAX_TOPIC_CHARS) : "";
  const lessonText = typeof b.lessonText === "string" ? b.lessonText.trim() : "";
  const countRaw = Number(b.count);
  const count = Number.isFinite(countRaw)
    ? Math.min(10, Math.max(3, Math.round(countRaw)))
    : 5;

  if (!topic && !lessonText) {
    return NextResponse.json({ error: msg.needInput }, { status: 400 });
  }
  if (lessonText && lessonText.length > MAX_LESSON_CHARS) {
    return NextResponse.json({ error: msg.lessonLong }, { status: 400 });
  }
  if (!topic && lessonText.length < MIN_LESSON_CHARS) {
    return NextResponse.json({ error: msg.lessonShort }, { status: 400 });
  }

  if (rateLimited(ipHash(req))) {
    return NextResponse.json({ error: msg.rate }, { status: 429 });
  }
  if (!aiConfigured()) {
    return NextResponse.json({ error: msg.busy }, { status: 503 });
  }

  const langName = lang === "fr" ? "français" : "arabe (darija simple acceptée pour les explications)";
  const system = [
    "Tu es un formateur OFPPT expérimenté au Maroc. Tu génères des QCM d'entraînement pour les étudiants (Béni Mellal-Khénifra).",
    "Règles strictes :",
    `- Exactement ${count} questions, chacune avec exactement 4 options et UNE seule bonne réponse.`,
    "- Les mauvaises options doivent être plausibles mais clairement fausses pour qui connaît le cours.",
    "- Varie la position de la bonne réponse (answerIndex entre 0 et 3).",
    "- Chaque question a une explication courte (1-2 phrases) de la bonne réponse.",
    lessonText
      ? "- Base-toi UNIQUEMENT sur le texte du cours fourni, n'invente rien en dehors."
      : "- Questions au niveau technicien spécialisé, points importants et susceptibles d'être posés à l'examen.",
    `- Écris questions, options et explications en ${langName}.`,
    'Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, de cette forme : {"questions":[{"q":"...","options":["...","...","...","..."],"answerIndex":0,"explanation":"..."}]}',
  ].join("\n");

  const user = [
    examTitle ? `Examen de référence / الامتحان المرجعي : ${examTitle}` : "",
    topic ? `Sujet / الموضوع : ${topic}` : "",
    `Nombre de questions / عدد الأسئلة : ${count}`,
    lessonText ? `\nVoici le cours / الدرس :\n-----\n${lessonText}\n-----` : "",
    `\nGénère le QCM de ${count} questions.`,
  ]
    .filter(Boolean)
    .join("\n");

  let content: string;
  try {
    const result = await aiChatJson(system, user, {
      maxTokens: 3500,
      temperature: 0.5,
      timeoutMs: 28_000,
    });
    content = result.content;
  } catch {
    return NextResponse.json({ error: msg.busy }, { status: 503 });
  }

  let parsed: { questions?: unknown } | null = null;
  try {
    parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    parsed = null;
  }
  const questions = validateQuestions(parsed?.questions, count);
  if (questions.length < Math.min(3, count)) {
    return NextResponse.json({ error: msg.badOutput }, { status: 502 });
  }
  return NextResponse.json({ questions });
}

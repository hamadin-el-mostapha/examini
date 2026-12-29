import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_LESSON_CHARS = 20000;
const MIN_LESSON_CHARS = 120;
const MAX_FIELD_CHARS = 120;
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 6;
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_WINDOW) { hits.set(ip, arr); return true; }
  arr.push(now); hits.set(ip, arr); return false;
}
type Body = { lesson?: unknown; specialty?: unknown; module?: unknown; difficulty?: unknown; questions?: unknown };
const DIFFICULTIES = ["سهل", "متوسط", "صعب"] as const;
export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "خاص مفتاح Groq باش تخدم هاد الميزة: زيد GROQ_API_KEY في إعدادات السيرفر (Vercel > Settings > Environment Variables) وعاود النشر." }, { status: 503 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  if (rateLimited(ip)) return NextResponse.json({ error: "وصلتي للحد ديال الطلبات دابا. تسنّى شوية وعاود المحاولة." }, { status: 429 });
  let body: Body;
  try { body = (await req.json()) as Body; } catch { return NextResponse.json({ error: "طلب غير صالح." }, { status: 400 }); }
  const lesson = typeof body.lesson === "string" ? body.lesson.trim() : "";
  const specialty = typeof body.specialty === "string" ? body.specialty.trim().slice(0, MAX_FIELD_CHARS) : "";
  const moduleName = typeof body.module === "string" ? body.module.trim().slice(0, MAX_FIELD_CHARS) : "";
  const difficulty = DIFFICULTIES.includes(body.difficulty as (typeof DIFFICULTIES)[number]) ? (body.difficulty as string) : "متوسط";
  const questionsRaw = Number(body.questions);
  const questions = Number.isFinite(questionsRaw) ? Math.min(20, Math.max(3, Math.round(questionsRaw))) : 10;
  if (lesson.length < MIN_LESSON_CHARS) return NextResponse.json({ error: `الدرس قصير بزاف. لصق على الأقل ${MIN_LESSON_CHARS} حرف باش يتصايب Contrôle مزيان.` }, { status: 400 });
  if (lesson.length > MAX_LESSON_CHARS) return NextResponse.json({ error: `الدرس طويل بزاف (${lesson.length} حرف). الحد الأقصى ${MAX_LESSON_CHARS} حرف — قسّمو على أجزاء.` }, { status: 400 });
  const system = [
    "Tu es un formateur OFPPT expérimenté au Maroc. Tu transformes un cours en Contrôle (فرض) réaliste.",
    "Règles strictes :",
    "- Ne garde QUE les points importants et les plus susceptibles d'être posés à l'examen (définitions clés, formules, étapes, différences, erreurs fréquentes). Ignore les détails secondaires.",
    "- Mélange questions théoriques et pratiques/appliquées, comme dans les contrôles OFPPT.",
    "- Le barème total doit faire exactement 20 points, répartis selon l'importance de chaque question.",
    "- Chaque question a une correction claire et courte (éléments de réponse attendus).",
    "- Écris les questions dans la langue du cours (français si le cours est en français, arabe si le cours est en arabe). Les points clés peuvent être en arabe simple ou en français selon le cours.",
    "- N'invente rien qui n'est pas dans le cours.",
    'Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, de cette forme : {"keyPoints":["..."],"questions":[{"question":"...","type":"théorique|pratique","points":2,"correction":"..."}]}',
  ].join("\n");
  const user = [
    specialty ? `Spécialité / الشعبة : ${specialty}` : "",
    moduleName ? `Module / الوحدة : ${moduleName}` : "",
    `Niveau de difficulté / الصعوبة : ${difficulty}`,
    `Nombre de questions demandé : ${questions}`,
    "", "Voici le cours / الدرس :", "-----", lesson, "-----",
    `Génère le Contrôle : d'abord les points importants à retenir (keyPoints, 5 à 10), puis ${questions} questions avec barème total /20 et correction pour chacune.`,
  ].filter(Boolean).join("\n");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);
  let res: Response;
  try {
    res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile", temperature: 0.4, max_tokens: 4000, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      signal: controller.signal,
    });
  } catch (e) {
    clearTimeout(timeout);
    const aborted = e instanceof Error && e.name === "AbortError";
    return NextResponse.json({ error: aborted ? "الطلب خدا وقت طويل. عاود المحاولة، أو قصّر الدرس شوية." : "ما قدرناش نتواصلو مع Groq دابا. عاود المحاولة من بعد." }, { status: 502 });
  }
  clearTimeout(timeout);
  if (res.status === 429) return NextResponse.json({ error: "Groq وصل للحد ديال الاستعمال دابا (rate limit). تسنّى دقيقة وعاود المحاولة." }, { status: 429 });
  if (!res.ok) return NextResponse.json({ error: "Groq رجّع خطأ. تأكد من المفتاح والموديل، وعاود المحاولة." }, { status: 502 });
  let content = "";
  try {
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    content = data.choices?.[0]?.message?.content ?? "";
  } catch { return NextResponse.json({ error: "جواب Groq ما تقراش مزيان. عاود المحاولة." }, { status: 502 }); }
  type Q = { question: string; type: string; points: number; correction: string };
  let keyPoints: string[] = [];
  let qs: Q[] = [];
  try {
    const parsed = JSON.parse(content) as { keyPoints?: unknown; questions?: unknown };
    if (Array.isArray(parsed.keyPoints)) keyPoints = parsed.keyPoints.filter((x): x is string => typeof x === "string").slice(0, 12);
    if (Array.isArray(parsed.questions)) {
      qs = parsed.questions
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as Record<string, unknown>).question === "string")
        .map((x) => ({ question: String(x.question), type: typeof x.type === "string" ? x.type : "théorique", points: Number.isFinite(Number(x.points)) ? Number(x.points) : 1, correction: typeof x.correction === "string" ? x.correction : "" }));
    }
  } catch {
    if (content.trim()) return NextResponse.json({ raw: content.trim() });
    return NextResponse.json({ error: "Groq ما عطى حتى نتيجة. عاود المحاولة." }, { status: 502 });
  }
  if (qs.length === 0) return NextResponse.json({ error: "Groq ما عطى حتى سؤال. عاود المحاولة أو بدّل الدرس." }, { status: 502 });
  return NextResponse.json({ keyPoints, questions: qs });
}

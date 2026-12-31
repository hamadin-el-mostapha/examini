// مساعد AI مشترك — Groq هو الأول، وGemini احتياطي إلا حبس Groq
// المفاتيح كيبقاو في السيرفر فقط: GROQ_API_KEY و GEMINI_API_KEY
// محاولة وحدة لكل مزوّد، بلا إعادة لا نهائية.

export type AiProvider = "groq" | "gemini";

export interface AiChatOptions {
  maxTokens?: number;
  temperature?: number;
  /** مهلة كل مزوّد على حدة بالميلي ثانية */
  timeoutMs?: number;
}

export interface AiChatResult {
  content: string;
  provider: AiProvider;
}

export class AiUnavailableError extends Error {
  constructor() {
    super("AI providers unavailable");
    this.name = "AiUnavailableError";
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function groqChat(
  system: string,
  user: string,
  opts: Required<AiChatOptions>
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY unset");
  const res = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    },
    opts.timeoutMs
  );
  if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) throw new Error("Groq empty response");
  return content;
}

async function geminiChat(
  system: string,
  user: string,
  opts: Required<AiChatOptions>
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY unset");
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: opts.temperature,
          maxOutputTokens: opts.maxTokens,
          responseMimeType: "application/json",
        },
      }),
    },
    opts.timeoutMs
  );
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const content =
    data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!content.trim()) throw new Error("Gemini empty response");
  return content;
}

/**
 * كيطلب جواب JSON من Groq أولاً، وإلا فشل (حصة سالات 429، خطأ 5xx،
 * مهلة، شبكة، ولا مفتاح ناقص) كيجرب Gemini مرة وحدة.
 * إلا فشلو بجوج كيرمي AiUnavailableError بلا تفاصيل المزوّدين.
 */
export async function aiChatJson(
  system: string,
  user: string,
  options: AiChatOptions = {}
): Promise<AiChatResult> {
  const opts: Required<AiChatOptions> = {
    maxTokens: options.maxTokens ?? 4000,
    temperature: options.temperature ?? 0.4,
    timeoutMs: options.timeoutMs ?? 30_000,
  };

  const attempts: { provider: AiProvider; run: () => Promise<string> }[] = [
    { provider: "groq", run: () => groqChat(system, user, opts) },
    { provider: "gemini", run: () => geminiChat(system, user, opts) },
  ];

  for (const attempt of attempts) {
    try {
      const content = await attempt.run();
      console.log(`[examini-ai] provider used: ${attempt.provider}`);
      return { content, provider: attempt.provider };
    } catch (e) {
      console.warn(
        `[examini-ai] ${attempt.provider} failed: ${e instanceof Error ? e.message : "unknown"}`
      );
    }
  }
  throw new AiUnavailableError();
}

/** واش كاين على الأقل مفتاح واحد مضبوط (Groq ولا Gemini) */
export function aiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY);
}

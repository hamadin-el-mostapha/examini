import { promises as fs } from "fs";
import path from "path";
import type { Exam, Suggestion } from "@/components/exam-data";

/* Storage layer.
   - Production: Supabase REST (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
     tables: exams(id text pk, payload jsonb), submissions(id text pk, status text, payload jsonb),
             exam_stats(id text pk, payload jsonb), calendar_events(id text pk, payload jsonb)
     (SQL for the two newer tables is in README.md, "Supabase schema".)
   - Dev fallback: local JSON file data/store.json.
     NOTE: Vercel filesystem is ephemeral — local file does NOT persist in
     production; Supabase (or another DB) is required there.
   - If Supabase is configured but exam_stats / calendar_events do not exist
     yet, stats & calendar degrade gracefully to an in-memory store (counts
     reset on restart / per instance) instead of failing the request. */

export type Submission = Suggestion & { id: string; status: "pending" | "approved" | "rejected" };

export type ExamStat = { views: number; downloads: number };
export type CalendarEvent = {
  id: string; title: string; institution: string; specialty: string;
  type: string; date: string; note?: string;
};

type StoreShape = {
  exams: Exam[]; submissions: Submission[];
  stats: Record<string, ExamStat>; calendar: CalendarEvent[];
};

const supabaseUrl = () => process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const useSupabase = () => Boolean(supabaseUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const storageMode = () => (useSupabase() ? "supabase" : "local-file");

async function supabase(table: string, init: RequestInit = {}, query = "") {
  const res = await fetch(`${supabaseUrl()}/rest/v1/${table}${query}`, {
    ...init,
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      ...(process.env.SUPABASE_SERVICE_ROLE_KEY!.startsWith("sb_")
        ? {}
        : { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` }),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${table}: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const filePath = () => path.join(process.cwd(), "data", "store.json");

async function readFile(): Promise<StoreShape> {
  try {
    const raw = JSON.parse(await fs.readFile(filePath(), "utf8")) as Partial<StoreShape>;
    return {
      exams: raw.exams ?? [], submissions: raw.submissions ?? [],
      stats: raw.stats ?? {}, calendar: raw.calendar ?? [],
    };
  } catch {
    return { exams: [], submissions: [], stats: {}, calendar: [] };
  }
}
async function writeFile(store: StoreShape) {
  await fs.mkdir(path.dirname(filePath()), { recursive: true });
  await fs.writeFile(filePath(), JSON.stringify(store, null, 2));
}

export async function listPublishedExams(): Promise<Exam[]> {
  if (useSupabase()) {
    const rows = await supabase("exams", {}, "?select=payload&order=created_at.desc");
    return (rows ?? []).map((r: { payload: Exam }) => r.payload);
  }
  return (await readFile()).exams;
}

export async function addExam(exam: Exam): Promise<Exam> {
  if (useSupabase()) {
    await supabase("exams", { method: "POST", body: JSON.stringify({ id: exam.id, payload: exam }) });
  } else {
    const store = await readFile();
    store.exams = [exam, ...store.exams.filter((e) => e.id !== exam.id)];
    await writeFile(store);
  }
  return exam;
}

export async function deleteExam(id: string): Promise<boolean> {
  if (useSupabase()) {
    const rows = await supabase("exams", { method: "DELETE" }, `?id=eq.${encodeURIComponent(id)}`);
    return Array.isArray(rows) && rows.length > 0;
  }
  const store = await readFile();
  const before = store.exams.length;
  store.exams = store.exams.filter((e) => e.id !== id);
  if (store.exams.length === before) return false;
  await writeFile(store);
  return true;
}

export async function listSubmissions(): Promise<Submission[]> {
  if (useSupabase()) {
    const rows = await supabase("submissions", {}, "?select=payload,status&order=created_at.desc");
    return (rows ?? []).map((r: { payload: Submission; status: Submission["status"] }) => ({ ...r.payload, status: r.status }));
  }
  return (await readFile()).submissions;
}

export async function addSubmission(sub: Submission): Promise<Submission> {
  if (useSupabase()) {
    await supabase("submissions", { method: "POST", body: JSON.stringify({ id: sub.id, status: sub.status, payload: sub }) });
  } else {
    const store = await readFile();
    store.submissions = [sub, ...store.submissions];
    await writeFile(store);
  }
  return sub;
}

export async function updateSubmission(id: string, status: Submission["status"]): Promise<Submission | null> {
  if (useSupabase()) {
    const rows = await supabase("submissions", { method: "PATCH", body: JSON.stringify({ status }) }, `?id=eq.${encodeURIComponent(id)}&select=payload,status`);
    if (!rows?.length) return null;
    return { ...rows[0].payload, status: rows[0].status };
  }
  const store = await readFile();
  const sub = store.submissions.find((s) => s.id === id);
  if (!sub) return null;
  sub.status = status;
  await writeFile(store);
  return sub;
}

/* ---------- Stats (vues / téléchargements) & calendrier ----------
   Supabase: exam_stats(id = examId, payload = {views, downloads}) et
   calendar_events(id, payload = CalendarEvent). Si ces tables n'existent
   pas encore (ou Supabase injoignable), on retombe sur une mémoire
   process-local : les compteurs/événements vivent le temps de l'instance
   au lieu de faire échouer la requête. Créez les tables (README) pour
   une persistance réelle en production. */

const memoryStats: Record<string, ExamStat> = {};
const memoryCalendar: CalendarEvent[] = [];

const normStat = (v: unknown): ExamStat => {
  const o = (v ?? {}) as Partial<ExamStat>;
  return {
    views: Number.isFinite(Number(o.views)) ? Math.max(0, Math.floor(Number(o.views))) : 0,
    downloads: Number.isFinite(Number(o.downloads)) ? Math.max(0, Math.floor(Number(o.downloads))) : 0,
  };
};

export async function listStats(): Promise<Record<string, ExamStat>> {
  if (useSupabase()) {
    try {
      const rows = await supabase("exam_stats", {}, "?select=id,payload");
      const out: Record<string, ExamStat> = {};
      for (const r of rows ?? []) out[String(r.id)] = normStat(r.payload);
      return out;
    } catch {
      return { ...memoryStats }; // table absente → mémoire (voir en-tête)
    }
  }
  return (await readFile()).stats;
}

export async function incrementStat(
  examId: string,
  kind: "view" | "download"
): Promise<ExamStat> {
  const key = kind === "view" ? "views" : "downloads";
  if (useSupabase()) {
    let current: ExamStat | null = null;
    try {
      const rows = await supabase(
        "exam_stats", {}, `?select=payload&id=eq.${encodeURIComponent(examId)}`
      );
      current = normStat(rows?.[0]?.payload);
      const next = { ...current, [key]: current[key] + 1 };
      // Upsert (pas d'incrément atomique via REST sans RPC : une course
      // entre deux requêtes simultanées peut perdre un +1, acceptable ici).
      await supabase("exam_stats", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ id: examId, payload: next }),
      });
      return next;
    } catch {
      const base = memoryStats[examId] ?? current ?? { views: 0, downloads: 0 };
      memoryStats[examId] = { ...base, [key]: base[key] + 1 };
      return memoryStats[examId];
    }
  }
  try {
    const store = await readFile();
    const cur = normStat(store.stats[examId]);
    store.stats[examId] = { ...cur, [key]: cur[key] + 1 };
    await writeFile(store);
    return store.stats[examId];
  } catch {
    const base = memoryStats[examId] ?? { views: 0, downloads: 0 };
    memoryStats[examId] = { ...base, [key]: base[key] + 1 };
    return memoryStats[examId];
  }
}

/* Seed versionné data/calendar.json (tableau, vide par défaut : aucune date
   inventée). Les événements ajoutés par l'admin vivent dans le store et
   priment sur le seed en cas de même id. */
async function readCalendarSeed(): Promise<CalendarEvent[]> {
  try {
    const raw = JSON.parse(
      await fs.readFile(path.join(process.cwd(), "data", "calendar.json"), "utf8")
    );
    const arr = Array.isArray(raw) ? raw : raw?.events;
    return Array.isArray(arr) ? (arr as CalendarEvent[]) : [];
  } catch {
    return [];
  }
}

const sortByDate = (events: CalendarEvent[]) =>
  [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));

export async function listCalendar(): Promise<CalendarEvent[]> {
  const seed = await readCalendarSeed();
  let stored: CalendarEvent[];
  if (useSupabase()) {
    try {
      const rows = await supabase("calendar_events", {}, "?select=payload");
      stored = (rows ?? []).map((r: { payload: CalendarEvent }) => r.payload);
    } catch {
      stored = [...memoryCalendar]; // table absente → mémoire (voir en-tête)
    }
  } else {
    stored = (await readFile()).calendar;
  }
  const byId = new Map<string, CalendarEvent>();
  for (const e of [...seed, ...stored]) if (e?.id) byId.set(e.id, e);
  return sortByDate([...byId.values()]);
}

export async function addCalendarEvent(event: CalendarEvent): Promise<CalendarEvent> {
  if (useSupabase()) {
    try {
      await supabase("calendar_events", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ id: event.id, payload: event }),
      });
      return event;
    } catch {
      memoryCalendar.push(event);
      return event;
    }
  }
  try {
    const store = await readFile();
    store.calendar = [...store.calendar.filter((e) => e.id !== event.id), event];
    await writeFile(store);
  } catch {
    memoryCalendar.push(event);
  }
  return event;
}

export async function deleteCalendarEvent(id: string): Promise<boolean> {
  const memIdx = memoryCalendar.findIndex((e) => e.id === id);
  if (memIdx >= 0) memoryCalendar.splice(memIdx, 1);
  if (useSupabase()) {
    try {
      const rows = await supabase(
        "calendar_events", { method: "DELETE" }, `?id=eq.${encodeURIComponent(id)}`
      );
      return (Array.isArray(rows) && rows.length > 0) || memIdx >= 0;
    } catch {
      return memIdx >= 0;
    }
  }
  try {
    const store = await readFile();
    const before = store.calendar.length;
    store.calendar = store.calendar.filter((e) => e.id !== id);
    if (store.calendar.length !== before) await writeFile(store);
    return store.calendar.length !== before || memIdx >= 0;
  } catch {
    return memIdx >= 0;
  }
}

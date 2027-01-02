import { promises as fs } from "fs";
import path from "path";
import type { Exam, Suggestion } from "@/components/exam-data";

/* Storage: Vercel Blob (BLOB_READ_WRITE_TOKEN auto-injected when a Blob
   store is connected in Vercel > Storage). Dev fallback: local JSON. */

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
const empty = (): StoreShape => ({ exams: [], submissions: [], stats: {}, calendar: [] });
const norm = (raw: Partial<StoreShape>): StoreShape => ({
  exams: raw.exams ?? [], submissions: raw.submissions ?? [],
  stats: raw.stats ?? {}, calendar: raw.calendar ?? [],
});

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export const storageMode = () => (useBlob() ? "vercel-blob" : "local-file");
const BLOB_NAME = "examini-store.json";

async function readBlob(): Promise<StoreShape> {
  const list = await fetch(`https://blob.vercel-storage.com?prefix=${BLOB_NAME}`, {
    headers: { Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}` },
    cache: "no-store",
  });
  if (!list.ok) throw new Error(`Blob list: ${list.status}`);
  const data = await list.json();
  const blob = (data.blobs ?? []).find((b: { pathname: string }) => b.pathname === BLOB_NAME);
  if (!blob) return empty();
  const token = process.env.BLOB_READ_WRITE_TOKEN || "";
  const storeId = (process.env.BLOB_STORE_ID || token.split("_")[3] || "").replace(/^store_/, "");
  const privateUrl = storeId
    ? `https://${storeId}.private.blob.vercel-storage.com/${BLOB_NAME}`
    : blob.url;
  const res = await fetch(`${privateUrl}?cache=0&t=${Date.now()}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Blob read: ${res.status}`);
  return norm(await res.json());
}
async function writeBlob(store: StoreShape) {
  const res = await fetch(`https://blob.vercel-storage.com/${BLOB_NAME}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`,
      "x-api-version": "7",
      "x-content-type": "application/json",
      "x-add-random-suffix": "0",
      "x-allow-overwrite": "1",
      "x-vercel-blob-access": "private",
    },
    body: JSON.stringify(store),
  });
  if (!res.ok) throw new Error(`Blob write: ${res.status}`);
}

const filePath = () => path.join(process.cwd(), "data", "store.json");
async function readFile(): Promise<StoreShape> {
  try { return norm(JSON.parse(await fs.readFile(filePath(), "utf8"))); }
  catch { return empty(); }
}
async function writeFile(store: StoreShape) {
  await fs.mkdir(path.dirname(filePath()), { recursive: true });
  await fs.writeFile(filePath(), JSON.stringify(store, null, 2));
}
const readStore = (): Promise<StoreShape> => (useBlob() ? readBlob() : readFile());
const writeStore = (s: StoreShape) => (useBlob() ? writeBlob(s) : writeFile(s));

export async function listPublishedExams(): Promise<Exam[]> {
  return (await readStore()).exams;
}
export async function addExam(exam: Exam): Promise<Exam> {
  const store = await readStore();
  store.exams = [exam, ...store.exams.filter((e) => e.id !== exam.id)];
  await writeStore(store);
  return exam;
}
export async function deleteExam(id: string): Promise<boolean> {
  const store = await readStore();
  const before = store.exams.length;
  store.exams = store.exams.filter((e) => e.id !== id);
  if (store.exams.length === before) return false;
  await writeStore(store);
  return true;
}
export async function listSubmissions(): Promise<Submission[]> {
  return (await readStore()).submissions;
}
export async function addSubmission(sub: Submission): Promise<Submission> {
  const store = await readStore();
  store.submissions = [sub, ...store.submissions];
  await writeStore(store);
  return sub;
}
export async function updateSubmission(id: string, status: Submission["status"]): Promise<Submission | null> {
  const store = await readStore();
  const sub = store.submissions.find((s) => s.id === id);
  if (!sub) return null;
  sub.status = status;
  await writeStore(store);
  return sub;
}

const normStat = (v: unknown): ExamStat => {
  const o = (v ?? {}) as Partial<ExamStat>;
  return {
    views: Number.isFinite(Number(o.views)) ? Math.max(0, Math.floor(Number(o.views))) : 0,
    downloads: Number.isFinite(Number(o.downloads)) ? Math.max(0, Math.floor(Number(o.downloads))) : 0,
  };
};
export async function listStats(): Promise<Record<string, ExamStat>> {
  try { return (await readStore()).stats; } catch { return {}; }
}
export async function incrementStat(examId: string, kind: "view" | "download"): Promise<ExamStat> {
  const key = kind === "view" ? "views" : "downloads";
  const store = await readStore();
  const cur = normStat(store.stats[examId]);
  store.stats[examId] = { ...cur, [key]: cur[key] + 1 };
  await writeStore(store);
  return store.stats[examId];
}

async function readCalendarSeed(): Promise<CalendarEvent[]> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(process.cwd(), "data", "calendar.json"), "utf8"));
    const arr = Array.isArray(raw) ? raw : raw?.events;
    return Array.isArray(arr) ? (arr as CalendarEvent[]) : [];
  } catch { return []; }
}
export async function listCalendar(): Promise<CalendarEvent[]> {
  const seed = await readCalendarSeed();
  let stored: CalendarEvent[] = [];
  try { stored = (await readStore()).calendar; } catch { stored = []; }
  const byId = new Map<string, CalendarEvent>();
  for (const e of [...seed, ...stored]) if (e?.id) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
export async function addCalendarEvent(event: CalendarEvent): Promise<CalendarEvent> {
  const store = await readStore();
  store.calendar = [event, ...store.calendar.filter((e) => e.id !== event.id)];
  await writeStore(store);
  return event;
}
export async function deleteCalendarEvent(id: string): Promise<boolean> {
  const store = await readStore();
  const before = store.calendar.length;
  store.calendar = store.calendar.filter((e) => e.id !== id);
  if (store.calendar.length === before) return false;
  await writeStore(store);
  return true;
}

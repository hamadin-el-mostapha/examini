import { promises as fs } from "fs";
import path from "path";
import type { Exam, Suggestion } from "@/components/exam-data";
export type Submission = Suggestion & { id: string; status: "pending" | "approved" | "rejected" };
type StoreShape = { exams: Exam[]; submissions: Submission[] };
const useSupabase = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const storageMode = () => (useSupabase() ? "supabase" : "local-file");
async function supabase(table: string, init: RequestInit = {}, query = "") {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${table}${query}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) }, cache: "no-store" });
  if (!res.ok) throw new Error(`Supabase ${table}: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
const filePath = () => path.join(process.cwd(), "data", "store.json");
async function readFile(): Promise<StoreShape> { try { return JSON.parse(await fs.readFile(filePath(), "utf8")) as StoreShape; } catch { return { exams: [], submissions: [] }; } }
async function writeFile(store: StoreShape) { await fs.mkdir(path.dirname(filePath()), { recursive: true }); await fs.writeFile(filePath(), JSON.stringify(store, null, 2)); }
export async function listPublishedExams(): Promise<Exam[]> {
  if (useSupabase()) { const rows = await supabase("exams", {}, "?select=payload&order=created_at.desc"); return (rows ?? []).map((r: { payload: Exam }) => r.payload); }
  return (await readFile()).exams;
}
export async function addExam(exam: Exam): Promise<Exam> {
  if (useSupabase()) { await supabase("exams", { method: "POST", body: JSON.stringify({ id: exam.id, payload: exam }) }); }
  else { const store = await readFile(); store.exams = [exam, ...store.exams.filter((e) => e.id !== exam.id)]; await writeFile(store); }
  return exam;
}
export async function deleteExam(id: string): Promise<boolean> {
  if (useSupabase()) { const rows = await supabase("exams", { method: "DELETE" }, `?id=eq.${encodeURIComponent(id)}`); return Array.isArray(rows) && rows.length > 0; }
  const store = await readFile(); const before = store.exams.length;
  store.exams = store.exams.filter((e) => e.id !== id);
  if (store.exams.length === before) return false;
  await writeFile(store); return true;
}
export async function listSubmissions(): Promise<Submission[]> {
  if (useSupabase()) { const rows = await supabase("submissions", {}, "?select=payload,status&order=created_at.desc"); return (rows ?? []).map((r: { payload: Submission; status: Submission["status"] }) => ({ ...r.payload, status: r.status })); }
  return (await readFile()).submissions;
}
export async function addSubmission(sub: Submission): Promise<Submission> {
  if (useSupabase()) { await supabase("submissions", { method: "POST", body: JSON.stringify({ id: sub.id, status: sub.status, payload: sub }) }); }
  else { const store = await readFile(); store.submissions = [sub, ...store.submissions]; await writeFile(store); }
  return sub;
}
export async function updateSubmission(id: string, status: Submission["status"]): Promise<Submission | null> {
  if (useSupabase()) { const rows = await supabase("submissions", { method: "PATCH", body: JSON.stringify({ status }) }, `?id=eq.${encodeURIComponent(id)}&select=payload,status`); if (!rows?.length) return null; return { ...rows[0].payload, status: rows[0].status }; }
  const store = await readFile(); const sub = store.submissions.find((s) => s.id === id);
  if (!sub) return null;
  sub.status = status; await writeFile(store); return sub;
}

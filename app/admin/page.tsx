"use client";
import { useEffect, useState } from "react";
import { data, type Exam, type Suggestion } from "@/components/exam-data";
import { useLang, typeLabel, institutionName, institutionNameByValue } from "@/components/i18n";

const EMPTY = {
  type: "efm", title: "", institution: data.institutions[0]?.name ?? "",
  specialty: "", module: "", level: "0", year: "", session: "",
  variant: "", hasCorrection: false, sourceUrl: "", sourceName: "",
};

export default function AdminPage() {
  const { lang, t } = useLang();
  const [auth, setAuth] = useState<null | boolean>(null);
  const [configured, setConfigured] = useState(true);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<(Suggestion & { id: string })[]>([]);
  const [published, setPublished] = useState<Exam[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState("");

  async function load() {
    const [subs, exams] = await Promise.all([
      fetch("/api/submissions").then((r) => (r.ok ? r.json() : { submissions: [] })),
      fetch("/api/exams").then((r) => (r.ok ? r.json() : { exams: [] })),
    ]);
    setPending(subs.submissions ?? []);
    const seedIds = new Set(data.exams.map((e) => e.id));
    setPublished((exams.exams ?? []).filter((e: Exam) => !seedIds.has(e.id)));
  }

  useEffect(() => {
    fetch("/api/admin/login").then((r) => r.json()).then((j) => {
      setAuth(Boolean(j.authenticated)); setConfigured(j.configured !== false);
      if (j.authenticated) load();
    }).catch(() => setAuth(false));
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/admin/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (r.ok) { setAuth(true); setPassword(""); setMsg(""); load(); }
    else setMsg((await r.json().catch(() => ({}))).error ?? t.wrongPassword);
  }
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuth(false); setPending([]); setPublished([]);
  }

  async function addExam(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/exams", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, year: form.year.trim() ? Number(form.year) : null, level: Number(form.level) || 0 }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
    setPublished((prev) => [j.exam, ...prev]);
    setForm({ ...EMPTY, type: form.type, institution: form.institution });
    setMsg(t.publishedMsg(j.exam.title));
    window.dispatchEvent(new Event("exam-local-updated"));
  }

  async function moderate(id: string, action: "approve" | "reject") {
    const r = await fetch(`/api/submissions/${encodeURIComponent(id)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
    setPending((prev) => prev.filter((s) => s.id !== id));
    if (j.exam) setPublished((prev) => [j.exam, ...prev]);
    setMsg(action === "approve" ? t.approvedMsg : t.rejectedMsg);
    window.dispatchEvent(new Event("exam-local-updated"));
  }
  const approve = (i: number) => moderate(pending[i].id, "approve");
  const reject = (i: number) => moderate(pending[i].id, "reject");
  async function removePublished(i: number) {
    const exam = published[i];
    const r = await fetch(`/api/exams/${encodeURIComponent(exam.id)}`, { method: "DELETE" });
    if (!r.ok) { setMsg((await r.json().catch(() => ({}))).error ?? t.genericProblem); return; }
    setPublished((prev) => prev.filter((_, j) => j !== i));
    setMsg(t.deletedMsg);
    window.dispatchEvent(new Event("exam-local-updated"));
  }

  const set = (k: keyof typeof EMPTY) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  if (auth === null) return <main className="wrap" style={{ paddingTop: 32 }}><p className="sub">{t.checking}</p></main>;
  if (!auth) {
    return (
      <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
        <h1 className="title">{t.adminLoginTitle}</h1>
        <p className="sub">{configured ? t.adminLoginSub : t.adminNotConfigured}</p>
        {msg && <p className="ok">{msg}</p>}
        <form className="suggest" onSubmit={login}>
          <label>{t.password}
            <input required type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button type="submit" className="btn">{t.login}</button>
        </form>
      </main>
    );
  }

  return (
    <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <h1 className="title">{t.adminTitle}</h1>
      <p className="sub">{t.adminSub}</p>
      {msg && <p className="ok">{msg}</p>}

      <h2 className="title" style={{ fontSize: 20, marginTop: 24 }}>{t.addExam}</h2>
      <form className="suggest" onSubmit={addExam}>
        <label>{t.type}
          <select value={form.type} onChange={set("type")}>
            <option value="controle">{t.typeControleOne}</option>
            <option value="efm">EFM</option>
            <option value="eff">EFF</option>
          </select>
        </label>
        <label>{t.titleRequired}
          <input required dir="auto" value={form.title} onChange={set("title")} placeholder={t.titlePlaceholder} />
        </label>
        <label>{t.institution}
          <select value={form.institution} onChange={set("institution")}>
            {data.institutions.map((i) => <option key={i.id} value={i.name}>{institutionName(i.id, i.name, lang)}</option>)}
          </select>
        </label>
        <label>{t.specialtyAdmin}
          <input dir="auto" list="admin-specialties" value={form.specialty} onChange={set("specialty")} placeholder="Développement Digital…" />
          <datalist id="admin-specialties">
            {data.specialties.map((s) => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label>Module
          <input dir="auto" value={form.module} onChange={set("module")} placeholder="M204" />
        </label>
        <label>{t.trainingYear}
          <select value={form.level} onChange={set("level")}>
            <option value="0">—</option>
            <option value="1">{t.level1}</option>
            <option value="2">{t.level2}</option>
          </select>
        </label>
        <label>{t.examYear}
          <input inputMode="numeric" value={form.year} onChange={set("year")} placeholder="2026" />
        </label>
        <label>{t.session}
          <input value={form.session} onChange={set("session")} placeholder={t.sessionPlaceholder} />
        </label>
        <label>{t.variant}
          <input dir="auto" value={form.variant} onChange={set("variant")} placeholder="V1" />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={form.hasCorrection} onChange={set("hasCorrection")} style={{ width: "auto" }} />
          {t.withCorrection}
        </label>
        <label>{t.sourceLink}
          <input required type="url" dir="ltr" value={form.sourceUrl} onChange={set("sourceUrl")} placeholder="https://…" />
        </label>
        <label>{t.sourceName}
          <input dir="auto" value={form.sourceName} onChange={set("sourceName")} placeholder="Wadifa Info / OFPPT…" />
        </label>
        <button type="submit" className="btn">{t.publishExam}</button>
      </form>

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.pendingReview(pending.length)}</h2>
      {pending.length === 0 ? (
        <div className="empty">{t.pendingEmpty}</div>
      ) : (
        <div className="cards">
          {pending.map((s, i) => (
            <article className="card" key={i}>
              <h3 dir="auto">{s.title}</h3>
              <div className="meta">{institutionNameByValue(s.institution, lang)} · <span dir="auto">{s.specialty}</span>{s.module ? ` · ${s.module}` : ""} · {typeLabel(s.type ?? "efm", t)}</div>
              <div className="actions">
                <a className="btn ghost" href={s.url} target="_blank" rel="noopener noreferrer">{t.openLink}</a>
                <button type="button" className="btn" onClick={() => approve(i)}>{t.approvePublish}</button>
                <button type="button" className="btn danger" onClick={() => reject(i)}>{t.reject}</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.yourPublished(published.length)}</h2>
      {published.length === 0 ? (
        <div className="empty">{t.publishedEmpty}</div>
      ) : (
        <div className="cards">
          {published.map((e, i) => (
            <article className="card" key={e.id ?? i}>
              <h3 dir="auto">{e.title}</h3>
              <div className="meta">
                {typeLabel(e.type, t)} · {institutionNameByValue(e.institution, lang)} · <span dir="auto">{e.specialty}</span>
                {e.module ? ` · ${e.module}` : ""}{e.year ? ` · ${e.year}` : ""}{e.hasCorrection ? ` · ${t.withCorrection}` : ""}
              </div>
              <div className="actions">
                <a className="btn ghost" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{t.openLink}</a>
                <button type="button" className="btn danger" onClick={() => removePublished(i)}>{t.delete}</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <p style={{ marginTop: 24 }}><a href="/">{t.backHome}</a> · <button type="button" className="btn ghost" onClick={logout}>{t.logout}</button></p>
    </main>
  );
}

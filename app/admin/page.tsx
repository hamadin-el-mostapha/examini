"use client";
import { useEffect, useState } from "react";
import { data, TYPE_LABEL, type Exam, type Suggestion } from "@/components/exam-data";

const EMPTY = {
  type: "efm", title: "", institution: data.institutions[0]?.name ?? "",
  specialty: "", module: "", level: "0", year: "", session: "",
  variant: "", hasCorrection: false, sourceUrl: "", sourceName: "",
};

export default function AdminPage() {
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
    else setMsg((await r.json().catch(() => ({}))).error ?? "كلمة السر غلاطة");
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
    if (!r.ok) { setMsg(j.error ?? "وقع مشكل"); return; }
    setPublished((prev) => [j.exam, ...prev]);
    setForm({ ...EMPTY, type: form.type, institution: form.institution });
    setMsg(`تنشر «${j.exam.title}» — غادي يبان مباشرة في صفحة الامتحانات لجميع الزوار.`);
    window.dispatchEvent(new Event("exam-local-updated"));
  }

  async function moderate(id: string, action: "approve" | "reject") {
    const r = await fetch(`/api/submissions/${encodeURIComponent(id)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? "وقع مشكل"); return; }
    setPending((prev) => prev.filter((s) => s.id !== id));
    if (j.exam) setPublished((prev) => [j.exam, ...prev]);
    setMsg(action === "approve" ? "تمت الموافقة — الامتحان تنشر." : "تم الرفض.");
    window.dispatchEvent(new Event("exam-local-updated"));
  }
  const approve = (i: number) => moderate(pending[i].id, "approve");
  const reject = (i: number) => moderate(pending[i].id, "reject");
  async function removePublished(i: number) {
    const exam = published[i];
    const r = await fetch(`/api/exams/${encodeURIComponent(exam.id)}`, { method: "DELETE" });
    if (!r.ok) { setMsg((await r.json().catch(() => ({}))).error ?? "وقع مشكل"); return; }
    setPublished((prev) => prev.filter((_, j) => j !== i));
    setMsg("تحذف الامتحان.");
    window.dispatchEvent(new Event("exam-local-updated"));
  }

  const set = (k: keyof typeof EMPTY) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  if (auth === null) return <main className="wrap" style={{ paddingTop: 32 }}><p className="sub">كنتحققو…</p></main>;
  if (!auth) {
    return (
      <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
        <h1 className="title">تسجيل دخول الأدمين</h1>
        <p className="sub">{configured ? "دخل كلمة سر الأدمين باش تدخل للوحة التحكم." : "خاص تضبط ADMIN_PASSWORD في إعدادات السيرفر (Vercel) أولاً."}</p>
        {msg && <p className="ok">{msg}</p>}
        <form className="suggest" onSubmit={login}>
          <label>كلمة السر
            <input required type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button type="submit" className="btn">دخول</button>
        </form>
      </main>
    );
  }

  return (
    <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <h1 className="title">لوحة تحكم الإدارة</h1>
      <p className="sub">
        هنا بلاصتك نتا el Mostapha: زيد EFM ولا EFF ولا Contrôle بنفسك، وراجع الاقتراحات قبل النشر.
        النشر كيتم عبر الباكاند وكيبان لجميع الزوار.
      </p>
      {msg && <p className="ok">{msg}</p>}

      <h2 className="title" style={{ fontSize: 20, marginTop: 24 }}>زيد امتحان</h2>
      <form className="suggest" onSubmit={addExam}>
        <label>النوع
          <select value={form.type} onChange={set("type")}>
            <option value="controle">فرض / Contrôle</option>
            <option value="efm">EFM</option>
            <option value="eff">EFF</option>
          </select>
        </label>
        <label>العنوان *
          <input required dir="auto" value={form.title} onChange={set("title")} placeholder="مثال: EFM M204 Développement Front-End" />
        </label>
        <label>المؤسسة
          <select value={form.institution} onChange={set("institution")}>
            {data.institutions.map((i) => <option key={i.id} value={i.name}>{i.name}</option>)}
          </select>
        </label>
        <label>التخصص / الشعبة
          <input dir="auto" list="admin-specialties" value={form.specialty} onChange={set("specialty")} placeholder="Développement Digital…" />
          <datalist id="admin-specialties">
            {data.specialties.map((s) => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label>Module
          <input dir="auto" value={form.module} onChange={set("module")} placeholder="M204" />
        </label>
        <label>السنة التكوينية
          <select value={form.level} onChange={set("level")}>
            <option value="0">—</option>
            <option value="1">السنة الأولى</option>
            <option value="2">السنة الثانية</option>
          </select>
        </label>
        <label>سنة الامتحان
          <input inputMode="numeric" value={form.year} onChange={set("year")} placeholder="2026" />
        </label>
        <label>الدورة
          <input value={form.session} onChange={set("session")} placeholder="يونيو / يناير" />
        </label>
        <label>Variante
          <input dir="auto" value={form.variant} onChange={set("variant")} placeholder="V1" />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={form.hasCorrection} onChange={set("hasCorrection")} style={{ width: "auto" }} />
          مع التصحيح
        </label>
        <label>رابط المصدر / PDF *
          <input required type="url" dir="ltr" value={form.sourceUrl} onChange={set("sourceUrl")} placeholder="https://…" />
        </label>
        <label>اسم المصدر
          <input dir="auto" value={form.sourceName} onChange={set("sourceName")} placeholder="Wadifa Info / OFPPT…" />
        </label>
        <button type="submit" className="btn">نشر الامتحان</button>
      </form>

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>في انتظار المراجعة ({pending.length})</h2>
      {pending.length === 0 ? (
        <div className="empty">ما كاين حتى اقتراح في الانتظار دابا.</div>
      ) : (
        <div className="cards">
          {pending.map((s, i) => (
            <article className="card" key={i}>
              <h3 dir="auto">{s.title}</h3>
              <div className="meta">{s.institution} · <span dir="auto">{s.specialty}</span>{s.module ? ` · ${s.module}` : ""} · {TYPE_LABEL[s.type ?? "efm"] ?? s.type}</div>
              <div className="actions">
                <a className="btn ghost" href={s.url} target="_blank" rel="noopener noreferrer">فتح الرابط</a>
                <button type="button" className="btn" onClick={() => approve(i)}>موافقة ونشر</button>
                <button type="button" className="btn danger" onClick={() => reject(i)}>رفض</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>المنشورات ديالك ({published.length})</h2>
      {published.length === 0 ? (
        <div className="empty">ما نشرتي حتى امتحان من هنا باقي.</div>
      ) : (
        <div className="cards">
          {published.map((e, i) => (
            <article className="card" key={e.id ?? i}>
              <h3 dir="auto">{e.title}</h3>
              <div className="meta">
                {TYPE_LABEL[e.type] ?? e.type} · {e.institution} · <span dir="auto">{e.specialty}</span>
                {e.module ? ` · ${e.module}` : ""}{e.year ? ` · ${e.year}` : ""}{e.hasCorrection ? " · مع التصحيح" : ""}
              </div>
              <div className="actions">
                <a className="btn ghost" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">فتح الرابط</a>
                <button type="button" className="btn danger" onClick={() => removePublished(i)}>حذف</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <p style={{ marginTop: 24 }}><a href="/">← رجوع للصفحة الرئيسية</a> · <button type="button" className="btn ghost" onClick={logout}>تسجيل الخروج</button></p>
    </main>
  );
}

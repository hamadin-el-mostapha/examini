# Examini — امتحاناتي

موقع امتحانات جهة بني ملال-خنيفرة: الجامعة/الكليات، OFPPT/ISTA، CMC، ENSA
(فروض وContrôle وEFM وEFF).
بحث وتصفية حسب المؤسسة والتخصص والسنة والنوع، مع روابط المصادر.

## الأقسام (سايدبار)
كل قسم في صفحة بوحدو، والسايدبار على اليمين (في الهاتف: شريط علوي):
`/` الرئيسية · `/examens` الامتحانات · `/ai-controle` حوّل الدرس إلى Contrôle ·
`/favoris` المفضلة · `/envoyer` إرسال امتحان · `/notifications` التنبيهات ·
`/admin` لوحة التحكم.
الحالة المشتركة (البيانات، الفلاتر، المفضلة، الاقتراحات، عارض PDF) في
`components/ExamProvider.tsx` وكتبقى خدامة بين الصفحات.

## التشغيل
```bash
npm install
npm run dev
```

## زيادة امتحان
زيد عنصر في `data/exams.json` داخل `exams`:
`id, title, institution, specialty, year, session, variant, type, hasCorrection, sourceUrl, sourceName, region`

التخصصات في `specialties`، والمؤسسات في `institutions`.

## حوّل الدرس إلى Contrôle (Groq)
المستخدم كيلصق الدرس (أو كيرفع .txt/.md) والذكاء الاصطناعي كيصايب Contrôle
من النقاط المهمة والمتوقعة، بالتنقيط على 20 مع التصحيح.
كيستعمل **Groq API** منفصل على Gemini ديال جمع الامتحانات باش ما يتزاحموش.

خاص متغير بيئة في السيرفر (Vercel > Settings > Environment Variables):
- `GROQ_API_KEY` — مفتاح Groq (إجباري، كيبقى في السيرفر فقط)
- `GROQ_MODEL` — اختياري، الافتراضي `llama-3.3-70b-versatile`

بلا المفتاح، الميزة كتبيّن رسالة واضحة وما كتخترع حتى نتيجة.

## ملاحظات
- النسخة الأولى فيها امتحانات EFF حقيقية بروابط مصادرها (Wadifa Info / OFPPT.info).
- أقسام الجامعة وCMC وENSA خاوية دابا وكتزاد تدريجياً بعد المراجعة.
- نموذج «اقترح امتحان» كيحفظ الاقتراحات محلياً (localStorage) للمراجعة قبل النشر.

## الباكاند (Backend)
- `GET /api/exams` — الامتحانات الأساسية + المنشورة
- `POST /api/exams` — نشر امتحان (أدمين فقط) · `DELETE /api/exams/:id` — حذف (أدمين)
- `POST /api/submissions` — اقتراح امتحان (عمومي) · `GET /api/submissions` — المراجعة (أدمين)
- `PATCH /api/submissions/:id` — `{action:"approve"|"reject"}` (أدمين)
- `POST /api/admin/login` — `{password}` مقابل `ADMIN_PASSWORD`، كوكي httpOnly موقعة HMAC
  (السر: `ADMIN_SECRET` أو كلمة السر) · `POST /api/admin/logout`
- التخزين `lib/store.ts`: إلا تضبطو `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
  كيتستعمل Supabase REST، وإلا ملف محلي `data/store.json` (للتطوير فقط —
  نظام ملفات Vercel مؤقت، Supabase ضروري في الإنتاج).

### Supabase schema
```sql
create table exams (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz default now()
);
create table submissions (
  id text primary key,
  status text not null default 'pending',
  payload jsonb not null,
  created_at timestamptz default now()
);
-- RLS مفعّل بلا سياسات عمومية: الوصول غير بـ service role من السيرفر
alter table exams enable row level security;
alter table submissions enable row level security;
```

### متغيرات البيئة
`ADMIN_PASSWORD` (إجباري للأدمين) · `ADMIN_SECRET` (اختياري) ·
`GROQ_API_KEY` · `SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` (للإنتاج)

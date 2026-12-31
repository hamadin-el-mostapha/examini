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
- `GET /api/stats` — `{stats:{[examId]:{views,downloads}}}` ·
  `POST /api/stats` `{examId, kind:"view"|"download"}` (نفس IP ما كيتحسبش
  جوج مرات في 30 دقيقة؛ الـIP كتتخزن غير مهشّمة في الذاكرة)
- `GET /api/calendar` — `{events:[...]}` مرتبة بالتاريخ (القادمة + آخر 30 يوم) ·
  `POST /api/calendar` (أدمين) `{title, date:"YYYY-MM-DD", institution?, specialty?, type?, note?}` ·
  `DELETE /api/calendar?id=...` (أدمين). البذرة `data/calendar.json` خاوية —
  التواريخ كيدخلها الأدمين فقط، ما كاينة حتى تاريخ مخترع.
- `POST /api/quiz` `{topic?, examTitle?, lessonText?, lang?:"ar"|"fr", count?}`
  — QCM بـAI: `{questions:[{q, options[4], answerIndex, explanation}]}`،
  `count` بين 3 و10 (الافتراضي 5)، حد 5 طلبات/ساعة/IP، و503 برسالة
  «مشغولة» إلا ما كانش مفتاح AI ولا الخدمة واقفة.
- الامتحانات عندهم `createdAt` (ISO) و`correctionUrl` اختياري (رابط التصحيح)؛
  النشر/القبول كيحط `createdAt` ديال دابا إلا ما تعطاش.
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
-- إحصائيات المشاهدة/التحميل: id = examId, payload = {"views":n,"downloads":n}
create table exam_stats (
  id text primary key,
  payload jsonb not null default '{"views":0,"downloads":0}',
  created_at timestamptz default now()
);
-- أحداث التقويم: payload = {id,title,institution,specialty,type,date,note?}
create table calendar_events (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz default now()
);
-- RLS مفعّل بلا سياسات عمومية: الوصول غير بـ service role من السيرفر
alter table exams enable row level security;
alter table submissions enable row level security;
alter table exam_stats enable row level security;
alter table calendar_events enable row level security;
```
إلا ما تصايبوش `exam_stats` و`calendar_events` بعد، الإحصائيات والتقويم
كيخدمو بذاكرة مؤقتة (كيتصفّرو ملي السيرفر يعاود يبدا) بلا ما يطيح الموقع —
صايب الجداول باش يبقاو محفوظين في الإنتاج.

### متغيرات البيئة
`ADMIN_PASSWORD` (إجباري للأدمين) · `ADMIN_SECRET` (اختياري) ·
`GROQ_API_KEY` · `SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` (للإنتاج)

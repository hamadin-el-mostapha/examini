"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Lang = "ar" | "fr";

const ar = {
  dir: "rtl" as "rtl" | "ltr",
  brandSub: "امتحاناتي — بني ملال-خنيفرة",
  navLabel: "أقسام الموقع",
  navHome: "الرئيسية",
  navExams: "الامتحانات",
  navAi: "حوّل الدرس إلى Contrôle",
  navFavorites: "المفضلة",
  navSubmit: "إرسال امتحان",
  navNotifications: "التنبيهات",
  navAdmin: "لوحة التحكم",
  sidebarFoot: "الجامعة · OFPPT/ISTA · CMC · ENSA",
  langLabel: "اللغة",
  footerTitle: "Examini — امتحاناتي",
  footerText: "امتحانات بني ملال-خنيفرة: فروض وEFM وEFF والجامعة وOFPPT/ISTA وCMC وENSA مصنفة حسب التخصص. الروابط كتفتح في مواقع المصادر الأصلية.",
  footerContact: "تواصل معايا",
  region: "بني ملال-خنيفرة",
  all: "الكل",
  typeControle: "فروض / Contrôle",
  typeControleOne: "فرض / Contrôle",
  typeConcours: "مباراة ولوج",
  withCorrection: "مع التصحيح",
  level1: "السنة الأولى",
  level2: "السنة الثانية",
  view: "مشاهدة",
  openDownload: "فتح / تحميل",
  source: "المصدر",
  favAdd: "إضافة إلى المفضلة",
  favRemove: "حذف من المفضلة",
  close: "إغلاق",
  viewerNote: "إلا ما بانش الامتحان هنا (بعض المصادر كتمنع العرض داخل المواقع)، فتحو مباشرة من المصدر:",
  viewerOpen: (name: string) => `فتح / تحميل من ${name}`,
  heroTitle: "Examini — امتحاناتي",
  heroText: (region: string) => `امتحانات جهة ${region} في مكان واحد: فروض وContrôle وEFM وEFF ديال OFPPT وISTA، وامتحانات الجامعة وCMC وENSA، مصنفة حسب النوع والمؤسسة والتخصص والسنة، مع روابط المصادر للفتح والتحميل.`,
  heroPlaceholder: "قلب على امتحان: تخصص، سنة، EFF…",
  heroSearchLabel: "بحث في الامتحانات",
  search: "بحث",
  statExams: "امتحان متوفر",
  statCorrection: "مع التصحيح",
  statSpecialties: "تخصص",
  statInstitutions: "مؤسسات",
  chooseInstitution: "اختر المؤسسة",
  chooseInstitutionSub: "النسخة الأولى مركزة على OFPPT/ISTA، وباقي المؤسسات كتزاد تدريجياً.",
  examCount: (n: number) => `${n} امتحان`,
  vocationalSpecialties: "تخصصات التكوين المهني",
  vocationalSub: "كنجمعو أكبر عدد من الفروض وEFM وEFF لكل تخصص. التخصصات اللي فيها 0 باقي كنقلبو ليها على امتحانات.",
  cmcTitle: "شعب CMC بني ملال",
  cmcSub: "مدينة المهن والكفاءات بني ملال فيها 48 شعبة في 10 أقطاب (19 تقني متخصص، 16 تقني، 9 تأهيل، 4 تأهيلية). هنا الشعب ديال تقني متخصص وتقني، مع عدد الفروض وEFM وEFF لكل شعبة — اللي فيها 0 باقي كنقلبو ليها. برك على شعبة باش تشوف امتحاناتها.",
  howTitle: "كيفاش كيتجمعو الامتحانات؟",
  howSub: "الذكاء الاصطناعي كيساعد في الجمع والتصنيف، ولكن النشر كيبقى بموافقة الإدارة بعد المراجعة.",
  step1: "البحث", step1Text: "AI كيقلب في المصادر الموثوقة على امتحانات جديدة.",
  step2: "التصنيف", step2Text: "كيصنف كل امتحان حسب المؤسسة والتخصص والسنة والنوع.",
  step3: "المراجعة", step3Text: "الإدارة كتراجع المصدر والمعلومات وتوافق قبل النشر.",
  step4: "النشر", step4Text: "الامتحان الموافق عليه كيبان في الموقع مع رابط المصدر.",
  examsTitle: "البحث في الامتحانات",
  examsSub: "اختر النوع أولاً — فروض / Contrôle أو EFM أو EFF — ومن بعد صفّي حسب المؤسسة والتخصص والسنة.",
  typeLabel: "نوع الامتحان",
  searchPlaceholder: "مثال: Développement Digital أو EFF 2025…",
  institution: "المؤسسة",
  specialty: "التخصص",
  year: "السنة",
  module: "الوحدة / Module",
  schoolYear: "السنة الدراسية",
  onlyCorrection: "غير الامتحانات اللي معاها التصحيح",
  results: (n: number) => `${n} نتيجة`,
  resultsIn: "في",
  emptyAllBefore: "ما كاين حتى امتحان مطابق دابا. هاد القسم باقي كيتعمر — ",
  emptyAllLink: "اقترح علينا امتحان",
  emptyAllAfter: " وغادي نراجعوه ونزيدوه.",
  emptyType: (label: string) => `ما كاين حتى ${label} مطابق لهاد الاختيارات دابا. جرّب تبدل المؤسسة أو التخصص أو السنة، أو `,
  emptyTypeLink: "اقترح علينا واحد",
  emptyTypeAfter: " وغادي نراجعوه ونزيدوه.",
  favoritesTitle: "المفضلة ★",
  favoritesSub: "الامتحانات اللي حفظتي بالنجمة، محفوظة في هاد الجهاز.",
  favoritesEmptyBefore: "ما عندك حتى امتحان في المفضلة دابا. روح لـ",
  favoritesEmptyLink: " الامتحانات",
  favoritesEmptyAfter: " وبرك على ☆ حدا أي امتحان باش تحفظو هنا.",
  favoritesSaved: (n: number) => `${n} امتحان محفوظ`,
  submitTitle: "إرسال امتحان",
  submitSub: "عندك رابط امتحان أو تصحيح؟ صيفطو لينا، غادي يتراجع في لوحة التحكم قبل ما يتنشر.",
  submitOk: "توصلنا بالاقتراح، شكراً! غادي يتراجع قبل النشر.",
  examTitle: "عنوان الامتحان",
  examTitlePlaceholder: "مثال: EFF Développement Digital 2025 V2",
  examLink: "رابط الامتحان",
  specialtyPlaceholder: "التخصص",
  type: "النوع",
  submitButton: "إرسال الاقتراح",
  yourSuggestions: (n: number) => `اقتراحاتك المحفوظة للمراجعة (${n}):`,
  notificationsTitle: "التنبيهات — امتحانات جديدة في شعبتك",
  notificationsSub: "اختر شعبتك وفعّل التنبيه، وغادي يبان ليك هنا أحدث الامتحانات ديالها.",
  chooseSpecialty: "اختر الشعبة…",
  notifySpecialtyLabel: "شعبة التنبيهات",
  enableNotifications: "فعّل التنبيهات",
  notifyChooseFirst: "اختر الشعبة أولاً.",
  notifyBody: (s: string) => `غادي نعلموك بالامتحانات الجديدة في ${s}`,
  notifyEnabled: "تم تفعيل التنبيهات لهاد الشعبة.",
  notifySaved: "تحفظات الشعبة. التنبيهات ديال المتصفح ما مفعّلاش، ولكن غادي تشوف الجديد هنا في الموقع.",
  notifyEmpty: "ما كاين حتى امتحان في هاد الشعبة دابا — ملي يتزاد واحد غادي يبان ليك هنا.",
  aiTitle: "حوّل الدرس إلى Contrôle",
  aiSub: "لصق الدرس أو ارفع ملف .txt/.md، والذكاء الاصطناعي غادي ياخد غير النقاط المهمة والمتوقع تتحط في الفرض، ويصايب ليك Contrôle بالتنقيط على 20 مع التصحيح.",
  aiSpecialty: "الشعبة / التخصص",
  aiSpecialtyPlaceholder: "مثال: Développement Digital",
  aiModulePlaceholder: "مثال: M104 — Développer des sites Web statiques",
  difficulty: "الصعوبة",
  easy: "سهل", medium: "متوسط", hard: "صعب",
  questionCount: "عدد الأسئلة",
  lesson: "الدرس",
  lessonPlaceholder: "لصق نص الدرس هنا…",
  uploadFile: "ارفع ملف .txt / .md",
  chars: "حرف",
  generating: "كيتصايب الـ Contrôle…",
  generate: "صايب الـ Contrôle",
  aiFileError: "الملف خاصو يكون .txt أو .md. إلا كان PDF، نسخ النص ديالو ولصقو في الخانة.",
  aiGenericError: "وقع مشكل. عاود المحاولة.",
  aiNetworkError: "ما قدرناش نتواصلو مع السيرفر. تأكد من الاتصال وعاود المحاولة.",
  aiCopyError: "النسخ ما خدمش في هاد المتصفح. حمّل الملف بدل ذلك.",
  aiResultTitle: "Contrôle تجريبي",
  aiTotal: (n: number) => ` — المجموع ${n}/20`,
  copy: "نسخ", copied: "تنسخ ✓", downloadTxt: "تحميل .txt",
  keyPoints: "النقاط المهمة في الدرس",
  questions: "الأسئلة",
  practical: "تطبيقي", theoretical: "نظري",
  correction: "التصحيح",
  showCorrection: "بيّن التصحيح", hideCorrection: "خبي التصحيح",
  txtTitle: "Contrôle — فرض تجريبي من الدرس",
  txtSpecialty: (s: string) => `الشعبة: ${s}`,
  txtModule: (s: string) => `الوحدة: ${s}`,
  txtDifficulty: (d: string) => `الصعوبة: ${d} — المجموع: /20`,
  txtKeyPoints: "النقاط المهمة:",
  txtQuestions: "الأسئلة:",
  txtCorrection: "التصحيح:",
  checking: "كنتحققو…",
  adminLoginTitle: "تسجيل دخول الأدمين",
  adminLoginSub: "دخل كلمة سر الأدمين باش تدخل للوحة التحكم.",
  adminNotConfigured: "خاص تضبط ADMIN_PASSWORD في إعدادات السيرفر (Vercel) أولاً.",
  password: "كلمة السر",
  login: "دخول",
  wrongPassword: "كلمة السر غلاطة",
  genericProblem: "وقع مشكل",
  adminTitle: "لوحة تحكم الإدارة",
  adminSub: "هنا بلاصتك نتا el Mostapha: زيد EFM ولا EFF ولا Contrôle بنفسك، وراجع الاقتراحات قبل النشر. النشر كيتم عبر الباكاند وكيبان لجميع الزوار.",
  addExam: "زيد امتحان",
  titleRequired: "العنوان *",
  titlePlaceholder: "مثال: EFM M204 Développement Front-End",
  specialtyAdmin: "التخصص / الشعبة",
  trainingYear: "السنة التكوينية",
  examYear: "سنة الامتحان",
  session: "الدورة",
  sessionPlaceholder: "يونيو / يناير",
  variant: "Variante",
  sourceLink: "رابط المصدر / PDF *",
  sourceName: "اسم المصدر",
  publishExam: "نشر الامتحان",
  publishedMsg: (title: string) => `تنشر «${title}» — غادي يبان مباشرة في صفحة الامتحانات لجميع الزوار.`,
  pendingReview: (n: number) => `في انتظار المراجعة (${n})`,
  pendingEmpty: "ما كاين حتى اقتراح في الانتظار دابا.",
  openLink: "فتح الرابط",
  approvePublish: "موافقة ونشر",
  reject: "رفض",
  approvedMsg: "تمت الموافقة — الامتحان تنشر.",
  rejectedMsg: "تم الرفض.",
  yourPublished: (n: number) => `المنشورات ديالك (${n})`,
  publishedEmpty: "ما نشرتي حتى امتحان من هنا باقي.",
  delete: "حذف",
  deletedMsg: "تحذف الامتحان.",
  backHome: "← رجوع للصفحة الرئيسية",
  logout: "تسجيل الخروج",
};

export type Dict = typeof ar;

const fr: Dict = {
  dir: "ltr",
  brandSub: "Mes examens — Béni Mellal-Khénifra",
  navLabel: "Sections du site",
  navHome: "Accueil",
  navExams: "Examens",
  navAi: "Transformer un cours en contrôle",
  navFavorites: "Favoris",
  navSubmit: "Envoyer un examen",
  navNotifications: "Notifications",
  navAdmin: "Administration",
  sidebarFoot: "Université · OFPPT/ISTA · CMC · ENSA",
  langLabel: "Langue",
  footerTitle: "Examini — Mes examens",
  footerText: "Examens de Béni Mellal-Khénifra : contrôles, EFM et EFF de l'université, de l'OFPPT/ISTA, de la CMC et de l'ENSA, classés par spécialité. Les liens s'ouvrent sur les sites sources d'origine.",
  footerContact: "Contactez-moi",
  region: "Béni Mellal-Khénifra",
  all: "Tous",
  typeControle: "Contrôles",
  typeControleOne: "Contrôle",
  typeConcours: "Concours d'accès",
  withCorrection: "Avec correction",
  level1: "1ère année",
  level2: "2ème année",
  view: "Consulter",
  openDownload: "Ouvrir / Télécharger",
  source: "Source",
  favAdd: "Ajouter aux favoris",
  favRemove: "Retirer des favoris",
  close: "Fermer",
  viewerNote: "Si l'examen ne s'affiche pas ici (certaines sources bloquent l'affichage intégré), ouvrez-le directement depuis la source :",
  viewerOpen: (name: string) => `Ouvrir / télécharger depuis ${name}`,
  heroTitle: "Examini — Mes examens",
  heroText: (region: string) => `Les examens de la région ${region} au même endroit : contrôles, EFM et EFF de l'OFPPT et de l'ISTA, ainsi que les examens de l'université, de la CMC et de l'ENSA, classés par type, établissement, spécialité et année, avec les liens des sources pour consulter et télécharger.`,
  heroPlaceholder: "Rechercher un examen : spécialité, année, EFF…",
  heroSearchLabel: "Rechercher des examens",
  search: "Rechercher",
  statExams: "examens disponibles",
  statCorrection: "avec correction",
  statSpecialties: "spécialités",
  statInstitutions: "établissements",
  chooseInstitution: "Choisissez l'établissement",
  chooseInstitutionSub: "La première version se concentre sur l'OFPPT/ISTA ; les autres établissements sont ajoutés progressivement.",
  examCount: (n: number) => `${n} examen${n > 1 ? "s" : ""}`,
  vocationalSpecialties: "Spécialités de la formation professionnelle",
  vocationalSub: "Nous rassemblons le plus grand nombre possible de contrôles, d'EFM et d'EFF pour chaque spécialité. Celles à 0 sont encore en cours de recherche.",
  cmcTitle: "Filières de la CMC Béni Mellal",
  cmcSub: "La Cité des Métiers et des Compétences de Béni Mellal compte 48 filières dans 10 pôles métiers (19 technicien spécialisé, 16 technicien, 9 qualification, 4 formation qualifiante). Voici les filières technicien spécialisé et technicien, avec le nombre de contrôles, d'EFM et d'EFF pour chacune — celles à 0 sont encore en cours de recherche. Cliquez sur une filière pour voir ses examens.",
  howTitle: "Comment les examens sont-ils rassemblés ?",
  howSub: "L'intelligence artificielle aide à la collecte et à la classification, mais la publication reste soumise à l'approbation de l'administration après vérification.",
  step1: "Recherche", step1Text: "L'IA recherche de nouveaux examens dans des sources fiables.",
  step2: "Classification", step2Text: "Chaque examen est classé par établissement, spécialité, année et type.",
  step3: "Vérification", step3Text: "L'administration vérifie la source et les informations avant de publier.",
  step4: "Publication", step4Text: "L'examen approuvé apparaît sur le site avec le lien de sa source.",
  examsTitle: "Rechercher des examens",
  examsSub: "Choisissez d'abord le type — contrôle, EFM ou EFF — puis filtrez par établissement, spécialité et année.",
  typeLabel: "Type d'examen",
  searchPlaceholder: "Exemple : Développement Digital ou EFF 2025…",
  institution: "Établissement",
  specialty: "Spécialité",
  year: "Année",
  module: "Module",
  schoolYear: "Année de formation",
  onlyCorrection: "Uniquement les examens avec correction",
  results: (n: number) => `${n} résultat${n > 1 ? "s" : ""}`,
  resultsIn: "en",
  emptyAllBefore: "Aucun examen ne correspond pour le moment. Cette section se remplit encore — ",
  emptyAllLink: "proposez-nous un examen",
  emptyAllAfter: " et nous le vérifierons avant de l'ajouter.",
  emptyType: (label: string) => `Aucun examen « ${label} » ne correspond à ces choix pour le moment. Essayez un autre établissement, une autre spécialité ou une autre année, ou `,
  emptyTypeLink: "proposez-nous-en un",
  emptyTypeAfter: " et nous le vérifierons avant de l'ajouter.",
  favoritesTitle: "Favoris ★",
  favoritesSub: "Les examens que vous avez enregistrés avec l'étoile, conservés sur cet appareil.",
  favoritesEmptyBefore: "Vous n'avez encore aucun examen en favori. Allez dans",
  favoritesEmptyLink: " Examens",
  favoritesEmptyAfter: " et cliquez sur ☆ à côté d'un examen pour l'enregistrer ici.",
  favoritesSaved: (n: number) => `${n} examen${n > 1 ? "s" : ""} enregistré${n > 1 ? "s" : ""}`,
  submitTitle: "Envoyer un examen",
  submitSub: "Vous avez un lien d'examen ou de correction ? Envoyez-le-nous, il sera vérifié dans l'administration avant publication.",
  submitOk: "Suggestion reçue, merci ! Elle sera vérifiée avant publication.",
  examTitle: "Titre de l'examen",
  examTitlePlaceholder: "Exemple : EFF Développement Digital 2025 V2",
  examLink: "Lien de l'examen",
  specialtyPlaceholder: "Spécialité",
  type: "Type",
  submitButton: "Envoyer la suggestion",
  yourSuggestions: (n: number) => `Vos suggestions en attente de vérification (${n}) :`,
  notificationsTitle: "Notifications — nouveaux examens de votre filière",
  notificationsSub: "Choisissez votre filière et activez les notifications ; ses examens les plus récents apparaîtront ici.",
  chooseSpecialty: "Choisissez la filière…",
  notifySpecialtyLabel: "Filière des notifications",
  enableNotifications: "Activer les notifications",
  notifyChooseFirst: "Choisissez d'abord la filière.",
  notifyBody: (s: string) => `Nous vous informerons des nouveaux examens en ${s}`,
  notifyEnabled: "Notifications activées pour cette filière.",
  notifySaved: "Filière enregistrée. Les notifications du navigateur ne sont pas activées, mais vous verrez les nouveautés ici sur le site.",
  notifyEmpty: "Aucun examen dans cette filière pour le moment — dès qu'un examen sera ajouté, il apparaîtra ici.",
  aiTitle: "Transformer un cours en contrôle",
  aiSub: "Collez le cours ou importez un fichier .txt/.md ; l'intelligence artificielle ne gardera que les points importants et susceptibles de tomber au contrôle, puis préparera un contrôle noté sur 20 avec correction.",
  aiSpecialty: "Filière / Spécialité",
  aiSpecialtyPlaceholder: "Exemple : Développement Digital",
  aiModulePlaceholder: "Exemple : M104 — Développer des sites Web statiques",
  difficulty: "Difficulté",
  easy: "Facile", medium: "Moyen", hard: "Difficile",
  questionCount: "Nombre de questions",
  lesson: "Le cours",
  lessonPlaceholder: "Collez le texte du cours ici…",
  uploadFile: "Importer un fichier .txt / .md",
  chars: "caractères",
  generating: "Création du contrôle…",
  generate: "Créer le contrôle",
  aiFileError: "Le fichier doit être en .txt ou .md. S'il s'agit d'un PDF, copiez son texte et collez-le dans le champ.",
  aiGenericError: "Un problème est survenu. Veuillez réessayer.",
  aiNetworkError: "Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.",
  aiCopyError: "La copie ne fonctionne pas dans ce navigateur. Téléchargez le fichier à la place.",
  aiResultTitle: "Contrôle d'entraînement",
  aiTotal: (n: number) => ` — Total ${n}/20`,
  copy: "Copier", copied: "Copié ✓", downloadTxt: "Télécharger .txt",
  keyPoints: "Points importants du cours",
  questions: "Questions",
  practical: "Pratique", theoretical: "Théorique",
  correction: "Correction",
  showCorrection: "Afficher la correction", hideCorrection: "Masquer la correction",
  txtTitle: "Contrôle — entraînement à partir du cours",
  txtSpecialty: (s: string) => `Filière : ${s}`,
  txtModule: (s: string) => `Module : ${s}`,
  txtDifficulty: (d: string) => `Difficulté : ${d} — Total : /20`,
  txtKeyPoints: "Points importants :",
  txtQuestions: "Questions :",
  txtCorrection: "Correction :",
  checking: "Vérification…",
  adminLoginTitle: "Connexion administrateur",
  adminLoginSub: "Saisissez le mot de passe administrateur pour accéder au tableau de bord.",
  adminNotConfigured: "Configurez d'abord ADMIN_PASSWORD dans les paramètres du serveur (Vercel).",
  password: "Mot de passe",
  login: "Se connecter",
  wrongPassword: "Mot de passe incorrect",
  genericProblem: "Un problème est survenu",
  adminTitle: "Tableau de bord d'administration",
  adminSub: "C'est votre espace, el Mostapha : ajoutez vous-même un EFM, un EFF ou un contrôle, et vérifiez les suggestions avant publication. La publication passe par le backend et s'affiche pour tous les visiteurs.",
  addExam: "Ajouter un examen",
  titleRequired: "Titre *",
  titlePlaceholder: "Exemple : EFM M204 Développement Front-End",
  specialtyAdmin: "Spécialité / Filière",
  trainingYear: "Année de formation",
  examYear: "Année de l'examen",
  session: "Session",
  sessionPlaceholder: "Juin / Janvier",
  variant: "Variante",
  sourceLink: "Lien source / PDF *",
  sourceName: "Nom de la source",
  publishExam: "Publier l'examen",
  publishedMsg: (title: string) => `« ${title} » publié — il apparaîtra immédiatement sur la page des examens pour tous les visiteurs.`,
  pendingReview: (n: number) => `En attente de vérification (${n})`,
  pendingEmpty: "Aucune suggestion en attente pour le moment.",
  openLink: "Ouvrir le lien",
  approvePublish: "Approuver et publier",
  reject: "Rejeter",
  approvedMsg: "Approuvé — l'examen est publié.",
  rejectedMsg: "Rejeté.",
  yourPublished: (n: number) => `Vos publications (${n})`,
  publishedEmpty: "Vous n'avez encore publié aucun examen depuis ici.",
  delete: "Supprimer",
  deletedMsg: "Examen supprimé.",
  backHome: "← Retour à l'accueil",
  logout: "Se déconnecter",
};

const DICTS: Record<Lang, Dict> = { ar, fr };

/* Noms/descriptions d'établissements : la valeur des filtres reste celle des données. */
const INSTITUTION_FR: Record<string, { name: string; desc: string }> = {
  ofppt: { name: "OFPPT / ISTA", desc: "Contrôles, EFM et EFF par spécialité" },
  cmc: { name: "CMC", desc: "Cité des Métiers et des Compétences de Béni Mellal" },
  universite: { name: "Université / Facultés", desc: "Examens des facultés par filière et par année" },
  ensa: { name: "ENSA", desc: "École Nationale des Sciences Appliquées" },
};
export function institutionName(id: string, fallback: string, lang: Lang) {
  return lang === "fr" ? INSTITUTION_FR[id]?.name ?? fallback : fallback;
}
export function institutionDesc(id: string, fallback: string, lang: Lang) {
  return lang === "fr" ? INSTITUTION_FR[id]?.desc ?? fallback : fallback;
}
export function institutionNameByValue(value: string, lang: Lang) {
  if (lang !== "fr") return value;
  if (value === "الجامعة / الكليات") return "Université / Facultés";
  return value;
}
export function cmcLevel(level: string, lang: Lang) {
  if (lang === "ar") {
    if (level === "Technicien Spécialisé") return "تقني متخصص";
    if (level === "Technicien") return "تقني";
  }
  return level;
}
export function sessionLabel(session: string, lang: Lang) {
  if (lang === "fr") {
    if (session === "يونيو") return "Juin";
    if (session === "يناير") return "Janvier";
  }
  return session;
}
export function typeLabel(type: string, t: Dict) {
  if (type === "controle") return t.typeControleOne;
  if (type === "concours") return t.typeConcours;
  if (type === "efm") return "EFM";
  if (type === "eff") return "EFF";
  return type;
}
export function typeTabLabel(id: string, t: Dict) {
  if (id === "all") return t.all;
  if (id === "controle") return t.typeControle;
  return typeLabel(id, t);
}

type LangContextValue = { lang: Lang; setLang: (l: Lang) => void; t: Dict };
const LangContext = createContext<LangContextValue | null>(null);

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside LangProvider");
  return ctx;
}

export default function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ar");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("examini-lang");
      if (saved === "fr" || saved === "ar") setLangState(saved);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = DICTS[lang].dir;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("examini-lang", l); } catch { /* ignore */ }
  }, []);

  const value = useMemo<LangContextValue>(
    () => ({ lang, setLang, t: DICTS[lang] }),
    [lang, setLang]
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

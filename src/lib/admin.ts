/**
 * 🆕 **قارئُ نظرة الإدارة + حقائقُ البنية** (D-901، «تحتاج تطويراً أكثر»).
 *
 * الشقُّ الذي سقط حين أُغلقت لوحةُ `loopz-ops` الخارجية هو **المتابعة**،
 * وقرارُ أحمد «لا نحتاج مكانين للمتابعة والإدارة» — فتسكن هنا.
 * **نداءٌ واحدٌ** (`admin_overview`) يُعيد كلَّ شيءٍ، والحارسُ في جسمه.
 *
 * والحدودُ والخططُ **مصدرُها الوحيد هذا الملفّ** — تغيّرت خطّةٌ؟ يُعدَّل هنا.
 */
/* 🆕 T786 — `cache` الذي يعمل في مسارات الـAPI أيضاً (`requestCache.ts`)؛ خارجها هو `cache` من React نفسُه */
import { revalidatePath } from "next/cache";
import { cache } from "@/lib/requestCache";
import { createClient } from "@/lib/supabase/server";
import type { AdminSubscribers } from "@/core/adminSubscribers";
import type { AdminPulse } from "@/core/adminPulse";
import { deployState, type DeployState } from "@/core/adminInbox";
import type { ScreenRow } from "@/core/screens";
import type { LinkStats } from "@/core/linkStats";

export type AdminOverview = {
  generated_at: string;
  users: {
    total: number; new_24h: number; new_7d: number; new_30d: number;
    active_24h: number; active_7d: number; active_30d: number; never_returned: number;
  };
  suspended: number;
  signups_daily: { d: string; n: number }[];
  logins_hourly: { h: number; n: number }[];
  visit_langs: { lang: string; hits: number }[];
  db: {
    db_bytes: number; storage_bytes: number; storage_objects: number;
    tables: { name: string; bytes: number; rows: number }[];
  };
  errors: {
    count_24h: number; count_7d: number;
    top: { route: string; kind: string; n: number; last_at: string; sample: string }[];
  };
  health: {
    open_policies: number; open_policy_tables: string[];
    cron: { job: string; schedule: string; active: boolean }[];
  };
  queues: { partners_pending: number; verification_pending: number; payouts_pending: number; partners_total: number };
  content: { follows: number; ratings: number; lists: number; posts: number; messages: number; communities: number };
};

/**
 * 🆕 **ملخّصُ الاختبار المغلق** (D-909) — نداءٌ ثانٍ صغيرٌ بجانب
 * `admin_overview` لا توسيعٌ لها: **توسيعُها كان يعني إعادةَ كتابة مئةٍ
 * وثلاثين سطراً حيّةً لتُضاف إليها ستّةَ عشر**، **وخطأُ نسخٍ في نداءٍ
 * يقرؤه الفهرسُ كلَّ فتحة أغلى من رحلةٍ ثانية.**
 */
export type AdminTestersSummary = {
  testers: { total: number; with_account: number; signed_in: number; active_7d: number };
  /** `app_users` = من فتح **التطبيق** لا الموقع — وهو وحدَه دليلُ التثبيت. */
  platforms: { platform: string; users: number; app_users: number }[];
};

/* ٨٤٣ — `cache()`: صندوقُ القرارات و«الاستقرار» وغلافُ الإدارة يقرؤونها في الطلب نفسِه — رحلةٌ واحدة */
export const getAdminOverview = cache(async function getAdminOverview(): Promise<AdminOverview | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_overview");
    if (error || !data) return null;
    return data as AdminOverview;
  } catch {
    return null;
  }
});

export async function getAdminTestersSummary(): Promise<AdminTestersSummary | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_testers_summary");
    if (error || !data) return null;
    return data as AdminTestersSummary;
  } catch {
    return null;
  }
}

/**
 * 🆕 **صفُّ مختبِرٍ** (D-909) — سطرٌ من قائمة الدعوة مضموماً على حسابه
 * إن وُجد. **و`userId = null` هو الجواب**: بريدٌ دُعي ولم يُفتح به حساب.
 */
export type AdminTesterRow = {
  email: string;
  note: string | null;
  invitedAt: string | null;
  userId: string | null;
  username: string | null;
  nickname: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  lastSeenAt: string | null;
  activeDays30: number;
  platforms: string | null;
  onApp: boolean;
  suspendedAt: string | null;
  /** 🆕 D-917 — اليومُ يومُ الرياض (`loopz_today`)، والدقائقُ تقديرٌ: ضربةُ حضورٍ ≈ ٤ دقائق */
  activeToday: boolean;
  appToday: boolean;
  /** أيّامٌ متّصلةٌ تنتهي اليومَ أو أمس */
  streak: number;
  days14: number;
  appDays14: number;
  minutesToday: number;
  minutes7d: number;
};

/** 🆕 D-917 — العدّادُ الأعلى: كم دخل اليوم، وكم يوماً متّصلاً دخل فيه **الجميع**. */
export type AdminTestersDaily = {
  today: string;
  with_account: number;
  active_today: number;
  all_streak: number;
  all_today: boolean;
};

export async function getAdminTestersDaily(): Promise<AdminTestersDaily | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_testers_daily");
    if (error || !data) return null;
    return data as AdminTestersDaily;
  } catch {
    return null;
  }
}

/** 🆕 **مرشَّحُ اختبار** (D-909) — أندرويديٌّ من المتصفّح، بريدُه مقنَّع. */
export type AdminCandidateRow = {
  userId: string;
  username: string | null;
  nickname: string | null;
  avatarUrl: string | null;
  emailMasked: string | null;
  createdAt: string | null;
  seenAt: string | null;
  activeDays30: number;
  watched: number;
};

/**
 * **قائمةُ المختبِرين.** ⚠️ **والفشلُ قائمةٌ فارغةٌ لا شاشةٌ مكسورة**:
 * الصفحةُ تقول «لا أحد» بنفسها — **ودالّةٌ غائبةٌ قبل تشغيل الهجرة
 * تُقرأ هكذا**، فيُشحن الكودُ قبل SQL بلا ضرر.
 */
export async function getAdminTesters(): Promise<AdminTesterRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_testers");
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[]).map((r) => ({
      email: String(r.email),
      note: (r.note as string) ?? null,
      invitedAt: (r.invited_at as string) ?? null,
      userId: (r.user_id as string) ?? null,
      username: (r.username as string) ?? null,
      nickname: (r.nickname as string) ?? null,
      createdAt: (r.created_at as string) ?? null,
      lastSignInAt: (r.last_sign_in_at as string) ?? null,
      lastSeenAt: (r.last_seen_at as string) ?? null,
      activeDays30: Number(r.active_days_30 ?? 0),
      platforms: (r.platforms as string) ?? null,
      onApp: r.on_app === true,
      suspendedAt: (r.suspended_at as string) ?? null,
      activeToday: r.active_today === true,
      appToday: r.app_today === true,
      streak: Number(r.streak ?? 0),
      days14: Number(r.days_14 ?? 0),
      appDays14: Number(r.app_days_14 ?? 0),
      minutesToday: Number(r.minutes_today ?? 0),
      minutes7d: Number(r.minutes_7d ?? 0),
    }));
  } catch {
    return [];
  }
}

/** **مرشَّحو أندرويد** — نافذةُ الأيّام معاملٌ لأنّ «الآن» تضيق وتتّسع. */
export async function getAdminAndroidCandidates(days = 30): Promise<AdminCandidateRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_android_candidates", { p_days: days });
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[]).map((r) => ({
      userId: String(r.user_id),
      username: (r.username as string) ?? null,
      nickname: (r.nickname as string) ?? null,
      avatarUrl: (r.avatar_url as string) ?? null,
      emailMasked: (r.email_masked as string) ?? null,
      createdAt: (r.created_at as string) ?? null,
      seenAt: (r.seen_at as string) ?? null,
      activeDays30: Number(r.active_days_30 ?? 0),
      watched: Number(r.watched ?? 0),
    }));
  } catch {
    return [];
  }
}

/**
 * **كشفُ بريدٍ واحد** — ⚠️ **فعلٌ لا عرض**: القوائمُ مقنَّعةٌ دائماً،
 * **وكلُّ كشفٍ يُكتب في `admin_audit`** بجسم الدالّة. **ودعوةُ مرشَّحٍ
 * إلى Play تحتاج بريدَه كاملاً** — فالبابُ يُفتح بقدر حاجته لا أكثر
 * (D-138 روحاً)، **وتحديثُ الصفحة يُسجَّل من جديد لأنّه كشفٌ من جديد.**
 */
export async function revealUserEmail(userId: string): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_reveal_email", { p_user: userId });
    if (error || typeof data !== "string") return null;
    return data;
  } catch {
    return null;
  }
}

/** بصمةُ النشرة الحيّة — نفسُ ما يُرجعه `/api/build`، بلا رحلةٍ إلى أنفسنا. */
export const LIVE_SHA = process.env.VERCEL_GIT_COMMIT_SHA ?? null;

/**
 * 🆕 ٨٤٣ — **هل وصل آخرُ رفعٍ إلى الموقع؟** مقارنةُ GitHub بين النشرة الحيّة و`main` (عامّةٌ بلا توكن)، والحكمُ في
 * `deployState`. كانت الصفحةُ تقرأ رأسَ `main` بقراءةٍ محفوظةٍ دقيقةً — والمحفوظُ يعيش بعد النشر، فقالت عن النشرة الأحدث
 * إنّها متأخّرة (رآه أحمد ٨ ديسمبر) — قرأت رأسَ `main` القديم بعد أن تغيّرت النشرة. هنا العكس: الرابطُ مفتاحُه النشرةُ نفسُها.
 * تعذّرُ القراءة `unknown` يُكتب «تعذّر التحقّق» — لا أخضرَ يطمئن ولا أحمرَ يُفزع.
 */
export async function getDeployState(): Promise<DeployState> {
  if (!LIVE_SHA) return "unknown";
  try {
    const res = await fetch(`https://api.github.com/repos/mccicc2-art/meshahed/compare/${LIVE_SHA}...main`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "loopz-admin" },
      /* الرابطُ يحمل بصمةَ النشرة الحيّة فيتغيّر بكلِّ نشر: حفظُ دقيقةٍ آمنٌ ويحمي حصّةَ GitHub بلا توكن (٦٠ في الساعة لعنوان Vercel المشترك) */
      next: { revalidate: 60 },
      /* A-28 — مهلةٌ كي لا تتجمّد صفحةُ الإدارة لأجل سطرٍ واحد */
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return "unknown";
    return deployState(await res.json(), Date.now());
  } catch {
    return "unknown";
  }
}

/** الحدودُ التي نقيس عليها. الخطّةُ المجانيّةُ في Supabase توقف لا تفوتر. */
export const LIMITS = {
  /* M-34 (المراقب ١٠ ديسمبر) — المشروعُ على خطّة Pro منذ ٥ ديسمبر، وحدُّ قاعدتها ٨ GB لا ٥٠٠ MB؛ القيمةُ القديمة كانت
     ستُطلق إنذارَ الامتلاء عند ٣٠٠ MB على قاعدةٍ في ٢٢٥ MB. حدّا المخزن والأعضاء لم يُغيَّرا: يُراجَعان من صفحة الخطّة أوّلاً */
  supabaseDbBytes: 8 * 1024 * 1024 * 1024,
  supabaseStorageBytes: 1024 * 1024 * 1024,
  supabaseMau: 50_000,
  /* M-38 (المراقب ١٢ ديسمبر) — صارت ستّاً: قراءةُ أسماء الأشخاص البديلة عامّةٌ بالتصميم (جدولُ كتالوج، الهجرة 329)؛
     بقاءُ القيمة ٥ جعل بطاقةَ السياسات تنبّه على وضعٍ سليم */
  expectedOpenPolicies: 6, // supabase/README.md: user_follows · communities · imdb_ratings · imdb_chart · title_meta · person_aliases (329)
  /* M-01 (المراقب ٢٠ نوفمبر) — وظيفتان: مجتمعاتُ العناوين، وتنظيفُ `runtime_errors` بعد ٩٠ يوماً (A-11، منذ ٢٣ أكتوبر)؛
     القيمةُ القديمة (1) جعلت البطاقةَ تنبّه كلَّ يومٍ على وضعٍ سليم.
     OW-5 (المدقّق ٨ ديسمبر) — صارت ثلاثاً: تنظيفُ زيارات الملفّات بعد ١٨٠ يوماً (هجرة ow5_profile_views_retention، ٩ ديسمبر)؛
     بقاءُ القيمة ٢ كان سيُظهر «مهمّة دوريّة لا تعمل» على وضعٍ سليم */
  expectedActiveCron: 3,   // loopz-title-communities (D-140) · loopz-runtime-errors-retention (A-11) · loopz-profile-views-retention (OW-5)
} as const;

export type Provider = {
  name: string;
  plan: string;
  paid: boolean;
  what: string;
  risk: string;
  dashboard: string;
};

/** منقولةٌ من 18_Project_Context.md. */
export const PROVIDERS: Provider[] = [
  {
    name: "Vercel", plan: "Pro — مدفوع", paid: true,
    what: "الاستضافة والنشر. كلُّ التزامٍ موسومٍ بـ[deploy] يبني.",
    risk: "دمجُ PR بلا وسمٍ لا يَنشُر — يبقى الإنتاجُ متأخّراً بصمت (وقع في ٣ سبتمبر). والتجاوزُ فاتورةٌ لا توقّف.",
    dashboard: "https://vercel.com/mccicc2-arts-projects/meshahed",
  },
  {
    name: "Supabase", plan: "Free — مجاني", paid: false,
    what: "القاعدة والمصادقة والمخزن وpg_cron.",
    risk: "السقفُ الحقيقي: ٥٠٠MB قاعدة · ١GB مخزن · ٥GB خروج/شهر — والتجاوزُ يوقف لا يفوتر. والمشروعُ يُوقَف بعد ٧ أيام خمول.",
    dashboard: "https://supabase.com/dashboard/project/uvgmvrdrxzpudoldjxaa",
  },
  {
    name: "TMDB", plan: "مفتاح مجاني — غير تجاري", paid: false,
    what: "الكتالوج كلُّه: الأعمال والصور.",
    risk: "الرخصةُ التجاريّةُ شرطٌ عند تحقيق دخل — وفنُّ الأعمال (D-131) مبنيٌّ على صورهم. وJustWatch يجب أن يُعرض مع الأسعار (D-150).",
    dashboard: "https://www.themoviedb.org/settings/api",
  },
  {
    name: "Google OAuth", plan: "مجاني — In production", paid: false,
    /* ٢٧٤ — لم تعد الوحيدة: Apple على الآيفون (D-1350) وX لتوثيق الملفّ لا للدخول (D-839) */
    what: "الدخولُ على أندرويد والويب — ومعها Apple على الآيفون، وX لتوثيق الملفّ.",
    risk: "أخطرُ نقطةٍ مفردة: لو تعطّلت لا أحدَ يدخل خارج الآيفون. لا شعارَ مرفوعاً عمداً — رفعُه يفرض تحقّقَ علامة.",
    dashboard: "https://console.cloud.google.com/apis/credentials?project=utility-league-504219-j4",
  },
  {
    name: "GoDaddy", plan: "نطاق مدفوع — loopztv.com", paid: true,
    what: "النطاقُ وسجلّاتُه.",
    risk: "انتهاءُ التجديد يُسقط الموقعَ كلَّه بلا إنذارٍ من Vercel. ⚠️ تاريخُ التجديد غيرُ موثّقٍ في ملفّات المشروع.",
    dashboard: "https://dcc.godaddy.com/control/portfolio",
  },
  {
    name: "GitHub", plan: "Free — مستودع عام", paid: false,
    what: "الشيفرة، ومصدرُ بناء Vercel.",
    risk: "لا يهدّد الاستقرار. تطبيقُ Vercel مأذونٌ لهذا المستودع وحدَه.",
    dashboard: "https://github.com/mccicc2-art/meshahed",
  },
];

/**
 * 🆕 **سجلُّ الإدارة يُقرأ** (D-923، الهجرة ١٨٣) — `admin_audit` (١٧٢) تمتلئ
 * منذ أسابيع وبصفرِ سياساتٍ على الجدول **لم يكن لها بابٌ في الواجهة**.
 *
 * 🔑 **وصار للسؤال صاحبان**: منذ ٥ سبتمبر في اللوحة مديران — **«من فعل ماذا
 * ومتى» سؤالُ فريقٍ لا سؤالُ مالكٍ وحيد.** والأسماءُ تُضَمّ في القاعدة لا
 * هنا: صفٌّ فيه `uuid` وحدَه يفرض رحلةً ثانيةً لكلِّ سطر.
 */
export type AdminAuditRow = {
  at: string;
  actor: string | null;
  actorName: string | null;
  action: string;
  target: string | null;
  targetName: string | null;
  detail: Record<string, unknown> | null;
};

export async function getAdminAudit(limit = 12): Promise<AdminAuditRow[]> {
  try {
    const supabase = await createClient();
    /* 🔴 **`admin_audit_log` لا `admin_audit_recent`** (D-926): القارئُ كان
       موجوداً منذ الهجرة ١٧٢ بالتوقيع نفسِه، **وبُنيت له نسخةٌ ثانيةٌ في D-923
       لأنّ البحثَ جرى في الشيفرة ولم يجرِ في `pg_proc`** — ونسخةٌ ثانيةٌ من
       شيءٍ واحدٍ عيبٌ لا خيار (القاعدة ٣). **وقدرةٌ في القاعدة بلا قارئٍ في
       الشيفرة تبدو غائبةً لمن يفتّش بـgrep وحدَه.** */
    const { data, error } = await supabase.rpc("admin_audit_log", { lim: limit });
    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map((r) => ({
      at: String(r.at),
      actor: (r.actor as string) ?? null,
      actorName: (r.actor_name as string) ?? null,
      action: String(r.action),
      target: (r.target as string) ?? null,
      targetName: (r.target_name as string) ?? null,
      detail: (r.detail as Record<string, unknown>) ?? null,
    }));
  } catch {
    return [];
  }
}

/**
 * الاسمُ العربيُّ لفعلِ الإدارة — **مكانٌ واحدٌ لا خريطةٌ في كلِّ صفحة.**
 *
 * 🔴 🆕 **والمفاتيحُ جُردت من `pg_proc` لا من الذاكرة** (D-962، مراجعةُ ١٤
 * سبتمبر): كانت `suspend` و`unsuspend` **والقاعدةُ تكتب `suspend_user`
 * و`unsuspend_user`**، و`decide_payout` و`report_keep`/`report_remove`
 * **غائبةً أصلاً** — **خمسةٌ من تسعةِ أفعالٍ حقيقيّةٍ تُطبع خاماً
 * بالإنجليزيّة في لوحةٍ عربيّةٍ صرفة.** ولم يظهر العطلُ لأنّ الجدولَ فيه
 * سبعةُ صفوفٍ ثلاثتُها من المغطّى — **وأوّلُ إيقافٍ حقيقيٍّ كان سيكشفه.**
 *
 * 🔑 **والدرسُ درسُ D-926 نفسُه مقلوباً**: هناك بُنيت قدرةٌ في القاعدة بلا
 * قارئٍ في الشيفرة، **وهنا كُتب قارئٌ في الشيفرة لاسمٍ لا تكتبه القاعدة** —
 * **والطرفان لا يلتقيان إلا بجردٍ يسأل `pg_proc` كما يسأل `src/`.**
 *
 * ⚖️ **فمن يضيف فعلاً إداريّاً جديداً يضيف سطرَه هنا في الالتزام نفسِه** —
 * وإلا قرأه خَلَفُه بالإنجليزيّة ولم يعرف لماذا.
 */
export const AUDIT_AR: Record<string, string> = {
  grant_admin: "منح صلاحية إدارة",
  revoke_admin: "سحب صلاحية إدارة",
  suspend_user: "إيقاف حساب",
  unsuspend_user: "فكّ إيقاف",
  reveal_email: "كشف بريد",
  tester_add: "إضافة مختبِر",
  tester_remove: "حذف مختبِر",
  tester_invited: "تعليم الدعوة",
  decide_payout: "قرار تحويل",
  report_keep: "إبقاء محتوى مُبلَّغ",
  report_remove: "إخفاء محتوى مُبلَّغ",
  /* 🆕 D-962 §١–§٣ — أفعالٌ كانت تقع **بلا أثرٍ في السجلّ** حتّى الهجرة ١٨٩ */
  decide_verification: "قرار توثيق",
  decide_partner: "قرار شراكة",
  set_provider_link: "تعديل رابط منصّة",
  set_official_title_name: "اسمٌ عربيٌّ رسميٌّ لعمل",
  /* 🆕 المهمّة ٤٠١ — «امنح Loopz+» (الهجرة ٢٤٨) */
  grant_plus: "منح Loopz+",
  /* 🆕 الهجرة ٢٧٤ — أفعالٌ كانت تقع بلا أثر */
  feedback_done: "إغلاق ملاحظة",
  persona_pause: "إيقاف أو تشغيل نشر الشخصيات",
  persona_review: "تعديل تقييم شخصيّة",
  title_genres: "تصنيف أنواع عمل",
};

/**
 * 🆕 **من يملك مفتاحَ اللوحة** (D-963، البند (د) من مراجعة ١٤ سبتمبر).
 *
 * 🔴 **العلّة**: حارسُ اللوحة `am_admin()` = `is_admin` **أو** `is_system` —
 * **وفي الإنتاج ثلاثُ هويّاتٍ يفتح لها البابُ واللوحةُ تسمّي اثنتين.**
 * والصفُّ الثالث (`loopz`) **ليس غائباً بل يجلس في رأس `/admin/users` بلا
 * شارة**: الترتيبُ `created_at desc` و`created_at` فارغةٌ فتتصدّر —
 * **فأوّلُ صفٍّ في الصفحة صاحبُ صلاحيّةٍ كاملةٍ يُقرأ مستخدماً عاديّاً.**
 *
 * 🔑 **و`canSignIn` لا «له صفٌّ في `auth.users`»**: القيدُ `profiles_id_fkey`
 * يفرض الصفَّ لكلِّ ملفّ، **فوجودُه لا يقول شيئاً** — **والسؤالُ: هل يملك
 * اعتماداً يدخل به؟** (كلمةُ مرورٍ أو هويّةُ مزوّدٍ واحدةٌ فأكثر).
 * ⚠️ **وهذا تصحيحُ قياسٍ في المراجعة نفسِها**: قيل أوّلاً «بلا صفٍّ في
 * `auth.users`» والمِجَسُّ كان البريدَ — **وسببٌ خاطئٌ لحكمٍ صحيحٍ يسقط يومَ
 * يتغيّر الواقع** (درسُ D-928).
 */
export type AdminKeyholder = {
  id: string;
  username: string | null;
  nickname: string | null;
  isAdmin: boolean;
  isSystem: boolean;
  canSignIn: boolean;
  identities: number;
  lastSignInAt: string | null;
  suspendedAt: string | null;
};

export async function getAdminKeyholders(): Promise<AdminKeyholder[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_keyholders");
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      username: (r.username as string) ?? null,
      nickname: (r.nickname as string) ?? null,
      isAdmin: r.is_admin === true,
      isSystem: r.is_system === true,
      canSignIn: r.can_sign_in === true,
      identities: Number(r.identities ?? 0),
      lastSignInAt: (r.last_sign_in_at as string) ?? null,
      suspendedAt: (r.suspended_at as string) ?? null,
    }));
  } catch {
    return [];
  }
}

/**
 * 🆕 **رسائلُ القاعدة تُترجَم مرّةً واحدةً للوحة كلِّها** (D-963، البند (ز)).
 *
 * 🔴 **ما كان**: `/admin/users` و`/admin/payouts` تملكان خريطةً عربيّةً
 * **و`/admin/reports` و`/admin/verify` و`/admin/partners` و`/admin/links`
 * تطبع `sp.err` كما جاء من PostgREST** — إنجليزيّاً في لوحةٍ نصُّ تعليقها
 * «عربيّةٌ ثابتةٌ بلا i18n»، **ونقضاً لـD-855: «حاول مجدداً» تكذب، والخامُ
 * لا يُقرأ أصلاً.**
 *
 * 🔑 **والمفاتيحُ مجرودةٌ من `pg_proc` لا من الذاكرة** — كلُّ `raise
 * exception` في دوالِّ الإدارة الاثنتَي عشرة. **وخريطةٌ تُكتب من الذاكرة
 * هي بعينها عطلُ `AUDIT_AR` في D-962.**
 *
 * ⚠️ **والمطابقةُ بالاحتواء والترتيبُ يحكم**: الرسالةُ تصل ملفوفةً في نصِّ
 * PostgREST، **فالأخصُّ أوّلاً** (`cannot_suspend_admin` قبل `not_admin`).
 * **ولا يُضاف مفتاحٌ عامٌّ قصيرٌ في الرأس** — يبتلع ما بعده.
 */
export const ADMIN_ERRORS: [string, string][] = [
  /* 🆕 الأسماءُ العربيّةُ الرسميّة (الهجرة ٢٨٧) */
  ["bad title", "الاسمُ يجب أن يكون عربيّاً (حرفٌ عربيٌّ واحدٌ على الأقلّ) ولا يتجاوز ٣٠٠ حرف."],
  ["bad source", "اكتب اسمَ المنصّة التي أُخذ منها الاسم."],
  ["arabic_work", "هذا عملٌ عربيُّ الأصل — يُعرض باسمه الأصليّ دائماً، فلا اسمَ رسميَّ له هنا."],
  ["cannot_suspend_admin", "لا يُوقَف حسابُ مديرٍ من هنا."],
  ["cannot_suspend_self", "لا توقف حسابك بنفسك."],
  ["cannot_change_self", "لا تغيّر صلاحيةَ نفسك — لا أحدَ يفتح البابَ بعدها."],
  ["already_suspended", "الحساب موقوف أصلاً."],
  ["not_suspended", "الحساب ليس موقوفاً."],
  /* 🆕 المهمّة ٤٠١ — «امنح Loopz+» (`admin_grant_plus`، الهجرة ٢٤٨) */
  ["until_in_past", "اختر يوماً بعد اليوم."],
  ["already_plus", "العضو مشترك أصلاً — امنحه من صفحته بيومٍ تختاره. لم يُرسل شيء."],
  ["feedback_closed", "الملاحظة أُغلقت من قبل أو ليست مشكلة — لم يُرسل شيء."],
  ["until_too_far", "المنحةُ من هنا سنتان على الأكثر."],
  ["system_account", "حسابُ النظام لا يُمنح."],
  ["user_suspended", "الحساب موقوف — فكّ إيقافه أولاً."],
  ["bad_day", "تاريخ غير صالح."],
  ["already_paid", "الطلب صُرف — لا يُنقَض."],
  ["approve_first", "وافِق أولاً ثم سجّل الصرف."],
  ["not_pending", "الطلب لم يعد معلّقاً."],
  ["reason_required", "السبب مطلوب."],
  ["no_such_user", "لا حساب بهذا المعرّف."],
  ["bad_decision", "قرار غير معروف."],
  ["bad decision", "قرار غير معروف."],
  ["bad_kind", "نوعُ بلاغٍ غير معروف."],
  ["bad_email", "بريد غير صالح."],
  ["bad_user", "معرّف حساب غير صالح."],
  ["bad_ref", "مرجعُ البلاغ غير صالح."],
  ["bad status", "حالةُ رابطٍ غير معروفة."],
  ["could not allocate a partner code", "تعذّر توليدُ كود شريك — أعد المحاولة."],
  ["not_found", "الطلب غير موجود."],
  ["not found", "الطلب غير موجود."],
  ["not_admin", "لا صلاحية."],
  ["admin only", "لا صلاحية."],
  ["forbidden", "لا صلاحية."],
  /* 🆕 غرفة القيادة — قرارُ أحمد «٣أ»: القرارُ لأحمد وخالد وحدهما */
  ["not_approver", "القرارُ هنا لأحمد وخالد وحدهما."],
  ["command_unavailable", "سجلُّ الوكلاء غير متاحٍ الآن — أعد المحاولة بعد قليل."],
  ["unknown item", "البندُ غير موجودٍ في السجلّ."],
  /* 🆕 مهمّة ٦٦٢ — بطاقاتُ القرار: بندٌ يُقرَّر مرّةً، وعلى الكلام الذي قُرئ */
  ["already decided", "قُرِّر في هذا البند من قبل — أعد تحميل الصفحة."],
  ["card changed", "أُعيدت كتابةُ هذا البند منذ فتحت الصفحة — أعد التحميل واقرأه ثمّ اختر."],
  ["choose an option", "اختر أحدَ خيارات البند."],
  ["unknown option", "الخيارُ غير موجودٍ في هذا البند — أعد تحميل الصفحة."],
  ["unknown agent", "الوكيلُ غير موجودٍ في السجلّ."],
  ["not in queue", "تغيّر الطابورُ منذ فتحت الصفحة — أعد التحميل ثمّ وافق."],
  /* 🆕 ٨٤٣ — صندوقُ القرارات: توجيهُ المالك في مشكلةٍ حيّة، وإغلاقُ قرارٍ مسجَّل */
  ["problem_gone", "لم تعد هذه المشكلة ظاهرة — أعد تحميل الصفحة."],
  ["not settleable", "هذا البند لم يعد قراراً مسجَّلاً بلا بناء — أعد تحميل الصفحة."],
  ["Could not find the function", "تسجيل التوجيه لم يُفعَّل بعد في سجلّ الوكلاء."],
];

/** **والخامُ يُعرض حين لا يُعرف** — **رسالةٌ مبهمةٌ أسوأُ من رسالةٍ إنجليزيّة** (D-855). */
export function adminErrorAr(raw: string | undefined): string | null {
  if (!raw) return null;
  return ADMIN_ERRORS.find(([k]) => raw.includes(k))?.[1] ?? raw;
}

/** نصوصُ النجاح — `1` هي الحالةُ العامّة في صفحات القرار. */
export const ADMIN_OK: Record<string, string> = {
  "1": "حُفظ القرار",
  suspended: "أُوقف الحساب",
  restored: "فُكّ الإيقاف",
  admin: "حُدّثت صلاحيةُ الإدارة",
  keep: "أُبقي المحتوى وأُغلق الصفّ",
  remove: "أُخفي المحتوى وأُغلق الصفّ",
  decided: "سُجّل قرارك — يُنفَّذ في محادثةٍ تقرأ الموافقات",
  release: "سُجّلت موافقتك على الرفع",
  control: "سُجّل طلبُ التحكّم — الإيقافُ فوريّ، والباقي في تشغيل المجلس التالي",
  /* 🆕 ٨٤٣ — لا وعدَ بأكثر ممّا يحدث: الزرُّ يسجّل، والمنفّذُ يبدأ في دورته، والرفعُ بكلمةٍ منه */
  raised: "سُجّل توجيهك — يبدأ المنفّذ خلال نحو ساعتين نهاراً، والرفع يبقى بكلمة «ارفع» منك",
  deferred: "أُجِّل — تجده تحت «ما وجّهت به»",
  closed: "أُغلق — لن يُعرض عليك ثلاثين يوماً",
  settled: "أُغلق القرار المسجَّل",
};

/**
 * 🆕 **أرقامُ الشريط** (D-923) — أربعةُ طوابيرَ وواجبُ اليوم في نداءٍ واحدٍ خفيف.
 *
 * ⚖️ **ولماذا دالّةٌ ثانيةٌ لا `admin_overview`؟** لأنّ الشريطَ يُرسم في
 * **كلِّ** صفحةِ إدارة، و`admin_overview` تقيس أحجامَ الجداول وتجمع أخطاءَ
 * ثلاثين يوماً — **ثمنُ لوحةِ قيادةٍ كاملةٍ لأربعة أرقام.** (وهي حجّةُ
 * `admin_testers_summary` نفسُها في D-909.)
 */
export type AdminNavCounts = {
  partners: number;
  verify: number;
  payouts: number;
  suspended: number;
  /** 🆕 D-927 — بلاغاتٌ منتظرةٌ **ومحتوًى مخفيٌّ بقرارِ آلة**: كلاهما ينتظر حكماً */
  reports: number;
  /** من له حسابٌ ولم يدخل اليومَ (يومُ الرياض) — **الرقمُ الذي يُراسَل صاحبُه** */
  testers_missing: number;
  /** 🆕 الهجرة ٢٧٤ — ملاحظاتٌ لم تُغلق (قاعدةٌ أقدمُ لا ترسله ⇒ بلا شارة) */
  feedback?: number;
};

/**
 * 🆕 **فعلٌ غيّر شيئاً في الإدارة** (المهمّة ٨٢٩ — مراجعةٌ خارجيّة). سطورُ الأقسام وشاراتُ التبويبات يقرؤها الغلاف، وNext لا
 * يعيد رسمَ غلافٍ مشتركٍ بعد `redirect` ما لم يُبطَل: فيبقى السطرُ يقول «3 بانتظار قرارك» فوق قائمةٍ صارت اثنين، وتبقى
 * نسخةُ القسم المحفوظةُ في المتصفّح (`staleTimes` ثلاثُ دقائق) هي ما قبل القرار. يُستدعى قبل `redirect` النجاح في كلِّ فعل.
 */
export function adminChanged() {
  revalidatePath("/admin", "layout");
}

/* ٦٠١ — `cache()`: الغلافُ يقرؤها لسطور الأقسام وشاراتها، وصفحاتُ الإدارة تقرؤها لعدّاداتها — طلبٌ واحدٌ ورحلةٌ واحدة */
export const getAdminNavCounts = cache(async function getAdminNavCounts(): Promise<AdminNavCounts | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_nav_counts");
    if (error || !data) return null;
    return data as AdminNavCounts;
  } catch {
    return null;
  }
});

/**
 * 🆕 **الأداءُ والحمايةُ تُقاس لا تُوصف** (D-924، الهجرة ١٨٤، طلبُ أحمد:
 * «أحتاج أعرف فيها حالة الأداء والسرعة والتأخير، وحالة الأمان وحفظ البيانات
 * وأنواع البيانات التي نجمعها ومستوى الحماية والثغرات والتوصيات»).
 *
 * 🔑 **كلُّ رقمٍ من مصدرٍ حيّ**: `pg_stat_statements` للزمن، `pg_policies`
 * و`pg_proc` للحماية، `pg_class` للنموّ. **والتصنيفُ وحدَه مكتوبٌ هنا**
 * (`DATA_MAP`) لأنّه حكمٌ لا قياس — **والقاعدة تقول كم وكم عمرُه، والشيفرةُ
 * تقول ما هو ولماذا نحتفظ به.**
 */
export type AdminHealth = {
  at: string;
  perf: {
    since: string;
    calls: number;
    total_s: number;
    avg_ms: number;
    cache_hit: number;
    db_bytes: number;
    unused_indexes: number;
    top: { name: string; calls: number; mean_ms: number; pct: number }[];
  };
  sec: {
    tables: number;
    rls_off: number;
    policies: number;
    open_policies: number;
    /** سياساتٌ تُعيد تقييم `auth.uid()` لكلِّ صفّ — رقمُ مستشار Supabase نفسُه */
    initplan: number;
    definer: number;
    definer_anon: number;
    mutable_path: number;
    providers: { provider: string; n: number }[];
    buckets: { id: string; public: boolean; objects: number }[];
  };
  data: Record<string, { rows: number; oldest: string | null }>;
};

export const getAdminHealth = cache(async function getAdminHealth(): Promise<AdminHealth | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_health");
    if (error || !data) return null;
    return data as AdminHealth;
  } catch {
    return null;
  }
});

/**
 * **ما نجمعه ولماذا** — التصنيفُ حكمٌ فيسكن الشيفرة، والعددُ والعمرُ من
 * القاعدة. **والعمودُ الأهمّ «يُحذف؟»**: جدولٌ بلا سياسةِ حذفٍ ينمو إلى الأبد،
 * **وبياناتٌ لا تنتهي صلاحيّتُها هي بياناتٌ تُسرَّب يوماً ما.**
 */
export type DataKind = "identity" | "financial" | "credential" | "private" | "behaviour" | "technical";

export const DATA_MAP: {
  table: string;
  what: string;
  kind: DataKind;
  keep: string;
  /** `false` = ينمو بلا حدّ: لا وظيفةَ حذفٍ دوريّ تمسّه اليوم */
  pruned: boolean;
  /** 🆕 ٢٧٤ — الاحتفاظُ مقرَّرٌ لا منسيّ (سجلٌّ، دفترٌ ماليّ، بياناتٌ يقرّر صاحبُها محوَها): لا يُعدّ في بند «ينمو بلا حدّ» */
  decided?: boolean;
}[] = [
  { table: "partner_details", what: "IBAN وهاتفُ الشريك", kind: "financial",
    keep: "ما دام الشريك", pruned: false, decided: true },
  { table: "payout_requests", what: "لقطةُ IBAN مع كلِّ طلبِ تحويل", kind: "financial",
    keep: "بلا حدّ (دفترُ صرف)", pruned: false, decided: true },
  /* ٢٧٤ — أحمد ٢٧ نوفمبر: «بيانات المختبرين تبقى حتى ينزل تطبيق أندرويد» */
  { table: "play_testers", what: "بريدُ المختبِر (مُدخَلُ أحمد لا قراءةُ القاعدة)", kind: "identity",
    keep: "حتى يُنشر تطبيقُ أندرويد (قرارُ أحمد)", pruned: false, decided: true },
  { table: "user_devices", what: "صنفُ المنصّة فقط — لا وكيلَ متصفّحٍ كاملاً (D-666)", kind: "technical",
    keep: "بلا حدّ", pruned: false },
  { table: "user_active_days", what: "يومُ نشاطٍ وعدّادُ نبضات", kind: "behaviour",
    keep: "بلا حدّ", pruned: false },
  { table: "profile_views", what: "من زار ملفَّ من", kind: "behaviour",
    keep: "بلا حدّ", pruned: false },
  /* 🆕 ٨٥٠ — يومٌ وشاشةٌ ومنصّةٌ وعدد: لا شيءَ عن أحد، فلا يُحذف (حجمُه ~٤٥ صفّاً في اليوم) */
  { table: "screen_opens", what: "عددُ فتح كلِّ شاشةٍ في اليوم لكلِّ منصّة — بلا هويّةٍ ولا جهاز", kind: "technical",
    keep: "بلا حدّ", pruned: false, decided: true },
  { table: "admin_audit", what: "فعلُ مديرٍ وهدفُه", kind: "technical",
    keep: "بلا حدّ (مقصود: سجلٌّ يُحذف ليس سجلّاً)", pruned: false, decided: true },
  /* A-11 — الهجرة ٢٢٣: وظيفةٌ ليليّةٌ تحذف ما فوق تسعين يوماً (أحمد ٢٣ أكتوبر) */
  { table: "runtime_errors", what: "خطأُ خادمٍ ومسارُه — بلا هويّةٍ ولا IP", kind: "technical",
    keep: "٩٠ يوماً", pruned: true },
  /* 🆕 المهمّة ٩٨٠ (الهجرة ٣٣٣) — الجدولُ الوحيدُ الذي يحمل الحسابَ مع عطل: لغرضٍ واحد، أن نعرف صاحبَ فشل الربط ونبلغه (أحمد ١٢ ديسمبر).
     الحذفُ داخل دالّة الكتابة نفسِها لا في pg_cron؛ و«نعمل على حلّها» تبقى حتى تُغلق — وعدٌ للعضو بأن يُبلَغ */
  { table: "link_failures", what: "فشلُ ربطٍ أو مزامنة: الحسابُ والمنصّةُ والمرحلةُ والسببُ وطرازُ الجهاز وما أُرسل له", kind: "behaviour",
    keep: "٣٠ يوماً بلا محاولة — إلّا «نعمل على حلّها» حتى تُغلق", pruned: true },
  /* 🆕 الهجرة ٢٧٤ — ما كان يُجمع ولا يُعرض هنا (مراجعةُ ٢٧ نوفمبر): الدفعُ والاعتماداتُ والخاصُّ والاستيراد.
     «decided» لما احتفاظُه مقصود؛ وما سواه يدخل بندَ «ينمو بلا حدّ» حتى يُقرَّر له حذف. */
  { table: "subscriptions", what: "اشتراكُ المتجر أو المنحة: الخطّة والمتجر والفترة", kind: "financial",
    keep: "بلا حدّ (دفترُ فوترة)", pruned: false, decided: true },
  { table: "billing_events", what: "معرّفُ حدثِ RevenueCat ونوعُه — لا مبلغَ ولا بطاقة", kind: "financial",
    keep: "بلا حدّ (يمنع معالجةَ الحدث مرّتين)", pruned: false, decided: true },
  { table: "partner_commissions", what: "عمولةُ الشريك عن كلِّ دفعة، وما استُرجع", kind: "financial",
    keep: "بلا حدّ (دفترٌ لا يُعدَّل)", pruned: false, decided: true },
  { table: "apple_tokens", what: "رمزُ تجديد Apple لكلِّ من دخل بها", kind: "credential",
    keep: "بلا حدّ", pruned: false },
  { table: "device_tokens", what: "رمزُ الإشعارات لكلِّ جهاز ولغتُه", kind: "credential",
    keep: "بلا حدّ — رمزٌ ميّتٌ يبقى حتى يُرفض", pruned: false },
  { table: "widget_tokens", what: "بصمةُ رمز الويدجت (لا الرمزُ نفسُه)", kind: "credential",
    keep: "بلا حدّ", pruned: false },
  { table: "device_links", what: "بصماتُ روابط Kodi وStremio وNuvio والخوادم المنزليّة", kind: "credential",
    keep: "بلا حدّ — الموقوفُ يبقى", pruned: false },
  { table: "platform_links", what: "ربطُ نتفليكس وOSN+ وشاهد: اسمُ الملفّ وتواريخُ المزامنة", kind: "private",
    keep: "بلا حدّ — الموقوفُ يبقى", pruned: false },
  { table: "import_runs", what: "عدّادُ كلِّ استيرادِ سجلّ مشاهدة", kind: "behaviour",
    keep: "بلا حدّ", pruned: false },
  { table: "direct_messages", what: "الرسائلُ الخاصّة والجماعيّة (وصورُها في الدلو الخاصّ dm-media)", kind: "private",
    keep: "بلا حدّ — المحذوفُ يُعلَّم ولا يُمحى", pruned: false },
  { table: "verification_requests", what: "روابطُ طالب التوثيق وسببُه وقرارُ المدير", kind: "identity",
    keep: "بلا حدّ", pruned: false },
  { table: "feedback", what: "نصُّ الملاحظة والجهازُ والإصدار", kind: "behaviour",
    keep: "بلا حدّ", pruned: false },
  { table: "referral_events", what: "من دعا من ومتى", kind: "behaviour",
    keep: "بلا حدّ", pruned: false },
  { table: "session_mints", what: "متى سُلّمت جلسةُ التطبيق للويب ومن أيِّ باب", kind: "technical",
    keep: "بلا حدّ", pruned: false },
];

export const KIND_AR: Record<DataKind, string> = {
  identity: "هويّة",
  financial: "ماليّ",
  credential: "اعتماد",
  private: "خاصّ",
  behaviour: "سلوك",
  technical: "تقنيّ",
};

/**
 * **الثغراتُ تُشتَقّ من الأرقام لا تُكتب قائمةً** — فتختفي وحدَها متى عولجت.
 * **قائمةُ توصياتٍ ثابتةٌ في الشيفرة تكذب بعد أوّل إصلاح**، وهذه لا تستطيع.
 */
export type Finding = {
  id: string;
  sev: "high" | "med" | "low";
  title: string;
  why: string;
  fix: string;
};

const DECIDED_PROVIDERS = ["google", "apple", "x"];

export function findingsOf(h: AdminHealth): Finding[] {
  const f: Finding[] = [];
  const hot = h.perf.top?.[0];
  if (hot && hot.pct >= 20 && hot.name !== "sql")
    f.push({
      id: "hot-fn", sev: "high",
      title: `${hot.name} تأكل ${hot.pct}٪ من زمن القاعدة`,
      why: `${hot.calls.toLocaleString("en-US")} نداءً بمتوسّط ${hot.mean_ms} م.ث. شارةٌ في الترويسة تُحسب في كلِّ رسمةِ صفحة — وNext يرسم مسبقاً عند كلِّ تحويم.`,
      fix: "عدُّ الجديد بسؤالٍ مباشرٍ بدل تشغيل دالّة الإشارات كاملةً ثمّ عدِّها، أو تخزينُ الرقم في الملفّ ويُبطَل عند الحدث.",
    });
  if (h.sec.initplan > 0)
    f.push({
      id: "initplan", sev: "high",
      title: `${h.sec.initplan} سياسةً تُعيد تقييم auth.uid() لكلِّ صفّ`,
      why: "الدالّةُ تُنادى مرّةً لكلِّ صفٍّ بدل مرّةٍ للاستعلام — الأثرُ يكبر مع كلِّ صفٍّ يُقرأ، وهو أوسعُ مكسبٍ منهجيٍّ متاح.",
      /* ٢٧٤ — بلا قوسين في طرفي السطر: كان RTL يقلب «(select auth.uid())» فيُقرأ مبعثراً */
      fix: "تغليفُ auth.uid() بـselect داخل كلِّ سياسة — تغييرٌ آليٌّ في security*.sql وحدَها، بلا مساسِ منطق.",
    });
  /* ٢٧٤ — المحفوظُ بقرارٍ مكتوبٍ ليس «ينمو بلا حدّ»: كان السجلُّ والدفترُ الماليُّ يُعدّان ثغرة */
  const noPrune = DATA_MAP.filter((d) => !d.pruned && !d.decided && (h.data?.[d.table]?.rows ?? 0) > 0);
  if (noPrune.length > 0)
    f.push({
      id: "retention", sev: "med",
      title: `لا وظيفةَ حذفٍ دوريّ — ${noPrune.length} جداولَ تنمو بلا حدّ`,
      why: "runtime_errors وحدَها تُحذف دوريّاً (الهجرة ٢٢٣، فوق ٩٠ يوماً)؛ والباقي ينمو بلا حدّ، والاحتفاظُ بلا سببٍ التزامٌ لا أصل.",
      fix: `وظيفةٌ ليليّةٌ كوظيفة ٢٢٣ (أوّلُها profile_views فوق ١٨٠ يوماً) — والجداول: ${noPrune.map((d) => d.table).join(" · ")}.`,
    });
  /* ٢٧٤ — الأبوابُ المقرّرة: Google، وApple على الآيفون (D-1350)، وX لتوثيق الملفّ (D-839). البندُ يبقى لبابٍ رابعٍ لم يُقرَّر */
  const extra = (h.sec.providers ?? []).filter((p) => !DECIDED_PROVIDERS.includes(p.provider));
  if (extra.length > 0)
    f.push({
      id: "providers", sev: "med",
      title: `بابُ دخولٍ ثانٍ مفعَّل: ${extra.map((p) => `${p.provider} (${p.n})`).join(" · ")}`,
      why: "الأبوابُ المقرّرة Google وApple وX وحدها — وبابٌ لا تذكره الوثيقةُ بابٌ لا يراجعه أحد.",
      fix: "إمّا يُعطَّل، أو يُوثَّق في 18/07 و/privacy وإقرارِ Play — والقرارُ لأحمد.",
    });
  if (h.sec.definer_anon > 0)
    f.push({
      id: "definer-anon", sev: "med",
      title: `${h.sec.definer_anon} دالّةَ definer ينفّذها anon`,
      why: "الحكمُ في جسم الدالّة (am_admin/auth.uid) وهو صحيح — لكنّ المنحَ أوسعُ من الحاجة، فالدفاعُ طبقةٌ واحدةٌ لا طبقتان.",
      fix: "سحبُ execute عن anon من كلِّ دالّةٍ لا يحتاجها زائر — دفعةً واحدةً بجردٍ مولَّد.",
    });
  if (h.sec.mutable_path > 0)
    f.push({
      id: "search-path", sev: "low",
      title: `${h.sec.mutable_path} دوالّ بمسارِ بحثٍ متغيّر`,
      why: "دالّةٌ بلا search_path مثبَّت قد تُخدع بجدولٍ يُزرع في مسارِ المنادي.",
      fix: "set search_path = public, pg_temp على كلٍّ منها.",
    });
  if (h.perf.unused_indexes >= 50)
    f.push({
      id: "idx", sev: "low",
      title: `${h.perf.unused_indexes} فهرساً لم يُقرأ قطّ`,
      why: "كلُّ فهرسٍ ثمنُه في كلِّ كتابة. وعلى قاعدةٍ صغيرةٍ الأثرُ محتمَل، ومع النموّ يصير كلفةً.",
      fix: "لا يُحذف شيءٌ الآن: بعضُها لمسارٍ لم يُستعمل بعد. يُراجَع عند ألفِ مستخدم.",
    });
  return f;
}

export const SEV_AR: Record<Finding["sev"], string> = { high: "عالٍ", med: "متوسّط", low: "منخفض" };

/**
 * 🆕 **طابورُ البلاغات** (D-927، الهجرة ١٨٦) — سبعةُ مجارٍ في صفٍّ واحد.
 *
 * 🔴 **الثقبُ الذي يُغلقه**: `hide_reported_review` تُخفي التقييمَ عند **عشرة
 * بلاغات** — **بلا شاشةٍ تعرضه، وبلا إخطارِ صاحبِه، وبلا زرِّ إرجاع.**
 * فعشرةُ حساباتٍ متواطئةٍ تُخفي أيَّ مراجعةٍ ولا يعلم أحد.
 *
 * ⚖️ **والمخفيُّ بلا بلاغاتٍ يُعرض أيضاً** (`reports = 0`): صفٌّ أُخفي ثمّ
 * مُسحت بلاغاتُه يبقى مخفيّاً إلى الأبد بلا أثر — **وقائمةٌ تُظهر الطابورَ
 * وحدَه تُخفي ضحاياه.**
 */
export type ReportKind =
  | "review" | "post" | "reply" | "list_review" | "list_reply" | "news_reply" | "user";

export type AdminReportRow = {
  kind: ReportKind;
  ref: Record<string, unknown>;
  author: string | null;
  authorName: string | null;
  subject: string | null;
  body: string | null;
  reports: number;
  reasons: string | null;
  firstAt: string | null;
  lastAt: string | null;
  hidden: boolean;
};

export const REPORT_KIND_AR: Record<ReportKind, string> = {
  review: "مراجعةُ عمل",
  post: "منشورُ نقاش",
  reply: "ردٌّ على مراجعة",
  list_review: "مراجعةُ قائمة",
  list_reply: "ردٌّ في قائمة",
  news_reply: "ردٌّ على خبر",
  user: "بلاغٌ على حساب",
};

export async function getAdminReports(limit = 100): Promise<AdminReportRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_reports_queue", { lim: limit });
    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map((r) => ({
      kind: String(r.kind) as ReportKind,
      ref: (r.ref as Record<string, unknown>) ?? {},
      author: (r.author as string) ?? null,
      authorName: (r.author_name as string) ?? null,
      subject: (r.subject as string) ?? null,
      body: (r.body as string) ?? null,
      reports: Number(r.reports ?? 0),
      reasons: (r.reasons as string) ?? null,
      firstAt: (r.first_at as string) ?? null,
      lastAt: (r.last_at as string) ?? null,
      hidden: Boolean(r.hidden),
    }));
  } catch {
    return [];
  }
}

/**
 * 🆕 **نافذةُ محتوى المستخدم** (D-928، تقييمُ ٥ سبتمبر: «تستطيع أن توقفه ولا
 * تستطيع أن ترى ما كتبه قبل أن تحكم»).
 *
 * 🔑 **ولا تُجلب إلا لمن فُتحت نافذتُه** (`?u=<id>`): جلبُ محتوى كلِّ نتيجةِ
 * بحثٍ سلفاً ثمنٌ يُدفع في كلِّ فتحةٍ لأجل صفٍّ واحدٍ يُقرأ.
 */
export type AdminUserItem = {
  kind: "review" | "post" | "reply" | "list";
  at: string | null;
  title: string | null;
  body: string | null;
  hidden: boolean;
  ref: Record<string, unknown>;
};

export const USER_ITEM_AR: Record<AdminUserItem["kind"], string> = {
  review: "مراجعة",
  post: "منشور",
  reply: "ردّ",
  list: "قائمة",
};

export async function getAdminUserContent(userId: string, limit = 40): Promise<AdminUserItem[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_user_content", { p_user: userId, lim: limit });
    if (error || !data) return [];
    return (data as Record<string, unknown>[]).map((r) => ({
      kind: String(r.kind) as AdminUserItem["kind"],
      at: (r.at as string) ?? null,
      title: (r.title as string) ?? null,
      body: (r.body as string) ?? null,
      hidden: Boolean(r.hidden),
      ref: (r.ref as Record<string, unknown>) ?? {},
    }));
  } catch {
    return [];
  }
}

/**
 * 🆕 **ملخّصُ الفوترة** (الهجرة ٢٧٤ · أحمد ٢٧ نوفمبر: «ملخّص الاشتراكات مستقلّ»).
 *
 * 🔴 **الخطأ الذي يمنعه**: في مراجعة ٢٧ نوفمبر قُرئت ثمانيةُ صفوفٍ في `subscriptions` «ثمانيةَ مشتركين» —
 * **وكلُّها منحٌ يدويّةٌ أو تجربةُ sandbox، وليس بينها شراءٌ واحد.** فالأصنافُ الثلاثةُ تُفصل في القاعدة
 * (حقيقيٌّ · يدويٌّ · تجريبيّ) ولا تُجمع في الواجهة.
 *
 * 🔑 **و`real.first_at` بابُ تذكيرٍ لا رقمٌ للزينة**: أحمد «ذكرني بالرخصة مع اول اشتراك حقيقي» — مفتاحُ TMDB
 * غيرُ تجاريّ، وأوّلُ دخلٍ يجعل الرخصةَ التجاريّةَ شرطاً (`PROVIDERS`). فيظهر التنبيهُ وحدَه يومَ يصل.
 *
 * ⚖️ **وقبل تشغيل الهجرة**: الدالّةُ غائبةٌ ⇒ `null` ⇒ الصفحةُ تقول ذلك ولا ترسم أصفاراً كاذبة (D-063).
 */
export type AdminBilling = {
  at: string;
  real: {
    active: number;
    renewing: number;
    cancel_pending: number;
    new_30d: number;
    ended_30d: number;
    ever: number;
    first_at: string | null;
    by_product: { store: string | null; plan: string | null; product: string | null; n: number }[];
  };
  members: { plus: number; gold: number; plus_ending_7d: number; manual_active: number };
  sandbox: { subs: number; events: number };
  events: { received_30d: number; stuck: number; last_at: string | null };
  commissions: { earned: number; reversed: number; on_hold: number; partners: number };
  payouts: { pending: number; pending_amount: number; paid_amount: number };
};

export async function getAdminBilling(): Promise<AdminBilling | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_billing_summary");
    if (error || !data) return null;
    return data as AdminBilling;
  } catch {
    return null;
  }
}

/**
 * 🆕 **المشتركون أنفسُهم** (المهمّة ٧١٨ · الهجرة ٢٩٦) — `admin_subscribers` وحدَها، والحارسُ `am_admin()` في جسمها.
 * بلا بريدٍ ولا معرّفاتِ متجر: الاسمُ والحسابُ والصورة، والبريدُ يبقى خلف «أظهر البريد» المسجَّل في صفحة المستخدمين.
 *
 * ⚖️ **وقبل تشغيل الهجرة**: الدالّةُ غائبةٌ ⇒ `null` ⇒ الصفحةُ تقول إنّ الأسماءَ لم تُقرأ وتُبقي أعدادَها (D-063).
 */
/**
 * 🆕 ٨٥٠ — **أين يدخل الأعضاء**: مجموعُ فتح كلِّ شاشةٍ لكلِّ منصّةٍ في الأيّام الكاملة الأخيرة (`admin_screen_opens`، الهجرة ٣١٣).
 * `"missing"` = الهجرةُ لم تُشغَّل (الدالّةُ غائبة) فتقول الصفحةُ إنّ العدّ لم يبدأ؛ و`null` = تعذّرت القراءة. فرقٌ يُكتب لا يُخمَّن.
 */
export type ScreenOpens = { from: string; to: string; first: string | null; rows: ScreenRow[] };
/**
 * 🆕 ٨٦١ — **الربطُ والاستيراد**: كم عضواً لكلِّ منصّةٍ وجهازٍ ومصدر استيراد (`admin_link_stats`، الهجرة ٣١٦). أعدادٌ بلا أسماء.
 * `"missing"` = الهجرةُ لم تُشغَّل، و`null` = تعذّرت القراءة — كأخته `getScreenOpens`.
 */
export const getLinkStats = cache(async function getLinkStats(): Promise<LinkStats | "missing" | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_link_stats");
    /* «الدالّةُ غائبة» برمزها وحدَه (مراجعةٌ خارجيّة): «عمودٌ غير موجود» (42703) عطلٌ يُقال «تعذّرت»، لا «شغّل الملفّ» */
    if (error) return error.code === "PGRST202" || error.code === "42883" ? "missing" : null;
    if (!data || !Array.isArray((data as LinkStats).rows)) return null;
    return data as LinkStats;
  } catch {
    return null;
  }
});

export const getScreenOpens = cache(async function getScreenOpens(days = 7): Promise<ScreenOpens | "missing" | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_screen_opens", { p_days: days });
    /* «الدالّةُ غائبة» برمزها وحدَه (مراجعةٌ خارجيّة): «عمودٌ غير موجود» (42703) عطلٌ يُقال «تعذّرت»، لا «شغّل الملفّ» */
    if (error) return error.code === "PGRST202" || error.code === "42883" ? "missing" : null;
    if (!data || !Array.isArray((data as ScreenOpens).rows)) return null;
    return data as ScreenOpens;
  } catch {
    return null;
  }
});

/**
 * 🆕 **ما تُقارن به أرقامُ اليوم** (المهمّة ٨٢٩ · الهجرة ٣١٠) — `admin_pulse` وحدَها، أعدادٌ بلا صفوف، والحارسُ في جسمها.
 * `admin_overview` تعرف «اليوم» ولا تعرف «أمس حتى الساعة نفسها» ولا الأسبوعَ الذي قبله — وبلا المقارنة لا حكمَ «تحسّن أو ساء».
 *
 * ⚖️ **وقبل تشغيل الهجرة**: `null` ⇒ الصفحةُ تقول إنّ المقارنة لم تُقرأ، وترسم ما عندها من غيرها.
 */
export const getAdminPulse = cache(async function getAdminPulse(): Promise<AdminPulse | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_pulse");
    const d = data as AdminPulse | null;
    /* شكلٌ ناقصٌ (دالّةٌ أقدمُ من الواجهة) يُرفض كلُّه: مربّعٌ يقرأ `undefined` يكتب «NaN» بلونٍ أخضر */
    if (error || !d || !d.signups || !d.members || !d.active || !d.errors || !d.paid || !Number.isFinite(Date.parse(d.at))) return null;
    return d;
  } catch {
    return null;
  }
});

export async function getAdminSubscribers(): Promise<AdminSubscribers | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_subscribers");
    const d = data as AdminSubscribers | null;
    /* `at` ساعةُ العدّ كلِّه: إن لم تُقرأ تاريخاً كُتب «بعد NaN يوماً» على كلِّ بطاقة — فلا قائمةَ خيرٌ من قائمةٍ كاذبة */
    if (error || !d || !Array.isArray(d.rows) || !Number.isFinite(Date.parse(d.at))) return null;
    return { ...d, total: Number.isFinite(Number(d.total)) ? Number(d.total) : d.rows.length };
  } catch {
    return null;
  }
}

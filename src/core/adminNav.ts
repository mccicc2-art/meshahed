/**
 * 🆕 **خريطةُ الإدارة: أربعةُ تبويباتٍ وتحتها أقسام** (المهمّة ٨٢٩ · أحمد ٧ ديسمبر: «أربع تبويبات لكن ما يكون داخلها
 * تبويبات زيادة، تكون أقسام. حالياً كلّ تبويب داخله ٣–٤ تبويبات وهذا سبب الشتات»، ثمّ اختار «الطريقة ١»: أقسامٌ مطويّة
 * تُفتح في مكانها، و«راجع إذا في أقسام ينفع تندمج أو تُحذف أو تنتقل»).
 *
 * 🔴 **ما كان**: سبعةَ عشرَ تبويباً في صفَّين — أربعُ مجموعاتٍ وتحت كلٍّ منها صفٌّ ثانٍ بثلاثةٍ إلى ستّة، وتحت «الشركاء»
 * صفٌّ ثالث. الترتيبُ بمن كتب الصفحة لا بما يفعله قارئُها.
 *
 * 🔑 **والقسمُ صفحتُه الحاليّةُ بعنوانها**: فتحُ قسمٍ انتقالٌ إلى مسار صفحته، فيُجلب القسمُ المفتوحُ وحدَه، والرابطُ القديمُ
 * يهبط على قسمه، وما يعيده فعلٌ (`redirect` إلى الصفحة نفسها) يبقيه مفتوحاً. لا حالةَ في المتصفّح ولا في العنوان غيرُ المسار.
 * 🔑 **والمنطقُ هنا لا في المكوّن**: أيُّ مسارٍ في أيِّ تبويب، وما يكتبه سطرُ كلِّ قسم — يُختبر بلا متصفّح.
 *
 * ⚖️ **ما تغيّر بالمراجعة** (ستّةَ عشرَ قسماً بدل سبعةَ عشرَ تبويباً وتسعَ عشرةَ صفحة):
 * - «الأهداف» دُمجت في «المؤشّرات»: بطاقتُها هي مربّعاتُ المنتج نفسُها، وما انفردت به («ماذا فعل القادم الجديد») انتقل معها.
 * - «الشركاء» و«التحويلات» و«التوثيق» قسمٌ واحد: كانت ثلاثَ صفحاتٍ بصفِّ تبويباتٍ ثالث.
 * - «الاشتراكات» إلى «الناس»: صفحتُها مشتركون بأسمائهم، ورقمُها في المؤشّرات أصلاً.
 * - «الوكلاء» إلى «القرارات»: من يرفع البنودَ وتشغيلُه وإيقافُه في تبويب القرار نفسه.
 */

export type AdminTabKey = "follow" | "decide" | "people" | "tools";

export interface AdminSection {
  key: string;
  href: string;
  label: string;
  /** مساراتٌ أخرى تفتح هذا القسم (صفحاتٌ دُمجت فيه وبقيت عناوينُها تحويلاً) */
  also?: string[];
}

export interface AdminTab {
  key: AdminTabKey;
  label: string;
  /** ما يفتحه التبويب: قسمُه الأوّل مفتوحاً، أو أقسامُه مطويّةً كلُّها */
  home: string;
  sections: AdminSection[];
}

/** صفحةُ التبويب وأقسامُه مطويّةٌ كلُّها — وإليها يعود طيُّ القسم المفتوح */
export const tabRoot = (key: AdminTabKey) => `/admin/tab/${key}`;

export const ADMIN_TABS: AdminTab[] = [
  {
    key: "follow",
    label: "المتابعة",
    /* أحمد: «ابغا كل المؤشرات قدامي … اول صفحه» — فالتبويبُ يفتح على المؤشّرات مفتوحةً لا على عناوين */
    home: "/admin/home",
    sections: [
      { key: "home", href: "/admin/home", label: "المؤشّرات", also: ["/admin/metrics"] },
      { key: "overview", href: "/admin", label: "الاستقرار" },
      { key: "health", href: "/admin/health", label: "الأداء والحماية" },
    ],
  },
  {
    key: "decide",
    label: "القرارات",
    /* تبويبُ القرار يفتح على ما يُقرَّر — صفحةُ عناوينَ قبله ضغطةٌ زائدةٌ كلَّ مرّة */
    home: "/admin/command",
    sections: [
      { key: "command", href: "/admin/command", label: "غرفة القيادة" },
      { key: "items", href: "/admin/items", label: "البنود" },
      { key: "strategy", href: "/admin/strategy", label: "الاستراتيجية" },
      { key: "agents", href: "/admin/agents", label: "الوكلاء" },
    ],
  },
  {
    key: "people",
    label: "الناس",
    home: tabRoot("people"),
    sections: [
      { key: "users", href: "/admin/users", label: "الأعضاء" },
      { key: "subscriptions", href: "/admin/subscriptions", label: "الاشتراكات" },
      { key: "testers", href: "/admin/testers", label: "المختبرون" },
      { key: "reports", href: "/admin/reports", label: "البلاغات" },
      { key: "feedback", href: "/admin/feedback", label: "الملاحظات" },
      { key: "partners", href: "/admin/partners", label: "الشركاء والتوثيق", also: ["/admin/payouts", "/admin/verify"] },
    ],
  },
  {
    key: "tools",
    label: "الأدوات",
    home: tabRoot("tools"),
    sections: [
      { key: "personas", href: "/admin/personas", label: "الشخصيات" },
      { key: "links", href: "/admin/links", label: "الروابط" },
      { key: "names", href: "/admin/names", label: "الأسماء الرسميّة" },
    ],
  },
];

export const isAdminTabKey = (k: string): k is AdminTabKey => ADMIN_TABS.some((t) => t.key === k);

/** `/admin/users` يطابق `/admin/users` و`/admin/users/…` — لا `/admin/users2` */
const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/**
 * أين يقع هذا المسار: تبويبُه، وقسمُه المفتوح (`null` = الأقسامُ مطويّةٌ كلُّها).
 * `/admin` وحدَها تساوٍ تامّ — بادئةُ كلِّ مسارٍ في الإدارة، فلو طوبقت بالبادئة لفتحت «الاستقرار» مع كلِّ صفحة.
 */
export function locateAdmin(pathname: string): { tab: AdminTab; section: AdminSection | null } {
  const path = (pathname.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
  const root = /^\/admin\/tab\/([^/]+)$/.exec(path);
  if (root) {
    const tab = ADMIN_TABS.find((t) => t.key === root[1]);
    if (tab) return { tab, section: null };
  }
  for (const tab of ADMIN_TABS) {
    for (const section of tab.sections) {
      const hit =
        section.href === "/admin"
          ? path === "/admin"
          : [section.href, ...(section.also ?? [])].some((h) => under(path, h));
      if (hit) return { tab, section };
    }
  }
  /* مسارٌ لا تعرفه الخريطة (صفحةٌ أُضيفت ولم تُسجَّل هنا): التبويبُ الأوّل بلا قسمٍ مفتوح، ومحتواها يُرسم تحت العناوين */
  return { tab: ADMIN_TABS[0], section: null };
}

/* ——— ما يكتبه سطرُ كلِّ قسم ——— */

export interface AdminStatusInput {
  /** `admin_nav_counts` — `null` قبل هجرتها أو عند تعذّر قراءتها */
  counts: {
    partners: number;
    verify: number;
    payouts: number;
    suspended: number;
    reports: number;
    testers_missing: number;
    feedback?: number;
  } | null;
  /** من `admin_pulse` (الهجرة ٣١٠) */
  pulse: { members: number; newToday: number; activeToday: number; errors24h: number; paidNow: number } | null;
  /** ما تعرضه غرفةُ القيادة قراراً الآن — `countDecisions` */
  decisions: number | null;
  /** بنودٌ وافق عليها ولم تُبنَ بعد */
  approved: number | null;
  agents: { total: number; paused: number } | null;
}

export interface SectionStatus {
  /** عددٌ ينتظر فعلاً من المدير — يُرسم شارةً، ويدخل في شارة تبويبه */
  waiting?: number;
  text: string;
}

/**
 * سطرُ القسم المطويّ: حالُه الآن في بضع كلمات. `null` = لا رقمَ رخيصاً له (قسمُ أدواتٍ أو قراءةٌ تعذّرت) فيُرسم الاسمُ وحدَه —
 * صفرٌ مكتوبٌ بلا قراءةٍ يُقرأ «لا شيء» (D-063).
 * 🔑 الأعدادُ بصيغة «الاسم: الرقم» حيث أمكن: «3 أعطال» و«11 عطلاً» و«100 عطلٍ» ثلاثُ صيغٍ لمعدودٍ واحد، والسطرُ يُقرأ بلمحة.
 */
export function sectionStatus(key: string, s: AdminStatusInput): SectionStatus | null {
  const c = s.counts;
  const wait = (n: number, some: string, none: string): SectionStatus => (n > 0 ? { waiting: n, text: some } : { text: none });
  switch (key) {
    case "home":
      return s.pulse ? { text: `نشطون اليوم: ${s.pulse.activeToday}` } : null;
    case "overview":
      return s.pulse ? { text: s.pulse.errors24h > 0 ? `أعطال في 24 ساعة: ${s.pulse.errors24h}` : "لا أعطال في 24 ساعة" } : null;
    case "command":
      return s.decisions === null ? null : wait(s.decisions, "بانتظار قرارك", "لا قرار ينتظر");
    case "items":
      return s.approved === null ? null : { text: s.approved > 0 ? `تنتظر البناء: ${s.approved}` : "لا شيء ينتظر البناء" };
    case "agents":
      return s.agents ? { text: `يعمل: ${s.agents.total - s.agents.paused}${s.agents.paused > 0 ? ` · موقوف: ${s.agents.paused}` : ""}` } : null;
    case "users":
      return s.pulse
        ? { text: `المجموع: ${s.pulse.members} · جدد اليوم: ${s.pulse.newToday}${c && c.suspended > 0 ? ` · موقوفون: ${c.suspended}` : ""}` }
        : null;
    case "subscriptions":
      return s.pulse ? { text: `مدفوعة الآن: ${s.pulse.paidNow}` } : null;
    case "testers":
      return c ? wait(c.testers_missing, "لم يدخلوا اليوم", "دخل الجميع اليوم") : null;
    case "reports":
      return c ? wait(c.reports, "بانتظار قرارك", "لا بلاغ ينتظر") : null;
    case "feedback":
      return c && typeof c.feedback === "number" ? wait(c.feedback, "لم تُغلق", "لا ملاحظة مفتوحة") : null;
    case "partners":
      return c ? wait(c.partners + c.payouts + c.verify, "بانتظار قرارك", "لا طلب ينتظر") : null;
    default:
      return null;
  }
}

/** شارةُ التبويب مجموعُ ما ينتظر في أقسامه — كي لا يختفي «بلاغٌ ينتظر» داخل تبويبٍ لم يُفتح */
export function tabWaiting(tab: AdminTab, s: AdminStatusInput): number {
  return tab.sections.reduce((sum, sec) => sum + (sectionStatus(sec.key, s)?.waiting ?? 0), 0);
}

/**
 * عددُ القرارات كما تعرضها غرفةُ القيادة: بنودٌ `open` وحدَها (المؤجَّلُ قرارٌ اتُّخذ)، وطابورُ رفعٍ لم يُوافَق عليه كلُّه
 * (الطابورُ كلُّه موافقةٌ واحدة). كان في صفحة المؤشّرات؛ صار هنا لأنّ الشريطَ الأصفر وسطرَ القسم وشارةَ التبويب تقرأه كلُّها —
 * ثلاثةُ أعدادٍ لقرارٍ واحد هي العشوائيّةُ نفسُها.
 */
export function countDecisions(
  board: { items_open: { status: string }[]; releases_pending?: { tasks: number[] }[] } | null,
  queue: { task_id: number }[] | null,
): number | null {
  if (!board) return null;
  const open = board.items_open.filter((i) => i.status === "open").length;
  const okd = new Set((board.releases_pending ?? []).flatMap((r) => r.tasks));
  const queueWaits = !!queue && queue.length > 0 && !queue.every((q) => okd.has(q.task_id));
  return open + (queueWaits ? 1 : 0);
}

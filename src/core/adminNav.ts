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
 *
 * 🆕 **المهمّة ٨٤٣** (أحمد ٨ ديسمبر: «ليه في أكثر من مكان اتخاذ قرار؟»، واختار «أ»: صندوقٌ واحد): «غرفة القيادة» و«البنود»
 * صارا «صندوق القرارات» — خمسةَ عشرَ قسماً (ثمّ ستّةَ عشرَ بـ«فشل الربط»، المهمّة ٩٨٠). وكلُّ ما ينتظر كلمةَ المالك (بندُ وكيل · موافقةُ رفع · مشكلةٌ حيّة · بلاغٌ أو طلب)
 * بطاقةٌ فيه، وشارةُ «القرارات» عددُ بطاقاته؛ فلا يحمل تبويبٌ آخر شارةً لشيءٍ بطاقتُه في الصندوق.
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
      /* 🆕 المهمّة ٩٨٠ — كلُّ ربطٍ لم ينجح بحساب صاحبه (أحمد ١٢ ديسمبر). متابعةٌ لا قرارُ مالك: شارتُه على «المتابعة» لا في الصندوق */
      { key: "linkfail", href: "/admin/link-failures", label: "فشل الربط" },
    ],
  },
  {
    key: "decide",
    label: "القرارات",
    /* تبويبُ القرار يفتح على ما يُقرَّر — صفحةُ عناوينَ قبله ضغطةٌ زائدةٌ كلَّ مرّة */
    home: "/admin/command",
    sections: [
      /* 🆕 ٨٤٣ — «غرفة القيادة» و«البنود» قسمٌ واحد: كانت الأولى تعرض أهمَّ بندٍ والثانيةُ بقيّتَها بالأزرار نفسِها — مكانان لقرارٍ واحد */
      { key: "command", href: "/admin/command", label: "صندوق القرارات", also: ["/admin/items"] },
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
      /* 🆕 المهمّة ٩٩٣ — أغلفةُ الأعضاء المرفوعة: ما لم يعتمده الفحصُ الآليّ يُقرَّر هنا (أحمد أو كلود، الأسبقُ يحسم) */
      { key: "art", href: "/admin/art", label: "صور الأغلفة" },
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
  /** عددُ بطاقات صندوق القرارات الآن — `countDecisions` */
  decisions: number | null;
  /** المشاكلُ الحيّة بلغة المالك (`getLiveInbox`): أعطالُ الأسبوع، وتوصياتُ الحماية، وما لم يوجّه فيه منها بعد */
  live: { errors: number | null; health: number | null; pending: number } | null;
  agents: { total: number; paused: number } | null;
  /** 🆕 ٩٨٠ — `admin_link_failure_counts` (الهجرة ٣٣٣): فشلُ اليوم، والحالاتُ المفتوحة. اختياريٌّ كي لا تنكسر مداخلُ أقدم */
  linkFails?: { today: number; waiting: number } | null;
}

export interface SectionStatus {
  /** عددٌ ينتظر فعلاً من المدير — يُرسم شارةً على سطر القسم */
  waiting?: number;
  /** بطاقتُه في صندوق القرارات: شارةُ «القرارات» تحمله، فلا يدخل في شارة تبويبه هو (إشارتان لشيءٍ واحد مكانان للقرار) */
  inInbox?: boolean;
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
    /* ٨٤٣ — كان «أعطال في 24 ساعة: 9» ونصفُها زياراتٌ بلا تسجيل دخول. العددُ هنا ما يحسبه الصندوقُ مشكلةً، لا كلُّ سطرٍ في السجلّ */
    case "overview":
      return typeof s.live?.errors === "number" ? { text: s.live.errors > 0 ? `مشاكل هذا الأسبوع: ${s.live.errors}` : "لا مشاكل هذا الأسبوع" } : null;
    case "health":
      return typeof s.live?.health === "number" ? { text: s.live.health > 0 ? `توصيات: ${s.live.health}` : "لا توصيات" } : null;
    case "linkfail":
      return s.linkFails ? wait(s.linkFails.waiting, `اليوم: ${s.linkFails.today} · بانتظار الحل`, s.linkFails.today > 0 ? `اليوم: ${s.linkFails.today} · لا شيء ينتظر` : "لا فشل اليوم") : null;
    case "command":
      return s.decisions === null ? null : wait(s.decisions, "تنتظر كلمتك", "لا شيء ينتظرك");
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
      return c ? inbox(wait(c.reports, "بانتظار قرارك", "لا بلاغ ينتظر")) : null;
    case "feedback":
      return c && typeof c.feedback === "number" ? inbox(wait(c.feedback, "لم تُغلق", "لا ملاحظة مفتوحة")) : null;
    case "partners":
      return c ? inbox(wait(c.partners + c.payouts + c.verify, "بانتظار قرارك", "لا طلب ينتظر")) : null;
    default:
      return null;
  }
}
const inbox = (st: SectionStatus): SectionStatus => (st.waiting ? { ...st, inInbox: true } : st);

/**
 * شارةُ التبويب ما ينتظر في أقسامه **وليست له بطاقةٌ في الصندوق** — كي لا يختفي «مختبرون لم يدخلوا» داخل تبويبٍ لم يُفتح،
 * ولا يُعدَّ البلاغُ مرّتين (مرّةً على «الناس» ومرّةً على «القرارات»).
 */
export function tabWaiting(tab: AdminTab, s: AdminStatusInput): number {
  return tab.sections.reduce((sum, sec) => {
    const st = sectionStatus(sec.key, s);
    return sum + (st?.inInbox ? 0 : (st?.waiting ?? 0));
  }, 0);
}

/** ما ينتظر حكماً في «الناس» بطاقةَ رابطٍ في الصندوق: الحكمُ نفسُه في صفحته (يحتاج قراءةَ المحتوى)، والصندوقُ يدلّ عليه */
export interface PeopleAsk {
  key: "reports" | "partners" | "feedback";
  n: number;
  href: string;
}
export function peopleAsks(c: AdminStatusInput["counts"]): PeopleAsk[] {
  if (!c) return [];
  const asks: PeopleAsk[] = [
    { key: "reports", n: c.reports, href: "/admin/reports" },
    { key: "partners", n: c.partners + c.payouts + c.verify, href: "/admin/partners" },
    { key: "feedback", n: c.feedback ?? 0, href: "/admin/feedback" },
  ];
  return asks.filter((a) => a.n > 0);
}

/**
 * عددُ بطاقات صندوق القرارات: بنودُ الوكلاء `open` وحدَها (المؤجَّلُ قرارٌ اتُّخذ)، وطابورُ رفعٍ لم يُوافَق عليه كلُّه (الطابورُ
 * كلُّه موافقةٌ واحدة)، والمشاكلُ الحيّة التي لم يوجّه فيها بعد، وبطاقةٌ لكلِّ طابورٍ ينتظر في «الناس».
 * واحدةٌ يقرؤها الشريطُ الأصفر وسطرُ القسم وشارةُ التبويب ورأسُ الصندوق — أربعةُ أعدادٍ لشيءٍ واحد هي العشوائيّةُ نفسُها.
 * 🔑 **`null` متى تعذّرت قراءةٌ واحدةٌ منها** (مراجعةٌ خارجيّة ٨٤٣): عددٌ من نصف القراءات يقول «لا شيء ينتظرك» والمعاينةُ معطّلة،
 * وصفرٌ بلا قراءةٍ يُقرأ «لا شيء» (D-063). `null` يُرسم اسمَ القسم وحدَه بلا شارة.
 */
export function countDecisions(
  board: { items_open: { status: string }[]; releases_pending?: { tasks: number[] }[] } | null,
  queue: { task_id: number }[] | null,
  livePending: number | null = null,
  counts: AdminStatusInput["counts"] = null,
): number | null {
  if (!board || !queue || livePending === null || !counts) return null;
  const open = board.items_open.filter((i) => i.status === "open").length;
  const okd = new Set((board.releases_pending ?? []).flatMap((r) => r.tasks));
  const queueWaits = queue.length > 0 && !queue.every((q) => okd.has(q.task_id));
  return open + (queueWaits ? 1 : 0) + livePending + peopleAsks(counts).length;
}

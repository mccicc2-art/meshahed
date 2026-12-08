/**
 * 🆕 **الربطُ والاستيراد في الإدارة** (المهمّة ٨٦١ — أحمد ٨ ديسمبر: «كيف أعرف كم شخص عمل مزامنة منصّة وكم شخص عمل استيراد،
 * ووش المنصّات المستخدمة والمشغّلات وجهات الاستيراد؟»، ثمّ «١أ … نفّذ»).
 *
 * 🔴 **ما كان**: جداولُ الربط (`platform_links` · `home_server_links` · `kodi_links` · `stremio_links` · `nuvio_links`) و`import_runs`
 * تُكتب منذ نوفمبر ولا يقرؤها شيءٌ في الإدارة — فالسؤالُ «كم عضواً يستعمل كلَّ واحد؟» بلا جواب.
 *
 * 🔑 **القائمةُ كاملةٌ لا ما استُعمل وحدَه**: «OSN+ — لم يربطها أحد» معلومة (منصّةٌ بنيناها ولا يستعملها أحد)، وغيابُ السطر يُقرأ
 * «لا ندعمها». فكلُّ ما يقبله القيدُ في القاعدة سطرٌ، صفراً أو غيرَه؛ ومفتاحٌ تكتبه القاعدةُ ولا تعرفه هذه النسخة يُعرض باسمه.
 * 🔑 **الأرقامُ من `admin_link_stats()` (الهجرة ٣١٦)**: أعدادٌ بلا أسماء، وحساباتُ الإدارة لا تُعدّ — كبقيّة «المؤشّرات».
 */

export type LinkGroup = "sync" | "device" | "import";

export interface LinkRow {
  group: LinkGroup;
  key: string;
  /** له ربطٌ الآن (فكُّ الربط يحذف صفَّه، فلا تاريخَ لمن فكّ) — وفي الاستيراد: من أتمّ استيراداً */
  members: number;
  /** ربطُه يعمل (`members` ناقصاً ما أُوقف بعد نزول الخطّة) — وفي الاستيراد يساوي `members` */
  live: number;
  /** من استعمله في آخر سبعة أيّام */
  week: number;
  /** المزامنة: حلقاتٌ وأفلامٌ سُجّلت · الاستيراد: أعمالُ ملفّاتهم — `null` للأجهزة: لا يُسجَّل لها عدّ (صفرٌ هنا كان سيُقرأ «لم تُضف شيئاً») */
  items: number | null;
  items_week: number | null;
}

export interface LinkStats {
  at: string;
  members: number;
  any: number;
  groups: Partial<Record<LinkGroup, number>>;
  rows: LinkRow[];
}

export const GROUP_AR: Record<LinkGroup, string> = {
  sync: "مزامنة المنصّات",
  device: "المشغّلات والأجهزة",
  import: "الاستيراد",
};

/** ما يقبله كلُّ قيدٍ في القاعدة، بترتيب العرض حين يتساوى العدد. «Apple TV» مخفيّةٌ في التطبيق (D-1484) فلا سطرَ لها إلّا إن رُبطت */
const CATALOGUE: Record<LinkGroup, string[]> = {
  sync: ["netflix", "shahid", "osn", "prime", "disney"],
  device: ["stremio", "nuvio", "kodi", "plex", "jellyfin", "emby"],
  import: ["letterboxd", "trakt", "auto", "tvtime", "imdb", "simkl", "mal", "bingers", "plex"],
};

const NAME_AR: Record<string, string> = {
  netflix: "نتفليكس",
  shahid: "شاهد",
  osn: "OSN+",
  prime: "برايم فيديو",
  disney: "ديزني+",
  appletv: "Apple TV",
  stremio: "Stremio",
  nuvio: "Nuvio",
  kodi: "Kodi",
  plex: "Plex",
  jellyfin: "Jellyfin",
  emby: "Emby",
  letterboxd: "Letterboxd",
  trakt: "Trakt",
  auto: "ملفّ يُتعرَّف على نوعه",
  home: "سيرفر منزليّ (نوعه غير محدّد)",
  tvtime: "TV Time",
  imdb: "IMDb",
  simkl: "Simkl",
  mal: "MyAnimeList",
  bingers: "Bingers",
};

export const nameOf = (key: string) => NAME_AR[key] ?? key;

export interface LinkSection {
  group: LinkGroup;
  /** عددُ الأعضاء المختلفين في المجموعة كلِّها — لا مجموعُ السطور (عضوٌ ربط منصّتين يُعدّ مرّة) */
  members: number;
  rows: LinkRow[];
}

/** صفوفُ القاعدة ← ثلاثةُ أقسامٍ بترتيبٍ ثابت، وفي كلٍّ القائمةُ كاملةٌ — الأكثرُ استعمالاً أوّلاً، ثمّ ترتيبُ القائمة */
export function sectionsOf(s: LinkStats): LinkSection[] {
  return (Object.keys(CATALOGUE) as LinkGroup[]).map((group) => {
    /* مفتاحٌ فارغٌ من القاعدة لا يصير سطراً بلا اسم (مراجعةٌ خارجيّة: ربطُ سيرفرٍ من نسخة 1.13 بلا نوع) — الهجرةُ تسمّيه `home` */
    const got = new Map(s.rows.filter((r) => r.group === group && typeof r.key === "string" && r.key).map((r) => [r.key, r] as const));
    const keys = [...CATALOGUE[group], ...[...got.keys()].filter((k) => !CATALOGUE[group].includes(k))];
    const order = (k: string) => (CATALOGUE[group].includes(k) ? CATALOGUE[group].indexOf(k) : 99);
    const rows = keys
      .map(
        (key): LinkRow =>
          got.get(key) ?? {
            group,
            key,
            members: 0,
            live: 0,
            week: 0,
            items: group === "device" ? null : 0,
            items_week: group === "device" ? null : 0,
          },
      )
      .sort((a, b) => b.members - a.members || order(a.key) - order(b.key));
    return { group, members: s.groups[group] ?? 0, rows };
  });
}

/** «عملاً واحداً» · «عملين» · «8 أعمال» · «18 عملاً» — المعدودُ يتبع عددَه */
export function worksAr(n: number): string {
  if (n === 0) return "لا شيء";
  if (n === 1) return "عملاً واحداً";
  if (n === 2) return "عملين";
  const r = n % 100;
  return `${n.toLocaleString("en-US")} ${r >= 3 && r <= 10 ? "أعمال" : "عملاً"}`;
}

/** «مشاهدةً واحدة» · «مشاهدتين» · «8 مشاهدات» · «18 مشاهدة» */
export function watchesAr(n: number): string {
  if (n === 0) return "لا شيء";
  if (n === 1) return "مشاهدةً واحدة";
  if (n === 2) return "مشاهدتين";
  const r = n % 100;
  return `${n.toLocaleString("en-US")} ${r >= 3 && r <= 10 ? "مشاهدات" : "مشاهدة"}`;
}

/** «عضو واحد» · «عضوان» · «8 أعضاء» · «14 عضواً» · «103 أعضاء» */
export function membersAr(n: number): string {
  if (n === 0) return "لا أحد بعد";
  if (n === 1) return "عضو واحد";
  if (n === 2) return "عضوان";
  const r = n % 100;
  return `${n.toLocaleString("en-US")} ${r >= 3 && r <= 10 ? "أعضاء" : "عضواً"}`;
}

/** سطرٌ ثانٍ تحت الاسم: ما يقوله الرقمُ الكبير ليس كلَّ شيء — من بقي مرتبطاً، ومن استعمله هذا الأسبوع، وما أضاف */
export function detailOf(r: LinkRow): string {
  if (r.members === 0) return r.group === "import" ? "لم يستورد منه أحد" : "لم يربطه أحد";
  if (r.group === "import") {
    const parts = [`هذا الأسبوع ${r.week}`];
    if (r.items !== null) parts.push(`في ملفّاتهم ${worksAr(r.items)}`);
    return parts.join(" · ");
  }
  const parts = [`استعمله هذا الأسبوع ${r.week}`];
  /* فكُّ الربط يحذف صفَّه، فالعددُ الكبيرُ «مرتبطٌ الآن» — والموقوفُ (بعد نزول الخطّة) يُذكر حين يوجد فقط */
  if (r.members > r.live) parts.push(`موقوف ${r.members - r.live}`);
  if (r.items !== null) parts.push(`سجّل ${watchesAr(r.items)}${r.items_week ? ` (${r.items_week.toLocaleString("en-US")} هذا الأسبوع)` : ""}`);
  return parts.join(" · ");
}

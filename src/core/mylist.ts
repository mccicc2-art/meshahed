/**
 * ====== 🆕 T851 — **«قائمتي» من المنصّات المربوطة إلى «للمشاهدة» في Loopz** (خالد ٨ ديسمبر «نفذ 3» — المرحلةُ الثالثة) ======
 *
 * ما وضعه العضوُ في «قائمتي» على نتفليكس أو OSN+ أو برايم أو Disney+ (وشاهد حين تُقاس) نيّةُ مشاهدة — فيدخل مكتبتَه في Loopz «للمشاهدة» بلا حلقةٍ
 * ولا فيلمٍ مشاهَد، بالمسار الواحد نفسِه الذي يُدخل «بدأته» (`importRecords` بـ`keep`: ما في Loopz يبقى كما هو).
 * 🔑 **قراءةٌ فقط**: لا يُكتب في المنصّة شيءٌ ولا يُحذف منها شيء — طلبُ القائمة وحده بجلسة العضو على جهازه.
 * وما خرج من قائمة المنصّة يخرج من «للمشاهدة» إن أضافته «قائمتي» ولم يُشاهَد منه شيء (خالد «٢ب»، `myListGone`).
 * هنا الشكلُ المشترك وحده (نقيٌّ مختبَر): عملٌ من القائمة ⇐ صفُّ استيراد، ومفتاحُه في ملفّ «ما أُضيف» على الجهاز.
 * قراءةُ كلِّ منصّةٍ في ملفّها (`netflix.ts` · `osn.ts`) لأنّ كلَّ منصّةٍ تعطيها بشكلها.
 */
import type { RawRecord } from "./importParse.ts";
import type { ResolveRequest } from "./importer.ts";

/** عملٌ في «قائمتي» كما قرأته المنصّة */
export interface MyListItem {
  kind: "show" | "movie";
  /** الاسمُ كما تعطيه المنصّة (بالإنجليزيّة حيث تُطلب بها) */
  title: string;
  /** سنةُ العمل حين تكون سنةَ صدوره لا سنةَ آخر موسم — وإلّا تُترك: اسمٌ بلا سنةٍ أصدقُ من سنةٍ خاطئة */
  year?: number | null;
  /** معرّفُ العمل في المنصّة — مفتاحُ «ما أُضيف» به حين يُعرف، فلا يتكرّر العملُ إن تغيّر اسمُه بين لغتين */
  id?: string | null;
  /** اسمٌ آخرُ للعمل (العربيُّ في Disney+ حين يكون الأوّلُ إنجليزيّاً) — تُطابَق به المحاولةُ الثانية إن لم تُطابِق الأولى */
  alt?: string | null;
  /** 🆕 T869 — ممثّلو العمل كما تكتبهم المنصّة (نتفليكس · OSN+ · شاهد، مقيسٌ ٨ ديسمبر) — دليلٌ بين أعمالٍ باسمٍ واحد */
  cast?: string[] | null;
  /** 🆕 T869 — لغةُ العمل الأصليّة حين تقولها المنصّة (شاهد) */
  lang?: string | null;
  /** 🆕 T869 — سنتُه سنةُ أوّل موسمٍ عند المنصّة لا سنةُ بدئه (مسلسلُ نتفليكس) — لا تختار عملاً وحدها */
  yearSoft?: boolean;
}

/** عملٌ أضافته «قائمتي» إلى المكتبة: منصّتُه ومعرّفُه في TMDB ونوعُه، وكم قراءةً متتاليةً غاب عن قائمة منصّته */
export interface MyListOwned {
  p: string;
  t: number;
  m: "tv" | "movie";
  gone?: number;
}

/** قراءتان متتاليتان غاب فيهما العملُ عن القائمة ⇐ يُخرج — قراءةٌ واحدةٌ ناقصةٌ أو معطوبةٌ لا تُخرج شيئاً */
export const MYLIST_GONE_READS = 2;

/** حدُّ ما يُحفظ من القائمة على الجهاز — قائمةٌ أطولُ من هذا نادرة، وما زاد لا يُفقد: يُقرأ في المزامنة التالية بعد أن يُضاف ما قبله */
export const MYLIST_KEEP = 300;

const yearOk = (y: number | null | undefined): y is number => typeof y === "number" && Number.isInteger(y) && y > 1870 && y < 2100;

/** عملٌ ⇐ صفُّ استيراد «للمشاهدة» — مسلسلٌ يُتابَع، وفيلمٌ في «للمشاهدة». بلا اسمٍ ⇒ `null` */
export function myListRecord(i: MyListItem): RawRecord | null {
  const name = i.title.trim();
  if (!name) return null;
  const year = yearOk(i.year) ? { year: i.year } : {};
  return i.kind === "show" ? { kind: "show-watchlist", show: name, ...year } : { kind: "movie-watchlist", name, ...year };
}

/** مفتاحُ العمل في ملفّ «ما أُضيف»: المنصّةُ والنوعُ، ثمّ المعرّفُ حين يُعرف وإلّا الاسم */
export function myListKey(platform: string, i: MyListItem): string {
  const id = i.id?.trim();
  return id ? `${platform}:${i.kind}:id:${id}` : `${platform}:${i.kind}:${i.title.trim().toLowerCase()}`;
}

/**
 * يزيل المكرّر (المفتاحُ نفسُه) ويقصّ إلى الحدّ — الترتيبُ كما في المنصّة. `cut`: قُصّ شيء — فالقائمةُ المحفوظةُ ناقصة
 * ولا يُخرج بها شيء (الجديدُ يأتي أوّلاً فيدفع القديمَ خارج الحدّ وهو ما زال في القائمة — المراجعةُ المستقلّة)
 */
export function dedupeMyList(platform: string, items: MyListItem[], keep = MYLIST_KEEP): { items: MyListItem[]; cut: boolean } {
  const seen = new Set<string>();
  const out: MyListItem[] = [];
  for (const i of items) {
    if (!i.title.trim()) continue;
    const k = myListKey(platform, i);
    if (seen.has(k)) continue;
    seen.add(k);
    if (out.length >= keep) return { items: out, cut: true };
    out.push(i);
  }
  return { items: out, cut: false };
}

/**
 * طلبُ المطابقة للعمل: الاسمُ الأوّلُ وسنتُه، و**الاسمُ الآخر بعد محاولةٍ لم تُطابِق** (بلا سنة — قد تكون سنةَ الاسم الأوّل).
 * 🆕 T869 — **بالأدلّة دائماً** (`ev.strict`، خالد «اعتمد»): الخادمُ لا يختار الأشهرَ بين أعمالٍ باسمٍ واحد، ويجرّب بلا سنةٍ بنفسه
 * (سنةُ المنصّة للمسلسل قد تكون سنةَ أوّل موسمٍ عندها لا سنةَ بدئه — سبونج بوب ٢٠١١ والمسلسلُ ١٩٩٩)، ومعه الممثّلون واللغة.
 */
export function myListResolve(i: MyListItem, tries: number): ResolveRequest {
  const alt = i.alt?.trim();
  const useAlt = tries >= 1 && !!alt && alt !== i.title.trim();
  const name = (useAlt ? (alt as string) : i.title.trim()).slice(0, 200);
  const year = !useAlt && yearOk(i.year) ? { year: i.year } : {};
  const cast = (i.cast ?? []).filter((x) => typeof x === "string" && x.trim()).slice(0, 10);
  const lang = typeof i.lang === "string" && /^[a-z]{2}$/i.test(i.lang.trim()) ? i.lang.trim().toLowerCase() : null;
  const ev = { strict: true as const, ...(cast.length ? { cast } : {}), ...(lang ? { lang } : {}), ...(i.yearSoft && "year" in year ? { yearSoft: true as const } : {}) };
  return i.kind === "show" ? { kind: "name-tv", name, ...year, ev } : { kind: "name-movie", name, ...year, ev };
}

/**
 * حسابُ الغياب بعد قراءةٍ كاملةٍ لمنصّةٍ واحدة: ما عاد إلى القائمة يُصفَّر، وما غاب يُعدّ عليه، وما بلغ حدَّه يُخرج —
 * **إلّا عملاً أضافته منصّةٌ أخرى ما زال في قائمتها** (المسلسلُ نفسُه في نتفليكس وOSN+ لا يخرج بخروجه من إحداهما).
 */
export function myListGone(owned: Record<string, MyListOwned>, platform: string, present: ReadonlySet<string>): { owned: Record<string, MyListOwned>; remove: string[] } {
  const next: Record<string, MyListOwned> = {};
  for (const [k, o] of Object.entries(owned)) {
    if (o.p !== platform) next[k] = o;
    else next[k] = present.has(k) ? { ...o, gone: 0 } : { ...o, gone: (o.gone ?? 0) + 1 };
  }
  const due = Object.keys(next).filter((k) => next[k].p === platform && (next[k].gone ?? 0) >= MYLIST_GONE_READS);
  const leaving = new Set(due);
  const remove = due.filter((k) => !Object.entries(next).some(([k2, o2]) => !leaving.has(k2) && o2.t === next[k].t && o2.m === next[k].m && (o2.gone ?? 0) === 0));
  /* ما حُجز بمنصّةٍ أخرى ينتهي حسابُه هنا — بقاؤه في المكتبة صار بقرار تلك المنصّة */
  for (const k of due) if (!remove.includes(k)) delete next[k];
  return { owned: next, remove };
}

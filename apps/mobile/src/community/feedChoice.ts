import * as SecureStore from "expo-secure-store";
import type { CommunityPrefs } from "../contracts";

/**
 * ====== اختياراتُ المجتمع على الجهاز — D-1461 ======
 *
 * **لماذا**: الويبُ يحفظ «الكل · من أتابعهم» و«الأحدث · الأكثر تفاعلاً» (والنقاشات) في كوكيز (`setFeedStrangers` …)،
 * والتطبيقُ لا يرسل كوكيز أصلاً (`NO_COOKIES` في `api.ts`) — فكان الاختيارُ يعيش في الكاش وحدَه، وأوّلُ سحبٍ للتحديث
 * يعيد الخادمُ فيه الأصلَ («الكل» + «الأكثر تفاعلاً») فيمحوه (تسجيلُ أحمد ١٨ أكتوبر).
 *
 * 🔑 **الجهازُ هو المرجع، والخادمُ يرسل الشرائحَ كلَّها** (D-1228): الاختيارُ يُطبَّق على كلِّ ردٍّ قبل أن يصل إلى الكاش،
 * فلا تغييرَ في الخادم ولا في قاعدة البيانات. ⚖️ الثمن: الاختيارُ لكلِّ جهازٍ وحدَه، لا يتزامن مع الويب.
 * القراءةُ متزامنة (نهجُ `flags.ts` و`fontScale.ts`)، والفشلُ يُبقي ما أرسله الخادم.
 */
export type FeedChoice = Partial<Pick<CommunityPrefs, "strangers" | "sort" | "talk_followed" | "talk_sort">>;

const KEY = "loopz.communityChoice";

function read(): FeedChoice {
  try {
    const raw = SecureStore.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Record<string, unknown> | null;
    const out: FeedChoice = {};
    if (typeof p?.strangers === "boolean") out.strangers = p.strangers;
    if (p?.sort === "smart" || p?.sort === "latest") out.sort = p.sort;
    if (typeof p?.talk_followed === "boolean") out.talk_followed = p.talk_followed;
    if (p?.talk_sort === "latest" || p?.talk_sort === "active") out.talk_sort = p.talk_sort;
    return out;
  } catch {
    return {};
  }
}

/*
 * 🆕 T623 (س٦٨ «ج») — **الترتيبُ صار مستقلّاً عن «مَن»** فيُكتب مرّةً ما كان العضوُ يراه: قبلها كان «من أتابعهم» بالأحدث دائماً
 * (T621) والمجتمعُ كلُّه بالأكثر تفاعلاً ما لم يُختر غيرُه — والخادمُ بلا كوكيز يعيد «الأكثر تفاعلاً» أصلاً، فبلا هذا يتبدّل خطُّ
 * من لم يلمس القائمةَ قطّ (ويضيع موضعُ «جديد» المحفوظ). من اختار ترتيباً بيده يبقى اختيارُه.
 */
function settled(c: FeedChoice): FeedChoice {
  if (c.sort !== undefined) return c;
  const next: FeedChoice = { ...c, sort: c.strangers === true ? "smart" : "latest" };
  try {
    SecureStore.setItem(KEY, JSON.stringify(next));
  } catch {
    /* يبقى في الذاكرة لهذه الجلسة */
  }
  return next;
}

let current: FeedChoice = settled(read());

/** يحفظ ما اختاره المستخدمُ من المفاتيح الأربعة وحدَها (الترجمةُ نصوصٌ من الخادم فلا تُحفظ هنا) */
export function rememberFeedChoice(patch: Record<string, unknown>): void {
  const next: FeedChoice = { ...current };
  if (typeof patch.strangers === "boolean") next.strangers = patch.strangers;
  if (patch.sort === "smart" || patch.sort === "latest") next.sort = patch.sort;
  if (typeof patch.talk_followed === "boolean") next.talk_followed = patch.talk_followed;
  if (patch.talk_sort === "latest" || patch.talk_sort === "active") next.talk_sort = patch.talk_sort;
  current = next;
  try {
    SecureStore.setItem(KEY, JSON.stringify(next));
  } catch {
    /* الحفظُ راحةٌ لا شرط: يبقى الاختيارُ في الذاكرة لهذه الجلسة */
  }
}

/** يلبس ردَّ الخادم اختيارَ الجهاز — الزائرُ بلا تفضيلات (`prefs` فارغة) يمرّ كما هو */
export function withFeedChoice<T extends { prefs: CommunityPrefs | null }>(d: T): T {
  if (!d.prefs || Object.keys(current).length === 0) return d;
  return { ...d, prefs: { ...d.prefs, ...current } };
}

/*
 * ====== 🆕 T624 — شكلُ المجتمع على الجهاز (أحمد ٢٨ نوفمبر ١١ م: «ضيف في التولز إخفاء النقاش العام · إخفاء شريط الفلتر») ======
 * مفتاحان في الأدوات، على الجهاز كبقيّة اختيارات المجتمع (D-1461 — التطبيقُ بلا كوكيز):
 * - `bar_hidden`: شريطُ «من أتابعهم · الكل» و«الأحدث ⌄» فوق النشاط يُخفى، فيصير اسمُ التبويب قائمتَه «لك ⌄ / من أتابعهم ⌄» (خيارُ
 *   «أ» في لوحة م٢٤: الخطُّ بالأحدث، و«الأبرز اليوم» فوق «لك»).
 * - `general_hidden`: بطاقةُ «النقاش العام» أوّلَ النقاشات تُخفى.
 * الافتراضُ ظاهران — الشكلُ القديمُ نفسُه («رجّع النشاط مثل السابق»).
 * ↪️ T636 (أحمد ٢٩ نوفمبر: «إخفاء الشريط خلّه مخفي عند الكل») — **الشريطُ مخفيٌّ افتراضاً للجميع**، ومن شغّله بنفسه يبقى له.
 * `rememberLayout` يكتب المفتاحين معاً، فـ`bar_hidden: false` المحفوظُ لا يفرّق «لم يلمس» من «أظهره عمداً» — فالعلامةُ `bar_pick`
 * يكتبها مفتاحُ الشريط وحدَه، وبلاها يُقرأ مخفيّاً. (من أخفاه قبل اليوم كتب `bar_hidden: true` فيبقى مخفيّاً على الحالين.)
 */
export type CommunityLayout = { bar_hidden: boolean; general_hidden: boolean };
const LAYOUT_KEY = "loopz.communityLayout";
let barPicked = false;
function readLayout(): CommunityLayout {
  try {
    const p = JSON.parse(SecureStore.getItem(LAYOUT_KEY) ?? "null") as Record<string, unknown> | null;
    barPicked = p?.bar_pick === true;
    return { bar_hidden: barPicked ? p?.bar_hidden === true : true, general_hidden: p?.general_hidden === true };
  } catch {
    return { bar_hidden: true, general_hidden: false };
  }
}
let layout: CommunityLayout = readLayout();
const layoutSubs = new Set<() => void>();
export function communityLayout(): CommunityLayout {
  return layout;
}
export function subscribeLayout(fn: () => void): () => void {
  layoutSubs.add(fn);
  return () => layoutSubs.delete(fn);
}
export function rememberLayout(patch: Partial<CommunityLayout>): void {
  layout = { ...layout, ...patch };
  if ("bar_hidden" in patch) barPicked = true;
  try {
    SecureStore.setItem(LAYOUT_KEY, JSON.stringify(barPicked ? { ...layout, bar_pick: true } : layout));
  } catch {
    /* يبقى في الذاكرة لهذه الجلسة */
  }
  for (const fn of layoutSubs) fn();
}

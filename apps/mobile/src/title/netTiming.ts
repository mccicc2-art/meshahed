/**
 * ====== 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — زمنُ الرحلة وحصّةُ الخادم لعلامات الفتح ======
 *
 * **لماذا ملفٌّ صغيرٌ مستقلّ**: هذا ما كان في `seed.ts` لصفحة العمل وحدَها (المهمّة ٣١٩)، والرئيسيّةُ والمجتمعُ والنقاشُ
 * والموسمُ تحتاجه الآن — ومساراتُها الثقيلة لا يقيسها الوكيلُ من خارجها (تطلب عضواً داخلاً)، فرقمُ الخادم لا يصل إلّا
 * من جوالات الأعضاء داخل علاماتهم. واستيرادُ `seed.ts` (يجرّ `SeasonAccordion` و`expo-image`) من الرئيسيّة لأجل خريطةٍ
 * ودالّتين كان سيقيّم صفحةَ العمل مع أوّل شاشة.
 *
 * 🔑 آخرُ رحلةٍ لكلِّ مفتاح: `rtt` (ms على الجوال، تشمل انتظارَ الرمز وإعادةَ المحاولة بعد 401) ومراحلُ `Server-Timing`
 * بأسمائها المختصرة. تُقرأ مرّةً خلال ١٥ ثانية ثمّ تُنسى، والقائمةُ مقصوصة. ترويسةٌ غائبة (خادمٌ أقدم) ⇒ `rtt` وحده.
 * ⚖️ أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ؛ وكلُّ مفتاحٍ هنا يجب أن يكون في `EXTRA_KEYS` في مسار القياس وإلّا سقط بصمت.
 */
type NetTiming = { at: number; extra: Record<string, number> };
const netTimes = new Map<string, NetTiming>();
const NET_MAX = 30;
const NET_FRESH_MS = 15_000;

/** مراحلُ مسار العمل ← مفاتيحُ العلامة (المهمّة ٣١٩): `stm` تفاصيلُ العمل · `strl` المقطع · `sme` حالتي · `sau` الهويّة · `spt` أجزاءُ الموسم */
export const TITLE_STAGES: Record<string, string> = { total: "srv", tmdb: "stm", trl: "strl", me: "sme", auth: "sau", parts: "spt" };
/** الموسمُ والمجتمعُ والنقاش: المجموعُ وحدَه — مراحلُها لم تُسمَّ بعد، ومفتاحٌ باسم مرحلةِ مسارٍ آخر يُقرأ خطأً */
export const TOTAL_ONLY: Record<string, string> = { total: "srv" };

/**
 * مراحلُ `Server-Timing` ← مفاتيحُ علامةٍ بحسب خريطتها — **المحلِّلُ الوحيد في التطبيق** (المراجعة المستقلّة لـPF-05: كانت ثلاثُ
 * نسخٍ تباعدت — الملفُّ الشخصيّ والبحثُ بالوصف لا يقبلان رقماً في الاسم). مرحلةٌ خارج الخريطة تُترك: مفتاحٌ باسم مرحلةِ مسارٍ
 * آخر يُقرأ خطأً.
 */
export function stagesOf(serverTiming: string | null, stages: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of (serverTiming ?? "").split(",")) {
    /* الأرقامُ في الاسم مقبولة: الرئيسيّةُ ترسل `wave1`/`wave2` */
    const m = /^\s*([a-z0-9]+)\s*;\s*dur=([0-9.]+)/.exec(part);
    const k = m ? stages[m[1]] : undefined;
    if (m && k) out[k] = Math.round(Number(m[2]));
  }
  return out;
}

function keepNet(key: string, rtt: number, serverTiming: string | null, stages: Record<string, string>) {
  const extra: Record<string, number> = { rtt: Math.round(rtt), ...stagesOf(serverTiming, stages) };
  netTimes.delete(key);
  netTimes.set(key, { at: performance.now(), extra });
  if (netTimes.size > NET_MAX) netTimes.delete(netTimes.keys().next().value as string);
}

/**
 * يبدأ الساعةَ الآن ويعيد `onTiming` لنداء `api`/`softGet` — تُنادى لحظةَ خروج الطلب لا قبله، فالرحلةُ رحلةُ هذا النداء.
 * (`api` لا يناديها إلّا مع ردٍّ ناجح: الفاشلُ لا يكتب رحلةً تُنسب لفتحٍ لاحق)
 */
export function timeNet(key: string, stages: Record<string, string> = TOTAL_ONLY): (serverTiming: string | null) => void {
  const t0 = performance.now();
  return (st) => keepNet(key, performance.now() - t0, st, stages);
}

/** أزمنةُ آخر رحلةٍ لهذا المفتاح إن كانت حديثة — مرّةً واحدة؛ ومن فتح من الكاش لا يسأل (لا رحلةَ تخصّه) */
export function takeNetOf(key: string): Record<string, number> | null {
  const n = netTimes.get(key);
  netTimes.delete(key);
  return n && performance.now() - n.at < NET_FRESH_MS ? n.extra : null;
}

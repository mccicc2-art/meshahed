import { episodeKey } from "./keys.ts";

/**
 * 🆕 T868 (أحمد ٨ ديسمبر «اشتغل على ٢») — **حلقاتُ الدورة الحاليّة من صفوفٍ قُرئت كلُّها**.
 *
 * كانت صفحةُ العمل تقرأ صفَّ المتابعة أوّلاً لتعرف لحظةَ بدء الإعادة، **ثمّ** تسأل عن الحلقات المشاهَدة بعدها — رحلتان
 * متتاليتان إلى القاعدة. الآن الرحلتان معاً، والحلقاتُ تأتي بوقت مشاهدتها، وهذا يطبّق شرطَ القاعدة نفسَه (`watched_at >= since`)
 * بعد وصولهما. ما شوهد قبل بدء الإعادة لا يُحسب تقدّماً في الدورة الحاليّة (القاعدةُ كما في `getWatchedForShow`).
 */
export type WatchedRow = { season_number: number; episode_number: number; watched_at: string | null };

/**
 * ⚠️ **المقارنةُ بالملّي ثانية** (`Date.parse`) والقاعدةُ بالمايكرو: تتطابقان لأنّ `rewatch_started_at` يُكتب بملّي ثانيةٍ كاملة
 * (`startRewatch` بـ`toISOString()` في `lib/actions.ts`). كاتبٌ جديدٌ يضعه بـ`now()` يُدخل حلقةً شوهدت قبله بأقلَّ من ملّي ثانية —
 * والافتراضُ نفسُه في `getWatchedKeysForShows`.
 */
export function watchedKeysSince(rows: readonly WatchedRow[], since: string | null): Set<string> {
  const from = since ? Date.parse(since) : NaN;
  const out = new Set<string>();
  for (const r of rows) {
    if (since) {
      /* كشرط القاعدة: وقتٌ مجهولٌ لا يقع «بعد» البدء، ووقتُ بدءٍ لا يُقرأ لا يُسقط شيئاً (المتابعةُ أهونُ من صفرٍ كاذب) */
      if (Number.isFinite(from)) {
        const at = r.watched_at ? Date.parse(r.watched_at) : NaN;
        if (!Number.isFinite(at) || at < from) continue;
      }
    }
    out.add(episodeKey(r.season_number, r.episode_number));
  }
  return out;
}

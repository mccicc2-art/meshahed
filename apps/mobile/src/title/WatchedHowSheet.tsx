import React, { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import type { TvTitlePayload } from "@/core/contracts/title";
import { episodeKey } from "@/core/keys";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { haptic } from "../haptics";
import { Chip } from "../library/Chip";
import { Sheet } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { WhenChoice, type SeasonChoice } from "./SeasonWhen";

/** ما يُرسل عند «احفظ» — شاشةُ العمل تكتبه بعد إغلاق الورقة (الورقةُ لا تحجز الإصبع حتى يردّ الخادم) */
export type HowPlan =
  | { whole: true; choice: SeasonChoice }
  | {
      whole: false;
      choice: SeasonChoice;
      /** الناقصُ وحدَه حتى الحلقة المختارة — ما شوهد قبله يبقى بتاريخه */
      add: { season: number; episode: number; runtime: number | null }[];
      /** ما بعد الحلقة المختارة وكان معلَّماً — «وصلتُ إلى» تعني ما بعدها لم يُشاهَد (D-1149 نفسُها) */
      remove: { s: number; e: number }[];
    };

/**
 * ============ 🆕 T988 — «كم شاهدت منه؟» (أحمد ١٢ ديسمبر: «في المسلسلات لازم إذا ضغطت يعطيني خيار شاهدت كامل أو جزء منه بحيث أقدر
 * أحدّد كم جزء خلصت» ثمّ «أ» «نفذ») ============
 *
 * تُفتح بلمس «لم أبدأ» أو «أشاهده» في صفّ الأفعال؛ و«شاهدته» المكتملُ يبقى قلّاباً يلغي المشاهدة كما كان.
 * - **كاملاً**: `show-watched` نفسُه — الناقصُ وحدَه يُكتب، ثمّ انبثاقُ التقييم كما كان.
 * - **جزءاً**: الموسمُ ثمّ آخرُ حلقةٍ وصلها — قاعدةُ «حتى هنا» في تبويب الحلقات (D-988): ما قبلها في موسمها وفي المواسم السابقة يُعلَّم،
 *   والخاصّاتُ (الموسم ٠) لا تُمسّ، ونافذةُ الموسم من `first_episode` (الترقيمُ المطلق، D-603).
 * - **التاريخ**: زرُّ «شاهدته: اليوم» نفسُه في ورقة التقييم (`WhenChoice`) — ويُطبَّق على ما عُلّم الآن وحدَه.
 * ⚖️ عائلتا التحكّم وحدهما: `Segmented` لـ«كاملاً / جزءاً» (لا بطاقتان كما في الصورة — بطاقةُ اختيارٍ شكلٌ ثالثٌ في النظام)، و`Chip`
 * للمواسم والحلقات. والورقةُ هي `Sheet` الواحدة.
 */
export function WatchedHowSheet({
  show,
  watched,
  onClose,
  onSave,
}: {
  show: TvTitlePayload;
  watched: Set<string>;
  onClose: () => void;
  onSave: (plan: HowPlan) => void;
}) {
  const { t } = useApp();
  /** المواسمُ العاديّةُ التي بُثّ منها شيء، بنوافذ حلقاتها */
  const seasons = useMemo(
    () =>
      show.seasons
        .filter((s) => s.season_number > 0 && Math.min(s.aired, s.episode_count) > 0)
        .map((s) => ({ n: s.season_number, first: s.first_episode ?? 1, count: Math.min(s.aired, s.episode_count) })),
    [show.seasons],
  );
  const started = show.me.watched_count > 0;
  const [whole, setWhole] = useState(!started || !seasons.length);
  /**
   * الافتراضُ حيث يقف فعلاً: **أبعدُ حلقةٍ شوهدت** (لا أوّلُ موسمٍ ناقص — حلقةٌ فاتته في الموسم الأوّل كانت تجعل الافتراضَ هناك فيُزيل
   * «احفظ» علامةَ ما بعدها، مراجعةُ الوكيل). لم يبدأ ⇒ أوّلُ حلقةٍ في أوّل موسم.
   */
  const start = useMemo(() => {
    for (let k = seasons.length - 1; k >= 0; k--) {
      const s = seasons[k]!;
      for (let i = s.count - 1; i >= 0; i--) if (watched.has(episodeKey(s.n, s.first + i))) return { s: s.n, e: s.first + i };
    }
    return seasons[0] ? { s: seasons[0].n, e: seasons[0].first } : null;
  }, [seasons, watched]);
  const [season, setSeason] = useState<number | null>(start?.s ?? null);
  const [episode, setEpisode] = useState<number | null>(start?.e ?? null);
  const [choice, setChoice] = useState<SeasonChoice>({ kind: "now" });
  const cur = seasons.find((s) => s.n === season) ?? null;
  /** موسمٌ طويلٌ (ترقيمٌ مطلقٌ بمئات الحلقات، D-603): الحلقاتُ مئةً مئة — لا ألفُ زرٍّ في الورقة */
  const PAGE = 100;
  /* −١ = صفحةُ الحلقة المختارة (الافتراض) حتى يلمس صفحةً بنفسه */
  const [page, setPage] = useState(-1);
  const pageOf = (s: { first: number }, e: number) => Math.floor((e - s.first) / PAGE);
  const pageNow = cur ? Math.max(0, page === -1 ? (episode != null ? pageOf(cur, episode) : 0) : page) : 0;

  const plan = useMemo((): HowPlan | null => {
    if (whole) return { whole: true, choice };
    if (!cur || episode == null) return null;
    const runtime = show.episode_run_time;
    const add: { season: number; episode: number; runtime: number | null }[] = [];
    for (const s of seasons) {
      if (s.n > cur.n) break;
      for (let i = 0; i < s.count; i++) {
        const e = s.first + i;
        if (s.n === cur.n && e > episode) break;
        if (!watched.has(episodeKey(s.n, e))) add.push({ season: s.n, episode: e, runtime });
      }
    }
    const remove: { s: number; e: number }[] = [];
    for (const k of watched) {
      const [ks, ke] = k.split(":").map(Number);
      if (!Number.isFinite(ks) || !Number.isFinite(ke) || ks === 0) continue;
      if ((ks === cur.n && ke > episode) || ks > cur.n) remove.push({ s: ks, e: ke });
    }
    return { whole: false, choice, add, remove };
  }, [whole, cur, episode, seasons, watched, choice, show.episode_run_time]);

  /* لا شيءَ يتغيّر (وصل حيث هو) ⇒ «احفظ» يُغلق فقط — ولا طلبَ فارغ. والتاريخُ وحدَه لا يُعدّ تغييراً: يُطبَّق على ما عُلّم الآن، ولا شيءَ عُلّم */
  const nothing = !!plan && !plan.whole && !plan.add.length && !plan.remove.length;

  return (
    <Sheet title={t.howMuchTitle} onClose={onClose} scroll>
      <View style={{ paddingBottom: 8, gap: 18 }}>
        {seasons.length ? (
          <Segmented
            items={[
              { id: "whole", label: t.howMuchWhole },
              { id: "part", label: t.howMuchPart },
            ]}
            value={whole ? "whole" : "part"}
            onChange={(v) => {
              haptic.pick();
              setWhole(v === "whole");
            }}
          />
        ) : null}
        {whole ? (
          <Text size={13} muted style={{ textAlign: "center" }}>{t.epCountNoun(show.aired_total)}</Text>
        ) : (
          <View style={{ gap: 12 }}>
            <Text size={15} weight="800">{t.howMuchReached}</Text>
            {seasons.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {seasons.map((s) => (
                  <Chip
                    key={s.n}
                    size="md"
                    label={t.seasonLabel(s.n)}
                    active={season === s.n}
                    onPress={() => {
                      haptic.pick();
                      setSeason(s.n);
                      /* موسمٌ آخر: الافتراضُ آخرُ حلقةٍ شوهدت فيه، أو أوّلُها */
                      let last = s.first;
                      for (let i = 0; i < s.count; i++) if (watched.has(episodeKey(s.n, s.first + i))) last = s.first + i;
                      setEpisode(last);
                      setPage(pageOf(s, last));
                    }}
                  />
                ))}
              </ScrollView>
            ) : null}
            {cur && cur.count > PAGE ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {Array.from({ length: Math.ceil(cur.count / PAGE) }, (_, k) => k).map((k) => (
                  <Chip
                    key={k}
                    /* علامةُ اتّجاهٍ يساريّة حول الشَّرطة: المدى «1–100» يُقرأ كما هو في سطرٍ عربيّ ولا ينقلب «100–1» */
                    label={`\u200E${cur.first + k * PAGE}\u200E–\u200E${cur.first + Math.min(cur.count, (k + 1) * PAGE) - 1}\u200E`}
                    active={pageNow === k}
                    onPress={() => {
                      haptic.pick();
                      setPage(k);
                    }}
                  />
                ))}
              </ScrollView>
            ) : null}
            {cur ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {Array.from({ length: Math.min(PAGE, cur.count - pageNow * PAGE) }, (_, i) => cur.first + pageNow * PAGE + i).map((e) => (
                  <Chip
                    key={e}
                    size="md"
                    label={String(e)}
                    /* ما قبل المختارة مضيءٌ أيضاً: المدى «حتى هنا» يُرى بعينه */
                    active={episode != null && e <= episode}
                    onPress={() => {
                      haptic.pick();
                      setEpisode(e);
                    }}
                    a11yLabel={t.howMuchUpTo(cur.n, e)}
                  />
                ))}
              </View>
            ) : null}
            {cur && episode != null ? (
              <Text size={12.5} muted style={{ textAlign: "center" }}>
                {plan && !plan.whole && plan.remove.length ? `${t.howMuchUpTo(cur.n, episode)} · ${t.howMuchDropLater}` : t.howMuchUpTo(cur.n, episode)}
              </Text>
            ) : null}
          </View>
        )}
        <WhenChoice value={choice} onChange={setChoice} />
        <Button
          label={t.seasonWhenSave}
          disabled={!plan}
          onPress={() => {
            if (!plan) return;
            if (nothing) return onClose();
            onSave(plan);
          }}
        />
      </View>
    </Sheet>
  );
}

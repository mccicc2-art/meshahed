import React, { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { write } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
import { Sheet } from "../library/Sheet";
import { OptionList, OptionRow } from "../settings/ui";
import type { SeasonDatesBody, SeasonDatesResult } from "@/core/contracts/track";

/** ما عُلّم للتوّ: الحلقاتُ بأعيانها (ومواسمُها تُشتقّ منها) */
export type WhenTarget = { episodes: { s: number; e: number }[] };

/** حدُّ الفعل في الخادم (`backdateSeasonWatches`): ستّون موسماً في الطلب — ما زاد يُرسل دفعاتٍ متتالية لا يُقصّ صامتاً */
const SEASONS_PER_CALL = 60;

/**
 * ============ 🆕 T649 — «متى شاهدتها؟» في التطبيق (أحمد ٢٩ نوفمبر — «١ أ») ============
 *
 * أحمد بلقطة تقريره: «حددت اني شاهدت هاوس اوف دراجون الموسم كامل لكن ليس اليوم شفتها في وقتها — هذي الميزة كانت موجودة في المتصفح
 * ليه ماهي موجوده في التطبيق؟». ورقةُ الويب `SeasonDateSheet` (D-798/D-802) بقواعدها:
 * - **السؤالُ بعد الفعل لا قبله**: التأشيرُ وقع، والورقةُ تصحّح التاريخَ ولا تحجز الإصبع؛ ومن أغلقها بلا اختيارٍ بقي على تاريخ اليوم.
 * - **الصحُّ يفتح على «الآن»** — الحالُ الحقيقيّةُ عند الفتح — ولمسُها تُغلق الورقة.
 * - **لا تظهر لحلقةٍ واحدة ولا عند الإلغاء**: «الموسم كامل» و«شاهدته» للمسلسل كلِّه («١ أ»).
 * - **ولا يُمسّ إلّا ما عُلّم للتوّ** (المراجعة الثانية): «شاهدته» يضيف الناقصَ وحدَه، وما شوهد قبله أسبوعاً بأسبوع يبقى بتاريخه —
 *   فالطلبُ يحمل الحلقاتِ بأعيانها (`track/season-dates` ← `backdateSeasonWatches`).
 * ⚖️ الورقةُ الواحدة (`Sheet`) وصفوفُ الخيار نفسُها (`OptionList`/`OptionRow`) — لا شكلَ ثالث. والحصيلةُ تُقال بالعدد في إشعار الشاشة
 * بعد الإغلاق. وتُغلق ولو كان الطلبُ جارياً: يكمل وحدَه ويقول حصيلتَه.
 */
export function WhenSheet({
  showTmdbId,
  target,
  onClose,
  onDone,
}: {
  showTmdbId: number;
  target: WhenTarget;
  onClose: () => void;
  /** الحصيلة: كم حلقةً أخذت تاريخَ عرضها (صفرٌ = لا شيءَ تغيّر)، أو `null` إن فشل الطلب */
  onDone: (updated: number | null) => void;
}) {
  const { t, tokens } = useApp();
  const [busy, setBusy] = useState(false);
  const seasons = [...new Set(target.episodes.map((x) => x.s))].sort((a, b) => a - b);
  const title = seasons.length > 1 ? t.seasonWhenTitleMany : t.seasonWhenTitle;

  const aired = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let updated = 0;
      for (let i = 0; i < seasons.length; i += SEASONS_PER_CALL) {
        const part = seasons.slice(i, i + SEASONS_PER_CALL);
        const keep = new Set(part);
        const body: SeasonDatesBody = { showTmdbId, seasons: part, episodes: target.episodes.filter((x) => keep.has(x.s)) };
        updated += (await write<SeasonDatesResult>("/api/v1/track/season-dates", body)).updated;
      }
      onDone(updated);
    } catch {
      onDone(null);
    } finally {
      setBusy(false);
      onClose();
    }
  };

  return (
    <Sheet title={title} onClose={onClose}>
      <View style={{ paddingBottom: 8, gap: 12 }}>
        <Text size={12} muted style={{ lineHeight: 19 }}>{t.seasonWhenHint}</Text>
        <OptionList>
          <OptionRow selected={false} title={t.seasonWhenAired} subtitle={t.seasonWhenAiredHint} onSelect={() => void aired()} disabled={busy} />
          <OptionRow selected title={t.seasonWhenNow} subtitle={t.seasonWhenNowHint} onSelect={onClose} onReselect={onClose} disabled={busy} />
        </OptionList>
        {/* الكتابةُ تقرأ مواسمَ TMDB أوّلاً (ثانيةٌ أو اثنتان): ما يدلّ أنّ اللمسةَ وصلت */}
        <View style={{ height: 20, alignItems: "center", justifyContent: "center" }}>{busy ? <ActivityIndicator size="small" color={tokens.muted} /> : null}</View>
      </View>
    </Sheet>
  );
}

import React, { useState } from "react";
import { View } from "react-native";
import { useApp } from "../state";
import { Button } from "../ui";
import { Sheet } from "../library/Sheet";
import { SeasonWhen, commitSeasonDates, useSeasonWhen, type WhenTarget } from "./SeasonWhen";

export type { WhenTarget } from "./SeasonWhen";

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
 *
 * 🆕 T925 (أحمد ١١ ديسمبر «س٥١ د»): السؤالُ نفسُه في ورقة التقييم حين تصعد (`ReviewSheet` → `seasonWhen`)، وهذه الورقةُ له وحدَه
 * حين لا تقييمَ يُسأل — «الموسم كامل» لموسمٍ ليس الأخير، أو لمن قيّم. القسمُ واحد (`SeasonWhen`): اليوم · وقت عرضه · تاريخ آخر
 * للكلّ، وسطرٌ لكلّ موسم، و«احفظ» يرسل ما اختير. الإغلاقُ بلا حفظٍ يُبقي تاريخَ اليوم كما كان.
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
  /** الحصيلة: كم حلقةً تغيّر تاريخُها (صفرٌ = لا شيءَ تغيّر)، أو `null` إن فشل الطلب */
  onDone: (updated: number | null) => void;
}) {
  const { t } = useApp();
  const sw = useSeasonWhen(target);
  const [busy, setBusy] = useState(false);
  const title = sw.seasons.length > 1 ? t.seasonWhenTitleMany : t.seasonWhenTitle;
  const save = async () => {
    if (busy) return;
    if (!sw.dirty) return onClose();
    setBusy(true);
    try {
      onDone(await commitSeasonDates(showTmdbId, sw));
    } catch {
      onDone(null);
    } finally {
      setBusy(false);
      onClose();
    }
  };
  return (
    <Sheet title={title} onClose={onClose} scroll>
      <View style={{ paddingBottom: 8, gap: 18 }}>
        <SeasonWhen state={sw} disabled={busy} heading={false} />
        <Button label={t.seasonWhenSave} busy={busy} onPress={() => void save()} />
      </View>
    </Sheet>
  );
}

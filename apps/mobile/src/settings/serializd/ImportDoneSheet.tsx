import React from "react";
import { View } from "react-native";
import { useApp } from "../../state";
import { Text, Button } from "../../ui";
import { Icon } from "../../icons";
import { radius } from "../../theme";
import { Sheet } from "../../library/Sheet";
import { num } from "@/core/i18n";

/**
 * ====== 🆕 T881 — ورقةُ الحصيلة بعد استيرادٍ بلا ملف (التصميم «ب» — خالد ٩ ديسمبر) ======
 *
 * كانت حصيلةُ Serializd تُعرض في ورقة رفع الملفات بعنوانها وشرحها وزرِّ «اختر ملفاً» — وSerializd لا ملفَّ فيه (تسجيلُ خالد: ضغطةٌ
 * بعد الاستيراد فتحت منتقيَ الملفّات). فالخاتمةُ ورقتُها: علامةُ نجاح، «وصلت مكتبتك من …»، ومربّعاتُ الأعداد، وزرُّ «تم» وحده
 * (بلا «افتح مكتبتي» — قرارُه).
 * ⚖️ **ما فيه عددٌ وحدَه يظهر** · أربعةُ مربّعاتٍ شبكةُ اثنين في اثنين (رقمُ حلقاتِ مكتبةٍ كبيرة خمسُ خانات)، وثلاثةٌ فأقلّ صفٌّ واحد.
 * ⚖️ اليوم لـSerializd وحدَه («حالياً خلها بس لسيرياليزد»)؛ وُضعت عامّةً (العنوانُ والأعدادُ من المنادي) لأنّ خالداً يريدها لكلِّ
 * استيرادٍ لاحقاً — تذكيرُ الجمعة ١١ ديسمبر.
 */
export type DoneCounts = { shows: number; episodes: number; movies: number; reviews: number };

export function ImportDoneSheet({ title, counts, notes, onClose }: { title: string; counts: DoneCounts; notes?: string[]; onClose: () => void }) {
  const { t, tokens, locale } = useApp();
  const tiles = (
    [
      [counts.shows, t.importTileShows],
      [counts.episodes, t.importTileEpisodes],
      [counts.movies, t.importTileMovies],
      [counts.reviews, t.importTileReviews],
    ] as const
  ).filter(([n]) => n > 0);
  const grid = tiles.length === 4;

  return (
    <Sheet
      title={title}
      onClose={onClose}
      header={
        /* إزاحةٌ بعرض زرّ الإغلاق المجاور: العلامةُ والعنوانُ في وسط الورقة لا وسطِ ما بقي منها */
        <View style={{ flex: 1, alignItems: "center", gap: 12, paddingTop: 4, marginStart: 48 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: tokens.success, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check-line" size={28} color="#fff" />
          </View>
          <Text size={18} weight="800" style={{ textAlign: "center" }}>{title}</Text>
        </View>
      }
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {tiles.map(([n, label]) => (
          <View
            key={label}
            /* المربّعُ يُقرأ جملةً واحدة («٥١١ حلقات») لا رقماً ثمّ كلمة */
            accessible
            accessibilityLabel={`${num(n, locale)} ${label}`}
            style={{
              /* شبكةٌ: نصفُ العرض لكلِّ مربّع · صفٌّ: يتقاسمون العرض */
              flexBasis: grid ? "48%" : 0,
              flexGrow: 1,
              borderRadius: radius.card,
              backgroundColor: tokens.surface2,
              paddingVertical: 14,
              alignItems: "center",
              gap: 2,
            }}
          >
            {/* رقمُ حلقاتِ مكتبةٍ كبيرة خمسُ خاناتٍ في ثلث العرض: يصغر ليتّسع ولا يُقصّ */}
            <Text size={grid ? 26 : 24} weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{num(n, locale)}</Text>
            <Text size={12} muted numberOfLines={1}>{label}</Text>
          </View>
        ))}
      </View>
      {(notes ?? []).map((n) => (
        <Text key={n} size={12} muted style={{ marginTop: 12, lineHeight: 19 }}>{n}</Text>
      ))}
      <View style={{ marginTop: 16 }}>
        <Button label={t.doneLabel} onPress={onClose} />
      </View>
    </Sheet>
  );
}

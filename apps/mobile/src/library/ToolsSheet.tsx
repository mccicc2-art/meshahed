import React from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Sheet } from "./Sheet";
import { SYSTEM_FONT_CAP } from "../fontScale";

/**
 * ====== أدواتُ المكتبة — نسخةُ `LibraryToolsSheet.tsx` (الويب) ======
 * (Phase 11 · B4 — B0 §٣.١ V6 · 🆕 D-947: تبويبُ «عرض» كاملاً)
 *
 * البحثُ (حقلٌ `min-h-11 bg-surface-2 border rounded-control ps-9`، الرمزُ في طرفه، **Enter يقول «تمّ»**) ثمّ الترتيبُ
 * **مقسّماً لا قائمةً** (D-076) — للأعمال وحدَها (البحثُ لغةُ عناوين)، فزرُّ الورقة يغيب في «فنّانون» و«قوائم».
 * 🗑️ T724 — **لوحُ «عرض» خرج** (أحمد ٣ ديسمبر: «احذف عرض من مكتبتي واكتشف والمجتمع»، «١أ»): ترتيبُ التبويبات وإخفاؤها
 * وصفوفُ الصفحة صارت في الإعدادات › «تخصيص» (تبويبُ «مكتبتي») — إعدادُ شكلٍ يُضبط مرّةً لا أداةٌ في كلِّ زيارة.
 *
 * ما لم يُنقل مُعلَن: تحريرُ شرط القائمة الذكيّة (`?edit=` — بابٌ في الويب).
 */
export type LibrarySort = "smart" | "added" | "title" | "progress";

export function ToolsSheet({
  q,
  onQ,
  sort,
  onSort,
  onClose,
}: {
  q: string;
  onQ: (v: string) => void;
  sort: LibrarySort;
  onSort: (s: LibrarySort) => void;
  onClose: () => void;
}) {
  const { t, tokens } = useApp();
  const sorts: { id: LibrarySort; label: string }[] = [
    { id: "smart", label: t.sortSmart },
    { id: "added", label: t.sortAdded },
    { id: "title", label: t.sortTitle },
    { id: "progress", label: t.sortProgress },
  ];
  return (
    <Sheet title={t.libraryToolsTitle} onClose={onClose}>
      <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 20 }}>
          <View>
            <Text size={12} weight="700" muted style={{ marginBottom: 8 }}>{t.librarySearchGroup}</Text>
            <View style={{ position: "relative", justifyContent: "center" }}>
              <View pointerEvents="none" style={{ position: "absolute", start: 12, zIndex: 1 }}>
                <Icon name="search" size={16} color={tokens.muted} />
              </View>
              <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
                value={q}
                onChangeText={onQ}
                onSubmitEditing={onClose}
                returnKeyType="search"
                placeholder={t.searchLibrary}
                placeholderTextColor={tokens.muted}
                autoCorrect={false}
                style={{
                  minHeight: 44,
                  backgroundColor: tokens.surface2,
                  borderWidth: 1,
                  borderColor: tokens.border,
                  borderRadius: radius.control,
                  paddingStart: 36,
                  paddingEnd: 12,
                  paddingVertical: 10,
                  fontSize: 16,
                  color: tokens.fg,
                  textAlign: "left",
                }}
              />
            </View>
          </View>
          <View>
            <Text size={12} weight="700" muted style={{ marginBottom: 8 }}>{t.librarySortGroup}</Text>
            <Segmented
              items={sorts.map((s) => ({ id: s.id, label: s.label }))}
              value={sort}
              onChange={(v) => {
                onSort(v as LibrarySort);
                onClose();
              }}
            />
          </View>
        </View>
      </ScrollView>
    </Sheet>
  );
}

/**
 * العائلةُ المقسّمة الواحدة (`segmentedItem`): خطٌّ سفليٌّ ٣ بلون التمييز على `--divider`.
 *
 * 🆕 **صفوفُ الفلاتر كلُّها بها** (أحمد ٢٦ نوفمبر، استوديو المشاركة «ت٥أ» و«ق٣أ»: «هذا التصميم ما ابغا اشوفه … في اي مكان
 * بالتطبيق» عن كبسولات الفلترة الصفراء): صفُّ فلترٍ يُختار منه واحدٌ صار هذه العائلة، والرقاقةُ (`Chip`) بقيت للأزرار وحدَها
 * («ادعُ» · «احفظ» · «قائمة تشغيل») ولخياراتٍ متعدّدةٍ تلتفّ في ورقة. **وليست عائلةً ثالثة**: `scroll` الشكلُ نفسُه بعرض كلماته
 * يتمرّر أفقيّاً حين تكثر الخانات (النطاقاتُ الخمسة في البحث والسجلّ)، والخطُّ الرماديُّ يمتدّ تحت الصفّ كلِّه.
 */
export function Segmented({
  items,
  value,
  onChange,
  scroll,
  inset = 0,
  bare,
  dense,
}: {
  /** 🆕 T630 — `count`: رقمٌ قبل الكلمة **نصّاً أخاً لا داخلَ النصّ** (أحمد ٢٩ نوفمبر بلقطة «12 يتابعونني»: «الخط فيها ماهو واضح») —
      رقمٌ لاتينيٌّ أوّلَ نصٍّ واحدٍ بخطّين كان يقصّ الآيفونُ أسفلَ حروفه العربيّة، كتبويبات الملفّ («النشاط 295») يُرسمان أخوين */
  items: { id: string; label: string; count?: string }[];
  value: string;
  onChange: (v: string) => void;
  /** بعرض الكلمات ويتمرّر أفقيّاً — لصفٍّ تكثر خاناته أو تطول */
  scroll?: boolean;
  /** حشوُ البداية والنهاية داخل التمرير (صفٌّ يمتدّ إلى حافّة الشاشة ويبدأ محاذياً للصفحة) */
  inset?: number;
  /** بلا خطِّه السفليّ — صفٌّ أوسعُ يحمل الخطَّ ويضمّه وزرّاً بجانبه (`segmentedTrackBare` في الويب) */
  bare?: boolean;
  /** 🆕 T585 — مقاسٌ صغيرٌ للعائلة نفسِها بارتفاع الرقاقة الصغيرة (~٢٦): لسطرٍ داخل قسمٍ لا لرأس صفحة (أحمد ٢٧ نوفمبر على صفّ
     المنشأ في «السينما»: «ابغى ارتفاع الحالي مثل القديم .. ماخذ ارتفاع زياده»). الخطُّ الأصفر والفاصلُ كما هما، وتبقى مساحةُ
     اللمس ٤٤ بـ`hitSlop` لأنّ الشكلَ وحدَه صغُر */
  dense?: boolean;
}) {
  const { tokens } = useApp();
  const pad = dense ? { paddingTop: 2, paddingBottom: 5 } : { paddingVertical: 10 };
  const cells = items.map((s) => {
    const on = value === s.id;
    return (
      <Pressable
        key={s.id}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(s.id)}
        hitSlop={dense ? { top: 10, bottom: 10 } : undefined}
        style={scroll || bare ? { alignItems: "center", paddingHorizontal: 12, ...pad } : { flex: 1, alignItems: "center", paddingHorizontal: 8, ...pad }}
      >
        {s.count ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "100%" }}>
            <Text size={dense ? 13 : 14} weight="600" color={on ? tokens.fg : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{s.count}</Text>
            <Text size={dense ? 13 : 14} weight="600" color={on ? tokens.fg : tokens.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{s.label}</Text>
          </View>
        ) : (
          <Text size={dense ? 13 : 14} weight="600" color={on ? tokens.fg : tokens.muted} numberOfLines={1}>{s.label}</Text>
        )}
        {on ? (
          <View style={{ position: "absolute", bottom: -1, left: scroll || bare ? 6 : 0, right: scroll || bare ? 6 : 0, height: 3, borderTopLeftRadius: 999, borderTopRightRadius: 999, backgroundColor: tokens.accent }} />
        ) : null}
      </Pressable>
    );
  });
  if (bare) {
    return (
      <View style={{ flexDirection: "row" }} accessibilityRole="radiogroup">
        {cells}
      </View>
    );
  }
  if (scroll) {
    return (
      <View style={{ borderBottomWidth: 1, borderBottomColor: tokens.divider }} accessibilityRole="radiogroup">
        <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: inset }} keyboardShouldPersistTaps="handled">
          {cells}
        </ReadingRow>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider }} accessibilityRole="radiogroup">
      {cells}
    </View>
  );
}

/* 🆕 T450 — **سقط `Switch` (٣٦×٢٠)**: كان مفتاحاً ثانياً بجانب `SwitchPill` الإعدادات (٤٤×٢٦) — عائلتان لشيءٍ واحد
   (القاعدة ٣). الأوراقُ الثلاث (الأدوات · فلاتر «اكتشف» · أدوات المجتمع) ترسم `SwitchPill` نفسَه الآن. */

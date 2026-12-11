"use client";

import { useState } from "react";
import { getDict, type Locale } from "@/core/i18n";
import { dirOf } from "@/core/dir";
import { Icon } from "./Icon";
import { ReviewMarkup } from "./ReviewMarkup";

/**
 * **حاجبُ الحرق** (D-261، قرارُ أحمد: «وصفُ TMDB خلف حاجب حرق»).
 *
 * **ولماذا زرٌّ يكشف، لا ضبابٌ يُمسح:** التمويهُ البصريّ (`blur`) يعِد
 * بما لا يفي — النصُّ في المستند، **يقرؤه المحدِّد ونسخُ الصفحة وقارئُ
 * الشاشة**، ومن مرّر إصبعَه فوقه لمحه. **وحاجبٌ يُرى منه شيءٌ ليس
 * حاجباً** (D-063: الغيابُ أصدق من البديل). فالنصُّ **غيرُ مُصيَّرٍ
 * أصلاً** حتى تُطلب رؤيتُه.
 *
 * **والزرُّ يقول فعلَه لا خوفَه** («اعرض الحرق» لا «تحذير: حرق») —
 * D-181: جملةُ الحالة فعلٌ لا اعتذار. **وسببُه سطرٌ صغيرٌ بجانبه** يُقال
 * مرّةً ولا يُكرَّر.
 *
 * ⚠️ **ولا كشفَ يعود مغلقاً بنفسه**: من كشف فقد قرّر — **و«تراجَع بعد»
 * لا «أكِّد قبل»** (D-047)، فزرُّ الإخفاء يبقى في مكانه.
 */
export function SpoilerText({
  text,
  locale,
  note,
  children,
  forceOpen = false,
}: {
  text: string;
  locale: Locale;
  /**
   * **سببُ الحجب — ويختلف باختلاف من حجب** (D-271): **مشاركةُ عضوٍ تُحجب
   * لأنه هو أعلنها** فيُقال «حدَّده كاتبُه» — **وسطرٌ يقول «يكشف أحداثَ
   * الحلقة» فوق كلام إنسانٍ يعِد بما لا يعرفه أحد** (D-216).
   *
   * ⚖️ **وسقط الافتراضيُّ في D-287** (طلبُ أحمد على لقطة نشرة: «هذي
   * العبارة احذفها، مو لازم تشرح»): كانت النشرةُ تقول «يكشف أحداثَ
   * الحلقة» **بجانب زرٍّ مكتوبٌ عليه «اعرض الحرق»** — **وكلمةٌ تكرّر ما
   * قرأه القارئُ للتوّ ضجيج** (D-224).
   * **فبلا `note` لا سطرَ أصلاً، والغيابُ هو الافتراض** (D-063).
   */
  note?: string;
  /**
   * 🆕 **ما يُكشف مع النصّ** (D-298) — **صورةُ المشاركة اليوم.**
   *
   * **ولا يُرسم قبل الكشف ولا يُضبَّب**: نفسُ حكم النصّ حرفاً (D-063:
   * حاجبٌ لا ضباب) — **وصورةٌ مضبَّبةٌ تحت كلامٍ محجوب تكشف نصفَ ما
   * سُتر**، **والحرقُ في صورةٍ أسرعُ وصولاً منه في جملة.**
   * ⚠️ **وهو `prop` اختياريٌّ لا مكوّنٌ ثانٍ** (D-234/D-284).
   */
  children?: React.ReactNode;
  /** 🆕 D-1495 — «حرق الأحداث» مفعّلٌ في رأس الغرفة: مكشوفٌ بلا ضغطة (والزرُّ يبقى لمن أراد إخفاءَه وحدَه) */
  forceOpen?: boolean;
}) {
  const t = getDict(locale);
  const [toggled, setShown] = useState(false);
  const shown = forceOpen ? !toggled : toggled;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-expanded={shown}
        className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--divider)] px-3 py-1.5 text-12 text-muted transition hover:text-accent hover:border-[color:var(--accent)] active:bg-surface-2"
      >
        <Icon name={shown ? "eye-off" : "eye"} size={14} className="shrink-0" />
        <span>{shown ? t.spoilerHide : t.spoilerShow}</span>
      </button>

      {/* **السببُ بجانب الزرّ لا فوق النصّ** — ويسقط متى ظهر النصّ،
          **ويسقط كلَّه متى لم يكن للحجب سببٌ يُقال** (D-287) */}
      {!shown && note && (
        <span className="ms-2 align-middle text-12 text-muted/70">{note}</span>
      )}

      {/* ⚠️ **غيرُ مُصيَّرٍ حتى يُطلب** — لا `hidden` ولا `blur` */}
      {shown && (
        <div className="mt-2 border-s-2 border-[color:var(--divider)] ps-3">
          {text && (
            <p
              dir={dirOf(text)}
              className="fs-content text-14 leading-relaxed text-foreground/80 whitespace-pre-line"
            >
              {/* 🆕 T924 — الرأيُ المحجوبُ كلُّه يُرى بتنسيقه بعد كشفه */}
              <ReviewMarkup text={text} locale={locale} />
            </p>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

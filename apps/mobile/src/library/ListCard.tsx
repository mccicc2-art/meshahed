import React, { useEffect, useRef, useState } from "react";
import { I18nManager, PixelRatio, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { SYSTEM_FONT_CAP, useFontScale } from "../fontScale";
import { MarqueeText } from "./MarqueeText";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { radius, tokensOf, type Tokens } from "../theme";
import { Icon } from "../icons";
import { posterFor } from "../poster";
import { avatarSource } from "../avatarSource";
import { qk, queryClient, write } from "../api";
import { haptic } from "../haptics";
import type { LikeListBody, SaveListBody } from "@/core/contracts/library";
import { compactNum, num } from "@/core/i18n";
import { themeById, themeScheme } from "@/core/themes";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { Chip } from "./Chip";
import { focusReviewsNext } from "../list/focusReviews";
import { LinkSharePreview } from "../share/LinkSharePreview";
import { useLayout, useTabletUI } from "../layout";

/**
 * ====== بطاقةُ القائمة — نسخةُ `ListCardShell` (الويب، D-677) بالبكسل ======
 * (D-947 — تبويبُ «قوائم» أصليّاً)
 *
 * 🔑 **تشريحُ البطاقة كما رسمه أحمد** (D-677): الملصقاتُ الثلاثة (أو الغلافُ
 * المختار) **أرضيّةُ البطاقة كلِّها من جهة النهاية**، حجابٌ بلون السطح من جهة
 * البداية يذوب إلى الصفر عند ٦٠٪ (D-686 — «خلّه ذكيّ حول الكلام»)، الاسمُ
 * عريضاً بسطرين، وجهُ الصاحب واسمُه، سطرُ العدّ، **وشريطُ الحال في القاع**:
 * ♥ الحفظ · 💬 الآراء · ★ التقييم — والصفرُ لا يُطبع (T602 أعاد D-219) — **ورقاقةُ التشغيل في طرفه** (D-674).
 *
 * 📐 المقاسات بأسماء الويب: `rounded-2xl` ١٤ (`--radius-card`) · `min-h-[10.5rem]` ١٦٨ · حشوة
 * `p-3.5` ١٤ · الاسم `text-15 font-bold` · السطور `text-12` · الملصقاتُ `w-[72%]`
 * · الرقاقة `h-7 ps-3 pe-1.5 text-12 font-bold` · هالةُ العنقود `rounded-full
 * bg-surface/70 px-2 py-1`.
 *
 * 🔑 **والحجابُ صورةٌ ألفا تُلوَّن بلون أرضيّة البطاقة** (`tintColor`، `bg` منذ D-1081) — **فيصحّ في
 * `daylight` من الرمز لا من رقمٍ أصمّ**، ويُقلب في RTL لأنّ اتّجاهَه اتّجاهُ
 * القراءة (القاعدة ١٧). لا حزمةَ تدرّجٍ جديدة (وصفةُ `poster-veil` نفسُها).
 */
/* 🆕 D-1135 — **حجابان بالثيم** (أحمد بصورتين معتمدتين: «اعتمد ذي الثنتين للدارك وللنهاري»، بعد «السواد مغطّي
   عالبوستر .. جرّبت نهاري وجاي مزعج»). كان حجاباً واحداً صلباً حتى ٣٠٪ يذوب إلى الصفر عند ٦٠٪ — فيأكل الملصقَ الأوّل
   في الداكن ويصير ضباباً أبيضَ ساطعاً في «النهاري».
   • الداكن: الملصقاتُ في مكانها (`72%` من النهاية)، والحجابُ صلبٌ على عمود الكلام وحده (٠–٢٧٪) ثمّ **شبهُ شفّاف** فوقها:
     ٥٥٪ عند ٢٩٪ · ٣٥٪ عند ٤٢٪ · صفرٌ عند ٦٠٪.
   • الفاتح: **الملصقاتُ على البطاقة كلِّها**، والحجابُ أبيضُ ٧٥٪ لا صلب (٠–٣٠٪) · ٤٠٪ عند ٤٥٪ · صفرٌ عند ٦٠٪ — شيءٌ
     تحت الكلام يكسر سطوعَ الأبيض، وهو ما طلبه («الأبيض ساطع جدّاً، خلّه أخفّ»).
   كلاهما ألفا تُلوَّن بـ`tokens.bg` كما كان (D-1081)، ويُقلبان في RTL. */
/* ⚖️ 🆕 D-1257 — **البطاقةُ داكنةٌ في «النهاري» أيضاً** (أحمد بلقطة، ٣ أكتوبر ٢٠٢٦: «الأبيض وهو مغطّي عالعمل مزعج شوي»؛
   عُرض عليه تخفيفُ الحجاب إلى ٦٠٪ بصورة فاختار الثالث: «نفّذ 3») — ينقض شطرَ «الفاتح» من D-1135 بكلمة صاحبه.
   الحجابُ الأبيضُ فوق صورةٍ يبقى ضباباً مهما خُفِّف، وتخفيفُه يُضعف سطرَ العدّ. **فبطاقةُ الثيم الداكن نفسُها تُرسم
   داخل الصفحة الفاتحة**: أرضيّةٌ داكنة، عمودُ كلامٍ صلب، ملصقاتٌ بألوانها في ٧٢٪، ونصٌّ أبيض — كبطاقات «أكمل
   المشاهدة» فوقها، وهي داكنةٌ في «النهاري» أصلاً. **اللوحةُ لوحةُ الثيم الرسميّ** (`tokensOf(null)`) لا أرقامٌ صمّاء،
   ويلبسها ما في داخل البطاقة كلُّه (الرقاقةُ والفاصلُ معها)؛ الحدُّ وحدَه من ثيم الصفحة. حجابٌ واحدٌ بقي. */
/* 🆕 T602 (q32 «أ» · q27) — **لا كلامَ فوق صورةٍ مزدحمة**: الحجابُ صلبٌ تحت عمود الكلام كلِّه (٠–٥٠٪) ثمّ يذوب حتى ٧٠٪،
   والكلامُ لا يتجاوز نصفَ البطاقة — كان «أفلام ديفيد فينشر» يذوب في شعار ALIEN لأنّ نصفَ الاسم فوق حجابٍ شبهِ شفّاف.
   والغلافُ المختار في جهة النهاية بعرض الملصقات (٧٢٪) لا تحت البطاقة كلِّها: الحجابُ مقيسٌ على الملصقات، فكان الغلافُ
   الكامل يُظهر صورتَه تحت الاسم. الصورةُ المعتمدة في الاستوديو: «البطاقةُ نفسها بلا زحمة».
   ↪️ T606 — الحجابُ صار يذوب في ٥٠–٥٥٪ (لا ٧٠٪)، والملصقان والغلافُ في النصف الحرّ (٥٠٪): ما بين ٥٠ و٧٢ كان يخفي الملصقَ الأوّل. */
const VEIL_DARK = require("../../assets/list-veil-dark.png");
/* 🆕 T608 (q57 «ب» — أحمد ٢٨ نوفمبر: «الارتفاع قلّله والعرض زوّده») — **قامةٌ ثابتةٌ ١٥٤ لا حدٌّ أدنى ١٧٦**، وعرضُ الصفوف ٣٣٠ لا ٢٦٠/٢٨٠:
   ثابتةٌ كي لا تختلف بطاقاتُ الصفّ الواحد (كانت `minHeight` فتطول بطاقةٌ بكلامها). والعرضُ ثابتٌ مشتركٌ تستورده الصفوفُ كلُّها
   (اكتشف والرئيسيّة والمجتمع والملفّ) لا رقماً في كلّ ملفّ. ومكتبتي عمودٌ بعرض الشاشة تأخذ القامةَ نفسَها. */
/* ↪️ T755 — `LIST_CARD_W` (٣٣٠) سقط: الجوالُ ٣٥٤ (T751) والآيبادُ ٤٢٠ — `listCardW` القاعدةُ الواحدة */
/* ↪️ T755 — `LIST_CARD_H` (١٥٤) سقط: كلُّ بطاقةٍ صارت بقامة المروحة `FAN_CARD_H` (١٦٤)، ولو عادت إلى شريطها */
/** T608 — عرضُ بطاقة الصفّ ثابتٌ ويُقصّ على الشاشة الضيّقة فيبقى طرفُ التالية (وصفةُ «اكتشف» منذ D-955) — الأرقامُ اليوم في `listCardW` */
/* 🆕 T726 (المرحلة الثانية — أحمد ٣ ديسمبر، قوائم اكتشف «ب»: «تصميمك اللي قبل للايباد بس اظهر العملين فالخلف بشكل بسيط زياده») —
   **بطاقةُ المروحة للآيباد**: ثلاثةُ ملصقاتٍ ٨٢×١٢٣ مائلةٌ في جهة النهاية (الأماميُّ أقربُها إلى الكلام، والعملان خلفه متباعدان
   وعتمتُهما خفيفة ٥٪ و١٠٪ كي يُريا)، والكلامُ في عمودٍ صلبٍ من جهة البداية لا فوق صورة — فلا حجابَ. القامةُ ١٦٤ */
export const FAN_CARD_H = 164;
/**
 * الملصقاتُ من الخلف إلى الأمام: بُعدُها عن حافّة النهاية، وميلُها في RTL (يُقلب في LTR)، وعتمتُها — و`reserve` ما تحجزه من جهة النهاية.
 * ↪️ T755 — مروحتا الآيباد (`full` ٨٢×١٢٣ و`compact`) سقطتا مع إصلاح أحمد ٤ ديسمبر («اعتمد» على صورة المقارنة): لا مستدعيَ يفرض
 * مروحةً بعد، والبطاقاتُ كلُّها — الجوالُ والآيبادُ و«اكتشف» معهما — على «ب١» بمقاسها من عرضها
 */
/* 🆕 T751 (الاستوديو، الجولة ٣٠ — أحمد ٣ ديسمبر: «ب ممتاز لاكن رتبها… العمل عاليسار دايم بارز بشكل غريب» ثمّ «ب١» ثمّ «الكبير» ثمّ
   «اخر عمل يكون مظلل على خفيف وفيه علامة تدل… البطاقة الاخيره خلها تحسب») — **مروحةُ الجوال في كلّ مكانٍ فيه قوائم**: ملصقاتٌ بنسبة ٢:٣
   متباعدةٌ بثلثي عرضها، في وسط البطاقة عموديّاً، وميلٌ خفيف (-٥ ثمّ -١ ثمّ ٤) فلا تخرج زاويةُ الخلفيّ إلى حافّة البطاقة كما كانت (-٩ على ١٢).
   **أربعةُ مقاساتٍ بالنسبة نفسِها** تُختار بعرض البطاقة المقيس: أكبرُها يبقى معه لعمود الكلام ١٣٦ (حدُّ ♥ 💬 ★ ↗ منذ T624) —
   ٨٠ (المعتمد) في ٣٩٠ فأعرض، و٧٢ في ٣٧٥، و٦٤ في أندرويد ٣٦٠ (و٧٦ لعرضٍ بينها). والخلفيُّ بلا عتمة: الظلُّ صار علامةَ «المزيد» (`PHONE_MORE_DIM`) */
type PhoneFan = "phoneL" | "phoneM" | "phoneS" | "phoneXS";
type FanCfg = { w: number; h: number; reserve: number; /** خطوةُ ما بين ملصقين (مروحةُ الجوال) */ step?: number; slots: readonly { end: number; rot: number; dim: number; dy?: number }[]; more?: boolean };
const phoneFan = (w: number): FanCfg => {
  const h = Math.round(w * 1.5);
  const step = Math.round((w * 2) / 3);
  const ends = [12, 12 + step, 12 + 2 * step];
  /* الحجزُ: حافّةُ الأماميّ + ٦ — ميلُه ٤° يزيد زاويتَه نحو ٤ نقاط، ونقطتان فراغاً كي لا تلامس الزاويةُ سطرَ العنوان (مراجعةُ الوكيل) */
  return { w, h, step, reserve: ends[2] + w + 6, more: true, slots: [{ end: ends[0], rot: -5, dim: 0, dy: 2 }, { end: ends[1], rot: -1, dim: 0 }, { end: ends[2], rot: 4, dim: 0 }] };
};
const FANS: Record<PhoneFan, FanCfg> = {
  phoneL: phoneFan(80),
  phoneM: phoneFan(76),
  phoneS: phoneFan(72),
  phoneXS: phoneFan(64),
};
/** T751 — حشوةُ البداية في بطاقة مروحة الجوال ١٢ لا ١٤ (نقطتان تُبقيان المقاسَ الكبير في بطاقة الصفّ ٣٥٤) */
const PHONE_FAN_PAD = 12;
/** T751 — أصغرُ عمودٍ للكلام يحمل ♥ 💬 ★ ↗ بلا قصّ (T624) */
const FAN_TEXT_MIN = 136;
/** T751 — مقاسُ مروحة الجوال لعرض البطاقة: أكبرُ ما يترك للكلام ١٣٦، ولا شيءَ تحت ٦٤ (فتعود البطاقةُ إلى شريطها) */
function phoneFanFor(cardW: number): PhoneFan | null {
  /* − ٢ لحدّ البطاقة (نقطةٌ من كلّ جهة) — العمودُ الحقيقيُّ لا المحسوبُ على العرض الخارجيّ (مراجعةُ الوكيل) */
  for (const k of ["phoneL", "phoneM", "phoneS", "phoneXS"] as const) if (cardW - 2 - PHONE_FAN_PAD - FANS[k].reserve >= FAN_TEXT_MIN) return k;
  return null;
}
/** T751 — ظلُّ الملصق الأخير حين تزيد القائمةُ على ثلاثة («مظلّل على خفيف» — نصفُ عتمة)، وعليه «+العدد − ٢»: الأخيرُ نفسُه من العدد */
const PHONE_MORE_DIM = 0.5;
/** أضيقُ خانةٍ في صفّ «اكتشف» على الآيباد (عموديُّ ٨١٠ و٨٢٠ يبقى ببطاقتين). ↪️ T755 — `FAN_FULL_MIN_W` سقط: «اكتشف» لا تفرض مروحةً بعد،
 *  والبطاقةُ تختار مقاسَ «ب١» من عرضها (أصغرُه يحتاج ٣١٨ فالحدُّ يكفي) */
export const FAN_MIN_W = 336;
export function useListCardW() {
  const { width } = useWindowDimensions();
  const { tablet } = useLayout();
  return listCardW(width, tablet);
}
/** 🆕 T751 — عرضُ بطاقة الصفّ في الجوال: ٣٥٤ لا ٣٣٠ (أحمد اختار المروحةَ الكبيرة مع بطاقةٍ أعرض في «اكتشف»): يبقى للمقاس الكبير عمودُ
 *  ١٣٦ بعد الحدّ، ويُطلّ من التالية نحو ١٠ (٣٩٠ − ١٦ − ٣٥٤ − ١٠). والشاشةُ الأضيق تقصّها بهامش ٣٦ فيبقى طرفُ التالية ١٠، ويصغر المقاسُ معها
 *  (٣٧٥ ← ٣٣٩ بمقاس ٧٢ · ٣٦٠ ← ٣٢٤ بمقاس ٦٤) */
export const LIST_CARD_W_PHONE = 354;
/** 🆕 T755 (أحمد ٤ ديسمبر: «قلنا كل القوائم تكون بالشكل الجديد» — والإصلاحُ معتمد) — **بطاقةُ الصفّ في الآيباد ٤٢٠ لا ٣٣٠**: مروحةُ
 *  «ب١» الكبيرة تحجز ٢٠٤ من جهة النهاية، فيبقى للكلام ٢٠٢ — في ٣٣٠ كان سيبقى ١١٢ (دون حدّ العلامات ١٣٦) فتسقط البطاقةُ إلى شريطها.
 *  **ولا تزيد على نصف الصفّ** (مراجعةُ الوكيل): عموديّاً في ٨٢٠/٨٣٤ كانت ٤٢٠ تُظهر الثانيةَ مقصوصةَ المروحة؛ النصفُ (٣٨٢) يُظهر اثنتين
 *  كاملتين وطرفَ الثالثة، ويبقى المقاسُ الكبير. والأفقيُّ و١٠٢٤ فأعرض على ٤٢٠ كما هي */
export const LIST_CARD_W_TABLET = 420;
/** T751 — القاعدةُ الواحدة لعرض بطاقة الصفّ (الصفوفُ وتقديرُ البطاقة قبل قياسها) */
export function listCardW(winW: number, tablet: boolean): number {
  return tablet ? Math.min(LIST_CARD_W_TABLET, Math.floor((winW - 56) / 2)) : Math.min(LIST_CARD_W_PHONE, winW - 36);
}
const PAD = 14;
/* T608 — **ملصقان بعرض ٧٢** (وثلاثةٌ في «مكتبتي»، T619) في شريطٍ ثابتٍ من جهة النهاية (لا نسبةٌ من البطاقة): الشريطُ نفسُه في بطاقة ٣٣٠ وبطاقة الشاشة الكاملة،
   فيبقى الملصقُ بقامته ولا يتمطّط في المكتبة. والكلامُ لا يدخل الشريط (حشوةُ النهاية) فلا تقع الأرقامُ فوق الملصق.
   ↪️ T631 — صار ثلاثةً بعرض ٤٨ في الشريط نفسِه (`POSTER_W3_ROW`) */
/* 🆕 T619 (س٦٠ «ج» — أحمد ٢٨ نوفمبر: «أساسنا أفضل لكن أحتاج تكون ٣ بوسترات بدل ٢») — في «مكتبتي» البطاقةُ بعرض الشاشة، فثلاثةٌ بعرض ٦٤
   (شريطٌ ١٩٢) ويبقى للكلام نحو ١٤٠؛ وتحت ٤٠٠ (آيفون ٣٩٠ · أندرويد ٣٦٠–٣٨٤) بعرض ٥٦ كي يبقى لعنقود ♥ 💬 ★ نحو ١٥٠ فلا تُقصّ النجمة
   (مراجعةُ أندرويد). الصفوفُ (٣٣٠) تبقى بملصقين بعرض ٧٢ كما اعتمد في س٥٧ «ب» */
const POSTER_W3 = 64;
/** T631 — ثلاثةٌ في شريط الملصقَين القديم (٢×٧٢ = ٣×٤٨): بطاقاتُ الصفوف والشاشةُ الأضيق من ٤٠٠ */
const POSTER_W3_ROW = 48;
/* 🆕 T631 (١ب) — بطاقةُ عرض الشاشة على شاشةٍ أضيقَ من ٤٠٠ */
const POSTER_W3_NARROW = 56;
/* الحجابُ ٢٠٠ عرضاً: صلبٌ في نصفه ويذوب في ١٠ — يوضع فيذوب على أوّل ١٠ من الشريط (حافّةٌ ناعمةٌ بين الكلام والملصق) */
const VEIL_W = 200;
/* 🆕 T624 — مساحةُ لمس العلامة: ١٥ رمزاً وحولها ما يقارب ٤٠ طولاً، وعرضاً نصفُ الفراغ بين علامتين فلا تتداخل اللمساتُ */
const MARK_SLOP = { top: 10, bottom: 12, left: 5, right: 5 };
/* وأرقامُ العلامات تكبر مع خطّ النظام إلى ١٫١٥ فقط: صفٌّ ثابتُ العرض كصناديق D-1378 — والأرقامُ التامّةُ في صفحة القائمة */
const MARK_FONT_CAP = 1.15;
/* ↗ آخرُ الصفّ ولا شيءَ بعدها إلّا الملصقات: لمسُها يتّسع ١٢ من جهة النهاية (الجهةُ الفيزيائيّةُ حسب اتّجاه الواجهة) — قرابةُ ٤٤ نقطة */
const SHARE_SLOP = I18nManager.isRTL ? { top: 10, bottom: 12, left: 12, right: 5 } : { top: 10, bottom: 12, left: 5, right: 12 };

export type ListCardData = {
  id: string;
  name: string;
  icon?: "bookmark" | "sparkle-star";
  owner: string | null;
  owner_avatar: string | null;
  countText: string;
  posters: string[];
  cover: string | null;
  /** شريطُ الحال — يغيب كلُّه لبطاقة «للمشاهدة» (لا حفظَ لها ولا رأيَ ولا تقييم) */
  stats: { saves: number; likes?: number; reviews: number; rating: number | null } | null;
  /** `null` = لا مفتاحَ (لا نعرف الراية أو القائمةُ فارغة — D-217) */
  playlist: boolean | null;
  /** 🆕 249 — الحفظُ (قائمةُ غيري): إشارةٌ في الزاوية السفلى (صورةُ card-B) — والقلبُ صار إعجاباً */
  canSave?: boolean;
  savedByMe?: boolean;
  /** 🆕 249 — القلبُ فعلُ إعجابٍ (شرطُه شرطُ الحفظ) — وإلّا رقمٌ ساكن */
  likedByMe?: boolean;
  /** D-948 — ★ فعلٌ لقائمة غيري (`ListRateStar`): ممتلئةٌ ولونُ التمييز حين لي رأي */
  canReview?: boolean;
  hasMyReview?: boolean;
  dashed?: boolean;
  /** 🆕 T751 — عددُ أعمال القائمة: فوق ثلاثةٍ يُظلَّل الملصقُ الأخير في مروحة الجوال وعليه «+العدد − ٢» (غيابُه = بلا علامة) */
  count?: number;
  /** 🆕 T474 — قائمةُ الحدث المثبَّتة: ملصقُه (مسارُ TMDB) في آخر خانةٍ وعليه شارةُ العدّ — بطاقةُ الويب نفسُها */
  event?: { poster: string | null; badge: string };
  /** 🆕 T934 — بطاقةُ استوديو أو «أعمالٍ أصليّة»: قسمٌ مصفّىً لا قائمة، فلا ♥ ولا 💬 ولا ★ — ↗ وحدَها في آخر الصفّ (أحمد على اللوحة) */
  shareOnly?: boolean;
};

export function ListCard({
  card,
  onPress,
  onPlaylist,
  onShare,
  onEdit,
  onSave,
  onRate,
  busy,
  onError,
  three: threeProp = false,
  wide = false,
  hideSave = false,
  widthHint,
}: {
  card: ListCardData;
  onPress: () => void;
  onPlaylist?: (on: boolean) => void;
  onShare?: () => void;
  /** 🆕 D-952 — قائمةُ مكتبةٍ ذكيّةٌ لي: بابُ تعديل شرطها (`/library?edit=<id>`) */
  onEdit?: { label: string; onPress: () => void };
  /** يُرجع وعدَ كتابته إن كان له — فيبقى حارسُ الضغطة المزدوجة قائماً حتى يستقرّ */
  onSave?: (save: boolean) => void | Promise<unknown>;
  onRate?: () => void;
  busy?: boolean;
  /** 🆕 249 — رسالةُ الفشل حين يتراجع ♥ أو الحفظ: السطحُ الذي يملك مضيفَ الرسائل يمرّرها، وغيابُها تراجعٌ صامت */
  onError?: (e: unknown) => void;
  /** 🆕 T619 — ثلاثةُ ملصقاتٍ بعرض ٦٤ (بطاقةُ «مكتبتي» بعرض الشاشة) */
  three?: boolean;
  /** 🆕 T630 (س٨٠ «أ» — أحمد ٢٩ نوفمبر: «قدّم مقترح للمساحة السوداء الكبيرة… نضيف بوستر ثالث») — بطاقةٌ بعرض الشاشة خارج «مكتبتي»
      (تبويبُ القوائم في الملفّ · «الكل» في المجتمع · ورقةُ القوائم): ملصقٌ ثالثٌ بعرض ٦٤ في الشاشة من ٤٠٠ فأعرض، وملصقان تحتها كي يبقى
      لكلِّ علامةٍ من الأربع مكانُ لمسها (مراجعةُ الهندسة: ٣×٥٦ على ٣٦٠ تترك للكلام ١٣٢ والعلاماتُ تحتاج ١٥٠) */
  wide?: boolean;
  /** 🆕 T620 (س٧١ — أحمد: «علامة الحفظ احذفها من هنا») — بلا إشارة الحفظ في «مكتبتي»: المحفوظةُ هناك محفوظةٌ أصلاً، والإلغاءُ من صفحة القائمة.
   *  الأسطحُ الأخرى (اكتشف · المجتمع · الرئيسيّة) تُبقيها لأنّها بابُ الحفظ الوحيد في البطاقة */
  hideSave?: boolean;
  /** 🆕 T751 — عرضُ البطاقة إن عرفه المستدعي (الصفوفُ · الشبكات): مقاسُ مروحة الجوال منه في أوّل إطارٍ فلا تقفز قبل القياس */
  widthHint?: number;
}) {
  const { t, tokens, locale, themeId } = useApp();
  const { width: winW } = useWindowDimensions();
  /* 🆕 T631 (س٨١ — أحمد ٢٩ نوفمبر: «كل القوائم خلّها مثل بعض في المكتبة والإكسبلور والأعضاء، كلّها ٣ بوسترات») — **ثلاثةُ ملصقاتٍ في
     كلّ بطاقة**: بعرض الشاشة (من ٤٠٠ فأعرض) بعرض ٦٤، وفي الصفوف والشاشة الضيّقة بعرض ٤٨ في شريط الملصقَين القديم نفسِه (١٤٤) — فلا
     يضيق عمودُ الكلام والعلامات (مراجعةُ الهندسة: ٣×٥٦ على ٣٦٠ تترك ١٣٢ والعلاماتُ تحتاج ١٣٦) */
  const three = true;
  /* أحمد ٢٩ نوفمبر (١ب): البطاقةُ العريضة على آيفون دون ٤٠٠ نقطة تعود لعرض ٥٦ (من ٣٩٠: آيفون ١٥/١٦)، وما دونها (أندرويد ٣٦٠) يبقى ٤٨ كي لا تُقصّ العلامات (٣×٥٦ تترك ١٣٢ والعلاماتُ تحتاج ١٣٦) — والصفوفُ ٤٨ */
  const POSTER_W = threeProp || wide ? (winW >= 400 ? POSTER_W3 : winW >= 390 ? POSTER_W3_NARROW : POSTER_W3_ROW) : POSTER_W3_ROW;
  const STRIP = POSTER_W * 3;
  const light = themeScheme(themeById(themeId)) === "light";
  /* D-1257 — داخلُ البطاقة يلبس لوحةَ الثيم الداكن الرسميّ حين تكون الصفحةُ فاتحة */
  const c: Tokens = light ? tokensOf(null) : tokens;
  /* D-1135 — الكلامُ صار فوق صورةٍ نصفِ مغطّاة: سطرُ العدّ من لون المتن مخفّفاً لا الباهت (عدّ الملصقات يبقى مقروءاً) */
  const sub2 = c.fg + "CC";
  /* D-1027 (F3) — شريحةُ الغلاف ~٩٦dp: المقاسُ من القاعدة الواحدة فيطابق رابطَ بطاقة المكتبة */
  /* T608 — ١٠٠ لا ٩٦: الملصقُ صار ٧٢ عرضاً بقامة البطاقة كلِّها، وملصقُ الحدث مكبَّرٌ ١٣٩٪ */
  const posters = card.posters.map((p) => posterFor(p, 100)).filter(Boolean) as string[];
  /* 🆕 T474 — **ملصقُ الحدث يأخذ أوضحَ خانة** (الأخيرةُ في جهة النهاية، أبعدُ ما يكون عن الحجاب) — `ListCardShell` الويب حرفاً */
  const ev = card.event;
  /* 🆕 T606 (q37 «أ» — أحمد ٢٨ نوفمبر: «البوستر يبدأ يسار والمفروض يمين») — **ملصقان في النصف الحرّ لا ثلاثةٌ على ٧٢٪**: حجابُ R334
     صلبٌ تحت عمود الكلام حتى منتصف البطاقة، فكان الملصقُ الأوّلُ (وهو في جهة البداية) مختفياً تحته ويُرى ملصقان من النهاية.
     الآن ملصقان كاملان يبدآن بجانب الكلام، والحدثُ ثانيهما (الأبعدُ عن الحجاب كما كان) */
  const evPoster = ev ? (ev.poster ? posterFor(ev.poster, 100) : null) : null;
  const slots: (string | null)[] = ev
    ? three
      ? [posters[0] ?? null, posters[1] ?? null, evPoster ?? posters[2] ?? null]
      : [posters[0] ?? null, evPoster ?? posters[1] ?? null]
    : posters.slice(0, three ? 3 : 2);
  /* T608 — الشريطُ موجودٌ حين يكون غلافٌ أو ملصقٌ واحدٌ على الأقلّ؛ وإلّا فالكلامُ يأخذ البطاقةَ كلَّها */
  /* 🆕 T726 — المروحةُ من الخلف إلى الأمام: ملصقُ الحدث هو الأماميُّ وعليه الشارة (كخانة الحدث في الشريط)، والعملان خلفه من القائمة.
     وبلا ملصقٍ واحدٍ (غلافٌ وحدَه أو قائمةٌ فارغة) تعود البطاقةُ إلى شريطها — المروحةُ الفارغةُ لا معنى لها */
  /* والحدثُ بلا ملصقٍ يأخذ الثالثَ من القائمة كالشريط (`evPoster ?? posters[2]`)، والشارةُ على الأماميّ دائماً — ولو فارغاً بلون السطح */
  const fanPosters: (string | null)[] = ev ? [posters[1] ?? null, posters[0] ?? null, evPoster ?? posters[2] ?? null] : [posters[2] ?? null, posters[1] ?? null, posters[0] ?? null];
  /* 🆕 T751 — **على الجوال المروحةُ في كلّ بطاقة** بلا تمريرٍ من المستدعي: مقاسُها من عرض البطاقة المقيس (`onLayout`)، وقبل القياس
     من تقديرٍ (عرضُ الشاشة − ٣٢ للعريضة، وعرضُ الصفّ لغيرها) فلا ترسم البطاقةُ شريطَها ثمّ تقفز.
     ↪️ T755 — **والآيبادُ مثلُه** («كل القوائم بالشكل الجديد»): كان مستثنىً (`!tablet`) فبقيت صفوفُ الرئيسيّة والمجتمع والملفّ ومكتبتي
     على الشريط القديم. ثمّ لحقت بها «اكتشف» (كانت تمرّر مروحةَ T726) فسقطت الخاصّيّةُ `fan` — المروحةُ تلقائيّةٌ في كلّ بطاقة */
  const { tablet } = useLayout();
  const [measuredW, setMeasuredW] = useState<number | null>(null);
  const cardW = measuredW ?? widthHint ?? (threeProp || wide ? winW - 32 : listCardW(winW, tablet));
  const phoneSize = phoneFanFor(cardW);
  const fanKey: PhoneFan | null = phoneSize;
  /* والغلافُ الذي اختاره صاحبُ القائمة يبقى (شريطُه كما كان، على الجوال والآيباد): المروحةُ لملصقات الأعمال لا بديلاً عن اختياره */
  const fanOn = !!fanKey && !card.cover && (fanPosters.some(Boolean) || !!ev);
  const fanCfg = FANS[fanKey ?? "phoneL"];
  /* القامةُ ١٦٤ لكلّ البطاقات (ولو عادت إحداها إلى شريطها لغياب الملصقات) كي لا تختلف بطاقاتُ الصفّ الواحد */
  const padStart = phoneSize ? PHONE_FAN_PAD : PAD;
  /* T751 — «المزيد»: الملصقُ الأخيرُ مظلَّلٌ وعليه «+N» حين تزيد القائمةُ على ما يُرسم؛ والجزءُ الظاهرُ منه خطوةُ المروحة */
  const moreVis = fanCfg.step ?? 0;
  /* والعلامةُ على أبعد ملصقٍ مرسومٍ خلف الأماميّ (قائمةٌ بأكثر من ثلاثةٍ وملصقان فقط) — لا على الأماميّ: يغطّي العملَ الظاهر */
  const lastSlot = fanCfg.slots.length - 1;
  /* وأقلُّ من ثلاثة ملصقات في مروحة الجوال (قائمةٌ جديدةٌ بعملٍ واحد): المرسومةُ تتوسّط مكانَ المروحة بدل فراغٍ من جهة النهاية */
  const drawn = fanPosters.filter(Boolean).length;
  /* «+N» يَعدّ الملصقَ المظلَّلَ نفسَه (أحمد: «البطاقة الاخيره خلها تحسب»): المخفيُّ + هو = العددُ − الظاهرُ قبله. بثلاثة ملصقاتٍ العددُ − ٢،
     وبملصقين العددُ − ١ — وقائمةُ الحدث بثلاثةٍ دائماً (ملصقُ الحدث أماميُّها) فالعددُ − ٢ */
  const moreN = !fanCfg.more || card.count == null ? 0 : ev ? (card.count > 3 ? card.count - 2 : 0) : card.count > drawn ? card.count - drawn + 1 : 0;
  const moreAt = moreN > 0 ? fanPosters.findIndex((u, i) => !!u && i < lastSlot) : -1;
  const fanShift = fanCfg.step && !ev && drawn > 0 && drawn < 3 ? Math.round(((3 - drawn) * fanCfg.step) / 2) : 0;
  const strip = !fanOn && (!!card.cover || slots.some(Boolean) || !!ev);
  /* T608 — القامةُ ثابتة، فالسطورُ تُحسب بحجم الخطّ: درجةُ Loopz × خطُّ الجهاز (بسقفه) — فوق ١٫٠٥ يقصر العنوانُ والوصفُ كي لا
     يُقصّ شريطُ ♥ ★ في القاع (مراجعةُ أندرويد: «كبير» أو خطُّ جهازٍ ١٫٣ كان يدفعه خارج البطاقة) */
  /* 🆕 T778 — الآيبادُ كالخطّ الكبير: سلّمُ الآيباد يكبّر العنوانَ والعددَ والرموز، والبطاقةُ بقامةٍ ثابتة (١٦٤) — فتأخذ ميزانيّةَ أسطر الخطّ الكبير
     كي لا ينقصّ صفُّ ♥💬★ (مراجعةُ الوكيل: يحتاج ١٦٦–١٦٩) */
  const tabUI = useTabletUI();
  const kFont = useFontScale();
  const big = tabUI || kFont * Math.min(PixelRatio.getFontScale(), SYSTEM_FONT_CAP) > 1.05;
  /* 🆕 T620 (س٧١ «أ») — المفتاحُ صار سطراً في عمود الكلام تحت العدد، والقامةُ ثابتةٌ ١٥٤: معه يقصر العنوانُ (سطرٌ حين يكون صاحبٌ،
     وسطران لقوائمي) والوصفُ سطراً واحداً — ١٤ + ٤٠ + ٢٠ + ٣٤ + ٣٠ + ١٤ تبلغ القامةَ بلا قصٍّ لشريط ♥ ★.
     🆕 T915 — وسطرُ حال المفتاح (١٥) تحته يأكل فضلةَ القامة ١٦٤: مع صاحبٍ ١٤ + ٤٠ + ٢٣ + ٣٤ + ١٥ + ٢٤ + ١٤ = ١٦٤ حرفاً */
  const hasPlay = card.playlist !== null;
  /* 🆕 T624 (م٣١ «٢أ») — مربّعُ «إضافة للمكتبة» مكانَ إشارة الحفظ، في سطر المفتاح نفسِه: لا يجتمعان (المكتبةُ تُخفيه — `hideSave`) */
  const showAdd = !!card.canSave && !hideSave && !hasPlay;
  const hasBox = hasPlay || showAdd;
  /* T631 — العنوانُ صار بعرض البطاقة فوق الملصقات: سطران مع صاحبٍ ومفتاح أيضاً (١٤ + ٤٠ + ٢٠ + ٣٤ + ٣٠ + ١٤ = ١٥٢ من ١٥٤) */
  const titleLines = big ? (hasBox ? 1 : 2) : hasBox ? 2 : card.owner ? 3 : 2;
  const countLines = big ? (card.stats || hasBox ? 1 : 2) : hasBox ? (card.stats ? 1 : 2) : 3;
  /* زرُّ الشرط (الذكيّة) يجلس على الشريط؛ وبلا شريطٍ يبقى مكانُه محجوزاً كي لا يقع الكلامُ تحته */
  const reserveEnd = strip || !!onEdit;
  /* T631 — العنوانُ يمتدّ فوق الملصقات حين لا شيءَ في زاويتها العليا */
  const overTitle = strip && !onEdit && !ev;
  const play =
    card.playlist === null ? null : (
      /* 🆕 T620 (س٧١ — أحمد: «كلمة تعمل غير واضحة») — الكلمةُ تقول ما يفعله المفتاح: القائمةُ في صفّ الرئيسيّة؛ صفراءُ مضاءةً ورماديّةٌ مطفأة */
      <PlayPill palette={c} on={!!card.playlist} label={t.listPlaylist} word={t.listPlay} disabled={busy || !onPlaylist} onToggle={(on) => onPlaylist?.(on)} />
    );

  const stats = card.stats;
  /* 🆕 249 — **القلبُ إعجابٌ والإشارةُ حفظ** (أحمد ١٩ نوفمبر ٢٠٢٦: «لازم يكون فيه اعجاب و الاضافة للقوائم منفصله
     عنها»). البطاقةُ تكتبهما بنفسها (`/api/v1/lists/like` · `/save`) تفاؤليّاً مع تراجُع — فكلُّ سطحٍ يرسمها يحصل عليهما
     بلا توصيلٍ في كلِّ مستدعٍ؛ ومن يمرّر `onSave` (محفوظاتُ المكتبة تُحدّث مخزنَها) يبقى كاتبَ الحفظ. */
  const [liked, setLiked] = useState(!!card.likedByMe);
  const [saved, setSaved] = useState(!!card.savedByMe);
  useEffect(() => setLiked(!!card.likedByMe), [card.likedByMe]);
  useEffect(() => setSaved(!!card.savedByMe), [card.savedByMe]);
  const likes = Math.max(0, (stats?.likes ?? 0) + (liked === !!card.likedByMe ? 0 : liked ? 1 : -1));
  /* 🆕 249 — **نداءٌ واحدٌ في الطريق لكلِّ مفتاح**: ضغطاتٌ سريعةٌ كانت تُطلق «أعجب/ألغِ/أعجب» معاً
     فإن وصلت بغير ترتيبها خالف الخادمُ ما تراه. **وبعد النجاح تُبطَل صفحةُ القائمة المخزَّنة** فلا
     تُفتح من المخزن بحالتها القديمة. */
  const likeBusy = useRef(false);
  const saveBusy = useRef(false);
  const toggleLike = () => {
    if (likeBusy.current) return;
    likeBusy.current = true;
    const next = !liked;
    haptic.pick();
    setLiked(next);
    write<{ liked: boolean }>("/api/v1/lists/like", { listId: card.id, like: next } satisfies LikeListBody)
      .then(() => void queryClient.invalidateQueries({ queryKey: qk.list(card.id) }))
      .catch((e) => {
        setLiked(!next);
        onError?.(e);
      })
      .finally(() => {
        likeBusy.current = false;
      });
  };
  const toggleSave = () => {
    /* والحارسُ قبل الفرعين: ضغطتان في الإطار نفسِه قبل أن يُرسم `busy` كانتا تمرّان إلى `onSave` معاً */
    if (saveBusy.current) return;
    if (onSave) {
      const next = !saved;
      haptic.pick();
      setSaved(next);
      saveBusy.current = true;
      /* الكاتبُ هنا المستدعي، **ووعدُه يعود إلينا** فيُرفع الحارسُ حين يستقرّ لا قبله */
      void Promise.resolve(onSave(next)).finally(() => {
        saveBusy.current = false;
      });
      return;
    }
    saveBusy.current = true;
    const next = !saved;
    haptic.pick();
    setSaved(next);
    write<{ saved: boolean }>("/api/v1/lists/save", { listId: card.id, save: next } satisfies SaveListBody)
      .then(() => void queryClient.invalidateQueries({ queryKey: qk.list(card.id) }))
      .catch((e) => {
        setSaved(!next);
        onError?.(e);
      })
      .finally(() => {
        saveBusy.current = false;
      });
  };
  /* 🆕 T624 (م٣١ — أحمد ٢٨ نوفمبر: «زر الحفظ احذفه و يكون في مربّع فوق العلامات اسمه إضافة للمكتبة») — رقاقةُ التطبيق نفسُها
     (`Chip`): «إضافة للمكتبة +» ثمّ صفراءُ «في مكتبتك ✓»، وضغطُها يزيلها (والرقاقةُ نفسُها بابُ التراجع). الكاتبُ هو هو (`toggleSave`) */
  const addBox = showAdd ? (
    <Chip
      palette={c}
      active={saved}
      label={saved ? t.listSavedBtn : t.listSaveChip}
      onPress={() => {
        if (!busy) toggleSave();
      }}
      hitSlop={{ top: 8, bottom: 4 }}
      shrink
      trailing={<Icon name={saved ? "check-line" : "plus"} size={13} color={saved ? c.onAccent : c.muted} />}
    />
  ) : null;
  /* 🆕 T624 (م٣١ «١أ») — **العلاماتُ الأربع في كلِّ بطاقة** ♥ 💬 ★ ↗ والصفرُ لا يُطبع (D-219). 💬 يفتح آراءَ القائمة بباب
     المستدعي نفسِه (`focusReviews`)، و★ ورقةُ الرأي حيث تُمرَّر وإلّا الآراء، و↗ ورقةُ المشاركة في «مكتبتي» (`onShare`) وإلّا ورقةُ النظام */
  const openReviews = () => {
    haptic.pick();
    focusReviewsNext(card.id);
    onPress();
  };
  const [preview, setPreview] = useState(false);
  const share = () => {
    haptic.pick();
    if (onShare) return onShare();
    /* 🆕 T976 — المعاينةُ أوّلاً: بطاقةُ القائمة (`/api/og/list`) كما تصل، ثمّ الرابطُ أو الصورة (أحمد ١٢ ديسمبر) */
    setPreview(true);
  };
  return (
    <>
    <Pressable
      onPress={onPress}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        setMeasuredW((o) => (o === w ? o : w));
      }}
      accessibilityRole="button"
      /* T751 — والعددُ في الاسم المقروء: «+N» على الملصق لا يُقرأ وحدَه (VoiceOver) */
      accessibilityLabel={[card.name, ev?.badge, card.countText.split(" · ")[0]].filter(Boolean).join(" · ")}
      style={({ pressed }) => ({
        /* T726 — القامةُ من الصفّ لا من المروحة: قائمةٌ بغلافٍ وحدَه تعود إلى شريطها بقامة جاراتها ١٦٤ (مراجعةُ الوكيل) */
        height: FAN_CARD_H,
        borderRadius: radius.card,
        borderWidth: 1,
        borderStyle: card.dashed ? "dashed" : "solid",
        borderColor: tokens.border,
        /* D-1081 — أرضيّةُ البطاقة لونُ الصفحة (`bg`) لا السطح: بلاغُ أحمد «خلّ خلفيّتها سوداء» —
           في الرئيسيّة والمكتبة واكتشف معاً، لأنّها بطاقةٌ واحدة. الحجابُ والهالةُ يتبعانها فلا
           يظهر السطحُ الرماديّ شريطاً عند حافّة الملصقات؛ و`daylight` يبقى صحيحاً من الرمز */
        backgroundColor: c.bg,
        overflow: "hidden",
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {/* الأرضيّة: الغلافُ أو الملصقان في النصف الحرّ من جهة النهاية (T606) — كلاهما يبدأ حيث ينتهي الحجابُ الصلب */}
      {fanOn ? (
        /* `collapsable={false}`: غلافٌ لا يُسطَّح، فارتفاعُ الملصقات على أندرويد (`elevation`) يرتّبها بينها ولا يرفعها فوق الكلام (T750) */
        <View pointerEvents="none" collapsable={false} style={StyleSheet.absoluteFill}>
          {fanCfg.slots.map((sl, i) => {
            const uri = fanPosters[i];
            const front = i === fanCfg.slots.length - 1;
            if (!uri && !(ev && front)) return null;
            const more = i === moreAt;
            return (
              <View
                key={i}
                style={[
                  styles.fanPoster,
                  {
                    end: sl.end - fanShift,
                    width: fanCfg.w,
                    height: fanCfg.h,
                    /* في وسط البطاقة عموديّاً (T751)؛ ومروحةُ الآيباد على ١٦ كما رُسمت */
                    top: fanCfg.more ? Math.round((FAN_CARD_H - fanCfg.h) / 2) + (sl.dy ?? 0) : 16,
                    backgroundColor: c.surface2,
                    transform: [{ rotate: `${I18nManager.isRTL ? sl.rot : -sl.rot}deg` }],
                  },
                ]}
              >
                {/* الظلُّ في الغلاف الخارجيّ والقصُّ في الداخليّ: آيفون لا يرسم ظلَّ عنصرٍ يقصّ نفسَه */}
                <View style={[StyleSheet.absoluteFill, { borderRadius: 9, overflow: "hidden" }]}>
                  {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" /> : null}
                  {sl.dim ? <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(5,5,5,${sl.dim})` }]} /> : null}
                  {ev && front ? <EventBadge text={ev.badge} bg={c.accent} fg={c.onAccent} /> : null}
                  {more ? (
                    <>
                      <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(5,5,5,${PHONE_MORE_DIM})` }]} />
                      {/* الرقمُ في وسط الجزء الظاهر (من جهة النهاية)، ولاتينيُّ الاتّجاه كي تبقى «+» قبله في العربيّ */}
                      <View style={{ position: "absolute", top: 0, bottom: 0, end: 0, width: moreVis, alignItems: "center", justifyContent: "center" }}>
                        {/* المختصرُ (1.2K) ويصغر حتى ٦٠٪ كي يتّسع الشريطَ الظاهرَ (٤٣–٥٣) — «+123» كان يُقصّ في المقاسين الأصغرين */}
                        <Text size={18} weight="800" color="#fff" maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.moreNum, { maxWidth: moreVis - 4 }]}>
                          {`\u2066+${compactNum(moreN, locale)}\u2069`}
                        </Text>
                      </View>
                    </>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : card.cover ? (
        <Image source={{ uri: card.cover }} style={{ position: "absolute", top: 0, bottom: 0, end: 0, width: STRIP }} contentFit="cover" transition={150} />
      ) : slots.length > 0 ? (
        <View style={{ position: "absolute", top: 0, bottom: 0, end: 0, width: STRIP, flexDirection: "row", justifyContent: "flex-start" }}>
          {slots.map((uri, i) =>
            ev && i === slots.length - 1 ? (
              /* 🆕 T474 — خانةُ الحدث بتكبيرٍ متوسّط (نموذجُ أحمد): ٧٢٪ من عرض الملصق ملتصقاً بالقاع، وفوقه الملصقُ نفسُه مموّهاً
                 معتماً يحمل الشارةَ الصفراء — فلا تغطّي الشارةُ وجهاً */
              <View key={i} style={{ width: POSTER_W, height: "100%" }}>
                {uri ? (
                  <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
                    <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={12} cachePolicy="memory-disk" />
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)" }]} />
                    <Image source={{ uri }} style={{ position: "absolute", bottom: 0, left: "-19.5%", width: "139%", aspectRatio: 2 / 3 }} contentFit="cover" transition={150} cachePolicy="memory-disk" />
                  </View>
                ) : null}
                <EventBadge text={ev.badge} bg={c.accent} fg={c.onAccent} />
              </View>
            ) : uri ? (
              /* كلُّ ملصقٍ نصفُ الشريحة (ربعُ البطاقة) — والواحدُ يبقى بعرضه بجانب الكلام لا يُمَطّ فيُقصّ وجهُه */
              <Image key={i} source={{ uri }} style={{ width: POSTER_W, height: "100%" }} contentFit="cover" transition={150} cachePolicy="memory-disk" />
            ) : null,
          )}
        </View>
      ) : null}
      {/* الحجابُ بلون الأرضيّة، من جهة البداية — يُقلب في RTL (D-1135: واحدٌ لكلِّ ثيم). T608: صار حافّةً لا غطاءً — صندوقُه ٢٠٠
          ينتهي على بُعد (الشريط − ١٠٠) من النهاية، فنصفُه الصلبُ على الكلام وذوبانُه على أوّل ١٠ من الشريط */}
      {strip ? (
        <Image
          source={VEIL_DARK}
          tintColor={c.bg}
          contentFit="fill"
          style={{ position: "absolute", top: 0, bottom: 0, end: STRIP - VEIL_W / 2, width: VEIL_W, transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
        />
      ) : null}

      <View style={{ flex: 1, padding: PAD, paddingStart: fanOn ? padStart : PAD, paddingEnd: fanOn ? fanCfg.reserve : reserveEnd ? STRIP + 8 : PAD }}>
        {/* 🆕 T631 (س٨١ «ب» — أحمد ٢٩ نوفمبر: «خلّ العنوان يطلع كامل ويكون فوق البوستر، وأعطه ظلّ بحيث يوضح العنوان») — **العنوانُ بعرض
            البطاقة فوق الملصقات بظلٍّ** (هامشٌ سالبٌ بقدر الشريط): ينقض «لا كلامَ فوق صورةٍ مزدحمة» من T602 بكلمة صاحبه، واختار الظلَّ
            وحدَه بلا حزامٍ داكن. ويبقى في عمود الكلام حين يكون في الزاوية زرُّ الشرط (الذكيّة) أو شارةُ الحدث فوق الملصق */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6, marginEnd: overTitle ? -(STRIP + 8 - PAD) : 0 }}>
          {card.icon ? (
            <View style={{ marginTop: 2 }}>
              <Icon name={card.icon} size={15} color={c.accent} />
            </View>
          ) : null}
          {/* 🆕 T454 — **الكلماتُ تملأ السطرَ الأوّلَ قبل أن تنزل** (`simple`) وسقفُ العرض ٦٤٪ (أحمد: «خل تو تطلع فوق
              وطلعها كاملة»): أندرويد يوازن السطرين افتراضاً (`highQuality`) فنزلت «to» وقُصّت «Doomsday» عند ٥٨٪ */}
          {/* T608 — بلا سقف ٤٦٪: عمودُ الكلام نفسُه محدودٌ بالشريط. وسطران حين يأخذ سطرُ الوصف ثلاثةً (قامةٌ ثابتة) */}
          <Text size={15} weight="700" color={c.fg} numberOfLines={titleLines} textBreakStrategy="simple" style={[{ flex: 1, lineHeight: 20 }, overTitle ? styles.titleShadow : null]}>
            {card.name}
          </Text>
          {/* 🆕 D-952 — رمزُ الفلاتر (`sliders`) قبل المشاركة: الويبُ يضع «عدّل الشرط»
              في صفحة القائمة، **والتطبيقُ يختصر ضغطةً** لأنّ الصفحةَ بابٌ ويبيٌّ أصلاً.
              الرمزُ نفسُه رمزُ ورقة الأدوات التي يُفتح فيها الشرط (D-876). */}
        </View>
        {/* T608 (q57) — **الصاحبُ والعددُ سطرٌ واحد** «Loopz · 16 عملاً» كي تتّسع القامةُ الأقصر؛ وما بعد العدد (مصدرُ الجوائز الطويل)
            يسقط هنا ويبقى في صفحة القائمة. وبلا صاحب (قوائمي) **سطرُ العدّ والوصف حتى ثلاثة أسطر** (q54 — كان يُقصّ في سطر) */}
        {card.owner ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
            {card.owner_avatar ? (
              /* ختمُ لوبز من الأصول لا من الشبكة (`avatarSource`)، وخلفيّتُه `surface2` لأن الرمزَ شفّافٌ — كأفاتاره في المجتمع */
              <Image source={avatarSource(card.owner_avatar)} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.surface2 }} contentFit="cover" />
            ) : (
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text fixed size={8} weight="700" color={c.muted}>{card.owner.slice(0, 1)}</Text>
              </View>
            )}
            {/* نصّان أخوان لا نصٌّ واحد: «Loopz» اللاتينيّ أوّلاً كان يقلب السطرَ كلَّه LTR في العربيّ (مراجعةُ الآيفون)، والاسمُ الطويلُ
                يتقلّص ويبقى العدد */}
            <Text size={12} color={c.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{card.owner}</Text>
            <Text size={12} color={c.muted} numberOfLines={1} style={{ flexShrink: 0 }}>{`· ${card.countText.split(" · ")[0]}`}</Text>
          </View>
        ) : (
          <Text size={12} color={sub2} numberOfLines={countLines} style={{ marginTop: 4, lineHeight: 16 }}>
            {card.countText}
          </Text>
        )}

        {/* 🆕 T620 (س٧١ «أ» — أحمد: «حطّه في المساحة الفاضية يمين») — المفتاحُ أوّلَ المساحة الفارغة تحت العدد، لا على الملصقات */}
        {play ? <View style={{ marginTop: big ? 6 : 4, flexDirection: "row" }}>{play}</View> : null}
        {/* 🆕 T915 — السطرُ تحت المفتاح؛ ويسقط في الخطّ الكبير والآيباد (`big`) كي لا يدفع صفَّ ♥ 💬 ★ خارج القامة الثابتة */}
        {play && !big ? <PlayHint on={!!card.playlist} palette={c} /> : null}
        {addBox ? <View style={{ marginTop: 6, flexDirection: "row", maxWidth: "100%" }}>{addBox}</View> : null}
        {stats ? (
          /* T624 — العلاماتُ الأربع: ♥ 💬 ★ في عنقودٍ يتقلّص (والرقمُ يُقصّ قبل الرمز)، و↗ مثبّتةٌ آخرَه لا تُقصّ أبداً. بلا هالةٍ: الحجابُ
             تحت عمود الكلام صلبٌ منذ T602 — والفواصلُ ٥ لا ٧ كي تتّسع الأربعُ عمودَ ١٣٦ على أندرويد ٣٦٠ (مراجعتا م٣١) */
          <View style={{ marginTop: "auto", paddingTop: 6, flexDirection: "row", alignItems: "center" }}>
            {/* بلا `overflow: hidden`: أندرويد لا يوصل لمسةَ `hitSlop` خارج أبٍ يقصّ (مراجعةُ أندرويد) — فالقصُّ في الأرقام نفسِها */}
            {/* 🆕 T630 — **خاناتٌ ثابتة** (أحمد ٢٩ نوفمبر: «خلي لها مكان ثابت ووسّعهم شوي عن بعض، لأنها الآن تتمدّد وتتقلّص حسب الأعداد»):
                ♥ 💬 ★ ثلاثُ خاناتٍ ثابتةٍ تقتسم عمودَ الكلام (★ أوسعُ بربع)، والعلامةُ أوّلَ خانتها؛ و↗ آخرَها بعرضها. **بلا فواصل**: الخانةُ الثابتةُ تفصل
                بنفسها، والفواصلُ الثلاثة كانت تأكل ٣٩ من عمود ١٣٦ فلا يبقى لرقمٍ مثل «8.5» مكان (مراجعةُ أندرويد) */}
            {card.shareOnly ? (
              <View style={{ flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0, justifyContent: "flex-end" }}>
                <Pressable onPress={share} hitSlop={SHARE_SLOP} accessibilityRole="button" accessibilityLabel={t.listShare} style={{ flexShrink: 0 }}>
                  <Icon name="share" size={15} color={c.muted} />
                </Pressable>
              </View>
            ) : (
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 }}>
              {/* ♥ — 🆕 249 إعجابٌ لقائمة غيري، رقمٌ ساكنٌ لقائمتي (ومفرَّغٌ بلا معجبين: الممتلئُ بلا رقمٍ يُقرأ «أعجبتني») */}
              <Pressable
                disabled={!card.canSave || busy}
                onPress={toggleLike}
                hitSlop={MARK_SLOP}
                accessibilityRole="button"
                accessibilityState={{ selected: liked }}
                accessibilityLabel={liked ? t.listUnlikeLabel : t.listLikeLabel}
                style={styles.mark}
              >
                <Icon name={card.canSave ? (liked ? "heart-filled" : "heart") : likes > 0 ? "heart-filled" : "heart"} size={15} color={card.canSave || likes > 0 ? c.accent : c.muted} />
                {likes > 0 ? <Text size={12} color={c.muted} numberOfLines={1} maxFontSizeMultiplier={MARK_FONT_CAP} style={styles.nums}>{compactNum(likes, locale)}</Text> : null}
              </Pressable>
              {/* 💬 — دائماً (T624 ينقض «بلا آراء لا يُرسم» من T602)، وضغطُه آراءُ القائمة */}
              <Pressable onPress={openReviews} hitSlop={MARK_SLOP} accessibilityRole="button" accessibilityLabel={t.listReviewsTitle} style={styles.mark}>
                <Icon name="comment" size={15} color={stats.reviews > 0 ? c.accent : c.muted} />
                {stats.reviews > 0 ? <Text size={12} color={c.muted} numberOfLines={1} maxFontSizeMultiplier={MARK_FONT_CAP} style={styles.nums}>{compactNum(stats.reviews, locale)}</Text> : null}
              </Pressable>
              {/* ★ — ورقةُ الرأي لقائمة غيري حيث تُمرَّر (D-948)، وإلّا آراءُ القائمة؛ ورقمٌ ساكنٌ لقائمتي */}
              <Pressable
                disabled={!card.canReview}
                onPress={onRate ?? openReviews}
                hitSlop={MARK_SLOP}
                accessibilityLabel={t.listReviewsTitle}
                style={[styles.mark, styles.rateSlot]}
              >
                <Icon name={card.hasMyReview ? "star-filled" : "star"} size={15} color={card.canReview && !card.hasMyReview ? c.muted : stats.rating ? c.accent : c.muted} />
                {stats.rating ? <Text size={12} weight="700" numberOfLines={1} maxFontSizeMultiplier={MARK_FONT_CAP} color={card.canReview && !card.hasMyReview ? c.muted : c.accent} style={styles.nums}>{num(stats.rating, locale)}</Text> : null}
              </Pressable>
              <Pressable onPress={share} hitSlop={SHARE_SLOP} accessibilityRole="button" accessibilityLabel={t.listShare} style={{ flexShrink: 0 }}>
                <Icon name="share" size={15} color={c.muted} />
              </Pressable>
            </View>
            )}
          </View>
        ) : null}
      </View>
      {/* T608 — زرُّ الشرط (D-952) في الزاوية العليا، وحدَه منذ T624 (المشاركةُ صارت آخرَ العلامات الأربع). وفي بطاقة الحدث تحت شارته */}
      {onEdit ? (
        <View style={{ position: "absolute", top: ev ? 38 : 10, end: 10 }}>
          <Pressable
            onPress={onEdit.onPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={onEdit.label}
            style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.bg + "CC" }}
          >
            <Icon name="sliders" size={16} color={c.fg} />
          </Pressable>
        </View>
      ) : null}
    </Pressable>
    {/* خارجَ الـPressable: لمسُ الفراغ في المعاينة كان يصعد شجرةَ React إلى البطاقة فيفتح القائمةَ تحتها (المراجع) */}
    {preview ? (
      <LinkSharePreview
        name={card.name}
        url={`${CONFIG.apiBase}${shortPath(`/lists/${card.id}`, { lang: locale })}`}
        og={`/api/og/list/${encodeURIComponent(card.id)}`}
        onClose={() => setPreview(false)}
      />
    ) : null}
    </>
  );
}

/**
 * 🆕 N3 — **رقاقةُ On/Off واحدةٌ للتطبيق** (`PlayPill` الويب، D-677): كانت مكتوبةً داخل هذه البطاقة وحدَها، ورايةُ «القوائم
 * المحفوظة» في ملفّي (D-594) تلبسها في الويب أيضاً — فخرجت مكوّناً يُستورد لا نسخةً ثانية (القاعدة ٣). المقاساتُ كما كانت حرفاً.
 */
export function PlayPill({ on, label, word, disabled, onToggle, palette }: { on: boolean; label: string; /** 🆕 T620 — كلمةٌ واحدةٌ في الحالين بدل «تعمل/متوقّفة» (اللونُ يقول الحال) */ word?: string; disabled?: boolean; onToggle: (on: boolean) => void; /** D-1257 — لوحةُ البطاقة التي تجلس عليها (داكنةٌ في «النهاري»)؛ غيابُها = ثيمُ الصفحة */ palette?: Tokens }) {
  const app = useApp();
  const t = app.t;
  const tokens = palette ?? app.tokens;
  return (
    <Pressable
      onPress={() => onToggle(!on)}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        height: 28,
        paddingStart: 5,
        paddingEnd: 12,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: on ? tokens.accent + "99" : tokens.border,
        backgroundColor: tokens.surface2,
      }}
    >
      {/* 🆕 T915 (أحمد ١١ ديسمبر: «خلها واضح انه زر تشغيل») — **مسارٌ ومقبضٌ ينزلق** بدل القرص وحدَه: القرصُ كان يُقرأ علامةً لا زرّاً.
          المقبضُ في آخر المسار مشغّلاً وأوّلِه موقوفاً — `flex-end`/`flex-start` تتبع اتّجاهَ الصفحة فتنعكس في العربيّ بلا حساب */}
      <View style={{ width: 32, height: 18, borderRadius: 9, padding: 2, flexDirection: "row", justifyContent: on ? "flex-end" : "flex-start", backgroundColor: on ? tokens.accent : tokens.border }}>
        <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: on ? tokens.onAccent : tokens.muted }} />
      </View>
      <Text size={12} weight="700" color={on ? tokens.accent : tokens.muted}>
        {word ?? (on ? t.toWatchOn : t.toWatchOff)}
      </Text>
    </Pressable>
  );
}

/** 🆕 T915 — **السطرُ تحت مفتاح القائمة يقول حالَها** («تظهر/لا تظهر في أكمل المشاهدة»): الكلمةُ «تشغيل» وحدَها لا تقول ماذا تشغّل */
function PlayHint({ on, palette }: { on: boolean; palette: Tokens }) {
  const { t } = useApp();
  /* سطرٌ واحدٌ يصغر قليلاً بدل أن يُقصّ: «Not in Continue Watching» تلامس عمودَ ١٣٦ على أندرويد ٣٦٠ */
  return (
    <Text size={11} color={palette.muted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ marginTop: 2, lineHeight: 13 }}>
      {on ? t.listPlayHintOn : t.listPlayHintOff}
    </Text>
  );
}

/* 🗑️ T630 — `Sep` (فاصلُ العلامات) حُذف: الخاناتُ الثابتةُ تفصل بنفسها (انظر شريطَ العلامات) */

const styles = StyleSheet.create({
  nums: { fontVariant: ["tabular-nums"], flexShrink: 1 },
  /* T631 — ظلُّ العنوان فوق الملصقات: إزاحةٌ رأسيّةٌ فقط (الأفقيّةُ لا تنقلب في RTL) ونصفُ قطرٍ يرسمه أندرويد (صفرٌ لا يُرسم) */
  /* الأندرويد يقصّ الظلَّ عند حدود النصّ نفسِه (`setShadowLayer`) — هامشٌ عموديٌّ يُعاد بسالبه يُبقي الهالةَ كاملةً ولا يحرّك السطر */
  titleShadow: { textShadowColor: "rgba(0,0,0,0.95)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6, paddingVertical: 3, marginVertical: -3 },
  /* T624 — العلامةُ تتقلّص (رقمُها يُقصّ) والرمزُ ثابت: فلا يختفي ★ عند تكبير الخطّ ١٫٣ في ٣٦٠ (مراجعةُ أندرويد) */
  /* T630 — والعلامةُ نفسُها خانةٌ ثابتة (`flex: 1`): لمسُها الخانةُ كلُّها، ورمزُها ورقمُها أوّلَها */
  mark: { flexDirection: "row", alignItems: "center", gap: 4, flex: 1, minWidth: 0 },
  /* T630 — خانةُ ★ أوسعُ بربع: رقمُها «8.5» أعرضُ من «12» (المراجعتان: ٣٨ نقطةً مقابل ٣٠) — فتتّسع في عمود ١٣٦ على أندرويد ٣٦٠ */
  rateSlot: { flex: 1.25 },
  /* T751 — رقمُ «المزيد» فوق ملصقٍ مظلَّل: ظلٌّ يفصله عن الصورة (والعموديُّ وحده كي لا ينقلب في RTL) */
  moreNum: { textShadowColor: "rgba(0,0,0,0.6)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6, fontVariant: ["tabular-nums"] },
  /* T726 — ملصقُ المروحة: ٨٢×١٢٣ على بُعد ١٦ من الأعلى، بظلٍّ يفصله عمّا خلفه. 🆕 T750 — المروحةُ صارت على الجوال وأندرويد معه
     (صفُّ قوائم «اكتشف»): خصائصُ الظلّ لآيفون وحده، فأندرويد يأخذ `elevation` — الملصقاتُ داخل غلافٍ بلا ارتفاع، فترتيبُها بينها
     وحدَها ولا تعلو كلامَ البطاقة */
  /* T751 — المقاسُ والموضعُ من `FANS` (المروحةُ مقاساتٌ عدّة)؛ هنا الشكلُ المشترك وحدَه */
  fanPoster: {
    position: "absolute",
    borderRadius: 9,
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});

/**
 * 🆕 T474 — **شارةُ العدّ على ملصق الحدث**: صغيرةٌ ووسطَ الخانة لا تتجاوزها (أحمد: «لا تدخل عالعمل الثاني» ثمّ «أ»)، ونصٌّ أطولُ
 * منها يمشي ولا يُقصّ («Tomorrow» — «خليها متحركه عشان تظهر بشكل كامل») بـ`MarqueeText` نفسِه.
 * 📐 **عرضُها يُقاس**: مسارُ `MarqueeText` عريضٌ عمداً فيملأ ما يُعطى — فالشارةُ تأخذ عرضَ نصِّها الطبيعيّ (يُقاس خفيّاً) أو عرضَ
 * الخانة أيّهما أصغر، **وتبقى مخفيّةً حتى يتمّ القياس** فلا تومض بعرض الخانة كلِّها.
 */
function EventBadge({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  const [room, setRoom] = useState(0);
  const [natural, setNatural] = useState(0);
  const PAD = 4;
  const ready = room > 0 && natural > 0;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 6, left: 3, right: 3, alignItems: "center" }}
      onLayout={(e) => setRoom(e.nativeEvent.layout.width - PAD * 2)}
    >
      {/* القياسُ الخفيّ: صفٌّ عريضٌ يترك النصَّ بطوله (حيلةُ `MarqueeText` نفسُها) */}
      <View style={{ position: "absolute", opacity: 0, width: 1000, flexDirection: "row" }}>
        <Text size={9} weight="700" numberOfLines={1} style={{ flexShrink: 0 }} onLayout={(e) => setNatural(Math.ceil(e.nativeEvent.layout.width))}>
          {text}
        </Text>
      </View>
      <View style={{ opacity: ready ? 1 : 0, width: ready ? Math.min(natural, room) + PAD * 2 : undefined, borderRadius: 999, backgroundColor: bg, paddingHorizontal: PAD, paddingVertical: 1 }}>
        <MarqueeText text={text} size={9} weight="700" color={fg} />
      </View>
    </View>
  );
}

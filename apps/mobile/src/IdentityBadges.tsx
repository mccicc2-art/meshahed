import { isLightTheme } from "@/core/themes";
import React from "react";
import { I18nManager, Linking, Platform, Pressable, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { useApp } from "./state";
import { haptic } from "./haptics";
import { Text } from "./ui";
import { nameIsRtl } from "./nameDir";
import { tabletUiSize, useTabletUI } from "./layout";
import { hasGoldBadge, isAiPersona, isFounder, isPartner, isPlus, isVerified, type PlanBearer } from "@/core/plan";

/**
 * ====== شاراتُ الهويّة — مكوّنٌ واحدٌ للتطبيق كلِّه (D-1134 → D-1142) ======
 *
 * **شكلُ الويب نفسُه** (`AccountIdentity.tsx`: `PlanPill` ثمّ `VerifiedBadge`) بقاعدة الطبقة نفسِها
 * (`@/core/plan`): قرصٌ «PARTNER»/«PLUS» ثمّ ختمُ التوثيق الذهبيّ.
 *
 * 🔴 **D-1142 — كان في رأس الرئيسيّة وحدَه** (D-1134)، وبطاقةُ الإعدادات بقيت على الشكلين القديمين (خطُّ ✓
 * رفيعٌ وقرصُ «+») — أحمد بتسجيل: «خلّي الصح والبارتنر بالشكل الصحيح مثل فالهوم». **شكلان لشارةٍ واحدة
 * عطلٌ** (القاعدة ٣)، فانتقل الشكلُ إلى هنا ويقرؤه كلُّ من يرسم اسمَ صاحب الحساب.
 *
 * الألوانُ ثابتةٌ هناك (`BRAND` · `INK`) لا ثيميّة — علامةٌ لا سطح؛ والمقاساتُ نسبةٌ من خطِّ الاسم (`PILL_EM`
 * ٠٫٨٢): العرضُ إلى الارتفاع ٣٨:١٦ (PLUS) و٦٢:١٦ (PARTNER)، نصفُ القطر ٥:١٦، الخطُّ ٩:١٦.
 * 🆕 T510 — **قرصُ الكلمة (PLUS · PARTNER · AI) بقامة حروف الاسم** (`WORD_EM`، أحمد ٢٢ نوفمبر بالمسطرة على لقطة «KHALID
 * ALSEHLI»: «يساوي أعلى الكلمة وأسفل الكلمة»، ثمّ «بلس ثقّلها»): كان أطولَ من الحروف الكبيرة (٠٫٨٢ من الخطّ، وقامتُها ٠٫٧)،
 * فصار بقامتها، والكلمةُ بوزن ٨٠٠ والإطارُ ١٫٥ — فلا يخفّ وقد قصُر. والقرصُ عائلةٌ واحدة فتبعه PARTNER وAI؛ وGOLD باقٍ على
 * `PILL_EM` (أحمد: «قولد ممتاز»).
 */
const BRAND = "#FFD400";
const INK = "#050505";
const PILL_EM = 0.82;
/** قامةُ الحرف الكبير في Poppins (٠٫٧ من الخطّ) — ارتفاعُ قرص الكلمة */
const WORD_EM = 0.7;
/** نِسَبُ قرص الكلمة من ارتفاعه (لوحُ T510): الخطُّ ٨٫٤:١٦، العرضُ ٣٢:١٦ (PLUS) · ٥٤:١٦ (PARTNER) · ٢١:١٦ (AI) */
const WORD_FS = 8.4 / 16;
const WORD_BORDER = 1.5;
const VERIFIED = require("../assets/icons/verified-badge.png");

/** الحالُ مقروءةً من صفّ الحساب (`PlanBearer`) — أو محسوبةً في الخادم كما في `/api/v1/me/settings` */
/** 🆕 D-1563 — `ai`: شخصيّةٌ من شخصيّات لوبز AI (اختياريٌّ فلا ينكسر من يبني الرايات بيده — `/api/v1/me/settings`) */
/** 🆕 `gold`: شارةُ GOLD (خطّةُ Loopz+ v2 §٤) — اختياريّةٌ كـ`ai` فلا ينكسر من يبني الرايات بيده */
export type IdentityFlags = { partner: boolean; plus: boolean; founder: boolean; verified: boolean; ai?: boolean; gold?: boolean };

export function identityFlags(p: PlanBearer | null | undefined): IdentityFlags {
  return { partner: isPartner(p), plus: isPlus(p), founder: isFounder(p), verified: isVerified(p), ai: isAiPersona(p), gold: hasGoldBadge(p) };
}

/** ألوانُ GOLD من اللوح (`Badges`) — علامةٌ لا سطح، فلا تتبع الثيم؛ والشكلُ نفسُه في `AccountIdentity` بالويب */
const GOLD_INK = "#2A1A00";
const GOLD_EDGE = "#C2860B";
/**
 * 🆕 D-gold-perks — **ذهبُ مزايا Gold خارج الشارة** (إطارُ بطاقتي في لوحة الداعمين، زرّا «اللوحة/انضم»، سطرُ «داعم لوبز منذ»):
 * لونٌ واحدٌ هنا لا نسخةٌ في كلّ شاشة. الإطارُ يُرى على الثيمين، أمّا الكتابةُ فـ#FFC21A تذوب على أبيض `daylight` فتغمق هناك.
 */
/** حدُّ بطاقة الذهبيّ (T340): ذهبٌ بين طرفَي تدرّج الشارة (`#FFD200` · `#F59E0B`) */
export const GOLD_FRAME = "#E9A80F";
export function useGoldText(): string {
  const { themeId } = useApp();
  return isLightTheme(themeId) ? "#8A5A00" : "#FFC21A";
}
/* 🆕 T337 — **شعارُ لوبز الأصليُّ نفسُه** لا رسمُ ∞ ثانٍ (أحمد ٦ نوفمبر: «طابقه تماماً مع شعار لوبز الأصلي» — كان الخطُّ رفيعاً
   والحلقتان متشابكتين): `loopz-mark-xl.png` مقصوصاً على حدوده (٢:١) ومصبوغاً بحبر الذهبيّ، بلا تعديلٍ في شكله — قاعدةُ D-145 */
const MARK = require("../assets/icons/loopz-mark-badge.png");
/* 🆕 T338 — **«GOLD» بوزن ٨٠٠** (أحمد: «ثقيلة نفس درجة شعار لوبز»، «١أ»): كتلةُ الشعار تُثقل العينَ فوق سماكة خطّه (قيس ٠٫٠٩٧ من
   القرص ≈ جذعُ ٧٠٠)، فاختار ٨٠٠ من ثلاث صور. `Text` يضع `style` بعد العائلة فتغلب هنا وحدَها؛ وقبل تحميل الخطوط لا تُطلب عائلةٌ غائبة */
const GOLD_WEIGHT = { fontFamily: "Poppins-800" } as const;

/**
 * 🆕 T337 — **كلمةُ الشارة إلى وسطها على الآيفون** (لقطةُ أحمد ٦ نوفمبر): بسطرٍ ضيّقٍ (١٫١٥ من الخطّ) يضع الآيفون حروفَ Poppins
 * أعلى من وسط صندوقها — قيس في اللقطة نحو ٠٫٠٩ من ارتفاع القرص فوق مركز الشعار (≈٠٫١٥ من مقاس الخطّ). **أندرويد قيس على جوال
 * خالد في الوسط تماماً فلا يُمسّ.** إزاحةُ رسمٍ لا تغيّر المساحة التي تأخذها الكلمة.
 */
function wordNudge(fs: number) {
  return Platform.OS === "ios" ? { transform: [{ translateY: 0.15 * fs }] } : null;
}

/**
 * 🆕 **قرصُ GOLD** — نِسَبُ اللوح من ارتفاع القرص: حشوةٌ ٥:١٦ · فجوةٌ ٣:١٦ · خطٌّ ٩:١٦ · الشعارُ بعرض ١٢٫٥:١٦ وارتفاع ٦٫٢٥:١٦ (T337).
 * التدرّجُ رسمٌ (`react-native-svg`، في البناء منذ زمن) لا حزمةٌ جديدة؛ وعرضُه من قياس المحتوى (`onLayout`) فيُرسم خلفه تماماً.
 */
function GoldPill({ hgt, label }: { hgt: number; label: string }) {
  const { fontsReady } = useApp();
  const [w, setW] = React.useState(0);
  const fs = (9 / 16) * hgt;
  const r = (5 / 16) * hgt;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height: hgt, borderRadius: r, flexDirection: "row", alignItems: "center", gap: (3 / 16) * hgt, paddingHorizontal: (5 / 16) * hgt, overflow: "hidden", direction: "ltr" }}
    >
      {w > 0 ? (
        <Svg width={w} height={hgt} style={{ position: "absolute", left: 0, top: 0 }}>
          <Defs>
            <LinearGradient id="lzGold" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFE680" />
              <Stop offset="0.45" stopColor="#FFD200" />
              <Stop offset="1" stopColor="#F59E0B" />
            </LinearGradient>
          </Defs>
          <Rect x={0.5} y={0.5} width={w - 1} height={hgt - 1} rx={r - 0.5} fill="url(#lzGold)" stroke={GOLD_EDGE} strokeWidth={1} />
          {/* الضوءُ الداخليّ (`inset 0 1px 0`) خطٌّ أبيضُ شفّافٌ تحت الحدّ العلويّ */}
          <Rect x={r} y={1.5} width={Math.max(0, w - 2 * r)} height={1} fill="rgba(255,255,255,0.55)" />
        </Svg>
      ) : null}
      <Text fixed size={fs} weight="700" color={GOLD_INK} style={[{ letterSpacing: (1.1 / 9) * fs, lineHeight: fs * 1.15, writingDirection: "ltr" }, fontsReady ? GOLD_WEIGHT : null, wordNudge(fs)]}>GOLD</Text>
      <Image source={MARK} style={{ width: (12.5 / 16) * hgt, height: (6.25 / 16) * hgt }} contentFit="contain" accessible={false} />
    </View>
  );
}

/**
 * 🆕 T739 — **قرصُ الكلمة قطعةً واحدة** (كان دالّةً داخل `IdentityBadges`): صفحةُ «المكافآت» تحتاج قرصَ PLUS نفسَه بأحجامٍ أخرى
 * (أحمد ٣ ديسمبر: «حط بادج بلس» في بطاقة ما كسبه، وتحت كلِّ جائزةٍ من جوائز أوائل الأسبوع) — ونسخةٌ ثانيةٌ منه عيب.
 * النِّسَبُ نسبُ لوح T510 من الارتفاع؛ والحدُّ ١٫٥ بقامة الاسم ويغلظ مع القرص الكبير فلا يبدو خيطاً.
 */
function WordPill({ text, h, w, tracking, label }: { text: "PLUS" | "PARTNER" | "AI"; h: number; w: number; tracking: number; label: string }) {
  const { fontsReady } = useApp();
  const fs = h * WORD_FS;
  return (
    <View accessibilityRole="image" accessibilityLabel={label} style={{ width: (w / 16) * h, height: h, borderRadius: (5 / 16) * h, borderWidth: Math.max(WORD_BORDER, h * 0.05), borderColor: BRAND, backgroundColor: INK, alignItems: "center", justifyContent: "center" }}>
      <Text fixed size={fs} weight="700" color={BRAND} style={[{ letterSpacing: (tracking / 9) * fs, lineHeight: fs * 1.15, writingDirection: "ltr" }, fontsReady ? GOLD_WEIGHT : null, wordNudge(fs)]}>{text}</Text>
    </View>
  );
}

/** 🆕 T739 — شارةُ PLUS وحدَها بارتفاعٍ يُعطى (صفحةُ «المكافآت») — القرصُ نفسُه الذي بجانب الأسماء */
export function PlusBadge({ height }: { height: number }) {
  const { t } = useApp();
  return <WordPill text="PLUS" h={height} w={32} tracking={1.3} label={t.plusBadge} />;
}

/**
 * 🆕 D-1454 — `sealOnly`: ختمُ التوثيق وحدَه بلا حبّة PARTNER/PLUS — للتنبيهات (أحمد ١٧ أكتوبر: «في التنبيهات لا تظهر علامة
 * شريك أو بلس، فقط الصح حقّ التوثيق»)، حيث الشارةُ عقدةٌ داخل جملةٍ عربيّةٍ والحبّةُ العريضةُ تتداخل مع الاسم على iOS.
 */
/**
 * 🆕 T510 — `onGold`: شارةُ GOLD تُضغط فتفتح لوحةَ الداعمين (أحمد ٢٢ نوفمبر: «إذا أحد ضغط على قولد يوديه لصفحة الداعمين») —
 * بدلَ سطر «♡ داعم لوبز منذ …» الذي حُذف من الملفّ. الشكلُ هو هو، واللمسُ يتّسع بـ`hitSlop` لأنّ القرصَ أصغرُ من الإصبع.
 */
export function IdentityBadges({ flags, nameSize: rawName, sealOnly = false, onGold, nameFixed = false }: { flags: IdentityFlags; nameSize: number; sealOnly?: boolean; onGold?: () => void; /** 🆕 T778 — الاسمُ بجانبها `fixed` (اسمُ الملفّ) فلا تكبر معه */ nameFixed?: boolean }) {
  /* 🆕 T778 — القرصُ يُقاس من مقاس الاسم المرسوم: على الآيباد الاسمُ يمرّ بسلّم الخطّ، فالقرصُ يكبر معه؛ وكلمتُه `fixed`
     (قامتُها من القرص نفسِه) كي لا تكبر داخله مرّةً ثانيةً فتخرج من حدّه */
  const tabUI = useTabletUI();
  const nameSize = tabUI && !nameFixed ? tabletUiSize(rawName) : rawName;
  const { t } = useApp();
  /* 🆕 D-1563 — «AI» تظهر حتى مع `sealOnly`: هي ما يقول من الكاتب، لا طبقةٌ تُخفى في التنبيهات */
  const ai = !!flags.ai;
  /* 🆕 ⚖️ **و«FOUNDER» حُذفت** (أحمد ٢ نوفمبر ٢٠٢٦: «فاندر شيلها»، نقضٌ لـD-833): **الشارةُ تقول الاشتراكَ وحدَه** — كالويب حرفاً
     (`AccountIdentity`). **و`flags.founder` يبقى في النوع** لأنّ مستدعين كُثُراً يمرّرونه، **ولا يُقرأ هنا أبداً.** */
  /* 🆕 GOLD يغلب PARTNER وPLUS (`hasGoldBadge`): شارةٌ واحدةٌ بجانب الاسم كما في الويب */
  const gold = !sealOnly && !!flags.gold;
  const word = sealOnly || gold ? null : flags.partner ? "PARTNER" : flags.plus ? "PLUS" : null;
  const hgt = nameSize * PILL_EM;
  /* 🆕 T510 — قرصُ الكلمة بقامة حروف الاسم (انظر `WORD_EM`) */
  const wh = nameSize * WORD_EM;
  /* الختمُ بمقاس الرئيسيّة عند اسمٍ ٢٠ (١٦) — ويتناسب مع أيِّ اسم */
  const seal = Math.round((16 / 20) * nameSize);
  const wordPill = (text: "PLUS" | "PARTNER" | "AI", w: number, tracking: number, label: string) => <WordPill text={text} h={wh} w={w} tracking={tracking} label={label} />;
  return (
    <>
      {ai ? wordPill("AI", 21, 0.6, t.aiBadge) : null}
      {gold ? (
        onGold ? (
          <Pressable
            onPress={() => {
              haptic.pick();
              onGold();
            }}
            accessibilityRole="link"
            accessibilityLabel={t.goldBadge}
            hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <GoldPill hgt={hgt} label={t.goldBadge} />
          </Pressable>
        ) : (
          <GoldPill hgt={hgt} label={t.goldBadge} />
        )
      ) : null}
      {word === "PLUS" ? wordPill("PLUS", 32, 1.3, t.plusBadge) : word === "PARTNER" ? wordPill("PARTNER", 54, 1.1, t.partnerBadge) : null}
      {flags.verified ? <Image source={VERIFIED} style={{ width: seal, height: seal }} contentFit="contain" accessibilityLabel={t.verifiedBadge} /> : null}
    </>
  );
}

/** T865 — قامةُ علامة X من خطّ الاسم (الخيار «ج») */
const X_EM = 0.5;

/**
 * 🆕 T855 — **علامةُ X بعد شارة GOLD** (أحمد ٨ ديسمبر: «ب) بعد شارة GOLD» ثمّ «علامه اكس فقط بدون دائرة» و«ارتفاعها في السطر مساوي
 * لقوله ماتكون اصغر او اعلى منه»): حرفُ X وحدَه في وسط سطر الاسم، ويكبر معه في الآيباد كما يكبر قرصُ GOLD — وقامتُه `X_EM` (T865). الـ`viewBox` مقصوصٌ على حدود الحرف فارتفاعُه المرسومُ هو القامةُ لا أقلّ.
 * يظهر لحسابٍ وثّق X وحدَه (`person.x` لا يُملأ إلّا بـ`x_verified_at`)، والضغطةُ تفتح حسابَه في X (تطبيقه إن كان مثبّتاً).
 * لونُه لونُ النصّ (أسودُ في الثيم الفاتح وأبيضُ في الداكن) — شعارُ X أحاديُّ اللون أصلاً.
 */
export function XMark({ nameSize: rawName, nameFixed = false, handle, url }: { nameSize: number; nameFixed?: boolean; handle: string; url: string }) {
  const { tokens } = useApp();
  const tabUI = useTabletUI();
  const nameSize = tabUI && !nameFixed ? tabletUiSize(rawName) : rawName;
  /* T865 — **نصفُ خطّ الاسم** (أحمد ٨ ديسمبر بلقطة norah: «علامة اكس كبيره صغرها»، ثمّ «ج» من ثلاثة أحجام): بقامة GOLD بدا أكبرَ منها —
     الحرفُ كتلةٌ صمّاءُ والقرصُ فيه فراغٌ حول كلمته. صار نحو ثلاثة أخماس ما كان، في وسط السطر كما كان */
  const h = nameSize * X_EM;
  const w = (h * 21.573) / 19.5;
  return (
    <Pressable
      onPress={() => {
        haptic.pick();
        void Linking.openURL(url).catch(() => {});
      }}
      accessibilityRole="link"
      accessibilityLabel={`X @${handle}`}
      /* جانباه ٢ لا ٨: بينه وبين GOLD أربعٌ، ولمسٌ أوسعُ يسرق طرفَ GOLD — وجهتُه تتبع خطَّ الاسم فالجانبان معاً (مراجعةُ الوكيل) */
      hitSlop={{ top: 14, bottom: 14, left: 2, right: 2 }}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <Svg width={w} height={h} viewBox="1.254 2.25 21.573 19.5">
        <Path fill={tokens.fg} d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </Svg>
    </Pressable>
  );
}

/**
 * 🆕 D-gold-perks — **زرُّ Gold المحدَّد** (أحمد ١٠ نوفمبر: «بدل سهم … خلي بنفس حجم قولد زر اللوحة وزر انضم»): إطارٌ ذهبيٌّ ونصٌّ
 * ذهبيٌّ على السطح، والشارةُ نفسُها ممتلئةٌ — فلا يُخلط الزرُّ بالشارة. مقاسان لا شكلان:
 * بارتفاع شارة GOLD بجانب اسمٍ ٢٠ (٠٫٨٢ منه) وعرضِها المقيس؛ في صفوف صفحة الاشتراك.
 * 🆕 T510 — مقاسُ `line` (سطرُ «♡ داعم لوبز منذ …» تحت النبذة) حُذف مع السطر: صار البابُ شارةَ GOLD نفسَها (`onGold`).
 * الارتفاعُ حدٌّ أدنى لا ثابت (خطُّ الواجهة الكبير يكبر ولا يُقصّ)، واللمسُ ٤٤ بـ`hitSlop` لأنّ الشكلَ أصغرُ منها.
 */
export function GoldButton({ label, onPress, width, a11yRole = "button" }: { label: string; onPress: () => void; width?: number; a11yRole?: "button" | "link" }) {
  const ink = useGoldText();
  const hgt = 20 * 0.82;
  return (
    <Pressable
      onPress={() => {
        haptic.pick();
        onPress();
      }}
      accessibilityRole={a11yRole}
      accessibilityLabel={label}
      hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
      style={({ pressed }) => ({
        minWidth: width || 48,
        minHeight: hgt,
        paddingHorizontal: 6,
        paddingVertical: 0,
        borderRadius: (5 / 16) * hgt,
        borderWidth: 1,
        borderColor: GOLD_FRAME,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text size={10} weight="800" color={ink} numberOfLines={1} style={{ lineHeight: 13 }}>{label}</Text>
    </Pressable>
  );
}

/**
 * 🆕 T627 — **الاسمُ وشارتُه بجهة الاسم** (أحمد ٢٩ نوفمبر «أ»: في كلّ مكان): الشارةُ بعد الاسم في جهة كتابته — يمينَ الاسم الإنجليزيّ
 * ويسارَ العربيّ، أيّاً كانت لغةُ الجهاز. يلفّ الاسمَ والشارةَ وحدهما (لا الوقتَ ولا النقاط في الصفّ نفسِه): صفٌّ بعرض محتواه يُقلب
 * (`row-reverse`) حين تخالف جهةُ الاسم جهةَ الواجهة، فلا يتحرّك مكانُه في صفّه — يتبدّل ترتيبُ الاثنين فقط.
 */
export function NameRow({ name, gap = 4, children }: { name: string | null | undefined; gap?: number; children: React.ReactNode }) {
  const flip = nameIsRtl(name) !== I18nManager.isRTL;
  /* `box-none`: سحبةٌ تبدأ على الاسم تصل إلى ما تحته، والشارةُ وحدَها تلتقط ضغطتَها (مراجعةُ أندرويد) */
  return <View pointerEvents="box-none" style={{ flexDirection: flip ? "row-reverse" : "row", alignItems: "center", gap, flexShrink: 1, minWidth: 0 }}>{children}</View>;
}

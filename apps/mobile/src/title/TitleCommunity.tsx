import { ReviewText } from "./ReviewText";
import { ReviewToolbar } from "./ReviewToolbar";
import { MentionList, useMentions } from "../messages/mentions";
import { applyFormat, REVIEW_MAX_RAW, REVIEW_MAX_VISIBLE, clampReview, visibleLength } from "@/core/reviewMarkup";
import { platformFromSource, type FavCharacter, type Feeling, type Platform, type RatingExtras } from "@/core/ratingExtras";
import { CastRow, FeelingRow, WatchRow, WhenPanel, WherePanel, useRateExtras, type RateExtrasTarget } from "./RateExtras";
import { SeasonWhen, commitSeasonDates, useSeasonWhen, type WhenTarget } from "./SeasonWhen";
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { REVIEW_IMAGES_MAX, reviewImageKey, type ReviewImage } from "@/core/reviewImages";
import { ReviewImageCarousel, ReviewImagePanel, ReviewImageThumbs } from "../reviewImages/ReviewImages";
import { Alert, FlatList, I18nManager, Keyboard, Platform as RNPlatform, Pressable, View, type TextInputInstance, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { themeById, themeScheme } from "@/core/themes";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text, TextInput, contentIsRtl } from "../ui";
import { Icon, STAR } from "../icons";
import { markChildren } from "./ReviewMarkInput";
import { haptic } from "../haptics";
import { Chip } from "../library/Chip";
import { GradesChart } from "../member/GradesChart";
import { railGrow, useRtlRailPin } from "../rtlRailPin";
import { gradeHistogram } from "@/core/profileReviews";
import { Sheet } from "../library/Sheet";
import { StarRow } from "./StarRow";
import { radius } from "../theme";
import { num } from "@/core/i18n";
import { posterFor } from "../poster";
import type { TitleCommunityPayload } from "../contracts";
import { SYSTEM_FONT_CAP } from "../fontScale";
import Svg, { Defs, LinearGradient as SvgLinear, Rect, Stop } from "react-native-svg";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { PERSONA_READ_IN, personaLang, personaOf } from "@/core/personas";
import { avatarSource } from "../avatarSource";
/* T727 — الصفوفُ الأفقيّةُ تنزف إلى حافّة الشاشة بحشوة الصفحة نفسِها (٣٦ على الآيباد) لا ١٦ صمّاء */
import { PAGE_PAD } from "../layout";
import { RailEndBleed } from "./TitleExtras";

/**
 * ====== تبويبُ المجتمع — نسخةُ `TitleCommunityTab` للقراءة (Phase 11-D · D3 · D-956) ======
 *
 * 🆕 T681 (أحمد ١ ديسمبر): الرسمُ أوّلاً (عمودٌ يُضغط فيصفّي ما تحته) · «قيّمه» نجومٌ تحفظ وقلمٌ للرأي · الآراءُ (وجهٌ · اسمٌ · ★ · النصُّ خلف
 * «فيها حرق» حتى يُضغط · ♥ والردود عدّاً) · نشراتُ لوبز وأخبارُه سطراً وتاريخاً ·
 * **«النقاش ↗»** بابٌ إلى `/talk/{kind}/{id}` حيث الردودُ والنشرُ (يبقى ويبيّاً بقرار
 * D3: نقاشٌ متشعّبٌ بعمقِ ٣ لا يُنسخ). **الكتابةُ الوحيدةُ هنا رأيي** — عبر
 * `track/rate` بحقل `review` (ورقةُ `ReviewSheet`)، بالحدود نفسِها.
 */
/** 🆕 T502 — اسمُ باب الغرفة من تبويب المراجعات (كلمةٌ لسطحٍ واحد، كـ`RATERS_WORDS`) */
const TALK_DOOR = { ar: "نقاش العمل", en: "Discussion" } as const;

export const communityKey = (kind: "tv" | "movie", id: number) => ["title:community", kind, id] as const;

export function useCommunity(kind: "tv" | "movie", id: number, enabled: boolean) {
  return useQuery({
    queryKey: communityKey(kind, id),
    queryFn: async () => (await api<TitleCommunityPayload>(`/api/v1/title/${kind}/${id}/community`)).data,
    staleTime: 60_000,
    enabled,
  });
}

export function CommunityTab({
  data,
  myRating,
  onEditReview,
  onQuickRate,
  onOpenTalk,
  onOpenReview,
  onLikeReview,
  onOpenPerson,
  locked = false,
}: {
  data: TitleCommunityPayload | undefined;
  myRating: number | null;
  onEditReview: () => void;
  /** 🆕 T681 — النجمةُ تحفظ مباشرةً («١أ»)، والتراجعُ توستٌ بيد الشاشة. غيابُه (الزائر) = النجمةُ تفتح الانبثاق */
  onQuickRate?: (n: number) => void;
  onOpenTalk: (path: string) => void;
  /** 🆕 11-M · M3 — الرأيُ يُضغط فيفتح خيطَه أصليّاً (`/review/…` في الويب) */
  onOpenReview?: (userId: string) => void;
  /** 🆕 D-1567 — قلبُ الرأي (الكتابةُ والكاشُ بيد الشاشة) */
  onLikeReview?: (r: TitleCommunityPayload["reviews"][number]) => void;
  /** 🆕 T474 — فيلمٌ لم يُعرض: الصفُّ يقول متى يُفتح التقييم (تقويمٌ لا نجوم) — والضغطُ يقوله توستاً بيد الشاشة */
  locked?: boolean;
  /** 🆕 T532 — وجهُ المقيِّم يفتح ملفَّه */
  onOpenPerson?: (username: string) => void;
}) {
  const { t, tokens, locale } = useApp();
  const ar = locale !== "en";
  /* 🆕 T681 — الرقمُ المختارُ في الرسم يصفّي ما تحته؛ لا يُحفظ (كان مقسّمُ «الكل/مراجعات/تقييمات» يُحفظ في الجهاز — حُذف بطلب أحمد) */
  const [grade, setGrade] = useState<number | null>(null);
  /* من قيّم بلا كتابة — غيري (تقييمي في صفّ «تقييمك»)، والأحدثُ أوّلاً */
  const bare = useMemo(
    () => (data?.raters ?? []).filter((r) => !r.has_review && !r.mine).sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "")),
    [data?.raters],
  );
  /* 🆕 T681 — أعمدةُ الرسم من الخادم (التقييماتُ كلُّها، والخاصّةُ تُعدّ)؛ خادمٌ أقدم بلا `bins` ⇒ العدُّ ممّا وصل من الصفوف.
     الشخصيّاتُ لا تدخل الأعمدة (درجتُها تُرسم ولا تُحسب — 226)، لكن مراجعتَها تظهر تحت رقمها حين يُختار («٢ب») */
  const bins = useMemo(() => data?.bins ?? countBins(data?.raters ?? []), [data?.bins, data?.raters]);
  /* الاختيارُ يُعاد فحصه مع كلّ جلب (مراجعتا آيفون ٥ وأندرويد ٥): عمودٌ صار صفراً لا يُضغط، ورسمٌ نزل تحت الخمسة يختفي —
     وفي الحالتين لا شيءَ على الشاشة يلغي تصفيةً عالقة */
  const h = gradeHistogram(bins);
  const g = grade != null && h.show && (h.bins[grade - 1] ?? 0) > 0 ? grade : null;
  const countWord = useCallback((n: number) => t.gradeRaters(n, num(n, locale)), [t, locale]);
  if (!data) {
    return (
      <View style={{ gap: 10 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ height: 72, borderRadius: radius.card, backgroundColor: tokens.surface2 }} />
        ))}
      </View>
    );
  }
  const reviews = g == null ? data.reviews : data.reviews.filter((r) => r.rating === g);
  const faces = g == null ? bare : bare.filter((r) => r.rating === g);
  const empty = data.reviews.length === 0 && bare.length === 0;
  const rated = myRating != null;
  return (
    <View style={{ gap: 14 }}>
      {/* ١ — الرسمُ أوّلاً بلا عنوانٍ ولا متوسّط (الرأسُ فيه)، ونجمةٌ بجانب ١ و١٠ والمختار. أقلُّ من خمسٍ ⇒ لا رسم */}
      <GradesChart bins={bins} grade={g} onGrade={setGrade} bare starAxis countWord={countWord} phraseAvg={false} />

      {/* ٢ — «قيّمه»: عشرُ نجومٍ تحفظ بالضغط وقلمٌ للمراجعة (أحمد ١ ديسمبر «١أ») — بدل بطاقة «رأيي» (D-1601). والنجومُ هنا بعرض
          الصفّ لا ١٥ نقطة: كانت عرضاً لا اختياراً لأنّ النجمةَ الصغيرة هدفٌ يُخطئه الإصبع، والآن هي الاختيار */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
        <Text size={13} weight="700" muted numberOfLines={1} maxFontSizeMultiplier={1} style={{ flexShrink: 1, maxWidth: 90 }}>{rated ? t.myRatingRow : t.rateItRow}</Text>
        {locked ? (
          <Pressable onPress={onEditReview} accessibilityRole="button" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="calendar" size={14} color={tokens.muted} />
            <Text size={13} muted numberOfLines={1} style={{ flex: 1 }}>{t.rateOpensOnRelease}</Text>
          </Pressable>
        ) : (
          <View style={{ flex: 1 }}>
            <StarRow
              spread
              size={18}
              value={myRating}
              onChange={(n) => {
                if (n == null || n === myRating) return; // الضغطُ على تقييمي نفسِه لا يكتب شيئاً — الحذفُ في الانبثاق
                if (onQuickRate) onQuickRate(n);
                else onEditReview();
              }}
            />
          </View>
        )}
        {locked ? null : (
          <Pressable onPress={onEditReview} hitSlop={10} accessibilityRole="button" accessibilityLabel={ar ? (data.my_review?.review ? "عدّل مراجعتي" : "اكتب مراجعتي") : data.my_review?.review ? "Edit my review" : "Write my review"}>
            <Icon name="edit" size={18} color={tokens.muted} />
          </Pressable>
        )}
      </View>

      {/* ٣ — المراجعاتُ (مراجعتي أوّلُها بترتيب الخادم) مصفّاةً بالرقم المختار */}
      {reviews.length ? (
        <View style={{ gap: 4 }}>
          {reviews.map((r) => (
            <ReviewRow key={r.user_id} r={r} onOpen={onOpenReview ? () => onOpenReview(r.user_id) : undefined} onLike={onLikeReview ? () => onLikeReview(r) : undefined} />
          ))}
        </View>
      ) : null}

      {/* ٤ — من قيّم بلا كتابةٍ وجوهاً كصفّ المجتمع: الصورةُ والاسمُ ونجمتُه بجانبه (أحمد ١ ديسمبر) — آخرَ التبويب */}
      {/* مفتاحُ الرقم يعيد الشريطَ إلى أوّله مع كلّ تصفية — أندرويد بالعربيّة يُبقي إزاحتَه حين يضيق المحتوى فيفتح من منتصفه */}
      {faces.length ? <RaterFaces key={g ?? "all"} raters={faces} onOpen={onOpenPerson} /> : null}

      {g != null && !reviews.length && !faces.length ? (
        /* العمودُ يعدّ الحساباتِ الخاصّة ولا يسمّيها — فقد يُختار رقمٌ لا يظهر تحته أحد */
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 12 }}>{t.titleRevNoneAtGrade}</Text>
      ) : null}

      {/* 🗑️ T683 — نشراتُ لوبز وأخبارُه خرجت من تبويب المراجعات (أحمد ١ ديسمبر بلقطة «Ted Lasso»: «هذي احذفها» — «٢ أ»): ليست مراجعات
          وتدفعها إلى الأسفل. النشراتُ باقيةٌ في «نقاش العمل»، والأخبارُ في حساب لوبز */}
      {empty ? (
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 12 }}>{ar ? "لا مراجعات بعد — كن أوّلَ من يكتب." : "No reviews yet — be the first."}</Text>
      ) : null}

      {/* 🆕 T502 — بابُ النقاش مكانٌ آخر («نقاش العمل»). خطٌّ واحدٌ في التبويب (أحمد: «تحت فيه تكرار خطين») هو خطُّ صفّ «قيّمه» —
          فلا خطَّ هنا؛ المسافةُ تفصل */}
      <Button label={`${TALK_DOOR[ar ? "ar" : "en"]} ↗`} variant="ghost" onPress={() => onOpenTalk(data.talk_path)} />
    </View>
  );
}

/** عددُ كلّ درجةٍ من صفوف المقيِّمين — حين لا يرسل الخادمُ `bins` (قبل هجرة 288 أو خادمٌ أقدم) */
function countBins(raters: { rating: number }[]): { grade: number; n: number }[] {
  const m = new Map<number, number>();
  for (const r of raters) m.set(r.rating, (m.get(r.rating) ?? 0) + 1);
  return [...m].map(([g, n]) => ({ grade: g, n }));
}

/**
 * 🆕 T681 — **وجوهُ من قيّم بلا كتابة** (أحمد ١ ديسمبر: «بصور الأشخاص مثل المجتمع والاسم والتقييم جنب الاسم»): شريطٌ أفقيٌّ بدل
 * صفوف `RatedRow` — الوجهُ يفتح الملفّ. على آيفون بالعربيّة `useRtlRailPin` يثبّت بدايةَ الشريط يميناً (كصفّ الطاقم)
 */
type Rater = NonNullable<TitleCommunityPayload["raters"]>[number];
const RaterFaces = React.memo(function RaterFaces({ raters, onOpen }: { raters: Rater[]; onOpen?: (username: string) => void }) {
  const { tokens, locale } = useApp();
  const { props: pin } = useRtlRailPin<Rater>();
  /* T728 — بلا نزفٍ من جهة النهاية حين يجاوره عمودُ الآيباد الجانبيّ (`RailEndBleed`) */
  const endPad = useContext(RailEndBleed) ?? PAGE_PAD;
  const sep = locale === "en" ? ", " : "، ";
  const renderItem = useCallback(
    ({ item: r }: { item: Rater }) => {
      const go = r.username && onOpen ? () => onOpen(r.username as string) : undefined;
      return (
        <Pressable
          disabled={!go}
          onPress={go}
          accessibilityRole={go ? "link" : undefined}
          accessibilityLabel={`${r.name}${sep}${num(r.rating, locale)}/${num(10, locale)}`}
          style={({ pressed }) => ({ width: 80, alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ width: 52, height: 52, borderRadius: 26, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
            {r.avatar_url ? <Image source={avatarSource(r.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="people" size={20} color={tokens.muted} />}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3, maxWidth: 80 }}>
            <Text size={12} weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{r.name}</Text>
            <Icon name="star-filled" size={10} color={STAR} />
            <Text size={11} weight="700" color={tokens.accent} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>{num(r.rating, locale)}</Text>
          </View>
        </Pressable>
      );
    },
    [onOpen, tokens, locale, sep],
  );
  return (
    <FlatList
      {...pin}
      horizontal
      data={raters}
      keyExtractor={(r) => r.user_id}
      showsHorizontalScrollIndicator={false}
      style={{ marginStart: -PAGE_PAD, marginEnd: -endPad }}
      /* `railGrow`: شريطٌ قصيرٌ (وجهٌ أو ثلاثة — الغالب) يبدأ من اليمين في آيفون العربيّة لا من اليسار (T606) */
      contentContainerStyle={railGrow({ gap: 6, paddingStart: PAGE_PAD, paddingEnd: endPad })}
      renderItem={renderItem}
    />
  );
});

/**
 * 🆕 T383 — **زرُّ «اقرأ بالعربية / Read in English» تحت مراجعة شخصيّةٍ AI** — واحدٌ للأسطح الثلاثة في التطبيق (مجتمعُ العمل ·
 * ملفُّ الشخصيّة · خيطُ المراجعة)، واسمُه بلغة النصّ الذي يفتحه. الحالةُ عند المستدعي: هو من يعرف أيَّ نصٍّ يرسم.
 */
export function PersonaAltButton({ alt, flip, onFlip }: { alt: { lang: "ar" | "en" }; flip: boolean; onFlip: () => void }) {
  const { locale } = useApp();
  return (
    <Pressable onPress={onFlip} hitSlop={8} accessibilityRole="button" style={{ alignSelf: "flex-start" }}>
      <Text size={12} weight="700" muted autoDir>{PERSONA_READ_IN[flip ? personaLang(locale) : alt.lang]}</Text>
    </Pressable>
  );
}

/** D-1036 — مُصدَّرٌ: صفحةُ القائمة الأصليّة ترسم آراءَ الناس بالصفِّ نفسِه (شكلٌ واحدٌ للرأي) */
export function ReviewRow({ r, onOpen, onLike }: { r: TitleCommunityPayload["reviews"][number]; onOpen?: () => void; onLike?: () => void }) {
  const { t, tokens, locale } = useApp();
  const [reveal, setReveal] = useState(!r.has_spoiler);
  /* 🆕 D-1563 — مراجعةُ شخصيّةٍ AI هي هذا الصفُّ نفسُه: حلقةٌ بلونها و«AI» بجانب الاسم. 🆕 D-1565 — **ودرجتُها نجمةُ الصفّ كالعضو**
     (لا تدخل متوسّطَ الجمهور)، **ولا وصفَ تحت الاسم** — صفُّ العضو بلا سطرٍ ثانٍ، ووصفُها في ملفّها؛ يبقى نطاقُها إن كان (موسم) */
  const persona = r.persona ? personaOf(r.user_id) : null;
  /* 🆕 D-1567 — **شاراتُ كلِّ حساب** (PLUS · شريك · موثّق) لا الشخصيّات وحدَها: الخادمُ صار يرسل حالةَ الحساب كما في صفحة
     الردود (أحمد ٢٩ أكتوبر: «الحسابات الثانية ليه ما هو ظاهر عندها بلس؟») — و«AI» من المعرّف كما كانت */
  const flags = identityFlags({ id: r.user_id, plan: r.plan ?? null, founder: r.founder ?? null, verified_at: r.verified_at ?? null });
  const badged = flags.ai || flags.partner || flags.plus || flags.verified;
  const liked = !!r.liked_by_me;
  /* 🆕 T383 — **نصُّ الشخصيّة الآخر** (أحمد ١٤ نوفمبر: واجهةٌ إنجليزيّة ويبي المراجعة بالعربي): الخادمُ يرسله مع المنشور،
     والزرُّ يبدّل المتنَ في مكانه، واسمُه بلغة النصّ الذي يفتحه. `Text content` يأخذ جهتَه من النصّ نفسِه (D-1234) */
  const alt = r.persona?.alt ?? null;
  const [flip, setFlip] = useState(false);
  const body = alt && flip ? alt.text : r.review;
  /* 🆕 11-M · M3 — **الصفُّ بابُ خيطه** حين يمرّر المستدعي `onOpen` (تبويبُ مجتمع العمل)، وقراءةٌ وحدَها في صفحة القائمة */
  return (
    <Pressable disabled={!onOpen} onPress={onOpen} accessibilityRole={onOpen ? "link" : undefined} style={{ gap: 6, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: persona ? 2 : 0, borderColor: persona?.color }}>
          {r.avatar_url ? <Image source={avatarSource(r.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <NameRow name={r.name}>
            <Text size={13} weight="700" style={{ flexShrink: 1 }} numberOfLines={1}>{r.name}</Text>
            {badged ? <IdentityBadges flags={flags} nameSize={13} /> : null}
            </NameRow>
          </View>
          {persona && r.persona?.scope ? (
            <Text size={11} muted numberOfLines={1}>{r.persona.scope}</Text>
          ) : null}
        </View>
        {r.rating != null ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Icon name="star-filled" size={12} color={STAR} />
            <Text size={12} weight="700" color={tokens.accent}>{num(r.rating, locale)}</Text>
          </View>
        ) : null}
      </View>
      {r.review || r.images?.length ? (
        reveal ? (
          <View style={{ gap: 4 }}>
            {r.review ? <ReviewText text={body ?? ""} /> : null}
            {alt ? <PersonaAltButton alt={alt} flip={flip} onFlip={() => setFlip((v) => !v)} /> : null}
            {/* 🆕 T784 — صورُ الرأي تتبدّل وحدها (أحمد «١ أ»)، والحرقُ يحجبها مع النصّ */}
            {r.images?.length ? <ReviewImageCarousel images={r.images} /> : null}
          </View>
        ) : (
          <Pressable onPress={() => setReveal(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Icon name="eye-off" size={13} color={tokens.muted} />
            <Text size={13} muted>{t.spoilerMark}</Text>
          </Pressable>
        )
      ) : null}
      {/* T744 (أحمد ٣ ديسمبر) — **سطرٌ مرتّب**: القلبُ والردودُ في أوّله والتاريخُ في آخره (يساراً بالعربيّة)، كشريط مراجعات الملفّ */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {/* 🆕 D-1567 — **القلبُ زرٌّ هنا** حين يمرّر المستدعي `onLike` (تبويبُ مجتمع العمل؛ ومراجعتي عدٌّ لا زرّ) — قلبُ المراجعة
            نفسُه الذي يكتبه خيطُها (`community/like`)، ولونُه لونُ قلب الخيط */}
        {/* T610 (س٤٧ «ب») — ومراجعتي زرٌّ أيضاً منذ الهجرة ٢٧٧ */}
        {onLike ? (
          <Pressable onPress={onLike} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.likesLabel} accessibilityState={{ selected: liked }} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Icon name={liked ? "heart-filled" : "heart"} size={13} color={liked ? tokens.accent : tokens.muted} />
            {r.likes > 0 ? <Text size={11} color={liked ? tokens.accent : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{num(r.likes, locale)}</Text> : null}
          </Pressable>
        ) : r.likes > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Icon name="heart" size={12} color={tokens.muted} />
            <Text size={11} muted>{num(r.likes, locale)}</Text>
          </View>
        ) : null}
        {r.replies > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Icon name="comment" size={12} color={tokens.muted} />
            <Text size={11} muted>{num(r.replies, locale)}</Text>
          </View>
        ) : null}
        <Text size={11} muted style={{ marginStart: "auto", fontVariant: ["tabular-nums"] }}>{r.updated_at.slice(0, 10)}</Text>
      </View>
    </Pressable>
  );
}

/**
 * لوحةُ التقييم — النجومُ ١–١٠ والرأيُ و«فيه حرق»؛ الحفظُ عبر `track/rate` (بيد المستدعي). **مكوّنٌ واحدٌ لكلِّ تقييم** — العملُ من
 * «شاهدته» ومن آخر حلقة ومن نجمة الترويسة ومن تبويب المراجعات، والحلقةُ من نجمتها، والقائمةُ من ورقتها (D-1033 · D-1052).
 *
 * 🆕 T690 — **تصميمٌ جديد** (أحمد ١ ديسمبر بعد ستّ جولات: «لا ابغا نجوم» · «ما ابغاها شاشه كامله» · «سطر واحد من ١٠ نجوم» ثمّ مقترحُ
 * المصمّم البصريّ «ج» و«نفذ هذا»):
 * - **ورقةٌ من الأسفل بطول محتواها** لا انبثاقٌ في الوسط (عُدولٌ عن D-1032 بطلبه) — وفي رأسها وهجٌ من ألوان الملصق.
 * - **الرقمُ بطلُ اللوحة** (٨٠ بأرقامٍ ثابتة العرض فلا يقفز بين ٩ و١٠) وتحته **كلمتُه** بالأصفر («رائع»)، وخلفه هالةٌ صفراءُ تقوى
 *   كلّما ارتفع. قبل الاختيار شرطةٌ خافتة و«قيّم هذا العمل».
 * - **سطرٌ واحدٌ من عشر نجوم** بهيئة `hero`: الفارغةُ مصمتةٌ خافتة، والتي وقف عندها الإصبعُ أكبرُ قليلاً.
 * - **الرأيُ مطويٌّ** في سطرٍ هادئ («أضف رأيك بكلمات») يتّسع حقلاً حين يُضغط، و**«فيه حرق للأحداث» يظهر وقتَ الكتابة وحدَه**
 *   (سؤالُه: «خيار الحرق يظهر وقت الكتابه؟»). وحين يُكتب يصغر الرقمُ إلى سطرٍ كي يبقى زرُّ الحفظ فوق لوحة المفاتيح.
 * - **زرٌّ واحد «احفظ تقييمي»** — الإغلاقُ بـ× والرجوع (و«لاحقاً» يبقى في سؤال ما بعد «شاهدته»).
 * - **سطرُ مجتمع لوبز في الأسفل** بابُ تبويب المراجعات — مكانَ «عرض جميع التقييمات» (سؤالُه: «ما الغاية منه؟ موجود في المراجعات»).
 * ⚖️ «فيه حرق» **رقاقةٌ لا مفتاحُ تبديل**: عائلتا التحكّم اثنتان (segmented · chip) ومفتاحٌ ثالثٌ عيبٌ يُبلَّغ.
 */
/** 🆕 T721 — أدنى قامةٍ للحقل: ثلاثةُ أسطر (كما كان) */
const FIELD_MIN = 3 * 22 + 24;

export function ReviewSheet({
  initial,
  busy,
  onClose,
  liked,
  onSave,
  title,
  head,
  prompt = false,
  onRemove,
  community,
  images,
  extras,
  onUndo,
  seasonWhen,
}: {
  /**
   * 🆕 T925 (أحمد ١١ ديسمبر: «هذي الثنتين أبغاها في صفحة وحدة وفيه خيار تحديد تاريخ لكل موسم» — «س٥١ د»): تاريخُ ما عُلّم للتوّ
   * تحت النجوم في الورقة نفسِها، و«احفظ» واحدٌ يحفظ الاثنين. يصل بعد ردّ الخادم (الحلقاتُ المضافة) فيظهر القسمُ حين يصل.
   */
  seasonWhen?: { showTmdbId: number; target: WhenTarget | null; onDone: (updated: number | null) => void };
  /** 🆕 T914 — الشعورُ والشخصيّةُ (والوقتُ والمنصّةُ للحلقة والفيلم): الحلقةُ والفيلمُ وحدهما يمرّرانه — المسلسلُ والقائمةُ بدونه */
  extras?: RateExtrasTarget;
  /** 🆕 T914 — «تراجع» عن «شاهدتها» حين صعدت الورقةُ بعد التأشير من الرئيسيّة (حلّت محلَّ الشريط الصغير) */
  onUndo?: () => void;
  initial: { rating: number | null; review: string | null; has_spoiler: boolean; /** 🆕 T784 */ images?: ReviewImage[] };
  /** 🆕 T784 — صورُ الرأي (تصميمُ «أ»): تُعرض حين يُمرَّر العملُ — رأيُ العمل وحدَه؛ الحلقةُ والقائمةُ بلا صور */
  images?: { kind: "tv" | "movie"; id: number; seasons: number[]; /** 🆕 T788 — مراجعةُ حلقة: صورُها وحدها */ episode?: { s: number; e: number } };
  /** D-1015 — اسمُ السؤال: «قيّم هذا العمل» افتراضاً، أو «قيّم الموسم س الحلقة ص» — يُقرأ سطراً تحت الاسم حين يختلف */
  title?: string;
  /** رأسُ اللوحة: ما يُقيَّم. `posterPath` غائبٌ (لا `null`) = لا ملصقَ له أصلاً (قائمة — D-1052). `sub` سطرُ النوع والسنة */
  head?: { name: string; posterPath?: string | null; sub?: string };
  /** صعد وحدَه بعد «شاهدته»/آخر حلقة — لا فتحه صاحبُه */
  prompt?: boolean;
  /** «حذف تقييمي» — يُرسم فقط لمن له تقييمٌ محفوظ */
  onRemove?: () => void;
  /** 🆕 T690 — سطرُ مجتمع لوبز وبابُه إلى تبويب المراجعات — يغيب حين لا مقيِّمين وفي سؤال ما بعد «شاهدته» */
  community?: { avg: number; votes: number; onOpen: () => void };
  busy: boolean;
  /** 🆕 T939 (أحمد ١٢ ديسمبر «س٦٧ ج») — قلبُ «أعجبني» في رأس الورقة: المفضّلةُ نفسُها التي في صفحة العمل (للأعمال وحدَها) */
  liked?: { on: boolean; onToggle: () => void };
  onClose: () => void;
  onSave: (v: { rating: number; review: string | null; has_spoiler: boolean; images?: ReviewImage[]; /** 🆕 T914 — ما تغيّر وحدَه */ extras?: RatingExtras }) => void;
}) {
  const { t, tokens, locale, themeId } = useApp();
  const light = themeScheme(themeById(themeId)) === "light";
  const [rating, setRating] = useState(initial.rating ?? 0);
  const [body, setBody] = useState(initial.review ?? "");
  /* T939 — الحقلُ بأبنائه لا بـ`value`، فغلافُ `TextInput` لا يرى النصَّ ليختار جهتَه: تُحسب هنا من النصِّ نفسِه (`contentIsRtl`) */
  const bodyRtl = (body ? contentIsRtl(body) : null) ?? I18nManager.isRTL;
  const bodyDir = { textAlign: bodyRtl ? ("right" as const) : ("left" as const), writingDirection: bodyRtl ? ("rtl" as const) : ("ltr" as const) };
  const input = useRef<TextInputInstance>(null);
  /* 🆕 T924 — التحديدُ لشريط التنسيق: يُقرأ من الحقل، ويُكتب مرّةً بعد التنسيق ثمّ يُترك (تحديدٌ مقيَّدٌ يقفل المؤشّر) */
  const sel = useRef({ start: 0, end: 0 });
  const [forceSel, setForceSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const mention = useMentions(body, (fn) => setBody(fn), [], input, { search: true });
  const fmt = (kind: Parameters<typeof applyFormat>[2] | "mention") => {
    if (kind === "mention") {
      /* `@` في آخر النصّ، بمسافةٍ قبله إن لزمت: قائمةُ الأسماء تقرأ آخرَ النصّ كما في الرسائل، فالعلامةُ في وسطه لا تجد قائمةً
         واختيارُ اسمٍ كان سيكتب في غير مكانها (مراجعةُ الوكيل، البند ٣) */
      const at = body.length;
      const pre = at > 0 && !/\s/.test(body[at - 1] ?? "") ? " @" : "@";
      setBody(body + pre);
      setForceSel({ start: at + pre.length, end: at + pre.length });
      return;
    }
    const r = applyFormat(body, sel.current, kind);
    setBody(r.text);
    setForceSel(r.cursor);
  };
  useEffect(() => {
    if (!forceSel) return;
    sel.current = forceSel;
    const h = setTimeout(() => setForceSel(undefined), 50);
    return () => clearTimeout(h);
  }, [forceSel]);
  const shown = visibleLength(body);
  const nearLimit = shown > REVIEW_MAX_VISIBLE - 200;
  const hitCount = mention.hits.length;
  const [spoiler, setSpoiler] = useState(initial.has_spoiler);
  const [imgs, setImgs] = useState<ReviewImage[]>(initial.images ?? []);
  /* 🆕 T788 — لوحةُ الصور مكانَ لوحة المفاتيح (أحمد «٣ أ»): `null` = لا لوحة، وإلّا تبويبُها */
  const [panel, setPanel] = useState<"art" | "gif" | null>(null);
  /* 🆕 T914 — ما حول التقييم: يُقرأ حين تُفتح الورقة، وما يلمسه صاحبُه وحدَه يُرسل (`dirty`) — فلا يمحو الحفظُ اختياراً لم يصل بعد */
  const rx = useRateExtras(extras);
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [fav, setFav] = useState<FavCharacter | null>(null);
  const [watchedAt, setWatchedAt] = useState<string | null>(null);
  const [platform, setPlatform] = useState<Platform | null>(null);
  /* 🆕 T951 (الهجرة ٣٣٠) — قلبُ الحلقة: يُزرع ممّا حُفظ ويُكتب مع الحفظ (`extras.liked`). العملُ قلبُه «المفضّلة» (`liked` من الشاشة) */
  const [epLiked, setEpLiked] = useState(false);
  const dirty = useRef<Set<keyof RatingExtras>>(new Set());
  const seeded = useRef(false);
  /* المقترَحُ من المزامنة (لا اختيارُ صاحبه): يُكتب مع الحفظ، ولا يجعل الإغلاقَ يسأل «تتجاهل؟» (مراجعةُ الوكيل) */
  const suggested = useRef<Platform | null>(null);
  useEffect(() => {
    /* يُزرع من جلبٍ بعد فتح الورقة لا من كاشٍ قديم — فلا يظهر الشعورُ فارغاً بعد حفظٍ قريب */
    const m = rx.isFetchedAfterMount ? rx.data?.mine : undefined;
    if (!m || seeded.current) return;
    seeded.current = true;
    if (!dirty.current.has("feeling")) setFeeling(m.feeling);
    if (!dirty.current.has("fav")) setFav(m.fav);
    if (!dirty.current.has("liked") && typeof m.liked === "boolean") setEpLiked(m.liked);
    if (!dirty.current.has("watched_at")) setWatchedAt(m.watched_at);
    if (!dirty.current.has("platform")) {
      const sug = m.platform ?? platformFromSource(m.source);
      setPlatform(sug);
      if (!m.platform && sug) suggested.current = sug;
    }
  }, [rx.data, rx.isFetchedAfterMount]);
  const touch = (k: keyof RatingExtras) => dirty.current.add(k);
  const sw = useSeasonWhen(seasonWhen?.target);
  const [dating, setDating] = useState(false);
  /* التواريخُ تُرسل وحدَها ولا تنتظر التقييم: «احفظ» بلا نجومٍ يحفظها ويُغلق (من أراد التاريخَ ولم يُرد التقييم) */
  const saveDates = (then?: () => void) => {
    if (!seasonWhen || !sw.dirty) return then?.();
    setDating(true);
    commitSeasonDates(seasonWhen.showTmdbId, sw)
      .then((n) => {
        sw.reset();
        seasonWhen.onDone(n);
      })
      .catch(() => seasonWhen.onDone(null))
      .finally(() => {
        setDating(false);
        then?.();
      });
  };
  const [xPanel, setXPanel] = useState<"when" | "where" | null>(null);
  const extrasOut = (): RatingExtras | undefined => {
    if (!extras || (!dirty.current.size && !suggested.current)) return undefined;
    const o: RatingExtras = {};
    if (dirty.current.has("feeling")) o.feeling = feeling;
    if (dirty.current.has("fav")) o.fav = fav;
    if (dirty.current.has("liked") && extras.ep) o.liked = epLiked;
    if (extras.watch && dirty.current.has("watched_at") && watchedAt) o.watched_at = watchedAt;
    if (extras.watch && (dirty.current.has("platform") || (suggested.current && platform === suggested.current))) o.platform = platform;
    return Object.keys(o).length ? o : undefined;
  };
  const openPanel = (tab: "art" | "gif") => {
    Keyboard.dismiss();
    input.current?.blur();
    setPanel(tab);
  };
  const imgsChanged = (initial.images ?? []).map(reviewImageKey).join() !== imgs.map(reviewImageKey).join();
  /* 🆕 T951 — قلبُ الرأس: للعمل من الشاشة (المفضّلة فوراً)، وللحلقة محلّيٌّ يُحفظ مع التقييم */
  /* ↪️ مراجعةُ T951 — يظهر قلبُ الحلقة بعد أن يصل ما حُفظ (لا لمسةَ على قيمةٍ مفترَضة تقلب الإعجاب)، ولمسُه بلا نجومٍ يُسأل عنه عند الإغلاق */
  const heart = liked ?? (extras?.ep && rx.isFetchedAfterMount ? { on: epLiked, onToggle: () => { touch("liked"); setEpLiked((v) => !v); } } : undefined);
  /* الرأيُ المكتوبُ من قبل يُفتح حقلاً — لا يُخفى نصٌّ يملكه صاحبُه خلف سطرٍ مطويّ */
  const [open, setOpen] = useState(!!initial.review?.trim());
  const [focus, setFocus] = useState(false);
  const had = initial.rating != null;
  const ask = title ?? t.rateTitle;
  const poster = head?.posterPath ? posterFor(head.posterPath, 44) : null;
  const glow = head?.posterPath ? posterFor(head.posterPath, 92) : null;
  /* 🆕 T721 — ارتفاعُ لوحة المفاتيح بعد أن تستقرّ (أندرويد يحتاجه لحدّ الورقة، والقياسُ بعد الحركة لا أثناءها) */
  const [kbH, setKbH] = useState(0);
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      input.current?.blur();
      setFocus(false);
      setKbH(0);
    });
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKbH(e.endCoordinates.height));
    return () => {
      sub.remove();
      show.remove();
    };
  }, []);
  /* وقتَ الكتابة يصغر الرقمُ ويغيب سطرُ المجتمع: الحفظُ يبقى فوق لوحة المفاتيح على أصغر هاتف (مراجعتا آيفون وأندرويد) */
  /* 🆕 T788 — ولوحةُ الصور مكانَ لوحة المفاتيح تُبقي الرأسَ مطويّاً والنجومَ غائبة: القامةُ نفسُها */
  const writing = open && (focus || panel != null);
  /**
   * 🆕 T721 (أحمد ٢ ديسمبر بلقطة: «احتاج المربع يكبر وقت كتابة رد، ما أقدر آخذ راحتي»، ثمّ «١أ» و«المربع بعد ما يتمدد تختفي النجوم»):
   * وقتَ الكتابة **يُطوى الرأسُ في سطرٍ** (الرقمُ وكلمتُه تحت الاسم بدل سطر النوع والسنة) **وتغيب النجومُ والرقمُ الكبير**، و**يملأ الحقلُ
   * ما بقي** فوق لوحة المفاتيح — كان أربعةَ أسطرٍ ثابتة. القامةُ تُقاس لا تُخمَّن: أعلى الورقة (من موضع رأسها) فوق حدِّها بكم؟ الحقلُ يكبر
   * بقدر ذلك فترتفع الورقةُ حتى حدّها (أسفلَ شريط الحالة بثمانٍ — حدُّ `Sheet` نفسُه)، فالحفظُ يبقى فوق اللوحة. القياسُ الثاني يجد الفرقَ صفراً فيقف.
   */
  const insets = useSafeAreaInsets();
  const headRef = useRef<ViewInstance>(null);
  const fieldNow = useRef(0);
  const [fieldH, setFieldH] = useState<number | null>(null);
  /* حارسُ الحدّ (مراجعةُ الوكيل): إن كبر الحقلُ بقدرٍ ولم يرتفع الرأسُ بمثله فالورقةُ بلغت حدَّها الآخر (٨٨٪ على آيفون الصغير) —
     يُردّ الفرقُ ويقف القياس، وإلّا كبر الحقلُ بلا نهايةٍ ونزل الحفظُ تحت اللوحة */
  const lastY = useRef<number | null>(null);
  const lastGrow = useRef(0);
  const settled = useRef(false);
  const fit = useCallback(() => {
    if (!writing || settled.current) return;
    headRef.current?.measureInWindow((_x, y) => {
      if (typeof y !== "number" || fieldNow.current <= 0) return;
      if (lastGrow.current > 0 && lastY.current != null) {
        const moved = lastY.current - y;
        const grew = lastGrow.current;
        lastGrow.current = 0;
        if (moved < grew - 2) {
          settled.current = true;
          setFieldH((h) => (h == null ? h : Math.max(FIELD_MIN, h - (grew - Math.max(0, moved)))));
          return;
        }
      }
      /* أعلى الورقة = أعلى الرأس − حشوتُه (١٦) − المقبضُ (٤٤ − ١٦)؛ وحدُّها أسفلَ شريط الحالة بثمانٍ (حدُّ `Sheet`) */
      const top = y - 44;
      const next = Math.max(FIELD_MIN, Math.round(fieldNow.current + top - (insets.top + 8)));
      const grow = next - fieldNow.current;
      if (Math.abs(grow) < 3) return;
      lastY.current = y;
      lastGrow.current = Math.max(0, grow);
      setFieldH(next);
    });
  }, [writing, insets.top]);
  useEffect(() => {
    /* كلُّ تبدّلٍ في الكتابة أو في قامة اللوحة (لوحةُ الرموز · لغةٌ أخرى) يبدأ من الحقل الأصليّ: الحارسُ يرى ارتفاعَ الرأس لا هبوطَه،
       فحقلٌ قيس على حدٍّ أوسع (قبل أن تستقرّ اللوحة) يبقى كبيراً ويدفع الحفظَ تحتها (مراجعةُ الوكيل الثانية) */
    setFieldH(null);
    lastY.current = null;
    lastGrow.current = 0;
    settled.current = false;
    /* ولا قياسَ قبل أن تستقرّ اللوحة: حدُّ الورقة على أندرويد يتبع ارتفاعَها */
    if (!writing || kbH === 0) return;
    const id = setTimeout(fit, 60);
    return () => clearTimeout(id);
    /* 🆕 T924 — قائمةُ الأسماء والعدّادُ يغيّران ما تحت الحقل: يُعاد القياسُ معهما فلا ينزل «حفظ» تحت اللوحة (مراجعةُ الوكيل، البند ٥) */
  }, [writing, kbH, fit, hitCount, nearLimit]);
  /* لوحةُ المفاتيح تُغلق (رجوعُ أندرويد الأوّل · سحبُ آيفون) والحقلُ لا يفقد تركيزَه وحدَه ⇒ نُفقده إيّاه، فيعود الرقمُ الكبيرُ وسطرُ
     المجتمع و«حذف تقييمي» (مراجعتا آيفون وأندرويد) */
  /* ما كُتب لا يضيع بلمسةٍ خاطئة: الإغلاقُ (× · الرجوع · السحب · خارج الورقة) يسأل حين تغيّر النصّ */
  const close = () => {
    if (body.trim() === (initial.review ?? "").trim() && !imgsChanged && !(extras && dirty.current.size && rating) && !(extras?.ep && dirty.current.has("liked")) && !sw.dirty) return onClose();
    Alert.alert(t.rateDiscardAsk, undefined, [
      { text: t.cancelLabel, style: "cancel" },
      { text: t.setDiscard, style: "destructive", onPress: onClose },
    ]);
  };
  const sub = head?.sub ?? (title && title !== t.rateTitle ? title : undefined);
  const showCommunity = !!community && community.votes > 0 && !prompt && !writing;
  /* قبل الاختيار: «قيّم هذا العمل» — إلّا إن قال سطرُ الرأس السؤالَ (الحلقة · القائمة) فلا يُكرَّر */
  const word = rating ? t.rateWords(rating) : sub ? " " : ask;
  return (
    <Sheet
      title={ask}
      onClose={close}
      /* أحمد ٦ ديسمبر «٢ أ»: الرجوعُ ولوحةُ الصور مفتوحةٌ يغلقها وحدَها ويُبقي ما كُتب — كلوحة المفاتيح التي تحلّ محلّها */
      onBack={() => (xPanel ? setXPanel(null) : panel ? setPanel(null) : close())}
      scroll
      backdrop={
        glow ? (
          <>
            <Image source={{ uri: glow }} style={{ position: "absolute", left: "-15%", top: "-60%", width: "130%", height: "220%", opacity: light ? 0.3 : 0.6 }} contentFit="cover" blurRadius={36} cachePolicy="memory-disk" />
            <Svg style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} width="100%" height="100%">
              <Defs>
                <SvgLinear id="rateGlow" x1="0" y1="0" x2="0" y2="1">
                  {/* النهاريُّ يبدأ بحجابٍ أكثف: نصٌّ داكنٌ خافتٌ فوق ملصقٍ داكنٍ مغبَّش لا يُقرأ (مراجعةُ آيفون) */}
                  <Stop offset="0" stopColor={tokens.bg} stopOpacity={light ? 0.4 : 0} />
                  <Stop offset="0.45" stopColor={tokens.bg} stopOpacity={0.55} />
                  <Stop offset="1" stopColor={tokens.bg} stopOpacity={1} />
                </SvgLinear>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#rateGlow)" />
            </Svg>
          </>
        ) : undefined
      }
      header={
        head ? (
          <View ref={headRef} collapsable={false} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {head.posterPath === undefined ? null : (
              <View style={{ width: 44, aspectRatio: 2 / 3, borderRadius: 9, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2 }}>
                {poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              {/* الاسمُ كاملاً على سطرين — لا «…» (قاعدةُ أحمد) */}
              <Text size={16} weight="700" numberOfLines={writing ? 1 : 2}>{head.name}</Text>
              {writing ? (
                /* 🆕 T721 — وقتَ الكتابة: الرقمُ وكلمتُه هنا (النجومُ والرقمُ الكبيرُ غابا) */
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }} accessible accessibilityLabel={rating ? `${num(rating, locale)}/${num(10, locale)} ${word}` : ask}>
                  <Text size={16} weight="700" color={rating ? tokens.fg : tokens.muted} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>{rating ? num(rating, locale) : "–"}</Text>
                  <Text size={14} weight="800" color={rating ? tokens.accent : tokens.muted} maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ flexShrink: 1 }}>{rating ? word : ask}</Text>
                </View>
              ) : prompt ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="check-line" size={13} color={tokens.success} />
                  <Text size={12} color={tokens.success}>{t.watchedMarked}</Text>
                  {onUndo ? (
                    <Pressable onPress={onUndo} hitSlop={12} accessibilityRole="button" style={{ marginStart: 8 }}>
                      <Text size={12} weight="800" color={tokens.accent}>{t.undoWatched}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : sub ? (
                <Text size={13} muted numberOfLines={2}>{sub}</Text>
              ) : null}
            </View>
            {/* القلبُ آخرَ الرأس وبينه وبين زرِّ الإغلاق فسحةٌ واضحة (مراجعةُ المصمّم: لمسةٌ خاطئةٌ على الإغلاق تُضيع التقييم) */}
            {heart ? (
              <Pressable
                onPress={() => {
                  haptic.pick();
                  heart.onToggle();
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityState={{ selected: heart.on }}
                accessibilityLabel={locale === "en" ? "Liked it" : "أعجبني"}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginEnd: 14 }}
              >
                <Icon name={heart.on ? "heart-filled" : "heart"} size={24} color={heart.on ? tokens.error : tokens.fg} />
              </Pressable>
            ) : null}
          </View>
        ) : undefined
      }
    >
      <View>
        {/* ١ — الرقمُ وكلمتُه: البطلُ، وهالتُه تقوى بالرقم؛ 🆕 T721 — وقتَ الكتابة يغيب (انتقل سطراً تحت الاسم في الرأس) */}
        {writing ? null : (
          /* الرقمُ وكلمتُه عنصرٌ مقروءٌ واحد يُعلَن حين يتبدّل (أندرويد) — كان مخفيّاً فلا يُعرف التقييمُ إلّا بالمرور على عشر نجوم */
          <View style={{ alignItems: "center", marginTop: 4 }} accessible accessibilityLabel={rating ? `${num(rating, locale)}/${num(10, locale)} ${word}` : ask} accessibilityLiveRegion="polite">
            {/* 🆕 T938 (أحمد ١٢ ديسمبر: «اللون الذهبي خلف الرقم اخفيه») — حُذفت هالةُ الرقم الذهبيّة */}
            {/* 🔴 T716 (أحمد بلقطة ٢ ديسمبر: «الرقم مش مضبوط، رأسه مو كامل») — سطرُ ٨٦ أقصرُ من رأس أرقام Poppins بمقاس ٨٠ (نحو ١١٠)،
                فقصّ آيفون أعلى الرقم. السطرُ ١٠٤ والزيادةُ كلُّها فوق الرقم، فيُستردّ بهامش −١٨ فوقه: الرقمُ كاملٌ في موضعه والصندوقُ ٨٦ كما كان فلا يتحرّك ما حوله */}
            <Text size={80} weight="700" color={rating ? tokens.fg : tokens.muted} maxFontSizeMultiplier={1} style={{ lineHeight: 104, marginTop: -18, fontVariant: ["tabular-nums"], letterSpacing: -2 }}>{rating ? num(rating, locale) : "–"}</Text>
            <Text size={rating ? 19 : 15} weight={rating ? "800" : "600"} color={rating ? tokens.accent : tokens.muted} maxFontSizeMultiplier={1.3} style={{ marginTop: 2 }}>{word}</Text>
          </View>
        )}
        {/* ٢ — سطرُ النجوم العشر، والأولى يميناً بالعربيّة؛ 🆕 T721 — يغيب وقتَ الكتابة («المربع بعد ما يتمدد تختفي النجوم») ويعود مع إغلاق اللوحة */}
        {writing ? null : (
          <View style={{ marginTop: 14 }}>
            <StarRow spread hero size={28} value={rating || null} onChange={(n) => setRating(n ?? 0)} />
          </View>
        )}
        {/* 🆕 T914 — الشعورُ ثمّ الشخصيّةُ ثمّ «شاهدتها · على» فوق صندوق المراجعة؛ ولوحتا الوقت والمنصّة مكانَها كلِّها */}
        {/* 🆕 T914 — الشعورُ ثمّ الشخصيّةُ ثمّ «شاهدتها · على» فوق صندوق المراجعة.
            🆕 T925 (أحمد ١١ ديسمبر بتسجيل: «إذا باختار الوقت والمنصّة الأشياء الباقية تختفي — ما أبغاها تختفي، كلّ شي يكون موجود» — «س٥٣ أ»):
            لوحتا الوقت والمنصّة تُفتحان تحت سطرهما والورقةُ كلُّها باقية — كانتا تحلّان محلَّ الشعور والشخصيّة والمراجعة حتى «تم».
            الاختيارُ يُطبَّق في لمسته، ولمسُ الزرّ نفسِه ثانيةً يطوي لوحتَه، والورقةُ تتمرّر إن طالت */}
        {extras && !writing ? (
          <View style={{ marginTop: 22, gap: 20 }}>
            <FeelingRow value={feeling} onChange={(f) => { touch("feeling"); setFeeling(f); }} />
            <CastRow cast={rx.data?.cast ?? []} loading={rx.isLoading} value={fav} onChange={(v) => { touch("fav"); setFav(v); }} />
            {extras.watch ? (
              <View style={{ gap: 14 }}>
                <WatchRow at={watchedAt} platform={platform} open={xPanel} onWhen={() => setXPanel((p) => (p === "when" ? null : "when"))} onWhere={() => setXPanel((p) => (p === "where" ? null : "where"))} />
                {xPanel === "when" ? (
                  <WhenPanel
                    inline
                    value={watchedAt}
                    onDone={(iso) => {
                      touch("watched_at");
                      setWatchedAt(iso ?? new Date().toISOString());
                    }}
                  />
                ) : xPanel === "where" ? (
                  <WherePanel
                    inline
                    value={platform}
                    movie={extras.kind === "movie"}
                    onPick={(p) => {
                      touch("platform");
                      setPlatform(p);
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
        {seasonWhen && !writing && sw.seasons.length ? (
          <View style={{ marginTop: 22 }}>
            <SeasonWhen state={sw} disabled={dating} />
          </View>
        ) : null}
        {/* ٣ — الرأيُ: سطرٌ مطويٌّ يتّسع حقلاً، و«فيه حرق» معه وحدَه */}
        <View style={{ marginTop: writing ? 4 : extras || (seasonWhen && sw.seasons.length) ? 16 : 24, gap: 12 }}>
          {open ? (
            <>
              <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
                ref={input}
                onChangeText={setBody}
                selection={forceSel}
                onSelectionChange={(e) => {
                  sel.current = e.nativeEvent.selection;
                }}
                autoFocus={!initial.review?.trim()}
                onFocus={() => {
                  setFocus(true);
                  /* العودةُ إلى الكتابة تُغلق لوحة الصور — هي مكانُ لوحة المفاتيح لا فوقها */
                  setPanel(null);
                }}
                onBlur={() => setFocus(false)}
                multiline
                /* 🆕 T924 («س٤٨ أ») — الحدُّ ما يُرى (العدّادُ أدناه)، والخامُّ بالرموز حارسٌ أعلى */
                maxLength={REVIEW_MAX_RAW}
                placeholder={t.reviewPlaceholder}
                placeholderTextColor={tokens.muted}
                textAlignVertical="top"
                onLayout={(e) => {
                  fieldNow.current = e.nativeEvent.layout.height;
                  if (writing && kbH > 0) fit();
                }}
                /* خارجَ الكتابة أربعةُ أسطرٍ حدّاً؛ 🆕 T721 — وقتَها قامةُ المساحة الباقية كلُّها (`fieldH`) وما زاد يُمرَّر داخله */
                /* 🆕 T831 — **الكتابةُ تبدأ من اليمين بالعربيّة** (تسجيلُ أحمد ٧ ديسمبر على الآيفون: الرأيُ يُكتب من اليسار). كان
                   `textAlign: "auto"` فيقرّره الحقلُ متعدّدُ الأسطر في الآيفون على اليسار — فصار باتّجاه الواجهة كبقيّة حقول
                   التطبيق (الملفُّ الشخصيّ · الرسائل · دعوةُ القائمة): يميناً بالعربيّة ويساراً بالإنجليزيّة */
                style={{ ...(writing && focus && fieldH != null ? { height: fieldH } : { minHeight: FIELD_MIN, maxHeight: 4 * 22 + 24 }), borderRadius: 14, borderWidth: 1, borderColor: focus ? tokens.accent : tokens.border, backgroundColor: tokens.surface2, padding: 12, fontSize: 15, lineHeight: 22, color: tokens.fg, ...bodyDir }}
              >
                {/* 🆕 T939 («س٦٧ ب») — أثرُ التنسيق وأنت تكتب والرموزُ باهتة (`ReviewMarkInput`) — الأبناءُ مكانَ `value` بالنصِّ نفسِه حرفاً */}
                {/* ⚠️ أندرويد: النصُّ كما هو حتى يُجرَّب على جهاز خالد — إعادةُ رسم القطع مع كلِّ حرفٍ قد تُربك تركيبَ لوحة Gboard العربيّة */}
                {RNPlatform.OS === "ios" ? markChildren(body, { fg: tokens.fg, muted: tokens.muted, tint: `${tokens.accent}33`, italic: tokens.accent }) : body}
              </TextInput>
              {/* 🆕 T924 — قائمةُ الأسماء بعد «@»، ثمّ شريطُ التنسيق وقتَ الكتابة وحدَه («س٤٦ أ»)، والعدّادُ قربَ الحدّ */}
              {writing && focus ? <MentionList hits={mention.hits} onPick={mention.pick} pad={4} /> : null}
              {writing && focus ? <ReviewToolbar onPress={fmt} /> : null}
              {nearLimit ? (
                <Text size={12} weight="600" color={shown > REVIEW_MAX_VISIBLE ? tokens.error : tokens.muted} style={{ alignSelf: "flex-end", fontVariant: ["tabular-nums"] }}>
                  {`${num(shown, locale)} / ${num(REVIEW_MAX_VISIBLE, locale)}`}
                </Text>
              ) : null}
              {/* 🆕 T784 — تصميمُ «أ»: المصغّراتُ فوق صفِّ «فيه حرق · صورة · GIF» — شكلُ كاتب الردود في النقاش (`Composer`) حرفاً */}
              {images ? <ReviewImageThumbs items={imgs} onRemove={(im) => setImgs((cur) => cur.filter((x) => reviewImageKey(x) !== reviewImageKey(im)))} /> : null}
              {/* 🆕 T914 (أحمد «٣١»): مع ما حول التقييم يظهر «فيها حرق» والصورةُ وGIF وقتَ الكتابة وحدَه — الصفُّ للوقت والمنصّة */}
              {extras && !writing && !imgs.length ? null : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Chip label={t.rateSpoiler} active={spoiler} onPress={() => setSpoiler((v) => !v)} leading={<Icon name={spoiler ? "eye-off" : "eye"} size={14} color={spoiler ? tokens.onAccent : tokens.muted} />} />
                {images ? (
                  <>
                    <Pressable
                      onPress={() => (panel === "art" ? setPanel(null) : openPanel("art"))}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={t.reviewImagesAddA11y}
                      accessibilityState={{ selected: panel === "art" }}
                      style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: panel === "art" ? tokens.accent : tokens.border, alignItems: "center", justifyContent: "center" }}
                    >
                      <Icon name="image" size={16} color={panel === "art" ? tokens.accent : tokens.muted} />
                    </Pressable>
                    <Chip label="GIF" active={panel === "gif"} onPress={() => (panel === "gif" ? setPanel(null) : openPanel("gif"))} />
                    {imgs.length ? <Text size={12.5} weight="600" muted style={{ marginStart: "auto", fontVariant: ["tabular-nums"] }}>{t.reviewImagesCount(imgs.length, REVIEW_IMAGES_MAX)}</Text> : null}
                  </>
                ) : null}
              </View>
              )}
            </>
          ) : (
            <Pressable
              onPress={() => setOpen(true)}
              accessibilityRole="button"
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 16, borderRadius: 14, backgroundColor: tokens.surface2, opacity: pressed ? 0.7 : 1 })}
            >
              <Icon name="edit" size={16} color={tokens.muted} />
              <Text size={15} muted style={{ flex: 1 }}>{t.rateAddReview}</Text>
            </Pressable>
          )}
          {/* ٤ — الحفظ: زرٌّ واحد؛ وفي سؤال ما بعد «شاهدته» «لاحقاً» بجانبه */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {prompt ? <Button label={t.tourLater} variant="ghost" onPress={close} /> : null}
            <Button
              label={rating || !sw.dirty ? t.rateSave : t.seasonWhenSave}
              busy={busy || dating}
              disabled={!rating && !sw.dirty}
              style={{ flex: 1 }}
              onPress={() => {
                /* T925 — التواريخُ مع التقييم في لمسةٍ واحدة؛ وبلا تقييمٍ تُحفظ وحدَها وتُغلق الورقة */
                if (!rating) return saveDates(onClose);
                saveDates();
                onSave({ rating, review: clampReview(body) || null, has_spoiler: spoiler && (!!body.trim() || imgs.length > 0), extras: extrasOut(), ...(images && (imgs.length || initial.images?.length) ? { images: imgs } : {}) });
              }}
            />
          </View>
          {had && onRemove && !prompt && !writing ? (
            <Pressable onPress={onRemove} hitSlop={8} disabled={busy} style={{ alignSelf: "center", paddingVertical: 2 }}>
              <Text size={13} color={tokens.error}>{t.deleteRating}</Text>
            </Pressable>
          ) : null}
        </View>
        {/* ٥ — سطرُ المجتمع: بابُ تبويب المراجعات */}
        {showCommunity && community ? (
          <Pressable
            onPress={community.onOpen}
            hitSlop={6}
            accessibilityRole="link"
            accessibilityLabel={t.rateCommunityA11y(num(Math.round(community.avg * 10) / 10, locale), t.gradeRaters(community.votes, num(community.votes, locale)))}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 6, marginTop: 18, opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name="star-filled" size={12} color={STAR} />
            <Text size={13} weight="600" style={{ fontVariant: ["tabular-nums"] }}>{num(Math.round(community.avg * 10) / 10, locale)}</Text>
            <Text size={13} muted>{t.rateCommunity(t.gradeRaters(community.votes, num(community.votes, locale)))}</Text>
            <Text size={13} weight="700" muted style={{ marginStart: 6 }}>{t.rateReviewsLink}</Text>
          </Pressable>
        ) : null}
      </View>
      {/* 🆕 T788 — لوحةُ الصور وGIF في ذيل الورقة مكانَ لوحة المفاتيح (أحمد «٣ أ»: «مثل الرسايل») — لا ورقةٌ فوق ورقة */}
      {images && panel && open ? (
        <ReviewImagePanel kind={images.kind} id={images.id} seasons={images.seasons} episode={images.episode} value={imgs} onChange={setImgs} tab={panel} onTab={setPanel} />
      ) : null}
    </Sheet>
  );
}


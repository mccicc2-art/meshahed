import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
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
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { PERSONA_READ_IN, personaLang, personaOf } from "@/core/personas";
import { avatarSource } from "../avatarSource";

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
  const empty = data.reviews.length === 0 && bare.length === 0 && data.bulletins.length === 0;
  const rated = myRating != null;
  return (
    <View style={{ gap: 14 }}>
      {/* ١ — الرسمُ أوّلاً بلا عنوانٍ ولا متوسّط (الرأسُ فيه)، ونجمةٌ بجانب ١ و١٠ والمختار. أقلُّ من خمسٍ ⇒ لا رسم */}
      <GradesChart bins={bins} grade={g} onGrade={setGrade} bare starAxis countWord={countWord} />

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
          <Pressable onPress={onEditReview} hitSlop={10} accessibilityRole="button" accessibilityLabel={ar ? (data.my_review?.review ? "عدّل رأيي" : "اكتب رأيي") : data.my_review?.review ? "Edit my review" : "Write my review"}>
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

      {data.bulletins.length ? (
        <View style={{ gap: 8 }}>
          {data.bulletins.slice(0, 8).map((b, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <Icon name="sparkle-star" size={13} color={tokens.accent} />
              <View style={{ flex: 1 }}>
                <Text size={13} style={{ lineHeight: 19 }}>{b.line}</Text>
                <Text size={11} muted>{b.at.slice(0, 10)}{b.replies ? ` · ${num(b.replies, locale)}` : ""}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {empty ? (
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 12 }}>{ar ? "لا آراءَ بعد — كن أوّلَ من يكتب." : "No reviews yet — be the first."}</Text>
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
            <Icon name="star-filled" size={10} color={tokens.accent} />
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
      style={{ marginHorizontal: -16 }}
      /* `railGrow`: شريطٌ قصيرٌ (وجهٌ أو ثلاثة — الغالب) يبدأ من اليمين في آيفون العربيّة لا من اليسار (T606) */
      contentContainerStyle={railGrow({ gap: 6, paddingHorizontal: 16 })}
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
            <Icon name="star-filled" size={12} color={tokens.accent} />
            <Text size={12} weight="700" color={tokens.accent}>{num(r.rating, locale)}</Text>
          </View>
        ) : null}
      </View>
      {r.review ? (
        reveal ? (
          <View style={{ gap: 4 }}>
            <Text size={14} content style={{ lineHeight: 21 }}>{body}</Text>
            {alt ? <PersonaAltButton alt={alt} flip={flip} onFlip={() => setFlip((v) => !v)} /> : null}
          </View>
        ) : (
          <Pressable onPress={() => setReveal(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Icon name="eye-off" size={13} color={tokens.muted} />
            <Text size={13} muted>{t.spoilerMark}</Text>
          </Pressable>
        )
      ) : null}
      <View style={{ flexDirection: "row", gap: 12 }}>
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
        <Text size={11} muted>{r.updated_at.slice(0, 10)}</Text>
      </View>
    </Pressable>
  );
}

/**
 * انبثاقُ التقييم — النجومُ ١–١٠ والتعليقُ و«فيها حرق»؛ الحفظُ عبر `track/rate` (بيد المستدعي).
 *
 * 🆕 D-1033 — **انبثاقٌ وسطيٌّ بتصميمٍ اختاره أحمد** (ثلاثُ مسودّاتٍ ثمّ «ممتاز نفّذ»): رأسٌ بملصق العمل
 * واسمِه وسطرِ حال، ثمّ **الدرجةُ رقماً كبيراً بلون التمييز** فوق عشر نجومٍ تملأ العرض، ثمّ حقلُ التعليق
 * **ظاهراً لا مطويّاً** (طلبُه)، ثمّ «فيها حرق»، ثمّ زرّان. **مكوّنٌ واحدٌ لكلِّ تقييم** — العملُ من «شاهدته»
 * ومن آخر حلقة ومن نجمة الترويسة ومن تبويب المجتمع، **والحلقةُ** من نجمتها: شكلان للسؤال نفسِه عيب.
 *
 * 🔑 **حالتان لا مكوّنان**: `prompt` (سؤالٌ صعد بعد «شاهدته»: سطرُ الحال أخضرُ «أُشّر كمُشاهَد»، والزرُّ
 * الثانويّ «لاحقاً») وغيرُها (فتحه صاحبُه: «إلغاء»، و«حذف تقييمي» إن كان له تقييمٌ ومرّر المنادي `onRemove`).
 * ⚖️ «فيها حرق» **رقاقةٌ لا مفتاحُ تبديل** كما في المسودّة: عائلتا التحكّم اثنتان (segmented · chip)
 * ومفتاحٌ ثالثٌ عيبٌ يُبلَّغ. **ولا نصَّ جديداً في القاموس** — كلُّ كلمةٍ هنا مفتاحٌ قائم.
 */
export function ReviewSheet({
  initial,
  busy,
  onClose,
  onSave,
  title,
  head,
  prompt = false,
  onRemove,
  allRatings,
}: {
  initial: { rating: number | null; review: string | null; has_spoiler: boolean };
  /** D-1015 — اسمُ السؤال: «قيّم هذا العمل» افتراضاً، أو «قيّم الموسم س الحلقة ص» */
  title?: string;
  /** رأسُ الانبثاق: العملُ الذي يُقيَّم — بلا رأسٍ يبقى العنوانُ النصّيّ */
  /** `posterPath` غائبٌ (لا `null`) = ما يُقيَّم لا ملصقَ له أصلاً (قائمة — D-1052): الاسمُ وحدَه بلا صندوقٍ فارغ */
  head?: { name: string; posterPath?: string | null };
  /** صعد وحدَه بعد «شاهدته»/آخر حلقة — لا فتحه صاحبُه */
  prompt?: boolean;
  /** «حذف تقييمي» — يُرسم فقط لمن له تقييمٌ محفوظ */
  onRemove?: () => void;
  /** 🆕 D-1628 — «عرض جميع التقييمات» لمن لم يقيّم بعد (البابُ من النجمة) — يغيب حين لا مقيِّمين */
  allRatings?: { label: string; onPress: () => void };
  busy: boolean;
  onClose: () => void;
  onSave: (v: { rating: number; review: string | null; has_spoiler: boolean }) => void;
}) {
  const { t, tokens, locale } = useApp();
  const [rating, setRating] = useState(initial.rating ?? 0);
  const [body, setBody] = useState(initial.review ?? "");
  const [spoiler, setSpoiler] = useState(initial.has_spoiler);
  const had = initial.rating != null;
  const ask = title ?? t.rateTitle;
  const poster = head?.posterPath ? posterFor(head.posterPath, 40) : null;
  return (
    <Sheet
      title={ask}
      onClose={onClose}
      placement="center"
      header={
        head ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {head.posterPath === undefined ? null : (
              <View style={{ width: 40, aspectRatio: 2 / 3, borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2 }}>
                {poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text size={17} weight="700" numberOfLines={1}>{head.name}</Text>
              {prompt ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="check-line" size={13} color={tokens.success} />
                  <Text size={12} color={tokens.success}>{t.watchedMarked}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : undefined
      }
    >
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
          <Text size={13} muted numberOfLines={1} style={{ flex: 1 }}>{had ? t.listReviewMine : ask}</Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 3 }}>
            <Text size={30} weight="700" color={rating ? tokens.accent : tokens.border} style={{ fontVariant: ["tabular-nums"], lineHeight: 36 }}>{rating ? num(rating, locale) : "–"}</Text>
            <Text size={13} muted style={{ fontVariant: ["tabular-nums"] }}>/{num(10, locale)}</Text>
          </View>
        </View>
        <StarRow spread size={22} value={rating || null} onChange={(n) => setRating(n ?? 0)} />
        <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
          value={body}
          onChangeText={setBody}
          multiline
          numberOfLines={3}
          maxLength={2000}
          placeholder={t.reviewPlaceholder}
          placeholderTextColor={tokens.muted}
          textAlignVertical="top"
          /* ثلاثةُ أسطرٍ لا ستّة: الصندوقُ في الوسط ولوحةُ المفاتيح تأخذ نصفَ الشاشة — وما زاد يُمرَّر داخل الحقل */
          style={{ minHeight: 3 * 22 + 24, maxHeight: 5 * 22 + 24, borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, padding: 12, fontSize: 15, lineHeight: 22, color: tokens.fg, textAlign: "left" }}
        />
        <View style={{ flexDirection: "row" }}>
          <Chip label={t.spoilerMark} active={spoiler} onPress={() => setSpoiler((v) => !v)} leading={<Icon name={spoiler ? "eye-off" : "eye"} size={14} color={spoiler ? tokens.onAccent : tokens.muted} />} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 }}>
          <Button label={prompt ? t.tourLater : t.cancelLabel} variant="ghost" onPress={onClose} />
          <Button label={t.doneLabel} busy={busy} disabled={!rating} style={{ flex: 1 }} onPress={() => onSave({ rating, review: body.trim() || null, has_spoiler: spoiler })} />
        </View>
        {had && onRemove && !prompt ? (
          <Pressable onPress={onRemove} hitSlop={8} disabled={busy} style={{ alignSelf: "center", paddingVertical: 4 }}>
            <Text size={13} color={tokens.error}>{t.deleteRating}</Text>
          </Pressable>
        ) : null}
        {allRatings && !prompt ? <Button label={allRatings.label} variant="ghost" onPress={allRatings.onPress} /> : null}
      </View>
    </Sheet>
  );
}

/**
 * ====== 🆕 D-1628 — «من قيّم العمل» ======
 *
 * أحمد ٢ نوفمبر: «كيف أشوف من قيم العمل؟» — لم يكن مكان: تبويبُ المراجعات يعرض من كتب نصّاً، ومن قيّم برقمٍ وحده لا يظهر
 * في أيِّ مكان. حكمُه: **الكلُّ إلّا الحساباتِ الخاصّة التي لا أتابعها — تُعدّ ولا تُسمّى** («٢أ»)؛ والنجمةُ لمن لم يقيّم
 * تفتح التقييمَ وبه «عرض جميع التقييمات»، ولمن قيّم تفتح القائمةَ وبها «تقييمي» («٣»).
 * 🔑 الصفوفُ من `title_reviews` نفسِها (تحترم `can_view_profile`: الخاصُّ لا يظهر إلّا لمتابعيه) — لا دالّةَ ولا هجرةَ جديدة.
 * والخاصُّ المحجوبُ = عددُ النبض − ما رُسم.
 * **الورقةُ الواحدة في الوسط** (D-1032 — تفتحها النجمةُ كما يفتح التقييم)، لا مكوّنٌ ثانٍ.
 */
export const RATERS_WORDS = {
  ar: { title: "تقييمات المجتمع", all: "عرض جميع التقييمات", mine: "تقييمي", rate: "قيّم العمل", review: "مراجعة", hidden: (n: string) => `و${n} من حسابات خاصة`, empty: "لا تقييمات بعد" },
  en: { title: "Community ratings", all: "See all ratings", mine: "My rating", rate: "Rate it", review: "Review", hidden: (n: string) => `+${n} from private accounts`, empty: "No ratings yet" },
} as const;

export function RatersSheet({
  data,
  votes,
  myRating,
  onRate,
  onOpen,
  onClose,
}: {
  data: TitleCommunityPayload | undefined;
  /** عددُ النبض — منه يُعرف كم حساباً خاصّاً لم يُرسم */
  votes: number;
  /** `undefined` للزائر: لا زرَّ تقييم */
  myRating: number | null | undefined;
  onRate: () => void;
  onOpen: (username: string) => void;
  onClose: () => void;
}) {
  const { tokens, locale } = useApp();
  const w = RATERS_WORDS[locale === "en" ? "en" : "ar"];
  const rows = data?.raters;
  const hidden = rows ? Math.max(0, votes - rows.length) : 0;
  return (
    <Sheet title={w.title} onClose={onClose} placement="center">
      <View style={{ gap: 12 }}>
        {myRating !== undefined ? (
          <Button
            label={myRating != null ? `${w.mine} · ★ ${num(myRating, locale)}` : w.rate}
            variant={myRating != null ? "ghost" : "primary"}
            onPress={onRate}
          />
        ) : null}
        {!data ? (
          <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 24 }} />
        ) : !rows?.length && !hidden ? (
          <Text size={13} muted style={{ textAlign: "center", paddingVertical: 24 }}>{w.empty}</Text>
        ) : (
          <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
            {(rows ?? []).map((r) => (
              <Pressable
                key={r.user_id}
                disabled={!r.username}
                onPress={() => { if (r.username) onOpen(r.username); }}
                accessibilityRole={r.username ? "link" : undefined}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.divider, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ width: 32, height: 32, borderRadius: 16, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                  {r.avatar_url ? <Image source={avatarSource(r.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text size={14} weight={r.mine ? "700" : "600"} numberOfLines={1}>{r.name}</Text>
                  {r.has_review ? <Text size={11} muted numberOfLines={1}>{w.review}</Text> : null}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="star-filled" size={13} color={tokens.accent} />
                  <Text size={13} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{num(r.rating, locale)}</Text>
                </View>
              </Pressable>
            ))}
            {hidden ? <Text size={12} muted style={{ textAlign: "center", paddingTop: 10 }}>{w.hidden(num(hidden, locale))}</Text> : null}
          </ScrollView>
        )}
      </View>
    </Sheet>
  );
}

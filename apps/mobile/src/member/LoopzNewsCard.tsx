import React, { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { posterFor } from "../poster";
import { backdropUrl } from "@/core/media";
import { timeAgoShort } from "@/core/when";
import { compactNum } from "@/core/i18n";
import { isLightTheme } from "@/core/themes";
import { Chip } from "../library/Chip";
import { newsTone, type LoopzNewsRow, type NewsTone } from "@/core/contracts/loopzAccount";

/**
 * 🆕 T690 — **بطاقةُ خبر لوبز في صفحة الحساب** (التصميم «د»): رقاقةُ النوع بلونه، فالعنوانُ، فالمصدرُ والعمر، ثمّ الصورة —
 * خلفيّةُ العمل بعرض البطاقة حين تكون (الخبرُ الذي يحتاج صورةً تكون معه، T683)، وإلّا ملصقُه في طرف النهاية. وسطرُ حالتك منه
 * بالأصفر («تتابعه»)، و«في تقويمك» لموعدٍ قادمٍ لعملٍ في قائمتك، والذيلُ: قلبٌ وتعليقٌ ومشاركة.
 * ↪️ T714 — النوعُ كلمةً بجوار العمر في سطرٍ فوق العنوان (لا رقاقة، والمصدرُ وحدَه تحته)، و«في تقويمك» في سطرٍ وحدَه، والذيلُ موزَّعٌ بعرض
 * البطاقة كذيل المجتمع (`Tail`) — والمجتمعُ يمرّر رأسَه وذيلَه (`inHead` · `tail`).
 */
export function toneColor(tone: NewsTone, tokens: ReturnType<typeof useApp>["tokens"], light = false): string {
  /* الثابتةُ تُعمَّق على الأرض الفاتحة كما عُمِّق الأصفرُ والأخضر (م٤): البرتقاليُّ والبنفسجيُّ والأزرقُ دون ٤٫٥ على #f5f5f3 */
  switch (tone) {
    case "success":
      return tokens.success;
    case "error":
      return tokens.error;
    case "warn":
      return light ? "#C2410C" : "#F97316";
    case "info":
      return light ? "#1D4ED8" : tokens.info;
    case "violet":
      return light ? "#6D28D9" : "#A78BFA";
    case "muted":
      return tokens.muted;
    default:
      return tokens.accent;
  }
}

/** رقاقةُ نوع الخبر — مستطيلٌ لطيفُ الزوايا (قرارُ «١أ»: كلُّ رقاقةٍ في التطبيق كذلك) بنقطةٍ وكلمة */
export function NewsChip({ type, dark = false }: { type: string; dark?: boolean }) {
  const { t, tokens, themeId } = useApp();
  const c = toneColor(newsTone(type), tokens, isLightTheme(themeId));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 6, borderWidth: 1, borderColor: c + "66", backgroundColor: dark ? "rgba(0,0,0,0.45)" : c + "1A", paddingHorizontal: 8, paddingVertical: 3 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />
      <Text size={12} weight="700" color={c}>{t.newsChip(type)}</Text>
    </View>
  );
}

/**
 * 🆕 T713b (أحمد ٢ ديسمبر: «كلمة موعد تأخذ نفس موقع كلمة الأبرز اليوم») — **نوعُ الخبر كلمةً بجوار الوقت** في رأس بطاقة المجتمع:
 * بحجم الوقت ولون النوع ونقطته، كما يقف «رائج» هناك — لا رقاقةٌ بإطارٍ في سطرٍ وحدَها فوق العنوان. ومنذ T714 صفحةُ الحساب كذلك (سطرُ النوع والعمر)
 */
export function NewsTypeWord({ type }: { type: string }) {
  const { t, tokens, themeId } = useApp();
  const c = toneColor(newsTone(type), tokens, isLightTheme(themeId));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />
      <Text size={12} weight="700" color={c} numberOfLines={1} style={{ flexShrink: 1 }}>{t.newsChip(type)}</Text>
    </View>
  );
}

/**
 * 🆕 T718 (أحمد ٢ ديسمبر بلقطتين ثمّ «فقط أضف لقائمتي بدون زرّ نقاش، وإذا كان في قائمتك يتحوّل إلى تذكيري أو أيّ شيءٍ يناسب
 * الحدث أو بدون إذا ما يحتاج»، فرسمٌ ثمّ «نفذ وارفع») — **زرٌّ واحدٌ يناسب الحدث**: ليس في قائمتك ⇒ «أضِف لقائمتي» · في قائمتك وموعدٌ
 * قادم ⇒ «في تقويمك» (إشعارُ الحلقة يصل يومَ عرضها لأنّ العملَ في قائمتك — التقويمُ هو «ذكّرني») · متاحٌ الآن أو منصّةٌ جديدة ⇒
 * «أين أشاهده» · وما سواها خبرٌ يُعلم ولا يطلب شيئاً ⇒ بلا زرّ.
 */
const UPCOMING_TYPES = new Set(["date_set", "season_date", "season", "returning", "delayed", "date_moved"]);
const WATCH_TYPES = new Set(["released", "provider"]);

export const LoopzNewsCard = memo(function LoopzNewsCard({
  row,
  onTitle,
  onThread,
  onLike,
  onShare,
  onCalendar,
  onAdd,
  head,
  foot,
  tail,
  inHead = false,
}: {
  row: LoopzNewsRow;
  /** 🆕 T713 — رأسٌ فوق البطاقة (في المجتمع: ختمُ Loopz واسمُه الموثَّق وعمرُ الخبر و⋯) — صفحةُ الحساب بلاه: هو صاحبُها */
  head?: React.ReactNode;
  /** 🆕 T713 — سطرٌ تحت العنوان (في المجتمع: «+ أخبار أخرى اليوم» — بطاقةُ اليوم الواحد، T683) */
  foot?: React.ReactNode;
  /** 🆕 T713b — شريطُ الأفعال بدلَ شريط البطاقة (في المجتمع: ذيلُ بطاقاته نفسُه، موزَّعاً بعرضها) */
  tail?: React.ReactNode;
  /** 🆕 T713b — النوعُ والعمرُ في الرأس (`head`) كما في بطاقات المجتمع: فلا رقاقةَ فوق العنوان ولا عمرَ تحته */
  inHead?: boolean;
  onTitle: (row: LoopzNewsRow) => void;
  onThread: (row: LoopzNewsRow) => void;
  onLike: (row: LoopzNewsRow) => void;
  onShare: (row: LoopzNewsRow) => void;
  onCalendar: (row: LoopzNewsRow) => void;
  /** 🆕 T718 — «أضِف لقائمتي» (الحفظُ نفسُه في التطبيق كلِّه: `track/follow`) — بلاه لا زرَّ للعمل خارج القائمة */
  onAdd?: (row: LoopzNewsRow) => void;
}) {
  const { t, tokens, locale } = useApp();
  const n = row.item;
  const type = row.news_type ?? n.kind;
  const bg = row.backdrop_path ? backdropUrl(row.backdrop_path, "w780") : null;
  const inList = row.mine || row.lib?.added === true;
  const upcoming = typeof row.facts?.days_until === "number" && row.facts.days_until >= 0;
  const act: { label: string; icon: "bookmark" | "calendar" | "tv"; primary: boolean; run: () => void } | null = !inList
    ? onAdd
      ? { label: t.newsAddList, icon: "bookmark", primary: true, run: () => onAdd(row) }
      : null
    : UPCOMING_TYPES.has(type) && upcoming
      ? { label: t.loopzInCal, icon: "calendar", primary: false, run: () => onCalendar(row) }
      : WATCH_TYPES.has(type)
        ? { label: t.watchWhereTitle, icon: "tv", primary: false, run: () => onTitle(row) }
        : null;
  /* 🆕 T714 — العمرُ انتقل إلى سطر النوع (هنا) أو إلى الرأس (المجتمع): تحت العنوان المصدرُ وحدَه */
  const meta = row.source ? t.newsPerSource(row.source.name) : "";
  const pad = { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, paddingVertical: 8, paddingHorizontal: 10, minHeight: 36 };
  const headline = (
    <Pressable onPress={() => onThread(row)} accessibilityRole="link">
      <Text size={17} weight="800" style={{ lineHeight: 25, writingDirection: locale === "en" ? "ltr" : "rtl" }}>{row.line}</Text>
      {meta ? <Text size={12} muted style={{ marginTop: 4 }}>{meta}</Text> : null}
    </Pressable>
  );
  return (
    <View style={{ paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
      {head ?? null}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          {/* 🆕 T714 (أحمد «نفذ» — صفحةُ الحساب بتنسيق المجتمع) — النوعُ كلمةً فالعمرُ في سطرٍ واحد، بدل الرقاقة فوق العنوان والعمرِ تحته */}
          {inHead ? null : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessible accessibilityLabel={[t.newsChip(type), timeAgoShort(n.published_at, t)].join(" · ")}>
              <NewsTypeWord type={type} />
              <Text size={12} muted>·</Text>
              <Text size={12} muted numberOfLines={1}>{timeAgoShort(n.published_at, t)}</Text>
            </View>
          )}
          {headline}
          {row.copy?.k && !bg ? <Text size={14} muted style={{ lineHeight: 21 }} numberOfLines={3}>{row.copy.k}</Text> : null}
          {/* بلا صورةٍ عريضة: الزرُّ نفسُه رقاقةً تحت العنوان (عائلةُ الرقاقة لا زرٌّ ثالث) */}
          {act && !bg ? (
            <View style={{ flexDirection: "row" }}>
              <Chip label={act.label} active={act.primary} onPress={act.run} leading={<Icon name={act.icon} size={14} color={act.primary ? tokens.onAccent : tokens.fg} />} />
            </View>
          ) : null}
          {foot ?? null}
        </View>
        {!bg ? (
          <Pressable onPress={() => onTitle(row)} accessibilityRole="link" accessibilityLabel={n.title}>
            <View style={{ width: 64, aspectRatio: 2 / 3, borderRadius: radius.sm, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              {n.poster_path ? <Image source={{ uri: posterFor(n.poster_path, 64) ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
          </Pressable>
        ) : null}
      </View>
      {bg ? (
        /* الزرُّ أخو الصورة لا ابنُها: صورةٌ تُلمس عنصرٌ واحدٌ عند قارئ الشاشة في آيفون، فلا يُبلغ زرٌّ داخلها (المراجعة) */
        <View style={{ marginTop: 12, borderRadius: radius.card, overflow: "hidden", aspectRatio: 16 / 9, backgroundColor: tokens.surface2 }}>
          <Pressable onPress={() => onTitle(row)} accessibilityRole="link" accessibilityLabel={n.title} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: bg }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
          </Pressable>
          {/* على الصورة في جهة البداية — كأزرار شاشة القصّة (`LoopzStory`): الأصفرُ للحفظ، وزجاجٌ داكنٌ لما سواه فيُقرأ على أيّ صورة */}
          {act ? (
            <Pressable
              onPress={act.run}
              accessibilityRole="button"
              accessibilityLabel={act.label}
              hitSlop={6}
              style={({ pressed }) => ({
                position: "absolute",
                bottom: 12,
                start: 12,
                height: 40,
                paddingHorizontal: 16,
                borderRadius: radius.md,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                backgroundColor: act.primary ? tokens.accent : "rgba(0,0,0,0.55)",
                borderWidth: act.primary ? 0 : 1,
                borderColor: "rgba(255,255,255,0.25)",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Icon name={act.icon} size={17} color={act.primary ? tokens.onAccent : "#fff"} />
              <Text size={15} weight="800" color={act.primary ? tokens.onAccent : "#fff"}>{act.label}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {row.mine_line ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10 }}>
          <Icon name="bookmark-filled" size={13} color={tokens.accent} />
          <Text size={13} weight="700" color={tokens.accent}>{row.mine_line}</Text>
        </View>
      ) : null}
      {/* 🆕 T714 — شريطُ الأفعال كذيل بطاقات المجتمع (`Tail`): القلبُ فالتعليقُ فالمشاركة موزّعةً بعرض البطاقة، بالمقاسات نفسِها —
          لا مجموعةً في طرفٍ واحد. والمجتمعُ يمرّر ذيلَه نفسَه (`tail`) */}
      {tail ? <View style={{ marginTop: 6 }}>{tail}</View> : (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, marginHorizontal: -10 }}>
          <Pressable onPress={() => onLike(row)} hitSlop={4} accessibilityRole="button" accessibilityState={{ selected: row.liked_by_me }} accessibilityLabel={t.likesLabel} style={pad}>
            <Icon name={row.liked_by_me ? "heart-filled" : "heart"} size={16} color={row.liked_by_me ? tokens.accent : tokens.muted} />
            {row.likes > 0 ? <Text size={12} color={row.liked_by_me ? tokens.accent : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{compactNum(row.likes, locale)}</Text> : null}
          </Pressable>
          <Pressable onPress={() => onThread(row)} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.actionComment} style={pad}>
            <Icon name="comment" size={15} color={tokens.muted} />
            {row.replies > 0 ? <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{compactNum(row.replies, locale)}</Text> : null}
          </Pressable>
          {/* 🆕 T718 — المشاهداتُ دائماً، وأقلُّها واحدٌ من لحظة النشر (كأخواتها في المجتمع، T606) */}
          <View style={[pad, { gap: 4 }]} accessible accessibilityLabel={`${t.postViewsHint}: ${Math.max(1, row.views ?? 0)}`}>
            <Icon name="chart" size={14} color={tokens.muted} />
            <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{compactNum(Math.max(1, row.views ?? 0), locale)}</Text>
          </View>
          <Pressable onPress={() => onShare(row)} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={pad}>
            <Icon name="share" size={16} color={tokens.muted} />
          </Pressable>
        </View>
      )}
    </View>
  );
});

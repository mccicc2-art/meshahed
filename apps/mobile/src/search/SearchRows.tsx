import React from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon, type IconName } from "../icons";
import { useTabletUI } from "../layout";
import { displayNameOf } from "@/core/people";
import { langName } from "@/core/browse";
import type { PersonLite } from "@/core/people";
import type { SearchArtist, SearchTitle, SearchWork } from "../contracts";
import { Button } from "../ui";
import { radius } from "../theme";
import { Avatar } from "../community/CommunityCards";
import type { FollowUserResult } from "@/core/communityActs";

/**
 * ====== صفوفُ نتائج البحث — `SearchScreen.tsx` (الويب) بالبكسل (Phase 11-G) ======
 *
 * 🔑 **الشكلُ يقول النوعَ قبل أن يُقرأ السطر** (سابقةُ `ResultRow`): ملصقٌ رأسيٌّ ٤٤×٦٦ للأعمال، دائرةٌ ٤٠
 * للأشخاص (فنّانٌ وعضوٌ سواء)، مربّعٌ ٤٤ للقوائم. الصفُّ `gap-3 py-2.5` وذيلُه chevron مُدارٌ مع الاتّجاه.
 * **مصدَّرةٌ** لأنّ منتقيَ «أضف إلى القائمة» (G4) يرسم صفَّ العمل نفسَه — صفٌّ واحدٌ للنتيجة أينما ظهرت.
 */
const ROW_GAP = 12;
const ROW_PAD_V = 10;

/** ذيلُ الصفّ — سهمٌ يقول «هذا بابٌ يُفتح»: `-rotate-90 rtl:rotate-90` بالـ`I18nManager` ضمناً (`start`/`end`) */
export function Tail({ color }: { color: string }) {
  const { locale } = useApp();
  return (
    <View style={{ transform: [{ rotate: locale === "en" ? "-90deg" : "90deg" }] }}>
      <Icon name="chevron-down" size={16} color={color} />
    </View>
  );
}

export function Thumb({ src, shape, icon }: { src: string | null; shape: "poster" | "circle" | "square"; icon: IconName }) {
  const { tokens } = useApp();
  /* 🆕 T778 — على الآيباد الملصقُ ٨٠×١٢٠ والدائرةُ ٥٦ والمربّعُ ٦٤ (مراجعةُ الأحجام: «البوسترات الصغيرة في نتائج البحث») —
     الصورةُ من الخادم w185 فتكفي ١٦٠ بكسلاً. يتبع النافذة: الشاشةُ المقسومةُ الضيّقةُ ترجع إلى مقاس الجوال */
  const tab = useTabletUI();
  const box =
    shape === "circle"
      ? { width: tab ? 56 : 40, height: tab ? 56 : 40, borderRadius: tab ? 28 : 20 }
      : shape === "square"
        ? { width: tab ? 64 : 44, height: tab ? 64 : 44, borderRadius: 8 }
        : { width: tab ? 80 : 44, height: tab ? 120 : 66, borderRadius: tab ? 8 : 6 };
  return (
    <View style={[box, { overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }]}>
      {src ? <Image source={{ uri: src }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={120} /> : <Icon name={icon} size={16} color={tokens.muted} />}
    </View>
  );
}

export function Row({ onPress, children, disabled }: { onPress?: () => void; children: React.ReactNode; disabled?: boolean }) {
  const { tokens } = useApp();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: ROW_GAP, paddingVertical: ROW_PAD_V, borderRadius: 8, backgroundColor: pressed ? tokens.surface2 : "transparent" })}
    >
      {children}
      {onPress ? <Tail color={tokens.muted} /> : null}
    </Pressable>
  );
}

/** صفُّ العمل — و`note` (سببُ الترشيح في بحث الوصف) يحلّ محلَّ سطرِ السنة والنوع كما في الويب */
export function TitleRow({
  r,
  note,
  onPress,
  rank,
  kind,
}: {
  r: SearchTitle;
  note?: string | null;
  onPress: () => void;
  /** 🆕 رقمُ الترتيب في «رائج اليوم» — يسبق الملصق؛ الثلاثةُ الأولى بلون الهويّة (كصفّ الويب حرفاً) */
  rank?: number;
  /** 🆕 كلمةُ النوع حين لا تكفي «مسلسل/فيلم» (الأنمي) — الصفُّ نفسُه لا صفٌّ ثانٍ */
  kind?: string;
}) {
  const { t, tokens, locale } = useApp();
  return (
    <Row onPress={onPress}>
      {rank !== undefined ? (
        <Text size={16} weight="700" color={rank <= 3 ? tokens.accent : tokens.muted} style={{ width: 22, textAlign: "center", fontVariant: ["tabular-nums"] }}>
          {String(rank)}
        </Text>
      ) : null}
      <Thumb src={r.poster} shape="poster" icon={r.mediaType === "tv" ? "tv" : "film"} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1}>{r.title}</Text>
        {/* الاسمُ الأصليُّ تحته (D-544) — قبل سطرِ السنة والنوع لأنّه اسمٌ لا وصف */}
        {r.titleSecondary ? <Text size={11} muted numberOfLines={1}>{r.titleSecondary}</Text> : null}
        {/* 🆕 T746 — والأنمي باسمه ولغتُه الأصليّة في آخر السطر («2023 · مسلسل · كوري»): عضوٌ بحث «Revenant» يريد الكوريَّ
            فلم يفرّقه عن الأفلام الأمريكيّة بالاسم وحدَه (أحمد ٣ ديسمبر) */}
        <Text size={13} muted numberOfLines={1}>
          {note ??
            [r.year, kind ?? (r.anime ? t.animeBadge : r.mediaType === "tv" ? t.typeSeries : t.typeMovie), r.lang ? langName(r.lang, locale === "en" ? "en" : "ar") : null]
              .filter(Boolean)
              .join(" · ")}
        </Text>
      </View>
    </Row>
  );
}

/** 🆕 T934 — صفُّ قائمةٍ في البحث (تبويبُ «قوائم» وقسمُها آخرَ «الكل»): الصفُّ نفسُه (`Row` · `Thumb`) بملصق أوّل أعمالها وعددها */
export function ListRow({ l, onPress }: { l: { id: string; name: string; count: number; poster: string | null }; onPress: () => void }) {
  const { t } = useApp();
  return (
    <Row onPress={onPress}>
      <Thumb src={l.poster} shape="poster" icon="list" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1}>{l.name}</Text>
        <Text size={13} muted numberOfLines={1}>{t.listCount(l.count)}</Text>
      </View>
    </Row>
  );
}

export function ArtistRow({ a, onPress }: { a: SearchArtist; onPress: () => void }) {
  return (
    <Row onPress={onPress}>
      <Thumb src={a.photo} shape="circle" icon="people" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1}>{a.name}</Text>
        {/* 🆕 T929 — الاسمُ العربيُّ فوق ومعه اسمُه في TMDB («ممثل · Johnny Depp»): من بحث بالعربيّة يتأكّد أنّه هو */}
        <Text size={13} muted numberOfLines={1}>{[a.role, a.nameSecondary].filter(Boolean).join(" · ")}</Text>
      </View>
    </Row>
  );
}

/**
 * 🆕 T929 — **صفُّ عملٍ من أعمال الفنان** (تصميم «ب» المعتمد): ملصقُ الصفّ نفسُه، والاسم، و«السنة · النوع»، ثمّ سطرُ الدور بلون
 * التمييز («بدور جاك سبارو» · «إخراج»)، والتقييمُ في أقصى الطرف بنجمته — مكانَ السهم، فالصفُّ كلُّه يُضغط.
 */
export function WorkRow({ w, onPress }: { w: SearchWork; onPress: () => void }) {
  const { t, tokens, locale } = useApp();
  const kind = w.anime ? t.animeBadge : w.group === "show" ? t.typeProgram : w.mediaType === "tv" ? t.typeSeries : t.typeMovie;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[w.title, w.year, kind, w.role, w.rating !== null ? String(w.rating) : null].filter(Boolean).join(locale === "en" ? ", " : "، ")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: ROW_GAP, paddingVertical: ROW_PAD_V, borderRadius: 8, backgroundColor: pressed ? tokens.surface2 : "transparent" })}
    >
      <Thumb src={w.poster} shape="poster" icon={w.mediaType === "tv" ? "tv" : "film"} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1}>{w.title}</Text>
        {w.titleSecondary ? <Text size={11} muted numberOfLines={1}>{w.titleSecondary}</Text> : null}
        <Text size={13} muted numberOfLines={1}>{[w.year, kind].filter(Boolean).join(" · ")}</Text>
        {w.role ? <Text size={13} color={tokens.accent} numberOfLines={1}>{w.role}</Text> : null}
      </View>
      {w.rating !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="star" size={14} color={tokens.accent} />
          <Text size={14} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{w.rating.toFixed(1)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * صفُّ العضو — قاعدةُ `PersonName` نفسُها (D-011/D-193): من أخفى اسمه يُرسم «مستخدم» بلا صورةٍ **ولا يُفتح**؛
 * ومن لم يخفِه يفتح ملفَّه (ويبيّاً بعد — صفحةُ العضو لم تُنقل؛ KNOWN_GAP معلَنٌ في `05`).
 */
export function MemberRow({ m, onPress }: { m: PersonLite; onPress: (() => void) | null }) {
  const { t } = useApp();
  const name = displayNameOf(m, t.anonymousUser);
  return (
    <Row onPress={m.hide_name ? undefined : onPress ?? undefined}>
      <Thumb src={m.hide_name ? null : m.avatar_url} shape="circle" icon="people" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1}>{name}</Text>
        {/* 🆕 ١٩ نوفمبر — اسمُ المستخدم لا كلمةُ «عضو» المكرّرة (أحمد): ثلاثةٌ اسمُهم «Ahmed» يتميّزون. ومن أخفى اسمَه يبقى «عضو» */}
        <Text size={13} muted numberOfLines={1}>{!m.hide_name && m.username ? `@${m.username}` : t.searchMemberRole}</Text>
      </View>
    </Row>
  );
}

/**
 * 🆕 T751 (الاستوديو، الجولة ٢٩ — أحمد ٣ ديسمبر: «ب للفنانين ب للاعضاء») — **بحثُ الآيباد: الفنانون دوائرُ في شبكة** (وجهٌ كبيرٌ ثمّ الاسمُ
 * والدور تحته في الوسط) و**الأعضاءُ بطاقاتٌ** (وجهٌ ٧٢ · الاسم · @المعرّف · زرُّ المتابعة). الجوالُ يبقى على صفوفه.
 */
export function ArtistTile({ a, onPress }: { a: SearchArtist; onPress: () => void }) {
  const { tokens } = useApp();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a.name} style={({ pressed }) => ({ alignItems: "center", gap: 6, opacity: pressed ? 0.7 : 1 })}>
      {/* الدائرةُ بعرض الخانة (نسبةٌ ١:١) — فالشبكةُ تحدّد المقاس لا رقمٌ ثابت */}
      <View style={{ width: "86%", aspectRatio: 1, borderRadius: 999, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", marginBottom: 4 }}>
        {a.photo ? <Image source={{ uri: a.photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={120} /> : <Icon name="people" size={28} color={tokens.muted} />}
      </View>
      <Text size={15} weight="700" numberOfLines={1} style={{ textAlign: "center" }}>{a.name}</Text>
      {a.role ? <Text size={13} muted numberOfLines={1} style={{ textAlign: "center" }}>{a.role}</Text> : null}
    </Pressable>
  );
}

export type MemberFollow = { state: FollowUserResult["state"]; busy: boolean; onPress: () => void } | null;

export function MemberTile({ m, onPress, follow }: { m: PersonLite; onPress: (() => void) | null; follow: MemberFollow }) {
  const { t, tokens } = useApp();
  const name = displayNameOf(m, t.anonymousUser);
  const open = m.hide_name ? null : onPress;
  return (
    /* البطاقةُ إطارٌ لا زرّ: الوجهُ والاسمُ بابُ الملفّ، وزرُّ المتابعة أخوه — زرٌّ داخل زرٍّ يُخفيه VoiceOver (مراجعةُ الوكيل).
       وتمتدّ بقامة خانتها فتتساوى بطاقاتُ الصفّ وإن طال زرُّ إحداها */
    <View style={{ flex: 1, alignItems: "center", paddingVertical: 16, paddingHorizontal: 10, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface }}>
      <Pressable
        onPress={open ?? undefined}
        disabled={!open}
        accessibilityRole={open ? "button" : undefined}
        accessibilityLabel={name}
        style={({ pressed }) => ({ alignItems: "center", gap: 4, alignSelf: "stretch", marginBottom: 8, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={m.hide_name ? null : m.avatar_url} size={72} />
        <Text size={15} weight="700" numberOfLines={1} style={{ marginTop: 6, maxWidth: "100%" }}>{name}</Text>
        {/* المعرّفُ لاتينيٌّ: اتّجاهُه LTR كي تبقى «@» قبله في العربيّ */}
        <Text size={13} muted numberOfLines={1} style={{ writingDirection: "ltr", maxWidth: "100%" }}>{!m.hide_name && m.username ? `@${m.username}` : t.searchMemberRole}</Text>
      </Pressable>
      {follow ? (
        /* زرُّ التطبيق الواحد كبطاقة أعضاء المجتمع (T603): أصفرُ «تابِع»، وشفّافٌ «تتابعه» أو «طلبتَ المتابعة» — و«جارٍ» حتى يجيب الخادم */
        <Button
          size="sm"
          variant={follow.state === "none" ? "primary" : "ghost"}
          label={follow.state === "following" ? t.followingPill : follow.state === "requested" ? t.followRequested : t.followPill}
          accessibilityLabel={follow.state === "none" ? t.followAria(name) : undefined}
          busy={follow.busy}
          onPress={follow.onPress}
          /* عرضٌ أدنى ٩٦: «جارٍ» دائرةٌ صغيرة فلا ينكمش الزرّ أثناء الطلب */
          /* وحشوةٌ ١٠ لا ١٦: «طلبتَ المتابعة» يبقى سطراً في خانة الآيباد العموديّ (١٢١) */
          style={{ marginTop: "auto", minHeight: 30, minWidth: 96, paddingHorizontal: 10 }}
        />
      ) : (
        /* الزائرُ ووجهي (وريثما تصل قائمةُ من أتابع): مكانُ الزرّ محجوزٌ كي لا تختلف البطاقات */
        <View style={{ marginTop: "auto", minHeight: 30 }} />
      )}
    </View>
  );
}

/** T751 — شبكةُ الخانات: صفوفٌ من `cols` خانةً متساوية، والصفُّ الأخيرُ يُكمَل بخاناتٍ فارغة فلا تتمدّد خاناته */
export function TileGrid({ children, cols, rowGap = 24, colGap = 16 }: { children: React.ReactNode[]; cols: number; rowGap?: number; colGap?: number }) {
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < children.length; i += cols) rows.push(children.slice(i, i + cols));
  return (
    <View style={{ gap: rowGap, marginTop: 10 }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", gap: colGap }}>
          {Array.from({ length: cols }, (_, j) => (
            <View key={j} style={{ flex: 1, minWidth: 0 }}>
              {r[j] ?? null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** هيكلُ الانتظار — بإيقاع الصفّ نفسِه فلا تقفز الشاشةُ عند الوصول (D-046) */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  const { tokens } = useApp();
  /* 🆕 T778 — الهيكلُ بمقاس الصفّ الذي يحلّ مكانه (٨٠×١٢٠ على الآيباد) فلا تقفز الصفحةُ حين تصل النتائج */
  const tab = useTabletUI();
  return (
    <View style={{ gap: 12 }} accessibilityElementsHidden>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: ROW_GAP }}>
          <View style={{ width: tab ? 80 : 44, height: tab ? 120 : 66, borderRadius: tab ? 8 : 6, backgroundColor: tokens.surface2 }} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ height: 14, width: "40%", borderRadius: 4, backgroundColor: tokens.surface2 }} />
            <View style={{ height: 12, width: "25%", borderRadius: 4, backgroundColor: tokens.surface2 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** 🆕 T751 — هيكلُ الشبكة (فنانون · أعضاء على الآيباد): بإيقاع الخانة نفسِها فلا تقفز الشاشةُ من صفوفٍ إلى شبكة (D-046) */
export function TilesSkeleton({ cols, shape }: { cols: number; shape: "circle" | "card" }) {
  const { tokens } = useApp();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <TileGrid cols={cols}>
        {Array.from({ length: cols * 2 }, (_, i) =>
          shape === "circle" ? (
            <View key={i} style={{ alignItems: "center", gap: 8 }}>
              <View style={{ width: "86%", aspectRatio: 1, borderRadius: 999, backgroundColor: tokens.surface2 }} />
              <View style={{ height: 14, width: "60%", borderRadius: 4, backgroundColor: tokens.surface2 }} />
            </View>
          ) : (
            <View key={i} style={{ height: 196, borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }} />
          ),
        )}
      </TileGrid>
    </View>
  );
}

/** فاصلُ الصفوف — `divide-y divide-[color:var(--divider)]` */
export function Divided({ children, cols = 1 }: { children: React.ReactNode[]; cols?: 1 | 2 }) {
  const { tokens } = useApp();
  if (cols === 2) {
    /* 🆕 T750 (iPad أفقيّاً — «أعمال» بعمودين، r28 المعتمدة): كلُّ صفٍّ عملان متجاوران والفاصلُ بين الصفوف كما هو، والفرديُّ الأخيرُ
       يأخذ نصفَه فلا يتمدّد على العرض كلّه */
    const rows: React.ReactNode[][] = [];
    for (let i = 0; i < children.length; i += 2) rows.push(children.slice(i, i + 2));
    return (
      <View>
        {rows.map((r, i) => (
          <View key={i} style={[{ flexDirection: "row", gap: 28 }, i > 0 ? { borderTopWidth: 1, borderTopColor: tokens.divider } : null]}>
            <View style={{ flex: 1 }}>{r[0]}</View>
            <View style={{ flex: 1 }}>{r[1] ?? null}</View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View>
      {children.map((c, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: tokens.divider } : undefined}>
          {c}
        </View>
      ))}
    </View>
  );
}

import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import Animated, { FadeIn, FadeInDown, ZoomIn, useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { posterFor } from "../poster";
import { Avatar } from "../community/CommunityCards";
import { StatusPill } from "../settings/ui";
import { profileUrl } from "@/core/media";
import { countedUnit, harvestPersona } from "@/core/yearPersona";
import { num, type Locale } from "@/core/i18n";
import type { ReportStats, StoryRated, StoryTitlesPayload } from "@/core/contracts/report";
import { hm } from "./ReportScreen";

/**
 * ====== 🆕 T767 — **صفحاتُ حصاد الشهر** (المقترحُ الواحد — أحمد ٥ ديسمبر «١أ … نفذ»، بعد مراجعة خبير التصميم وخبير عدم الملل
 * وصانع المحتوى) ======
 *
 * سبعُ صفحاتٍ لصاحبها (المدخل · الوقتُ والأيّام · مسلسلاتُ الشهر · التقييمات · بصمةُ الذائقة · المراجعةُ الأبرز · البطاقة) وخمسٌ أو
 * ستٌّ للزائر (بلا الوقت، والبطاقةُ تنتهي بـ«اصنع حصادك»). **كلُّ صفحةٍ فكرةٌ واحدةٌ تملأ الشاشة بمحتواها نفسِه** — لا حشو:
 * - **المدخلُ تشويقٌ لا جواب**: جدارُ أعمال الشهر **بلا الأوّل**، وسؤالُ «أيّها؟» يُجاب في الصفحة الثالثة.
 * - **الحركةُ داخل الصفحة لا مؤقّت** (قرارُ «بلا مؤقّت» قائم): عدّادٌ يصعد، والتقويمُ يمتلئ، والثالثُ ثمّ الثاني ثمّ الأوّل، والصفةُ
 *   ختمٌ يقع — وكلُّها تسقط لمن أطفأ الحركة في جهازه.
 * - **الصياغةُ محايدة** (أحمد ٥ ديسمبر: «بيشوفها الي يفتح صوره الشخص المفروض الأسلوب ما يكون موجه لصاحب الحساب»): أسماءٌ لا
 *   ضمائر، ولا جنسَ مفترَض — فالجملةُ نفسُها لصاحبها ولزائره.
 * - **المعدودُ بلا تنوين** (`countedUnit`).
 */

type Words = Parameters<typeof countedUnit>[1];
export const W: Record<"day" | "hour" | "minute" | "ep" | "tv" | "mv" | "streak" | "like" | "reply" | "comment" | "follower" | "work", Words> = {
  like: { one: "إعجاب واحد", two: "إعجابان", few: "إعجابات", many: "إعجاباً", hundred: "إعجاب", en1: "like", enN: "likes" },
  reply: { one: "ردّ واحد", two: "ردّان", few: "ردود", many: "ردّاً", hundred: "ردّ", en1: "reply", enN: "replies" },
  day: { one: "يوم واحد", two: "يومان", few: "أيام", many: "يوماً", hundred: "يوم", en1: "day", enN: "days" },
  hour: { one: "ساعة واحدة", two: "ساعتان", few: "ساعات", many: "ساعةً", hundred: "ساعة", en1: "hour", enN: "hours" },
  minute: { one: "دقيقة واحدة", two: "دقيقتان", few: "دقائق", many: "دقيقةً", hundred: "دقيقة", en1: "minute", enN: "minutes" },
  ep: { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقةً", hundred: "حلقة", en1: "episode", enN: "episodes" },
  tv: { one: "مسلسل واحد", two: "مسلسلان", few: "مسلسلات", many: "مسلسلاً", hundred: "مسلسل", en1: "show", enN: "shows" },
  mv: { one: "فيلم واحد", two: "فيلمان", few: "أفلام", many: "فيلماً", hundred: "فيلم", en1: "movie", enN: "movies" },
  streak: { one: "يوم واحد", two: "يومان", few: "أيام", many: "يوماً", hundred: "يوم", en1: "day", enN: "days" },
  comment: { one: "تعليق واحد", two: "تعليقان", few: "تعليقات", many: "تعليقاً", hundred: "تعليق", en1: "comment", enN: "comments" },
  follower: { one: "متابع جديد", two: "متابعان جديدان", few: "متابعين جدد", many: "متابعاً", hundred: "متابع جديد", en1: "new follower", enN: "new followers" },
  work: { one: "عمل واحد", two: "عملان", few: "أعمال", many: "عملاً", hundred: "عمل", en1: "title", enN: "titles" },
};

export function counted(n: number, w: Words, locale: Locale) {
  const c = countedUnit(n, w, locale);
  return c.value ? `${num(n, locale)} ${c.unit}` : c.unit;
}

/**
 * 🆕 T602 (أحمد «٥ أ») — **وقتُ القصّة كلماتٌ لا «h»**: «468 ساعة» · «ساعتان و40 دقيقة» · «25 دقيقة». القصّةُ تُقرأ كجملٍ وتُصوَّر
 * وتُشارَك، و«468h» رمزٌ إنجليزيٌّ وسط سطرٍ عربيّ. من عشر ساعات تسقط الدقائق (D-1585). الإنجليزيّةُ تبقى بـ`hm`
 */
export function storyTime(minutes: number, locale: Locale) {
  if (locale === "en") return hm(minutes, locale);
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return counted(Math.max(1, m), W.minute, locale);
  if (h >= 10) return counted(Math.round(m / 60), W.hour, locale);
  return rest ? `${counted(h, W.hour, locale)} و${counted(rest, W.minute, locale)}` : counted(h, W.hour, locale);
}

/** `big` — مربّعُ القصّة: الرقمُ فوق كبيراً والاسمُ تحته بسطرين (q24 «أ»)؛ بلا `big`: العنوانُ فوق والقيمةُ تحته */
export function Tile({ label, value, big, plain }: { label: string; value: string; big?: boolean; /** 🆕 T767 — القيمةُ بلون النصّ لا بلون التمييز (قاعدةُ الحصاد: التمييزُ للبطل وحدَه) */ plain?: boolean }) {
  const { tokens } = useApp();
  if (big)
    return (
      <View style={{ flex: 1, minWidth: 0, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 2 }}>
        {/* الصفُّ يضع الرقمَ في بداية السطر في الاتّجاهين؛ واتّجاهُه هو LTR كي لا تنقلب «%» */}
        <View style={{ flexDirection: "row" }}>
          <Text size={24} weight="800" color={plain ? tokens.fg : tokens.accent} numberOfLines={1} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>{value}</Text>
        </View>
        <Text size={13} weight="600" numberOfLines={2} style={{ lineHeight: 18 }}>{label}</Text>
      </View>
    );
  return (
    <View style={{ flex: 1, minWidth: 0, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 4 }}>
      <Text size={12} muted numberOfLines={1}>{label}</Text>
      <Text size={18} weight="800" color={plain ? tokens.fg : tokens.accent} numberOfLines={1} autoDir>{value}</Text>
    </View>
  );
}

/** مربّعُ الحصاد: الرقمُ والمعدودُ سطراً («21 يوم») والوصفُ تحته — الثلاثةُ في صفٍّ واحدٍ بعرضٍ متساوٍ */
function CountTile({ n, w, label }: { n: number; w: Words; label: string }) {
  const { tokens, locale } = useApp();
  return (
    <View style={{ flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, alignItems: "center", gap: 2 }}>
      <Text size={20} weight="800" numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{counted(n, w, locale)}</Text>
      <Text size={12} muted numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** عدّادٌ يصعد إلى رقمه (≤٦٠٠ م.ث) — ومن أطفأ الحركةَ يرى الرقمَ مباشرة */
function useCountUp(target: number, ms = 600): number {
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced || target <= 0) {
      setV(target);
      return;
    }
    const start = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) clearInterval(id);
    }, 32);
    return () => clearInterval(id);
  }, [target, ms, reduced]);
  return v;
}

/** دخولٌ متأخّر — يسقط لمن أطفأ الحركة */
function useEnter() {
  const reduced = useReducedMotion();
  return {
    down: (ms: number) => (reduced ? undefined : FadeInDown.delay(ms).duration(320)),
    fade: (ms: number) => (reduced ? undefined : FadeIn.delay(ms).duration(240)),
    stamp: (ms: number) => (reduced ? undefined : ZoomIn.delay(ms).springify().damping(12)),
  };
}

function Poster({ path, w, h, style }: { path: string | null | undefined; w: number; h?: number; style?: object }) {
  const { tokens } = useApp();
  const uri = path ? posterFor(path, w) : null;
  return (
    <View style={[{ width: w, height: h ?? Math.round(w * 1.5), borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }, style]}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
    </View>
  );
}

/** الملصقُ نفسُه بعرض خانته (صفٌّ من ثلاثة) — وجهٌ ثانٍ لـ`Poster` لا مكوّنٌ آخر */
function FlexPoster({ path }: { path: string | null | undefined }) {
  const { tokens } = useApp();
  const uri = path ? posterFor(path, 140) : null;
  return (
    <View style={{ flex: 1, maxWidth: 140, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
    </View>
  );
}

function RankBadge({ n, size = 28 }: { n: number; size?: number }) {
  const { tokens, locale } = useApp();
  return (
    <View style={{ position: "absolute", top: -9, end: -7, width: size, height: size, borderRadius: size / 2, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center", zIndex: 3 }}>
      <Text size={Math.round(size * 0.5)} weight="800" color="#111111">{num(n, locale)}</Text>
    </View>
  );
}

function Kick({ children }: { children: string }) {
  return (
    <View style={{ alignItems: "center", marginTop: 12, marginBottom: 10 }}>
      <StatusPill label={children} />
    </View>
  );
}

/** «10/10» نصٌّ واحدٌ باتّجاهٍ لاتينيّ: صفٌّ من قطعتين ينقلب في العربيّة فيصير «/10 10» */
function Score({ v, size = 20, dim }: { v: number; size?: number; dim?: boolean }) {
  const { tokens, locale } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon name={dim ? "star" : "star-filled"} size={Math.round(size * 0.8)} color={dim ? tokens.muted : tokens.accent} />
      <Text size={size} weight="800" color={dim ? tokens.muted : tokens.accent} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>
        {num(v, locale)}
        <Text size={Math.round(size * 0.55)} weight="600" muted>/10</Text>
      </Text>
    </View>
  );
}

/* ══════════════ الرأس ══════════════ */

/** صورةُ العضو واسمُه و«· حصاد نوفمبر» — الهويّةُ في كلِّ صفحة (مراجعةُ خبير التصميم) */
export function HarvestHead({ name, avatar, month }: { name: string; avatar: string | null; month: string }) {
  const { locale } = useApp();
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Avatar uri={avatar} size={26} />
      {name ? <Text size={14} weight="700" numberOfLines={1} autoDir style={{ flexShrink: 1 }}>{name}</Text> : null}
      <Text size={13} weight="600" muted numberOfLines={1}>{locale === "en" ? `· ${month} Wrapped` : `· حصاد ${month}`}</Text>
    </View>
  );
}

/* ══════════════ ١ — المدخل ══════════════ */

type TopItem = { key: string; title: string; poster: string | null; minutes: number; episodes: number; movie: boolean };

/** أعمالُ الشهر بالاسم بقاعدة لوبز (`story-titles`) وما لم يصل بعدُ من التقرير */
export function topItems(s: ReportStats, titles: StoryTitlesPayload | null): TopItem[] {
  const named = new Map((titles?.top ?? []).map((x) => [x.key, x]));
  return s.topTitles.map((x) => {
    const n = named.get(x.key);
    return { key: x.key, title: n?.title ?? x.title, poster: n?.poster_path ?? x.poster, minutes: x.minutes, episodes: x.episodes, movie: x.mediaType === "movie" };
  });
}

export function HIntro({ s, titles, month, width }: { s: ReportStats; titles: StoryTitlesPayload | null; month: string; width: number }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const e = useEnter();
  const all = topItems(s, titles);
  const top = all[0];
  /* الجدارُ بلا الأوّل — هو جوابُ «أيّها؟». وأقلُّ من ثلاثة: يدخل الأوّلُ كي لا يبقى الجدارُ فارغاً */
  const rest = all.slice(1).filter((x) => x.poster);
  /* أقلُّ من ثلاثة: يدخل الأوّلُ كي لا يبقى الجدارُ فارغاً — ويسقط السؤال عندها، فجوابُه على الجدار (المراجعةُ المستقلّة) */
  const wall = (rest.length >= 3 ? rest : all.filter((x) => x.poster)).slice(0, 6);
  const spoils = !!top && wall.some((x) => x.key === top.key);
  const cols = 3;
  const gap = 4;
  const cw = Math.floor((width - gap * (cols - 1)) / cols);
  const ch = Math.round(cw * 1.5);
  const rows = Math.ceil(wall.length / cols);
  const pct = top && s.minutes > 0 ? Math.round((top.minutes / s.minutes) * 100) : 0;
  const tease =
    top && !spoils && pct >= 15 && pct < 100 && s.titles >= 2
      ? en
        ? `One ${top.movie ? "movie" : "show"} took ${pct}% of the month`
        : `${top.movie ? "فيلم" : "مسلسل"} واحد أخذ ${pct}% من الشهر`
      : null;
  return (
    <View style={{ flex: 1 }}>
      {wall.length ? (
        <View style={{ marginHorizontal: -24, height: rows * ch + (rows - 1) * gap, overflow: "hidden" }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
            {wall.map((x, i) => (
              <Animated.View key={x.key} entering={e.down(i * 60)}>
                <Poster path={x.poster} w={cw} h={ch} style={{ borderRadius: 0 }} />
              </Animated.View>
            ))}
          </View>
          {/* الجدارُ يذوب في الأرض نحو الاسم — تدرّجٌ للأرض نفسِها، لا نسخةٌ مموّهة */}
          <Svg width="100%" height="55%" style={{ position: "absolute", bottom: 0, left: 0 }} pointerEvents="none">
            <Defs>
              <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={tokens.bg} stopOpacity={0} />
                <Stop offset="1" stopColor={tokens.bg} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#fade)" />
          </Svg>
        </View>
      ) : null}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", marginTop: wall.length ? -40 : 0 }}>
        <Text size={42} weight="800" style={{ textAlign: "center", lineHeight: 54 }}>{en ? "Wrapped" : "حصاد"}</Text>
        <Text size={84} weight="800" color={tokens.accent} style={{ lineHeight: 100, textAlign: "center" }}>{month}</Text>
        {tease ? (
          <Animated.View entering={e.fade(500)} style={{ alignItems: "center", marginTop: 8 }}>
            <Text size={18} weight="700" style={{ textAlign: "center" }}>{tease}</Text>
            <Text size={16} muted style={{ textAlign: "center", marginTop: 2 }}>{en ? "Which one?" : "أيّها؟"}</Text>
          </Animated.View>
        ) : (
          <Text size={17} weight="600" muted style={{ textAlign: "center", marginTop: 8 }}>
            {en ? `${storyTime(s.minutes, locale)} in one month` : `${storyTime(s.minutes, locale)} في شهر واحد`}
          </Text>
        )}
      </View>
    </View>
  );
}

/* ══════════════ ٢ — الوقتُ والأيّام ══════════════ */

/** سطرُ الحلقات المعلَّمة دفعةً واحدة — خارج أرقام الحصاد، ويُقال مرّة. `null` ⇐ لا دفعة */
export function bulkNote(s: ReportStats, mName: string, locale: Locale): string | null {
  const bulk = s.harvestBulk;
  if (!bulk || bulk.episodes <= 0) return null;
  const day = bulk.day ? Number(bulk.day.slice(8, 10)) : null;
  return locale === "en"
    ? `${counted(bulk.episodes, W.ep, locale)} marked at once${day ? ` on ${mName} ${day}` : ""} aren't counted here`
    : `أُضيفت ${counted(bulk.episodes, W.ep, locale)} دفعةً واحدة${day ? ` في ${num(day, locale)} ${mName}` : ""}، ولا تدخل في الحصاد`;
}

const WEEK_AR = ["أح", "إث", "ثل", "أر", "خم", "جم", "سب"];
const WEEK_EN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function HTime({ s, monthName: mName }: { s: ReportStats; monthName: string }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const e = useEnter();
  const hours = Math.max(1, Math.round(s.minutes / 60));
  const shown = useCountUp(hours);
  const unit = countedUnit(hours, W.hour, locale);
  const movieMin = s.mix.find((m) => m.key === "movies")?.minutes ?? 0;
  const seriesMin = Math.max(0, s.minutes - movieMin);
  const days = s.buckets.filter((b) => b.dayKey);
  const lead = days.length ? new Date(`${days[0].dayKey}T00:00:00Z`).getUTCDay() : 0;
  /* درجاتُ الكثافة بالأرباع بين أيّام المشاهدة نفسِها — يومٌ استثنائيٌّ لا يُطفئ الشهرَ كلَّه */
  const lit = days.map((b) => b.minutes).filter((m) => m > 0).sort((a, b) => a - b);
  const q = (p: number) => lit[Math.min(lit.length - 1, Math.floor(p * lit.length))] ?? 0;
  const [q1, q2] = [q(0.34), q(0.67)];
  const peak = lit[lit.length - 1] ?? 0;
  /* أكثفُ يومٍ بلون التمييز كاملاً دائماً — يومٌ واحدٌ أو أيّامٌ متساوية لا تبقى كلُّها باهتة */
  const level = (m: number) => (m <= 0 ? 0 : m >= peak ? 3 : m <= q1 ? 1 : m <= q2 ? 2 : 3);
  const shade = [tokens.surface2, tokens.accent + "59", tokens.accent + "A6", tokens.accent];
  const cells: (typeof days[number] | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const bulk = s.harvestBulk;
  /* الخانةُ من قامة التقويم نفسِه (بعد الرقم والسطور والمربّعات) — لا يفيض في iPhone SE ولا يتضخّم في الطويل */
  const [calH, setCalH] = useState(0);
  const rowsN = cells.length / 7;
  const cell = calH ? Math.max(22, Math.min(46, Math.floor((calH - 17 - 25 - (rowsN - 1) * 6) / rowsN))) : 0;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Watch time" : "وقت المشاهدة"}</Kick>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 10 }}>
        {unit.value ? <Text size={84} weight="800" color={tokens.accent} style={{ lineHeight: 96, fontVariant: ["tabular-nums"] }}>{num(shown, locale)}</Text> : null}
        <Text size={unit.value ? 26 : 40} weight="800" color={unit.value ? tokens.fg : tokens.accent}>{unit.unit}</Text>
      </View>
      {bulk ? (
        <View style={{ marginTop: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }}>
          <Text size={13} muted style={{ textAlign: "center", lineHeight: 19 }}>{bulkNote(s, mName, locale)}</Text>
        </View>
      ) : null}
      {/* المسلسلاتُ والأفلامُ شريطاً واحداً — ما كان صفراً لا يُرسم */}
      {seriesMin > 0 && movieMin > 0 ? (
        <View style={{ marginTop: 16 }}>
          <View style={{ height: 10, borderRadius: 5, overflow: "hidden", flexDirection: "row", gap: 3 }}>
            <View style={{ flex: seriesMin, backgroundColor: tokens.accent }} />
            <View style={{ flex: movieMin, backgroundColor: tokens.muted }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
            <Text size={13} weight="600">{en ? `Shows · ${counted(s.episodes, W.ep, locale)}` : `مسلسلات · ${counted(s.episodes, W.ep, locale)}`}</Text>
            <Text size={13} weight="600" muted>{en ? `Movies · ${counted(s.movies, W.mv, locale)}` : `أفلام · ${counted(s.movies, W.mv, locale)}`}</Text>
          </View>
        </View>
      ) : (
        <Text size={14} weight="600" muted style={{ textAlign: "center", marginTop: 10 }}>
          {[s.episodes > 0 ? counted(s.episodes, W.ep, locale) : null, s.movies > 0 ? counted(s.movies, W.mv, locale) : null].filter(Boolean).join(" · ")}
        </Text>
      )}
      {/* التقويم — يمتلئ يوماً يوماً */}
      <View style={{ flex: 1, justifyContent: "center", marginTop: 14 }} onLayout={(ev) => setCalH(Math.round(ev.nativeEvent.layout.height))}>
        {cell ? (
        <>
        <View style={{ flexDirection: "row", gap: 6, marginBottom: 6 }}>
          {(en ? WEEK_EN : WEEK_AR).map((d) => (
            <Text key={d} size={11} weight="700" muted style={{ flex: 1, textAlign: "center" }}>{d}</Text>
          ))}
        </View>
        <View style={{ gap: 6 }}>
          {Array.from({ length: cells.length / 7 }, (_, r) => (
            <View key={r} style={{ flexDirection: "row", gap: 6 }}>
              {cells.slice(r * 7, r * 7 + 7).map((b, c) => {
                const i = r * 7 + c;
                if (!b) return <View key={i} style={{ flex: 1, height: cell }} />;
                const lv = level(b.minutes);
                return (
                  <Animated.View key={i} entering={e.fade(200 + i * 12)} style={{ flex: 1, height: cell, borderRadius: 9, backgroundColor: shade[lv], alignItems: "center", justifyContent: "center" }}>
                    <Text size={12} weight="600" color={lv >= 2 ? "#111111" : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{num(Number(b.dayKey!.slice(8, 10)), locale)}</Text>
                  </Animated.View>
                );
              })}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 8 }}>
          <Text size={11} muted>{en ? "Less" : "أقل"}</Text>
          {shade.map((c, i) => (
            <View key={i} style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: c }} />
          ))}
          <Text size={11} muted>{en ? "More" : "أكثر"}</Text>
        </View>
        </>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <CountTile n={s.activeDays} w={W.day} label={en ? "Days watched" : "أيام المشاهدة"} />
        {s.streak > 1 ? <CountTile n={s.streak} w={W.streak} label={en ? "Longest run" : "أطول تتابع"} /> : null}
        {s.habits.longestSessionMin > 0 ? (
          <View style={{ flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, alignItems: "center", gap: 2 }}>
            <Text size={20} weight="800" numberOfLines={1} adjustsFontSizeToFit>{storyTime(s.habits.longestSessionMin, locale)}</Text>
            <Text size={12} muted numberOfLines={1}>{en ? "Longest sitting" : "أطول جلسة"}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/* ══════════════ ٣ — مسلسلاتُ الشهر: الثالثُ ثمّ الثاني ثمّ الأوّل ══════════════ */

export function HTop({ s, titles, width, note }: { s: ReportStats; titles: StoryTitlesPayload | null; width: number; /** T767 — سطرُ الدفعات للزائر (لا صفحةَ وقتٍ له) */ note?: string | null }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const e = useEnter();
  const reduced = useReducedMotion();
  const list = topItems(s, titles).slice(0, 3);
  const [one, two, three] = list;
  /* الملصقُ من قامة الصفحة: الثابتُ (الوسمُ والاسمُ وسطراه والصفّان) نحو ٢٩٠ والباقي للمروحة */
  const [box, setBox] = useState(0);
  useEffect(() => {
    if (reduced || !one) return;
    const id = setTimeout(() => haptic.success(), 1000);
    return () => clearTimeout(id);
  }, [reduced, one]);
  if (!one) return <View style={{ flex: 1 }} />;
  if (!box) return <View style={{ flex: 1 }} onLayout={(ev) => setBox(Math.round(ev.nativeEvent.layout.height))} />;
  const fixed = 120 + (two ? 50 : 0) + (three ? 50 : 0) + 110;
  const heroW = Math.max(120, Math.min(236, Math.round(width * 0.55), Math.floor((box - fixed) / 1.5) - 30));
  const sideW = Math.round(heroW * 0.7);
  const pct = s.minutes > 0 ? Math.round((one.minutes / s.minutes) * 100) : 0;
  const allMovies = list.every((x) => x.movie);
  const kicker = allMovies ? (en ? "Movies of the month" : "أفلام الشهر") : list.some((x) => x.movie) ? (en ? "Titles of the month" : "أعمال الشهر") : en ? "Shows of the month" : "مسلسلات الشهر";
  const line = (x: TopItem) => [storyTime(x.minutes, locale), x.episodes > 1 ? counted(x.episodes, W.ep, locale) : null].filter(Boolean).join(" · ");
  return (
    <View style={{ flex: 1 }} onLayout={(ev) => setBox(Math.round(ev.nativeEvent.layout.height))}>
      <Kick>{kicker}</Kick>
      <View style={{ height: Math.round(heroW * 1.5) + 40, marginTop: 8 }}>
        {two ? (
          <Animated.View entering={e.down(450)} style={{ position: "absolute", top: 46, start: 0, transform: [{ rotate: "6deg" }] }}>
            <Poster path={two.poster} w={sideW} />
            <RankBadge n={2} />
          </Animated.View>
        ) : null}
        {three ? (
          <Animated.View entering={e.down(100)} style={{ position: "absolute", top: 46, end: 0, transform: [{ rotate: "-6deg" }] }}>
            <Poster path={three.poster} w={sideW} />
            <RankBadge n={3} />
          </Animated.View>
        ) : null}
        <Animated.View entering={e.stamp(850)} style={{ position: "absolute", top: 0, alignSelf: "center", zIndex: 2 }}>
          <Poster path={one.poster} w={heroW} />
          <RankBadge n={1} size={36} />
        </Animated.View>
      </View>
      <Animated.View entering={e.fade(1000)} style={{ alignItems: "center" }}>
        <Text size={34} weight="800" numberOfLines={2} autoDir style={{ textAlign: "center", lineHeight: 42 }}>{one.title}</Text>
        <Text size={15} muted style={{ textAlign: "center", marginTop: 4, fontVariant: ["tabular-nums"] }}>{line(one)}</Text>
        {pct >= 10 && pct < 100 ? (
          <Text size={15} weight="700" color={tokens.accent} style={{ marginTop: 4 }}>{en ? `${pct}% of the watch time` : `${pct}% من وقت المشاهدة`}</Text>
        ) : null}
        {note ? <Text size={12} muted style={{ textAlign: "center", marginTop: 6 }}>{note}</Text> : null}
      </Animated.View>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        {[two, three].map((x, i) =>
          x ? (
            <View key={x.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderColor: tokens.divider }}>
              <Text size={17} weight="800" color={tokens.accent} style={{ width: 18, textAlign: "center" }}>{num(i + 2, locale)}</Text>
              <Text size={16} weight="700" numberOfLines={1} autoDir style={{ flex: 1, minWidth: 0 }}>{x.title}</Text>
              <Text size={13} muted style={{ fontVariant: ["tabular-nums"] }}>{line(x)}</Text>
            </View>
          ) : null,
        )}
      </View>
    </View>
  );
}

/* ══════════════ ٤ — التقييمات: ضغطةٌ تكشف القاع ══════════════ */

export function HRated({ top, low, revealed }: { top: StoryRated[]; low: StoryRated | null; revealed: boolean }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const e = useEnter();
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Ratings of the month" : "تقييمات الشهر"}</Kick>
      <Text size={30} weight="800" style={{ textAlign: "center", marginBottom: 14 }}>{en ? "At the top" : "في القمة"}</Text>
      <View style={{ flexDirection: "row", gap: 12, justifyContent: "center" }}>
        {top.slice(0, 3).map((t, i) => (
          <Animated.View key={t.key} entering={e.down(i * 90)} style={{ flex: 1, maxWidth: 140, minWidth: 0 }}>
            <View>
              <FlexPoster path={t.poster_path} />
              <RankBadge n={i + 1} size={26} />
            </View>
            <Text size={13} weight="700" numberOfLines={2} autoDir style={{ marginTop: 8, lineHeight: 18, minHeight: 36 }}>{t.title}</Text>
            <View style={{ marginTop: 4 }}>
              <Score v={t.rating} size={18} />
            </View>
          </Animated.View>
        ))}
      </View>
      {/* القاعُ في خانةٍ ثابتة: قبل الكشف دعوةٌ، وبعده العملُ — لا شيءَ فوقه يتحرّك */}
      {low ? (
        <View style={{ flex: 1, justifyContent: "center", borderTopWidth: 1, borderColor: tokens.divider, marginTop: 20 }}>
          {revealed ? (
            <Animated.View entering={e.stamp(0)} style={{ gap: 12 }}>
              <Text size={24} weight="800" muted>{low.rating <= 5 ? (en ? "And the letdown" : "وخيبة الشهر") : en ? "And at the bottom" : "وفي القاع"}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                <Poster path={low.poster_path} w={104} />
                <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                  <Text size={22} weight="800" numberOfLines={2} autoDir>{low.title}</Text>
                  <Score v={low.rating} size={34} dim />
                </View>
              </View>
            </Animated.View>
          ) : (
            <Text size={15} weight="600" muted style={{ textAlign: "center" }}>{en ? "Tap to reveal the bottom one" : "اضغط لكشف القاع"}</Text>
          )}
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}
    </View>
  );
}

/* ══════════════ ٥ — بصمةُ الذائقة: ختمٌ يقع ══════════════ */

export function personaOf(s: ReportStats, titles: StoryTitlesPayload | null, locale: Locale): string {
  const anime = s.mix.find((m) => m.key === "anime")?.pct ?? 0;
  return harvestPersona(
    { genres: s.taste.genres, animePct: anime, thin: s.taste.thin, topArtistWorks: titles?.face?.works ?? s.taste.artists[0]?.works ?? 0 },
    locale === "en" ? "en" : "ar",
    "month",
  );
}

export function HTaste({ s, titles }: { s: ReportStats; titles: StoryTitlesPayload | null }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const e = useEnter();
  const reduced = useReducedMotion();
  const persona = personaOf(s, titles, locale);
  const face = titles?.face ?? null;
  const stars = persona === (en ? "Star Loyalist" : "وفاء للنجوم");
  const g = s.taste.genres[0];
  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => haptic.success(), 260);
    return () => clearTimeout(id);
  }, [reduced]);
  const photo = face?.photo ? profileUrl(face.photo, "w185") : null;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Taste fingerprint" : "بصمة الذائقة"}</Kick>
      <Animated.View entering={e.stamp(120)} style={{ alignItems: "center", marginTop: 6 }}>
        <Text size={56} weight="800" color={tokens.accent} style={{ textAlign: "center", lineHeight: 70 }}>{persona}</Text>
      </Animated.View>
      <Animated.View entering={e.fade(500)}>
        <Text size={16} muted style={{ textAlign: "center", marginTop: 4 }}>
          {stars
            ? en ? "The same faces, title after title" : "الوجوه نفسها تتكرّر من عمل إلى عمل"
            : g ? (en ? `${g.name} · ${g.pct}% of the watching` : `${g.name} · ${g.pct}% من المشاهدة`) : ""}
        </Text>
      </Animated.View>
      <View style={{ flex: 1, justifyContent: "center" }}>
        {face ? (
          <Animated.View entering={e.down(700)} style={{ padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Avatar uri={photo} size={64} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text size={12} muted>{en ? "Face of the month" : "وجه الشهر"}</Text>
                <Text size={21} weight="800" numberOfLines={1} autoDir>{face.name}</Text>
                <Text size={13} weight="600" muted>
                  {/* بعد «في» المثنّى مجرور: «في عملين» لا «في عملان» (المراجعةُ المستقلّة) */}
                  {en ? `In ${counted(face.works, W.work, locale)} of the month` : `في ${face.works === 2 ? "عملين" : counted(face.works, W.work, locale)} من أعمال الشهر`}
                </Text>
              </View>
            </View>
            {face.titles.length ? (
              <View style={{ flexDirection: "row", gap: 10 }}>
                {face.titles.map((t) => (
                  <FlexPoster key={t.key} path={t.poster_path} />
                ))}
              </View>
            ) : null}
          </Animated.View>
        ) : s.taste.genres.length ? (
          <Animated.View entering={e.down(600)} style={{ flexDirection: "row", gap: 10 }}>
            {s.taste.genres.slice(0, 3).map((x) => (
              <Tile key={x.slug} label={x.name} value={`${x.pct}%`} big plain />
            ))}
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

/* ══════════════ ٦ — المراجعةُ الأبرز والنشاط ══════════════ */

export function HReview({ r, activity }: { r: NonNullable<StoryTitlesPayload["review"]>; activity: StoryTitlesPayload["activity"] | null }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const [open, setOpen] = useState(false);
  const act = activity && activity.comments + activity.likes + activity.followers > 0 ? activity : null;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Top review" : "المراجعة الأبرز"}</Kick>
      <View style={{ alignItems: "center", gap: 6 }}>
        <Poster path={r.poster_path} w={120} />
        <Text size={26} weight="800" numberOfLines={1} autoDir style={{ textAlign: "center" }}>{r.title}</Text>
        <Score v={r.rating} size={20} />
      </View>
      <View style={{ flex: 1, justifyContent: "center" }}>
        <View style={{ padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 10 }}>
          <Text size={40} weight="800" color={tokens.accent} style={{ lineHeight: 30, height: 24 }}>{en ? "“" : "«"}</Text>
          <Text size={17} content numberOfLines={open ? 12 : 4} style={{ lineHeight: 27 }}>{r.text}</Text>
          {!open && r.text.length > 140 ? (
            <Pressable onPress={() => setOpen(true)} hitSlop={10} accessibilityRole="button" style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
              <Text size={14} weight="700" color={tokens.accent}>{en ? "Read more" : "اقرأ المزيد"}</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            {r.likes > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name="heart-filled" size={18} color={tokens.accent} />
                <Text size={15} weight="700">{counted(r.likes, W.like, locale)}</Text>
              </View>
            ) : null}
            {r.replies > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name="comment" size={18} color={tokens.fg} />
                <Text size={15} weight="700">{counted(r.replies, W.reply, locale)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
      {act ? (
        <View style={{ gap: 8 }}>
          <Text size={13} weight="600" muted>{en ? "Activity on Loopz this month" : "النشاط في لوبز هذا الشهر"}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {act.comments > 0 ? <CountTile n={act.comments} w={W.comment} label={en ? "In discussions" : "في النقاشات"} /> : null}
            {act.likes > 0 ? <CountTile n={act.likes} w={W.like} label={en ? "On reviews" : "على المراجعات"} /> : null}
            {act.followers > 0 ? <CountTile n={act.followers} w={W.follower} label={en ? "This month" : "هذا الشهر"} /> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ══════════════ ٧ — بطاقةُ الزائر ══════════════ */

/**
 * حصادُ غيرك يُختم ببطاقته كما تُرسم له (الصفة والحكم وثلاثة أرقام ووجه الشهر) — **بلا مشاركة** (T747 «٣أ»: البطاقةُ لصاحبها)،
 * وزرُّها «اصنع حصادك»: من رأى حصادَ صديقه يفتح حصادَه.
 */
export function HVisitorCard({ s, titles, name, avatar, month, onMine }: { s: ReportStats; titles: StoryTitlesPayload | null; name: string; avatar: string | null; month: string; onMine: () => void }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const ranked = topItems(s, titles);
  const list = ranked.filter((x) => x.poster).slice(0, 3);
  const order = list.length === 3 ? [list[1], list[0], list[2]] : list;
  const persona = personaOf(s, titles, locale);
  /* «في الصدارة» للأوّل حقّاً — قبل إسقاط ما لا ملصقَ له */
  const lead = ranked[0]?.title;
  const hours = Math.max(1, Math.round(s.minutes / 60));
  const face = titles?.face ?? null;
  return (
    <View style={{ flex: 1, gap: 14 }}>
      <View style={{ flex: 1, borderRadius: radius.sheet, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 16, alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Avatar uri={avatar} size={30} />
          <Text size={14} weight="700" numberOfLines={1} autoDir style={{ flexShrink: 1 }}>{name}</Text>
          <Text size={13} muted>{en ? `· ${month}` : `· حصاد ${month}`}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
          {order.map((x, i) => {
            const mid = order.length === 3 ? i === 1 : i === 0;
            return (
              <View key={x.key} style={{ zIndex: mid ? 2 : 1, marginHorizontal: mid ? -14 : 0, transform: [{ rotate: mid ? "0deg" : i === 0 ? "-6deg" : "6deg" }, { translateY: mid ? 0 : 16 }] }}>
                <Poster path={x.poster} w={mid ? 128 : 92} />
              </View>
            );
          })}
        </View>
        <View style={{ alignItems: "center" }}>
          <Text size={34} weight="800" color={tokens.accent} style={{ textAlign: "center", lineHeight: 44 }}>{persona}</Text>
          {lead ? <Text size={17} weight="700" numberOfLines={1} style={{ textAlign: "center" }}>{en ? `with ${lead} on top` : `و${lead} في الصدارة`}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
          <CountTile n={hours} w={W.hour} label={en ? "Watched" : "مشاهدة"} />
          {s.episodes > 0 ? <CountTile n={s.episodes} w={W.ep} label={en ? "Episodes" : "الحلقات"} /> : null}
          <CountTile n={s.activeDays} w={W.day} label={en ? "Days" : "أيام المشاهدة"} />
        </View>
        {face ? <Text size={14} weight="600" muted numberOfLines={1} autoDir>{en ? `Face of the month: ${face.name}` : `وجه الشهر: ${face.name}`}</Text> : <View />}
      </View>
      <Button label={en ? "Make yours" : "اصنع حصادك"} onPress={onMine} />
    </View>
  );
}

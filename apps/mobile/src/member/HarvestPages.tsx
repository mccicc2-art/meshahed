import { plainReview } from "@/core/reviewMarkup";
import React, { useState } from "react";
import { I18nManager, Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import Animated, { Easing, FadeIn, FadeInDown, Keyframe, useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { posterFor } from "../poster";
import { Avatar } from "../community/CommunityCards";
import { StatusPill } from "../settings/ui";
import { Logo } from "../Logo";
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
 * - 🆕 T774 — **حركةٌ موزونة** (أحمد ٥ ديسمبر: «ابغا فيه حركات و تلاشي لاكن تكون موزونه و ممتعه و ماتكون مزعجه و فيها أغلاط»،
 *   بعد أن أزالها كلَّها في التسجيل السابق). قواعدُ `In` وحدَها: تلاشٍ وصعودٌ قصير (≤ ١٢) لا تكبيرٌ ولا نابض، المدّةُ ≤ ٤٥٠ م.ث
 *   والتأخيرُ ≤ ٣٠٠ — فالصفحةُ كاملةٌ قبل أن تقرأ أوّلَ سطر. لا عدّادَ يغيّر عرضَ الرقم، ولا حركةَ على عنصرٍ مائل (الدورانُ في
 *   غلافٍ خارجيّ والحركةُ في داخله — وإلّا ضاع الميلُ أثناءها)، ولا شيءَ يتحرّك خارج خانته. ومن أطفأ الحركةَ في جهازه يراها ساكنة.
 * - **الصياغةُ محايدة** (أحمد ٥ ديسمبر: «بيشوفها الي يفتح صوره الشخص المفروض الأسلوب ما يكون موجه لصاحب الحساب»): أسماءٌ لا
 *   ضمائر، ولا جنسَ مفترَض — فالجملةُ نفسُها لصاحبها ولزائره.
 * - **المعدودُ بلا تنوين** (`countedUnit`).
 */

type Words = Parameters<typeof countedUnit>[1];
export const W: Record<"day" | "hour" | "minute" | "ep" | "tv" | "mv" | "streak" | "like" | "reply" | "comment" | "follower" | "fan" | "work", Words> = {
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
  /* T774 — مربّعُ النشاط: «5 متابعين» ووصفُه «جدد» تحته (اللوحة) — «متابعين جدد» سطراً لا يتّسع في ثلث الصفّ */
  fan: { one: "متابع واحد", two: "متابعان", few: "متابعين", many: "متابعاً", hundred: "متابع", en1: "follower", enN: "followers" },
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
  /* T774 (كاتب المحتوى) — «ساعة و55 دقيقة» لا «ساعة واحدة و55 دقيقة»: «واحدة» تبقى حين تقف الساعةُ وحدَها */
  if (rest) return `${h === 1 ? "ساعة" : counted(h, W.hour, locale)} و${counted(rest, W.minute, locale)}`;
  return counted(h, W.hour, locale);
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
      <Text size={20} weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontVariant: ["tabular-nums"] }}>{counted(n, w, locale)}</Text>
      <Text size={12} muted numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Poster({ path, w, h, style }: { path: string | null | undefined; w: number; h?: number; style?: object }) {
  const { tokens } = useApp();
  const uri = path ? posterFor(path, w) : null;
  return (
    <View style={[{ width: w, height: h ?? Math.round(w * 1.5), borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }, style]}>
      {/* صورةٌ تصل بعد دخول خانتها تظهر بتلاشٍ قصير لا فجأةً (مراجعةُ الوكيل) */}
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
    </View>
  );
}

/**
 * الملصقُ نفسُه بعرض خانته — وجهٌ ثانٍ لـ`Poster` لا مكوّنٌ آخر. في صفٍّ يأخذ حصّتَه (`flex`)، وفي عمودٍ (`col`) عرضَ عموده:
 * T774 — `flex: 1` داخل عمودٍ بلا قامةٍ يصير ارتفاعُه صفراً فيختفي الملصق (تسجيلُ أحمد: «في القمة» بلا ملصقات)
 */
function FlexPoster({ path, col }: { path: string | null | undefined; col?: boolean }) {
  const { tokens } = useApp();
  const uri = path ? posterFor(path, 185) : null;
  return (
    <View style={[col ? { width: "100%" } : { flex: 1, maxWidth: 140 }, { aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }]}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
    </View>
  );
}

function RankBadge({ n, size = 28, side = "start" }: { n: number; size?: number; /** الركنُ الخارجيُّ للملصق — ملصقُ النهاية في المروحة شارتُه في نهايته كي لا يغطّيها الأوّل */ side?: "start" | "end" }) {
  const { tokens, locale } = useApp();
  return (
    /* T774 — الشارةُ في ركن البداية (أعلى اليمين في العربيّة) كما في اللوحة — أوّلُ ما تقع عليه العين */
    <View style={{ position: "absolute", top: -9, [side]: -7, width: size, height: size, borderRadius: size / 2, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center", zIndex: 3 }}>
      <Text size={Math.round(size * 0.5)} weight="800" color={tokens.onAccent}>{num(n, locale)}</Text>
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

/**
 * 🆕 T774 — **الدخولُ الوحيد** في صفحات الحصاد: تلاشٍ، ومعه صعودٌ قصير إن طُلب (`rise`). `d` تأخيرٌ صغيرٌ يرتّب العين
 * (البطلُ أوّلاً ثمّ ما يسنده) لا يُبقي الصفحةَ فارغة.
 */
/* مقاديرُ ثلاثة لا أكثر (مراجعةُ مصمّم الحركة): البطلُ ٣٦٠ وصعودُه ١٠ · السندُ ٢٨٠ وصعودُه ٦ · الصفوفُ ٢٤٠ بلا صعود.
   والمنحنى «يصل سريعاً ثمّ يستقرّ» — الافتراضيُّ يبدأ بطيئاً فتبقى الصفحةُ فارغةً لحظةً بعد كلِّ ضغطة */
const OUT = Easing.out(Easing.cubic);
/* ⚠️ لا خروجَ (`exiting`) في الحصاد: خروجُ عنصرٍ يُبقي آباءه على الشاشة حتى يتمّ، فتطفو قطعٌ من صفحةٍ فوق التالية (مراجعةُ الوكيل) */
function In({ d = 0, rise = 0, ms = 280, scale, style, children }: { d?: number; rise?: number; ms?: number; /** يبدأ أصغرَ قليلاً (٠٫٩٤) ولا يتجاوز حجمَه — للكشف وحدَه (`Keyframe`: `FadeIn` يتجاهل الحجم) */ scale?: boolean; style?: object; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const entering =
    reduced
      ? undefined
      : scale
        ? new Keyframe({ 0: { opacity: 0, transform: [{ scale: 0.94 }] }, 100: { opacity: 1, transform: [{ scale: 1 }], easing: OUT } }).duration(ms).delay(d)
        : rise
          ? FadeInDown.duration(ms).delay(d).easing(OUT).withInitialValues({ opacity: 0, transform: [{ translateY: rise }] })
          : FadeIn.duration(ms).delay(d).easing(OUT);
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/** «10/10» نصٌّ واحدٌ باتّجاهٍ لاتينيّ: صفٌّ من قطعتين ينقلب في العربيّة فيصير «/10 10» */
function Score({ v, size = 20, dim, plain }: { v: number; size?: number; dim?: boolean; /** T774 — «خيبة الشهر» بلون النصّ (اللوحة): التمييزُ للأعلى لا للقاع */ plain?: boolean }) {
  const { tokens, locale } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon name={dim ? "star" : "star-filled"} size={Math.round(size * (plain ? 0.5 : 0.8))} color={dim || plain ? tokens.muted : tokens.accent} />
      <Text size={size} weight="800" color={dim ? tokens.muted : plain ? tokens.fg : tokens.accent} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>
        {num(v, locale)}
        <Text size={Math.round(size * 0.55)} weight="600" muted>/10</Text>
      </Text>
    </View>
  );
}

/** اسمٌ يبدأ بحرفٍ من غير لغة الواجهة (لاتينيٌّ في العربيّة أو العكس) — يقف في الجهة الأخرى (D-1234)، فيقف رقمُه معه */
function otherSide(title: string): boolean {
  const m = /[A-Za-z\u0600-\u06FF]/.exec(title);
  if (!m) return false;
  const latin = /[A-Za-z]/.test(m[0]);
  return I18nManager.isRTL ? latin : !latin;
}

/* ══════════════ الرأس ══════════════ */

/** صورةُ العضو واسمُه و«· حصاد نوفمبر» — الهويّةُ في كلِّ صفحة (مراجعةُ خبير التصميم) */
export function HarvestHead({ name, avatar, month }: { name: string; avatar: string | null; month: string }) {
  const { locale } = useApp();
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Avatar uri={avatar} size={26} />
      {name ? <Text size={14} weight="700" numberOfLines={1} autoDir style={{ flexShrink: 1 }}>{name}</Text> : null}
      <Text size={13} weight="600" muted numberOfLines={1} style={{ flexShrink: 0 }}>{locale === "en" ? `· ${month} Wrapped` : `· ملخص ${month}`}</Text>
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

/** جملةٌ برقمٍ مميَّز: «مسلسل واحد أخذ **41%** من الشهر» — القطعةُ المميَّزةُ بلون التمييز داخل السطر نفسِه (اللوحة) */
function Lit({ parts, size, weight = "700", center }: { parts: { t: string; lit?: boolean }[]; size: number; weight?: "600" | "700" | "800"; center?: boolean }) {
  const { tokens } = useApp();
  return (
    <Text size={size} weight={weight} style={center ? { textAlign: "center" } : undefined}>
      {parts.map((p, i) => (
        <Text key={i} size={size} weight={weight} color={p.lit ? tokens.accent : undefined}>
          {p.t}
        </Text>
      ))}
    </Text>
  );
}

export function HIntro({ s, titles, month, width, boxH, bleed }: { s: ReportStats; titles: StoryTitlesPayload | null; month: string; width: number; /** قامةُ الصفحة — تُقاس مرّةً في القصّة */ boxH: number; /** قامةُ الرأس فوقها — الجدارُ يمتدّ تحته (T774) */ bleed: number }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const all = topItems(s, titles);
  const top = all[0];
  /* الجدارُ بلا الأوّل — هو جوابُ «أيّها؟». وأقلُّ من ثلاثة: يدخل الأوّلُ كي لا يبقى الجدارُ فارغاً */
  const rest = all.slice(1).filter((x) => x.poster);
  /* أقلُّ من ثلاثة: يدخل الأوّلُ كي لا يبقى الجدارُ فارغاً — ويسقط السؤال عندها، فجوابُه على الجدار (المراجعةُ المستقلّة) */
  const pool = (rest.length >= 3 ? rest : all.filter((x) => x.poster)).slice(0, 6);
  const cols = 3;
  const gap = 4;
  const cw = Math.floor((width - gap * (cols - 1)) / cols);
  /* 🆕 T774 — الجدارُ نحو ثلاثة أخماس الشاشة من أعلاها، يمتدّ تحت الرأس كما في اللوحة، وصفوفُه طويلة (تسجيلُ أحمد: صفٌّ قصيرٌ ثمّ ثلثُ
     صفحةٍ فارغ). صفّان يقصران عن ١٫٣ من العرض (iPhone SE) يصيران صفّاً واحداً طويلاً. ودون ثلاثة ملصقاتٍ لا جدار — ثلثٌ مملوءٌ
     وعمودان أسودان. الملصقُ يملأ خانتَه بقصٍّ من جانبيه */
  const screenWall = Math.round((boxH + bleed) * 0.6);
  const twoRows = pool.length >= 6 && (screenWall - gap) / 2 >= cw * 1.3;
  const wall = pool.length >= 3 ? pool.slice(0, twoRows ? 6 : 3) : [];
  const spoils = !!top && wall.some((x) => x.key === top.key);
  const rows = Math.ceil(wall.length / cols);
  /* بين ١٫٤ و٢٫٢ من العرض — قصٌّ أكثرُ يمحو الملصق */
  const ch = Math.max(Math.round(cw * 1.4), Math.min(Math.round(cw * 2.2), Math.floor((screenWall - gap * (rows - 1)) / Math.max(1, rows))));
  const wallBox = ch * rows + gap * (rows - 1);
  const pct = top && s.minutes > 0 ? Math.round((top.minutes / s.minutes) * 100) : 0;
  const tease = top && !spoils && pct >= 15 && pct < 100 && s.titles >= 2;
  const kind = top?.movie ? (en ? "movie" : "فيلم") : en ? "show" : "مسلسل";
  return (
    <View style={{ flex: 1 }}>
      {wall.length ? (
        <View style={{ marginHorizontal: -24, marginTop: -bleed, height: wallBox, overflow: "hidden" }}>
          <In ms={450} style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
            {wall.map((x) => (
              <Poster key={x.key} path={x.poster} w={cw} h={ch} style={{ borderRadius: 0 }} />
            ))}
          </In>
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
          {/* الأرضُ نفسُها تعلو الجدارَ تحت الرأس كي تُقرأ أشرطتُه واسمُه — تدرّجٌ للأرض لا شريطٌ مضاف */}
          <Svg width="100%" height={bleed + 20} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
            <Defs>
              <LinearGradient id="veil" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={tokens.bg} stopOpacity={0.75} />
                <Stop offset="1" stopColor={tokens.bg} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#veil)" />
          </Svg>
        </View>
      ) : null}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", marginTop: wall.length ? -28 : 0 }}>
        <In d={160} ms={360} rise={10} style={{ alignItems: "center", alignSelf: "stretch" }}>
        {/* الإنجليزيّةُ «November / Wrapped» كما تُقال، والعربيّةُ «ملخص / نوفمبر» — T866: «ملخص» مكانَ «حصاد» في كلّ ما يقرؤه العضو (أحمد ٨ ديسمبر: «استبدل كلمه حصاد بكلمة ملخص … في كل مكان») */}
        {en ? null : <Text size={42} weight="800" style={{ textAlign: "center", lineHeight: 54 }}>ملخص</Text>}
        {/* 🆕 T819 — **اسمُ الشهر سطرٌ واحدٌ يصغر ليتّسع** (أحمد ٧ ديسمبر بلقطة «Novemb / er»): ٨٤ ثابتةٌ تكسر الكلمةَ في منتصفها
            — November يحتاج ٤٦٠ نقطةً والمتاحُ ٣٤٢ على آيفون عاديّ، وكذلك January وFebruary وSeptember وOctober وDecember و«أغسطس».
            القصيرُ يبقى بحجمه، والطويلُ يصغر حتى ٤٠٪ (September بخطٍّ كبيرٍ في الإعدادات يحتاج ~٥٥٪) */}
        <Text size={84} weight="800" color={tokens.accent} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} style={{ lineHeight: 100, textAlign: "center", alignSelf: "stretch" }}>{month}</Text>
        {en ? <Text size={42} weight="800" style={{ textAlign: "center", lineHeight: 54 }}>Wrapped</Text> : null}
        </In>
        {tease ? (
          <In d={300} ms={240} style={{ alignItems: "center", marginTop: 8 }}>
            <Lit
              center
              size={18}
              parts={en ? [{ t: `One ${kind} took ` }, { t: `${pct}%`, lit: true }, { t: " of watch time" }] : [{ t: `${kind} واحد أخذ ` }, { t: `${pct}%`, lit: true }, { t: " من وقت الشهر" }]}
            />
            <Text size={16} muted style={{ textAlign: "center", marginTop: 4 }}>{en ? `Which ${kind}?` : `أيّ ${kind}؟`}</Text>
          </In>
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
    : `أُضيفت ${counted(bulk.episodes, W.ep, locale)} دفعة واحدة${day ? ` في ${num(day, locale)} ${mName}` : ""}، ولم تُحسب في الملخص`;
}

/* الأسماءُ كاملة (كاتب المحتوى): «إث» خطأُ همزة، و«ثل»/«جم» لا تُقرآن */
const WEEK_AR = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const WEEK_EN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** نقطةٌ ملوّنةٌ قبل اسم الجزء — مفتاحُ الشريط (اللوحة: «• مسلسلات · 358 حلقة» و«• 4 أفلام») */
function Keyed({ color, label, muted }: { color: string; label: string; muted?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
      <Text size={13} weight="600" muted={muted} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function HTime({ s, monthName: mName, width, boxH }: { s: ReportStats; monthName: string; width: number; boxH: number }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const hours = Math.max(1, Math.round(s.minutes / 60));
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
  const both = seriesMin > 0 && movieMin > 0;
  /* الخانةُ من قامة الصفحة المقيسة مرّةً (لا قياسٌ داخل الصفحة يرسمها فارغةً ثمّ يملؤها — T774): ما يبقى بعد الرقم والشريط
     والمربّعات للتقويم، ولا تزيد على عرض عمودها فتبقى مربّعةً كما في اللوحة. لا يفيض في iPhone SE ولا يتضخّم في الطويل */
  const rowsN = cells.length / 7;
  const fixed = 46 + 96 + (bulk ? 50 : 0) + (both ? 42 : 30) + 14 + 23 + 19 + 12 + 66;
  const colW = Math.floor((width - 36) / 7);
  const cell = rowsN ? Math.max(22, Math.min(46, colW, Math.floor((boxH - fixed - (rowsN - 1) * 6) / rowsN))) : 0;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Watch time" : "وقت المشاهدة"}</Kick>
      <In ms={360} rise={10} style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 10 }}>
        {unit.value ? <Text size={84} weight="800" color={tokens.accent} style={{ lineHeight: 96, fontVariant: ["tabular-nums"] }}>{num(hours, locale)}</Text> : null}
        <Text size={unit.value ? 26 : 40} weight="800" color={unit.value ? tokens.fg : tokens.accent}>{unit.unit}</Text>
      </In>
      {bulk ? (
        <View style={{ marginTop: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }}>
          <Text size={13} muted style={{ textAlign: "center", lineHeight: 19 }}>{bulkNote(s, mName, locale)}</Text>
        </View>
      ) : null}
      {/* المسلسلاتُ والأفلامُ شريطاً واحداً ومفتاحُه تحته — ما كان صفراً لا يُرسم */}
      {both ? (
        <View style={{ marginTop: 16 }}>
          <View style={{ height: 10, borderRadius: 5, overflow: "hidden", flexDirection: "row", gap: 3 }}>
            <View style={{ flex: seriesMin, backgroundColor: tokens.accent }} />
            <View style={{ flex: movieMin, backgroundColor: tokens.muted }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8, gap: 12 }}>
            <Keyed color={tokens.accent} label={en ? `Shows · ${counted(s.episodes, W.ep, locale)}` : `مسلسلات · ${counted(s.episodes, W.ep, locale)}`} />
            <Keyed color={tokens.muted} muted label={counted(s.movies, W.mv, locale)} />
          </View>
        </View>
      ) : (
        <Text size={14} weight="600" muted style={{ textAlign: "center", marginTop: 10 }}>
          {[s.episodes > 0 ? counted(s.episodes, W.ep, locale) : null, s.movies > 0 ? counted(s.movies, W.mv, locale) : null].filter(Boolean).join(" · ")}
        </Text>
      )}
      <View style={{ flex: 1, justifyContent: "center", marginTop: 14 }}>
        {cell ? (
          <>
            <View style={{ flexDirection: "row", gap: 6, marginBottom: 6 }}>
              {(en ? WEEK_EN : WEEK_AR).map((d) => (
                <Text key={d} size={10} weight="700" muted numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flex: 1, textAlign: "center" }}>{d}</Text>
              ))}
            </View>
            <View style={{ gap: 6 }}>
              {Array.from({ length: rowsN }, (_, r) => (
                /* التقويمُ يمتلئ أسبوعاً بعد أسبوع — تلاشٍ وحده، والخاناتُ في أماكنها من أوّل إطار */
                <In key={r} d={Math.min(300, 120 + r * 36)} ms={240} style={{ flexDirection: "row", gap: 6 }}>
                  {cells.slice(r * 7, r * 7 + 7).map((b, c) => {
                    const i = r * 7 + c;
                    if (!b) return <View key={i} style={{ flex: 1, height: cell }} />;
                    const lv = level(b.minutes);
                    return (
                      <View key={i} style={{ flex: 1, height: cell, borderRadius: radius.sm, backgroundColor: shade[lv], alignItems: "center", justifyContent: "center" }}>
                        <Text size={12} weight="600" color={lv === 3 ? tokens.onAccent : lv === 2 ? "#111111" : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{num(Number(b.dayKey!.slice(8, 10)), locale)}</Text>
                      </View>
                    );
                  })}
                </In>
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
      <In d={300} rise={6} style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <CountTile n={s.activeDays} w={W.day} label={en ? "Days watched" : "أيام المشاهدة"} />
        {s.streak > 1 ? <CountTile n={s.streak} w={W.streak} label={en ? "Longest streak" : "أطول تتابع"} /> : null}
        {s.habits.longestSessionMin > 0 ? (
          <View style={{ flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, alignItems: "center", gap: 2 }}>
            {/* T774 — رقمٌ ووحدةٌ واحدة كأخويه («3 ساعات») — «5 ساعات و15 دقيقة» لا يتّسع في ثلث الصفّ */}
            <Text size={20} weight="800" numberOfLines={1} adjustsFontSizeToFit>
              {s.habits.longestSessionMin >= 60 ? counted(Math.round(s.habits.longestSessionMin / 60), W.hour, locale) : counted(s.habits.longestSessionMin, W.minute, locale)}
            </Text>
            <Text size={12} muted numberOfLines={1}>{en ? "Longest session" : "أطول جلسة"}</Text>
          </View>
        ) : null}
      </In>
    </View>
  );
}

/* ══════════════ ٣ — مسلسلاتُ الشهر ══════════════ */

export function HTop({ s, titles, width, boxH, note }: { s: ReportStats; titles: StoryTitlesPayload | null; width: number; boxH: number; /** T767 — سطرُ الدفعات للزائر (لا صفحةَ وقتٍ له) */ note?: string | null }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const list = topItems(s, titles).slice(0, 3);
  const [one, two, three] = list;
  /* الملصقُ من قامة الصفحة — والمجموعةُ كلُّها (المروحةُ والاسمُ والصفّان) تتوسّط الصفحة متلاصقةً كما في اللوحة،
     لا صفّان مدفوعان إلى القاع وفراغٌ بينهما (T774) */
  if (!one) return <View style={{ flex: 1 }} />;
  const rowsH = (two ? 48 : 0) + (three ? 48 : 0);
  /* اسمٌ طويلٌ يأخذ سطرين (٨٤) لا سطراً (٤٢) — يُحسب قبل الملصق كي لا يفيض في iPhone SE */
  const titleH = one.title.length > 16 ? 92 : 46;
  const fixed = 46 + 40 + titleH + 54 + (note ? 24 : 0) + rowsH + 24;
  /* T854 — **مروحةٌ أعرض** (أحمد ٨ ديسمبر «٢أ» على لوحة الثلاثة: «البوسترات الخلفية ماهي واضحة»): كان الأوّلُ ٠٫٦ من العرض
     والجانبيّان ٠٫٧٢ منه، فيغطّي الأوّلُ ثلثَي كلٍّ منهما ولا يبقى إلّا شريطٌ مائل. صار الأوّلُ أصغرَ قليلاً (٠٫٥٤ وسقفُه ٢٣٠)
     والجانبيّان ٠٫٨٧ منه، ويظهر من كلٍّ منهما قرابةُ نصفه — المسرحُ بعرض ما يظهر (فلا يتباعدون في الآيباد) ولا يتجاوز عرضَ
     المحتوى: ميلُ ٥° يُخرج الركنَ وشارتَه (٧) نحو ١٤ في هامش الصفحة (٢٤)، ويكبر مع الجوال — مسرحٌ أعرضُ كان يقصّ الشارةَ في Pro Max
     (مراجعةُ الوكيل) */
  const heroW = Math.max(110, Math.min(230, Math.round(width * 0.54), Math.floor((boxH - fixed - 6) / 1.5)));
  const sideW = Math.round(heroW * 0.87);
  const SIDE_SHOW = 0.6;
  const stageW = Math.min(width, Math.round(heroW + 6 + 2 * sideW * SIDE_SHOW));
  /* الملصقان يميلان إلى الخارج: ملصقُ البداية أعلاه نحو حافّة البداية — والدورانُ لا ينقلب مع الجهة فتُقلب إشارتُه بيدنا */
  const tilt = I18nManager.isRTL ? 5 : -5;
  const pct = s.minutes > 0 ? Math.round((one.minutes / s.minutes) * 100) : 0;
  const allMovies = list.every((x) => x.movie);
  const solo = list.length === 1;
  const kicker = allMovies
    ? en ? (solo ? "Movie of the month" : "Movies of the month") : solo ? "فيلم الشهر" : "أفلام الشهر"
    : list.some((x) => x.movie) ? (en ? "Titles of the month" : "أعمال الشهر") : en ? (solo ? "Show of the month" : "Shows of the month") : solo ? "مسلسل الشهر" : "مسلسلات الشهر";
  const line = (x: TopItem) => [storyTime(x.minutes, locale), x.episodes > 1 ? counted(x.episodes, W.ep, locale) : null].filter(Boolean).join(" · ");
  const share = pct >= 10 && pct < 100 ? (en ? `${pct}% of the time` : `${pct}% من الوقت`) : null;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{kicker}</Kick>
      <View style={{ flex: 1, justifyContent: "center" }}>
        {heroW ? (
          <>
            <View style={{ height: Math.round(heroW * 1.5) + 26, width: stageW, alignSelf: "center" }}>
              {two ? (
                <View style={{ position: "absolute", top: 8 + Math.round(heroW * 0.2), start: 0, transform: [{ rotate: `${tilt}deg` }] }}>
                  <In d={180} rise={6}>
                    <Poster path={two.poster} w={sideW} />
                    <RankBadge n={2} />
                  </In>
                </View>
              ) : null}
              {three ? (
                <View style={{ position: "absolute", top: 8 + Math.round(heroW * 0.2), end: 0, transform: [{ rotate: `${-tilt}deg` }] }}>
                  <In d={220} rise={6}>
                    <Poster path={three.poster} w={sideW} />
                    <RankBadge n={3} side="end" />
                  </In>
                </View>
              ) : null}
              <View style={{ position: "absolute", top: 5, alignSelf: "center", zIndex: 2 }}>
                <In rise={10} ms={300}>
                  {/* T854 — إطارٌ بلون الصفحة يفصل الأوّلَ عن الملصقين خلفه، وظلٌّ تحته — فلا تذوب حافّتُه في ملصقٍ داكن (والإطارُ
                      من `tokens.bg` فيصحّ في الثيم الفاتح) */}
                  <View style={{ padding: 3, borderRadius: radius.poster + 3, backgroundColor: tokens.bg, shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 }}>
                    <Poster path={one.poster} w={heroW} />
                  </View>
                  {/* أندرويد يرسم الأعلى ارتفاعاً (`elevation`) فوق أخيه قبل `zIndex`: الشارةُ فوق الإطار المرفوع ٨ (مراجعةُ الوكيل) */}
                  <View style={{ position: "absolute", top: 0, start: 0, end: 0, bottom: 0, elevation: 9 }} pointerEvents="none">
                    <RankBadge n={1} size={36} />
                  </View>
                </In>
              </View>
            </View>
            <In d={220} rise={6} style={{ alignItems: "center", marginTop: 14 }}>
              {/* T845 — العنوانُ الطويلُ يصغر حتى يتّسع سطرين ولا يُقصّ، والسطرُ أطولُ من الحرف فلا يركب سطرَ الوقت تحته (لقطةُ أحمد ٨ ديسمبر) */}
              <Text size={38} weight="800" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} autoDir style={{ textAlign: "center", lineHeight: 50, marginBottom: 4 }}>{one.title}</Text>
              {/* سطرٌ واحد كما في اللوحة: الوقتُ والحلقاتُ ثمّ الحصّةُ بلون التمييز */}
              <Lit center size={15} weight="600" parts={[{ t: line(one) }, ...(share ? [{ t: " · " }, { t: share, lit: true }] : [])]} />
              {note ? <Text size={12} muted style={{ textAlign: "center", marginTop: 6 }}>{note}</Text> : null}
            </In>
            <In d={300} ms={240} style={{ marginTop: 20 }}>
              {[two, three].map((x, i) =>
                x ? (
                  <View key={x.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderColor: tokens.divider }}>
                    <Text size={17} weight="800" color={tokens.accent} style={{ width: 18, textAlign: "center" }}>{num(i + 2, locale)}</Text>
                    <Text size={16} weight="700" numberOfLines={1} autoDir style={{ flex: 1, minWidth: 0 }}>{x.title}</Text>
                    <Text size={13} muted style={{ fontVariant: ["tabular-nums"] }}>{line(x)}</Text>
                  </View>
                ) : null,
              )}
            </In>
          </>
        ) : null}
      </View>
    </View>
  );
}

/* ══════════════ ٤ — التقييمات: ضغطةٌ تكشف القاع ══════════════ */

export function HRated({ top, low, revealed, boxH }: { top: StoryRated[]; low: StoryRated | null; revealed: boolean; boxH: number }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  /* الشاشةُ القصيرة (iPhone SE): ملصقُ القاع وفراغُه أصغر كي لا تفيض المجموعةُ فتركب «في القمة» وسمَها */
  const short = boxH < 620;
  const lowW = short ? 90 : 124;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Ratings of the month" : "تقييمات الشهر"}</Kick>
      {/* T774 (مراجعةُ المصمم) — الأعلى والقاعُ مجموعةٌ واحدةٌ تتوسّط الصفحة: لا ثقلٌ في أعلاها وفراغٌ أسفلها */}
      <View style={{ flex: 1, justifyContent: "center" }}>
      <Text size={30} weight="800" style={{ textAlign: "center", marginBottom: short ? 10 : 16 }}>{en ? "At the top" : "في القمة"}</Text>
      <View style={{ flexDirection: "row", gap: 12, justifyContent: "center" }}>
        {top.slice(0, 3).map((t, i) => (
          <In key={t.key} d={i * 70} rise={6} style={{ flex: 1, maxWidth: 140, minWidth: 0 }}>
            <View>
              <FlexPoster path={t.poster_path} col />
              <RankBadge n={i + 1} size={26} />
            </View>
            <Text size={13} weight="700" numberOfLines={2} autoDir style={{ marginTop: 12, lineHeight: 18, minHeight: 36 }}>{t.title}</Text>
            {/* الرقمُ في جهة اسمه: اسمٌ لاتينيٌّ يقف يساراً في العربيّة فيقف رقمُه معه */}
            <View style={{ marginTop: 10, alignItems: otherSide(t.title) ? "flex-end" : "flex-start" }}>
              <Score v={t.rating} size={18} />
            </View>
          </In>
        ))}
      </View>
      {/* القاعُ في خانةٍ ثابتةٍ تحت الأعلى مباشرةً (اللوحة): قبل الكشف العنوانُ نفسُه وملصقٌ مغطّى بـ«؟» والدعوةُ مكانَ الاسم، وبعده
          العملُ في الإطار نفسِه — لا مساحةٌ فارغةٌ تنتظر، ولا شيءَ يتحرّك (T774) */}
      {low ? (
        <In d={260} style={{ borderTopWidth: 1, borderColor: tokens.divider, marginTop: short ? 22 : 48, paddingTop: short ? 16 : 24, gap: short ? 8 : 12 }}>
          <Text size={24} weight="800">{low.rating <= 5 ? (en ? "The letdown" : "وخيبة الشهر") : en ? "And at the bottom" : "وفي القاع"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            {/* لحظةُ الكشف (الوحيدةُ بإيقاعٍ خاصّ): الخانةُ باقيةٌ لا تفرغ لحظة، و«؟» يخبو والملصقُ يظهر فوقها من ٠٫٩٤ إلى حجمه —
                لا يتجاوزه ولا يخرج من خانته؛ ثمّ الاسم، ثمّ الرقمُ آخراً كخاتمة */}
            <View style={{ width: lowW, height: Math.round(lowW * 1.5), borderRadius: radius.poster, backgroundColor: tokens.surface2, overflow: "hidden" }}>
              {/* «؟» باقٍ تحت الملصق — الملصقُ بأرضيّته يغطّيه حين يظهر، فلا خروجَ ولا فراغ */}
              <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: "center", justifyContent: "center" }}>
                <Text size={40} weight="800" muted>{en ? "?" : "؟"}</Text>
              </View>
              {revealed ? (
                <In key="poster" scale ms={300} style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}>
                  <Poster path={low.poster_path} w={lowW} />
                </In>
              ) : null}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
              {revealed ? (
                <>
                  <In key="title" d={120} ms={260}>
                    <Text size={24} weight="800" numberOfLines={2} autoDir>{low.title}</Text>
                  </In>
                  <In key="score" d={240} rise={6} style={{ alignItems: otherSide(low.title) ? "flex-end" : "flex-start" }}>
                    <Score v={low.rating} size={34} plain />
                  </In>
                </>
              ) : (
                <Text size={15} weight="600" muted>{en ? "Tap to reveal" : "اضغط للكشف"}</Text>
              )}
            </View>
          </View>
        </In>
      ) : null}
      </View>
    </View>
  );
}

/* ══════════════ ٥ — بصمةُ الذائقة ══════════════ */

export function personaOf(s: ReportStats, titles: StoryTitlesPayload | null, locale: Locale): string {
  const anime = s.mix.find((m) => m.key === "anime")?.pct ?? 0;
  return harvestPersona(
    { genres: s.taste.genres, animePct: anime, thin: s.taste.thin, topArtistWorks: titles?.face?.works ?? s.taste.artists[0]?.works ?? 0 },
    locale === "en" ? "en" : "ar",
    "month",
  );
}

/** الصفةُ الاحتياطيّة («رفيق الشاشة») — لا تقول عن صاحبها شيئاً، فلا تكون عنواناً حيث يوجد ما هو أصدق */
export function isFallback(persona: string): boolean {
  return persona === "رفيق الشاشة" || persona === "Screen Companion";
}

/** 🆕 T774 — للبصمة ما تُسنَد به (وجهُ الشهر أو أنواعٌ)؟ بلا سندٍ صفحتُها صفةٌ وحدَها وفراغ (تسجيلُ أحمد) — فتسقط */
export function hasTaste(s: ReportStats, titles: StoryTitlesPayload | null): boolean {
  return !!titles?.face || s.taste.genres.length > 0;
}

export function HTaste({ s, titles, width }: { s: ReportStats; titles: StoryTitlesPayload | null; width: number }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const persona = personaOf(s, titles, locale);
  const face = titles?.face ?? null;
  const stars = persona === (en ? "Star Loyalist" : "وفاء للنجوم");
  const g = s.taste.genres[0];
  /* T774 (كاتب المحتوى) — الصفةُ الاحتياطيّة لا تقول شيئاً وتناقض الأنواعَ تحتها: النوعُ الأوّلُ عنوانٌ بدلها */
  const headline = isFallback(persona) && g ? g.name : persona;
  const photo = face?.photo ? profileUrl(face.photo, "w185") : null;
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Taste fingerprint" : "بصمة الذائقة"}</Kick>
      {/* T774 (مراجعةُ المصمم) — الصفةُ بطلُ الصفحة: أكبرُ وعلى سطرين كما في اللوحة، والصفةُ والسطرُ والبطاقةُ مجموعةٌ تتوسّط الصفحة */}
      <View style={{ flex: 1, justifyContent: "center", gap: 28 }}>
      <In rise={10} ms={360}>
      <Text size={Math.min(72, Math.round(width * 0.19))} weight="800" color={tokens.accent} numberOfLines={2} adjustsFontSizeToFit style={{ textAlign: "center", lineHeight: Math.round(Math.min(72, width * 0.19) * 1.17) }}>{headline}</Text>
      <Text size={17} muted style={{ textAlign: "center", marginTop: 4 }}>
        {stars && face
          ? en ? "The same faces, title after title" : "الوجوه نفسها تتكرّر من عمل إلى عمل"
          : g ? (headline === g.name ? (en ? `${g.pct}% of watch time` : `${g.pct}% من المشاهدة`) : en ? `${g.name} · ${g.pct}% of watch time` : `${g.name} · ${g.pct}% من المشاهدة`) : ""}
      </Text>
      </In>
        {face ? (
          <In d={180} rise={6} style={{ padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Avatar uri={photo} size={72} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text size={12} muted>{en ? "Face of the month" : "وجه الشهر"}</Text>
                {/* T845 — الاسمُ على جهة الصفحة كسطرَيه (لا `autoDir`): «Jacob Elordi» كان يلتصق يساراً وعنوانُه وسطرُه يميناً */}
                <Text size={21} weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{face.name}</Text>
                <Text size={13} weight="600" muted>
                  {/* بعد «في» المثنّى مجرور: «في عملين» لا «في عملان» (المراجعةُ المستقلّة) */}
                  {en ? `In ${counted(face.works, W.work, locale)} this month` : `في ${face.works === 2 ? "عملين" : counted(face.works, W.work, locale)} هذا الشهر`}
                </Text>
              </View>
            </View>
            {face.titles.length ? (
              <View style={{ flexDirection: "row", gap: 10, justifyContent: "center" }}>
                {face.titles.map((t) => (
                  <FlexPoster key={t.key} path={t.poster_path} />
                ))}
              </View>
            ) : null}
          </In>
        ) : s.taste.genres.length ? (
          <In d={180} rise={6} style={{ flexDirection: "row", gap: 10 }}>
            {s.taste.genres.slice(0, 3).map((x) => (
              <Tile key={x.slug} label={x.name} value={`${x.pct}%`} big plain />
            ))}
          </In>
        ) : null}
      </View>
    </View>
  );
}

/* ══════════════ ٦ — المراجعةُ الأبرز والنشاط ══════════════ */

export function HReview({ r, activity, boxH }: { r: NonNullable<StoryTitlesPayload["review"]>; activity: StoryTitlesPayload["activity"] | null; boxH: number }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const [open, setOpen] = useState(false);
  const act = activity && activity.comments + activity.likes + activity.followers > 0 ? activity : null;
  /* الملصقُ ممّا يبقى بعد الوسم والاسم والبطاقة والنشاط — لا يغطّي الوسمَ في iPhone SE ولا تُقصّ المربّعاتُ أسفلها (مراجعةُ الوكيل) */
  /* الشاشةُ القصيرة (iPhone SE): ثلاثةُ أسطرٍ وفراغاتٌ أضيق — كي لا يركب الملصقُ الوسمَ (مراجعةُ المصمم) */
  const short = boxH < 620;
  const lines = short ? 3 : 4;
  const groupGap = short ? 12 : 16;
  const cardH = lines * 27 + 24 + 32 + (r.text.length > 140 ? 32 : 0) + (r.likes || r.replies ? 26 : 0) + 40;
  const fixed = 46 + 38 + 30 + groupGap * 2 + cardH + (act ? 82 : 0);
  const posterW = Math.max(64, Math.min(140, Math.floor((boxH - fixed) / 1.5)));
  /* «اقرأ المزيد» يفتح النصَّ داخل البطاقة بقامةٍ محدودةٍ تُمرَّر — لا بطاقةٌ تكبر فتدفع الصفحةَ خارج الشاشة */
  const openH = Math.max(27 * lines, boxH - fixed + lines * 27 - 20);
  return (
    <View style={{ flex: 1 }}>
      <Kick>{en ? "Top review" : "المراجعة الأبرز"}</Kick>
      {/* T774 — الملصقُ والبطاقةُ والنشاطُ مجموعةٌ واحدةٌ تتوسّط الصفحة كما في اللوحة — لا ملصقٌ أعلى وبطاقةٌ في الوسط وفراغٌ بينهما */}
      <View style={{ flex: 1, justifyContent: "center", gap: groupGap }}>
        <In ms={360} rise={10} style={{ alignItems: "center", gap: 6 }}>
          <Poster path={r.poster_path} w={posterW} />
          {/* T845 — سطران ويصغر عند الطول: «The Hunger Games: Sunrise on…» كان يُقصّ في سطرٍ واحد */}
          <Text size={26} weight="800" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} autoDir style={{ textAlign: "center", lineHeight: 32 }}>{r.title}</Text>
          <Score v={r.rating} size={20} />
        </In>
        <In d={120} rise={6} style={{ padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 10 }}>
          {/* T845 (أحمد «١ب») — لا علامةَ اقتباس: كانت مقصوصةً بارتفاعها فيُرى رأسُها «--» فوق النصّ */}
          {open ? (
            <ScrollView style={{ maxHeight: openH }} nestedScrollEnabled>
              <Text size={17} content style={{ lineHeight: 27 }}>{plainReview(r.text)}</Text>
            </ScrollView>
          ) : (
            <Text size={17} content numberOfLines={lines} style={{ lineHeight: 27 }}>{plainReview(r.text)}</Text>
          )}
          {!open && r.text.length > 140 ? (
            <Pressable onPress={() => setOpen(true)} hitSlop={10} accessibilityRole="button" style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
              <Text size={14} weight="700" color={tokens.accent}>{en ? "Read more" : "اقرأ المزيد"}</Text>
            </Pressable>
          ) : null}
          {r.likes > 0 || r.replies > 0 ? (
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
          ) : null}
        </In>
        {act ? (
          <In d={240} ms={240} style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {act.comments > 0 ? <CountTile n={act.comments} w={W.comment} label={en ? "In discussions" : "في النقاشات"} /> : null}
              {act.likes > 0 ? <CountTile n={act.likes} w={W.like} label={en ? "On reviews" : "على المراجعات"} /> : null}
              {act.followers > 0 ? <CountTile n={act.followers} w={W.fan} label={en ? "New this month" : "هذا الشهر"} /> : null}
            </View>
          </In>
        ) : null}
      </View>
    </View>
  );
}

/* ══════════════ ٧ — بطاقةُ الزائر ══════════════ */

/** رقمٌ كبيرٌ ووصفٌ ثابتٌ تحته («358 / الحلقات») — الوصفُ معرَّفٌ يصحّ لكلّ عدد، فلا «حلقتان» رقماً ولا «7 ساعة» (قاعدةُ بطاقات لوبز) */
function StatTile({ value, label }: { value: number; label: string }) {
  const { tokens, locale } = useApp();
  return (
    <View style={{ flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.card, backgroundColor: tokens.surface2, alignItems: "center", gap: 2 }}>
      <Text size={24} weight="800" numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{num(value, locale)}</Text>
      <Text size={12} muted numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{label}</Text>
    </View>
  );
}

/**
 * حصادُ غيرك يُختم ببطاقته كما تُرسم له (الصفة والحكم وثلاثة أرقام ووجه الشهر) — **بلا مشاركة** (T747 «٣أ»: البطاقةُ لصاحبها)،
 * وزرُّها «اصنع حصادك»: من رأى حصادَ صديقه يفتح حصادَه.
 * 🆕 T774 — كما في اللوحة: رأسُها «حصاد نوفمبر 2026»، والمروحةُ تملأ وسطها، والأرقامُ أرقامٌ بوصفٍ ثابت، وذيلُها «وما حصادك أنت؟» وعنوانُ لوبز.
 */
export function HVisitorCard({ s, titles, name, avatar, month, year, width, onMine }: { s: ReportStats; titles: StoryTitlesPayload | null; name: string; avatar: string | null; month: string; year: number; /** عرضُ العمود — المروحةُ منه بلا قياسٍ داخل الصفحة */ width: number; onMine: () => void }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const ranked = topItems(s, titles);
  const list = ranked.filter((x) => x.poster).slice(0, 3);
  const order = list.length === 3 ? [list[1], list[0], list[2]] : list;
  const persona = personaOf(s, titles, locale);
  /* «في الصدارة» للأوّل حقّاً — قبل إسقاط ما لا ملصقَ له */
  const lead = ranked[0]?.title;
  const face = titles?.face ?? null;
  const stats = [
    { key: "shows", n: Math.max(0, s.titles - s.movies), label: en ? "Shows" : "المسلسلات" },
    { key: "movies", n: s.movies, label: en ? "Movies" : "الأفلام" },
    { key: "reviews", n: titles?.reviews ?? 0, label: en ? "Reviews" : "المراجعات" },
  ].filter((x) => x.n > 0);
  const mid = Math.min(150, Math.round((width - 32) * 0.42));
  const side = Math.round(mid * 0.72);
  return (
    <View style={{ flex: 1, gap: 14 }}>
      <View style={{ flex: 1, borderRadius: radius.sheet, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingHorizontal: 16, paddingVertical: 18, alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Avatar uri={avatar} size={28} />
          <Text size={14} weight="700" numberOfLines={1} autoDir style={{ flexShrink: 1 }}>{name}</Text>
          <Text size={13} muted numberOfLines={1} style={{ flexShrink: 0 }}>{en ? `· ${month} ${year} Wrapped` : `· ملخص ${month} ${year}`}</Text>
        </View>
        {order.length ? (
        <View style={{ alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: Math.round(mid * 1.5) + 24 }}>
          {order.map((x, i) => {
                const center = order.length === 3 ? i === 1 : i === 0;
                return (
                  <View key={x.key} style={{ zIndex: center ? 2 : 1, marginHorizontal: center ? -16 : 0, transform: [{ rotate: center ? "0deg" : i === 0 ? "-6deg" : "6deg" }, { translateY: center ? 0 : 14 }] }}>
                    <In d={center ? 0 : 100} ms={center ? 360 : 280} rise={center ? 10 : 6}>
                      <Poster path={x.poster} w={center ? mid : side} />
                    </In>
                  </View>
                );
              })}
        </View>
        ) : null}
        {/* الصفةُ عنواناً و«في الصدارة: …» تحتها — ومع الصفة الاحتياطيّة العملُ الأوّلُ هو العنوان و«في صدارة نوفمبر» تحته (كاتب المحتوى:
            «رفيق الشاشة» أكبرُ نصٍّ في البطاقة ولا يقول عن صاحبها شيئاً). T845 — «في الصدارة» سطرٌ والعنوانُ سطرٌ تحته لا جملةٌ واحدة */}
        {/* البطاقةُ بإطارها من أوّل إطار، والمروحةُ أوّلاً ثمّ الصفةُ والأرقام (مراجعةُ مصمّم الحركة: كانت الأرقامُ تسبق الملصقات) */}
        <In d={180} style={{ alignSelf: "stretch", alignItems: "center" }}>
          {isFallback(persona) && lead ? (
            <>
              <Text size={34} weight="800" color={tokens.accent} numberOfLines={2} autoDir style={{ textAlign: "center", lineHeight: 44 }}>{lead}</Text>
              <Text size={17} weight="700" style={{ textAlign: "center" }}>{en ? `Top of ${month}` : `في صدارة ${month}`}</Text>
            </>
          ) : (
            <>
              <Text size={34} weight="800" color={tokens.accent} style={{ textAlign: "center", lineHeight: 44 }}>{persona}</Text>
              {/* T845 — «في الصدارة» سطرٌ والعنوانُ سطرٌ باتّجاه حروفه: الجملةُ الواحدةُ تخلط العربيّةَ باللاتينيّة فتخرج «Theو…» */}
              {lead ? <Text size={13} weight="600" muted style={{ textAlign: "center" }}>{en ? "Top title" : "في الصدارة"}</Text> : null}
              {lead ? <Text size={17} weight="700" numberOfLines={2} autoDir style={{ textAlign: "center", maxWidth: "100%" }}>{lead}</Text> : null}
            </>
          )}
        </In>
        <In d={240} ms={240} style={{ flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
          {/* T845 (أحمد «أ نفذ») — خاناتُ الصورة المشاركة نفسُها: المسلسلاتُ والأفلامُ والمراجعات، والصفرُ يسقط كما فيها.
              ⚠️ المراجعاتُ هنا (حصادُ عضوٍ آخر) مراجعاتُ أعماله وحدَها — حلقاتُه لا تُقرأ لزائر، فقد يقلّ الرقمُ عن صورته */}
          {stats.map((x) => (
            <StatTile key={x.key} value={x.n} label={x.label} />
          ))}
        </In>
        {/* T845 — العنوانُ والاسمُ نصّان في صفّ: الاسمُ اللاتينيُّ داخل جملةٍ عربيّةٍ واحدةٍ يقلب ترتيبَها */}
        {face ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" }}>
            <Text size={14} weight="600" muted>{en ? "Face of the month:" : "وجه الشهر:"}</Text>
            <Text size={14} weight="600" muted numberOfLines={1} style={{ flexShrink: 1 }}>{face.name}</Text>
          </View>
        ) : null}
        <View style={{ alignItems: "center", gap: 4 }}>
          <Text size={13} weight="600" muted>{en ? "What's yours?" : "وما ملخصك أنت؟"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Logo size={16} />
            <Text size={13} weight="700" style={{ writingDirection: "ltr" }}>loopztv.com</Text>
          </View>
        </View>
      </View>
      <Button label={en ? "Make yours" : "اصنع ملخصك"} onPress={onMine} />
    </View>
  );
}

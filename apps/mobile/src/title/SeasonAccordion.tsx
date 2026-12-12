import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { showNextEpisodeCard } from "@/core/nextEpisodeCard";
import type { WhenTarget } from "./SeasonWhen";
import { mark } from "../perfMarks";
import { takeNetOf, timeNet } from "./netTiming";
import { Pressable, View, type ViewInstance } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isGuest, qk, softGet, useGuestUpgrade, write } from "../api";
import { session } from "../session";
import { Image } from "expo-image";
import { backdropUrl } from "@/core/media";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon, STAR } from "../icons";
import { MarqueeText } from "../library/MarqueeText";
import { Segmented } from "../library/ToolsSheet";
import { useTabletUI } from "../layout";
import { Chip } from "../library/Chip";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { ReadingRow } from "../ReadingRow";
import { haptic } from "../haptics";
import { quickRate } from "../quickRate/QuickRate";
import { useRouter } from "expo-router";
import type { NativeRoot } from "../shell";
import { OneTimeHint } from "../library/OneTimeHint";
import { libraryQuery } from "../library/LibraryScreen";
import * as SecureStore from "expo-secure-store";
import { radius } from "../theme";
import { episodeKey } from "@/core/keys";
import { formatDateShort } from "@/core/when";
import { PART_WORDS, partAired, partTitle, partWatched, type SeasonPart } from "@/core/seasonParts";
import type { SkipModeBody } from "@/core/contracts/settings";
import { FILLER_WORDS, HIDE_FILLER_KEY, activeMode, countKeys, fillerKeys, goldenKeys, mixedKeys, parseSkipMode, type SkipMode } from "@/core/filler";
import type { SeasonPayload, SetSeasonBody, ToggleEpisodeBody, TrackResult, TvTitlePayload, UnmarkEpisodesBody, WatchUpToBody } from "../contracts";

/**
 * ====== المواسمُ والحلقات — نسخةُ `EpisodeTracker` (الويب) بحدود D1 ======
 * (Phase 11-D · D-956)
 *
 * 🔑 **أكورديونُ المواسم كما في الصفحة**: صفُّ الموسم (الاسم · المشاهَد/المبثوث ·
 * ✓ أخضر إن اكتمل) يُفتح فيجلب حلقاتِه من `GET /api/v1/title/tv/{id}/season/{n}`
 * — **جلبٌ عند الفتح لا قبله** (الموسمُ المغلق لا يكلّف نداءً)، ورقاقةُ «شاهدته
 * كاملاً» للموسم (`track/season`). **الحلقةُ**: رقمٌ · اسمٌ · تاريخٌ · دائرةُ ✓ —
 * ضغطةٌ تبدّلها (`track/episode`)، **وضغطةٌ مطوّلةٌ «حتى هنا»** (`track/watch-up-to`)
 * كما في الويب. **المستقبليّةُ (بلا تاريخٍ أو بعد اليوم) تُرسم باهتةً ولا تُعلَّم.**
 *
 * 🔑 **التفاؤلُ في كاش الموسم والعنوان معاً** ثمّ إعادةُ الجلب (`onSettled` من
 * الأب) — فعدّادُ «شاهدت N من M» في البطل يتحرّك في اللحظة نفسِها.
 */
const today = () => new Date().toISOString().slice(0, 10);

/** D-1619/D-1620 — وضعُ الإخفاء من الجهاز (قراءةٌ متزامنة كترتيب المواسم) — الافتراضُ الظهور، و«1» القديمة = الفلر */
function readSkipMode(): SkipMode {
  try {
    return parseSkipMode(SecureStore.getItem(HIDE_FILLER_KEY));
  } catch {
    return "all";
  }
}

/**
 * 🆕 T815 — **مربّعُ الموسم ومربّعُ الجزء مربّعٌ واحد** (مراجعةُ الوكيل: نسخةٌ ثانيةٌ من المربّع عيبٌ): الكلمةُ والرقم، ومدى الحلقات
 * للجزء وحدَه، ثمّ «مكتمل» أو المشاهَدُ من المبثوث أو عددُ الحلقات أو الموعد، وخطُّ التقدّم. المقاسُ واحدٌ (٦٦ في الصفّ المتمرّر)
 */
function UnitTile({ word, num, range, on, pending, seen, aired, done, fallback, label, onPress, onPressIn, fixed }: {
  word: string;
  num: number;
  /** مدى الحلقات تحت الرقم («١–١٠٠») — للجزء */
  range?: string;
  on: boolean;
  pending: boolean;
  seen: number;
  aired: number;
  done: boolean;
  /** ما يُكتب حين لا مبثوثَ بعد: عددُ الحلقات المعلَن أو الموعد */
  fallback: string;
  label: string;
  onPress: () => void;
  onPressIn?: () => void;
  /** عرضٌ ثابتٌ في الصفّ المتمرّر، وإلّا تتقاسم المربّعاتُ العرض */
  fixed: boolean;
}) {
  const { tokens, t } = useApp();
  const pct = aired > 0 ? Math.min(100, Math.round((seen / aired) * 100)) : 0;
  return (
    <Pressable
      onPressIn={onPressIn}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        ...(fixed ? { width: 66 } : { flex: 1 }),
        minHeight: 84,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: on ? tokens.accent : tokens.border,
        backgroundColor: on ? tokens.accent + "14" : tokens.bg,
        paddingVertical: 8,
        paddingHorizontal: 4,
        alignItems: "center",
        gap: 1,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Text size={10} muted numberOfLines={1}>{word}</Text>
      <Text size={22} weight="800" color={on ? tokens.accent : tokens.fg} style={{ fontVariant: ["tabular-nums"], lineHeight: 26 }}>{String(num)}</Text>
      {range ? <Text size={10} muted numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{range}</Text> : null}
      {pending ? (
        <View style={{ width: 30, height: 10, borderRadius: 4, backgroundColor: tokens.surface2, marginTop: 2 }} />
      ) : done ? (
        /* T788 (أحمد: «احذف الصح من جنب كلمة مكتمل») — الكلمةُ والخطُّ الأخضر يكفيان */
        <Text size={11} weight="700" color={tokens.success} numberOfLines={1}>{t.seasonDoneTag}</Text>
      ) : aired > 0 && seen > 0 ? (
        <Text size={11} weight="700" color={tokens.accent} numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{t.epOf(seen, aired)}</Text>
      ) : aired > 0 ? (
        <Text size={11} muted numberOfLines={1}>{t.epCountNoun(aired)}</Text>
      ) : (
        <Text size={10} muted numberOfLines={1}>{fallback}</Text>
      )}
      <View style={{ alignSelf: "stretch", marginHorizontal: 4, marginTop: 5, height: 3, borderRadius: 2, backgroundColor: tokens.surface2, overflow: "hidden" }}>
        {!pending && pct > 0 ? <View style={{ width: `${pct}%`, height: "100%", backgroundColor: done ? tokens.success : tokens.accent }} /> : null}
      </View>
    </Pressable>
  );
}

/** صفُّ المربّعات: ستّةٌ فأقلّ تتقاسم العرض، وأكثرُ يتمرّر — للمواسم وللأجزاء معاً */
function TileRow({ many, children }: { many: boolean; children: React.ReactNode }) {
  return many ? (
    <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{children}</ReadingRow>
  ) : (
    <View style={{ flexDirection: "row", gap: 6 }}>{children}</View>
  );
}

export function SeasonAccordion({
  show,
  watched,
  onError,
  onSettled,
  onWholeMarked,
  pending = false,
  from = "library",
}: {
  show: TvTitlePayload;
  watched: Set<string>;
  onError: (e: unknown) => void;
  onSettled: () => void;
  /** 🆕 T649 — موسمٌ عُلّم كاملاً للتوّ (لا عند الإلغاء): الصفحةُ تسأل «متى شاهدته؟» (`WhenSheet`) بحلقاته التي خُتمت */
  onWholeMarked?: (target: WhenTarget) => void;
  /** 🆕 D-1141 — العملُ جاء زائراً (الرمزُ لم يصل): حالتي مجهولةٌ لا «صفر» — العدّاداتُ والعلاماتُ هيكلٌ معطَّل */
  pending?: boolean;
  /** 🆕 T782 — من أين فُتحت الصفحة: صفحةُ الحلقة تعيد إليه أبوابَ الملفّات والنقاش */
  from?: NativeRoot | "web";
}) {
  const { t, tokens, locale } = useApp();
  const tabUI = useTabletUI();
  /* الموسمُ المفتوحُ افتراضاً: أوّلُ موسمٍ لم يكتمل (كما `initialSeason` في الصفحة) */
  const firstOpen = useMemo(() => firstOpenSeason(show), [show]);
  const [open, setOpenRaw] = useState<number | null>(firstOpen);
  /* D-1141 — ردُّ الزائر يفتح الموسمَ الأوّل (لا يعرف ما شوهد)؛ حين تصل حالتي يُفتح أوّلُ موسمٍ لم يكتمل —
     ما لم يكن القارئُ قد فتح أو طوى بنفسه */
  const touched = useRef(false);
  const setOpen = useCallback((v: number | null) => {
    touched.current = true;
    setOpenRaw(v);
  }, []);
  useEffect(() => {
    if (!touched.current) setOpenRaw(firstOpen);
  }, [firstOpen]);
  /**
   * 🔴 D-1021 — **تبويبُ الحلقات بترتيب الويب** (طلبُ أحمد بلقطتين، ١٨ سبتمبر): شريطُ التقدّم
   * ومفتاحُ التقييمات وسطرُ القاعدة **مرّةً واحدة فوق المواسم** (كانت داخل كلِّ موسم فتتكرّر
   * وتطول)؛ ورأسُ الموسم سطرٌ واحد: السهمُ يساراً، الاسمُ والعدّ، وعلى اليمين «الموسم كلّه ✓»
   * الذي يصير «مسح الموسم» بعد التعليم. تعليمُ الموسم كلِّه من الرأس يعتمد على `first_episode`
   * و`aired` (D-988) فلا يحتاج فتحَ الموسم.
   */
  const [showRatings, setShowRatings] = useState(false);
  /* D-1549 — المقروءُ في الحساب يصل مع `me:library` (D-954): كاشٌ بلا نداء، وغيابُه = لا تلميح (أهونُ من تلميحٍ يعود) */
  const lib = useQuery({ ...libraryQuery, enabled: false });
  const cascadeDue = !!lib.data && !(lib.data.hints ?? []).includes("episode-cascade");
  const qc = useQueryClient();
  const runtime = show.episode_run_time ?? null;
  /**
   * 🆕 D-1619 — **«إخفاء الفلر»** (أحمد ١ نوفمبر — «١ب · ٢ب · ٣أ»): لأعمال قائمتنا وحدَها (`core/filler`) رقاقةٌ بجانب رقاقة
   * التقييمات، تُحفظ على الجهاز للأعمال كلِّها. المخفيُّ **لا يُرسم ولا يُحسب** (العدّاداتُ والنسبةُ بلا فلره المبثوث والمشاهَد)
   * **ولا يؤشّره** «حتى هنا» ولا «الموسم/الجزء كامل». الإلغاءُ يبقى كما هو: «إلغاء الموسم» يمسح الموسمَ كلَّه.
   */
  const filler = useMemo(() => fillerKeys(show.id, show.seasons), [show.id, show.seasons]);
  /* 🆕 D-1620 — «المسار الذهبي» (أحمد ٢ نوفمبر — «١أ · ٢ب»): يخفي الفلرَ والمختلطة ويُبقي المانجا وقانونيَّ الأنمي.
     شريحتان لا تجتمعان: الذهبيُّ يخفي الفلرَ أصلاً، فتشغيلُ إحداهما يطفئ الأخرى */
  const mixed = useMemo(() => mixedKeys(show.id, show.seasons), [show.id, show.seasons]);
  /* D-1621 — لعملٍ حلقاتُه قضايا (كونان) الذهبيُّ هو القصّةُ الأساسيّة وحدَها (`goldenKeys`) */
  const golden = useMemo(() => goldenKeys(show.id, show.seasons), [show.id, show.seasons]);
  /* 🆕 D-1623 — **الحسابُ أوّلاً** (أحمد ٢ نوفمبر — «٤أ»): ما اختاره في أيِّ جهازٍ يصل مع العمل (`me.skip_mode`)، والجهازُ نسختُه
     السريعة لمن لم يختر بعد في حسابه */
  const [saved, setMode] = useState<SkipMode>(() => (show.me.skip_mode ? parseSkipMode(show.me.skip_mode) : readSkipMode()));
  /* D-1622 — المحفوظُ للأعمال كلِّها، والنافذُ هنا ما له شريحةٌ في هذا العمل (`activeMode`) */
  const mode = activeMode(saved, filler, golden);
  /* T815 — صفُّ العرض الثلاثيّ يختار الحالةَ مباشرةً («كل الحلقات» زرٌّ ظاهر بدل إطفاء الشريحة) */
  const applyMode = (v: SkipMode) => {
    if (v === mode) return;
    setMode(v);
    try {
      SecureStore.setItem(HIDE_FILLER_KEY, v);
    } catch {
      /* راحةٌ لا شرط: يبقى الاختيارُ لهذه الجلسة */
    }
    /* D-1623 — والحسابُ يحفظه فتعدّ به الرئيسيّةُ والمكتبةُ والودجت (الإبطالُ من وسوم الردّ). الزائرُ بلا حسابٍ يبقى على جهازه */
    if (session.has()) write<{ mode: string }>("/api/v1/me/settings/skip-mode", { mode: v } satisfies SkipModeBody).catch(() => undefined);
  };
  const skip = mode === "filler" ? filler : mode === "golden" ? golden : null;
  const airedSkip = (s: TvTitlePayload["seasons"][number]) => (skip ? countKeys(skip, s.season_number, s.first_episode ?? 1, (s.first_episode ?? 1) + s.aired - 1) : 0);
  const total = show.aired_total - (skip ? show.seasons.reduce((n, s) => n + airedSkip(s), 0) : 0);
  const doneAll = show.me.watched_count - (skip ? show.me.watched.filter((k) => skip.has(k)).length : 0);
  const pctAll = total > 0 ? Math.round((doneAll / total) * 100) : 0;
  /* D-1619 — الفلرُ المخفيُّ لا يُختم؛ والإلغاءُ يمسح الموسمَ كلَّه. وT649 يقرأ القائمةَ نفسَها بعد النجاح: ما خُتم بعينه */
  const seasonEpisodes = (season: number, on: boolean) => {
    const sm = show.seasons.find((x) => x.season_number === season);
    const first = sm?.first_episode ?? 1;
    const count = Math.min(sm?.aired ?? 0, sm?.episode_count ?? 0);
    return Array.from({ length: count }, (_, i) => ({ season, episode: first + i, runtime })).filter((x) => !(on && skip?.has(episodeKey(season, x.episode))));
  };
  const whole = useMutation({
    mutationFn: ({ season, on }: { season: number; on: boolean }) =>
      write<TrackResult>("/api/v1/track/season", { showTmdbId: show.id, episodes: seasonEpisodes(season, on), watched: on, title: show.name, posterPath: show.poster_path } satisfies SetSeasonBody),
    onMutate: ({ season, on }) => {
      const sm = show.seasons.find((x) => x.season_number === season);
      const first = sm?.first_episode ?? 1;
      const count = Math.min(sm?.aired ?? 0, sm?.episode_count ?? 0);
      const keys = Array.from({ length: count }, (_, i) => episodeKey(season, first + i)).filter((k) => !(on && skip?.has(k)));
      qc.setQueryData<TvTitlePayload>(qk.title("tv", show.id), (prev) => {
        if (!prev) return prev;
        const set = new Set(prev.me.watched);
        for (const k of keys) {
          if (on) set.add(k);
          else set.delete(k);
        }
        return { ...prev, me: { ...prev.me, watched: [...set], watched_count: set.size } };
      });
    },
    onSuccess: (_r, v) => {
      onSettled();
      /* T649 — السؤالُ بعد الفعل لا قبله (D-798)، وللتأشير وحدَه */
      if (v.on) {
        const eps = seasonEpisodes(v.season, true).map((x) => ({ s: x.season, e: x.episode }));
        if (eps.length) onWholeMarked?.({ episodes: eps });
      }
    },
    onError,
  });

  /* 🆕 T782 — **تبويبُ الحلقات الجديد** (أحمد ٥ ديسمبر «أ ممتاز» ثمّ «نفذ»): بطاقةُ «الحلقة التالية» بزرّ «شاهدتها» أوّلاً، ثمّ سطرُ
     التقدّم، ثمّ مربّعاتُ المواسم بحالها (مكتمل · «١ من ١٠» · عددُ حلقاته)، ثمّ رأسُ الموسم المختار («تأشير الموسم» ⇄ «إلغاء
     الموسم» و⋯ فيها «إظهار تقييم كل الحلقات»)، ثمّ حلقاتُه. **«ترتيب المواسم» سقط** (D-1500): المربّعاتُ بترتيبها والمفتوحُ أوّلُ
     موسمٍ لم يكتمل، فلا شيءَ يُرتَّب. ونجمةُ التقييمات نزلت من رأس التبويب إلى ⋯ (أحمد: «هذي مزعج مكانها» — «١ أ») */
  const router = useRouter();
  const [menu, setMenu] = useState<Anchor | null>(null);
  const dotsRef = useRef<ViewInstance>(null);
  const solo = show.seasons.length === 1 && !!show.seasons[0].parts?.length;
  const statsOf = (s: TvTitlePayload["seasons"][number]) => {
    const inSeason = show.me.watched.filter((k) => k.startsWith(`${s.season_number}:`) && !skip?.has(k)).length;
    /* D-1619 — المبثوثُ بلا فلره المخفيّ */
    const sAired = s.aired - airedSkip(s);
    return { inSeason, sAired, done: sAired > 0 && inSeason >= sAired };
  };
  /* 🔴 D-1029/D-1039 — موسمٌ لم يُبثّ منه شيءٌ يقول لماذا هو فارغ: موعدُه (أو موعدُ حلقته القادمة) وإلّا «قريباً» */
  const soonOf = (s: TvTitlePayload["seasons"][number]) => {
    const next = show.next_episode_to_air;
    const date = s.air_date ?? (next && next.season_number === s.season_number ? next.air_date : null);
    if (!date) return t.comingSoon;
    return date > today() ? t.airsOn(formatDateShort(date, t)) : formatDateShort(date, t);
  };
  const seenIn = (n: number) => show.me.watched.some((k) => k.startsWith(`${n}:`));

  /* الحلقةُ التالية: أوّلُ حلقةٍ مبثوثةٍ لم تُشاهَد بترتيب المواسم (والمخفيُّ بالفلر لا يُعدّ) */
  /* 🆕 T842 (خالد ٨ ديسمبر) — **لمن يتابع العملَ أو وضعه في مكتبته**: عملٌ ليس في مكتبته لا يُسأل «شاهدتها؟» عن حلقته الأولى
     (`showNextEpisodeCard`). `watched` و`show.me` من مخبأ الصفحة نفسِه الذي تعدّله الأفعالُ متفائلةً (دائرةُ حلقة · «للمشاهدة» ·
     «شاهدت الموسم») — فالبطاقةُ تظهر وتغيب مع الضغطة لا بعد الجلب */
  const watching = showNextEpisodeCard({ watchedCount: watched.size, following: show.me.following, dropped: show.me.dropped, positions: show.me.positions?.length });
  const nextEp = useMemo(() => {
    if (pending || !watching) return null;
    for (const sm of show.seasons) {
      if (sm.season_number < 1 || sm.aired <= 0) continue;
      const f = sm.first_episode ?? 1;
      for (let i = 0; i < sm.aired; i++) {
        const k = episodeKey(sm.season_number, f + i);
        if (!watched.has(k) && !skip?.has(k)) return { season: sm.season_number, episode: f + i };
      }
    }
    return null;
  }, [show.seasons, watched, skip, pending, watching]);
  const nextQ = useQuery({ ...seasonQuery(show.id, nextEp?.season ?? 1, showRatings || (nextEp ? seenIn(nextEp.season) : false)), enabled: !!nextEp });
  const nextData = nextEp ? nextQ.data?.episodes.find((e) => e.episode_number === nextEp.episode) ?? null : null;
  const markNext = useMutation({
    mutationFn: (n: { season: number; episode: number }) =>
      write<TrackResult>("/api/v1/track/episode", { showTmdbId: show.id, season: n.season, episode: n.episode, runtime, watched: true, title: show.name, posterPath: show.poster_path } satisfies ToggleEpisodeBody),
    onMutate: (n) => {
      haptic.success();
      qc.setQueryData<TvTitlePayload>(qk.title("tv", show.id), (prev) => {
        if (!prev || prev.kind !== "tv") return prev;
        const set = new Set(prev.me.watched);
        set.add(episodeKey(n.season, n.episode));
        return { ...prev, me: { ...prev.me, watched: [...set], watched_count: set.size, following: true } };
      });
      const ep = nextData;
      if (ep && ep.my_rating == null)
        quickRate.ask({ showId: show.id, showName: show.name, posterPath: show.poster_path, season: n.season, episode: n.episode, name: ep.name, still: ep.still_path, runtime: ep.runtime ?? runtime });
    },
    onSettled,
    onError,
  });
  const openEpisode = (n: { season: number; episode: number }) =>
    router.push({ pathname: "/episode/[id]/[s]/[e]", params: { id: String(show.id), s: String(n.season), e: String(n.episode), from } });

  const sel = show.seasons.find((x) => x.season_number === open) ?? null;
  const selStats = sel ? statsOf(sel) : null;
  const many = show.seasons.length > 6;
  const tile = (s: TvTitlePayload["seasons"][number]) => {
    const { inSeason, sAired, done } = statsOf(s);
    const on = s.season_number === open;
    return (
      <UnitTile
        key={s.season_number}
        word={t.seasonWord}
        num={s.season_number}
        on={on}
        pending={pending}
        seen={inSeason}
        aired={s.aired > 0 ? sAired : 0}
        done={done}
        fallback={s.episode_count > 0 ? t.epCountNoun(s.episode_count) : soonOf(s)}
        label={s.name || t.seasonLabel(s.season_number)}
        onPressIn={on ? undefined : () => void qc.prefetchQuery(seasonQuery(show.id, s.season_number, showRatings || inSeason > 0))}
        onPress={() => setOpen(s.season_number)}
        fixed={many}
      />
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {/* الحلقةُ التالية — لمسُ صورتها واسمِها يفتح صفحتَها، و«شاهدتها» يؤشّرها ويسأل عن تقييمها */}
      {/* T815 — والأنمي المقسَّمُ أجزاءً كالمسلسل (أحمد ٧ ديسمبر: «الانميات ماترتب مث المسلسلات» — «١أ»): البطاقةُ له أيضاً */}
      {nextEp ? (
        /* T788 (أحمد «ب»: «البطاقة تبع شاهدتها قلل ارتفاعها») — **صفٌّ واحد**: الصورة، ثمّ «الحلقة التالية» واسمُها وموسمُها، ثمّ «شاهدتها»
           زرّاً صغيراً في الطرف — نصفُ ارتفاع البطاقة القديمة (صورةٌ فوق زرٍّ بعرضها) */
        <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, padding: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable onPress={() => openEpisode(nextEp)} accessibilityRole="button" accessibilityLabel={t.epOpenAria(nextEp.season, nextEp.episode)} style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: tabUI ? 136 : 104, aspectRatio: 16 / 9, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              {nextData?.still_path || show.backdrop_path ? (
                <Image source={{ uri: backdropUrl(nextData?.still_path ?? show.backdrop_path, "w300") ?? undefined }} style={{ width: "100%", height: "100%", opacity: nextData?.still_path ? 1 : 0.5 }} contentFit="cover" transition={120} />
              ) : null}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="play" size={11} color={tokens.accent} />
                <Text size={12} weight="800" color={tokens.accent} numberOfLines={1}>{t.nextEpisodeTitle}</Text>
              </View>
              <Text size={15} weight="800" numberOfLines={1}>{nextData?.name || t.episodeNum(nextEp.episode)}</Text>
              <Text size={11.5} muted numberOfLines={1}>{`${t.seasonEpLine(nextEp.season, nextEp.episode)}${nextData?.runtime ? ` · ${t.minutesCount(nextData.runtime)}` : ""}`}</Text>
            </View>
          </Pressable>
          <Button size="sm" label={t.watchedItBtn} onPress={() => markNext.mutate(nextEp)} disabled={markNext.isPending} />
        </View>
      ) : null}

      {total > 0 ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {pending ? (
              <View style={{ flex: 1, height: 13 }}><View style={{ width: 150, height: 13, borderRadius: 4, backgroundColor: tokens.surface2 }} /></View>
            ) : (
              <>
                <Text size={13} muted numberOfLines={1}>{t.watchedOf(doneAll, total)}</Text>
                <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: tokens.surface2, overflow: "hidden" }}>
                  <View style={{ width: `${pctAll}%`, height: "100%", backgroundColor: doneAll >= total ? tokens.success : tokens.accent }} />
                </View>
                <Text size={13} weight="800" color={doneAll >= total ? tokens.success : tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{`${pctAll}%`}</Text>
              </>
            )}
          </View>
          {/* 🆕 T815 — **العرضُ صفٌّ مقسّمٌ واحد** (أحمد ٧ ديسمبر بلقطة الشريحتين: «هذي مالها مكان أفضل؟» — «١أ»): الحالةُ واحدةٌ من
              ثلاث لا شريحتان تُطفئ إحداهما الأخرى، والصفُّ المقسّمُ عائلةُ «اختر واحداً» في نظام التصميم (`Segmented`، أحمد ٢٦ نوفمبر).
              وخاناتُه ما للعمل منه وحدَه (D-1619/D-1620: خانةٌ لا تفعل شيئاً تُقرأ عطلاً) */}
          {filler?.size || golden?.size ? (
            <Segmented
              dense
              items={[
                { id: "all", label: FILLER_WORDS[locale].all },
                ...(filler?.size ? [{ id: "filler", label: FILLER_WORDS[locale].noFiller }] : []),
                ...(golden?.size ? [{ id: "golden", label: FILLER_WORDS[locale].golden }] : []),
              ]}
              value={mode}
              onChange={(v) => applyMode(parseSkipMode(v))}
            />
          ) : null}
          {cascadeDue ? <OneTimeHint id="episode-cascade" text={t.cascadeHint} /> : null}
        </View>
      ) : null}

      {solo ? (
        /* 🆕 T815 — **العملُ المقسَّمُ أجزاءً كالمسلسل** (أحمد ٧ ديسمبر بلقطتَي كونان وBetter Call Saul: «الانميات ماترتب مث المسلسلات»
           — «١أ»): مربّعاتُ الأجزاء مكانَ مربّعات المواسم، ورأسُ الجزء كرأس الموسم، ثمّ حلقاتُه في البطاقة — بدل قائمةٍ تُطوى (D-1620) */
        <SeasonBody show={show} season={show.seasons[0].season_number} aired={show.seasons[0].aired} first={show.seasons[0].first_episode ?? 1} parts={show.seasons[0].parts} skip={skip} filler={filler} mixed={mixed} watched={watched} onError={onError} onSettled={onSettled} showRatings={showRatings} onToggleRatings={() => setShowRatings((v) => !v)} pending={pending} onOpen={openEpisode} tiles />
      ) : (
        <>
          {show.seasons.length > 1 ? (
            <TileRow many={many}>{show.seasons.map(tile)}</TileRow>
          ) : null}
          {sel && selStats ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                  {/* 🆕 T953 (أحمد ١٢ ديسمبر بلقطة: «كلمة season ناقصة!!!») — الاسمُ لا يُقصّ قبل العدّاد: «Season 1» صار «Seaso…» لأنّ
                      «2 of 16 episodes» بجانبه لا ينكمش. الآن العدّادُ هو الذي ينكمش ويُقصّ أوّلاً، والاسمُ حتى ٦٠٪ من السطر */}
                  <Text size={18} weight="800" numberOfLines={1} style={{ flexShrink: 0, maxWidth: "60%" }}>{sel.name || t.seasonLabel(sel.season_number)}</Text>
                  {sel.aired > 0 && !pending ? (
                    <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1, fontVariant: ["tabular-nums"] }}>{t.epOfNoun(selStats.inSeason, selStats.sAired)}</Text>
                  ) : sel.aired === 0 ? (
                    <Text size={13} muted numberOfLines={1}>{soonOf(sel)}</Text>
                  ) : null}
                </View>
                {sel.aired > 0 ? (
                  <Chip
                    size="sm"
                    active={false}
                    label={selStats.done ? t.seasonUndo : t.seasonMarkAll}
                    leading={<Icon name="check-line" size={12} color={selStats.done ? tokens.success : tokens.accent} />}
                    onPress={() => (pending || whole.isPending ? undefined : whole.mutate({ season: sel.season_number, on: !selStats.done }))}
                    hitSlop={8}
                  />
                ) : null}
                <Pressable
                  ref={dotsRef}
                  disabled={pending}
                  onPress={() => measureAnchor(dotsRef.current, setMenu)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={t.seasonMenuAria}
                  style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center", opacity: pending ? 0.4 : pressed ? 0.7 : 1 })}
                >
                  <Icon name="dots" size={16} color={tokens.muted} />
                </Pressable>
              </View>
              <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, overflow: "hidden", paddingTop: 4 }}>
                <SeasonBody
                  key={sel.season_number}
                  show={show}
                  season={sel.season_number}
                  aired={sel.aired}
                  first={sel.first_episode ?? 1}
                  parts={sel.parts}
                  skip={skip}
                  filler={filler}
                  mixed={mixed}
                  watched={watched}
                  onError={onError}
                  onSettled={onSettled}
                  showRatings={showRatings}
                  pending={pending}
                  onOpen={openEpisode}
                />
              </View>
            </>
          ) : null}
        </>
      )}
      {menu && sel && selStats ? (
        <DropMenu
          anchor={menu}
          onClose={() => setMenu(null)}
          rows={[
            { key: "ratings", icon: "star", label: showRatings ? t.epRatingsWatchedOnly : t.epRatingsAll, onPress: () => { setMenu(null); setShowRatings((v) => !v); } },
            ...(selStats.inSeason > 0 && !selStats.done
              ? [{ key: "clear", icon: "trash" as const, label: t.seasonUndo, tone: "danger" as const, onPress: () => { setMenu(null); whole.mutate({ season: sel.season_number, on: false }); } }]
              : []),
          ]}
        />
      ) : null}
    </View>
  );
}

function SeasonBody({
  show,
  season,
  aired,
  first: seasonFirst,
  parts,
  skip,
  filler,
  mixed,
  watched,
  onError,
  onSettled,
  showRatings,
  pending,
  onOpen,
  tiles,
  onToggleRatings,
}: {
  show: TvTitlePayload;
  season: number;
  aired: number;
  /** D-1618 — أوّلُ رقمٍ في الموسم (نافذةُ «ما بُثّ» للأجزاء) */
  first: number;
  /** 🆕 D-1618 — أجزاءُ الموسم الطويل من الخادم؛ الغيابُ = قائمةٌ واحدة كما كانت */
  parts?: SeasonPart[];
  /** 🆕 D-1619 — الفلرُ المخفيّ (لا يُرسم ولا يُعدّ ولا يُختم) · `null` = لا إخفاء */
  skip: Set<string> | null;
  /** D-1619 — فلرُ العمل كلُّه (لوسم «فلر» حين يظهر) */
  filler: Set<string> | null;
  /** D-1620 — المختلطةُ (لوسم «مختلطة» حين تظهر) */
  mixed: Set<string> | null;
  watched: Set<string>;
  /** D-1021 — المفتاحُ في رأس التبويب لا في الموسم */
  showRatings: boolean;
  onError: (e: unknown) => void;
  onSettled: () => void;
  /** D-1141 — حالتي لم تصل: العلامةُ هيكلٌ لا يُضغط */
  pending: boolean;
  /** 🆕 T782 — لمسُ الصفّ يفتح صفحةَ الحلقة (الدائرةُ وحدَها تؤشّر) */
  onOpen: (n: { season: number; episode: number }) => void;
  /** 🆕 T815 — الأجزاءُ مربّعاتٌ ورأسٌ كالمواسم (العملُ كلُّه موسمٌ واحد) بدل القائمة المطويّة */
  tiles?: boolean;
  /** T815 — مفتاحُ «أظهر التقييمات» في قائمة رأس الجزء (مكانُه في رأس الموسم) */
  onToggleRatings?: () => void;
}) {
  const { t, tokens, locale } = useApp();
  /* 🆕 T778 — صورةُ الحلقة ١٢٨×٧٢ على الآيباد (كانت ٧٢×٤٠) ونجمةُ التقييم بمساحة لمسٍ ٤٤ — مراجعةُ الأحجام */
  const tabUI = useTabletUI();
  const qc = useQueryClient();
  /**
   * 🆕 D-1011 — **صفُّ الحلقة يحمل ما يحمله في الويب** (طلبُ أحمد بلقطةٍ مؤشَّرة): صورةُ
   * الحلقة، ونجمةُ تقييمي، وشريطُ التقدّم مع مفتاح التقييمات، والسطرُ الذي يشرح أنّ التأشير
   * يعلّم ما قبله (D-988). **التقييماتُ تُطلب عند فتح المفتاح لا قبله** (`?r=1` — رحلةُ OMDb
   * لكلِّ موسم)، كما يفعل `EpisodeTracker` حرفاً، والمفتاحُ يُذكَر للجلسة.
   */
  /* 🆕 D-1501 — **IMDb للمشاهَدة تلقائياً** (اختيارُ أحمد «٢ ج»): موسمٌ فيه حلقةٌ مشاهَدة يُطلب بأرقامه (`r=1`) بلا نجمةٍ علويّة؛
     ورقمُ IMDb لا يُرسم إلّا على المشاهَدة — غيرُ المشاهَدة تبقى بلا رقمٍ يسبق قرارَك، إلّا إن كشفتَه بالنجمة */
  const seasonSeen = useMemo(() => [...watched].some((k) => k.startsWith(`${season}:`)), [watched, season]);
  const q = useQuery({
    ...seasonQuery(show.id, season, showRatings || seasonSeen),
    placeholderData: (prev) => prev,
  });
  /* D-1141 — حلقاتٌ جاءت زائرة: تُعاد حين يصل الرمز (تقييماتي على الحلقات) */
  useGuestUpgrade(isGuest(q.data) && !q.isPlaceholderData, q.refetch);
  /* 🆕 D-1118 — `season.open`: من فتح الموسم إلى حلقاته (`cached=1` إن كانت في الكاش أصلاً) */
  const seasonMark = useRef<{ key: string; t0: number; cached: number } | null>(null);
  useEffect(() => {
    const key = `${show.id}:${season}`;
    seasonMark.current = { key, t0: performance.now(), cached: q.data && !q.isPlaceholderData ? 1 : 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- البدايةُ مع فتح الموسم وحده
  }, [show.id, season]);
  useEffect(() => {
    const m = seasonMark.current;
    if (!m || !q.data || q.isPlaceholderData || m.key !== `${show.id}:${season}`) return;
    /* 🆕 PF-05 — من الشبكة: `rtt` و`srv` (نهجُ `title.open`)؛ من الكاش لا رحلةَ تخصّه */
    const net = m.cached ? null : takeNetOf(seasonNetKey(show.id, season));
    mark("season.open", performance.now() - m.t0, { cached: m.cached, ...(net ?? {}) });
    seasonMark.current = null;
  }, [q.data, q.isPlaceholderData, show.id, season]);
  /* 🗑️ T782 — نجمةُ الصفّ وورقتُها (D-1015) خرجتا من القائمة (أحمد: «مايظهر تقييم الشخص … و النجمه احذفها»): التقييمُ في صفحة
     الحلقة وفي سطر التقييم السريع بعد «شاهدتها» */
  const eps = q.data?.episodes ?? [];
  const runtime = show.episode_run_time;
  const d = today();
  const airedEps = eps.filter((e) => e.air_date && e.air_date <= d);

  /* التفاؤلُ: مفاتيحُ `watched` في كاش العنوان (المصدرُ الواحد الذي يقرأه البطلُ والأكورديون) */
  const patch = (keys: string[], on: boolean) =>
    qc.setQueryData<TvTitlePayload>(qk.title("tv", show.id), (prev) => {
      if (!prev || prev.kind !== "tv") return prev;
      const set = new Set(prev.me.watched);
      for (const k of keys) {
        if (on) set.add(k);
        else set.delete(k);
      }
      return { ...prev, me: { ...prev.me, watched: [...set], watched_count: set.size, following: true } };
    });
  const ref = (n: number) => ({ season, episode: n, runtime });

  /**
   * 🔴 D-1149 — **إزالةُ العلامة تعني «لم أشاهد من هنا»** (طلبُ أحمد بتسجيل، ٢٧ سبتمبر: «إذا ضغطت حلقة ١٠
   * كل اللي فوقها يجي إني شاهدته — ممتاز. أبغى إذا شلت حلقة ١ كل اللي تحتها تنشال»): عكسُ D-988 — الحلقةُ
   * وما بعدها تُزال معاً — **في موسمها وفي المواسم التالية** (أحمد: «أريده يعبر المواسم»)، مرآةُ التأشير الذي
   * يعبر السابقة. والخاصّاتُ (الموسم ٠) لا تُمسّ من موسمٍ عاديّ، كما لا يختمها التأشير (`upToKeys`).
   * ⚠️ **والثمنُ يُقال**: ضغطةٌ على الحلقة ١ من الموسم الأوّل تمسح المسلسلَ كلَّه — اختيارُ أحمد بعد أن عُرض عليه.
   * `episodes-unmark` يحذف المذكورةَ بعينها، وحلقةٌ واحدةٌ تبقى على مسار الحلقة كما كانت.
   */
  const downFromKeys = (n: number): { s: number; e: number }[] => {
    const out: { s: number; e: number }[] = [];
    for (const k of watched) {
      const [ks, ke] = k.split(":").map(Number);
      if (!Number.isFinite(ks) || !Number.isFinite(ke)) continue;
      if ((ks === season && ke >= n) || (season !== 0 && ks > season)) out.push({ s: ks, e: ke });
    }
    return out;
  };
  const downFrom = useMutation({
    mutationFn: (n: number) => {
      const list = downFromKeys(n);
      return list.length === 1
        ? write<TrackResult>("/api/v1/track/episode", { showTmdbId: show.id, ...ref(list[0].e), watched: false, title: show.name, posterPath: show.poster_path } satisfies ToggleEpisodeBody)
        : write<TrackResult>("/api/v1/track/episodes-unmark", { showTmdbId: show.id, episodes: list } satisfies UnmarkEpisodesBody);
    },
    onMutate: (n) => patch(downFromKeys(n).map((x) => episodeKey(x.s, x.e)), false),
    onSuccess: onSettled,
    onError,
  });
  /**
   * 🔴 D-988 — **التأشيرُ يعني «شاهدتُ حتى هنا» — عبر المواسم كلِّها، كالويب** (طلبُ أحمد
   * بلقطة، ١٦ سبتمبر: «إذا ضغطت شفت حلقة، أيّ حلقة قبلها يجي عليها إني شفتها مثل الويب»):
   * `EpisodeTracker.toggleOne` يعدّ كلَّ ما قبل الحلقة مشاهَداً — في موسمها **وفي المواسم
   * السابقة** بعدد ما بُثّ منها (`aired`، بقاعدة D-603) — ويكتب ما لم يكن معلَّماً وحدَه. هنا
   * كان التأشيرُ حلقةً واحدة والضغطةُ المطوّلةُ «حتى هنا» داخل الموسم فقط. **الآن الضغطةُ
   * والمطوّلةُ سواء**، وإزالةُ العلامة وحدَها تبقى حلقةً واحدة (كالويب أيضاً).
   */
  const upToKeys = (n: number) => {
    const list: { season: number; episode: number; runtime: number | null }[] = [];
    for (const sm of show.seasons) {
      if (sm.season_number > season) continue;
      if (sm.season_number === 0 && season !== 0) continue;
      if (sm.season_number === season) continue;
      /* نافذةُ الموسم من `first_episode` لا من ١ (الترقيمُ المطلق، D-603) */
      const count = Math.min(sm.aired, sm.episode_count);
      const first = sm.first_episode ?? 1;
      for (let i = 0; i < count; i++) list.push({ season: sm.season_number, episode: first + i, runtime });
    }
    /* حلقاتُ الموسم المفتوح بأرقامها الفعليّة (قد لا تبدأ من ١ في الترقيم المطلق) */
    const own = airedEps.filter((e) => e.episode_number <= n).map((e) => ref(e.episode_number));
    /* D-1619 — «٣أ»: الفلرُ المخفيُّ لا يؤشّره «حتى هنا» */
    return [...list, ...own].filter((x) => !watched.has(episodeKey(x.season, x.episode)) && !skip?.has(episodeKey(x.season, x.episode)));
  };
  const upTo = useMutation({
    mutationFn: (n: number) => {
      const eps = upToKeys(n);
      return eps.length === 1
        ? write<TrackResult>("/api/v1/track/episode", { showTmdbId: show.id, ...eps[0], watched: true, title: show.name, posterPath: show.poster_path } satisfies ToggleEpisodeBody)
        : write<TrackResult>("/api/v1/track/watch-up-to", { showTmdbId: show.id, episodes: eps, title: show.name, posterPath: show.poster_path } satisfies WatchUpToBody);
    },
    onMutate: (n) => {
      const list = upToKeys(n);
      patch(list.map((x) => episodeKey(x.season, x.episode)), true);
      /* 🆕 T782 — حلقةٌ واحدةٌ أُشِّرت ولم تُقيَّم ⇒ سطرُ التقييم السريع؛ «حتى هنا» لحلقاتٍ كثيرة لا يسأل (قاعدةُ المصمّم) */
      const one = list.length === 1 ? eps.find((e) => e.episode_number === list[0].episode && list[0].season === season) : null;
      if (one && one.my_rating == null)
        quickRate.ask({ showId: show.id, showName: show.name, posterPath: show.poster_path, season, episode: one.episode_number, name: one.name, still: one.still_path, runtime: one.runtime ?? runtime });
    },
    onSuccess: onSettled,
    onError,
  });

  /* D-1619 — ما يُعدّ في الجزء: المبثوثُ والمشاهَدُ بلا الفلر المخفيّ */
  const partShown = (p: SeasonPart) => partAired(p, seasonFirst, aired) - (skip ? countKeys(skip, season, p.first, Math.min(p.last, seasonFirst + aired - 1)) : 0);
  const partSeen = (p: SeasonPart) => partWatched(p, season, watched) - (skip ? countKeys([...watched].filter((k) => skip.has(k)), season, p.first, p.last) : 0);
  const shown = (e: { episode_number: number }) => !skip?.has(episodeKey(season, e.episode_number));

  /**
   * 🆕 D-1618 — **الموسمُ الطويل أجزاء** (أحمد ١ نوفمبر بلقطة كونان: «قسم كونان إلى اجزاء» — «١أ · أ»): الجزءُ رأسٌ كرأس الموسم
   * (الاسمُ · المدى · المشاهَد/المبثوث · «الجزء كامل ✓») يُفتح على حلقاته وحدَها — لا ألفُ صفٍّ في قائمةٍ واحدة. الحلقاتُ
   * من جلبة الموسم نفسِها (لا نداءَ لكلِّ جزء)، والتأشيرُ «حتى هنا» و«من هنا» كما هما: الجزءُ عرضٌ لا حدٌّ للقاعدة.
   * المفتوحُ افتراضاً أوّلُ جزءٍ لم يكتمل — حيث يقف القارئ.
   */
  /* 🆕 D-1623 — الافتراضُ يُحسب حيّاً (`undefined` = لم يلمس): يُركَّب قبل وصول مشاهداته أو قبل آركات TMDB فيبقى على الجزء الأوّل
     لو حُفظ عند التركيب؛ ولمسةُ القارئ وحدَها تثبّت جزءاً — بابُ الويب نفسُه */
  /* والمحفوظُ أوّلُ حلقةٍ في الجزء لا ترتيبُه: تتبدّل الأجزاءُ (ثابتةٌ ثمّ آركات) فيبقى المفتوحُ هو هو */
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  /* T815 — قائمةُ ⋯ في رأس الجزء (المفاتيحُ قبل أيّ رجوعٍ مبكّر) */
  const [pmenu, setPmenu] = useState<Anchor | null>(null);
  const pdots = useRef<ViewInstance>(null);
  const live = parts?.length ? parts.findIndex((p) => partSeen(p) < partShown(p)) : -1;
  const openPart = picked === undefined ? (live >= 0 ? live : null) : picked === null ? null : (parts ?? []).findIndex((p) => p.first === picked);
  const setOpenPart = (i: number | null) => setPicked(i === null ? null : (parts?.[i]?.first ?? null));
  const partAll = useMutation({
    mutationFn: ({ part, on }: { part: SeasonPart; on: boolean }) => {
      const episodes = Array.from({ length: partAired(part, seasonFirst, aired) }, (_, i) => ref(part.first + i)).filter((x) => !(on && skip?.has(episodeKey(season, x.episode))));
      return write<TrackResult>("/api/v1/track/season", { showTmdbId: show.id, episodes, watched: on, title: show.name, posterPath: show.poster_path } satisfies SetSeasonBody);
    },
    onMutate: ({ part, on }) => patch(Array.from({ length: partAired(part, seasonFirst, aired) }, (_, i) => episodeKey(season, part.first + i)).filter((k) => !(on && skip?.has(k))), on),
    onSuccess: onSettled,
    onError,
  });

  if (!q.data && !tiles) {
    return (
      <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
        {Array.from({ length: Math.min(aired || 3, 4) }, (_, i) => (
          /* T815 — الهيكلُ بطول الصفّ الجديد (الصورةُ ٦١ + الحشوة) فلا يقفز حين تصل الحلقات */
          <View key={i} style={{ height: tabUI ? 88 : 77, borderRadius: radius.control, backgroundColor: tokens.surface2 }} />
        ))}
      </View>
    );
  }
  /* T815 — في المربّعات يُثبَّت جزءُ الحلقة المؤشَّرة قبل التأشير: آخرُ حلقةٍ تُكمل الجزءَ فلا تقفز القائمةُ تحت الإصبع (مراجعةُ الوكيل) */
  const pin = (ep: number) => {
    if (!tiles || picked !== undefined) return;
    const p = parts?.find((x) => ep >= x.first && ep <= x.last);
    if (p) setPicked(p.first);
  };
  /* صفُّ الحلقة — للقائمة الواحدة ولقائمة الجزء المفتوح (D-1618) */
  const row = (e: (typeof eps)[number]) => {
    const key = episodeKey(season, e.episode_number);
    const on = watched.has(key);
    const future = !e.air_date || e.air_date > d;
    return (
      /* 🆕 T782 — **لمسُ الصفّ يفتح صفحةَ الحلقة، والدائرةُ وحدَها تؤشّر** (أحمد «١ أ»): التأشيرُ «حتى هنا» والإزالةُ «من هنا» كما كانا
         (D-988 · D-1149) والضغطةُ المطوّلةُ على الدائرة «حتى هنا». الحلقةُ القادمةُ تُفتح صفحتُها (موعدُها ووصفُها) ولا تُؤشَّر */
      <Pressable
        key={e.episode_number}
        disabled={pending}
        onPress={() => onOpen({ season, episode: e.episode_number })}
        accessibilityRole="button"
        accessibilityLabel={t.epOpenAria(season, e.episode_number)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, opacity: future ? 0.45 : pressed ? 0.75 : 1 })}
      >
        {/* D-1021 — دائرةُ التأشير في البداية، ولمسُها بمساحة ٤٤ */}
        <Pressable
          disabled={future || pending}
          onPress={() => {
            pin(e.episode_number);
            if (on) downFrom.mutate(e.episode_number);
            else upTo.mutate(e.episode_number);
          }}
          onLongPress={() => {
            pin(e.episode_number);
            upTo.mutate(e.episode_number);
          }}
          delayLongPress={400}
          hitSlop={11}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          accessibilityLabel={t.markWatchedAria}
          style={{ width: 22, height: 22, borderRadius: 11, borderWidth: pending ? 0 : 1.5, borderColor: on ? tokens.success : tokens.border, backgroundColor: pending ? tokens.surface2 : on ? tokens.success : "transparent", alignItems: "center", justifyContent: "center" }}
        >
          {on && !pending ? <Icon name="check-line" size={13} color={tokens.onAccent} /> : null}
        </Pressable>
        {/* 🆕 T815 — **صورةُ الحلقة أكبر وفيها IMDb** (أحمد ٧ ديسمبر بلقطة: «نكبر الصورة شوي»، واختار «ل» و«IMDB وسط الصورة اعتمده»):
            ١٠٨×٦١ بدل ٧٢×٤٠، و`w300` ما زالت تكفيها (D-895). الرقمُ في زاويتها فيتّسع النصّ ويخلو الطرفُ لنجمة تقييمي */}
        <View style={{ width: tabUI ? 128 : 108, height: tabUI ? 72 : 61, borderRadius: 8, overflow: "hidden", backgroundColor: tokens.surface2 }}>
          {e.still_path ? (
            <Image source={{ uri: backdropUrl(e.still_path, tabUI ? "w500" : "w300") ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={120} recyclingKey={`${season}-${e.episode_number}`} />
          ) : show.backdrop_path ? (
            /* 🆕 D-1255 — حلقةٌ بلا صورة تلبس خلفيّةَ العمل **باهتةً** (طلبُ أحمد: «يظهر صورة الغلاف حقّ العمل»،
               واختار الباهتة): العريضةُ لا الملصق (الخانةُ ١٦:٩)، ونصفُ شفافيّةٍ يقول «بديلٌ لا صورةُ الحلقة» —
               فصفوفٌ متتاليةٌ بالصورة نفسِها لا تُقرأ عطلاً. بلا خلفيّةٍ يبقى المربّعُ الرماديّ. */
            <Image source={{ uri: backdropUrl(show.backdrop_path, tabUI ? "w500" : "w300") ?? undefined }} style={{ width: "100%", height: "100%", opacity: 0.5 }} contentFit="cover" transition={120} recyclingKey={`${season}-bd`} />
          ) : null}
          {/* القاعدةُ كما كانت (D-1501): الرقمُ على المشاهَدة، أو للجميع بعد «أظهر التقييمات» — وTMDB رماديٌّ حين لا IMDb (D-1554) */}
          {(showRatings || on) && (typeof e.imdb_rating === "number" || typeof e.tmdb_rating === "number") ? (
            <View style={{ position: "absolute", bottom: 0, end: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: "rgba(5,5,5,0.82)", borderTopStartRadius: 8 }}>
              {typeof e.imdb_rating === "number" ? (
                <>
                  <View style={{ backgroundColor: "#F5C518", borderRadius: 3, paddingHorizontal: 3 }}>
                    <Text size={9} weight="800" color="#000" maxFontSizeMultiplier={1.1}>IMDb</Text>
                  </View>
                  <Text size={12} weight="800" color="#F7F7F7" maxFontSizeMultiplier={1.1} style={{ fontVariant: ["tabular-nums"] }}>{e.imdb_rating.toFixed(1)}</Text>
                </>
              ) : (
                <>
                  <Text size={9} weight="800" color="#BDBDBD" maxFontSizeMultiplier={1.1}>TMDB</Text>
                  <Text size={12} weight="700" color="#BDBDBD" maxFontSizeMultiplier={1.1} style={{ fontVariant: ["tabular-nums"] }}>{(e.tmdb_rating as number).toFixed(1)}</Text>
                </>
              )}
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          {/* T815 (أحمد «ب سطر واحد بدون نقاط»): العنوانُ سطرٌ واحدٌ مقصوصٌ بلا «…» — السطرُ الساكنُ نفسُه في بطاقات المكتبة
              (`MarqueeText` بلا حركة: مئاتُ الصفوف لا تتحرّك) */}
          <MarqueeText text={`${e.episode_number}. ${e.name}`} size={14} weight={on ? "500" : "600"} color={on ? tokens.muted : tokens.fg} active={false} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 24 }}>
            {e.air_date ? <Text size={11} muted numberOfLines={1} style={{ flexShrink: 1 }}>{formatDateShort(e.air_date, t)}{e.runtime ? ` · ${t.minutesCount(e.runtime)}` : ""}</Text> : null}
            {/* 🆕 D-1619 — وسمُ «فلر» حين يظهر الفلر: يعرف القارئُ ما يتخطّاه قبل أن يُخفيه */}
            {filler?.has(key) ? <Text size={10} weight="700" color={tokens.accent2}>{FILLER_WORDS[locale].tag}</Text> : mixed?.has(key) ? <Text size={10} weight="700" muted>{FILLER_WORDS[locale].mixedTag}</Text> : null}
          </View>
        </View>
        {/* 🆕 T835 (أحمد ٨ ديسمبر بلقطة: «الرقم صغير خليه كبير و يكون ياخذ موقع بين السطرين») — **عمودٌ مستقلٌّ في طرف الصفّ** بين سطر
            العنوان وسطر التاريخ لا في آخر سطر التاريخ، وأكبر (١٨ بدل ١٤). العنوانُ سطرٌ واحدٌ مقصوص فلا يحتاج الرقمُ أن ينزل تحته.
            🆕 T815 — **نجمةُ تقييمي** (أحمد: «يوضح هل قيّمت الحلقة أو لا»، «نجمة بدون كلمة»، «التقييم ينزل تحت»،
            «١ب»): ممتلئةٌ ورقمي، أو مجوّفةٌ لحلقةٍ شاهدتها ولم تقيّمها — نجمةُ صفحة العمل (T731). غيرُ المشاهَدة بلا نجمة.
            المجوّفةُ تسأل بالتقييم السريع، وإن أسكته المستخدمُ (ثلاثُ إغلاقات) فصفحةُ الحلقة؛ والممتلئةُ تفتح صفحتَها لتعديله */}
        {on ? (
          <Pressable
            disabled={pending}
            onPress={() => {
              /* `null` وحده «لم أقيّم»: `undefined` يعني أنّ الموسم جُلب قبل اكتمال الدخول (D-1141) — فلا يُسأل عن مقيَّمة */
              if (e.my_rating === null && quickRate.ask({ showId: show.id, showName: show.name, posterPath: show.poster_path, season, episode: e.episode_number, name: e.name, still: e.still_path, runtime: e.runtime ?? runtime })) return;
              onOpen({ season, episode: e.episode_number });
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={e.my_rating != null ? `${t.myRatingRow} ${e.my_rating}` : t.epRateAria(season, e.episode_number)}
            style={({ pressed }) => ({ minWidth: 32, minHeight: 32, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name={e.my_rating != null ? "star-filled" : "star"} size={e.my_rating != null ? 17 : 20} color={STAR} />
            {e.my_rating != null ? (
              <Text size={18} weight="800" color={tokens.accent} maxFontSizeMultiplier={1.2} style={{ fontVariant: ["tabular-nums"] }}>{String(e.my_rating)}</Text>
            ) : null}
          </Pressable>
        ) : null}
      </Pressable>
    );
  };

  if (tiles && parts?.length) {
    /* المحفوظُ الذي لم يعد أوّلَ جزءٍ (تبدّلت الأجزاء) يعطي -1: يُعامَل كغير الملموس */
    const cur = openPart != null && openPart >= 0 ? openPart : Math.max(0, live);
    const sel = parts[cur] ?? parts[0];
    const stat = (p: SeasonPart) => {
      const pa = partShown(p);
      const pw = Math.min(partSeen(p), pa || p.last - p.first + 1);
      return { pa, pw, done: pa > 0 && pw >= pa };
    };
    const ss = stat(sel);
    return (
      <View style={{ gap: 10 }}>
        {/* مربّعُ الجزء هو مربّعُ الموسم (`UnitTile`) ومعه مدى حلقاته */}
        <TileRow many={parts.length > 6}>
          {parts.map((p, i) => {
            const { pa, pw, done } = stat(p);
            return (
              <UnitTile
                key={p.first}
                word={PART_WORDS[locale].word}
                num={i + 1}
                range={`${p.first}–${p.last}`}
                on={i === cur}
                pending={pending}
                seen={pw}
                aired={pa}
                done={done}
                fallback={t.comingSoon}
                label={partTitle(p, i, locale)}
                onPress={() => setOpenPart(i)}
                fixed={parts.length > 6}
              />
            );
          })}
        </TileRow>

        {/* رأسُ الجزء كرأس الموسم: الاسمُ والمدى والمشاهَد · «شاهدت الجزء» — **والمكتملُ يقول «مكتمل» وإلغاؤه في ⋯** (أحمد «٢أ»: لا يُلغى
            جزءٌ بلمسةٍ واحدة) */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Text size={18} weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>{partTitle(sel, cur, locale)}</Text>
            <Text size={13} muted numberOfLines={1} style={{ fontVariant: ["tabular-nums"], flexShrink: 0 }}>{`${sel.first}–${sel.last}${ss.pa > 0 && !pending ? ` · ${t.epOf(ss.pw, ss.pa)}` : ""}`}</Text>
          </View>
          {ss.pa > 0 ? (
            ss.done ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="check-line" size={13} color={tokens.success} />
                <Text size={12} weight="800" color={tokens.success}>{t.seasonDoneTag}</Text>
              </View>
            ) : (
              <Chip
                size="sm"
                active={false}
                label={PART_WORDS[locale].mark}
                leading={<Icon name="check-line" size={12} color={tokens.accent} />}
                onPress={() => {
                  if (pending || partAll.isPending) return;
                  /* مراجعةُ الوكيل: الافتراضُ يتبع أوّلَ جزءٍ لم يكتمل — فيُثبَّت الجزءُ قبل التأشير وإلّا قفز إلى التالي ولم يُرَ «مكتمل» */
                  if (picked === undefined) setPicked(sel.first);
                  partAll.mutate({ part: sel, on: true });
                }}
                hitSlop={8}
              />
            )
          ) : null}
          <Pressable
            ref={pdots}
            disabled={pending}
            onPress={() => measureAnchor(pdots.current, setPmenu)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t.seasonMenuAria}
            style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center", opacity: pending ? 0.4 : pressed ? 0.7 : 1 })}
          >
            <Icon name="dots" size={16} color={tokens.muted} />
          </Pressable>
        </View>

        <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, overflow: "hidden", paddingTop: 4 }}>
          <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 6 }}>
            {q.data
              ? eps.filter((e) => e.episode_number >= sel.first && e.episode_number <= sel.last && shown(e)).map(row)
              : q.isError
                ? (
                  /* موسمٌ فشلت جلبتُه: بابُ إعادةٍ مكانَ الهيكل (توأمُ الويب D-1623) — الأجزاءُ جلبةٌ واحدة فلمسُ مربّعٍ لا يعيدها */
                  <View style={{ alignItems: "center", paddingVertical: 12 }}>
                    <Chip size="sm" active={false} label={t.errorRetry} onPress={() => void q.refetch()} />
                  </View>
                )
                : Array.from({ length: 4 }, (_, i) => <View key={i} style={{ height: tabUI ? 88 : 77, borderRadius: radius.control, backgroundColor: tokens.surface2 }} />)}
          </View>
        </View>

        {pmenu ? (
          <DropMenu
            anchor={pmenu}
            onClose={() => setPmenu(null)}
            rows={[
              ...(onToggleRatings ? [{ key: "ratings", icon: "star" as const, label: showRatings ? t.epRatingsWatchedOnly : t.epRatingsAll, onPress: () => { setPmenu(null); onToggleRatings(); } }] : []),
              /* الإلغاءُ لما شوهد منه شيء — كاملاً كان أو بعضَه (قائمةُ الموسم تقدّم الجزئيّ وحده لأنّ زرَّها يُلغي الكامل) */
              ...(ss.pw > 0 ? [{ key: "clear", icon: "trash" as const, label: t.seasonUndo, tone: "danger" as const, onPress: () => { setPmenu(null); partAll.mutate({ part: sel, on: false }); } }] : []),
            ]}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 6 }}>
      {/* D-1021 — شريطُ التقدّم وزرُّ الموسم كلِّه انتقلا إلى رأس التبويب ورأس الموسم */}
      {parts?.length
        ? parts.map((p, i) => {
            const pa = partShown(p);
            const pw = Math.min(partSeen(p), pa || p.last - p.first + 1);
            const pDone = pa > 0 && pw >= pa;
            const pOpen = openPart === i;
            return (
              <View key={p.first} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tokens.divider }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Pressable onPress={() => setOpenPart(pOpen ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: pOpen }} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, minHeight: 44 }}>
                    <View style={{ transform: [{ rotate: pOpen ? "0deg" : "-90deg" }] }}>
                      <Icon name="chevron-down" size={14} color={tokens.muted} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text size={14} weight="600" numberOfLines={1}>{partTitle(p, i, locale)}</Text>
                      <Text size={11} muted style={{ fontVariant: ["tabular-nums"] }}>{`${p.first}–${p.last}`}{pa > 0 && !pending ? ` · ${pw}/${pa}` : ""}</Text>
                    </View>
                  </Pressable>
                  {pa > 0 ? (
                    <Pressable disabled={pending} onPress={() => partAll.mutate({ part: p, on: !pDone })} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, opacity: pending ? 0.35 : pressed || partAll.isPending ? 0.6 : 1 })}>
                      {pDone ? <Icon name="check-line" size={14} color={tokens.success} /> : null}
                      <Text size={13} weight="600" color={pDone ? tokens.muted : tokens.accent}>{pDone ? PART_WORDS[locale].undo : PART_WORDS[locale].all}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {pOpen ? <View style={{ gap: 6, paddingBottom: 6 }}>{eps.filter((e) => e.episode_number >= p.first && e.episode_number <= p.last && shown(e)).map(row)}</View> : null}
              </View>
            );
          })
        : eps.filter(shown).map(row)}
    </View>
  );
}

/** 🆕 D-1118 — أوّلُ موسمٍ لم يكتمل، وإلا الأوّل — تقرؤه الشاشةُ لتبدأ جلبَه مع الصفحة لا بعد رسم القائمة */
export function firstOpenSeason(show: TvTitlePayload): number | null {
  const s = show.seasons.find((x) => x.aired > 0 && show.me.watched.filter((k) => k.startsWith(`${x.season_number}:`)).length < x.aired);
  return s?.season_number ?? show.seasons[0]?.season_number ?? null;
}

/** 🆕 PF-05 — مفتاحُ رحلة الموسم في `netTiming` (يقرؤه `season.open`) — واحدٌ للنسختين بأرقام IMDb وبلاها: الفتحُ يطلب إحداهما */
const seasonNetKey = (showId: number, season: number) => `season:${showId}:${season}`;

/** 🆕 D-1118 — استعلامُ الموسم الواحد: القائمةُ والجلبُ المسبق بالمفتاح نفسِه فلا يتكرّر */
export function seasonQuery(showId: number, season: number, ratings = false) {
  return {
    queryKey: [...qk.season(showId, season), ratings ? "r" : ""] as const,
    /* D-1141 — الحلقاتُ عامّة (علاماتُها من كاش العنوان لا من هنا): لا تنتظر الرمز؛ `my_rating` يُملأ بعد الترقية */
    /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — الرحلةُ وحصّةُ الخادم (`Server-Timing` · `total`) تُحفظ للموسم، و`season.open` يأخذها حين
       يُرسم من الشبكة: الوكيلُ لا يقيس المسارَ عضواً، فرقمُ الخادم الحقيقيُّ يأتي من هنا */
    queryFn: () => softGet<SeasonPayload>(`/api/v1/title/tv/${showId}/season/${season}${ratings ? "?r=1" : ""}`, undefined, timeNet(seasonNetKey(showId, season))),
    staleTime: 60_000,
  };
}

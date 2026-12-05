import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WhenTarget } from "./WhenSheet";
import { mark } from "../perfMarks";
import { Pressable, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isGuest, qk, softGet, useGuestUpgrade, write } from "../api";
import { session } from "../session";
import { Image } from "expo-image";
import { backdropUrl } from "@/core/media";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { useTabletUI } from "../layout";
import { Chip } from "../library/Chip";
import { Segmented } from "../library/ToolsSheet";
import { OneTimeHint } from "../library/OneTimeHint";
import { libraryQuery } from "../library/LibraryScreen";
import * as SecureStore from "expo-secure-store";
import { SEASON_ORDER_KEY, parseSeasonOrder, splitSeasons, type SeasonOrder } from "@/core/seasonOrder";
import { ReviewSheet } from "./TitleCommunity";
import { radius } from "../theme";
import { episodeKey } from "@/core/keys";
import { formatDateShort } from "@/core/when";
import { PART_WORDS, partAired, partTitle, partWatched, type SeasonPart } from "@/core/seasonParts";
import type { SkipModeBody } from "@/core/contracts/settings";
import { FILLER_WORDS, HIDE_FILLER_KEY, activeMode, countKeys, fillerKeys, goldenKeys, mixedKeys, parseSkipMode, type SkipMode } from "@/core/filler";
import type { EpisodeRateBody, SeasonPayload, SetSeasonBody, ToggleEpisodeBody, TrackResult, TvTitlePayload, UnmarkEpisodesBody, WatchUpToBody } from "../contracts";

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

/** D-1500 — اختيارُ الترتيب من الجهاز (قراءةٌ متزامنة، نهجُ `feedChoice`) — الافتراضُ «المتابَعة أولاً» */
function readSeasonOrder(): SeasonOrder {
  try {
    return parseSeasonOrder(SecureStore.getItem(SEASON_ORDER_KEY));
  } catch {
    return "progress";
  }
}

/** D-1619/D-1620 — وضعُ الإخفاء من الجهاز (قراءةٌ متزامنة كترتيب المواسم) — الافتراضُ الظهور، و«1» القديمة = الفلر */
function readSkipMode(): SkipMode {
  try {
    return parseSkipMode(SecureStore.getItem(HIDE_FILLER_KEY));
  } catch {
    return "all";
  }
}

export function SeasonAccordion({
  show,
  watched,
  onError,
  onSettled,
  onWholeMarked,
  pending = false,
}: {
  show: TvTitlePayload;
  watched: Set<string>;
  onError: (e: unknown) => void;
  onSettled: () => void;
  /** 🆕 T649 — موسمٌ عُلّم كاملاً للتوّ (لا عند الإلغاء): الصفحةُ تسأل «متى شاهدته؟» (`WhenSheet`) بحلقاته التي خُتمت */
  onWholeMarked?: (target: WhenTarget) => void;
  /** 🆕 D-1141 — العملُ جاء زائراً (الرمزُ لم يصل): حالتي مجهولةٌ لا «صفر» — العدّاداتُ والعلاماتُ هيكلٌ معطَّل */
  pending?: boolean;
}) {
  const { t, tokens, locale } = useApp();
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
  const pickMode = (m: Exclude<SkipMode, "all">) => {
    const v: SkipMode = mode === m ? "all" : m;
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

  /**
   * 🆕 D-1500 — **المتابَعةُ أوّلاً** (`core/seasonOrder`): المكتملةُ تنزل تحت غير المكتملة، ومن ستّةٍ تنطوي.
   * المكتملُ يُجمَّد أوّلَ ما تصل حالتي (لا مع كلِّ تأشير) — موسمٌ يكتمل تحت الإصبع لا يقفز؛ ويُرتَّب من جديد في الفتحة التالية.
   */
  const [order, setOrder] = useState<SeasonOrder>(readSeasonOrder);
  const pickOrder = (v: SeasonOrder) => {
    setOrder(v);
    try {
      SecureStore.setItem(SEASON_ORDER_KEY, v);
    } catch {
      /* الحفظُ راحةٌ لا شرط: يبقى الاختيارُ لهذه الجلسة */
    }
  };
  const [foldOpen, setFoldOpen] = useState(false);
  const frozen = useRef<Set<number> | null>(null);
  if (!pending && frozen.current === null) {
    frozen.current = new Set(
      show.seasons
        .filter((x) => x.aired > 0 && show.me.watched.filter((k) => k.startsWith(`${x.season_number}:`)).length >= x.aired)
        .map((x) => x.season_number),
    );
  }
  const doneSet = frozen.current;
  const split = useMemo(
    () => (doneSet ? splitSeasons(show.seasons, (x) => doneSet.has(x.season_number), (x) => x.aired > 0) : { active: show.seasons, done: [], differs: false, fold: false }),
    [show.seasons, doneSet],
  );

  const solo = show.seasons.length === 1 && !!show.seasons[0].parts?.length;
  /* بطاقةُ الموسم — `flat` داخل صندوق «مواسم شاهدتها» (بلا إطارٍ ثانٍ، بخطٍّ فاصلٍ فوقها) — D-1500 */
  const card = (s: TvTitlePayload["seasons"][number], flat = false) => {
        const inSeason = show.me.watched.filter((k) => k.startsWith(`${s.season_number}:`) && !skip?.has(k)).length;
        /* D-1619 — المبثوثُ بلا فلره المخفيّ */
        const sAired = s.aired - airedSkip(s);
        const done = sAired > 0 && inSeason >= sAired;
        const isOpen = open === s.season_number;
        /* 🆕 D-1620 — **عملٌ كلُّه موسمٌ واحدٌ مقسَّمٌ أجزاءً: الأجزاءُ بلا صفّ الموسم** (أحمد ٢ نوفمبر: «كونان الموسم الكامل ظاهر
           ماتقسم» — «٤أ»): «الموسم 1 · الموسم كامل» فوق أجزائه طبقةٌ زائدة تُقرأ «لم يُقسَّم». الأجزاءُ في بطاقةٍ واحدة مفتوحةٍ دائماً */
        if (solo)
          return (
            <View key={s.season_number} style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, overflow: "hidden", paddingTop: 4 }}>
              <SeasonBody show={show} season={s.season_number} aired={s.aired} first={s.first_episode ?? 1} parts={s.parts} skip={skip} filler={filler} mixed={mixed} watched={watched} onError={onError} onSettled={onSettled} showRatings={showRatings} pending={pending} />
            </View>
          );
        return (
          /* D-1019 — بطاقةُ الموسم سوداءُ كالصفحة (حدُّها وحدَه يفصلها) — كالأوراق وصفوف الأفعال */
          <View key={s.season_number} style={flat ? { borderTopWidth: 1, borderTopColor: tokens.divider } : { borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, overflow: "hidden" }}>
            {/* ⚖️ D-1251 — الخطُّ الأصفرُ أعلى الموسم المكتمل حُذف بكلمة أحمد («الخط الأصفر على كل سيزون ما أبغاه»):
                العدُّ `13/13` وصحُّ «مسح الموسم» الأخضرُ يقولان الاكتمالَ، وخطٌّ ثالثٌ للمعنى نفسِه ضجيج */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 }}>
              {/* 🆕 1.12.7 — حلقاتُ الموسم تُطلب **من لمس الإصبع لا من رفعه** (`season.open` p95 ١٣٢٧ms على آيفون — رحلةُ TMDB كلُّها
                  بعد الرفع): المفتاحُ مفتاحُ `SeasonBody` حرفاً فيجد الطلبَ في الطريق؛ وطيُّ موسمٍ مفتوحٍ لا يطلب شيئاً */}
              <Pressable onPressIn={isOpen ? undefined : () => void qc.prefetchQuery(seasonQuery(show.id, s.season_number, showRatings || inSeason > 0))} onPress={() => setOpen(isOpen ? null : s.season_number)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }}>
                <View style={{ transform: [{ rotate: isOpen ? "0deg" : "-90deg" }] }}>
                  <Icon name="chevron-down" size={16} color={tokens.muted} />
                </View>
                <Text size={15} weight="700">{s.name || t.seasonLabel(s.season_number)}</Text>
                {/* 🆕 D-1029 — **موسمٌ لم يُبثّ منه شيء لا يُكتب «0/0»** (بلاغُ أحمد بلقطة، The Pitt الموسم ٣:
                    «فاضي… المفترض على نفس الخط يظهر تاريخ بدء الموسم وعدد الحلقات»): «٠ من ٠» كسرٌ بلا
                    معنى يُقرأ عطلاً. فمكانَ العدّاد **عددُ حلقاته المعلَن**، ومكانَ «الموسم كامل» (لا شيء
                    يُعلَّم بعد) **تاريخُ بدئه** بصيغة الحلقات نفسِها (`airsOn` + `formatDateShort`) — والحقلان
                    في الردّ أصلاً (`episode_count` · `air_date`) فلا نداءَ جديداً. موسمٌ بلا عددٍ ولا تاريخ
                    يبقى اسمُه وحدَه: لا نخترع ما لم تعلنه TMDB. */}
                {s.aired > 0 && pending ? (
                  <View style={{ width: 30, height: 12, borderRadius: 4, backgroundColor: tokens.surface2 }} />
                ) : s.aired > 0 ? (
                  <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{inSeason}/{sAired}</Text>
                ) : s.episode_count > 0 ? (
                  <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{t.episodesCount(s.episode_count)}</Text>
                ) : null}
              </Pressable>
              {/* 🔴 D-1039 — **موسمٌ أُعلن بلا موعدٍ ولا عدد لا يبقى سطراً أصمّ** (بلاغُ أحمد بلقطةٍ على 1.11.0: «وصل ولم
                  تُعالَج» — The Pitt الموسم ٣): D-1029 أزالت «0/0» وراهنت على أنّ TMDB تعلن عدداً أو تاريخاً؛ لهذا الموسم
                  لا تعلن شيئاً (`episode_count = 0` · `air_date = null`) **فبقي الاسمُ وحدَه وبدا عطلاً**. الآن:
                  ١ · التاريخُ من الموسم، **وإلّا من `next_episode_to_air` إن كانت حلقتُه القادمة في هذا الموسم** (TMDB
                      تملؤها قبل أن تملأ تاريخَ الموسم) — في الردّ أصلاً، لا نداء.
                  ٢ · وإلّا «قريباً» (`comingSoon`، مفتاحٌ قائم) — **السطرُ يقول دائماً لماذا هو فارغ.**
                  ولا نخترع تاريخاً ولا عدداً: «قريباً» حالٌ لا موعد. */}
              {s.aired === 0 ? (
                <Text size={12} muted style={{ paddingVertical: 12, fontVariant: ["tabular-nums"] }}>
                  {(() => {
                    const next = show.next_episode_to_air;
                    const date = s.air_date ?? (next && next.season_number === s.season_number ? next.air_date : null);
                    if (!date) return t.comingSoon;
                    /* تاريخٌ مضى ولم تصل حلقاتُه بعد (TMDB تتأخّر): التاريخُ وحدَه — «يُعرض» لماضٍ كذبة */
                    return date > new Date().toISOString().slice(0, 10) ? t.airsOn(formatDateShort(date, t)) : formatDateShort(date, t);
                  })()}
                </Text>
              ) : null}
              {s.aired > 0 ? (
                <Pressable disabled={pending} onPress={() => whole.mutate({ season: s.season_number, on: !done })} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 12, opacity: pending ? 0.35 : pressed || whole.isPending ? 0.6 : 1 })}>
                  {done ? <Icon name="check-line" size={14} color={tokens.success} /> : null}
                  <Text size={13} weight="600" color={done ? tokens.muted : tokens.accent}>{done ? t.seasonUndo : t.seasonAll}</Text>
                </Pressable>
              ) : null}
            </View>
            {isOpen ? <SeasonBody show={show} season={s.season_number} aired={s.aired} first={s.first_episode ?? 1} parts={s.parts} skip={skip} filler={filler} mixed={mixed} watched={watched} onError={onError} onSettled={onSettled} showRatings={showRatings} pending={pending} /> : null}
          </View>
        );
  };

  return (
    <View style={{ gap: 8 }}>
      {total > 0 ? (
        <View style={{ gap: 6, marginBottom: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {pending ? (
              <View style={{ flex: 1, height: 13 }}><View style={{ width: 150, height: 13, borderRadius: 4, backgroundColor: tokens.surface2 }} /></View>
            ) : (
              <>
                <Text size={13} style={{ flex: 1 }} numberOfLines={1}>{t.watchedOf(doneAll, total)}</Text>
                <Text size={13} weight="700" color={doneAll >= total ? tokens.success : tokens.accent}>{`${pctAll}%`}</Text>
              </>
            )}
          </View>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: tokens.surface2, overflow: "hidden" }}>
            {pending ? null : <View style={{ width: `${pctAll}%`, height: "100%", backgroundColor: doneAll >= total ? tokens.success : tokens.accent }} />}
          </View>
          {/* 🆕 D-1549 — **النجمةُ صارت رقاقةً باسمها في مكان سطر القاعدة** (أحمد ٢٦ أكتوبر على لقطته: «النجمة مهي
              واضحة»): زرٌّ دائريٌّ ٣٠ بلا كلمةٍ بجانب النسبة لا يُعرف ما يفعل. **رقاقةُ العائلة نفسُها** (`Chip` sm ≈ ٢٤)
              باسمٍ يقول فعلَه في الحالتين، ومساحةُ لمسها ٤٤ (`hitSlop`) — نحيفةٌ ولا تُخطئها الإصبع.
              ⚖️ **وسطرُ القاعدة («تأشير حلقة يؤشّر ما قبلها…») صار تلميحاً لمرّةٍ واحدة** («١ أ»): سلوكٌ مفاجئٌ يُقال مرّةً
              ثمّ يصمت — شرحٌ دائمٌ يصير أثاثاً (D-852). يُقرأ المقروءُ من كاش المكتبة بلا نداء (كتلميح البحث، D-1259) */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
            <Chip
              size="sm"
              active={showRatings}
              label={showRatings ? t.epRatingsHide : t.epRatingsShow}
              onPress={() => setShowRatings((v) => !v)}
              hitSlop={10}
              leading={<Icon name={showRatings ? "star-filled" : "star"} size={12} color={showRatings ? tokens.onAccent : tokens.accent} />}
            />
            {/* 🆕 D-1619 — للأعمال التي في قائمة الفلر وحدَها: رقاقةٌ لا تفعل شيئاً تُقرأ عطلاً */}
            {filler?.size ? <Chip size="sm" active={mode === "filler"} label={FILLER_WORDS[locale].hide} onPress={() => pickMode("filler")} hitSlop={10} /> : null}
            {golden?.size ? <Chip size="sm" active={mode === "golden"} label={FILLER_WORDS[locale].golden} onPress={() => pickMode("golden")} hitSlop={10} /> : null}
          </View>
          {cascadeDue ? <OneTimeHint id="episode-cascade" text={t.cascadeHint} style={{ marginTop: 4 }} /> : null}
        </View>
      ) : null}
      {(order === "original" || !split.differs ? show.seasons : split.active).map((s) => card(s))}
      {order === "progress" && split.differs && !split.fold ? split.done.map((s) => card(s)) : null}
      {order === "progress" && split.fold ? (
        /* 🆕 D-1500 — ستّةُ مواسم مكتملة فأكثر: صندوقٌ واحدٌ يُفتح فتظهر صفوفاً قصيرة (الطريقة «٢»)، ولمسةُ صفٍّ تفتح الموسمَ
           بحلقاته و«إلغاء الموسم» داخله — فزرُّ الإلغاء لا يتكرّر على مواسمَ نادراً ما يُعاد إليها */
        <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, overflow: "hidden" }}>
          <Pressable onPress={() => setFoldOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: foldOpen }} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 14 }}>
            <View style={{ transform: [{ rotate: foldOpen ? "0deg" : "-90deg" }] }}>
              <Icon name="chevron-down" size={16} color={tokens.muted} />
            </View>
            <Icon name="check-line" size={16} color={tokens.success} />
            <Text size={15} weight="700">{t.seasonsWatchedFold}</Text>
            <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{split.done.length}</Text>
          </Pressable>
          {foldOpen
            ? split.done.map((s) =>
                open === s.season_number ? (
                  card(s, true)
                ) : (
                  <Pressable
                    key={s.season_number}
                    onPressIn={() => void qc.prefetchQuery(seasonQuery(show.id, s.season_number, true))}
                    onPress={() => setOpen(s.season_number)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: tokens.divider, backgroundColor: pressed ? tokens.surface2 : "transparent" })}
                  >
                    <View style={{ transform: [{ rotate: "-90deg" }] }}>
                      <Icon name="chevron-down" size={14} color={tokens.muted} />
                    </View>
                    <Text size={14} weight="600" numberOfLines={1} style={{ flex: 1 }}>{s.name || t.seasonLabel(s.season_number)}</Text>
                    <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{s.aired}/{s.aired}</Text>
                    <Icon name="check-line" size={14} color={tokens.success} />
                  </Pressable>
                ),
              )
            : null}
        </View>
      ) : null}
      {split.differs ? (
        /* 🆕 D-1500 — «ترتيب المواسم» في آخر القائمة: الرقاقتان (العائلةُ الواحدة `Chip`)، والاختيارُ للأعمال كلِّها ويُحفظ على الجهاز.
           لا يُرسم حين لا يختلف الترتيبُ عن الأصل — رقاقةٌ لا تغيّر شيئاً تُقرأ عطلاً */
        <View style={{ marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: tokens.divider, gap: 8 }}>
          <Text size={12} weight="600" muted style={{ paddingHorizontal: 4 }}>{t.seasonOrderLabel}</Text>
          {/* «ت٥أ» (أحمد ٢٦ نوفمبر): خيارٌ من اثنين = عائلةُ المقسّم لا كبسولتان */}
          <Segmented
            items={[
              { id: "progress", label: t.seasonOrderProgress },
              { id: "original", label: t.seasonOrderOriginal },
            ]}
            value={order}
            onChange={(v) => pickOrder(v as typeof order)}
          />
        </View>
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
  /** D-1141 — حالتي لم تصل: العلامةُ والنجمةُ هيكلٌ لا يُضغط */
  pending: boolean;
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
    mark("season.open", performance.now() - m.t0, { cached: m.cached });
    seasonMark.current = null;
  }, [q.data, q.isPlaceholderData, show.id, season]);
  /**
   * 🔴 D-1015 — **ورقةُ تقييم الحلقة كورقة تقييم العمل** (بلاغُ أحمد بثلاث لقطات على 1.9.3:
   * «تقييم الحلقة ما يشتغل… أبغى انبثاقاً مثل تقييم المسلسل أحدّد التقييم وأكتب تعليقاً»):
   * كانت الورقةُ نجوماً عاريةً تكتب بلمسةٍ واحدة وتُغلق — **ولا أثرَ يُرى**، لأنّ `my_rating`
   * لا يصل إلا حين يُفتح مفتاحُ التقييمات (`?r=1`)، وكاشُ التفاؤل كان يُكتب على مفتاحٍ غير
   * المفتاح النشط. الآن `ReviewSheet` نفسُها (نجوم + تعليق + حارقٌ + «تمّ»)، والكتابةُ تُحدّث
   * المفتاحَ النشط **وتفتح مفتاحَ التقييمات** كي تُرى النجمةُ فوراً.
   */
  const rate = useMutation({
    /* 🆕 D-1601 — `rating: null` يسحب تقييمَ الحلقة («حذف تقييمي» في الورقة — أحمد ٣٠ أكتوبر: «ابغى اقدر ازيل تقييم الحلقة»):
       الخادمُ يقبله منذ D-1011 والورقةُ ترسم الزرَّ منذ D-1033، والذي غاب أنّ الأكورديون لم يمرّر `onRemove`. المشاهدةُ تبقى */
    mutationFn: (v: { episode: number; rating: number | null; review: string | null; spoiler: boolean }) =>
      write<TrackResult>("/api/v1/track/episode-rate", { showTmdbId: show.id, season, episode: v.episode, rating: v.rating, review: v.review, runtime, spoiler: v.spoiler } satisfies EpisodeRateBody),
    onMutate: (v) => {
      /* D-1501 — لم يعد التقييمُ يفتح النجمةَ العلويّة: تقييمي يصل مع كلِّ موسم، وفتحُها كان يكشف أرقامَ IMDb لحلقاتٍ لم تُشاهَد */
      for (const key of [[...qk.season(show.id, season), "r"], [...qk.season(show.id, season), ""]] as const)
        qc.setQueryData<SeasonPayload>(key, (prev) =>
          prev ? { ...prev, episodes: prev.episodes.map((e) => (e.episode_number === v.episode ? { ...e, my_rating: v.rating, my_review: v.review, my_spoiler: v.spoiler } : e)) } : prev,
        );
    },
    onSuccess: onSettled,
    onError,
  });
  const [rating, setRating] = useState<number | null>(null);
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
    onMutate: (n) => patch(upToKeys(n).map((x) => episodeKey(x.season, x.episode)), true),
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

  if (!q.data) {
    return (
      <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
        {Array.from({ length: Math.min(aired || 3, 4) }, (_, i) => (
          <View key={i} style={{ height: 44, borderRadius: radius.control, backgroundColor: tokens.surface2 }} />
        ))}
      </View>
    );
  }
  /* صفُّ الحلقة — للقائمة الواحدة ولقائمة الجزء المفتوح (D-1618) */
  const row = (e: (typeof eps)[number]) => {
    const key = episodeKey(season, e.episode_number);
    const on = watched.has(key);
    const future = !e.air_date || e.air_date > d;
    return (
      <Pressable
        key={e.episode_number}
        disabled={future || pending}
        /* D-988 — التأشيرُ «حتى هنا»؛ D-1149 — والإزالةُ «من هنا» في الموسم */
        onPress={() => (on ? downFrom.mutate(e.episode_number) : upTo.mutate(e.episode_number))}
        onLongPress={() => upTo.mutate(e.episode_number)}
        delayLongPress={400}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, opacity: future ? 0.45 : 1 }}
      >
        {/* D-1021 — دائرةُ التأشير يساراً كالويب، والرقمُ مع الاسم */}
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: pending ? 0 : 1.5, borderColor: on ? tokens.success : tokens.border, backgroundColor: pending ? tokens.surface2 : on ? tokens.success : "transparent", alignItems: "center", justifyContent: "center" }}>
          {on && !pending ? <Icon name="check-line" size={13} color={tokens.onAccent} /> : null}
        </View>
        {/* صورةُ الحلقة — `w300` تكفي مربّعاً ٧٢×٤٠ (D-895: لا نجلب أكبر ممّا نرسم) */}
        <View style={{ width: tabUI ? 128 : 72, height: tabUI ? 72 : 40, borderRadius: tabUI ? 8 : 6, overflow: "hidden", backgroundColor: tokens.surface2 }}>
          {e.still_path ? (
            <Image source={{ uri: backdropUrl(e.still_path, tabUI ? "w500" : "w300") ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={120} recyclingKey={`${season}-${e.episode_number}`} />
          ) : show.backdrop_path ? (
            /* 🆕 D-1255 — حلقةٌ بلا صورة تلبس خلفيّةَ العمل **باهتةً** (طلبُ أحمد: «يظهر صورة الغلاف حقّ العمل»،
               واختار الباهتة): العريضةُ لا الملصق (الخانةُ ١٦:٩)، ونصفُ شفافيّةٍ يقول «بديلٌ لا صورةُ الحلقة» —
               فصفوفٌ متتاليةٌ بالصورة نفسِها لا تُقرأ عطلاً. بلا خلفيّةٍ يبقى المربّعُ الرماديّ. */
            <Image source={{ uri: backdropUrl(show.backdrop_path, tabUI ? "w500" : "w300") ?? undefined }} style={{ width: "100%", height: "100%", opacity: 0.5 }} contentFit="cover" transition={120} recyclingKey={`${season}-bd`} />
          ) : null}
        </View>
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text size={14} weight={on ? "500" : "600"} numberOfLines={1} color={on ? tokens.muted : tokens.fg}>{`${e.episode_number}. ${e.name}`}</Text>
          {e.air_date || filler?.has(key) || mixed?.has(key) ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {e.air_date ? <Text size={11} muted>{formatDateShort(e.air_date, t)}{e.runtime ? ` · ${t.minutesCount(e.runtime)}` : ""}</Text> : null}
              {/* 🆕 D-1619 — وسمُ «فلر» حين يظهر الفلر: يعرف القارئُ ما يتخطّاه قبل أن يُخفيه */}
              {filler?.has(key) ? <Text size={10} weight="700" color={tokens.accent2}>{FILLER_WORDS[locale].tag}</Text> : mixed?.has(key) ? <Text size={10} weight="700" muted>{FILLER_WORDS[locale].mixedTag}</Text> : null}
            </View>
          ) : null}
        </View>
        {(showRatings || on) && typeof e.imdb_rating === "number" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text size={9} weight="800" color="#F5C518">IMDb</Text>
            <Text size={11} weight="700" muted style={{ fontVariant: ["tabular-nums"] }}>{e.imdb_rating.toFixed(1)}</Text>
          </View>
        ) : (showRatings || on) && typeof e.tmdb_rating === "number" ? (
          /* 🆕 D-1554 — بديلُ TMDB لحلقةٍ لا رقمَ لها في IMDb: المكانُ نفسُه وقاعدةُ الظهور نفسُها، **والشعارُ رماديّ**
             (اختيارُ أحمد «٢ ب») — فيبقى IMDb الأبرزَ ولا يُقرأ المقياسان مقياساً واحداً (D-132) */
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text size={9} weight="800" muted>TMDB</Text>
            <Text size={11} weight="700" muted style={{ fontVariant: ["tabular-nums"] }}>{e.tmdb_rating.toFixed(1)}</Text>
          </View>
        ) : null}
        {/* نجمةُ تقييمي — تملأ برقمها حين أقيّم، والضغطُ يفتح منتقيَ ١..١٠ */}
        <Pressable
          disabled={pending}
          onPress={() => setRating(e.episode_number)}
          hitSlop={6}
          accessibilityLabel={t.epRateAria(season, e.episode_number)}
          style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 2, ...(tabUI ? { minWidth: 44, minHeight: 44, justifyContent: "center" as const } : null) }}
        >
          <Icon name={typeof e.my_rating === "number" ? "star-filled" : "star"} size={15} color={typeof e.my_rating === "number" ? tokens.accent : tokens.muted} />
          {typeof e.my_rating === "number" ? <Text size={11} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{e.my_rating}</Text> : null}
        </Pressable>
      </Pressable>
    );
  };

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
      {rating !== null ? (
        <ReviewSheet
          title={t.epRateAria(season, rating)}
          head={{ name: show.name, posterPath: show.poster_path }}
          initial={{
            rating: eps.find((e) => e.episode_number === rating)?.my_rating ?? null,
            review: eps.find((e) => e.episode_number === rating)?.my_review ?? null,
            /* 🆕 D-1503 — رقاقةُ «حرق أحداث» في الورقة نفسِها (`ReviewSheet`) تحفظ رايتَها الآن */
            has_spoiler: !!eps.find((e) => e.episode_number === rating)?.my_spoiler,
          }}
          busy={rate.isPending}
          onClose={() => setRating(null)}
          onSave={(v) => {
            rate.mutate({ episode: rating, rating: v.rating, review: v.review, spoiler: v.has_spoiler });
            setRating(null);
          }}
          onRemove={() => {
            rate.mutate({ episode: rating, rating: null, review: null, spoiler: false });
            setRating(null);
          }}
        />
      ) : null}
    </View>
  );
}

/** 🆕 D-1118 — أوّلُ موسمٍ لم يكتمل، وإلا الأوّل — تقرؤه الشاشةُ لتبدأ جلبَه مع الصفحة لا بعد رسم القائمة */
export function firstOpenSeason(show: TvTitlePayload): number | null {
  const s = show.seasons.find((x) => x.aired > 0 && show.me.watched.filter((k) => k.startsWith(`${x.season_number}:`)).length < x.aired);
  return s?.season_number ?? show.seasons[0]?.season_number ?? null;
}

/** 🆕 D-1118 — استعلامُ الموسم الواحد: القائمةُ والجلبُ المسبق بالمفتاح نفسِه فلا يتكرّر */
export function seasonQuery(showId: number, season: number, ratings = false) {
  return {
    queryKey: [...qk.season(showId, season), ratings ? "r" : ""] as const,
    /* D-1141 — الحلقاتُ عامّة (علاماتُها من كاش العنوان لا من هنا): لا تنتظر الرمز؛ `my_rating` يُملأ بعد الترقية */
    queryFn: () => softGet<SeasonPayload>(`/api/v1/title/tv/${showId}/season/${season}${ratings ? "?r=1" : ""}`),
    staleTime: 60_000,
  };
}

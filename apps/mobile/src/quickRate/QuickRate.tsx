import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { backdropUrl } from "@/core/media";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { qk, write } from "../api";
import { haptic } from "../haptics";
import { navHeight } from "../BottomNav";
import { StarRow } from "../title/StarRow";
import { radius } from "../theme";
import type { EpisodePagePayload, EpisodeRateBody, SeasonPayload, TrackResult, TvTitlePayload } from "../contracts";

/**
 * ====== 🆕 T782 — التقييمُ السريع بعد «شاهدتها» (أحمد ٥ ديسمبر: «٢ أ … التقييم السريع يظهر حتى لو اشرت شفتها من الرئيسية») ======
 *
 * سطرُ نجومٍ أسفل الشاشة يسأل عن الحلقة التي أُشِّرت للتوّ: صورتُها، و«الموسم ٥ · الحلقة ٢ · شاهدتها»، و«كم تعطي «…» من 10؟»،
 * وعشرُ النجوم نفسُها (`StarRow` — لا صفٌّ ثانٍ). لمسةُ نجمةٍ تحفظ فوراً (`track/episode-rate`) ويصير السطرُ «حُفظ ٨ من 10 · اكتب
 * رأيك» ثمّ يذهب. قواعدُ الظهور (مراجعةُ المصمّم):
 * - **خانةٌ واحدة**: تأشيرٌ جديد يحلّ محلَّ السؤال القائم، فلا طابور.
 * - **لا يُسأل عمّا قُيّم** ولا في تأشير «حتى هنا» لحلقاتٍ كثيرة — المنادي يقرّر ذلك قبل `ask`.
 * - **ثلاثُ إغلاقاتٍ متتالية في الجلسة تُسكته** حتى يعود التطبيق من جديد.
 * - **يذهب وحده بعد ثماني ثوانٍ**، أو بـ×.
 * يُركَّب مرّةً فوق المكدّس (`app/_layout`) فيظهر فوق الرئيسيّة وصفحة العمل معاً، ومخزنُه في هذا الملفّ.
 */
export type QuickRateAsk = {
  showId: number;
  showName: string;
  posterPath: string | null;
  season: number;
  episode: number;
  name: string;
  still: string | null;
  runtime: number | null;
  /** «تراجع» عن التأشير — بطاقةُ الرئيسيّة كانت تقوله في إشعارها، فيبقى هنا في السطر نفسِه */
  onUndo?: () => void;
};

const SHOW_MS = 8000;
/** T788 (أحمد بمقطع: «ما يوضح كم نجمه عطيته و يتحرك بسرعه») — النجومُ تبقى بقيمتها خمسَ ثوانٍ بعد الحفظ لا ثلاثاً ونصفاً */
const SAVED_MS = 5000;
const MAX_DISMISS = 3;

let current: (QuickRateAsk & { id: number }) | null = null;
let seq = 0;
let dismissed = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const quickRate = {
  /** يسأل عن حلقةٍ أُشِّرت للتوّ — يسكت بعد ثلاث إغلاقاتٍ متتالية */
  ask(a: QuickRateAsk) {
    if (dismissed >= MAX_DISMISS) return false;
    current = { ...a, id: ++seq };
    emit();
    return true;
  },
  clear() {
    current = null;
    emit();
  },
};

function subscribe(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export function QuickRateHost() {
  const ask = useSyncExternalStore(subscribe, () => current);
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const router = useRouter();
  const [saved, setSaved] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* النجومُ تبقى ظاهرةً بعد الحفظ (T788) فقد يُضغط مرّتين سريعاً: آخرُ ضغطةٍ وحدَها تملك السطرَ والمؤقّت، وردُّ ما قبلها يُعيد الجلبَ فقط */
  const tap = useRef(0);

  /* كلُّ سؤالٍ جديدٍ يبدأ من أوّله: لا «حُفظ» من سابقه، ومؤقّتُه ثماني ثوانٍ */
  useEffect(() => {
    setSaved(null);
    setFailed(false);
    pending.current = null;
    if (timer.current) clearTimeout(timer.current);
    if (!ask) return;
    timer.current = setTimeout(() => quickRate.clear(), SHOW_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [ask]);

  if (!ask) return null;

  const close = () => {
    dismissed += 1;
    quickRate.clear();
  };
  const rate = (n: number | null) => {
    if (n == null) return;
    haptic.success();
    dismissed = 0;
    setFailed(false);
    setSaved(n);
    /* السطرُ يبقى ما دامت الكتابةُ معلّقة — فإن فشلت قالها هو نفسُه، ولا يذهب «حُفظ» ثمّ يُسحب التقييمُ بصمت (مراجعةُ T782) */
    if (timer.current) clearTimeout(timer.current);
    /* التفاؤلُ في كاش الموسم (المفتاحان، بالتقييمات وبدونها) وفي صفحة الحلقة — فنجمةُ الصفحة وسطرُ الحلقة يعرفانه قبل الردّ */
    const keys = [[...qk.season(ask.showId, ask.season), "r"], [...qk.season(ask.showId, ask.season), ""]] as const;
    const epKey = ["episode", ask.showId, ask.season, ask.episode] as const;
    const titleKey = qk.title("tv", ask.showId);
    const seasonRating = (k: (typeof keys)[number]) => qc.getQueryData<SeasonPayload>(k)?.episodes.find((e) => e.episode_number === ask.episode)?.my_rating ?? null;
    const epBefore = qc.getQueryData<EpisodePagePayload>(epKey);
    const prevRating = seasonRating(keys[0]) ?? seasonRating(keys[1]) ?? epBefore?.my_rating ?? null;
    const firstRating = prevRating == null;
    const setRating = (r: number | null) => {
      for (const key of keys)
        qc.setQueryData<SeasonPayload>(key, (prev) => (prev ? { ...prev, episodes: prev.episodes.map((e) => (e.episode_number === ask.episode ? { ...e, my_rating: r } : e)) } : prev));
    };
    setRating(n);
    qc.setQueryData<EpisodePagePayload>(epKey, (p) => (p ? { ...p, my_rating: n, watched: true } : p));
    /* «شارك رأيي حلقة حلقة» يظهر من التقييم الثالث (`me.episodes_rated`) — التقييمُ الأوّلُ للحلقة يزيده هنا أيضاً */
    if (firstRating)
      qc.setQueryData<TvTitlePayload>(titleKey, (p) => (p && p.kind === "tv" ? { ...p, me: { ...p.me, episodes_rated: (p.me.episodes_rated ?? 0) + 1 } } : p));
    const ref = ask.id;
    const mine = ++tap.current;
    const latest = () => current?.id === ref && tap.current === mine;
    const settle = () => {
      void qc.invalidateQueries({ queryKey: qk.season(ask.showId, ask.season) });
      void qc.invalidateQueries({ queryKey: epKey });
      void qc.invalidateQueries({ queryKey: titleKey });
    };
    pending.current = write<TrackResult>("/api/v1/track/episode-rate", { showTmdbId: ask.showId, season: ask.season, episode: ask.episode, rating: n, runtime: ask.runtime } satisfies EpisodeRateBody)
      .then(() => {
        settle();
        if (latest()) {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => quickRate.clear(), SAVED_MS);
        }
        return true;
      })
      .catch(() => {
        /* ضغطةٌ أحدثُ سبقتها: لا رجوعَ يمحو نجمتَها — الجلبُ وحدَه يصحّح ما على الخادم */
        if (tap.current !== mine) {
          settle();
          return false;
        }
        /* الرجوعُ يعكس هذه النجمةَ وحدَها لا لقطةً قديمةً من الموسم، ثمّ يعيد الجلبَ ليصحّحه الخادم */
        setRating(prevRating);
        qc.setQueryData<EpisodePagePayload>(epKey, (p) => (p ? { ...p, my_rating: prevRating } : p));
        settle();
        if (latest()) {
          setSaved(null);
          setFailed(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => quickRate.clear(), SHOW_MS);
        }
        return false;
      });
  };
  /* «اكتب رأيك» ينتظر وصولَ التقييم ثانيتين على الأكثر والسطرُ ظاهرٌ — فالصفحةُ تجلب ما حُفظ؛ وإن فشل بقي السطرُ يقول «تعذّر الحفظ» ولا تُفتح */
  const openPage = () => {
    const go = { id: String(ask.showId), s: String(ask.season), e: String(ask.episode), write: "1" };
    const ref = ask.id;
    const wait = pending.current ?? Promise.resolve(true);
    void Promise.race([wait, new Promise<true>((r) => setTimeout(() => r(true), 2000))]).then((ok) => {
      if (!ok || current?.id !== ref) return;
      quickRate.clear();
      router.push({ pathname: "/episode/[id]/[s]/[e]", params: go });
    });
  };
  const thumb = backdropUrl(ask.still, "w300");

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, bottom: navHeight(insets.bottom) + 8, alignItems: "center" }}>
      <View
        style={{
          width: "100%",
          maxWidth: 480,
          borderRadius: radius.lg,
          backgroundColor: tokens.elevated,
          borderWidth: 1,
          borderColor: tokens.border,
          padding: 12,
          gap: 10,
          shadowColor: "#000",
          shadowOpacity: 0.5,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 10 },
          elevation: 14,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 56, height: 32, borderRadius: 6, overflow: "hidden", backgroundColor: tokens.surface2 }}>
            {thumb ? <Image source={{ uri: thumb }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text size={12} muted numberOfLines={1}>{`${t.seasonEpLine(ask.season, ask.episode)} · ${t.watchedItBtn}`}</Text>
            {saved != null ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Text size={14} weight="800" numberOfLines={1}>{t.quickRateSaved(saved)}</Text>
                <Icon name="check-line" size={13} color={tokens.success} />
              </View>
            ) : (
              <Text size={14} weight="700" numberOfLines={1}>{failed ? t.errSaveShort : t.quickRateAsk(ask.name)}</Text>
            )}
          </View>
          {saved != null ? (
            <Pressable onPress={openPage} hitSlop={10} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
              <Text size={14} weight="700" color={tokens.accent}>{t.epWriteReview}</Text>
            </Pressable>
          ) : ask.onUndo ? (
            <Pressable
              onPress={() => {
                const u = ask.onUndo;
                quickRate.clear();
                u?.();
              }}
              hitSlop={10}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text size={14} weight="700" color={tokens.accent}>{t.undoWatched}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t.quickRateClose} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={16} color={tokens.muted} />
          </Pressable>
        </View>
        {/* T788 (تصميمُ «أ») — **النجومُ تبقى بعد الحفظ** والمختارُ منها مضاء: كانت تختفي فوراً فلا يُرى كم أعطيت. لمسُ نجمةٍ أخرى يغيّره */}
        <StarRow value={saved} onChange={rate} spread size={26} />
      </View>
    </View>
  );
}

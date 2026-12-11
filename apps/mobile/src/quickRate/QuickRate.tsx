import React, { useEffect, useState, useSyncExternalStore } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { navHeight } from "../BottomNav";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "../state";
import { Toast } from "../ui";
import { qk, write } from "../api";
import { haptic } from "../haptics";
import { ReviewSheet } from "../title/TitleCommunity";
import type { EpisodePagePayload, EpisodeRateBody, SeasonPayload, TrackResult, TvTitlePayload } from "../contracts";

/**
 * ====== 🆕 T914 (أحمد ١١ ديسمبر «١٥»: «شريط التقييم الصغير بعد تأشيرة الحلقة يُحذف ويُستبدل ببطاقة التقييم والمراجعة الجديدة») —
 * **بعد «شاهدتها» تصعد ورقةُ التقييم الكبيرة نفسُها** (الشعورُ والشخصيّةُ والوقتُ والمنصّة) بدل سطر النجوم. المخزنُ وقواعدُه كما كانت:
 * خانةٌ واحدة، ولا يُسأل عمّا قُيّم، وثلاثُ إغلاقاتٍ متتاليةٍ بلا تقييمٍ تُسكتها حتى يعود التطبيق. «تراجع» يبقى في رأس الورقة.
 *
 * ====== (الأصل) 🆕 T782 — التقييمُ السريع بعد «شاهدتها» (أحمد ٥ ديسمبر: «٢ أ … التقييم السريع يظهر حتى لو اشرت شفتها من الرئيسية») ======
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
  const { t } = useApp();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  /* فشلُ الحفظ بعد أن ذهبت الورقة يُقال إشعاراً — لا يضيع التقييمُ بصمت (قاعدةُ السطر القديم) */
  useEffect(() => {
    if (!failed) return;
    const h = setTimeout(() => setFailed(false), 4000);
    return () => clearTimeout(h);
  }, [failed]);
  const toast = failed ? <Toast text={t.errSaveShort} tone="error" bottom={navHeight(insets.bottom) + 8} /> : null;
  if (!ask) return toast;

  const close = () => {
    dismissed += 1;
    quickRate.clear();
  };
  const keys = [[...qk.season(ask.showId, ask.season), "r"], [...qk.season(ask.showId, ask.season), ""]] as const;
  const epKey = ["episode", ask.showId, ask.season, ask.episode] as const;
  const titleKey = qk.title("tv", ask.showId);
  const setRating = (r: number | null) => {
    for (const key of keys)
      qc.setQueryData<SeasonPayload>(key, (prev) => (prev ? { ...prev, episodes: prev.episodes.map((e) => (e.episode_number === ask.episode ? { ...e, my_rating: r } : e)) } : prev));
  };
  const settle = () => {
    void qc.invalidateQueries({ queryKey: qk.season(ask.showId, ask.season) });
    void qc.invalidateQueries({ queryKey: epKey });
    void qc.invalidateQueries({ queryKey: titleKey });
  };
  return (
    <>
    <ReviewSheet
      key={ask.id}
      prompt
      title={t.seasonEpLine(ask.season, ask.episode)}
      head={{ name: ask.showName, posterPath: ask.posterPath }}
      initial={{ rating: null, review: null, has_spoiler: false, images: [] }}
      images={{ kind: "tv", id: ask.showId, seasons: [], episode: { s: ask.season, e: ask.episode } }}
      extras={{ kind: "tv", id: ask.showId, ep: { s: ask.season, e: ask.episode }, watch: true }}
      onUndo={
        ask.onUndo
          ? () => {
              const u = ask.onUndo;
              quickRate.clear();
              u?.();
            }
          : undefined
      }
      busy={saving}
      onClose={close}
      onSave={(v) => {
        /* 🔴 مراجعةُ الوكيل — الورقةُ تبقى مفتوحةً تدور حتى يصل الحفظ: فشلٌ بعد إغلاقها كان يُضيع ما كُتب. والنجاحُ يغلقها */
        if (saving) return;
        setSaving(true);
        const before = qc.getQueryData<EpisodePagePayload>(epKey)?.my_rating ?? null;
        const ref = ask.id;
        void write<TrackResult>("/api/v1/track/episode-rate", {
          showTmdbId: ask.showId,
          season: ask.season,
          episode: ask.episode,
          rating: v.rating,
          review: v.review,
          runtime: ask.runtime,
          spoiler: v.has_spoiler,
          ...(v.images ? { images: v.images } : {}),
          ...(v.extras ? { extras: v.extras } : {}),
        } satisfies EpisodeRateBody)
          .then(() => {
            haptic.success();
            dismissed = 0;
            setRating(v.rating);
            qc.setQueryData<EpisodePagePayload>(epKey, (p) => (p ? { ...p, my_rating: v.rating, my_review: v.review, my_spoiler: v.has_spoiler, watched: true } : p));
            /* «شارك رأيي حلقة حلقة» يعدّ التقييمَ الأوّلَ للحلقة وحدَه */
            if (before == null) qc.setQueryData<TvTitlePayload>(titleKey, (p) => (p && p.kind === "tv" ? { ...p, me: { ...p.me, episodes_rated: (p.me.episodes_rated ?? 0) + 1 } } : p));
            settle();
            void qc.invalidateQueries({ queryKey: ["rate-extras", "tv", ask.showId, ask.season, ask.episode] });
            if (current?.id === ref) quickRate.clear();
          })
          .catch(() => setFailed(true))
          .finally(() => setSaving(false));
      }}
    />
    {toast}
    </>
  );
}

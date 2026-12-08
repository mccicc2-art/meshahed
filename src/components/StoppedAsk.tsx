"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { forgetWatchPosition, unfollow, updateUiState } from "@/lib/actions";
import { runOrQueue } from "@/lib/offline";
import { flashError, toast } from "@/lib/toast";
import { getDict, type Locale } from "@/core/i18n";
import { positionMark, positionSourceName } from "@/core/watchPosition";
import type { StopAskTarget } from "@/core/stoppedAsk";

/**
 * ====== 🆕 T839 — «كمّلت …؟» تحت «أكمل المشاهدة» في الويب ======
 *
 * توأمُ `apps/mobile/src/home/StoppedAsk.tsx` بشكله وأجوبته (خالد ٨ ديسمبر): على لون الصفحة بحدٍّ رفيع، وثلاثةُ أزرارٍ من
 * المصنع نفسِه (`Button`). من يُسأل عنه ومتى يحسبه الخادمُ (`pickStopAsk` في الصفحة) — وعددُ الأيّام يصل منه كي لا يختلف
 * رسمُ الخادم عن رسم المتصفّح؛ هنا الرسمُ والأفعالُ الثلاثة، وكلُّها أفعالٌ قائمة:
 * «شاهدته» تأشيرُ الفيلم/الحلقة · «لسا بكمّله» يُحفظ في الحساب · «ما بكمّله» هو «انسَ موضع التوقف» نفسُه.
 */
export function StoppedAsk({
  target,
  runtime,
  followed,
  askKey,
  days,
  locale,
}: {
  target: StopAskTarget;
  /** مدّةُ الحلقة كما تعرفها بطاقتُها — التأشيرُ من هنا يكتب ما يكتبه ✓ البطاقة */
  runtime: number | null;
  /** الفيلم: هل كان في المكتبة قبل السؤال؟ `null`: لا يُعرف (أو حلقة) */
  followed: boolean | null;
  askKey: string;
  days: number;
  locale: Locale;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, start] = useTransition();
  if (hidden) return null;

  const when = days <= 1 ? t.agoYesterday : t.agoDays(days);
  const stop = t.stopAskWhen(positionMark(target.position), when, positionSourceName(target.position.source));
  const isEp = target.kind === "tv" && target.season != null && target.episode != null;
  /* الحلقةُ تقول أيَّ حلقةٍ يُسأل عنها — «شاهدتها» تؤشّرها هي لا المسلسلَ كلَّه. T867: رقمُها في العنوان، والموسمُ أوّلَ السطر */
  const sub = isEp ? `${t.stopAskSeason(target.season!)} · ${stop}` : stop;

  /* الجوابُ يُخفي السؤالَ فوراً؛ فشلُ الكتابة يعيده بسببه — لا جوابَ يُدَّعى ولم يُحفظ */
  const answer = (write: () => Promise<unknown>, after?: () => void) => {
    setHidden(true);
    start(async () => {
      try {
        await write();
        after?.();
        router.refresh();
      } catch (e) {
        setHidden(false);
        flashError(t.errSave + (e as Error).message);
      }
    });
  };
  const mark = (watched: boolean) =>
    isEp
      ? runOrQueue("toggleEpisode", { showTmdbId: target.id, season: target.season!, episode: target.episode!, runtime, watched })
      : runOrQueue("toggleMovieWatched", { movieTmdbId: target.id, runtime: null, watched });
  const done = () =>
    answer(
      () => mark(true),
      () =>
        toast(t.stopAskDoneToast, {
          tone: "success",
          /* الموضعُ لا يُمسح بالتأشير، فـ«تراجع» يعيد البطاقةَ بموضعها كما كانت — والسؤالُ معها (`hidden` يُرفع: المفتاحُ نفسُه يعود).
             وفيلمٌ أدخله التأشيرُ المكتبةَ يخرج منها (D-238: من لم يكن متابعاً قبلها لا يبقى متابعاً بعدها) */
          action: {
            label: t.undoWatched,
            run: () =>
              void mark(false)
                .then(() => (target.kind === "movie" && followed === false ? unfollow({ tmdbId: target.id, mediaType: "movie" }) : undefined))
                .then(() => {
                  setHidden(false);
                  router.refresh();
                })
                .catch((e) => flashError(t.errSave + (e as Error).message)),
          },
        }),
    );
  const keep = () =>
    answer(async () => {
      const r = await updateUiState({ addStopAsk: askKey });
      if (!r.ok) throw new Error("");
    });
  const leave = () => answer(() => forgetWatchPosition(target.kind, target.id, target.season, target.episode));

  return (
    /* `max-w-md`: على الشاشة العريضة ثلاثةُ أزرارٍ بعرض الصفحة كلِّها أشرطةٌ لا أزرار */
    <div className="mt-3 flex max-w-md flex-col gap-3 rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-col gap-1">
        <h3 className="line-clamp-2 text-base font-bold leading-6">{t.stopAskTitle(target.title, isEp ? target.episode : null)}</h3>
        <p className="text-13 text-muted">{sub}</p>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1 min-h-11" onClick={done} disabled={pending}>{isEp ? t.stopAskDoneEp : t.stopAskDone}</Button>
        <Button variant="surface" className="flex-1 min-h-11" onClick={keep} disabled={pending}>{isEp ? t.stopAskKeepEp : t.stopAskKeep}</Button>
        <Button variant="surface" className="flex-1 min-h-11" onClick={leave} disabled={pending}>{isEp ? t.stopAskLeaveEp : t.stopAskLeave}</Button>
      </div>
    </div>
  );
}

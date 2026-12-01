"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getDict, type Locale } from "@/core/i18n";
import { NO_POSTER_FX, POSTER_FX, POSTER_FX_LAYER, type PosterFx, type PosterFxType } from "@/core/posterFx";
import { posterUrl } from "@/core/media";
import { toast } from "@/lib/toast";
import { savePosterFx } from "@/lib/actions";
import { tap } from "@/lib/haptics";
import { Icon } from "./Icon";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { coverBareControl, HEADER_ICON } from "./ui/controls";

/**
 * 🆕 T690 — **زرُّ فلاتر البوسترات في ملفّي** (الويب، نظيرُ ورقة التطبيق `PosterFxSheet`): صفٌّ لكلّ نوع، وكلُّ خيارٍ معاينةٌ
 * بملصقٍ من ملفّه بالطبقة نفسِها. الحفظُ بـ`savePosterFx` (الكاتبُ نفسُه خلف `/api/v1/me/prefs/poster-fx` للتطبيق)، ثمّ تُعاد الصفحةُ بفلترها.
 */
export function PosterFxButton({ locale, initial, samples }: { locale: Locale; initial: PosterFx | null; samples: Record<PosterFxType, string | null> }) {
  const t = getDict(locale);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fx, setFx] = useState<PosterFx>(initial ?? NO_POSTER_FX);
  const [pending, start] = useTransition();

  const pick = (type: PosterFxType, k: PosterFx[PosterFxType]) => {
    if (fx[type] === k) return;
    tap(8);
    const before = fx;
    const next = { ...fx, [type]: k };
    setFx(next);
    start(async () => {
      try {
        await savePosterFx(next);
        router.refresh();
      } catch {
        setFx(before);
        toast(t.errSaveShort, { tone: "error" });
      }
    });
  };

  const rows: { type: PosterFxType; label: string }[] = [
    { type: "movie", label: t.posterFxMovies },
    { type: "tv", label: t.posterFxSeries },
    { type: "anime", label: t.posterFxAnime },
  ];

  return (
    <>
      <button type="button" aria-label={t.posterFxTitle} title={t.posterFxTitle} onClick={() => setOpen(true)} className={coverBareControl}>
        <Icon name="palette" size={HEADER_ICON} strokeWidth={2.5} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} closeLabel={t.closeLabel} labelledBy="pfx-title">
        <SheetHeader id="pfx-title" title={t.posterFxTitle} closeLabel={t.closeLabel} onClose={() => setOpen(false)} />
        <div className={`px-5 pb-6 pt-2 space-y-4 ${pending ? "opacity-80" : ""}`}>
          <p className="text-12 text-muted">{t.posterFxHint}</p>
          {rows.map((r) => {
            const src = samples[r.type] ? posterUrl(samples[r.type], "w185") : null;
            return (
              <div key={r.type}>
                <p className="text-[calc(13px*var(--fs))] font-bold mb-2">{r.label}</p>
                <div role="radiogroup" aria-label={r.label} className="flex gap-2.5 overflow-x-auto pb-1">
                  {POSTER_FX.map((k) => {
                    const on = fx[r.type] === k;
                    return (
                      <button key={k} type="button" role="radio" aria-checked={on} onClick={() => pick(r.type, k)} className="w-[58px] shrink-0 flex flex-col items-center gap-1.5">
                        <span className={`relative block w-full aspect-[2/3] rounded-md overflow-hidden isolate bg-surface-2 border-2 ${on ? "border-accent" : "border-transparent"}`}>
                          {src ? (
                            // eslint-disable-next-line @next/next/no-img-element -- معاينةٌ صغيرةٌ من صورة TMDB نفسِها
                            <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover" />
                          ) : null}
                          {k !== "none" ? <span aria-hidden className="absolute inset-0" style={{ background: POSTER_FX_LAYER[k].color, mixBlendMode: POSTER_FX_LAYER[k].blend }} /> : null}
                        </span>
                        <span className={`text-12 ${on ? "text-accent font-bold" : "text-muted"}`}>{t.posterFxName(k)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

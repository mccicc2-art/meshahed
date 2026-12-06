"use client";

import { useEffect, useState } from "react";
import { getDict, type Locale } from "@/core/i18n";
import { REVIEW_IMAGES_MAX, reviewImageKey, type ReviewImage } from "@/core/reviewImages";
import { reviewImageUrl } from "@/core/reviewImageUrl";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { buttonClass } from "./ui/Button";
import { segmentedItem, segmentedTrackFull } from "./ui/controls";

/** 🆕 T790 — لقطاتُ حلقةٍ من داخلها (`/api/v1/art/tv/{id}?s=`)، لا صورتُها الرسميّةُ وحدَها */
type Ep = { episode: number; stills: string[] };

/**
 * 🆕 T784 — **منتقي صور العمل للرأي في الويب** (أحمد «١ أ» صورُ العمل والحلقات وحدها · «٢ ب» حتى أربع): خلفيّاتُ العمل
 * (`/api/v1/art`) ثمّ صورُ حلقات الموسم المختار (مسارُ الموسم نفسُه). كلُّ صورةٍ تأخذ رقمَها بالترتيب، والـGIF المختارُ يُحسب من الأربع.
 * الورقةُ نفسُها (`Sheet`) والمقسّمُ نفسُه للمواسم — لا شيءَ جديد في الشكل. يُركَّب حين يُفتح فيبدأ من صور الرأي القائمة.
 */
export function ReviewImagePicker({
  open,
  onClose,
  mediaType,
  tmdbId,
  seasons,
  taken,
  onDone,
  locale,
}: {
  open: boolean;
  onClose: () => void;
  mediaType: "tv" | "movie";
  tmdbId: number;
  seasons: number[];
  taken: ReviewImage[];
  onDone: (next: ReviewImage[]) => void;
  locale: Locale;
}) {
  const t = getDict(locale);
  const [picked, setPicked] = useState<ReviewImage[]>(taken);
  const [backdrops, setBackdrops] = useState<string[] | null>(null);
  const [season, setSeason] = useState<number | null>(seasons.length ? seasons[seasons.length - 1] : null);
  /* صورُ الموسم بمفتاحه: تبديلُ الموسم يُظهر الهيكلَ حتى تصل صورُ الجديد — بلا تصفيرٍ داخل التأثير */
  const [epsBy, setEpsBy] = useState<{ s: number; list: Ep[] } | null>(null);
  const eps = epsBy && epsBy.s === season ? epsBy.list : null;
  useEffect(() => {
    if (!open || backdrops) return;
    let live = true;
    void fetch(`/api/v1/art/${mediaType}/${tmdbId}`)
      .then((r) => r.json())
      .then((j) => live && setBackdrops(Array.isArray(j?.data?.backdrops) ? j.data.backdrops : []))
      .catch(() => live && setBackdrops([]));
    return () => {
      live = false;
    };
  }, [open, backdrops, mediaType, tmdbId]);
  useEffect(() => {
    if (!open || mediaType !== "tv" || season == null) return;
    let live = true;
    const s = season;
    void fetch(`/api/v1/art/tv/${tmdbId}?s=${s}`)
      .then((r) => r.json())
      .then((j) => live && setEpsBy({ s, list: Array.isArray(j?.data?.episodes) ? j.data.episodes : [] }))
      .catch(() => live && setEpsBy({ s, list: [] }));
    return () => {
      live = false;
    };
  }, [open, mediaType, tmdbId, season]);

  const order = (p: string) => picked.findIndex((x) => reviewImageKey(x) === reviewImageKey({ k: "tmdb", p }));
  const toggle = (p: string) =>
    setPicked((cur) => {
      const k = reviewImageKey({ k: "tmdb", p });
      if (cur.some((x) => reviewImageKey(x) === k)) return cur.filter((x) => reviewImageKey(x) !== k);
      return cur.length >= REVIEW_IMAGES_MAX ? cur : [...cur, { k: "tmdb", p }];
    });
  const tile = (p: string, label?: string) => {
    const n = order(p);
    const src = reviewImageUrl({ k: "tmdb", p }, "small");
    return (
      <button
        key={p}
        type="button"
        onClick={() => toggle(p)}
        aria-pressed={n >= 0}
        className={`relative overflow-hidden rounded-lg bg-surface-2 aspect-video ${n >= 0 ? "ring-[3px] ring-inset ring-accent" : ""}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : null}
        {label ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1 pt-3 text-start text-[11.5px] font-bold text-white">{label}</span> : null}
        <span className={`absolute top-1.5 end-1.5 grid h-[22px] w-[22px] place-items-center rounded-full text-12 font-extrabold ${n >= 0 ? "bg-accent text-[color:var(--on-accent)]" : "border-[1.5px] border-white/85 bg-black/35"}`}>
          {n >= 0 ? n + 1 : ""}
        </span>
      </button>
    );
  };
  const stills = (eps ?? []).flatMap((e) => e.stills.map((p) => ({ p, episode: e.episode })));
  return (
    <Sheet open={open} onClose={onClose} closeLabel={t.closeLabel} labelledBy="review-images-title">
      <SheetHeader title={t.reviewImagesPick} closeLabel={t.closeLabel} onClose={onClose} id="review-images-title">
        <span className="tabular-nums">{t.reviewImagesCount(picked.length, REVIEW_IMAGES_MAX)}</span>
      </SheetHeader>
      <div className="max-h-[70svh] overflow-y-auto px-5 py-4">
        <p className="mb-2 text-12 font-bold text-muted">{t.reviewImagesTitleSec}</p>
        {backdrops === null ? (
          <div className="h-24 rounded-lg bg-surface-2" />
        ) : backdrops.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{backdrops.map((p) => tile(p))}</div>
        ) : (
          <p className="text-13 text-muted">{t.reviewImagesEmpty}</p>
        )}
        {mediaType === "tv" && seasons.length ? (
          <>
            <p className="mb-2 mt-5 text-12 font-bold text-muted">{t.reviewImagesEpisodes}</p>
            {seasons.length > 1 ? (
              <div className={`${segmentedTrackFull} mb-3 overflow-x-auto`}>
                {seasons.map((s) => (
                  <button key={s} type="button" onClick={() => setSeason(s)} className={segmentedItem(season === s)}>
                    {t.seasonLabel(s)}
                  </button>
                ))}
              </div>
            ) : null}
            {eps === null ? (
              <div className="h-24 rounded-lg bg-surface-2" />
            ) : (
              stills.length ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{stills.map((x) => tile(x.p, t.episodeNum(x.episode)))}</div>
              ) : (
                <p className="text-13 text-muted">{t.reviewImagesSeasonEmpty}</p>
              )
            )}
          </>
        ) : null}
      </div>
      <div className="border-t border-[color:var(--divider)] px-5 py-3">
        <button
          type="button"
          onClick={() => {
            onDone(picked);
            onClose();
          }}
          className={buttonClass({ variant: picked.length ? "primary" : "surface", full: true })}
        >
          {picked.length ? t.reviewImagesAdd(picked.length) : t.closeLabel}
        </button>
      </div>
    </Sheet>
  );
}

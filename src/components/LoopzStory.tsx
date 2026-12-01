"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { getDict, type Locale } from "@/core/i18n";
import { backdropUrl, posterUrl } from "@/core/media";
import { timeAgoShort } from "@/core/when";
import { newsTone, type LoopzStory } from "@/core/contracts/loopzAccount";
import { Icon } from "./Icon";
import { VerifiedBadge, badgeLabelsOf } from "./AccountIdentity";

/**
 * 🆕 T690 — **شريطُ «الأحدث» وشاشةُ القصّة في الويب** (نظيرُ `LoopzStory.tsx` في التطبيق): حلقاتٌ بلون نوع الخبر، والمقروءةُ
 * رماديّة (تُحفظ في المتصفّح)؛ القصّةُ ملءُ الشاشة بأشرطة تقدّمٍ وستِّ ثوانٍ للإطار، والنقرُ على طرف القراءة الأخير يتقدّم،
 * و←/→ و«Esc» من لوحة المفاتيح. الخبرُ الكبيرُ ثلاثُ شرائح.
 */
const FRAME_MS = 6000;
const SEEN_KEY = "loopz.storySeen";
const TONE: Record<string, string> = { success: "var(--success)", error: "var(--error)", warn: "color-mix(in srgb, #F97316 72%, var(--foreground))", info: "color-mix(in srgb, #3b82f6 72%, var(--foreground))", violet: "color-mix(in srgb, #A78BFA 65%, var(--foreground))", muted: "var(--muted)", accent: "var(--accent)" };

/* المقروءُ في المتصفّح — مخزنٌ خارجيٌّ يُقرأ بـ`useSyncExternalStore` (الخادمُ يرسم الحلقاتِ كلَّها ملوّنة) */
const seenListeners = new Set<() => void>();
function seenRaw(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}
function parseSeen(raw: string): string[] {
  try {
    const a = JSON.parse(raw) as unknown;
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function subscribeSeen(l: () => void) {
  seenListeners.add(l);
  return () => void seenListeners.delete(l);
}

export function LoopzStories({ stories, locale }: { stories: LoopzStory[]; locale: Locale }) {
  const t = getDict(locale);
  const raw = useSyncExternalStore(subscribeSeen, seenRaw, () => "[]");
  const seen = useMemo(() => parseSeen(raw), [raw]);
  const [open, setOpen] = useState<number | null>(null);
  const markSeen = useCallback((k: string) => {
    const s = parseSeen(seenRaw());
    if (s.includes(k)) return;
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...s, k].slice(-120)));
    } catch {
      /* تصفّحٌ خاصّ — الحلقةُ تبقى ملوّنة */
    }
    for (const l of seenListeners) l();
  }, []);
  if (!stories.length) return null;
  return (
    <section className="space-y-2.5">
      <h2 className="flex items-baseline gap-2 px-4">
        <span className="text-[calc(16px*var(--fs))] font-extrabold">{t.loopzLatest}</span>
        <span className="text-12 text-muted">{t.loopzLatestSub}</span>
      </h2>
      <div className="flex gap-3.5 overflow-x-auto px-4 pb-1">
        {stories.map((s, i) => {
          const read = seen.includes(s.key);
          return (
            <button key={s.key} type="button" onClick={() => setOpen(i)} aria-label={t.loopzStoryA11y(s.title)} className="shrink-0 w-[72px] flex flex-col items-center gap-1.5">
              <span className="size-[72px] rounded-full grid place-items-center border-[2.5px]" style={{ borderColor: read ? "var(--border)" : TONE[newsTone(s.type)] }}>
                <span className="size-[64px] rounded-full overflow-hidden bg-surface-2 block">
                  {s.poster_path ? (
                    // eslint-disable-next-line @next/next/no-img-element -- صورةٌ دائريّةٌ صغيرةٌ من TMDB
                    <img src={posterUrl(s.poster_path, "w185") ?? ""} alt="" className="w-full h-full object-cover" />
                  ) : null}
                </span>
              </span>
              <span className={`text-12 truncate max-w-full ${read ? "text-muted" : "font-bold"}`}>{t.newsChip(s.type)}</span>
            </button>
          );
        })}
      </div>
      {open !== null ? <StoryViewer stories={stories} start={open} locale={locale} onClose={() => setOpen(null)} onSeen={markSeen} /> : null}
    </section>
  );
}

function StoryViewer({ stories, start, locale, onClose, onSeen }: { stories: LoopzStory[]; start: number; locale: Locale; onClose: () => void; onSeen: (k: string) => void }) {
  const t = getDict(locale);
  const frames = useMemo(() => stories.flatMap((s, i) => (s.slides?.length ? s.slides.map((sl, j) => ({ story: i, slide: j, h: sl.h, k: sl.k as string | null })) : [{ story: i, slide: 0, h: s.h, k: s.k }])), [stories]);
  const [at, setAt] = useState(() => Math.max(0, frames.findIndex((f) => f.story === start)));
  const [paused, setPaused] = useState(false);
  const [p, setP] = useState(0);
  const pRef = useRef(0);
  const f = frames[at] ?? frames[0];
  const s = stories[f.story];
  const segs = frames.filter((x) => x.story === f.story);
  const rtl = locale !== "en";
  const atRef = useRef(at);
  useEffect(() => {
    atRef.current = at;
  }, [at]);
  const go = useCallback(
    (d: 1 | -1) => {
      pRef.current = 0;
      setP(0);
      /* الإغلاقُ خارجَ محدِّث الحالة (مراجعةُ آيفون: كان يحدّث الأبَ أثناء الرسم) */
      if (atRef.current + d >= frames.length) onClose();
      else setAt(Math.max(0, atRef.current + d));
    },
    [frames.length, onClose],
  );
  const last = useRef(0);

  useEffect(() => {
    onSeen(s.key);
    last.current = performance.now();
  }, [at, s.key, onSeen]);
  useEffect(() => {
    if (paused) return;
    let raf = 0;
    const tick = (now: number) => {
      const dt = now - last.current;
      last.current = now;
      pRef.current += dt / FRAME_MS;
      if (pRef.current >= 1) {
        pRef.current = 0;
        go(1);
      } else setP(pRef.current);
      raf = requestAnimationFrame(tick);
    };
    last.current = performance.now();
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, at, go]);
  /* الحوارُ يأخذ التركيز ويقفل تمريرَ الصفحة خلفه، ويعيدهما حين يُغلق */
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") go(rtl ? 1 : -1);
      else if (e.key === "ArrowRight") go(rtl ? -1 : 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, onClose, rtl]);

  const img = s.backdrop_path ? backdropUrl(s.backdrop_path, "w1280") : posterUrl(s.poster_path, "w780");
  const titleHref = `/${s.media_type === "tv" ? "show" : "movie"}/${s.tmdb_id}`;
  return (
    <div role="dialog" aria-modal="true" aria-label={t.loopzStoryA11y(s.title)} className="fixed inset-0 z-[80] bg-black text-white" data-ink="dark">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element -- خلفيّةُ القصّة ملءَ الشاشة
        <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" />
      ) : null}
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,.05) 50%, rgba(0,0,0,.78) 78%, rgba(0,0,0,.96) 100%)" }} />
      <button
        type="button"
        aria-label={t.loopzStoryA11y(s.title)}
        className="absolute inset-0 cursor-pointer"
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const back = rtl ? x > 0.75 : x < 0.25;
          go(back ? -1 : 1);
        }}
      />
      <div className="relative mx-auto max-w-[520px] h-full flex flex-col pointer-events-none">
        <div className="pt-[calc(var(--safe-top)+8px)] px-3">
          <div className="flex gap-1">
            {segs.map((x, i) => (
              <span key={i} className="flex-1 h-[3px] rounded-full bg-white/35 overflow-hidden">
                <span className="block h-full bg-white" style={{ width: x.slide < f.slide ? "100%" : x.slide === f.slide ? `${Math.round(p * 100)}%` : "0%" }} />
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- شعارُ لوبز */}
            <img src="/loopz-mark.png" alt="" className="size-[34px] rounded-full bg-black" />
            <span dir="ltr" className="text-14 font-extrabold">Loopz</span>
            <VerifiedBadge t={badgeLabelsOf(t)} />
            <span className="text-12 text-white/75">{timeAgoShort(s.published_at, t)}</span>
            <button ref={closeBtn} type="button" onClick={onClose} aria-label={t.closeLabel} className="ms-auto size-9 grid place-items-center pointer-events-auto">
              <Icon name="close" size={22} />
            </button>
          </div>
        </div>
        <div className="mt-auto px-5 pb-[calc(var(--safe-bottom)+16px)]">
          <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-12 font-bold bg-black/45" style={{ color: TONE[newsTone(s.type)], borderColor: "currentColor" }}>
            <span className="size-1.5 rounded-full bg-current" />
            {t.newsChip(s.type)}
          </span>
          <p className="mt-2.5 text-[calc(26px*var(--fs))] leading-[36px] font-extrabold">{f.h}</p>
          {f.k ? <p className="mt-2 text-15 leading-[23px] text-white/90">{f.k}</p> : null}
          {s.source ? <p className="mt-2.5 text-12 text-white/65">{t.newsPerSource(s.source)}</p> : null}
          <div className="mt-4 flex items-center gap-2.5 pointer-events-auto">
            <Link href={titleHref} prefetch={false} className="flex-1 h-[52px] rounded-2xl bg-accent text-[color:var(--on-accent)] grid place-items-center text-[calc(16px*var(--fs))] font-extrabold">
              {s.media_type === "tv" ? t.loopzOpenSeries : t.loopzOpenMovie}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

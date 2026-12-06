"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { rateEpisode } from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import { tap } from "@/lib/haptics";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { Alert } from "./ui/Alert";
import { buttonClass } from "./ui/Button";
import { Icon } from "./Icon";

export interface EpisodeTarget {
  season: number;
  episode: number;
  name: string;
  runtime: number | null;
  rating: number | null;
  review: string | null;
  /** 🆕 D-1503 — رايةُ الحرق الحاليّة */
  spoiler?: boolean;
}

/**
 * ورقة تقييم حلقة (D-139).
 *
 * **نجوم `RatingBox` نفسها بنفس المقاس والسلوك** — لا عائلة تقييمٍ ثانية
 * (قاعدة ٣ في `00`). والفرق أنها في ورقةٍ لا في صندوقٍ داخل الصفحة:
 * صندوقٌ لكل حلقة يعني اثني عشر صندوقاً في الموسم الواحد، والصفّ يجب أن
 * يبقى صفّاً.
 *
 * **وحقل الرأي هنا ثلاثة أسطر لا خمسة عمداً:** رأيٌ في حلقةٍ واحدة سطران
 * غالباً، وحقلٌ طويل يوحي بأن المطلوب مقال فيُحجم من لا يريد كتابته.
 */
export function EpisodeRateSheet({
  showTmdbId,
  target,
  locale,
  onClose,
  onSaved,
}: {
  showTmdbId: number;
  /** `null` = الورقة مغلقة */
  target: EpisodeTarget | null;
  locale: Locale;
  onClose: () => void;
  /** يُبلَّغ بالنتيجة كي يحدّث الصفّ تفاؤلياً — و`null` تعني «سُحب التقييم» */
  onSaved: (season: number, episode: number, rating: number | null, review: string | null, spoiler?: boolean) => void;
}) {
  const t = getDict(locale);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [review, setReview] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  /* 🆕 T812 — بعد الحفظ تبقى الورقةُ مفتوحةً بسطر «تم الحفظ» وزرّ «مشاركة» (أحمد ٦ ديسمبر «٢ج»: في لوحة التقييم بعد الحفظ وفي صفحة
     الحلقة) — والويبُ يقيّم الحلقةَ في هذه الورقة، فهي صفحتُها هنا؛ وتُفتح لحلقةٍ مقيّمة فيظهر الزرُّ نفسُه بجوار «احذف التقييم» */
  const [done, setDone] = useState(false);
  const [opens, setOpens] = useState(0);
  const [sharing, setSharing] = useState(false);
  /* الصورةُ المرسومة تُحفظ: سفاري لا يقبل `navigator.share` بعد انتظارٍ طويلٍ للخادم (نافذةُ تفاعل المستخدم قصيرة) — فتُجلب الصورةُ
     حين يظهر «تم الحفظ»، ومن رُفضت مشاركتُه لهذا السبب تنجح لمستُه التالية فوراً من المحفوظ (مراجعةُ الوكيل) */
  const blobRef = useRef<{ key: string; blob: Promise<Blob> } | null>(null);

  /* الورقة تُعاد تهيئتها كلّما تغيّرت الحلقة — بلا `useEffect`: مقارنةُ
     مفتاحٍ أثناء الرسم هي النمط الذي توصي به React لحالةٍ مشتقّة من
     الخصائص، و`useEffect` هنا يرسم إطاراً بقيم الحلقة السابقة أولاً */
  const key = target ? `${target.season}-${target.episode}` : "";
  const [seen, setSeen] = useState(key);
  if (key !== seen) {
    setSeen(key);
    setRating(target?.rating ?? 0);
    setReview(target?.review ?? "");
    setSpoiler(!!target?.spoiler);
    setError(null);
    setDone(false);
    /* الصورةُ المحفوظة لهذه الفتحة وحدها (رقمُها في مفتاح الصورة): تقييمٌ تغيّر من جهازٍ آخر لا تُشارَك صورتُه القديمة */
    setOpens((n) => n + 1);
  }

  const shown = hover || rating;

  function save() {
    if (!target) return;
    if (rating < 1) {
      setError(t.ratePickFirst);
      return;
    }
    tap(10);
    setError(null);
    const body = review.trim();
    start(async () => {
      try {
        await rateEpisode({
          showTmdbId,
          season: target.season,
          episode: target.episode,
          rating,
          review: body || null,
          runtime: target.runtime,
          spoiler: !!body && spoiler,
        });
        onSaved(target.season, target.episode, rating, body || null, !!body && spoiler);
        /* تقييمٌ جديد ⇐ صورةٌ جديدة: المحفوظةُ رُسمت من القديم */
        blobRef.current = null;
        setDone(true);
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  function remove() {
    if (!target) return;
    tap(10);
    setError(null);
    start(async () => {
      try {
        await rateEpisode({
          showTmdbId,
          season: target.season,
          episode: target.episode,
          rating: null,
        });
        onSaved(target.season, target.episode, null, null);
        onClose();
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  const cardKey = target ? `${opens}:${showTmdbId}:${target.season}:${target.episode}` : "";
  function cardBlob(): Promise<Blob> {
    if (blobRef.current?.key === cardKey) return blobRef.current.blob;
    const blob = fetch(`/api/v1/me/episode-review-card/image?id=${showTmdbId}&s=${target!.season}&e=${target!.episode}`, { cache: "no-store" }).then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.blob();
    });
    blobRef.current = { key: cardKey, blob };
    /* صورةٌ فشلت لا تُحفظ: اللمسةُ التالية تجرّب من جديد */
    blob.catch(() => {
      if (blobRef.current?.blob === blob) blobRef.current = null;
    });
    return blob;
  }
  /* الرسمُ يبدأ قبل اللمسة فيكون جاهزاً عندها: حين يظهر «تم الحفظ»، وحين تُفتح الورقةُ لحلقةٍ مقيّمة (رابطُ «مشاركة» بجوار «احذف») —
     وإلّا فاللمسةُ الأولى في سفاري تُرفض صامتةً بعد انتظار الخادم */
  const rated = target?.rating != null;
  useEffect(() => {
    if (cardKey && (done || rated)) void cardBlob().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- يُطلق عند ظهور «تم الحفظ» أو فتح حلقةٍ مقيّمة؛ `cardBlob` يقرأ الحلقةَ الحاليّة
  }, [done, cardKey, rated]);

  /* البطاقةُ تُرسم على الخادم من تقييمي المحفوظ — وصفةُ مشاركة سجلّ المشاهدة: ورقةُ المشاركة إن وُجدت، وإلّا تنزيلُ الصورة */
  async function share() {
    if (!target || sharing) return;
    tap(10);
    setSharing(true);
    setError(null);
    try {
      const blob = await cardBlob();
      const file = new File([blob], "loopz-episode.png", { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void> };
      if (nav.share && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], title: "Loopz" });
      else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "loopz-episode.png";
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      /* إلغاءُ ورقة المشاركة ليس خطأً، ورفضُ سفاري بعد الانتظار ليس عطلاً — الصورةُ محفوظةٌ واللمسةُ التالية تشارك */
      const name = (e as Error)?.name;
      if (name !== "AbortError" && name !== "NotAllowedError") setError(t.shareFailed);
    } finally {
      setSharing(false);
    }
  }

  return (
    <Sheet open={!!target} onClose={onClose} closeLabel={t.closeLabel} labelledBy="ep-rate-title">
      {target && (
        <>
          <SheetHeader title={t.epRateTitle} closeLabel={t.closeLabel} onClose={onClose} id="ep-rate-title">
            <span className="truncate">
              {t.epLabel(target.season, target.episode)} · {target.name}
            </span>
          </SheetHeader>

          {done ? (
            <div className="px-5 pb-5 pt-3 space-y-3">
              <p role="status" className="flex items-center gap-2 text-14 font-bold">
                <Icon name="check" size={18} className="text-success shrink-0" />
                {t.savedToast}
              </p>
              {error && <Alert>{error}</Alert>}
              <div className="flex items-center gap-3">
                {/* زرُّ «حفظ» يختفي تحت التركيز — فينتقل التركيزُ إلى «مشاركة» ولا يخرج من الورقة */}
                <button type="button" onClick={share} disabled={sharing} autoFocus className={buttonClass()}>
                  <Icon name="share" size={16} />
                  {t.shareLinkLabel}
                </button>
                <button type="button" onClick={onClose} className="text-12 text-muted hover:text-foreground transition">
                  {t.closeLabel}
                </button>
              </div>
            </div>
          ) : (
          <div className="px-5 pb-5 pt-3 space-y-3">
            {/* «التقييم يعني المشاهدة» يُقال للمستخدم لا يُترك ليُكتشف:
                من يقيّم حلقةً لم يؤشّرها سيجدها مؤشَّرة، ومفاجأةٌ صغيرة
                في سجلٍّ يثق به أسوأ من سطرٍ يشرح */}
            <p className="text-xs text-muted leading-relaxed">{t.epRateHint}</p>

            <div className="flex items-center gap-0.5 flex-wrap" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHover(n)}
                  onFocus={() => setHover(n)}
                  onClick={() => setRating(n)}
                  aria-label={t.rateStars(n)}
                  aria-pressed={rating === n}
                  className={`text-22 leading-none px-0.5 py-1 transition ${
                    n <= shown ? "text-accent scale-110" : "text-muted/40 hover:text-muted"
                  }`}
                >
                  ★
                </button>
              ))}
              {rating > 0 && (
                <span className="text-12 text-muted ms-2 tabular-nums">
                  {t.rateOutOf(rating)}
                </span>
              )}
            </div>

            <textarea
              value={review}
              onChange={(e) => setReview(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder={t.epReviewPlaceholder}
              className="w-full bg-surface-2 border border-border rounded-xl px-3.5 py-2.5 text-14 leading-relaxed outline-none focus:border-accent/60 transition resize-none"
            />

            {/* 🆕 D-1503 — **رقاقةُ الحرق نفسُها في `RatingBox`** (لا مفتاحٌ ثانٍ): مفعّلةً يُغطّى رأيُك في الأنشطة عمّن لم يشاهد الحلقة،
                ومن شاهدها يقرؤه */}
            <button
              type="button"
              onClick={() => setSpoiler((v) => !v)}
              aria-pressed={spoiler}
              className={
                spoiler
                  ? "inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent/10 px-3 py-1.5 text-12 font-bold text-accent transition"
                  : "inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-12 text-muted transition hover:text-foreground"
              }
            >
              <Icon name={spoiler ? "eye-off" : "eye"} size={14} className="shrink-0" />
              <span>{t.spoilerMark}</span>
            </button>

            {error && <Alert>{error}</Alert>}

            <div className="flex items-center gap-3">
              <button onClick={save} disabled={pending} className={buttonClass()}>
                {pending ? t.saving : t.saveChanges}
              </button>
              {target.rating !== null && (
                <button
                  type="button"
                  onClick={remove}
                  disabled={pending}
                  className="text-12 text-muted hover:text-foreground transition"
                >
                  {t.epRateRemove}
                </button>
              )}
              {target.rating !== null && (
                <button
                  type="button"
                  onClick={share}
                  disabled={pending || sharing}
                  className="ms-auto inline-flex items-center gap-1.5 text-12 font-bold text-accent transition"
                >
                  <Icon name="share" size={14} />
                  {t.shareLinkLabel}
                </button>
              )}
            </div>
          </div>
          )}
        </>
      )}
    </Sheet>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rateEpisode, saveRating } from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import type { ReviewImage } from "@/core/reviewImages";
import { tap } from "@/lib/haptics";
import { toast, flashError } from "@/lib/toast";
import { Icon } from "@/components/Icon";
import { Dropdown, DropdownRow } from "@/components/ui/Dropdown";
import { Sheet, SheetHeader } from "@/components/ui/Sheet";
import { buttonClass } from "@/components/ui/Button";
import { RatingBox } from "@/components/RatingBox";
import { EpisodeRateSheet } from "@/components/EpisodeRateSheet";

/**
 * 🆕 T830 — **«⋯» على مراجعتي: تعديلٌ وحذف** (أحمد ٧ ديسمبر «١أ ٢أ ٣أ نفذ» — في التطبيق وهنا).
 *
 * كان «⋯» يُخفى عن صاحب الرأي لأنّ فيه البلاغَ وحدَه (`ReportButton`)، فلا يُعدَّل الرأيُ إلّا من صفحة العمل. هنا لصاحبه:
 * - **التعديل** بمؤلّف الرأي نفسِه — `RatingBox` لمراجعة العمل و`EpisodeRateSheet` لمراجعة الحلقة — لا مؤلّفٌ ثالث.
 * - **الحذف يمحو النصَّ والصورَ ويُبقي الدرجة** («١أ»): الدرجةُ تدخل المتوسّطَ والإحصاء، ومن حذف كلامَه لم يتراجع عن رقمه.
 *   **وبعد تأكيد** («٢أ»): النصُّ لا يُستردّ — موضعُ التأكيد الصحيح (خلافاً لـD-047) لأنّ الفعلَ لا يُتراجع عنه بضغطة.
 *   مراجعةُ العمل تبقى صفحتُها درجةً بلا نصّ؛ ومراجعةُ الحلقة لا صفحةَ لها بلا نصّ (`episode_review_of` يشترطه) فنعود إلى المسلسل.
 */
export function OwnReviewMenu({
  locale,
  tmdbId,
  mediaType,
  title,
  posterPath,
  rating,
  review,
  hasSpoiler,
  images,
  episode,
}: {
  locale: Locale;
  tmdbId: number;
  mediaType: "tv" | "movie";
  /** اسمُ العمل كما يُكتب مع التقييم (`saveRating`) */
  title: string;
  posterPath: string | null;
  rating: number;
  review: string | null;
  hasSpoiler: boolean;
  images: ReviewImage[];
  /** مراجعةُ حلقة: رقمُها واسمُها */
  episode?: { season: number; episode: number; name: string } | null;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState(false);
  const [ask, setAsk] = useState(false);
  const [pending, start] = useTransition();
  const hasBody = !!review?.trim() || images.length > 0;
  const formId = `own-review-${mediaType}-${tmdbId}`;

  function remove() {
    setAsk(false);
    tap(10);
    start(async () => {
      try {
        if (episode) {
          await rateEpisode({ showTmdbId: tmdbId, season: episode.season, episode: episode.episode, rating, review: null, spoiler: false, images: [] });
          toast(t.reviewDeleted, { tone: "success" });
          router.replace(`/show/${tmdbId}`);
        } else {
          await saveRating({ tmdbId, mediaType, rating, review: "", title, posterPath, hasSpoiler: false, images: [] });
          toast(t.reviewDeleted, { tone: "success" });
          router.refresh();
        }
      } catch (e) {
        flashError((e as Error).message);
      }
    });
  }

  return (
    <>
      <span className="shrink-0 relative">
        <button
          type="button"
          onClick={() => {
            tap(6);
            setMenu((v) => !v);
          }}
          aria-expanded={menu}
          aria-label={t.moreMenuTitle}
          className="w-8 h-8 -my-1 rounded-full grid place-items-center text-muted hover:text-foreground transition"
        >
          <Icon name="dots" size={16} />
        </button>
        <Dropdown open={menu} onClose={() => setMenu(false)} align="end" caret>
          <DropdownRow
            icon="edit"
            label={t.reviewMenuEdit}
            disabled={pending}
            onClick={() => {
              setMenu(false);
              setEdit(true);
            }}
          />
          {/* لا «حذف» لدرجةٍ بلا نصٍّ ولا صور: لا شيءَ يُحذف، وحذفُ الدرجة نفسِها من مؤلّف الرأي */}
          {hasBody ? (
            <DropdownRow
              icon="trash"
              tone="danger"
              label={t.reviewMenuDelete}
              disabled={pending}
              onClick={() => {
                setMenu(false);
                setAsk(true);
              }}
            />
          ) : null}
        </Dropdown>
      </span>

      {/* التأكيدُ بورقة البلاغ نفسِها (`ReportButton`): وسطيّةٌ بسطرين وزرّين */}
      <Sheet open={ask} onClose={() => setAsk(false)} closeLabel={t.closeLabel} variant="center" labelledBy={`${formId}-ask`} className="p-5">
        <>
          <p id={`${formId}-ask`} className="font-bold text-15 mb-1.5">
            {t.reviewDeleteAsk}
          </p>
          <p className="text-xs text-muted leading-relaxed">{t.reviewDeleteBody}</p>
          <div className="flex items-center gap-2.5 mt-4">
            <button type="button" onClick={() => setAsk(false)} className={buttonClass({ variant: "ghost", size: "md" })}>
              {t.cancelLabel}
            </button>
            <button type="button" onClick={remove} disabled={pending} className={buttonClass({ variant: "danger", size: "md", className: "flex-1" })}>
              {t.reviewDeleteConfirm}
            </button>
          </div>
        </>
      </Sheet>

      {episode ? (
        <EpisodeRateSheet
          showTmdbId={tmdbId}
          target={edit ? { season: episode.season, episode: episode.episode, name: episode.name, runtime: null, rating, review, spoiler: hasSpoiler } : null}
          locale={locale}
          onClose={() => setEdit(false)}
          onSaved={(_s, _e, r, text) => {
            /* سحبُ الدرجة أو إفراغُ النصّ من الورقة يُسقط مراجعةَ الحلقة — ولا صفحةَ لها بعده (`episode_review_of` يشترط النصّ)،
               إلّا إن بقيت صورُها: الورقةُ لا تلمسها */
            if (r == null || (!text?.trim() && !images.length)) return router.replace(`/show/${tmdbId}`);
            router.refresh();
          }}
        />
      ) : (
        <Sheet open={edit} onClose={() => setEdit(false)} closeLabel={t.closeLabel} labelledBy={formId}>
          {edit ? (
            <>
              <SheetHeader title={title} closeLabel={t.closeLabel} onClose={() => setEdit(false)} id={formId} />
              <div className="px-5 py-4">
                <RatingBox
                  variant="review"
                  tmdbId={tmdbId}
                  mediaType={mediaType}
                  title={title}
                  posterPath={posterPath}
                  locale={locale}
                  initialRating={rating}
                  initialReview={review}
                  initialHasSpoiler={hasSpoiler}
                  images={{ initial: images, seasons: [] }}
                  onSaved={() => {
                    setEdit(false);
                    router.refresh();
                  }}
                  /* «حذف تقييمي» من الصندوق يُسقط المراجعةَ كلَّها — ولا صفحةَ لها بعده */
                  onRemoved={() => router.replace(`/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`)}
                />
              </div>
            </>
          ) : null}
        </Sheet>
      )}
    </>
  );
}

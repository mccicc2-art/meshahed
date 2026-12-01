import { savePosterFx } from "@/lib/actions";
import { bodyRoute } from "@/lib/v1body";
import type { PosterFx } from "@/core/posterFx";

/**
 * 🆕 T690 — `POST /api/v1/me/prefs/poster-fx` — فلاترُ ملصقات ملفّي لكلّ نوع (`core/posterFx`). غلافٌ رقيقٌ فوق `savePosterFx`:
 * المجهولُ يصير «بلا فلتر»، ويعود المحفوظُ كما كُتب (أو `null` حين لا فلتر). وسمُ الملفّ يُبطَل فيرى الزائرُ الجديد.
 */
export const POST = bodyRoute<Partial<PosterFx>, { poster_fx: PosterFx | null }>(
  async (b) => ({ poster_fx: await savePosterFx(b) }),
  () => ["user:me:profile"],
);

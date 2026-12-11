import type { NextRequest } from "next/server";
import { getPerson, getPersonWorks, isTvProgram } from "@/lib/tmdb";
import { roleLine, roleTier, sortWorks } from "@/core/personWorks";
import { rememberAkaLater } from "@/lib/personAliases";
import { isFollowingArtist, getUserId } from "@/lib/data";
import { displayPersonName } from "@/lib/wikidata";
import { getT } from "@/lib/locale";
import { titleOf, yearOf } from "@/core/media";
import { handle, positiveInt, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { PersonPayload, PersonWork } from "@/core/contracts/person";

/**
 * `GET /api/v1/person/{id}` — صفحةُ الشخص للتطبيق في ردٍّ واحد (D-983).
 *
 * 🔑 **المصادرُ مصادرُ الصفحة الويبيّة نفسُها** (`person/[id]/page.tsx`): `getPerson` +
 * `getPersonCredits` + الاسمُ العربيُّ من ويكي‑بيانات (D-171) + المهنةُ مترجمةً؛ **والتقسيمُ
 * الثلاثيّ للأعمال يُحسب هنا** (`isTvProgram`) فلا يكتبه التطبيقُ مرّةً ثانية.
 *
 * 🔑 **الأعمالُ مع الترويسة لا بعدها**: الويبُ يبثّها تحت الطيّة (Suspense) لأنّ
 * `combined_credits` ثقيل — والتطبيقُ يطلب مرّةً ويعرض هيكلاً حتى تصل؛ نداءان من
 * الهاتف أغلى من ثانيةٍ على الخادم.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return handle(
    async () => {
      const { id } = await ctx.params;
      const personId = positiveInt(id);
      if (!personId) return fail("invalid_input");

      const uid = await getUserId();
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:person:${uid ?? ip}`, 120, 60_000);
      if (lim) return lim;

      const { locale, t } = await getT();
      const [person, credits, following] = await Promise.all([
        getPerson(personId),
        getPersonWorks(personId),
        uid ? isFollowingArtist(personId) : false,
      ]);
      if (!person) return fail("not_found");
      const name = await displayPersonName(personId, person.name, locale);

      /* 🆕 T929 — أسماؤه العربيّةُ في TMDB تُحفظ للبحث (بلا انتظار — الصفحةُ لا تنتظر كتابةً لا تعنيها) */
      rememberAkaLater(personId, person.also_known_as);

      /* 🆕 T929 («١أ») — **الأدوارُ الكبيرةُ أوّلاً ثمّ الشهرة** (`core/personWorks.ts`)، وسطرُ الدور تحت كلِّ عمل. والبرامجُ آخرَ «الكل»
         كما كانت (T602). الترتيبُ هنا في الخادم فيصل النسخَ القديمة، والحقولُ معه لتعيد الشاشةُ الترتيبَ بزرّها دون نداء */
      const works: PersonWork[] = sortWorks(
        credits.map((w) => {
          const kind = w.media_type === "tv" ? "tv" : "movie";
          return {
            kind,
            id: w.id,
            title: titleOf(w),
            poster_path: w.poster_path ?? null,
            year: yearOf(w),
            group: kind === "tv" ? (isTvProgram(w) ? "show" : "tv") : "movie",
            role: roleLine(kind, w.role, t),
            tier: roleTier(kind, w.role),
            pop: Math.round((w.popularity ?? 0) * 10) / 10,
            date: w.release_date || w.first_air_date || null,
          } satisfies PersonWork;
        }),
        "roles",
      );

      const dep = person.known_for_department;
      const department =
        dep === "Acting" ? t.depActing : dep === "Directing" ? t.depDirecting : dep === "Writing" ? t.depWriting : dep === "Production" ? t.depProduction : dep || null;

      const payload: PersonPayload = {
        id: personId,
        name,
        profile_path: person.profile_path ?? null,
        department,
        birthday: person.birthday ?? null,
        deathday: person.deathday ?? null,
        place_of_birth: person.place_of_birth ?? null,
        /* 🆕 T602 — أرقامُ النبذة لاتينيّةٌ كباقي التطبيق: ويكيبيديا العربيّة تكتب «١٩٧٠» والسطرُ نفسُه فيه «1970» */
        biography: westernDigits(person.biography ?? ""),
        biography_is_fallback: !!person.biographyIsFallback,
        me: { following },
        works,
      };
      return ok(payload);
    },
    /* D-986 — يحمل `me.following`: لا يُخزَّن */
    { cacheControl: "private, no-store" },
  );
}

/** «٠–٩» و«۰–۹» إلى «0–9» — لا شيءَ غيرُ الأرقام يتغيّر */
function westernDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (c) => String((c.charCodeAt(0) & 0xf) % 10));
}

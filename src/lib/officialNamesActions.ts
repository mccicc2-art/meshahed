"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { allow } from "@/core/ratelimit";
import { getUser } from "@/lib/data";
import { forgetOfficialNames, OFFICIAL_NAMES_TAG } from "@/lib/officialNames";
import { getMovieIn, getTvIn } from "@/lib/tmdb";

/**
 * 🆕 **حفظُ الاسم العربيّ الرسميّ لعمل** (قرارُ أحمد ١ ديسمبر ٢٠٢٦، الهجرة ٢٨٧). قشرةٌ تنقل الطلب، والحكمُ في
 * القاعدة: `am_admin()` في جسم الدالّة (D-011)، والاسمُ غيرُ العربيّ والمنصّةُ الفارغة تُرفضان هناك فلا يدخل
 * سطرٌ ميّتٌ عبر نداءٍ مباشر. ولمَ ملفٌّ مستقلٌّ لا سطرٌ في `actions.ts`؟ الحجّةُ نفسُها في `adminTesters.ts`.
 *
 * بعد الحفظ يُبطَل وسمُ الخريطة (`updateTag`): الاسمُ يظهر في الطلب التالي في كلِّ مكان، لا بعد ساعة.
 */
async function adminClient() {
  const user = await getUser();
  if (!user) throw new Error("auth required");
  if (!allow(`admin:${user.id}`, 30, 60_000)) throw new Error("rate limited");
  return createClient();
}

export async function adminSetOfficialTitleName(input: {
  media: "movie" | "tv";
  tmdbId: number;
  title: string;
  source: string;
  active: boolean;
}) {
  const supabase = await adminClient();
  /* العملُ العربيُّ يُعرض بأصله دائماً (`applyLoopzNames`) — اسمٌ رسميٌّ له لا يظهر إلّا في المكتبة فيصير للعمل اسمان */
  const id = Math.trunc(Number(input.tmdbId));
  const details = await (input.media === "movie" ? getMovieIn(id, "en-US") : getTvIn(id, "en-US")).catch(() => null);
  if ((details as { original_language?: string } | null)?.original_language === "ar") throw new Error("arabic_work");
  const { error } = await supabase.rpc("admin_set_official_title_name", {
    p_media: input.media === "movie" ? "movie" : "tv",
    p_tmdb: id,
    p_title: String(input.title ?? "").slice(0, 300),
    p_source: String(input.source ?? "").slice(0, 40),
    p_active: input.active !== false,
  });
  if (error) throw new Error(error.message.slice(0, 160));
  updateTag(OFFICIAL_NAMES_TAG);
  await forgetOfficialNames();
  revalidatePath("/admin/names");
}

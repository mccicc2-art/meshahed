import { after, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { UPLOAD_MAX_BYTES } from "@/lib/imageFile";
import { canUseArt } from "@/lib/actions";
import { handle, requireUser, fail, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { sniffBlob } from "@/core/imageMagic";
import { ART_UPLOAD_PAUSED } from "@/core/artUploadPause";
import { autoReviewArt, registerArtUpload } from "@/lib/artReview";

/**
 * 🆕 T894 — `POST /api/v1/track/title-art/upload` — **صورةُ العضو نفسِه غلافاً لعمل** (أحمد ٩ ديسمبر: «الشخص يقدر يرفع صوره من
 * مكتبته للبوستر او الخلفية و يختارها»).
 *
 * 🔑 **وصفةُ رفع صورة الملفّ حرفاً** (`/api/v1/me/profile/image`): المخزنُ نفسُه (`avatars`) والحدُّ نفسُه، والنوعُ من البايتات لا من
 * التصريح، **وبرمز المستخدم** فسياسةُ المخزن (مجلّدُك وحدَك) هي الحَكَم. المجلّدُ `<uid>/art/` كي يعرف الحفظُ صورَه دون غيرها
 * (`ownArtUrl`)، وحذفُ الحساب يمسحه مع مجلّده (`OWN_BUCKETS`).
 * الرابطُ يعود ولا يُكتب: الورقةُ تحفظه اختياراً بالباب القائم (`/track/title-art`) — والصورةُ التي تُستبدل يحذفها الحفظُ.
 */
export async function POST(req: NextRequest) {
  return handle<{ url: string }>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    /* 🆕 T897 — الرفعُ متوقّفٌ مؤقتاً: البابُ يرفض والرسالةُ تقول السبب (لا «خطأ» مبهم) */
    if (ART_UPLOAD_PAUSED) return fail("forbidden", { message_key: "apiArtUploadPaused" });
    const slow = limited(`title-art-upload:${auth.user.id}`, 20, 60_000);
    if (slow) return slow;
    if (!(await canUseArt())) return fail("forbidden");
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail("invalid_input");
    }
    const kind = form.get("kind") === "backdrop" ? "backdrop" : form.get("kind") === "poster" ? "poster" : null;
    const media = form.get("mediaType") === "movie" ? "movie" : form.get("mediaType") === "tv" ? "tv" : null;
    const tmdbId = Number(form.get("tmdbId"));
    const file = form.get("file");
    if (!kind || !media || !Number.isInteger(tmdbId) || tmdbId <= 0 || !(file instanceof Blob)) return fail("invalid_input");
    if (file.size > UPLOAD_MAX_BYTES) return fail("invalid_input", { field: "file", message_key: "apiImageTooLarge" });
    const real = await sniffBlob(file);
    if (!real) return fail("invalid_input", { field: "file", message_key: "apiImageInvalid" });

    const supabase = await createClient();
    const path = `${auth.user.id}/art/${media}-${tmdbId}-${kind}-${Date.now()}.${real.ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: real.type });
    if (error) throw new Error(`upload: ${error.message}`);
    const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    /* 🆕 T993 — **صاحبُها يراها الآن، والناسُ بعد اعتمادها**: صفٌّ `pending` (الهجرة ٣٣٥) ثمّ الفحصُ الآليُّ بعد الردّ — لا ينتظره.
       تسجيلٌ فشل لا يُسقط الرفع: بلا صفٍّ لا تُعرض الصورةُ للناس أصلاً (`profile_title_art` يطلب صفّاً معتمداً) */
    const uploadId = await registerArtUpload({ user: auth.user.id, tmdbId, media, kind, url });
    if (uploadId) {
      const bytes = await file.arrayBuffer();
      after(() => autoReviewArt({ id: uploadId, bytes, mime: real.type, tmdbId, media, kind }));
    }
    return ok({ url });
  });
}

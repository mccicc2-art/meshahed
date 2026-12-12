import { after, type NextRequest } from "next/server";
import { UPLOAD_MAX_BYTES } from "@/lib/imageFile";
import { canUseArt } from "@/lib/actions";
import { handle, requireUser, fail, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { sniffBlob } from "@/core/imageMagic";
import { ART_UPLOAD_PAUSED } from "@/core/artUploadPause";
import { autoReviewArt, storeArtUpload } from "@/lib/artReview";

/**
 * 🆕 T894 — `POST /api/v1/track/title-art/upload` — **صورةُ العضو نفسِه غلافاً لعمل** (أحمد ٩ ديسمبر: «الشخص يقدر يرفع صوره من
 * مكتبته للبوستر او الخلفية و يختارها»).
 *
 * ⚠️ T993: الكتابةُ صارت بمفتاح الخدمة (`storeArtUpload`) لا برمز المستخدم — مجلّدُ `<uid>/art/` لا يكتب فيه صاحبُه (الهجرة ٣٣٥)،
 *    كي لا يستبدل صورةً بعد اعتمادها. وكلُّ صورةٍ صفٌّ في `art_uploads` يقرّر من يراها.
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

    /* 🆕 T993 — الكتابةُ بمفتاح الخدمة في `<uid>/art/` (صاحبُه لا يكتب فيه، الهجرة ٣٣٥) ثمّ صفٌّ `pending`؛ والفحصُ الآليُّ بعد الردّ.
       **فشلُ التسجيل يُغلق لا يُفتح**: الصورةُ تُحذف والرفعُ يُرفض (`storeArtUpload`) */
    const stored = await storeArtUpload({ user: auth.user.id, tmdbId, media, kind, file, type: real.type, ext: real.ext });
    if (!stored) return fail("internal");
    const { url, id: uploadId } = stored;
    const bytes = await file.arrayBuffer();
    after(() => autoReviewArt({ id: uploadId, bytes, mime: real.type, tmdbId, media, kind }));
    return ok({ url });
  });
}

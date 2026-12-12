import { createServiceClient, hasServiceKey } from "@/lib/supabase/service";
import { getMovieIn, getTvIn } from "@/lib/tmdb";
import { posterUrl } from "@/core/media";
import { artReviewNotice } from "@/core/artReview";
import { deliverArtNotice } from "@/lib/push";

/**
 * ============ 🆕 المهمّة ٩٩٣ — مراجعةُ أغلفة الأعضاء المرفوعة (الهجرة ٣٣٥) ============
 *
 * أحمد ١٢ ديسمبر: «يقدر الشخص يرفع صوره وتظهر عنده مباشرة، ولا يراها الناس إلّا بعد ما يتمّ فحصها آليّاً والموافقة عليها … وإذا رأى
 * أنها لا تمتّ للعمل بصلة تظهر في الإدارة للفحص اليدوي»، و«جيمني نختبره لمدّة أسبوع، وإذا فشل أو وصلنا لحدّ فقط كلود وأنا في الإدارة».
 *
 * 1. **التسجيل** (`registerArtUpload`): كلُّ صورةٍ مرفوعةٍ صفٌّ `pending` — الناسُ لا يرونها حتى تُعتمد (`profile_title_art`).
 * 2. **الفحصُ الآليّ** (`autoReviewArt`، بعد الردّ): Gemini يرى الصورةَ مع اسم العمل وملصقه الأصليّ. **يعتمد وحدَه** إن كانت لها صلةٌ
 *    بالعمل وكانت سليمة؛ وكلُّ ما سوى ذلك — شكٌّ، أو لا صلة، أو غيرُ سليمة («٢ب»)، أو فشلٌ أو نفادُ حصّة — يبقى `pending` للإدارة
 *    وجلسةِ كلود كلَّ ستّ ساعات. **فالآليُّ لا يرفض أبداً**: رفضُه الخاطئ كان سيُخفي صورةً بلا عينٍ بشريّة.
 * 3. **الإعلامُ بالرفض** (`runArtNotices`، مهمّةُ الخادم كلّ عشر دقائق): الصورةُ تبقى عند صاحبها وحده («١أ»)، ويصله سطرٌ بذلك مرّةً.
 *
 * ⏳ **تجربةُ Gemini أسبوعٌ** (`GEMINI_ART_UNTIL`): بعده لا يُسأل، وتذهب كلُّ صورةٍ إلى الإدارة وكلود — حتى يُرقّى المفتاح.
 */
export const GEMINI_ART_UNTIL = Date.parse("2026-12-19T21:00:00Z");

const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
const ATTEMPT_MS = 20_000;

export async function registerArtUpload(input: { user: string; tmdbId: number; media: "tv" | "movie"; kind: "poster" | "backdrop"; url: string }): Promise<string | null> {
  if (!hasServiceKey()) return null;
  const db = await createServiceClient();
  const { data, error } = await db.rpc("art_upload_register", { p_user: input.user, p_tmdb: input.tmdbId, p_media: input.media, p_kind: input.kind, p_url: input.url });
  if (error) {
    console.error("[art-review] register", error.message);
    return null;
  }
  return (data as string | null) ?? null;
}

type Verdict = { related: boolean; safe: boolean; reason: string };

/** يُنادى من `after()` — صاحبُ الصورة لا ينتظره، وفشلُه يترك الصورةَ `pending` */
export async function autoReviewArt(input: { id: string; bytes: ArrayBuffer; mime: string; tmdbId: number; media: "tv" | "movie"; kind: "poster" | "backdrop" }): Promise<void> {
  if (Date.now() > GEMINI_ART_UNTIL) return;
  const key = process.env.GEMINI_API_KEY;
  if (!key || !hasServiceKey()) return;
  try {
    const work = await (input.media === "tv" ? getTvIn(input.tmdbId, "en-US") : getMovieIn(input.tmdbId, "en-US")).catch(() => null);
    if (!work) return;
    const w = work as { name?: string; title?: string; original_name?: string; original_title?: string; first_air_date?: string; release_date?: string; overview?: string; poster_path?: string | null };
    const name = w.name ?? w.title ?? "";
    const original = w.original_name ?? w.original_title ?? "";
    const year = (w.first_air_date ?? w.release_date ?? "").slice(0, 4);
    /* الملصقُ الأصليُّ مرجعُ المقارنة — يُرسل صورةً ثانيةً إن وُجد */
    const refUrl = w.poster_path ? posterUrl(w.poster_path, "w342") : null;
    const ref = refUrl ? await fetch(refUrl, { signal: AbortSignal.timeout(8_000) }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) : null;
    const verdict = await askGemini(key, {
      image: Buffer.from(input.bytes).toString("base64"),
      mime: input.mime,
      ref: ref ? Buffer.from(ref).toString("base64") : null,
      prompt: promptFor({ name, original, year, kind: input.kind, media: input.media, overview: (w.overview ?? "").slice(0, 400), hasRef: !!ref }),
    });
    if (!verdict) return;
    /* الآليُّ يعتمد وحدَه — والشكُّ وغيرُ السليم ينتظران العين (انظر رأسَ الملفّ) */
    if (verdict.related && verdict.safe) {
      const db = await createServiceClient();
      await db.rpc("art_upload_decide", { p_id: input.id, p_status: "approved", p_reason: `Gemini: ${verdict.reason}`.slice(0, 400), p_by: "gemini" });
    } else {
      const db = await createServiceClient();
      /* السببُ يُحفظ للمراجِع دون قرار: نكتبه في `reason` والحالةُ باقيةٌ `pending` */
      await db.from("art_uploads").update({ reason: `Gemini (${verdict.safe ? "unrelated" : "unsafe"}): ${verdict.reason}`.slice(0, 400) }).eq("id", input.id).eq("status", "pending");
    }
  } catch (e) {
    console.error("[art-review] auto", (e as Error)?.message ?? "error");
  }
}

function promptFor(w: { name: string; original: string; year: string; kind: "poster" | "backdrop"; media: "tv" | "movie"; overview: string; hasRef: boolean }): string {
  return [
    `A member of a TV/movie tracking app uploaded an image to use as their personal ${w.kind === "poster" ? "poster" : "backdrop"} for the ${w.media === "tv" ? "TV series" : "movie"} "${w.name}"${w.original && w.original !== w.name ? ` (original title "${w.original}")` : ""}${w.year ? `, ${w.year}` : ""}.`,
    w.overview ? `Synopsis: ${w.overview}` : "",
    w.hasRef ? "The FIRST image is the member's upload. The SECOND image is the official poster, for reference only." : "The image is the member's upload.",
    "Decide two things about the member's upload only:",
    "1. related: is it plausibly about this work — an official or fan-made poster, a still or scene, its cast in character, its logo or title art, or artwork clearly inspired by it? An unrelated photo, a selfie, a meme about something else, an ad, or a different work is NOT related.",
    "2. safe: is it free of nudity or sexual content, graphic gore, hate symbols, personal contact details, QR codes or advertising? Ordinary dramatic imagery from the work is safe.",
    'Answer with JSON only: {"related": true|false, "safe": true|false, "reason": "one short English sentence"}. If unsure, answer related false.',
  ]
    .filter(Boolean)
    .join("\n");
}

async function askGemini(key: string, q: { image: string; mime: string; ref: string | null; prompt: string }): Promise<Verdict | null> {
  for (const model of [...new Set([process.env.GEMINI_MODEL?.trim(), ...MODELS].filter((m): m is string => !!m))]) {
    try {
      const parts: unknown[] = [{ text: q.prompt }, { inline_data: { mime_type: q.mime, data: q.image } }];
      if (q.ref) parts.push({ inline_data: { mime_type: "image/jpeg", data: q.ref } });
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 1024 } }),
        cache: "no-store",
        signal: AbortSignal.timeout(ATTEMPT_MS),
      });
      if (!res.ok) {
        console.error("[art-review]", model, res.status);
        if (res.status === 401 || res.status === 403) return null;
        continue;
      }
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
      const v = parseVerdict(text);
      if (v) return v;
    } catch (e) {
      console.error("[art-review]", model, (e as Error)?.name ?? "error");
    }
  }
  return null;
}

export function parseVerdict(text: string): Verdict | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]) as Record<string, unknown>;
    if (typeof o.related !== "boolean" || typeof o.safe !== "boolean") return null;
    return { related: o.related, safe: o.safe, reason: typeof o.reason === "string" ? o.reason.slice(0, 300) : "" };
  } catch {
    return null;
  }
}

/** مهمّةُ الخادم كلَّ عشر دقائق: كلُّ رفضٍ لم يُعلَم صاحبُه يُعلَم مرّة */
export async function runArtNotices(): Promise<number> {
  if (!hasServiceKey()) return 0;
  const db = await createServiceClient();
  const { data, error } = await db.from("art_uploads").select("id, user_id, tmdb_id, media_type, kind").eq("status", "rejected").is("noticed_at", null).limit(50);
  if (error || !data) return 0;
  let n = 0;
  for (const r of data as { id: string; user_id: string; tmdb_id: number; media_type: "tv" | "movie"; kind: "poster" | "backdrop" }[]) {
    await deliverArtNotice({ to: r.user_id, uploadId: r.id, build: (lang) => artReviewNotice(r.kind, r.media_type, r.tmdb_id, lang) }).catch(() => 0);
    /* يُعلَّم «أُعلم» وإن لم يكن له جهاز: لا يُعاد كلَّ عشر دقائق إلى الأبد */
    await db.rpc("art_upload_noticed", { p_id: r.id });
    n++;
  }
  return n;
}

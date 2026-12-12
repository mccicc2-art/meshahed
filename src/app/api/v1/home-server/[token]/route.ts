import { after, NextResponse, type NextRequest } from "next/server";
import { homeServerOwner, homeResumePoint, recordHomePosition, recordHomeSignal, resolveHomeEvent } from "@/lib/homeServer";
import { allow } from "@/core/ratelimit";
import { HOME_SERVER_TOKEN_RE, KODI_TOKEN_RE, parseHomeEvent } from "@/core/homeServer";
import { positionLogLine } from "@/core/positionLog";
import { notifyLinkFailure } from "@/lib/push";

export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/home-server/{token}` — **Webhook سيرفرات البيت** (Plex · Jellyfin · Emby، هجرة ٢٣٥).
 *
 * 🔑 **لا يُعلَّم شيءٌ هنا**: «أنهاها في سيرفره» يُسجَّل سؤالاً («شفتها؟») يجيب عنه العضوُ في الرئيسيّة («٢ أ»).
 * ⚖️ **ردٌّ واحدٌ لكلِّ ما ليس لنا** (`{ok:true}` بـ٢٠٠): رمزٌ مجهول، غيرُ مشترك، حدثُ بدءٍ أو إيقافٍ مؤقّت، موسيقى، شكلٌ لا
 * نعرفه — السيرفرُ لا يحتاج أن يعرف، ومن يجرّب الرموزَ لا يتعلّم منها شيئاً. والمطابقةُ والتسجيلُ بعد الردّ (`after`):
 * Plex يقطع الطلبَ الذي يتأخّر.
 * ⚖️ **الجسم**: JSON (Jellyfin · Emby)، أو `multipart/form-data` بحقل `payload` (Plex) أو `data` (Emby الأقدم) —
 * وصورةُ Plex المرفقة (`thumb`) لا تُقرأ.
 */
const OK = () => NextResponse.json({ ok: true });

export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  /* 🆕 هجرة ٢٣٦ — ورابطُ إضافة Kodi (`lk_`) يصل البابَ نفسَه */
  if (!HOME_SERVER_TOKEN_RE.test(token) && !KODI_TOKEN_RE.test(token)) return OK();
  /* السيرفرُ يرسل مع كلِّ تشغيلٍ وإيقاف — ستّون في الدقيقة فوق أيِّ مشاهدةٍ بشريّة */
  if (!allow(`home-server:${token.slice(0, 16)}`, 60, 60_000)) return OK();

  let body: unknown = null;
  try {
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
      const form = await req.formData();
      const raw = form.get("payload") ?? form.get("data");
      body = typeof raw === "string" ? JSON.parse(raw) : null;
    } else {
      body = JSON.parse(await req.text());
    }
  } catch {
    return OK();
  }
  const ev = parseHomeEvent(body);
  /* حدثُ Kodi لا يُقبل إلّا برابط Kodi، ولا حدثُ سيرفرٍ آخر برابطه — مصدرُ السؤال يصدق صاحبَ الرابط */
  if (ev && (ev.server === "kodi") !== KODI_TOKEN_RE.test(token)) return OK();

  /* المالكُ قبل TMDB (درسُ A-17 في Stremio): رمزٌ مجهولٌ لا يكلّفنا طلباً خارجيّاً */
  /* 🆕 هجرة ٢٣٧ — «داخل خانات العضو» بدل «بلس»، ونوعُ المرسِل يطابق رابطَ نوعه (ويُربط به الرابطُ القديمُ أوّلَ مرّة) */
  /* 🆕 **أيُّ رسالةٍ صحيحةٍ برابطٍ حيٍّ دليلُ الربط** (أحمد ٥ نوفمبر «نفذ»): تشغيلٌ، إيقافٌ مؤقّت، رسالةُ تجربة — كانت تُرمى قبل
     المالك، والآن تُلمس بها «آخرُ استعمال» (`linkOwner`، مرّةً في الساعة) فتقول صفحةُ الربط «مربوط» قبل أوّل حلقةٍ تكتمل.
     والسؤالُ «شفتها؟» يبقى لما اكتمل وحدَه. رسالةٌ لا نعرف شكلَها (تجربة) تُلمس بلا نوع: الرابطُ القديمُ بلا نوعٍ لا يُربط بها. */
  const owner = await homeServerOwner(token, ev?.server, ev?.finished === true);
  /* 🆕 T821 (هجرة ٣٠٧) — **والإيقافُ قبل الاكتمال يُحفظ موضعُه** («كمّل من حيث وقفت»): كان يُرمى مع أحداث البدء. لا سؤالَ فيه
     ولا تعليم — موضعٌ خاصٌّ بصاحب الرابط يقوله له «تابِع المشاهدة» */
  /* 🆕 T825 — **Kodi يسأل «أين وقف؟»** (إضافتُنا 1.0.7): الجوابُ في الردّ نفسِه لا بعده — الإضافةُ تنتظره ثوانيَ ثمّ تتركه. بالمعرّف
     وحدَه (لا بحثَ بالاسم لسؤالٍ مع كلِّ تشغيل)، وبحدٍّ أضيق: مرّةٌ لكلِّ تشغيل. لا موضعَ ⇒ الردُّ الواحدُ نفسُه */
  if (ev?.ask) {
    if (!owner?.active || !allow(`home-resume:${token.slice(0, 16)}`, 20, 60_000)) return OK();
    try {
      const hit = await resolveHomeEvent(ev, true);
      const resume = hit ? await homeResumePoint(owner, hit) : null;
      return resume ? NextResponse.json({ ok: true, resume }) : OK();
    } catch {
      /* 🆕 T839 — «أين وقف؟» تعثّر عندنا: Kodi يشغّل بلا سؤال (لا ضرر)، والمديرون يعلمون — مرّةً في اليوم */
      notifyLinkFailure({ what: ev.server, code: "resume", hands: false }, { log: true, user: owner.userId });
      return OK();
    }
  }
  if (!ev || !owner?.active || (!ev.finished && !ev.position)) return OK();
  after(async () => {
    try {
      const hit = await resolveHomeEvent(ev, !ev.finished);
      if (ev.finished) {
        if (!hit) return;
        /* مكتبةٌ مرقَّمةٌ بالسنة أو بالتاريخ (S2024 · حلقة 20241205) خارج ما تقبله القاعدة (موسم ≤ ١٠٠٠، حلقة ≤ ٢٠٠٠٠): كان يسقط صامتاً
           ويبقى كذلك — مكتبةٌ عاديّةٌ لا عطل، فلا تنبيه (المراجعةُ المستقلّة) */
        if (hit.kind === "tv" && !(hit.season != null && hit.season >= 0 && hit.season <= 1000 && hit.episode != null && hit.episode >= 1 && hit.episode <= 20000)) return;
        /* 🆕 T839 — `null` من التسجيل: القاعدةُ لم تُجب (كان يسقط صامتاً) ⇒ ينبّه المديرين ويُكتب، مرّةً في اليوم لكلِّ نوع */
        if ((await recordHomeSignal(owner, ev, hit)) == null) notifyLinkFailure({ what: ev.server, code: "record", hands: false }, { log: true, user: owner.userId });
        return;
      }
      /* 🆕 T839 — **لماذا لم يُحفظ الموضع؟** سطرٌ في السجلّ بسببه (`positionLogLine` — بلا هويّة): لم يُطابَق بمعرّف، أو جوابُ
         القاعدة نفسُه (`saved` · `kept` · `short` · `done` · `old` · `watched`)، أو `error` حين لم تُجب — وهذه وحدَها تنبّه */
      const why = !hit ? "nomatch" : ((await recordHomePosition(owner, ev, hit)) ?? "error");
      console.info(positionLogLine(ev.server, { [why]: 1 }));
      if (why === "error") notifyLinkFailure({ what: ev.server, code: "position", hands: false }, { log: true, user: owner.userId });
    } catch {
      /* لا سؤالَ هذه المرّة — الحلقةُ التالية تصل؛ والعثرةُ تُقال للمديرين */
      notifyLinkFailure({ what: ev.server, code: ev.finished ? "record" : "position", hands: false }, { log: true, user: owner.userId });
    }
  });
  return OK();
}

/** فتحُ الرابط في متصفّح (أو اختبارُ اتّصال) — يقول إنه رابطُ Loopz ولا شيء غيرَه */
export async function GET() {
  return NextResponse.json({ ok: true, service: "Loopz home server webhook" });
}

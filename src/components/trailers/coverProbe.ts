"use client";

/**
 * 🩺 **T813 — مسبارُ أغلفة الإعلانات داخل التطبيق** (تسجيلُ أحمد ٧ ديسمبر: «الفيديوهات تظهر بدون صورة لين احط عليها»).
 *
 * **المقيسُ قبل كتابته**: الخادمُ يعطي الأغلفةَ سليمة (٧ تحويلاتٍ غير مخبّأة: 200 في 0.7–1.6 ث، وفي Chrome ظهرت كلُّها) —
 * **وسجلُّ Vercel لدقيقة التسجيل (٩:٣٩:١٤–٩:٤٠) خالٍ من أيِّ طلب `/_next/image`** بينما الصفحةُ طُلبت ستَّ مرّات.
 * **فالغلافُ يسقط داخل الهاتف قبل أن يخرج طلبُه** — وما بين الصفحة والشبكة هناك اثنان: خبيئةُ WebView، وعاملُ الخدمة
 * (`public/sw.js` يعيد `Response.error()` حين يفشل جلبُه ولا نسخةَ عنده)، و`SwRegister` يُلغي تسجيلَه في الغلاف (D-1120)
 * **لكنّ الإلغاءَ لا يحرّر صفحةً يتحكّم بها الآن** — وطبقةُ الويب صفحةٌ واحدةٌ تعيش طويلاً.
 *
 * 🔑 **فهذا قياسٌ لا علاج**: لكلِّ غلافٍ فشل سطرٌ في سجلّ الأداء (`/api/v1/app/perf`، العلامة `trailer.cover`) يقول:
 *   `sw`  من يتحكّم بالصفحة: none · app (`sw.js?app=1`) · web (`sw.js`)
 *   `w`   العرضُ المطلوب من المحسِّن · `pri` ١ = البطاقةُ الأولى (تُحمَّل فوراً)
 *   `net` جوابُ جلبٍ ثانٍ من الصفحة نفسِها للرابط نفسِه: رقمُ HTTP، أو ٠ إن رُمي خطأ (فالعطلُ قبل الخادم)
 *   `rt`  ١ = للمتصفّح سجلُّ توقيتٍ لهذا الرابط (خرج طلبٌ فعلاً) · `on` ١ = الجهازُ متّصل
 *   والـms زمنُ الفشل منذ فتح الصفحة.
 * القراءة:
 *   select at, message from public.runtime_errors
 *   where kind = 'perf' and message like '%trailer.cover%' order by at desc limit 50;
 *
 * ⚖️ **داخل الغلاف وحدَه** (`data-app`): المتصفّحُ يعرض الأغلفةَ سليمة، فلا ضجيجَ منه. **ودفعةٌ واحدةٌ مؤجّلةٌ ٤ ثوانٍ**
 * لا طلبٌ لكلِّ صورة — والمسارُ يحدّ ستَّ دفعاتٍ في الدقيقة، **وثلاثُ دفعاتٍ لعمر الصفحة سقفٌ** يكفي للحكم. صفرُ هويّةٍ
 * وصفرُ رابط: الرابطُ لا يُرسل، أرقامٌ وكلماتٌ من قائمةٍ مغلقة كما يشترط المسار.
 */

type Mark = { name: "trailer.cover"; ms: number; extra: Record<string, number | string> };

const FLUSH_MS = 4_000;
const MAX_FLUSHES = 3;
let pending: Mark[] = [];
let timer: number | null = null;
let flushes = 0;

function controllerOf(): "none" | "app" | "web" {
  const ctl = typeof navigator !== "undefined" ? navigator.serviceWorker?.controller : null;
  if (!ctl) return "none";
  return ctl.scriptURL.includes("app=1") ? "app" : "web";
}

function flush() {
  timer = null;
  if (pending.length === 0 || flushes >= MAX_FLUSHES) {
    pending = [];
    return;
  }
  flushes += 1;
  const marks = pending.slice(0, 40);
  pending = [];
  void fetch("/api/v1/app/perf", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ version: "web", model: "trailers", marks }),
    keepalive: true,
  }).catch(() => {
    /* قياسٌ ضاع لا يُقلق أحداً */
  });
}

export function reportCoverFailure(img: HTMLImageElement, priority: boolean) {
  if (typeof document === "undefined") return;
  if (document.documentElement.getAttribute("data-app") !== "1") return;
  if (flushes >= MAX_FLUSHES) return;

  const raw = img.currentSrc || img.src;
  let url: URL;
  try {
    url = new URL(raw, location.href);
  } catch {
    return;
  }
  const ms = Math.min(600_000, Math.round(performance.now()));
  const mark: Mark = {
    name: "trailer.cover",
    ms,
    extra: {
      sw: controllerOf(),
      w: Number(url.searchParams.get("w")) || 0,
      pri: priority ? 1 : 0,
      on: navigator.onLine ? 1 : 0,
      rt: performance.getEntriesByName(url.href).length > 0 ? 1 : 0,
      net: -1,
    },
  };
  pending.push(mark);

  /* الجلبُ الثاني يمرّ بالطريق نفسِه (عاملُ الخدمة إن تحكّم) — جوابُه يفصل «لم يخرج» عن «خرج وعاد خطأً» */
  void fetch(url.href, { cache: "no-store" })
    .then((r) => {
      mark.extra.net = r.status;
    })
    .catch(() => {
      mark.extra.net = 0;
    });

  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(flush, FLUSH_MS);
}

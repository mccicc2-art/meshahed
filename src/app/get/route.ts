import { NextResponse, type NextRequest } from "next/server";
import { ANDROID_HREF, IOS_HREF, deviceOf } from "@/components/plus/plusStore";
import { isPreviewBot } from "@/core/crawlers";
import { getDict } from "@/core/i18n";
import { SITE_URL } from "@/lib/site";
import { GET_CARD_ALT } from "@/lib/getCard";

/**
 * 🆕 **`/get` — بابُ رمز QR في نافذة الاشتراك على الحاسوب** (الجولة ٢ من مطابقة الويب للتطبيق، أحمد ١٨ نوفمبر «ج»).
 *
 * الرمزُ ثابتٌ مطبوعٌ في صورة (`public/qr-get-plus.svg`)، والجهازُ الذي يمسحه هو الذي يقرّر: آيفون إلى App Store،
 * وأندرويد إلى صفحة الانضمام للتجربة في Google Play (أو صفحة المتجر يومَ يُفتح للعموم — `ANDROID_PUBLIC`)، وغيرُهما
 * إلى صفحة الاشتراك نفسِها. **تحويلٌ عاديٌّ لا رابطُ `intent://`**: Chrome يرفض فتحَ التطبيق من تحويلٍ بلا لمسة، فيبقى
 * فتحُ شاشة الاشتراك داخل التطبيق لزرّ الصفحة على الجوّال (لمسةٌ حقيقيّة).
 * وهو مفتوحٌ بلا حساب (`proxy.ts` › `guestOpen`/`welcomeExempt`): الجوّالُ الذي يمسح الرمزَ قد لا يكون داخلاً في الموقع.
 *
 * 🆕 T888 (أحمد ٩ ديسمبر «١ نفذ وارفع») — **برامجُ معاينة الروابط تأخذ بطاقةً لا تحويلاً**: الرابطُ صار يُنشر في التغريدات
 * دعوةً إلى التطبيق، وبرنامجُ المعاينة ليس آيفون ولا أندرويد فكان يُحوَّل إلى `/plus` ويقرأ وسومَها — فظهرت التغريدةُ بمربّعٍ
 * رماديٍّ فارغ. الآن يأخذ مستنداً صغيراً فيه وسومُ المعاينة وصورةُ التنزيل (`get/opengraph-image`)، **والجهازُ الحقيقيُّ
 * يتحوّل كما كان حرفاً**. التفريقُ بالوسيط هنا مقبولٌ (بخلاف `/s/…`، T647): الردُّ يختلف بالجهاز أصلاً فلا يُخزَّن للجميع.
 */
export function GET(request: NextRequest) {
  const ua = request.headers.get("user-agent") ?? "";
  if (isPreviewBot(ua)) return previewCard(request.nextUrl.pathname);
  const device = deviceOf(ua);
  const to = device === "ios" ? IOS_HREF : device === "android" ? ANDROID_HREF : new URL("/plus", request.url).toString();
  return NextResponse.redirect(to, 302);
}

function previewCard(path: string) {
  /* برنامجُ المعاينة بلا كوكي لغة، والتغريداتُ عربيّة — فالعربيّةُ هي النسخة (كجذر الموقع للزائر بلا اختيار) */
  const t = getDict("ar");
  /* 🆕 T889 — `/download` يعيد تصدير هذا المعالج: الرابطُ والصورةُ من المسار الذي طُلب، فلكلّ بابٍ بطاقتُه تحت اسمه */
  const door = path.startsWith("/download") ? "/download" : "/get";
  const url = `${SITE_URL}${door}`;
  const image = `${SITE_URL}${door}/opengraph-image`;
  const title = t.metaTitle;
  const description = t.metaDescription;
  const alt = GET_CARD_ALT;
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Loopz">
<meta property="og:locale" content="ar_SA">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">
</head><body></body></html>`;
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", vary: "user-agent" },
  });
}

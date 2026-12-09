/**
 * 🆕 T632 — **مصدرٌ واحدٌ لأسماء الزواحف**: يقرؤه `robots.txt` والوسيطُ (`proxy.ts`) معاً.
 *
 * كانت القائمةُ مكتوبةً مرّتين (D-914: «القائمةُ نفسُها في الملفّين») — نسخةٌ مصفوفةٌ في `robots.txt`
 * ونسخةٌ تعبيرٌ في الوسيط، وتُحفظان متطابقتين باليد. فلمّا صار لبعض الزواحف حكمٌ ثالثٌ (مسموحٌ في
 * صفحاتٍ بعينها لا في الموقع كلّه) صار اختلافُ النسختين خطأً صامتاً: زاحفٌ يقرأ «مسموح» ثمّ يأخذ 403.
 *
 * 🔑 **قرارُ أحمد ٢٩ نوفمبر («المرحلة الاولى فقط» ثمّ «نفذ»)**: زواحفُ البحث والإجابة بالذكاء الاصطناعيّ
 * (بحثُ ChatGPT وPerplexity وبحثُ Claude) تقرأ صفحاتِ التعريف الثلاث وحدَها — الرئيسيّة والمميزات
 * والخصوصيّة — كي تفهم ما لوبز فترشّحه حين يُسأل عنه. **صفحاتُ الأعمال تبقى مغلقةً أمامها**: هي الآلافُ
 * التي كلّفتنا في D-914 وA-58، ومحتواها من TMDB في أغلبه فلا يميّزنا أن تُقتبس.
 * **وزواحفُ التدريب تبقى ممنوعةً من كلّ شيء**: تزحف كثيراً ولا تعيد زائراً (بيانات Cloudflare: الغرضُ
 * يحدّد نسبةَ الزحف إلى الإحالة، وزاحفُ التدريب لا وسيلةَ له لإعادة أحد).
 *
 * ⚖️ **وهذا الملفُّ نقيٌّ**: لا `next/server` ولا ترويسات — كي يُختبر بلا خادم (`crawlers.test.ts`).
 */

/** ممنوعٌ من الموقع كلّه: زواحفُ التدريب والكشّاطاتُ وزواحفُ أدوات السيو (D-914 · D-931 · A-58). */
export const BLOCKED_BOTS = [
  "GPTBot", "ClaudeBot", "Claude-Web", "anthropic-ai",
  "CCBot", "Bytespider", "Amazonbot", "meta-externalagent",
  "FacebookBot", "Applebot-Extended", "cohere-ai", "Diffbot", "ImagesiftBot", "omgili",
  "Timpibot", "YouBot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "DataForSeoBot",
  "PetalBot", "Scrapy",
  // D-931: ١٥١ ألفَ طلبٍ في يوم بوسم Chrome كامل
  "meta-webindexer", "meta-externalfetcher",
  // A-58: ستّةُ آلافِ رسمٍ لصفحات الأعمال في يوم من عنوانٍ واحد
  "SERankingBacklinksBot",
] as const;

/**
 * 🆕 T632 — زواحفُ البحث والإجابة: تقرأ `ANSWER_PAGES` وحدَها.
 * `ChatGPT-User` و`Perplexity-User` و`Claude-User` يجلبون صفحةً لأنّ إنساناً سأل الآن — فهم زوّارٌ بالوكالة.
 * ⚠️ **`Claude-SearchBot` و`Claude-User` لم يكونا في القائمة القديمة أصلاً**، فكان `robots.txt` يتركهما
 * لقاعدة `*` المفتوحة، وجدارُ Vercel («AI Bots: Deny») وحدَه يردّهما. الآن صار لهما الحكمُ نفسُه صراحةً.
 */
export const ANSWER_BOTS = [
  "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User",
] as const;

/** صفحاتُ التعريف التي يقرؤها `ANSWER_BOTS` — ثابتةٌ ورخيصةُ الرسم. */
export const ANSWER_PAGES = ["/", "/features", "/privacy"] as const;

/**
 * 🆕 T888 — **برامجُ معاينة الروابط** (واتساب وX وتيليجرام…): تجلب الصفحةَ لتقرأ العنوانَ والصورة، لا لتفهرس.
 * كانت تعبيراً داخلَ الوسيط وحدَه؛ صار هنا لأنّ `/get` يحتاجه أيضاً — فقائمةٌ واحدةٌ لا نسختان تفترقان (T632).
 */
export const PREVIEW_BOTS = [
  "facebookexternalhit", "Facebot", "Twitterbot", "WhatsApp", "TelegramBot", "Slackbot", "Discordbot",
  "LinkedInBot", "SkypeUriPreview", "redditbot", "Pinterestbot", "vkShare", "Embedly", "SnapchatAds",
] as const;

/** ما لا بدّ أن يصل إليه كلُّ زاحفٍ ليعرف ما يُسمح له: قراءةُ القواعد نفسِها. */
const ALWAYS_OPEN = new Set(["/robots.txt"]);

function uaRegex(names: readonly string[]): RegExp {
  return new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i");
}

const BLOCKED_RE = uaRegex(BLOCKED_BOTS);
const ANSWER_RE = uaRegex(ANSWER_BOTS);
const PREVIEW_RE = uaRegex(PREVIEW_BOTS);

/** هل الطالبُ برنامجُ معاينةٍ للروابط؟ (`PREVIEW_BOTS`) */
export function isPreviewBot(userAgent: string): boolean {
  return PREVIEW_RE.test(userAgent);
}

/** يُزيل الشرطةَ الأخيرة كي تُطابَق `/features/` بـ`/features` (الجذرُ يبقى `/`). */
function trimSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

/**
 * حكمُ الوسيط على طلبٍ بوسمه ومساره:
 * - `block` ⇒ 403 عند الباب بلا رسم.
 * - `pass` ⇒ يكمل كأيّ طلب (متصفّحٌ، أو محرّكُ بحثٍ عاديّ، أو زاحفُ إجابةٍ في صفحةٍ مسموحة).
 *
 * 🔑 **زاحفُ الإجابة يُفحص قبل قائمة المنع**: وسمُ `ChatGPT-User` لا يحوي `GPTBot`، لكنّ ترتيبَ الفحص
 * يحمي من وسمٍ يجمع الاسمين يوماً — فالحكمُ الأضيقُ (صفحاتٌ بعينها) هو ما يُطبَّق، لا الأوسع.
 */
export function crawlerVerdict(userAgent: string, pathname: string): "block" | "pass" {
  const path = trimSlash(pathname);
  if (ALWAYS_OPEN.has(path)) return "pass";
  if (ANSWER_RE.test(userAgent)) {
    return (ANSWER_PAGES as readonly string[]).includes(path) ? "pass" : "block";
  }
  return BLOCKED_RE.test(userAgent) ? "block" : "pass";
}

/**
 * مجموعاتُ `robots.txt` للزواحف المسمّاة — تُلحَق بعد مجموعة `*`.
 * `Allow: /$` تطابق الجذرَ وحده (RFC 9309: `$` نهايةُ المسار)، وأطولُ قاعدةٍ مطابقةٍ تغلب، فـ`Disallow: /`
 * الأقصرُ لا يلغي السماحَ بالصفحات الثلاث.
 */
export function namedRobotsGroups(): string[] {
  const answer = ANSWER_BOTS.flatMap((ua) => [
    `User-agent: ${ua}`,
    ...ANSWER_PAGES.map((p) => (p === "/" ? "Allow: /$" : `Allow: ${p}$`)),
    "Disallow: /",
    "",
  ]);
  const blocked = BLOCKED_BOTS.flatMap((ua) => [`User-agent: ${ua}`, "Disallow: /", ""]);
  return [...answer, ...blocked];
}

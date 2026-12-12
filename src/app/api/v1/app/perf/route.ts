import { after, type NextRequest } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { handle, limited, fail } from "@/lib/v1";
import { getSessionUser, getUserId } from "@/lib/data";
import { ok } from "@/core/contracts/result";
import { APP_UA_TAG } from "@/core/platform";
import { linkAlertOfSync, type LinkAlert } from "@/core/linkAlert";
import { notifyLinkFailure, recordLinkFailure } from "@/lib/push";
import { byHand, linkFailureOfMark, type LinkFailInput } from "@/core/linkFailures";
import { platformOfModel, screenOfMark } from "@/core/screens";

/* 🆕 T785 — كتابةُ السجلّ بعد الردّ بمهلةٍ قصيرة: عميلُ الخدمة بلا مهلة (`service.ts`)، وفي الزحام تعلّق حتى يقطع Vercel الدالّة */
const WRITE_TIMEOUT_MS = 5_000;

/**
 * ====== `POST /api/v1/app/perf` — علاماتُ أداء الشاشات الأصليّة (D-1024 · Phase 11-F · F0) ======
 *
 * **لماذا**: Phase 11-F كلُّها مبنيّةٌ على قراءة الكود — لا رقمَ واحداً من جهاز.
 * الحاويةُ لا تصل الهاتف و`logcat` يحتاج USB، فالتطبيقُ يقيس نفسَه
 * (`apps/mobile/src/perfMarks.ts`) ويرسل دفعةً كلَّ ٣٠ ثانية على الأكثر.
 *
 * 🔑 **في `runtime_errors` عبر `log_runtime_error` نفسِها** (D-668) بنوع `perf` — لا
 * جدولَ ثانياً ولا هجرة، على نهج `AppCrash` (D-974) و`NativeGate`.
 * **صفٌّ واحدٌ للدفعة لا صفٌّ للعلامة**: لوحةُ الإدارة تعدّ صفوفَ هذا الجدول
 * «أخطاءَ خادم»، فكلُّ صفٍّ هنا يرفع ذلك العدّاد — والدفعةُ تُبقي الأثرَ صغيراً.
 *
 * ⚖️ **صفرُ هويّةٍ وصفرُ نصٍّ حرّ** (نهجُ D-881): الاسمُ من قائمةٍ مغلقة، والقيمةُ رقم،
 * ومفاتيحُ `extra` من قائمةٍ مغلقة وقيمُها رقمٌ أو كلمةٌ من `[\w.-]{1,16}`. المستخدمُ
 * يُطلب للحدّ فقط ولا يُكتب. الردُّ `{done:true}` دائماً — قياسٌ ضاع لا يُقلق أحداً.
 *
 * القراءة — الخام:
 *   select at, route, message from public.runtime_errors
 *   where kind = 'perf' order by at desc limit 50;
 *
 * القراءة — p50/p75/p95 لكلِّ علامةٍ لكلِّ إصدار (K1). أسماءُ العلامات وحدَها فيها نقطة، فمفاتيحُ
 * `extra` (`count=3`) لا تُعدّ علامات. والإصدارُ بعد K0 قد يحمل هويّةَ تحديثٍ (`1.12.0_a1b2c3d4`):
 *   with r as (select split_part(split_part(message, 'LoopzApp/', 2), ' ', 1) ver, message
 *              from public.runtime_errors where kind = 'perf' and at > now() - interval '14 days'),
 *        m as (select ver, g[1] mark, g[2]::int ms
 *              from r, regexp_matches(message, '\s([a-z]+\.[a-z.]+)=(\d+)', 'g') g)
 *   select mark, ver, count(*) n,
 *          round(percentile_cont(.5)  within group (order by ms)) p50,
 *          round(percentile_cont(.75) within group (order by ms)) p75,
 *          round(percentile_cont(.95) within group (order by ms)) p95
 *   from m group by 1, 2 order by 1, 2 desc;
 */
/* 🆕 D-1118 — `title.open` (من فتح الشاشة إلى أوّل بيانات) · `season.open` (من فتح الموسم إلى حلقاته) */
/* Phase 11-K · K1 — خطُّ الأساس: الرئيسيّة (والإقلاعُ إليها) · البحث · ضغطةُ التبويب · أوّلُ بياناتٍ حيّة */
const NAMES = new Set([
  "library.open",
  "library.shelf.open",
  "library.flatgrid",
  "tab.arm",
  "discover.open",
  /* 🆕 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٣أ) — من تركيب «اكتشف» إلى أوّل إطارٍ فيه صفّ (`discover.open` تجديدٌ خلفه، ومعه `away`) */
  "discover.paint",
  "coldstart.library",
  "title.open",
  /* 🆕 D-1224 — من لمس البطاقة إلى أوّل التزامٍ لصفحة العمل (`src` = hand · scan · none: من أين جاءت البذرة) */
  "title.tap",
  "season.open",
  "home.open",
  "coldstart.home",
  "search.open",
  "tab.switch",
  "boot.fresh",
  /* 🆕 D-1128 — «قبل» K2: `gesture.jank` قيمتُه **عددُ إطاراتٍ** ضائعةٍ في سحب التبويبات (`dur` مدّتُه)،
     و`token.life` قيمتُه **ثوانٍ** باقيةٌ في رمز الوصول لحظةَ يستلمه التطبيق. الخانةُ واحدةٌ والوحدةُ
     من الاسم — استعلامُ النِّسب أعلاه يعمل عليهما كما هو، ويُقرأ رقمُهما بوحدته. */
  "gesture.jank",
  /* 🆕 D-1334 — `scroll.jank` قيمتُه **عددُ إطاراتٍ** ضائعةٍ على خيط الواجهة في تمرير «اكتشف» و«المكتبة»، **مجموعاً
     لكلِّ دفعة** (`count` تمريرة · `dur` مدّتُها كلُّها · `src` = v عمود / h صفٌّ أفقيّ · `drop` ما ضاع على JS ·
     `worst` أطولُ فجوةٍ ms · `fps` الإطاراتُ المرسومةُ في الثانية). النسبةُ تُحسب من المجموع لا من وسيط الصفوف:
       sum(ms) / (sum(dur) / 16.7) */
  "scroll.jank",
  /* 🗑️ D-1337 (`rail.state`) و D-1392 (`trailer.tap` · `trailer.state` · `trailer.wake`) سقطت مع مسابرها في 1.12.7 —
     نسخةٌ قديمةٌ ما زالت ترسلها تُسقَط علاماتُها هنا بصمت (الاسمُ خارج القائمة) والدفعةُ تُحفظ. */
  "token.life",
  /* 🆕 D-1141 — انتظارُ الرمز من صفحة الويب (ms) ونتيجتُه */
  "token.wait",
  /* 🆕 K4b — سكُّ جلسة التطبيق (ms، `result`/`why`) وتجديدُها بنفسه (ms، `result`/`why`) */
  "session.mint",
  "session.renew",
  /* 🆕 A-69 — رمزُ الوصول أُعيد من الحفظ عند الإقلاع، أو سببُ أنّه لم يُعد (المهمّة ٤٦٣) */
  "session.restore",
  /* 🆕 D-1152 — مراحلُ الدخول في التطبيق (ms، `result`/`why`) */
  "auth.login",
  "auth.handoff",
  /* 🆕 11-M · M1 — فتحُ «المجتمع» الأصليّ (ms، `cached`) */
  "community.open",
  /* 🆕 11-M · M3 */
  "thread.open",
  "gif.open",
  /* 🆕 M3-fix — رفعُ صورة النقاش (`result` · `src` المرحلة · `why` · `count` حالةُ HTTP) */
  "thread.image",
  /* 🆕 11-M · M4 — فتحُ «الرسائل» الأصليّة (ms، `cached` · `tab`) · وقناةُ Realtime حتى الاشتراك (ms، `result` · `why`) */
  "messages.open",
  "messages.live",
  /* 🆕 11-N · N1 — فتحُ ملفّ الشخص الأصليّ (ms، `cached`) */
  "profile.open",
  /* 🆕 11-N · N4 — فتحُ إحصاءات العضو الأصليّة (ms، `cached`) */
  "stats.open",
  /* 🆕 D-1465 — عمليّةُ صفحة الويب قُتلت فأُعيد تحميلُها */
  "web.gone",
  /* 🧹 المهمّة ٤٩١ (٢٠ نوفمبر) — حُذفت ستُّ علاماتٍ مؤقّتة صارت تسجّل العاديَّ لا العطل: `web.home` · `web.mount` ·
     `signin.show` · `signin.hide` · `edge.tap` · `pane.warm`. اسمٌ غيرُ مقبولٍ يُتخطّى بصمت، فنسخُ التطبيق القديمة لا تكسر الدفعة */
  /* 🩺 D-1347 — الترحيبُ الأصليّ رُفع / أُنزل (ms مرفوعاً، `count` = الخطوة) */
  "welcome.show",
  "welcome.hide",
  /* 🆕 ST-01 — قمعُ الترحيب: خطوةٌ بُلغت (`count` = رقمُها، `src` next · back · skip، ms منذ رُفعت الشاشة) */
  "welcome.step",
  /* 🩺 D-1348 — زمنُ الختم وزمنُ جلب الرئيسيّة بعده (`result`) */
  "welcome.finish",
  "welcome.home",
  /* 🩺 D-1505 — تعليقُ خيط JS في التطبيق: مدّتُه إن فكّ (`live=1`) أو ٠ إن أُغلق وهو واقف (`live=0`)، مع آخر شاشةٍ وضغطة */
  "js.hang",
  /* 🩺 R57 — لمسةٌ في منطقة الدوك لم تصل زرَّه (`src` dock/over · `mom` · `screen`؛ ms = منذ الإقلاع) */
  "dock.miss",
  /* 🆕 D-1604 — سحبةٌ كان عليها إصبعٌ لحظةَ الخروج من التطبيق (`src` = أسماؤها) */
  "gesture.stuck",
  /* 🆕 D-1350 — كم بقي ستارُ أنميشن الفتح ولماذا نزل (`why` = ready · cap) */
  "open.hide",
  /* 🆕 1.14.1 — التحديثُ الهوائيُّ في أوّل فتحةٍ بعد التثبيت (ms إلى القرار، `result` = applied · none · cap · err) */
  "ota.first",
  /* 🆕 المهمّة ٣٧٩ — البحثُ بالوصف من الضغطة إلى الجواب (ms، `result` ok · empty · short · plus · err · `count` النتائج ·
     `rtt` · `srv` ومراحلُه `sgt` `stz` `sai` `sgr` `sfb` `sfn` · `mdl` النموذجُ الذي أجاب · `try` نداءاتُه) — بلاغُ mesho «بطيء جداً» */
  "story.search",
  /* 🆕 المهمّة ٣٩٩ — نافذةُ إذن الإشعارات: عُرضت (`push.prompt`، ms=0) · أُجيبت (`push.answer`، ms أمامه · `result` granted ·
     denied · none) · `src` auto · user. عرضٌ بلا جواب = أُغلق التطبيقُ والنافذةُ مفتوحة */
  "push.prompt",
  "push.answer",
  /* 🩺 T542 — خروجٌ محلّيٌّ وطريقُه (`why` screen · webout · weblogin · relogin · rescue · clear)، و`live` جلسةٌ مملوكةٌ محفوظةٌ
     لحظتَه، و`result`/`src`/`cago` آخرُ سكٍّ أو تجديدٍ قبله، و`ago` ثوانٍ منذ الإقلاع — خالد خرج وحده وجلستُه عند الخادم حيّة */
  "session.out",
  /* 🆕 T552 — كلُّ مزامنة نتفليكس: نتيجتُها (`result` ok · signed-out · profile · unreadable · server · stopped) و`kind` auto · manual ·
     import، وأعدادُها: `items` ما قُرئ · `rec` ما بُني صفوفاً · `ep` `mv` ما دخل · `part` بدأه ولم يكمله · `skip` ما لم يُفهم · `unm` لم يُطابَق */
  "nfx.sync",
  /* 🩺 T634 — ضغطةٌ على صورة الحساب لم تُظهر القائمةَ الجانبيّة (تسجيلُ أحمد ٢٩ نوفمبر): ms = من الضغطة إلى ظهورها، ٠ = لم تظهر.
     مفاتيحُها الجديدة: `me` «من أنا» حاضرة · `mnt` اللوحُ مركَّب · `tok` رمزُ الوصول في الذاكرة (أرقام ١/٠) */
  "drawer.miss",
  /* 🆕 T643 — فتحُ التقويم وتنقّلُ أشهره (أحمد ٢٩ نوفمبر: «فيها ثقل وقت الفتح و التنقل»): ms من الفتح أو ضغط الشهر إلى رسمه، و`src`
     open · month، و`cached` ١ = رُسم من الذاكرة (ملفُّ الجهاز أو جلبٌ مسبق) */
  "calendar.open",
  /* 🆕 المهمّة ٦٧٤ (فحصُ السلاسة) — فتحُ صفحة «الربط» إلى أوّل رسمٍ بحالها (`cached` ١ = من الملفّ المحفوظ أو مزامنةٍ سبقت) */
  "links.open",
  /* 🆕 المهمّة ٨٥٠ — أوّلُ وصولٍ إلى تبويبٍ في التشغيل (ms=0، `tab`): عدّادُ الشاشات */
  "tab.land",
  /* 🆕 المهمّة ٨٦٢ — رحلةُ أوّل طلبٍ للملفّ الشخصيّ بمراحل الخادم (`srv` `sau` `swv` `snm`، و`src`: open|warm) */
  "profile.net",
]);
/* 🩺 T813 — **علاماتٌ ترسلها صفحةُ الويب داخل الغلاف لا التطبيقُ الأصليّ** — قائمةٌ مستقلّةٌ لأنّ `NAMES` تطابق `PerfName` في
   التطبيق حرفاً (`scripts/k6/perfNames.test.ts`). `trailer.cover`: غلافُ إعلانٍ لم يُرسم (ms منذ فتح الصفحة؛ المفاتيحُ في
   `components/trailers/coverProbe.ts`). */
const WEB_NAMES = new Set(["trailer.cover"]);
/* 🆕 D-1140 — `k2` (0/1: أيُّ مسارٍ للسحب رسم هذه العلامة) و`thread` (js/ui: على أيِّ خيطٍ عُدَّت الإطارات) */
/* 🆕 D-1208 — مراحلُ `tab.switch`: `from` (التبويبُ المتروك) · `go` · `focus` (ms من الضغطة) · `drop` (إطاراتٌ ضائعة على JS)
   🗑️ D-1272 — عدّاداتُ الرسم (`first` · `roots` · `panes` · `rails` · `cards` · `live` · `marq`، D-1218/D-1230) سقطت مع
      كاتبها في التطبيق؛ نسخةٌ قديمةٌ ما زالت ترسلها يُسقَط مفتاحُها هنا بصمتٍ والعلامةُ تُحفظ.
   🆕 D-1229 — `pre` (1: التبويبُ رُكّب مسبقاً في الخلفيّة قبل أوّل زيارة)
   🆕 D-1334 — `worst` (أطولُ فجوةٍ بين إطارين، ms) و`fps` (إطاراتٌ مرسومةٌ في الثانية) لـ`scroll.jank` */
const EXTRA_KEYS = new Set(["count", "screen", "tab", /* 🆕 المهمّة ٧٣٨ — `stg`: المرحلةُ التي وقفت عندها مزامنةُ منصّةٍ فشلت */ "stg", "cached", "dur", "k2", "thread", "result", "ready", "guest", "why", "src", "from", "go", "focus", "drop", "pre", "worst", "fps", "live", "act", "ago", "mom", "band", "x", "y", "h", "hid", "cago", "dock", "jsd",
  /* 🆕 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر) — النقرةُ الميتة: `hit` ما تحت الإصبع (أسماءُ أهدافٍ مسجَّلة أو none) · `dy` موضعُها من حافّة الدوك ·
     `dh` ارتفاعُه · `dp` موضعُ القائمة الجانبيّة ٠..١٠٠. «اكتشف»: `away` كم كان التبويبُ غيرَ ظاهر. صفحةُ العمل من الشبكة: `rtt` الرحلة ·
     `srv` الخادم كلُّه · `stm` تفاصيلُ العمل · `strl` المقطع · `sme` حالتي · `sau` الهويّة · `spt` أجزاءُ الموسم */
  "hit", "dy", "dh", "dp", "away", "rtt", "srv", "stm", "strl", "sme", "sau", "spt",
  /* 🆕 ٨٦٢ — مراحلُ خادم الملفّ الشخصيّ: `swv` موجةُ القراءات · `snm` الترجمةُ و«وين واصل» */
  "swv", "snm",
  /* 🆕 T921 — جزءا `snm`: ‎`snx`‎ «وين واصل» · ‎`str`‎ الترجمة (يجريان معاً، فمجموعُهما لا يساوي المرحلة) */
  "snx", "str",
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — مراحلُ خادم الرئيسيّة على `home.open` (‏`rtt`/`srv`/`sau` أعلاه): `sw1` القراءاتُ الأولى ·
     `sfr` تحديثُ ما نزلت له حلقة · `shd` الرأس · `sw2` الجسم · `swk` مقترحاتُ الأسبوع · `smv` الأفلام · `sbl` بناءُ الردّ.
     والموسمُ والمجتمعُ والنقاشُ يرسلون `rtt`/`srv` وحدَهما على علاماتهم */
  "sw1", "sfr", "shd", "sw2", "swk", "smv", "sbl",
  /* 🆕 المهمّة ٣٧٩ — مراحلُ البحث بالوصف في الخادم: `sgt` الهويّةُ والرصيد · `stz` الذوق · `sai` Gemini · `sgr` التثبيتُ في TMDB ·
     `sfb` المسارُ البديل · `sfn` الأسماءُ والعدّ · `mdl` ترتيبُ النموذج الذي أجاب (٠ لا أحد) · `try` كم نداءً إلى Google */
  "sgt", "stz", "sai", "sgr", "sfb", "sfn", "mdl", "try",
  /* 🆕 A-56 — `file` في `home.open`: حالُ ملفّ الكاش لحظةَ التركيب (٠ لا ملفّ · ١ أُعيد · ٢ ما زال يُقرأ ·
     🆕 A-69: ٣ رُفض لقِدَمه أو نسخته · ٤ لصاحبٍ آخر · ٥ تعذّرت قراءتُه · ٦ لغتُه غيرُ لغة التطبيق) — رقمٌ كأخواته، لا تحقّقَ جديد */
  "file",
  /* 🆕 T552 — أعدادُ `nfx.sync` ونوعُها */
  "kind", "items", "rec", "ep", "mv", "part", "skip", "unm",
  "me", "mnt", "tok",
  /* 🆕 المهمّة ٦٧٤ (فحصُ السلاسة) — `tl` صفحةُ عملٍ جاءت بلا مقطعها (وصل مع الإضافات) · `ms1`/`ms2` زمنا محاولتَي التجديد ·
     `e1`/`e2` نوعُ فشلهما (abort · net · body · foreign) · `hold` تجديدٌ رُدّ فوراً في نافذة الانقطاع */
  "tl", "ms1", "ms2", "e1", "e2", "hold",
  /* 🆕 A-101 — `bg` (1: نزل التطبيقُ إلى الخلفيّة قبل `boot.fresh`، فالرقمُ يحوي وقتَ الغياب) */
  "bg",
  /* 🩺 T813 — `trailer.cover`: `sw` من يتحكّم بالصفحة (none · app · web) · `w` العرضُ المطلوب · `pri` البطاقةُ الأولى · `on` متّصل ·
     `rt` خرج طلبٌ فعلاً (سجلُّ توقيت) · `net` جوابُ جلبٍ ثانٍ من الصفحة (رقمُ HTTP، ٠ = رُمي خطأ) */
  "sw", "w", "pri", "on", "rt", "net",
  /* 🆕 M-33 — `skew` على `session.renew`/`session.mint`: ساعةُ الخادم ناقصاً ساعةَ الجوّال بالدقائق، حين يتجاوز الفرقُ دقيقتين */
  "skew"]);
const MAX_MARKS = 40;
const WORD = /^[\w.-]{1,16}$/;
const ROW_CHARS = 380;

export async function POST(req: NextRequest) {
  return handle(async () => {
    /* 🔴 D-1141 — **بلا رمزٍ مقبول**: التطبيقُ كان يحبس القياسَ حتى يصل رمز، فضاع أغلبُه (جهازٌ بلا قياسٍ
       ١٣ ساعةً وهو يُستخدم) — وأخطرُ ما ضاع هو ما نريد رؤيتَه: اللحظاتُ التي غاب فيها الرمز. لا شيءَ هنا
       يُكتب باسم أحد (الهويّةُ للحدّ وحدَه)، فالزائرُ يُحدّ بعنوانه كما في مسار العمل. */
    const uid = await getUserId();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const lim = limited(`v1:app:perf:${uid ?? ip}`, 6, 60_000);
    if (lim) return lim;
    /* 🆕 ٨٥٠ (مراجعةٌ خارجيّة) — `uid` يُقرأ من الرمز بلا تحقّقٍ من توقيعه، فرمزٌ مزوَّرٌ بمعرّفٍ جديدٍ في كلِّ نداءٍ يأخذ حدّاً جديداً.
       لسجلّ السرعة لا يهمّ؛ للعدّاد يهمّ — فالعدُّ تحت حدِّ العنوان وحدَه، والعلاماتُ تُكتب كما كانت */
    const countable = !limited(`v1:screens:${ip}`, 12, 60_000);
    let body: { marks?: unknown; version?: unknown; model?: unknown; lang?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("invalid_input");
    }
    if (!Array.isArray(body.marks)) return fail("invalid_input");
    const version = typeof body.version === "string" ? (/^[\w.]{1,16}$/.exec(body.version)?.[0] ?? "?") : "?";
    /* طرازُ الجهاز يحمل مسافاتٍ («SM-S918B» · «Pixel 7») — تُطوى ولا يُقبل غيرُ الحروف والأرقام */
    const model = typeof body.model === "string" ? body.model.replace(/[^\w-]+/g, "_").slice(0, 24) || "?" : "?";
    /* 🆕 D-1481 — لغةُ الواجهة المرسومة بعد الطراز (`… iPhone15_2 ar |`): كلمةٌ من اثنتين لا غير. نسخةٌ أقدمُ لا ترسلها
       فيبقى صفُّها كما كان (بلا خانةٍ ثالثة) — فالإصدارُ في أوّل الصفّ وحدَه ما يُفرَز به، واستعلاما القراءة أعلاه كما هما */
    const lang = body.lang === "ar" || body.lang === "en" ? ` ${body.lang}` : "";

    const parts: string[] = [];
    /* 🆕 المهمّة ٨٥٠ — علاماتُ الفتح نفسُها عدّادُ الشاشات: لا بناءَ للتطبيق ولا علامةَ جديدة (`core/screens.ts`) */
    const opened: string[] = [];
    let alert: LinkAlert | null = null;
    const fails: LinkFailInput[] = [];
    for (const raw of body.marks.slice(0, MAX_MARKS)) {
      const m = raw as { name?: unknown; ms?: unknown; extra?: unknown };
      if (typeof m?.name !== "string" || !(NAMES.has(m.name) || WEB_NAMES.has(m.name))) continue;
      if (typeof m.ms !== "number" || !Number.isFinite(m.ms) || m.ms < 0 || m.ms > 600_000) continue;
      const extra: string[] = [];
      if (m.extra && typeof m.extra === "object") {
        for (const [k, v] of Object.entries(m.extra as Record<string, unknown>)) {
          if (!EXTRA_KEYS.has(k)) continue;
          if (typeof v === "number" && Number.isFinite(v)) extra.push(`${k}=${Math.round(v)}`);
          else if (typeof v === "string" && WORD.test(v)) extra.push(`${k}=${v}`);
        }
      }
      parts.push(`${m.name}=${Math.round(m.ms)}${extra.length ? `(${extra.join(",")})` : ""}`);
      const screen = screenOfMark(m.name, m.extra as Record<string, unknown> | undefined);
      if (screen) opened.push(screen);
      /* 🆕 T836 — **مزامنةُ منصّةٍ فشلت على هاتف عضو ⇢ منبّهُ فشل الربط** (`core/linkAlert.ts`): النتيجةُ في العلامة أصلاً (T552)،
         فلا تحديثَ للتطبيق. واحدٌ للنداء: دفعةُ علاماتٍ لا تُطلق عشرةَ تنبيهات (والمفتاحُ يمنع التكرار في نافذته) */
      if (m.name === "nfx.sync" && !alert && m.extra && typeof m.extra === "object") alert = linkAlertOfSync(m.extra as Record<string, unknown>);
      /* 🆕 المهمّة ٩٨٠ — **وفشلُ الربط باسم صاحبه**: مزامنةٌ فشلت، أو نافذةُ دخولٍ أُغلقت قبل أن تكتمل (`core/linkFailures.ts`).
         ثلاثٌ للدفعة على الأكثر — والحالةُ المفتوحةُ الواحدةُ لكلِّ منصّةٍ تجمع المحاولات في القاعدة */
      if (m.name === "nfx.sync" && fails.length < 3 && m.extra && typeof m.extra === "object") {
        const f = linkFailureOfMark(m.extra as Record<string, unknown>, m.ms);
        if (f) fails.push(f);
      }
    }
    if (parts.length === 0) return ok({ done: true }, []);
    /* **لعضوٍ بجلسةٍ مُتحقَّقٍ من توقيعها وحدَه** (المراجعةُ المستقلّة): المسارُ مفتوحٌ للزائر، و`uid` أعلاه يُقرأ من الرمز بلا
       تحقّق (للحدّ وحدَه) — رمزٌ مزوَّرٌ كان سيرنّ في هاتف مدير. التحقّقُ هنا في الطريق النادر (علامةُ فشل) لا في كلِّ نداء */
    if (alert || fails.length) {
      const me = await getSessionUser();
      if (me && alert) notifyLinkFailure(alert);
      /* الهويّةُ من الجلسة المُتحقَّق منها وحدَها — لا من `uid` أعلاه (يُقرأ بلا تحقّق) */
      if (me && fails.length) {
        const ctx = { user: me.id, device: model === "?" ? null : model, version: version === "?" ? null : version, lang: lang ? (lang.trim() as "ar" | "en") : null };
        after(async () => {
          for (const f of fails) await recordLinkFailure(f, { ...ctx, hands: byHand(f.kind) });
        });
      }
    }

    /* القاعدةُ تقصّ النصَّ عند ٤٠٠ — فالدفعةُ تُقسَّم صفوفاً لا تُقصّ علامةٌ من وسطها */
    const head = `${APP_UA_TAG}${version} ${model}${lang} |`;
    const rows: string[] = [];
    let cur = head;
    for (const p of parts) {
      if (cur.length + 1 + p.length > ROW_CHARS && cur !== head) {
        rows.push(cur);
        cur = head;
      }
      cur += ` ${p}`;
    }
    rows.push(cur);
    /* 🆕 T785 — **الكتابةُ بعد الردّ** (`after`): كان الردُّ ينتظرها، فحين ازدحم Supabase بعد إصدار ٥ ديسمبر بقي هذا المسارُ
       ١١٢–٢١٧ ثانيةً بنداءٍ واحد، وعلاماتُ البطء تكثر حين يبطؤ التطبيق — فتزيد الزحامَ في أسوأ لحظة. ما يُكتب هو نفسُه */
    after(async () => {
      try {
        const supabase = await createServiceClient();
        for (const message of rows.slice(0, 4))
          await supabase.rpc("log_runtime_error", { p_route: "/app/perf", p_digest: `perf:${version}`, p_kind: "perf", p_message: message }).abortSignal(AbortSignal.timeout(WRITE_TIMEOUT_MS));
        /* 🆕 ٨٥٠ — عدّادُ الشاشات: اسمٌ ومنصّةٌ وعدد، و`uid` لاستبعاد حسابات الفريق وحدَه (لا يُكتب). قبل تشغيل الهجرة ٣١٣
           يفشل بصمتٍ بعد كتابة السجلّ، فلا يمسّ شيئاً */
        if (opened.length > 0 && countable)
          await supabase
            .rpc("bump_screen_opens", { p_platform: platformOfModel(model), p_screens: opened, p_user: uid ?? null })
            .abortSignal(AbortSignal.timeout(WRITE_TIMEOUT_MS));
      } catch {
        /* السجلُّ ليس شرطاً للردّ */
      }
    });
    return ok({ done: true }, []);
    /* D-1341 — يحتاجه من لم يُتمّ الترحيب: لا يُسأل عن الختم */
  }, { open: true });
}

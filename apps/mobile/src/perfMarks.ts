import { AppState, I18nManager } from "react-native";
import { File, Paths } from "expo-file-system";
import { launchT0 } from "./perf";
import { api, queryClient } from "./api";
import { session } from "./session";
import { BUILD_TAG } from "./ota";
import { MODEL } from "./device";
import { own } from "./ownSession";
/* 🆕 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٢أ) — ما كان تحت الإصبع لحظةَ النقرة الميتة (`touchTargets.ts`) */
import { targetsAt, touchStates } from "./touchTargets";

/**
 * ====== علاماتُ الأداء في الشاشات الأصليّة — Phase 11-F · F0 (D-1024) ======
 *
 * **لماذا**: كلُّ ما في Phase 11-F مبنيٌّ على قراءة الكود لا على قياس — الحاويةُ
 * لا تصل الهاتف، و`perfMs` لا يُنادى إلّا في `web.tsx` وبـ`console.log`. فالتطبيقُ
 * يقيس نفسَه على هاتف صاحبه ويرسل الأرقام، **فنعرف ما قبل F1 وما بعدها** بدل
 * أن نخمّن.
 *
 * 🔑 **ملفٌّ ثانٍ لا `perf.ts` نفسُه**: `perf.ts` يُستورد أوّلاً في `index.ts` كي
 * يكون صفرُ الساعة أوّلَ كودٍ يُقيَّم — واستيرادُ `api` هناك كان سيقيّم العميلَ
 * و`auth` وSupabase **قبل** أخذ الصفر فيكذب الرقم.
 *
 * ⚖️ **صفرُ هويّةٍ وصفرُ نصٍّ حرّ** (نهجُ D-881): الاسمُ من قائمةٍ ثابتةٍ يتحقّق
 * منها الخادم، والقيمُ أرقامٌ، و`tab`/`screen` من قوائمَ مغلقة. والإرسالُ مجمَّعٌ:
 * مرّةً كلَّ ٣٠ ثانية على الأكثر وعند نزول التطبيق إلى الخلفيّة — **قياسٌ يثقل
 * ما يقيسه قياسٌ فاسد.** وضياعُ دفعةٍ لا يُقلق أحداً.
 */
export type PerfName =
  | "library.open"
  | "library.shelf.open"
  | "library.flatgrid"
  | "tab.arm"
  | "discover.open"
  /* 🆕 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٣أ) — من تركيب «اكتشف» إلى أوّل إطارٍ فيه صفّ: ما تراه العين (`discover.open` تجديدٌ خلفه) */
  | "discover.paint"
  | "coldstart.library"
  /* 🆕 D-1118 — بطءُ صفحة العمل والمواسم يُقاس لا يُخمَّن */
  | "title.open"
  /* 🆕 D-1224 — من لمس البطاقة إلى أوّل التزامٍ لصفحة العمل */
  | "title.tap"
  | "season.open"
  /* Phase 11-K · K1 — خطُّ الأساس قبل نقل الإيماءات والتبويبات */
  | "home.open"
  | "coldstart.home"
  | "search.open"
  | "tab.switch"
  | "boot.fresh"
  /* 🆕 D-1128 — «قبل» K2: إطاراتُ السحب الضائعة · وعمرُ الرمز لحظةَ استلامه (ثوانٍ) */
  | "gesture.jank"
  /* 🆕 D-1334 — إطاراتُ التمرير الضائعة في «اكتشف» و«المكتبة» (العمودُ والصفوفُ الأفقيّة) — انظر `scrollSample` */
  | "scroll.jank"
  | "token.life"
  /* 🆕 D-1141 — انتظارُ الرمز من الصفحة: مدّتُه ونتيجتُه (`result=ok|none`) وجاهزيّةُ الصفحة (`ready=0|1`) */
  | "token.wait"
  /* 🆕 K4b — سكُّ جلسة التطبيق وتجديدُها بنفسه: المدّةُ ونتيجتُها (`result`/`why`) */
  | "session.mint"
  | "session.renew"
  /* 🆕 A-69 — رمزُ الوصول أُعيد من الحفظ عند الإقلاع (`ok`) أو لِمَ لم يُعد (`why`: nosession · none · expired · owner · read) */
  | "session.restore"
  /* 🆕 D-1152 — مراحلُ الدخول: نتيجةُ Google وتبادلِ الرمز (`auth.login`)، ثمّ وصولُ التسليم إلى الويب أو ارتدادُه
     إلى الترحيب (`auth.handoff`) — لتشخيص «أوّلُ محاولةٍ ترجع للترحيب» (ثلاثُ مرّاتٍ في تسجيلات ٢٧ سبتمبر) */
  | "auth.login"
  | "auth.handoff"
  /* 🆕 D-1350 — كم بقي ستارُ أنميشن الفتح (ms) ولماذا نزل (`why` = ready · cap) */
  | "open.hide"
  /* 🆕 1.14.1 — التحديثُ الهوائيُّ في أوّل فتحةٍ بعد التثبيت: ms من الإقلاع إلى القرار (`result` = applied · none · cap · err) */
  | "ota.first"
  /* 🆕 11-M · M1 — من تركيب «المجتمع» إلى أوّل رسمٍ فيه حمولة (`cached` كالرئيسيّة) */
  | "community.open"
  /* 🆕 11-M · M3 — شاشةُ النقاش ومنتقي الـGIF (خطّة §٥) */
  | "thread.open"
  | "gif.open"
  /* 🆕 M3-fix — رفعُ صورة النقاش: المدّةُ والنتيجةُ ومرحلةُ الفشل (بلاغُ خالد: السببُ كان يضيع) */
  | "thread.image"
  /* 🆕 11-N · N1 — من تركيب ملفّ الشخص الأصليّ إلى أوّل رسمٍ فيه حمولة (`cached`) */
  | "profile.open"
  /* 🆕 11-N · N4 — إحصاءاتُ العضو الأصليّة: من التركيب إلى أوّل رسمٍ فيه حمولة (`cached`) */
  | "stats.open"
  /* 🆕 11-M · M4 — «الرسائل» الأصليّة: من التركيب إلى أوّل رسمٍ فيه حمولة (`cached` · `tab`)، وقناةُ Realtime من الطلب
     إلى `SUBSCRIBED` أو سقوطِها (`result` · `why` حالُ القناة) — «تظهر خلال ثانيتين» يُقاس لا يُصدَّق (خطّة §٩) */
  | "messages.open"
  | "messages.live"
  /** 🆕 D-1465 — عمليّةُ صفحة الويب قُتلت (أندرويد: ذاكرة · iOS: انتهت) وأُعيد تحميلُها */
  | "web.gone"
  /* 🩺 D-1347 — الترحيبُ الأصليّ: رُفع (`welcome.show`، ms=0) / أُنزل (`welcome.hide`: ms مرفوعاً، `count` الخطوةُ التي
     كان عليها). إنزالٌ في الخطوة ١ بعد لحظةٍ عطل؛ في الخامسة بعد دقيقةٍ إتمام. */
  | "welcome.show"
  /* 🆕 ST-01 (أحمد ٣٠ نوفمبر «نضيف علامات قليلة») — كلُّ خطوةٍ يبلغها القادمُ الجديد في الترحيب: أين يتوقّف القمع */
  | "welcome.step"
  | "welcome.hide"
  /* 🩺 D-1348 — آخرُ الترحيب بزمنَيه: الختمُ في الخادم (`welcome.finish`) وجلبُ الرئيسيّة بعده (`welcome.home`، `result=none`
     = تجاوز السقف). يفصلان سببَ الثواني الثلاث في أوّل رئيسيّة. */
  | "welcome.finish"
  | "welcome.home"
  /* 🩺 D-1505 — تعليقُ خيط JS (بلاغُ أحمد وخالد ٢١ أكتوبر: «فجأة التطبيق يعلق… أحياناً يفك… أضغط عالدوك وأنا أتصفّح»).
     ms = مدّةُ الوقفة إن فكّت (`live=1`)، و٠ إن أُغلق التطبيقُ وهو واقف (`live=0` — تُرسل في الإقلاع التالي). انظر `startHangWatch` */
  | "js.hang"
  /* 🩺 R57 — لمسةٌ في منطقة الدوك لم تصل زرَّه (أحمد ٢١ أكتوبر بتسجيل: «مني قادر اضغط الدوك … فجأه يسير مني عارف متى بالضبط»):
     ms = الثواني منذ الإقلاع ×١٠٠٠ · `screen` التبويب · `src` = `dock` (وصلت الشريطَ ولم يُضغط زرّ) أو `over` (شيءٌ فوق الشريط أخذها)
     · `mom` = قائمةٌ كانت تتحرّك (أوّلُ لمسةٍ توقفها فقط — سلوكُ النظام). تُحذف مع الإصلاح */
  | "dock.miss"
  | "gesture.stuck"
  /* 🆕 المهمّة ٣٧٩ — البحثُ بالوصف من الضغطة إلى الجواب، ومراحلُ الخادم معه (بلاغُ mesho ١٢ نوفمبر: «بطيء جداً») */
  | "story.search"
  /* 🆕 المهمّة ٣٩٩ — نافذةُ إذن الإشعارات (أحمد ١٨ نوفمبر: «نفذ القياس»، بعد أن سجّل عضوان من الآيفون بلا جهازٍ للإشعارات
     ولم نعرف أظهرت لهما النافذةُ أم لا). `push.prompt` لحظةَ عرضِها (ms=0) و`push.answer` حين يُجاب عنها (ms = كم بقيت
     أمامه · `result` granted · denied · none). عرضٌ بلا جواب = أُغلق التطبيقُ والنافذةُ مفتوحة. `src` = auto (بعد الترحيب
     أو أوّلَ فتحٍ بعد التحديث) · user (صفُّ الإعدادات). بلا هويّة (D-881): تعدّ ولا تسمّي */
  | "push.prompt"
  | "push.answer"
  /* 🩺 T542 — خروجٌ محلّيّ: `why` الطريقُ (انظر `OutWhy` في `session.ts`) · `live` الجلسةُ المملوكةُ محفوظةٌ لحظتَه ·
     `result`/`src` آخرُ سكٍّ أو تجديدٍ قبله (`never` = لم يقع في التشغيلة) · `cago` ثوانٍ منذ ذاك · `ago` ثوانٍ منذ الإقلاع. ms=0 */
  | "session.out"
  /* 🩺 T634 — ضغطةٌ على الصورة لم تُظهر القائمةَ الجانبيّة (تسجيلُ أحمد ٢٩ نوفمبر): ms = من الضغطة إلى ظهورها (٠ لم تظهر خلال ٨ث) ·
     `src` الجذر · `me` «من أنا» حاضرة · `mnt` اللوحُ مركَّب · `tok` رمزُ الوصول في الذاكرة · `file` حالُ ملفّ الكاش · `dp` موضعُ
     اللوح · `ago` ثوانٍ منذ الإقلاع. لا شيءَ حين تنجح — انظر `drawer/probe.ts` */
  | "drawer.miss"
  /* 🆕 T643 — التقويم: من الفتح (أو ضغط شهر) إلى رسم الشهر المطلوب؛ `src` open · month، و`cached` ١ = من الذاكرة */
  | "calendar.open"
  /* 🆕 المهمّة ٦٧٤ — فتحُ «الربط» إلى أوّل رسمٍ بحالها */
  | "links.open"
  /* 🆕 T552 — مزامنةُ نتفليكس: مدّتُها ونتيجتُها وأعدادُها — فشلٌ صامتٌ يُقرأ هنا لا يُخمَّن */
  | "nfx.sync"
  /* 🆕 المهمّة ٨٥٠ — وصلَ العضوُ إلى تبويبٍ أوّلَ مرّةٍ في هذا التشغيل (ms=0، `tab`): عدّادُ الشاشات. `library.open` و`discover.open`
     تُطلقان من التركيب المسبق في الخلفيّة (٩٧٪ و٩٤٪ منها `pre:1`) فلا تقولان إنّ أحداً فتحهما، و`tab.switch` من ضغطة الدوك وحدها
     (السحبُ لا يمرّ بها) — فهذه تُطلق من `tabLanded` نفسِها: الدوك والسحبُ والرابطُ كلُّها */
  | "tab.land"
  /* 🆕 المهمّة ٨٦٢ — رحلةُ الطلب الأوّل للملفّ الشخصيّ (الخفيف): ms = الرحلةُ على الجوال، و`srv` حصّةُ الخادم ومراحلُه `sau` `swv` `snm`
     — مثلُ ما يحمله `title.open` من الشبكة. علامةٌ مستقلّةٌ لا حقلٌ في `profile.open` لأنّ شاشةَ الملفّ محجوزةٌ لمهمّةٍ أخرى؛ والاثنتان
     في الدفعة نفسِها، فـ`profile.open − profile.net` = رسمُ الجوال. `src`: `open` فتحُ ملفّ · `warm` تسخينُ الرئيسيّة لملفّ صاحبها (لا ينتظره أحد) · `acct` حسابُ Loopz · `refetch` تجديدُ خفيفةٍ في الكاش */
  | "profile.net";

type Extra = Record<string, number | string>;
type Mark = { name: PerfName; ms: number; extra?: Extra };

const FLUSH_MS = 30_000;
const MAX_BUFFER = 40;

let buffer: Mark[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let lastFlush = 0;

function flush() {
  /* مجاميعُ التمرير تنزل إلى الدفعة قبل إرسالها (D-1334) — قبل مسح المؤقّت، فما يضبطه `mark` هنا يُمسح معه */
  drainScroll();
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (buffer.length === 0) return;
  const marks = buffer;
  buffer = [];
  lastFlush = Date.now();
  /* 🔴 D-1141 — **يُرسل بلا رمزٍ إن غاب** (كان ينتظره): الدفعةُ كانت تبقى في الذاكرة حتى يصل رمز، والذاكرةُ
     ٤٠ علامةً يُرمى أقدمُها — فجهازُ خالد لم يرسل شيئاً ١٣ ساعةً وهو يستخدم التطبيق، و«٧ سحبات» كانت ما نجا
     لا ما حدث. **والقياسُ المفقودُ منحاز**: ينجو ما وقع والرمزُ حاضر، وتلك أسرعُ اللحظات. العلاماتُ بلا هويّة
     أصلاً (D-881)، والخادمُ يحدّ الزائرَ بعنوانه. ولا يطلب رمزاً لأجل قياس (`auth` = ما في الذاكرة الآن). */
  /* 🆕 D-1481 — **لغةُ الواجهة المرسومة** (`ar`/`en`): أعطالُ الآيفون بالعربيّ (D-1471…D-1478) كانت في الاتّجاه وحده،
     والصفُّ بلا لغةٍ لا يفرّق جهازَ مشعل بالعربيّ عنه بالإنجليزيّ. تُؤخذ من `I18nManager.isRTL` لا من اللغة المختارة: هذا
     ما رُسم فعلاً، وتبديلُ اللغة يعيد تحميلَ التطبيق فيتطابقان. كلمةٌ من اثنتين — لا هويّةَ فيها (D-881) */
  const lang = I18nManager.isRTL ? "ar" : "en";
  void api("/api/v1/app/perf", { method: "POST", body: { marks, version: BUILD_TAG, model: MODEL, lang }, auth: session.has() }).catch(() => {});
}

export function mark(name: PerfName, ms: number, extra?: Extra) {
  if (!Number.isFinite(ms) || ms < 0) return;
  /* 🆕 D-1229 — «اكتشف» المركَّبةُ مخفيّةً تقيس `discover.open` بلا عينٍ تنتظر: تُعلَّم كي لا تُخلط بفتحٍ ظاهر */
  if ((name === "discover.open" || name === "discover.paint") && preloaded.has("news") && !landedOnce.has("news")) extra = { ...extra, pre: 1 };
  /* 🆕 D-1246 — و«المكتبة» المركَّبةُ مسبقاً كذلك */
  if (name === "library.open" && preloaded.has("library") && !landedOnce.has("library")) extra = { ...extra, pre: 1 };
  if (buffer.length >= MAX_BUFFER) buffer.shift();
  buffer.push({ name, ms: Math.round(ms), ...(extra ? { extra } : {}) });
  /* 🩺 D-1548 — **شهودُ اللمسات الميتة والتعليق تُرسل حالاً** (تسجيلُ أحمد ١٥:١٨: الدوكُ ميّتٌ ٤ ثوانٍ في «اكتشف ← أنمي»
     ثمّ نُفّذت الضغطاتُ متتابعةً — والدفعةُ التي فيها تلك اللحظةُ لم تصل قطّ). بعد ثانيةٍ ونصف لا ثلاثين: ما يقع متتابعاً
     يخرج معاً، والحدُّ في الخادم (٦ في الدقيقة) لا يُبلغ. تُحذف مع المسابر */
  if (URGENT.has(name)) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, URGENT_MS);
  } else arm();
}
/* 🆕 المهمّة ٣٩٩ — ونافذةُ الإشعارات كذلك: من يغلق التطبيقَ وهي أمامه لا تنتظره دفعةُ الثلاثين ثانية */
/* 🩺 T542 — والخروجُ كذلك: التشغيلةُ التي خرجت قد تُغلق بعده بلحظة، وما قبله في الدفعة (تجديدٌ تعثّر) يخرج معه */
const URGENT = new Set<PerfName>(["dock.miss", "js.hang", "gesture.stuck", "push.prompt", "push.answer", "session.out", "nfx.sync", "drawer.miss"]);
const URGENT_MS = 1_500;
/** مؤقّتُ الدفعة التالية — يضبطه أوّلُ ما ينتظر الإرسال (علامةٌ أو مجموعُ تمرير) */
function arm() {
  if (!timer) timer = setTimeout(flush, Math.max(2_000, FLUSH_MS - (Date.now() - lastFlush)));
}

/**
 * ====== إطاراتُ التمرير الضائعة (`scroll.jank`) — D-1334 ======
 * **لماذا**: بلاغُ أحمد ٩ أكتوبر ٢٠٢٦: «الإيماءاتُ على سامسونج أفضلُ جدّاً من آيفون» — و`gesture.jank` لا يقيس إلّا
 * السحبَ بين التبويبات. التمريرُ نفسُه (عمودُ الصفحة والصفوفُ الأفقيّة) هو أكثرُ ما تلمسه اليد، ولا رقمَ عنه.
 *
 * 🔑 **مجموعٌ لا علامةٌ لكلِّ تمريرة**: المستخدمُ يمرّر عشراتِ المرّات في الدقيقة والدفعةُ ٤٠ علامة — علامةٌ لكلِّ
 * تمريرةٍ كانت ستطرد كلَّ قياسٍ آخر من الذاكرة. فكلُّ (شاشة · تبويب · اتّجاه) يجمع تمريراتِه ويخرج **علامةً واحدةً
 * مع كلِّ دفعة**.
 *
 * القيمةُ في خانة `ms` **عددُ الإطارات الضائعة على خيط الواجهة** (الخيطُ الذي يحرّك التمرير) بميزانيّة 60Hz نفسِها
 * التي يعدّ بها `gesture.jank` — فالرقمان يُقارنان، والجهازان يُقارنان مهما اختلف معدّلُ شاشتيهما. ومعها:
 * - `src` — `v` عمودُ الصفحة · `h` صفٌّ أفقيّ.
 * - `count` — كم تمريرةً في المجموع · `dur` — مدّتُها كلُّها (ms، من لمس الإصبع إلى وقوف الانزلاق).
 * - `drop` — إطاراتٌ ضاعت على خيط JS في المدّة نفسِها: كبيرٌ مع `ms` صغير = JS مشغولٌ والعينُ لا ترى.
 * - `worst` — أطولُ فجوةٍ بين إطارين (ms): وقفةٌ واحدةٌ طويلةٌ تُرى أكثرَ من إطاراتٍ متفرّقة.
 * - `fps` — الإطاراتُ المرسومةُ فعلاً في الثانية: ~١٢٠ على شاشة 120Hz و~٦٠ على 60Hz — يقول معدّلَ الشاشة
 *   الفعليَّ للتطبيق بلا سؤالٍ عن الطراز.
 */
type ScrollAcc = { screen: string; src: "v" | "h"; tab?: string; ui: number; js: number; dur: number; n: number; worst: number; frames: number };
const scrollAcc = new Map<string, ScrollAcc>();
export function scrollSample(s: { screen: string; src: "v" | "h"; tab?: string; ui: number; js: number; dur: number; worst: number; frames: number }) {
  if (!Number.isFinite(s.dur) || s.dur < 120) return;
  const key = `${s.screen}|${s.tab ?? ""}|${s.src}`;
  const a = scrollAcc.get(key);
  if (a) {
    a.ui += s.ui;
    a.js += s.js;
    a.dur += s.dur;
    a.n += 1;
    a.frames += s.frames;
    if (s.worst > a.worst) a.worst = s.worst;
  } else scrollAcc.set(key, { screen: s.screen, src: s.src, tab: s.tab, ui: s.ui, js: s.js, dur: s.dur, n: 1, worst: s.worst, frames: s.frames });
  arm();
}
function drainScroll() {
  if (scrollAcc.size === 0) return;
  const all = [...scrollAcc.values()];
  scrollAcc.clear();
  for (const a of all)
    mark("scroll.jank", a.ui, {
      screen: a.screen,
      ...(a.tab ? { tab: a.tab } : {}),
      src: a.src,
      count: a.n,
      dur: Math.round(a.dur),
      drop: a.js,
      worst: Math.round(a.worst),
      fps: Math.round((a.frames * 1000) / a.dur),
    });
}

/** علامةٌ بطرفين: تُفتح الآن وتُغلق مرّةً واحدة — نداءٌ ثانٍ للإغلاق لا يكتب شيئاً */
export function span(name: PerfName, extra?: Extra): (more?: Extra) => void {
  const t0 = performance.now();
  let done = false;
  return (more) => {
    if (done) return;
    done = true;
    mark(name, performance.now() - t0, extra || more ? { ...extra, ...more } : undefined);
  };
}

/** «بعد أن تُرسم»: إطاران بعد الالتزام — الأوّلُ يُنهي التخطيط والثاني يصل الشاشة */
export function afterPaint(fn: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

/** الإقلاعُ البارد إلى أوّل شاشةٍ أصليّة — يُكتب مرّةً في عمر العمليّة */
let coldDone = false;
export function coldStartOnce(name: "coldstart.library" | "coldstart.home") {
  if (coldDone) return;
  coldDone = true;
  mark(name, performance.now() - launchT0);
}
/** شاشةٌ أصليّةٌ أخرى فُتحت أوّلاً ⇒ الإقلاعُ لم يعد «إلى المكتبة» فلا يُسجَّل */
export function coldStartVoid() {
  coldDone = true;
}

/* D-1125 — الدفعةُ لا تُرسل بلا رمز (القياسُ لا يستحقّ طلبَ رمزٍ من الـWebView)، فكانت تبقى معلّقةً
   إلى علامةٍ تالية — ولم تصل من 1.11.15 علامةٌ واحدة. تُرسل الآن لحظةَ يعود الرمز. */
session.subscribe(() => {
  /* D-1128 — عمرُ الرمز الذي وصل للتوّ (إن وصل): الرقمُ في خانة `ms` وهو ثوانٍ، والسالبُ لا يُكتب */
  const life = session.takeLife();
  if (life !== null) mark("token.life", Math.max(0, life));
  if (buffer.length > 0 && session.has()) flush();
});
/* 🆕 D-1141 — كلُّ طلبِ رمزٍ مرّةً: كم انتظر، وهل وصل، وهل كانت الصفحةُ جاهزة */
session.onWait((ms, extra) => mark("token.wait", ms, extra));
/* 🆕 K4b — الجلسةُ المملوكة: كلُّ سكٍّ وكلُّ تجديدٍ مرّةً (بلا رمزٍ في العلامة — مدّةٌ ونتيجةٌ وسبب) */
/* 🩺 T542 — آخرُ سكٍّ أو تجديدٍ قبل الخروج: «تجديدٌ تعثّر بالشبكة ثمّ خروج» نمطُ ٢٣ نوفمبر، فيُقرأ من صفٍّ واحد */
let lastOwn: { result: string; src: string; at: number } | null = null;
own.onEvent((name, ms, extra) => {
  mark(name, ms, extra);
  if (name !== "session.restore") lastOwn = { result: extra.result, src: extra.why ?? extra.src ?? name.slice(8), at: performance.now() };
});
session.onOut((why, stored) => {
  const now = performance.now();
  mark("session.out", 0, {
    why,
    live: stored,
    result: lastOwn?.result ?? "never",
    ...(lastOwn ? { src: lastOwn.src, cago: Math.round((now - lastOwn.at) / 1000) } : {}),
    ago: Math.round((now - launchT0) / 1000),
  });
});

/**
 * ====== إطاراتُ السحب الضائعة (`gesture.jank`) — D-1128، «قبل» K2 ======
 * من قفل الإيماءة إلى رفع الإصبع — **المرحلةُ التي يحرّكها JS اليوم** (`pos.setValue` في كلِّ حركة)؛
 * الطيرانُ بعد الرفع على السائق الأصليّ فلا يُعدّ. كلُّ إطارٍ على خيط JS تجاوز ١٫٥ ضعفِ **ميزانيّة
 * 60Hz** (١٦٫٧ms) يُحسب بما فاته: فجوةُ ٥٠ms = إطاران ضائعان. الميزانيّةُ ثابتةٌ لا تُقاس من الشاشة
 * كي تبقى الأرقامُ قابلةً للمقارنة بين الأجهزة والإصدارات.
 * القيمةُ في خانة `ms` هي **عددُ الإطارات**، و`dur` مدّةُ السحب. بعد K2 يُقاس الشيءُ نفسُه على خيط
 * الواجهة (الخيطُ الذي يحرّك اللوحَ حينها) بالاسم نفسِه — فالمقارنةُ «إطارٌ رآه الإصبعُ ضاع».
 */
const FRAME_MS = 1000 / 60;
export function jankStart(extra: Extra): () => void {
  let raf = 0;
  let last = performance.now();
  const t0 = last;
  let dropped = 0;
  let live = true;
  const tick = (now: number) => {
    if (!live) return;
    const gap = now - last;
    last = now;
    if (gap > FRAME_MS * 1.5) dropped += Math.round(gap / FRAME_MS) - 1;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    if (!live) return;
    live = false;
    cancelAnimationFrame(raf);
    const dur = performance.now() - t0;
    /* نقرةٌ قُفلت ثمّ رُفعت فوراً لا تقول شيئاً عن السحب */
    if (dur >= 120) mark("gesture.jank", dropped, { ...extra, dur: Math.round(dur) });
  };
}

/**
 * ====== ضغطةُ تبويب ⇒ الشاشةُ مرسومة (`tab.switch`) ======
 * الشريطُ يسجّل الوجهةَ ووقتَها، والشاشةُ الجذرُ تعلن وصولَها بعد أوّل رسم. وصولٌ لا
 * يطابق الوجهة (رجوعٌ، أو بابٌ ويبيّ) لا يُكتب — ولا ضغطةٌ أقدمُ من ١٠ ثوانٍ.
 *
 * 🆕 D-1208 — **الرقمُ مقسومٌ على مراحله** (قياسٌ لا يغيّر سلوكاً): بعد K3a بقي الوسيطُ ١٢٠–٢٥٠ms بدل ~٢٠
 * المتوقَّعة، وحتى «البحث» — أخفُّ الجذور — لا ينزل عن ~١٠٠. كلفةٌ ثابتةٌ في كلِّ تبديل لا نعرف مكانَها،
 * وإصلاحٌ قبل معرفته تخمين (D-152). فالعلامةُ نفسُها تحمل الآن:
 * - `from` — التبويبُ المتروك: تجميدُه وآثارُ مغادرته جزءٌ من الثمن، وقد يكون «من اكتشف» هو الثقيل لا «إلى اكتشف».
 * - `go` — من الضغطة إلى عودة نداء التنقّل: عملُ JS المتزامن في الضغطة نفسِها.
 * - `focus` — من الضغطة إلى تأثير الظهور في الوجهة: فكُّ التجميد ورسمُ ما تراكم وهو مخفيّ والالتزام.
 *   والباقي (`ms − focus`) إطارا الرسم بعد الظهور ومعهما ما أطلقه الظهورُ نفسُه (التجديدُ عند العودة).
 * - `drop` — إطاراتٌ ضاعت على خيط JS في النافذة كلِّها (ميزانيّةُ 60Hz كـ`gesture.jank`): رقمٌ كبير = الخيطُ
 *   مشغول، وصفرٌ مع زمنٍ طويل = الانتظارُ خارج JS (الجسر أو خيطُ الواجهة) — والعلاجان مختلفان.
 * - `cached` — ١ إن سبق أن وصل هذا التبويبُ في عمر العمليّة (يُفكّ تجميدُه)، و٠ لأوّل وصول (يُركَّب من الصفر
 *   بـ`lazy`) — كي لا يختلط التركيبُ الأوّل بكلفة التبديل. (مجموعةٌ أُعيد تركيبُها تحت بابٍ ويبيّ تُقرأ `1` خطأً — نادرةٌ بعد K3b.)
 * الساعةُ تبدأ من `onPress` (رفعُ الإصبع) كما كانت، فالأرقامُ تُقارن بما قبلها.
 */
/* 🗑️ D-1272 — **عدّاداتُ الرسم سقطت** (`first` · `roots` · `panes` · `rails` · `cards` · `live` · `marq` — D-1218/D-1230):
   أجابت سؤالَها (اكتشف والمكتبة لا تعيدان رسمَ صفوفهما في التبديل؛ ٨٨ من ١٠٣ رجعةٍ للمكتبة بلا رسمٍ واحد) وأغلق أحمد
   بندَها في ٤ أكتوبر ٢٠٢٦: «أغلقه واحذف العدّادات». العلامةُ تبقى بزمنها ومراحلها (`from` · `go` · `focus` · `drop` ·
   `cached` · `pre`). */
let pendingTab: { to: string; from: string; t0: number; go?: number; focus?: number; stopFrames: () => number } | null = null;
/** عدّادُ إطاراتٍ ضائعة يعمل حتى يُطلب رقمُه — نسخةُ `jankStart` بلا حدِّ مدّةٍ ولا علامة */
export function frameCounter(): () => number {
  let raf = 0;
  let last = performance.now();
  let dropped = 0;
  let live = true;
  const tick = (now: number) => {
    if (!live) return;
    const gap = now - last;
    last = now;
    if (gap > FRAME_MS * 1.5) dropped += Math.round(gap / FRAME_MS) - 1;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    if (live) {
      live = false;
      cancelAnimationFrame(raf);
    }
    return dropped;
  };
}

/**
 * 🆕 D-1230 — **آخرُ تبويبٍ غادره الشريط** (لا يُمسح عند الوصول كـ`pendingTab`): غيابُ الشاشة بتبديل تبويبٍ غيرُ غيابها
 * تحت صفحةٍ مدفوعة — الأوّلُ يجمّدها المتنقّلُ بنفسه (`freezeOnBlur`)، والثاني لا. `rowSight` يسأل هنا كي لا يُطفئ ويُشعل
 * أسماءَ المكتبة الماشية مع كلِّ تبديل.
 */
let lastLeft: { from: string; at: number } | null = null;
export function tabLeaving(key: string): boolean {
  return !!lastLeft && lastLeft.from === key && performance.now() - lastLeft.at < 1000;
}

export function tabPressed(to: string, from: string) {
  hangAct(`dock.${to}`);
  pendingTab?.stopFrames();
  if (to !== from) lastLeft = { from, at: performance.now() };
  /* ضغطةُ التبويب الظاهر لا تنقل ولا تُعلن وصولاً — لا شيءَ يُقاس، ولا عدّادٌ يدور بلا نهاية */
  if (to === from) {
    pendingTab = null;
    return;
  }
  pendingTab = { to, from, t0: performance.now(), stopFrames: frameCounter() };
}
/** نداءُ التنقّل عاد (الشريطُ يستدعيها بعد `onGo`/`navigate`) */
export function tabGone() {
  const p = pendingTab;
  if (p && p.go === undefined) p.go = performance.now() - p.t0;
}
const landedOnce = new Set<string>();
/** 🆕 D-1229 — تبويباتٌ رُكّبت مسبقاً في الخلفيّة قبل أوّل زيارة: أوّلُ وصولٍ لها يُعلَّم `pre:1` ليُقارَن بالبارد الحقيقيّ */
const preloaded = new Set<string>();
export function tabPreloaded(key: string) {
  preloaded.add(key);
}
/** التبويبُ زِيرَ في هذه الجلسة؟ (لا معنى لتركيبٍ مسبقٍ لشاشةٍ رُكّبت) */
export const tabSeen = (key: string) => landedOnce.has(key);
export function tabLanded(key: string) {
  const p = pendingTab;
  const seen = landedOnce.has(key);
  landedOnce.add(key);
  /* ٨٥٠ — مرّةً لكلِّ تبويبٍ في التشغيل: الرجوعُ إليه بعدها ليس زيارةً جديدةً في العدّاد (كما في الموقع: مرّةً للجلسة) */
  if (!seen) mark("tab.land", 0, { tab: key });
  hangScreen = key;
  if (!p || p.to !== key) return;
  pendingTab = null;
  p.focus = performance.now() - p.t0;
  afterPaint(() => {
    const ms = performance.now() - p.t0;
    const drop = p.stopFrames();
    if (ms >= 10_000) return;
    const extra: Extra = {
      tab: key,
      from: p.from,
      ...(p.go !== undefined ? { go: Math.round(p.go) } : {}),
      focus: Math.round(p.focus ?? ms),
      drop,
      cached: seen ? 1 : 0,
      ...(!seen && preloaded.has(key) ? { pre: 1 } : {}),
    };
    mark("tab.switch", ms, extra);
  });
}
/* ضغطةٌ لم تصل (بابٌ ويبيّ اعترضها، أو رجوع) لا تُبقي عدّادَ الإطارات حيّاً: يُطفأ بعد ١٠ ثوانٍ كحدِّ العلامة */
setInterval(() => {
  const p = pendingTab;
  if (p && performance.now() - p.t0 > 10_000) {
    p.stopFrames();
    pendingTab = null;
  }
}, 10_000);

/**
 * ====== من الإقلاع إلى أوّل بياناتٍ حيّة (`boot.fresh`) ======
 * الكاشُ المحفوظ يرسم الشاشةَ قبل الشبكة، فـ`home.open` وحدَه لا يقول متى صارت
 * البياناتُ حقيقيّة. أوّلُ استعلامٍ ينجح من الشبكة (لا من الاستعادة — تلك `setState`
 * لا `success`) هو اللحظة — وهو المقياسُ الذي تُحكم به K4.
 */
let freshDone = false;
/* 🩺 A-101 (المدقّق ٤ ديسمبر) — الساعةُ تجري والتطبيقُ في الخلفيّة، فإقلاعٌ نزل إلى الخلفيّة (أو بدأ فيها) قبل أوّل بياناتٍ
   يُحسب كلُّه انتظاراً (صفّان بـ٤٠ ثانية بلا أيِّ عطلٍ شبكيّ). `bg=1` يفصل هذه الصفوف عن البطء الحقيقيّ؛ قياسٌ فقط.
   `background` وحدَها لا `inactive`: الأخيرةُ تمرّ في iOS عند الإقلاع وسحب الإشعارات دون أن يغيب التطبيق */
let freshBg = AppState.currentState === "background";
const bgSub = AppState.addEventListener("change", (s) => {
  if (s === "background") freshBg = true;
});
const unsubFresh = queryClient.getQueryCache().subscribe((e) => {
  if (freshDone || e.type !== "updated" || e.action.type !== "success" || e.action.manual) return;
  freshDone = true;
  mark("boot.fresh", performance.now() - launchT0, freshBg ? { bg: 1 } : undefined);
  bgSub.remove();
  queueMicrotask(unsubFresh);
});

AppState.addEventListener("change", (s) => {
  if (s !== "active") flush();
});

/**
 * ====== مسجّلُ التعليق (`js.hang`) — D-1505 ======
 * **لماذا**: بلاغُ أحمد ٢١ أكتوبر (أندرويد، وآيفونُ أحمد الثبيتي): التطبيقُ يعلق فجأةً حتى يُغلق، وأحياناً يفكّ، وغالباً بعد
 * ضغطة الدوك أثناء التصفّح. `tab.switch` رأى على الآيفون وقفاتِ JS من ٢ إلى ٩ ثوانٍ منذ ١٦ أكتوبر (`drop` حتى ٥٣٢ إطاراً)
 * — **ولم يرَ أندرويد شيئاً**: الدفعةُ تُرسل كلَّ ٣٠ ثانية، والتطبيقُ الذي يُغلق وهو واقف يأخذ قياسَه معه. و`tab.switch` يُسقط
 * أصلاً كلَّ تبديلٍ تجاوز ١٠ ثوانٍ. فالتشخيصُ يحتاج شاهداً يبقى بعد الإغلاق.
 *
 * 🔑 **نبضٌ على القرص**: كلَّ نصف ثانيةٍ والتطبيقُ أمامك يُكتب ملفٌّ صغير (الوقت · الشاشة · آخرُ ضغطة · هل كان يمرّر). خيطُ JS
 * الواقفُ لا يكتب، فالملفُّ يحفظ آخرَ لحظةٍ قبل الوقفة:
 * - **وقفةٌ فكّت**: النبضُ التالي يرى فجوةً ≥ ٣ ثوانٍ ⇒ `js.hang` بمدّتها (`live=1`).
 * - **أُغلق وهو واقف**: الإقلاعُ التالي يجد آخرَ نبضٍ «أمامك» (`fg=1`) بلا نزولٍ إلى الخلفيّة ⇒ `js.hang` بـ`live=0` و`ms=0`
 *   (المدّةُ لا تُعرف). الإغلاقُ العاديّ يمرّ بالخلفيّة (أو `inactive` في مبدّل iOS) فيُكتب `fg=0` قبله ولا يُحسب.
 * - الامتدادات: `screen` آخرُ تبويبٍ وصل · `act` آخرُ ضغطة (`dock.<tab>`) · `ago` من الضغطة إلى بداية الوقفة (ms) ·
 *   `mom` = ١ إن كانت الصفحةُ تُمرَّر لحظةَ الضغطة (`noteScroll` من `ChromeHide`).
 * ⚖️ قياسٌ فقط: كلُّ فشلٍ صامتٌ ويطفئ المسجّلَ للعمليّة. إعادةُ تحميلٍ يطلبها التطبيقُ نفسُه (اللغة · حجمُ الخط) قد تُقرأ
 *   `live=0` كاذبة — نادرةٌ ومعروفةُ الوقت. يُحذف حين يُعرف السببُ ويُصلح.
 */
const HANG_BEAT_MS = 500;
const HANG_MIN_MS = 3_000;
let hangScreen = "";
let hangActName = "";
let hangActAt = 0;
let hangActMom = 0;
let lastScrollAt = 0;
let hangOff = false;
/* ====== 🩺 R57 — `dock.miss` ======
 * الدوكُ المركَّزُ يعلن مستطيلَه في النافذة (`dockArea`)، والجذرُ يرى كلَّ لمسة (`rootTouch`)، والشريطُ نفسُه يرى ما وصله (`dockTouched`)
 * والزرُّ ما ضُغط (`dockPressIn`). لمسةٌ داخل المستطيل بلا ضغطةٍ خلال ٤٥٠ms ⇒ علامة. أرقامٌ في الذاكرة؛ لا شيءَ يُكتب لمسةً لمسة */
/* القياسُ لحظةَ اللمسة لا عند التركيب: الشريطُ يهبط مع التمرير (الكسوةُ الذكيّة) فمستطيلٌ محفوظٌ يكذب */
/* 🆕 المهمّة ٣١٩ — والارتفاعُ مع الحافّة: `dy`/`dh` يفرّقان شريطَ الحشوة فوق الأزرار وتحتها عن الفجوة بينها */
let dockMeasure: ((cb: (top: number, height: number) => void) => void) | null = null;
let dockTouchAt = 0;
let dockPressAt = 0;
let dockMissAt = 0;
export function dockArea(measure: ((cb: (top: number, height: number) => void) => void) | null) {
  dockMeasure = measure;
}
export function dockTouched() {
  dockTouchAt = Date.now();
}
export function dockPressIn() {
  dockPressAt = Date.now();
}
export function rootTouch(y: number, x = -1) {
  const measure = dockMeasure;
  if (!measure) return;
  const at = Date.now();
  measure((top, height) => {
    if (!(top > 0) || y < top) return;
    setTimeout(() => {
    if (dockPressAt >= at - 50) return;
    /* لمسةٌ واحدةٌ في الثانية تكفي — النقرُ المتكرّرُ على شريطٍ لا يستجيب لا يملأ الدفعة */
    if (at - dockMissAt < 1_000) return;
    dockMissAt = at;
    const base = { screen: hangScreen || "?", src: dockTouchAt >= at - 50 ? "dock" : "over", mom: at - lastScrollAt < 400 ? 1 : 0 };
    /* 🆕 المهمّة ٣١٩ — موضعُ النقرة من الدوك (`x` · `dy` من حافّته · `dh` ارتفاعُه) وما كان فوقه بحسب JS (`hit`) والأرقامُ
       الحيّة (`dp` موضعُ القائمة الجانبيّة ٠..١٠٠). القياسُ بعد أن تقرّر أنّها ميتة — لا شيءَ في مسار اللمس */
    targetsAt(x, y, (hit) => {
      /* 🆕 D-1536 — ثوانٍ لا ms: الخادمُ يرفض ms > ٦٠٠٠٠٠ فكانت كلُّ علامةٍ بعد الدقيقة العاشرة من الإقلاع تسقط */
      mark("dock.miss", Math.round((performance.now() - launchT0) / 1000), {
        ...base,
        x: Math.round(x),
        dy: Math.round(y - top),
        dh: Math.round(height),
        hit,
        ...touchStates(),
      });
    });
    }, 450);
  });
}
/** من `ChromeHide.onScroll`: آخرُ حدث تمرير (رقمٌ في الذاكرة — لا شيءَ آخرُ في مسار التمرير) */
export function noteScroll() {
  lastScrollAt = Date.now();
}
function hangAct(name: string) {
  hangActName = name;
  hangActAt = Date.now();
  hangActMom = hangActAt - lastScrollAt < 250 ? 1 : 0;
}
const hangFile = () => new File(Paths.document, "hang-beat.json");
type HangBeat = { t?: number; fg?: number; screen?: string; act?: string; actAt?: number; mom?: number };
/** حالُ اللحظة: آخرُ تبويبٍ وآخرُ ضغطة */
const hangNow = (): HangBeat => ({ screen: hangScreen, act: hangActName, actAt: hangActAt, mom: hangActMom });
function hangWrite(fg: 0 | 1, t: number) {
  if (hangOff) return;
  try {
    const f = hangFile();
    if (!f.exists) f.create();
    f.write(JSON.stringify({ ...hangNow(), t, fg }));
  } catch {
    hangOff = true;
  }
}
function hangExtra(start: number, live: 0 | 1, b: HangBeat): Extra {
  const word = (v: unknown) => (typeof v === "string" && /^[\w.-]{1,16}$/.test(v) ? v : "");
  const screen = word(b.screen);
  const act = word(b.act);
  const ago = typeof b.actAt === "number" && b.actAt > 0 ? start - b.actAt : -1;
  return {
    live,
    ...(screen ? { screen } : {}),
    ...(act ? { act } : {}),
    /* ضغطةٌ قبل دقيقةٍ ليست سببَ الوقفة — لا تُذكر */
    ...(act && ago >= 0 && ago < 60_000 ? { ago: Math.round(ago), mom: b.mom ? 1 : 0 } : {}),
  };
}
let hangStarted = false;
/** يُنادى مرّةً عند تحميل الوحدة: يقرأ نبضَ العمليّة السابقة ثمّ يبدأ النبض */
function startHangWatch() {
  if (hangStarted) return;
  hangStarted = true;
  void (async () => {
    try {
      const f = hangFile();
      if (f.exists) {
        const b = JSON.parse(await f.text()) as HangBeat;
        if (b.fg === 1 && typeof b.t === "number") mark("js.hang", 0, hangExtra(b.t, 0, b));
      }
    } catch {
      /* ملفٌّ تالف: يُكتب فوقه */
    }
    let last = Date.now();
    let fg = AppState.currentState === "active";
    hangWrite(fg ? 1 : 0, last);
    AppState.addEventListener("change", (st) => {
      const now = Date.now();
      fg = st === "active";
      last = now;
      /* النزولُ يُكتب فوراً: إغلاقٌ عاديٌّ بعده لا يُقرأ تعليقاً */
      hangWrite(fg ? 1 : 0, now);
    });
    setInterval(() => {
      if (hangOff) return;
      const now = Date.now();
      const gap = now - last;
      if (fg && gap >= HANG_MIN_MS) mark("js.hang", gap, hangExtra(last, 1, hangNow()));
      last = now;
      if (fg) hangWrite(1, now);
    }, HANG_BEAT_MS);
  })();
}
startHangWatch();

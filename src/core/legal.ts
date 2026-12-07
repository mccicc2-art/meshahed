import { getDict, type Locale } from "./i18n";
import { FOUNDER_PLUS_UNTIL } from "./plan";
import { isolateLatinText } from "./latinIsolate";

/**
 * ====== الوثيقتان القانونيّتان نصّاً لا JSX — مصدرٌ واحدٌ لثلاثة قرّاء (شريحةُ «لا ويب في التطبيق» ٢، ١٩ أكتوبر ٢٠٢٦) ======
 *
 * 🔑 **قرارُ أحمد «شاشة تقرأ من الخادم»**: الصفحتان `/privacy` و`/terms` (والنسختان العاريتان `/app/…` — D-1345) تُرسمان
 * من هنا، و`GET /api/v1/legal/[doc]` يعيد الشيءَ نفسَه للتطبيق فيرسمه أصليّاً. **نسختان من وثيقةٍ قانونيّةٍ تفترقان
 * يومَ تُعدَّل إحداهما** — فلا نسخةَ ثانية: تعديلُ فقرةٍ هنا يصل الموقعَ والتطبيقَ معاً بلا تحديثٍ للتطبيق.
 *
 * ⚖️ **نُقل النصُّ آليّاً من المكوّنين حرفاً** (سكربتٌ لا يدٌ)، بتعليقاته؛ والمكوّنان صارا رسماً فقط. والنصُّ ما زال
 * خارج القاموس للحجّة نفسِها: القاموسُ يُشحن كاملاً إلى المتصفّح، وهذا الملفُّ لا يُستورد إلّا من صفحتيه ومساره.
 *
 * `deleteLink`: الفقرةُ التي يتبعها رابطُ «خطوات حذف الحساب» في الموقع (D-907 — Google Play يطلب رابطاً مخصّصاً).
 */
export type LegalDocName = "privacy" | "terms";
export type LegalSection = { title: string; body: string; deleteLink?: true };
export type LegalDoc = { title: string; updated: string; sections: LegalSection[]; contact: string; note: string | null };

export const LEGAL_CONTACT = "info@loopztv.com";

function isolateLatin(doc: LegalDoc, locale: Locale): LegalDoc {
  if (locale !== "ar") return doc;
  return {
    ...doc,
    title: isolateLatinText(doc.title),
    updated: isolateLatinText(doc.updated),
    sections: doc.sections.map((x) => ({ ...x, title: isolateLatinText(x.title), body: isolateLatinText(x.body) })),
    note: doc.note === null ? null : isolateLatinText(doc.note),
  };
}

/**
 * سطرُ المصادر: TMDB وTrakt بالجملة التي يشترطها كلٌّ منهما. جملةُ Trakt بنصِّها الإنجليزيّ في النسختين: مراجعُهم يفتح
 * الصفحة بلا كوكي لغة فقد يرى العربيّة. 🆕 R280 — **يُرسم في الوثيقتين**: نموذجُ اعتماد Trakt يرفض أن يكون رابطُ
 * سياسة الخصوصية هو نفسُه رابطَ الجملة، فصارت الشروطُ (صفحةً عامّة) موضعَها الثاني.
 */
function attributionNote(ar: boolean): string {
  return ar
      ? "هذا المنتج يستخدم واجهة TMDB البرمجية، وهو غير معتمَد ولا موثَّق من TMDB. ويستخدم Loopz خدمة Trakt، وهو غير معتمَد ولا موثَّق من Trakt (Loopz uses Trakt but is not endorsed or certified by Trakt.)"
      : "This product uses the TMDB API but is not endorsed or certified by TMDB. Loopz uses Trakt but is not endorsed or certified by Trakt.";
}

export function privacyDoc(locale: Locale): LegalDoc {
  return isolateLatin(privacyDocRaw(locale), locale);
}

function privacyDocRaw(locale: Locale): LegalDoc {
  const ar = locale === "ar";
  return {
    title: ar ? "سياسة الخصوصية" : "Privacy Policy",
  /* D-155: السياسةُ نفسها تَعِد بتحديث هذا التاريخ عند أي تغييرٍ
  جوهري — **وD-221 أجوهرُ ما وقع**: «الآخرون» في هذه الوثيقة
  كانوا المسجَّلين، وصاروا الإنترنتَ حين فُتحت غرفةُ الكلام
  وصفحاتُ الخيوط للقراءة بلا حساب. **ووعدٌ لم يعد صادقاً أسوأُ
  من وعدٍ لم يُكتب.**
  D-1268: والبحثُ بالوصف طرفٌ جديدٌ يستلم نصّاً من المستخدم
  (Gemini، المفتاحُ على الخطّة المجّانيّة فيجوز لـGoogle أن تستعمل
  النصّ) — فذُكر في «من يشغّل الخدمة معنا» وتقدّم التاريخ. إن
  انتقل المفتاحُ إلى خطّةٍ مدفوعة فالجملةُ الأخيرةُ هناك تُحذف. */
  /* D-1305: إشعاراتُ الجهاز — معرّفٌ جديدٌ يُحفظ (رمزُ الدفع) وطرفان يمرّ بهما (Expo · FCM)، فتقدّم التاريخ */
  /* 🆕 ١٠ نوفمبر ٢٠٢٦ — **قبل أوّل إرسالٍ لمراجعة App Store**: الصفحةُ كانت تقول «الدخولُ عبر Google وحده» والدخولُ بأبل
     قائمٌ في الآيفون (U4)، و«تطبيق أندرويد» للإشعارات والآيفونُ يستقبلها، ولا تذكر الاشتراكات وقد صارت تُباع. **ومراجعُ أبل
     يقرأ هذه الصفحة سطراً سطراً**: سياسةٌ تخالف ما يراه في التطبيق سببُ رفضٍ (5.1.1) — **وقبله: وعدٌ لم يعد صادقاً (D-221).** */

  /* 🆕 R279 (١٩ نوفمبر ٢٠٢٦) — **استيرادُ Trakt طرفٌ جديد نقرأ منه**: الفقرةُ كانت تقول «لا نربط حسابك في أي خدمةٍ أخرى»
     وصار الربطُ بـTrakt قائماً (R275–R278) — وعدٌ لم يعد صادقاً (D-221). وTrakt يشترط جملتَه قبل اعتماد التطبيق للجميع،
     ومراجعُهم يقرؤها هنا — فتقدّم التاريخ */
  /* 🆕 T487 (٢٠ نوفمبر ٢٠٢٦، أحمد «٢ أ» · «١ أ») — **Bingers مصدرٌ سادس للملفّات، والملفُّ لا يغيّر ما سجّلته**: القائمةُ كانت تعدّ
     المصادرَ بأسمائها فصار ناقصُها وعداً أصغرَ من الحقيقة، وقاعدةُ Trakt («ما في Loopz يبقى») صارت للملفّات كلِّها — فتُقال هنا
     كما قيلت لـTrakt. و«ما يغادر جهازك» صار «الأسماء والمعرّفات»: IMDb وMyAnimeList وTVDB تُطابَق بمعرّفاتها لا بأسمائها */
    updated: ar ? "آخر تحديث: ٢٠ نوفمبر ٢٠٢٦" : "Last updated: 20 November 2026",
    sections: [
      { title: ar ? "الخلاصة" : "The short version",
        body: ar
        ? "Loopz يحفظ ما تحتاجه لتتبّع مشاهداتك: حسابك، وما تتابعه، وما شاهدته، وتقييماتك وقوائمك. لا نبيع بياناتك ولا نعرض إعلانات، ولا نشارك شيئاً مع مُعلنين. وما تجعله «معلناً» بيدك أنت وحدك."
        : "Loopz stores what it needs to track what you watch: your account, what you follow, what you have watched, your ratings and your lists. We do not sell your data, we do not show ads, and we share nothing with advertisers. What is public is only ever what you chose to make public." },
      { title: ar ? "ما الذي نحفظه" : "What we store",
        body: ar
        ? "من حساب Google أو Apple عند الدخول: بريدك الإلكتروني واسمك المعروض، وصورتك من Google. وإن دخلت عبر Apple وأخفيت بريدك فلا يصلنا إلا العنوان البديل الذي تعطيه Apple، ونحفظ رمزاً منها كي يُلغى إذن Loopz في حساب Apple تلقائياً حين تحذف حسابك. ومن استعمالك للتطبيق: الأعمال التي تتابعها، والحلقات التي أشّرت عليها ومتى، وتقييماتك ومراجعاتك، وقوائمك وترتيبها، وإعجاباتك ومتابعاتك للمستخدمين، واسمك المستعار ومعرّفك وصورتك وغلافك وتفضيلات الواجهة (الثيم، اللغة، ترتيب أقسام الرئيسية). كلمة المرور ليست منها: الدخول عبر Google أو Apple، ولا نرى كلمة مرورك أبداً."
        : "From your Google or Apple account at sign-in: your email address and display name, and your profile picture from Google. If you sign in with Apple and hide your email, we only receive the relay address Apple gives us, and we keep a token from Apple so that deleting your account also revokes Loopz's access in your Apple ID. From your use of the app: the titles you follow, the episodes you marked and when, your ratings and reviews, your lists and their order, your likes and the people you follow, plus your nickname, username, avatar, cover image and interface preferences (theme, language, home section order). Not your password: sign-in is through Google or Apple, and we never see it." },
      { title: ar ? "ما الذي يراه الآخرون" : "What other people can see",
        body: ar
        ? "ملفك الشخصي وتقييماتك ومراجعاتك تظهر في المجتمع باسمك المستعار ومعرّفك وصورتك. و«الآخرون» هنا تعني الإنترنت لا المسجَّلين وحدهم: صفحة الكلام عن أي عمل، وصفحة كل تعليق، وصفحات نشرات Loopz — كلها تُقرأ بلا حساب ويجوز أن تفهرسها محرّكات البحث. أما الكتابة والردّ والإعجاب والإبلاغ فللمسجَّلين وحدهم. وفي الإعدادات خيار «إخفاء الاسم» يُخفي اسمك وصورتك ومعرّفك عن الآخرين ويُخرجك من بحث المستخدمين — وهو مطبَّق في قاعدة البيانات نفسها لا في الواجهة، فلا يمكن الالتفاف عليه. والقائمة لا تُرى إلا إن جعلتها «معلنة» بنفسك، وحينها يفتحها كل من يملك رابطها. بريدك الإلكتروني لا يُعرض لأحد أبداً."
        : "Your profile, ratings and reviews appear in the community with your nickname, username and picture. “Other people” here means the internet, not only signed-in members: the discussion page for any title, the page for each comment, and Loopz bulletin pages are all readable without an account and may be indexed by search engines. Writing, replying, liking and reporting stay for signed-in members only. Settings has a “hide my name” switch that hides your name, picture and username from others and removes you from people search — it is enforced in the database itself, not in the interface, so it cannot be worked around. A list is visible only if you mark it public, and then anyone with the link can open it. Your email address is never shown to anyone." },
      { title: ar ? "من يشغّل الخدمة معنا" : "Who processes data with us",
        body: ar
        ? "Supabase تستضيف قاعدة البيانات وتسجيل الدخول والصور. Vercel تستضيف الموقع وتُسجّل سجلّات طلبات معتادة. Google وApple تُديران تسجيل الدخول. TMDB مصدر بيانات الأفلام والمسلسلات والملصقات — نرسل إليها ما تبحث عنه لا هويتك. ونستعمل Vercel Speed Insights لقياس سرعة الصفحات؛ يرسل أرقام أداءٍ إلى نطاقنا نفسه ولا يضع كوكيز تتبّعٍ ولا يبني ملفاً إعلانياً عنك. ويرسل التطبيق إلى خادمنا نحن أوقات تحميل الشاشات وتقارير الأعطال مربوطةً بحسابك، لنصلح ما يتعطّل عندك. لا توجد أي أداة تتبّعٍ إعلانية في Loopz. البحث بالوصف يستعمل Gemini من Google: نرسل إليه ما كتبته وعناوين من مكتبتك وتقييماتك ليقترح أعمالاً، بلا اسمك ولا بريدك. وقد تستعمل Google هذا النصّ لتحسين خدماتها."
        : "Supabase hosts the database, the sign-in and the uploaded images. Vercel hosts the site and keeps ordinary request logs. Google and Apple handle sign-in. TMDB supplies film and series data and posters — we send it what you search for, not who you are. We use Vercel Speed Insights to measure page speed; it reports performance numbers to our own domain, sets no tracking cookies and builds no advertising profile. The app sends screen load times and crash reports to our own server, linked to your account, so we can fix what breaks for you. Loopz contains no advertising trackers of any kind. Search by description uses Google's Gemini: we send it what you typed and titles from your library and ratings so it can suggest works, without your name or email. Google may use that text to improve its services." },
    /* D-1305 — نصٌّ أقرّه أحمد (٦ أكتوبر). يصدق من نسخة التطبيق 1.12.2؛ قبلها لا رمزَ يُحفظ أصلاً */

      { title: ar ? "إشعارات الجهاز" : "Device notifications",
        body: ar
        ? "إن سمحت بالإشعارات في التطبيق (آيفون أو أندرويد) نحفظ معرّف إشعارات جهازك ولغته لنرسل لك تنبيهات نشاط حسابك: رسالة، متابعة، ردّ أو إعجاب، وحلقة جديدة من مسلسل تتابعه. تمرّ عبر Expo، ثم خدمة Apple Push Notification في الآيفون أو Firebase Cloud Messaging من Google في أندرويد، ويصلها نصُّ التنبيه ومعرّف الجهاز لا بريدك. يُحذف المعرّف عند تسجيل الخروج أو حذف الحساب، وتستطيع إيقاف أيّ نوعٍ من الإعدادات ← الإشعارات، أو إيقافها كلّها من إعدادات الجهاز."
        : "If you allow notifications in the app (iPhone or Android), we store your device's notification identifier and its language so we can alert you to activity on your account: a message, a follow, a reply or a like, and a new episode of a show you follow. They travel through Expo, then Apple Push Notification service on iPhone or Google's Firebase Cloud Messaging on Android, which receive the alert text and the device identifier, not your email. The identifier is deleted when you sign out or delete your account, and you can switch off any kind in Settings → Notifications, or all of them in your device settings." },
      { title: ar ? "الكوكيز" : "Cookies",
        body: ar
        ? "ثلاثة أنواع لا أكثر: كوكي جلسةٍ من Supabase تُبقيك مسجَّلاً، وكوكي لغةٍ وكوكي ثيمٍ حتى تُرسم الصفحة بلغتك وألوانك من أول لحظة. لا كوكيز إعلانية ولا كوكيز طرفٍ ثالثٍ للتتبّع."
        : "Three, and no more: a Supabase session cookie that keeps you signed in, plus a language cookie and a theme cookie so the first paint is already in your language and colors. No advertising cookies, no third-party tracking cookies." },
      { title: ar ? "استيراد مكتبتك" : "Importing your library",
        body: ar
        ? "ملف التصدير الذي تختاره — من Letterboxd أو IMDb أو MyAnimeList أو Simkl أو Bingers أو TV Time أو أي تطبيقٍ آخر — يُقرأ داخل جهازك ولا يُرفع إلى أي خادم: ما يغادر جهازك هو أسماء الأعمال أو معرّفاتها لمطابقتها مع TMDB — وحتى هذا لا يحدث حين يحمل التصدير معرّفات TMDB أصلاً — ثم ما يُكتب في مكتبتك: المشاهدات والتقييمات، ومراجعاتك إن كانت في الملف (من Letterboxd، أو عمودٌ تختاره أنت «مراجعة»). المراجعات المستوردة تظهر للناس في صفحة العمل وفي ملفك بتاريخ كتابتها، ولا تدخل نشاط أصدقائك. وما في الملف يُضاف إلى مكتبتك دون أن يغيّر ما سجّلته في Loopz. ونحفظ لكل استيرادٍ سطراً تراه في «استيراداتك»: مصدره وتاريخه وأعداده، ولملفٍّ من تطبيقٍ لا نعرفه أسماءَ أعمدته فقط — لا أسماءَ الأعمال ولا اسمَ الملف. أمّا Trakt فتربطه أنت بإذنٍ منه: نقرأ مرّةً واحدة ما شاهدته من مسلسلاتٍ وأفلام وسجلَّ مشاهدتك وتقييماتك وتعليقاتك على الأفلام والمسلسلات (تصير مراجعاتٍ هنا)، ونكتبها في مكتبتك دون أن نغيّر ما سجّلته في Loopz، ثم نلغي الإذن فوراً. لا نكتب في حسابك على Trakt شيئاً، ولا نحفظ مفتاح الدخول."
        : "The export file you choose — from Letterboxd, IMDb, MyAnimeList, Simkl, Bingers, TV Time or any other app — is read on your device and never uploaded to any server: what leaves your device is title names or ids, to match them against TMDB — not even that when the export already carries TMDB ids — and then what is written to your library: watches and ratings, and your reviews if the file has them (from Letterboxd, or a column you choose as “Review”). Imported reviews show to everyone on the title page and your profile, dated when you wrote them, and do not enter your friends' activity. What the file holds is added to your library without changing anything you already recorded in Loopz. For each import we keep one line you can see under “Your imports”: its source, date and counts, and for a file from an app we don't know, its column names only — never title names or the file name. Trakt is different: you connect it and grant permission there. We read, once, the shows and films you watched, your watch history, your ratings and your comments on films and shows (they become reviews here), add them to your library without changing anything you already recorded in Loopz, and revoke the permission straight away. We never write to your Trakt account and we do not keep the access token." },
      /* 🆕 الربط (هجرات ٢٢٢ · ٢٣٥ · ٢٣٦ · ٢٣٧): طرفٌ جديدٌ يرسل إلينا — فذُكر ما يصلنا وما يُحفظ، وتقدّم التاريخ */
      { title: ar ? "ربط تطبيقاتك" : "Linking your apps",
        body: ar
        ? "حين تربط Stremio أو سيرفرك في البيت (Plex · Jellyfin · Emby) أو Kodi، يرسل إلينا ما تشغّله أو تخلّصه: معرّف العمل واسمه، ورقم الموسم والحلقة، ونوع الحدث — ومن Kodi اسم جهازه. لا يصلنا محتوى ولا كلمة مرور، ولا نحفظ رابطك نفسه بل بصمته. ما يصل يُحفظ سؤالاً «شفتها؟» حتى تجيب (أو يُعلَّم مباشرةً إن فعّلت «تتبّع تلقائي»)، والأسئلة المُجاب عنها تُحذف بعد ٩٠ يوماً. وفك الربط يوقف كل ما بعده."
        : "When you link Stremio, your home server (Plex · Jellyfin · Emby) or Kodi, it sends us what you play or finish: the title's id and name, the season and episode number, and the kind of event — and, from Kodi, the device's name. No video and no password ever reach us, and we store only a fingerprint of your link, not the link itself. What arrives is kept as a “watched it?” question until you answer (or marked straight away if you turned on “Auto-track”), and answered questions are deleted after 90 days. Unlinking stops everything after it." },
      /* 🆕 الاشتراكات (خطّة Loopz+ v2): طرفٌ جديدٌ يستلم ويرسل (المتجران · RevenueCat) — فذُكر ما يصلنا وما لا يصلنا */
      { title: ar ? "الاشتراكات" : "Subscriptions",
        body: ar
        ? "Loopz Plus وLoopz Gold يُشتريان ويُداران ويُلغيان من App Store أو Google Play، ولا تصلنا بيانات بطاقتك ولا أي وسيلة دفع. تُبلغنا Apple وGoogle، عبر خدمة RevenueCat، بحالة اشتراكك مربوطةً بمعرّف حسابك: الباقة ومدّتها وتاريخ تجديدها أو انتهائها، والسعر والضريبة حين يلزم ذلك لحساب عمولة شريكٍ دعاك. لا نستعمل شيئاً من هذا لغير تفعيل اشتراكك وحسابات برنامج الشركاء."
        : "Loopz Plus and Loopz Gold are bought, managed and cancelled through the App Store or Google Play, and your card or any other payment method never reaches us. Apple and Google tell us, through RevenueCat, the state of your subscription linked to your account id: the plan and its period, its renewal or end date, and the price and tax where needed to work out the commission of a partner who invited you. We use none of it for anything but turning your subscription on and the Partners programme's accounts." },
      { deleteLink: true, title: ar ? "حقّك في بياناتك" : "Your data, your call",
        body: ar
        ? "تستطيع تعديل أو حذف أي تقييمٍ أو مراجعةٍ أو قائمةٍ أو متابعةٍ متى شئت من داخل التطبيق. وحذف الحساب من الإعدادات يحذف صفّ تسجيل الدخول نفسه، فيسقط معه كلُّ ما يشير إليه: ملفك ومتابعاتك وحلقاتك وتقييماتك وقوائمك ورسائلك ومشاركاتك وصورك. لا يبقى منك صفٌّ واحد، ولا تحتاج مراسلتنا."
        : "You can edit or delete any rating, review, list or follow from inside the app at any time. Deleting your account from Settings deletes the sign-in record itself, and everything that points at it falls with it: your profile, follows, watched episodes, ratings, lists, messages, posts and images. Not one row of you remains, and you do not need to write to us." },
    /* D-907: بيانُ «أمان البيانات» في Google Play يطلب رابطاً مخصّصاً
    لخطوات الحذف — الصفحةُ تشرح الخطوات ومدّة الاحتفاظ، والفقرةُ
    أعلاه تبقى الوعدَ القانونيّ. */



      { title: ar ? "الأطفال" : "Children",
        body: ar
        ? "Loopz ليس موجّهاً لمن هم دون الثالثة عشرة، ولا نجمع بياناتهم عن قصد."
        : "Loopz is not directed at children under 13, and we do not knowingly collect their data." },
      { title: ar ? "التغييرات والتواصل" : "Changes and contact",
        body: ar
        ? "إن تغيّرت هذه السياسة تغييراً جوهرياً فسنحدّث تاريخها أعلاه ونُعلمك داخل التطبيق. ولأي سؤالٍ أو طلب حذف:"
        : "If this policy changes materially we will update the date above and tell you inside the app. For any question or deletion request:" },

    ],
    contact: LEGAL_CONTACT,
    note: attributionNote(ar),
  };
}

export function termsDoc(locale: Locale): LegalDoc {
  return isolateLatin(termsDocRaw(locale), locale);
}

function termsDocRaw(locale: Locale): LegalDoc {
  const ar = locale === "ar";
  const t = getDict(locale);
  return {
    title: ar ? "شروط الاستخدام" : "Terms of Use",
    /* ١٥ نوفمبر: سقطت جملةُ «الاشتراك لم يُفتح بعد» — الشراءُ يعمل في أندرويد ويُراجَع في Apple، والشروطُ نفسُها رابطٌ في وصف التطبيق في App Store (اتفاقيةُ الترخيص هناك اتفاقيةُ Apple القياسيّة لا نصٌّ ملصوق) فلا تناقض ما يراه المراجع */
    /* 🆕 T540 (٢٤ نوفمبر): ما يشمله الاشتراك تغيّر — الإحصاءاتُ والتقويمُ وشكلُ البطاقة وترتيبُ التبويبات للجميع، والبحثُ بالوصف
       خمسٌ يوميّاً للمجانيّ وبلا حدّ للمشترك. والنصُّ ليس ملصوقاً في App Store Connect: الوصفُ يربط loopztv.com/terms واتفاقيةُ الترخيص قياسيّةٌ من Apple — فلا شيءَ يُعاد لصقُه هناك (تحقّقٌ من اللوحة ٢٤ نوفمبر) */
    /* 🆕 T547 (٢٥ نوفمبر): الاشتراكُ صار للربط والبحث بلا حدّ والشارة، وكلُّ ما سواه مجّانيّ — والبحثُ بالوصف عشرٌ يوميّاً للمجّانيّ.
       لا شيءَ يُعاد لصقُه في App Store Connect: الوصفُ يربط loopztv.com/terms */
    /* 🆕 T562 (٢٦ نوفمبر): الأسعارُ الجديدة — Plus ٥٩٫٩٩ سنويّاً أو ٩٫٩٩ شهريّاً بلا عرضِ سنةٍ أولى، وGold ٩٩٫٩٩ سنويّاً */
    /* T818 — مستوياتُ عمولة الشريك وبلس الشريك */
    updated: ar ? "آخر تحديث: ٧ ديسمبر ٢٠٢٦" : "Last updated: 7 December 2026",
    sections: [
      { title: ar ? "ما هو Loopz" : "What Loopz is",
        body: ar
        ? "Loopz أداةٌ لتتبّع ما تشاهده من مسلسلاتٍ وأفلامٍ وأنمي: تسجّل حلقاتك، وتقيّم، وتبني قوائم، وترى ما يشاهده غيرك. ليست خدمة بثّ ولا تعرض أي محتوى مرئيّ، ولا تستضيف أفلاماً ولا حلقات."
        : "Loopz is a tool for tracking the series, films and anime you watch: mark episodes, rate them, build lists, and see what other people are watching. It is not a streaming service, it plays no video, and it hosts no films or episodes." },
      { title: ar ? "حسابك" : "Your account",
        body: ar
        ? "الدخول عبر Google أو Apple، وأنت مسؤولٌ عمّا يجري في حسابك. حسابٌ واحدٌ للشخص الواحد، ولا تنتحل شخصية غيرك في اسمك المستعار أو معرّفك أو صورتك."
        : "Sign-in is through Google or Apple, and you are responsible for what happens in your account. One account per person, and do not impersonate anyone else in your nickname, username or picture." },
      { title: ar ? "ما تكتبه" : "What you write",
        body: ar
        ? "مراجعاتك وقوائمك وأسماؤها تبقى ملكك. وبنشرها معلنةً تمنحنا إذناً بعرضها داخل Loopz لا غير. ولا يُسمح بما هو غير قانوني أو تحريضيّ أو مضايق، ولا بالمحتوى الجنسي، ولا بالسبام أو الإعلانات، ولا بنشر بيانات أحدٍ الخاصة. ونحتفظ بحقّ إزالة ما يخالف ذلك أو إيقاف الحساب المتكرّر مخالفته."
        : "Your reviews, lists and their names stay yours. Publishing them publicly gives us permission to display them inside Loopz and nowhere else. Not allowed: anything unlawful, harassing or inciting; sexual content; spam or advertising; or posting anyone's private information. We may remove content that breaks these rules and suspend an account that repeatedly does." },
      { title: ar ? "بيانات الأفلام والمسلسلات" : "Film and series data",
        body: ar
        ? "أسماء الأعمال وملصقاتها وأوصافها وتقييماتها العامّة تأتي من TMDB وتخضع لشروطها وحقوق أصحابها. Loopz لا يملكها ولا يدّعي ملكيتها، ودقّتها ليست مضمونةً منّا."
        : "Titles, posters, descriptions and public ratings come from TMDB and remain subject to its terms and to their owners' rights. Loopz neither owns them nor claims to, and we do not guarantee their accuracy." },
      { title: ar ? "الخدمة كما هي" : "The service as it is",
        body: ar
        ? "Loopz يُقدَّم كما هو. نبذل ما نستطيع لإبقائه يعمل وبياناتك سليمة، لكنّا لا نضمن عملاً بلا انقطاع ولا خلوّاً من الأخطاء، ولا نتحمّل مسؤولية ضررٍ غير مباشرٍ ناتجٍ عن الاستخدام. واحتفظ بنسختك من بياناتك المهمّة إن كانت تهمّك."
        : "Loopz is provided as is. We do our best to keep it running and your data intact, but we do not guarantee uninterrupted or error-free service, and we are not liable for indirect damage arising from its use. Keep your own copy of anything that matters to you." },
      { title: ar ? "الإنهاء" : "Ending it",
        body: ar
        ? "تستطيع حذف حسابك متى شئت من الإعدادات. وقد نوقف حساباً يخالف هذه الشروط، أو نوقف الخدمة كلّها بإشعارٍ مسبقٍ معقول."
        : "You can delete your account at any time from Settings. We may suspend an account that breaks these terms, or discontinue the service entirely with reasonable notice." },
    /* 🆕 **بندا الاشتراك والشراكة** (D-795): **صفحةُ بيعٍ بلا شروطٍ
    مكتوبةٍ لا تُفتح لها بوّابةُ دفع** — كلُّ بائعٍ مسجَّلٍ يطلبها،
    **وثمنٌ يُعرض بلا شرطِ تجديدٍ مكتوبٍ وعدٌ ناقص** (D-217).
    🔑 **ولا صفحةَ ثالثةٌ لها**: هذه عائلةُ «الشروط» — **وصفحةٌ
    ثانيةٌ لنفس العائلة تفترق عن أختها عند أوّل تعديل** (القاعدة ٣).
    ⚠️ **والثمنُ من القاموس لا منسوخاً بيد** — وهو الرقمُ نفسُه
    في `/plus` و`/features` وورقة البوّابة وصفِّ الفوترة. */

      /* 🆕 الربط (هجرة ٢٣٧، أحمد ٥ نوفمبر): العدُّ وما يحدث عند النزول مكتوبان قبل أن يُطلب ثمنُهما (D-217) */
      { title: ar ? "ربط تطبيقاتك" : "Linking your apps",
        body: ar
        ? "الحساب المجاني يربط تطبيقاً واحداً، وPlus يربط حتى خمسة، وGold بلا حدّ، ولكلّ تطبيقٍ رابطه الخاص. التطبيق يُعدّ من لحظة إصدار رابطه، والرابط سرّك: من يملكه يقدر أن يرسل إلى حسابك ما شاهده، فإن ضاع أصدر غيره. «التتبّع التلقائي» لمشتركي Loopz Plus، وStremio يسأل دائماً. وإن انتهى اشتراكك أو نزلت إلى طبقةٍ أدنى لا نحذف شيئاً: يبقى آخر ما استعملته بقدر خاناتك، ويتوقّف الباقي حتى تختار ما يبقى أو تشترك من جديد، وما سُجّل يبقى في مكتبتك."
        : "A free account links one app, Plus links up to five and Gold has no limit, each with its own link. An app counts from the moment its link is issued, and the link is your secret: whoever holds it can send what they watched to your account, so issue a new one if it leaks. Auto-track is for Loopz Plus members, and Stremio always asks. If your subscription ends or you move to a lower tier we delete nothing: the apps you used most recently keep working up to your slots, the others pause until you choose what stays or subscribe again, and everything already logged stays in your library." },
      /* 🆕 المرحلة ١ (خطّةُ Loopz+ v2 §٧): طبقتان، والدفعُ والتجديدُ والإلغاءُ والاسترجاعُ عبر المتجر، و«البحث العادي».
         T540 — البحثُ بالوصف خمسٌ يوميّاً للمجانيّ وبلا حدّ للمشترك، والإحصاءاتُ والتقويمُ للجميع */
      { title: ar ? "اشتراكا Loopz Plus وLoopz Gold" : "The Loopz Plus and Loopz Gold subscriptions",
        body: ar
        ? `Loopz Plus (سنويّ أو شهريّ) وLoopz Gold (سنويّ فقط) اشتراكان اختياريّان، لربط تطبيقاتٍ أكثر والبحث بالوصف بلا حدّ وشارةٍ بجانب اسمك — وكل ما سوى ذلك مجّانيٌّ للجميع دائماً: المتابعة والقوائم والمجتمع والإحصاءات والتقويم، وتخصيص صفحاتك، والثيمات، والودجت، وإنشاء القروبات، وللحساب المجاني عشر عمليات بحث بالوصف كل يوم. Plus ${t.plusPrice}، ${t.plusPriceRenew}، وGold ${t.goldPrice}، ${t.plusPriceLocal}. يُشترى الاشتراك ويُدفع عبر متجر التطبيقات (App Store أو Google Play)، ويُجدَّد تلقائياً في نهاية مدّته ما لم تُلغِه قبل نهايتها بأربعٍ وعشرين ساعةً على الأقل، والإلغاء وإدارة الاشتراك من إعدادات حسابك في المتجر نفسه، ويسري الإلغاء في نهاية المدّة المدفوعة فلا تفقد ما دفعت مقابله. والاسترجاع وفق سياسة المتجر الذي اشتريت منه. والترقية من Plus إلى Gold فوريّة، والنزول يسري عند التجديد. ومن سجّل قبل إعلان الاشتراك معه Loopz Plus بلا مقابلٍ حتى ${FOUNDER_PLUS_UNTIL.ar}. وتجربة Loopz بلا إعلانات للجميع، مشتركين وغير مشتركين.`
        : `Loopz Plus (yearly or monthly) and Loopz Gold (yearly only) are optional subscriptions for linking more apps, unlimited story search and a badge beside your name; everything else is free for everyone, always — tracking, lists, community, stats, the calendar, shaping your pages, themes, the widget and creating groups — and a free account gets ten story searches a day. Plus costs ${t.plusPrice}, ${t.plusPriceRenew}; Gold costs ${t.goldPrice}; ${t.plusPriceLocal}. The subscription is bought and paid through the app store (App Store or Google Play) and renews automatically at the end of each term unless you cancel at least 24 hours before it ends; you cancel and manage it from your account settings in that store, and cancelling takes effect at the end of the paid term, so you never lose what you already paid for. Refunds follow the policy of the store you bought from. Upgrading from Plus to Gold is immediate; moving down takes effect at renewal. Anyone who joined before subscriptions were announced has Loopz Plus free until ${FOUNDER_PLUS_UNTIL.en}. Loopz carries no advertising for anyone, subscriber or not.` },
      { title: ar ? "برنامج شركاء Loopz" : "The Loopz Partners programme",
        body: ar
        ? "الشريك يحصل على نسبةٍ من صافي كلّ دفعةٍ يدفعها مشترِكٌ انضمّ عبر رابط إحالته، طوال السنة الأولى من اشتراك ذلك العضو: ٢٥٪ عن مشتركيه من الأوّل إلى التاسع، و٣٠٪ من العاشر إلى التاسع والأربعين، و٣٥٪ من الخمسين فما بعد، بترتيب اشتراكهم، وتثبت لكلّ مشترك نسبتُه طوال سنته. ويحصل الشريك على Loopz Plus بلا مقابل ما دامت شراكته قائمة. و«الصافي» هو الثمن بعد ضريبة القيمة المضافة ورسوم المتجر. وتُتاح العمولة بعد تعليقٍ مدّته ثلاثون يوماً، وتُعكس إن استُرجع ثمن الدفعة. وتُعلَّق العمولة إذا ترك الشريك البرنامج أو أُنهيت شراكته، فهي مقابل شراكةٍ قائمةٍ لا حقٌّ دائم. ويحقّ لنا تعديل النسبة للإحالات الجديدة وحدها بإشعارٍ مسبق، أمّا الإحالات القائمة فتبقى بنسبتها المتّفق عليها. ويُمنع الترويج المضلِّل أو الرسائل غير المرغوبة أو الإحالة الذاتية، ومخالفتها تُنهي الشراكة وتُسقط العمولة غير المدفوعة."
        : "A partner earns a share of the net on every payment made by a subscriber who joined through their referral link, throughout that member's first year: 25% for their 1st to 9th subscribers, 30% for the 10th to 49th and 35% from the 50th on, in the order they subscribed, and each subscriber keeps their rate for their whole year. A partner also gets Loopz Plus free of charge for as long as the partnership lasts. “Net” means the price after VAT and the app store's fee. Commission becomes available after a 30-day hold and is reversed if the payment is refunded. The commission is suspended if the partner leaves the programme or the partnership is ended — it is payment for an ongoing partnership, not a permanent right. We may change the rate for new referrals only, with prior notice; existing referrals keep the rate they were agreed at. Misleading promotion, unsolicited messages and self-referral are prohibited, and a breach ends the partnership and forfeits unpaid commission." },
      { title: ar ? "التغييرات والتواصل" : "Changes and contact",
        body: ar
        ? "قد تتغيّر هذه الشروط؛ التغيير الجوهريّ يُحدَّث تاريخه أعلاه ويُعلَن داخل التطبيق. ولأي سؤال:"
        : "These terms may change; a material change updates the date above and is announced inside the app. For any question:" },

    ],
    contact: LEGAL_CONTACT,
    note: attributionNote(ar),
  };
}

export function legalDoc(name: LegalDocName, locale: Locale): LegalDoc {
  return name === "privacy" ? privacyDoc(locale) : termsDoc(locale);
}

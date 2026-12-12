import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const SERVICE_KEY_FENCE = {
  selector:
    "MemberExpression[object.object.name='process'][object.property.name='env'][property.name='SUPABASE_SERVICE_ROLE_KEY']",
  message: "service-role fence (D-898): read SUPABASE_SERVICE_ROLE_KEY only in src/lib/supabase/service.ts.",
};
const PREVIEW_KEY_FENCE = {
  selector:
    "MemberExpression[object.object.name='process'][object.property.name='env'][property.name='LOOPZ_PREVIEW_SERVICE_ROLE_KEY']",
  message: "preview-key fence (task 593): read LOOPZ_PREVIEW_SERVICE_ROLE_KEY only in src/lib/command.ts.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // تطبيقُ الجوّال حزمةٌ منفصلة بإعداد ESLint خاصٍّ بها (Expo) — لا يُفحص بقواعد Next
    "apps/**",
  ]),
  // سياجُ عميل الخدمة (D-898 · LOOPZ-AUD-0040): `src/lib/supabase/service.ts`
  // يحمل مفتاح service_role الذي يتجاوز RLS. لا يستورده إلا مواضعُ الكتابة
  // المجمَّعة والقياس المعدودة أدناه — استيرادُه من مكوّنٍ أو ملفٍّ مشترك أو
  // مسارٍ آخر يوقف البناء بدل أن يتسرّب المفتاحُ بصمت. الكتلةُ قبل كتلة حدِّ
  // النواة عمداً: الأخيرةُ تحلّ محلَّ خيارات القاعدة نفسِها في ملفّات النواة
  // (لا دمجَ في flat config)، وهي أصلاً تمنع `@/lib/supabase/*` كلَّه هناك.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/lib/supabase/service.ts",
      "src/lib/omdb.ts",
      "src/lib/imdbChart.ts",
      "src/lib/loopzNews.ts",
      /* 🆕 T683 — كاتبُ أخبار لوبز: طابورُ النصّ وكتابتُه لعميل الخدمة وحدَه (`news_copy_queue`/`set_news_copy`، الهجرة ٢٩٠) */
      "src/lib/newsWriter.ts",
      "src/lib/titleMoves.ts", // 🆕 T675 — عملٌ حذفه TMDB: ربطُ `title_moves` (بلا سياسات) ونقلُ الصفوف بـ`move_title` (لـservice_role وحده)
      "src/lib/newsReports.ts",
      "src/lib/talkBulletins.ts",
      "src/lib/actions.ts",
      "src/app/api/imdb-chart/route.ts",
      "src/app/api/lang-ping/route.ts",
      "src/app/api/trailer-signal/route.ts",
      "src/app/api/native-signal/route.ts", // تشخيصُ بوّابة الشاشات الأصليّة (١٤ سبتمبر) — يُزال مع الإصلاح
      "src/app/api/v1/app/crash/route.ts", // D-974 — سقوطُ شاشةٍ أصليّة ⇢ `runtime_errors` (قراءةُ لوحة الإدارة، مستخدمٌ مسجَّل ومحدود)
      "src/lib/widgetToken.ts", // W14 — رمزُ ✓ في الودجت: جدولُ `widget_tokens` بلا سياسة (لا يصله إلّا الخادم)، والكتابةُ لصاحب الرمز وحدَه
      "src/app/api/v1/screen/route.ts", // 🆕 ٨٥٠ — نبضةُ فتح صفحةٍ في الموقع ⇢ `bump_screen_opens` (عدّادٌ يوميٌّ بلا هويّة، اسمُ شاشةٍ من قائمةٍ مغلقة، محدود)
      "src/app/api/v1/app/perf/route.ts", // D-1024 — علاماتُ أداء الشاشات الأصليّة ⇢ `runtime_errors` بنوع `perf` (مستخدمٌ مسجَّل ومحدود، صفرُ نصٍّ حرّ)
      "src/app/p/[[]code[]]/route.ts",
      "src/app/s/[[]...key[]]/route.ts", // 🆕 T647 — رابطُ المشاركة القصير: يجد القائمةَ **المعلنة** بأوّل عشرة أحرفٍ من معرّفها (عمودُ `id` وحده). سياسةُ `read public lists` للمسجَّلين فقط، وبرنامجُ المعاينة زائرٌ بلا جلسة
      "src/lib/shortResolve.ts", // 🆕 T884 — قارئُ المفتاح القصير الواحد: الأحرفُ العشرةُ ⇐ معرّفُ القائمة **المعلنة** (عمودُ `id` وحدَه)، انتقل من `s/[...key]/route.ts` (المدرَج أعلاه) ليقرأه المساران — المعاينةُ ونقطةُ `v1/links/resolve` للتطبيق. السببُ نفسُه: سياسةُ `read public lists` للمسجَّلين فقط
      "src/lib/personAliases.ts", // 🆕 T929 — أسماءُ الأشخاص البديلة: جدولُ `person_aliases` (الهجرة ٣٢٩) بلا سياسة كتابة؛ الخادمُ وحدَه يحفظ ما في `also_known_as` من TMDB
      "src/lib/artReview.ts", // T993 — مراجعةُ الأغلفة المرفوعة: تسجيلُها وقرارُ الفحص الآليّ وإعلامُ الرفض بدوالٍّ لا يملكها إلّا مفتاحُ الخدمة
      "src/lib/push.ts", // D-1305 — إشعاراتُ الدفع: رموزُ أجهزة المستلم وسجلُّ ما أُرسل لا يقرؤهما إلّا الخادم
      "src/lib/apple.ts", // D-1350 — رمزُ تجديد أبل: يُحفظ عند الدخول ويُقرأ ليُلغى عند حذف الحساب؛ جدولُه بلا سياسةٍ ولا منحٍ للعميل
      "src/app/api/v1/session/mint/route.ts", // K4b — سكُّ جلسةٍ مستقلّةٍ للتطبيق من رمز وصولٍ صالح (admin.generateLink + verify)
      "src/lib/billing.ts", // 🆕 المرحلة ١ (هجرة ٢٣٨) — ويبهوكُ RevenueCat يكتب `subscriptions` ودفترَ العمولات وختمَ الأحداث، ولا سياسةَ كتابةٍ لأحد
      "src/lib/linkTokens.ts", // 🆕 رموزُ الروابط الخاصّة (Stremio · سيرفراتُ البيت): `stremio_links` و`home_server_links` بلا سياسة، وتسجيلُ الإشارة (`record_watch_signal` للخادم وحده)
      "src/lib/referral.ts", // 🆕 المهمة ٣٧٠ — نسبةُ الدعوة من التطبيق: صاحبُ الكود (`referral_codes` · `partners`) ونسبتي ومتابعاتي تُقرأ عبر الحسابات (RLS لأصحابها)، وكودُ صديقٍ يُولَّد لمن اختاره المدعوّ بالاسم. النسبةُ نفسُها بجلسة المدعوّ
      "src/lib/elcinema.ts", // 🆕 T695 — تقييمُ السينما.كوم ومدّتُه ومنصّاتُه (`elcinema_titles`، هجرة ٢٩٣): جدولٌ بلا سياسةٍ ولا منح، يقرؤه الخادمُ وحده
      "src/lib/elcinemaDaily.ts", // 🆕 T700 — تحديثُ السينما.كوم اليوميّ (`elcinema_titles` · `elcinema_runs`، هجرة ٢٩٤): جدولان بلا سياسةٍ ولا منح، يكتبهما الخادمُ وحده بعد ردِّ الرئيسيّة
      "src/lib/importRuns.ts", // 🆕 T507 — سجلُّ الاستيراد (`import_runs`، هجرة ٢٥٧): صاحبُه يقرؤه ولا يكتبه، والخادمُ يكتب سطرَه بعد تنقية الحصيلة
      "src/lib/cinemaTitles.ts", // 🆕 T512 — قسمُ السينما (`cinema_titles`، هجرة ٢٦٠): جدولٌ بلا سياسة (أسماءُ الصالات داخليّة)، يقرؤه الخادمُ ويكتب رقمَ TMDB للمطابَق
      "src/lib/loopzCalendar.ts", // 🆕 T639 — تقويمُ لوبز (`loopz_calendar` · `loopz_calendar_runs`، هجرة ٢٨٢): جدولان بلا سياسة يبنيهما الخادمُ مرّةً في اليوم للجميع ويقرأ منهما، ويقرأ `cinema_titles` كقسم السينما
      "src/lib/sharedLimit.ts", // A-14 — عدّادُ الحدِّ المشترك (`rate_hit`) وسجلُّ السكّ (`session_mints`): جدولان بلا سياسة، لا يصلهما إلّا الخادم
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/supabase/service", "**/supabase/service", "**/supabase/service.ts"],
              message:
                "service-role fence (D-898): only the listed bulk-write/telemetry call sites may import the service client — add the file to eslint.config.mjs deliberately, never around it.",
            },
          ],
        },
      ],
    },
  },
  // والمفتاحُ نفسُه يُقرأ في ملفّين لا غير: service.ts وinstrumentation.ts
  // (fetch خامّ قد يجري في Edge). قراءتُه في أيّ موضعٍ آخر خطأُ بناء.
  // 🆕 (مهمّة ٥٩٣) **ومفتاحُ المعاينة سياجٌ ثانٍ بالشكل نفسِه**: `LOOPZ_PREVIEW_SERVICE_ROLE_KEY`
  // يُقرأ في `src/lib/command.ts` وحده — سجلُّ الوكلاء لا قاعدةُ المستخدمين،
  // لكنّه مفتاحُ خدمةٍ كاملُ الصلاحية على مشروعٍ آخر. **والقواعدُ في كتلٍ ثلاث لا
  // اثنتين** لأنّ `no-restricted-syntax` في الإعداد المسطّح يُستبدل ولا يُدمج:
  // كتلةٌ لاحقةٌ بمحدّدٍ واحد كانت ستمحو السياجَ الأوّل عن كلِّ ملفّ.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/supabase/service.ts", "src/instrumentation.ts", "src/lib/command.ts"],
    rules: {
      "no-restricted-syntax": ["error", SERVICE_KEY_FENCE, PREVIEW_KEY_FENCE],
    },
  },
  {
    files: ["src/lib/command.ts"],
    rules: { "no-restricted-syntax": ["error", SERVICE_KEY_FENCE] },
  },
  {
    files: ["src/lib/supabase/service.ts", "src/instrumentation.ts"],
    rules: { "no-restricted-syntax": ["error", PREVIEW_KEY_FENCE] },
  },
  // ====== حدُّ النواة المشتركة (Phase 9 §5.2 — الخطوة ١ من ترتيب البناء) ======
  // `src/core/` هو ما سيشاركه تطبيقُ Expo مع الويب كما هو، **بلا نسخةٍ ثانية**.
  // والحدُّ يُقاس بالمجلَّد لا بقائمةِ أسماء: قائمةُ D-897 كانت تسعةً وستّين سطراً
  // يجب أن يتذكّرها من يضيف ملفاً — **ونسيانُها يفتح البابَ بصمت**؛ أمّا المجلَّد
  // فيحرس نفسَه: أيُّ ملفٍّ يوضع هنا يرث الحدَّ في اللحظة نفسِها.
  //
  // **والمنعُ صار شاملاً لا معدوداً:** كلُّ `@/lib/*` ممنوع — لا قائمةَ ملفّاتٍ
  // خادميّة تُصان. ما يبقى مباحاً: حزمُ npm المحايدة، و`@/core/*`، والجيران.
  // (استيرادُ الأنواع مباح — يُمحى عند التجميع ولا يحمل كوداً — وخمسةُ ملفّاتٍ
  //  لا تزال تأخذ أنواعاً من `data`/`tmdb`، تُفصَل في الخطوة ٢.)
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              allowTypeImports: true,
              group: [
                "next", "next/*", "react-dom", "react-dom/*", "server-only",
                "@/components/*", "@/app/*", "@/lib", "@/lib/*", "../lib/*", "../*",
              ],
              message:
                "core boundary (Phase 9 §5.2): src/core is what Expo shares as-is — it must not reach Next, the DOM, components, or anything under src/lib.",
            },
          ],
        },
      ],
      // **والعوالمُ الأصليّة تُمنع بالاسم**: `window`/`document`/`localStorage`
      // لا وجودَ لها في React Native، **وغيابُها لا يظهر إلا وقتَ التشغيل**
      // على جهازٍ حقيقيّ — فيُقال هنا وقتَ البناء.
      "no-restricted-globals": [
        "error",
        { name: "window", message: "core boundary: no DOM in shared logic (Phase 9 §5.2)." },
        { name: "document", message: "core boundary: no DOM in shared logic (Phase 9 §5.2)." },
        { name: "localStorage", message: "core boundary: use a platform storage adapter, not localStorage." },
        { name: "sessionStorage", message: "core boundary: use a platform storage adapter, not sessionStorage." },
        { name: "navigator", message: "core boundary: no DOM in shared logic (Phase 9 §5.2)." },
      ],
    },
  },
]);

export default eslintConfig;

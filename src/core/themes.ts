// ثيمات الواجهة — تُطبَّق كمتغيرات CSS على :root من الـ layout

export interface Theme {
  id: string;
  ar: string;
  en: string;
  vars: {
    background: string;
    surface: string;
    "surface-2": string;
    foreground: string;
    muted: string;
    accent: string;
    "accent-2": string;
    border: string;
    "on-accent": string;
    "on-accent-2": string;
    /** سطح الأوراق المنبثقة والقوائم — أعلى من `surface` بدرجة */
    elevated: string;
    /** خطّ الفصل الشعري داخل البطاقات والقوائم */
    divider: string;
    /** سطحٌ معاكس للخلفية: زرّ الفعل الأول والزرّ الاجتماعي */
    "surface-inverse": string;
    "on-surface-inverse": string;
    /**
     * درجات الألوان الدلالية — اختيارية، والغياب يعني قيم globals.css
     * الافتراضية. المعنى ثابتٌ عبر الثيمات (أخضر نجاح، أحمر خطأ، ذهبي
     * توثيق)؛ الدرجة وحدها تتبدّل حيث تفشل الافتراضية قراءةً — النهاري
     * (جولة تباين 9 Aug م٤): ‎#22c55e نصاً على الأبيض تباينه ~2.0،
     * كقصة الأصفر نفسها التي أنتجت ‎#8a6d00.
     */
    success?: string;
    error?: string;
    verified?: string;
    /** 🆕 النصُّ الخافت — الدرجةُ الثالثة بعد الأساسيّ والثانويّ (D-454) */
    disabled?: string;
    /**
     * 🆕 **قلبُ الشعار** (D-405): ملفّا العلامة أبيضان بالألفا — يقفان
     * على الأسطح الداكنة كما تقول الهويّة، **ويختفيان على الفاتحة.**
     * `0` لا قلب · `1` قلبٌ كامل. **والغيابُ يعني صفراً** فلا يُكتب
     * المتغيّر أصلاً (نفسُ عرف الدلاليات فوق).
     */
    "logo-invert"?: string;
    /**
     * 🆕 **لونُ ظلِّ الحرفِ فوق الفنّ** (D-737) — **الظلُّ لونُ الورقةِ
     * لا لونٌ ثابت**: أسودُ في الليل تحت نصٍّ أبيض، **وأبيضُ في النهار
     * تحت نصٍّ داكن**. **والغيابُ يعني افتراضَ `globals.css`** (أسود
     * ٧٠٪) كعرفِ الدلاليّات فوق — فالثيماتُ الداكنةُ لا تكتبه أصلاً.
     */
    "art-shadow-color"?: string;
    /**
     * 🆕 **قوّةُ حجابِ الفنّ** (D-738) — **٤٠٪ افتراضاً، والنهاريُّ
     * وحدَه يرفعها**: النصُّ الداكنُ فوق ملصقٍ متوسّطِ الإضاءة يحتاج
     * بياضاً أكثرَ ممّا يحتاجه الأبيضُ من سوادٍ فوق الملصق نفسِه.
     */
    "art-veil"?: string;
  };
  glowA: string;
  glowB: string;
  /** 🆕 T690 — «صمّم لونك»: الثيمُ المصنوع على أرضٍ فاتحة يعلن نفسَه هنا (الثابتةُ تُعرف بمعرّفها كما كانت) */
  scheme?: "light" | "dark";
  /** 🆕 T708 — لمسةُ الثيم المصنوع: سادةٌ (الغياب) أو متوهّجٌ (هالةٌ من لون التمييز) أو لامعٌ (بريقٌ على الأسطح) */
  finish?: ThemeFinish;
  /** 🆕 T708 — تدرّجُ الصفحة: شريطُ لونٍ عند حافّةٍ يذوب في أرضٍ سوداءَ أو بيضاء (الغيابُ = أرضٌ واحدة) */
  wash?: { band: string; from: WashFrom };
  /** ألوان تدرّج الشعار — ثابتة عبر الثيمات لأنها الهوية لا الواجهة */
  brand?: [string, string, string];
  /** 🆕 درجةُ الهويّة حين تُقرأ نصّاً (D-846) — الغيابُ يعني `brand` نفسَه */
  brandText?: [string, string, string];
}

export const THEMES: Theme[] = [
  {
    id: "loopz",
    // أسودٌ عميق لا رماديّ مزرقّ: على شاشة OLED البكسل الأسود مطفأ، فالحدّ
    // بين الخلفية والبطاقة يُرى بفارق الإضاءة لا بفارق اللون — وهذا ما
    // يعطي الإحساس بالعمق دون ظلالٍ ثقيلة
    // الهوية الرسمية: أصفر #FFD200 على أسود #0D0D0D (كتيّب العلامة).
    // سُلَّم العمق ثلاث درجات كما كان (D-001): الخلفية فالسطح فالمرتفع —
    // والرمادي الداكن #1A1A1A وحدُّ #2A2A2A والفاتح #BDBDBD كلها من
    // ألوان الكتيّب الثانوية حرفياً.
    ar: "لوبز (الرسمي)",
    en: "Loopz (Official)",
    /* 🆕 ⚖️ **لوحةُ نظام التصميم الجديد** (D-454، مواصفةُ أحمد بالقيم
       الستّ). **والثيمُ الرسميُّ وحدَه يتبدّل**: البقيّةُ ألوانٌ اختارها
       صاحبُها، **ولوحةٌ تُفرض على ثيمٍ اسمُه «نهاريّ» تلغيه لا تحدّثه.**

       ⚠️ **وهذه هي «المواضع الثلاثة» التي حذّرتُ منها في
       `DECISIONS_NEEDED` بند ١**: اللونُ مكتوبٌ هنا وفي `globals.css`
       وفي الكتيّب — **ومن غيّر واحداً وحدَه صنع لونين في التطبيق.**
       **والثلاثةُ تتحرّك في هذه الدفعة والتي تليها.** */
    vars: {
      // #050505 لا #0D0D0D: أعمقُ درجتين على OLED، **والحدُّ بين الخلفية
      // والبطاقة يُرى بفارق الإضاءة لا بفارق اللون** (حجّةُ D-001 نفسُها،
      // وقد صارت أوضحَ لا أضعف)
      background: "#050505",
      surface: "#111111",
      "surface-2": "#181818",
      // #F7F7F7 لا #FFFFFF: **الأبيضُ الخالص على أسودٍ عميقٍ يهتزّ**
      // (halation)، ودرجةٌ تحته تُريح العينَ بلا أن تفقد التباين (≈18:1)
      foreground: "#F7F7F7",
      // 🆕 T482 — #D6D6D6 لا #B5B5B5 (أحمد ٢٠ نوفمبر بلقطة خالد: الكلامُ «حدّته ونظافته مو عالية»): الكلماتُ الرماديّة الصغيرة
      // (Shows · All · «5 left») بمقاس ١٢–١٤ كانت أنعمَ ما في الشاشة. السلّمُ كلُّه صعد درجةً ويبقى ثلاثَ درجاتٍ متميّزة:
      // F7 للنصّ · D6 للخافت · A0 للثالث
      muted: "#D6D6D6",
      // نصٌّ أسود على الأصفر لا أبيض: الأبيض على #FFD400 لا يُقرأ أصلاً
      // (تباين ~1.6)، والأسود عليه ~14 — لهذا وُجد رمز on-accent
      accent: "#FFD400",
      "accent-2": "#F59E0B",
      border: "#292929",
      "on-accent": "#050505",
      "on-accent-2": "#050505",
      elevated: "#181818",
      divider: "rgba(255, 255, 255, 0.08)",
      "surface-inverse": "#F7F7F7",
      "on-surface-inverse": "#050505",
      // النصُّ الخافت — الدرجةُ الثالثة في سلّم النصّ. 🆕 T482 — #A0A0A0 لا #777777: صعد مع `muted` (التبويباتُ غيرُ المختارة
      // في الشريط السفليّ منه)
      disabled: "#A0A0A0",
      verified: "#FFD400",
    },
    glowA: "rgba(255, 212, 0, 0.10)",
    glowB: "rgba(245, 158, 11, 0.05)",
    brand: ["#FFD200", "#FBBF24", "#F59E0B"],
  },
  {
    id: "charcoal",
    /* 🆕 **الفحمي** (D-1387، أحمد ١٣ أكتوبر بعد أربع درجاتٍ على لقطته: «ممتاز اعتمد الدرجة ذي»).
       🔑 **الأسودُ لونٌ أساسيٌّ عندنا** (نصُّه) — فهذا ليس رماديّاً بل **أسودٌ تقف عليه الأشياءُ فحميّة**:
       الأرضُ `#0D0D0F` هي أرضُ الثيم الرسميّ قبل D-454 تقريباً، **والبطاقاتُ أفتح منه بدرجةٍ تُرى** —
       في «لوبز» البطاقةُ تكاد تذوب في الصفحة (١٫١٤ بين الأرض والسطح)، وهنا تنفصل بلا ظلٍّ ولا حدٍّ ثقيل.
       ⚖️ **وأُوقفنا عند هذه الدرجة عمداً**: أغمقُ منها يجعل الثيمين ثيماً واحداً باسمين.
       **والأصفرُ وسلّمُ الهويّة نسخةُ «لوبز» حرفاً** — الفرقُ أرضٌ وأسطحٌ لا هويّة. */
    ar: "الفحمي",
    en: "Charcoal",
    vars: {
      background: "#0D0D0F",
      surface: "#171719",
      "surface-2": "#1F1F22",
      foreground: "#F5F5F5",
      // 🆕 T482 — صعد مع «لوبز» درجةً (كان #B4B4B8)، ببرودته نفسِها
      muted: "#D5D5D9",
      accent: "#FFD400",
      "accent-2": "#F59E0B",
      border: "#2B2B2E",
      "on-accent": "#0D0D0F",
      "on-accent-2": "#0D0D0F",
      elevated: "#1F1F22",
      divider: "rgba(255, 255, 255, 0.08)",
      "surface-inverse": "#F5F5F5",
      "on-surface-inverse": "#0D0D0F",
      disabled: "#A3A3A7", // 🆕 T482 — كان #828286، صعد مع `muted`
      verified: "#FFD400",
    },
    glowA: "rgba(255, 212, 0, 0.10)",
    glowB: "rgba(245, 158, 11, 0.05)",
    brand: ["#FFD200", "#FBBF24", "#F59E0B"],
  },
  {
    id: "amber",
    ar: "العنبر",
    en: "Amber",
    /* 🆕 D-1391 — **وصفةُ D-1388 نفسُها** (أحمد ١٣ أكتوبر بعد «قبل وبعد» على لقطته: «١ أ»): كحليٌّ أهدأ والعنبرُ
       يحمل اللون، **والخافتُ يُعلَن هنا** — كان يرث `#777777` فتباينُه ٤٫١٨ على هذه الأرض، تحت حدِّ القراءة (٤٫٩٧ الآن).
       ⚖️ **و`accent-2` الأخضرُ باقٍ بقراره** («٢ أ») مع أنّه قريبٌ من أخضر النجاح — قارئُه سطورٌ صغيرةٌ لا زرّ. */
    vars: {
      background: "#0A1019",
      surface: "#111A27",
      "surface-2": "#192433",
      foreground: "#E9EEF6",
      muted: "#98A6BC",
      accent: "#ffb43a",
      "accent-2": "#3ddc97",
      border: "#233044",
      "on-accent": "#1a1200",
      "on-accent-2": "#062015",
      elevated: "#192433",
      divider: "rgba(255, 255, 255, 0.08)",
      "surface-inverse": "#FFFFFF",
      "on-surface-inverse": "#0A1019",
      disabled: "#75839A",
    },
    glowA: "rgba(255, 180, 58, 0.08)",
    glowB: "rgba(61, 220, 151, 0.06)",
  },
  {
    id: "ocean",
    ar: "المحيط",
    en: "Ocean",
    /* 🆕 D-1388 — **أرضٌ أهدأ، واللونُ يحمله التمييزُ وحدَه** (مراجعةُ الثيمات، أحمد ١٣ أكتوبر: «أعتمد اقتراحك»).
       كانت الأرضُ والأسطحُ مشبّعةً بلون الثيم نفسِه، فبدا الثيمُ مصبوغاً كلُّه والملصقاتُ تُرى من خلف زجاجٍ ملوّن.
       الآن الأرضُ شبهُ محايدةٍ بلمسةٍ من الصبغة، **كما يقف أصفرُ «لوبز» على أسود** — الصبغةُ في الأزرار والرموز لا في الورق.
       والخافتُ يُعلَن هنا (كان يرث `#777777` فينزل تحت ٤٫٥ على أرضٍ ملوّنة). */
    vars: {
      background: "#060C15",
      surface: "#0D1622",
      "surface-2": "#14202F",
      foreground: "#EAF1FA",
      muted: "#98AAC2",
      accent: "#5CC8FF",
      "accent-2": "#6ee7c8",
      border: "#1F2E42",
      "on-accent": "#032033",
      "on-accent-2": "#04241d",
      elevated: "#14202F",
      divider: "rgba(255, 255, 255, 0.08)",
      "surface-inverse": "#FFFFFF",
      "on-surface-inverse": "#060C15",
      disabled: "#6F7F95",
    },
    glowA: "rgba(92, 200, 255, 0.10)",
    glowB: "rgba(110, 231, 200, 0.06)",
  },
  {
    id: "violet",
    ar: "البنفسجي",
    en: "Violet",
    /* 🆕 D-1388 — **أرضٌ أهدأ، واللونُ يحمله التمييزُ وحدَه** (مراجعةُ الثيمات، أحمد ١٣ أكتوبر: «أعتمد اقتراحك»).
       كانت الأرضُ والأسطحُ مشبّعةً بلون الثيم نفسِه، فبدا الثيمُ مصبوغاً كلُّه والملصقاتُ تُرى من خلف زجاجٍ ملوّن.
       الآن الأرضُ شبهُ محايدةٍ بلمسةٍ من الصبغة، **كما يقف أصفرُ «لوبز» على أسود** — الصبغةُ في الأزرار والرموز لا في الورق.
       والخافتُ يُعلَن هنا (كان يرث `#777777` فينزل تحت ٤٫٥ على أرضٍ ملوّنة). */
    vars: {
      background: "#0B0912",
      surface: "#14111D",
      "surface-2": "#1D1929",
      foreground: "#EEEAF8",
      muted: "#A9A2C2",
      accent: "#A78BFA",
      "accent-2": "#ff9ecd",
      border: "#2A243B",
      "on-accent": "#160B33",
      "on-accent-2": "#33091f",
      elevated: "#1D1929",
      divider: "rgba(255, 255, 255, 0.09)",
      "surface-inverse": "#FFFFFF",
      "on-surface-inverse": "#0B0912",
      disabled: "#80789A",
    },
    glowA: "rgba(167, 139, 250, 0.12)",
    glowB: "rgba(255, 158, 205, 0.07)",
  },
  {
    id: "crimson",
    ar: "القرمزي",
    en: "Crimson",
    /* 🆕 D-1388 — **أرضٌ أهدأ، واللونُ يحمله التمييزُ وحدَه** (مراجعةُ الثيمات، أحمد ١٣ أكتوبر: «أعتمد اقتراحك»).
       كانت الأرضُ والأسطحُ مشبّعةً بلون الثيم نفسِه، فبدا الثيمُ مصبوغاً كلُّه والملصقاتُ تُرى من خلف زجاجٍ ملوّن.
       الآن الأرضُ شبهُ محايدةٍ بلمسةٍ من الصبغة، **كما يقف أصفرُ «لوبز» على أسود** — الصبغةُ في الأزرار والرموز لا في الورق.
       والخافتُ يُعلَن هنا (كان يرث `#777777` فينزل تحت ٤٫٥ على أرضٍ ملوّنة). */
    /* 🔴 **والتمييزُ يبتعد عن أحمر الخطأ**: كان `#ff5d73` (صبغة ٣٥٢) بجوار `--error` `#ef4444` (صبغة ٠) —
       فزرُّ «حفظ» وزرُّ «حذف الحساب» لونٌ واحدٌ تقريباً. الورديُّ الياقوتيُّ `#FF6FA3` (٣٣٨) يبقى قرمزيّاً ولا يُقرأ خطراً. */
    vars: {
      background: "#100A0C",
      surface: "#1A1215",
      "surface-2": "#24191D",
      foreground: "#F8EDF0",
      muted: "#C2A7B0",
      accent: "#FF6FA3",
      "accent-2": "#ffb86b",
      border: "#36252B",
      "on-accent": "#33071A",
      "on-accent-2": "#331d05",
      elevated: "#24191D",
      divider: "rgba(255, 255, 255, 0.08)",
      "surface-inverse": "#FFFFFF",
      "on-surface-inverse": "#100A0C",
      disabled: "#8E7A81",
    },
    glowA: "rgba(255, 111, 163, 0.10)",
    glowB: "rgba(255, 184, 107, 0.06)",
  },
  {
    id: "forest",
    ar: "الغابة",
    en: "Forest",
    /* 🆕 D-1388 — **أرضٌ أهدأ، واللونُ يحمله التمييزُ وحدَه** (مراجعةُ الثيمات، أحمد ١٣ أكتوبر: «أعتمد اقتراحك»).
       كانت الأرضُ والأسطحُ مشبّعةً بلون الثيم نفسِه، فبدا الثيمُ مصبوغاً كلُّه والملصقاتُ تُرى من خلف زجاجٍ ملوّن.
       الآن الأرضُ شبهُ محايدةٍ بلمسةٍ من الصبغة، **كما يقف أصفرُ «لوبز» على أسود** — الصبغةُ في الأزرار والرموز لا في الورق.
       والخافتُ يُعلَن هنا (كان يرث `#777777` فينزل تحت ٤٫٥ على أرضٍ ملوّنة). */
    /* 🔴 **والتمييزُ يبتعد عن أخضر النجاح**: كان `#6ee787` (صبغة ١٣٢) على عشر درجاتٍ من `--success` (١٤٢) —
       فالزرُّ الأساسيُّ يُقرأ «تمّ». اليشميُّ `#5EE0B5` (١٦٠) يبقى غابةً ولا يُخلط بالنجاح. */
    vars: {
      background: "#070E0B",
      surface: "#0F1814",
      "surface-2": "#16221C",
      foreground: "#E8F4EE",
      muted: "#9DB8AA",
      accent: "#5EE0B5",
      "accent-2": "#ffd166",
      border: "#22322A",
      "on-accent": "#032619",
      "on-accent-2": "#2a1f02",
      elevated: "#16221C",
      divider: "rgba(255, 255, 255, 0.08)",
      "surface-inverse": "#FFFFFF",
      "on-surface-inverse": "#070E0B",
      disabled: "#71847A",
    },
    glowA: "rgba(94, 224, 181, 0.09)",
    glowB: "rgba(255, 209, 102, 0.05)",
  },
  {
    id: "daylight",
    /* 🆕 **الهويّةُ نصّاً تُعمَّق نهاراً وحدَها** (D-846): الثلاثيُّ
       الأصفرُ يبقى شعاراً وشريطَ تقدّمٍ كما هو (`brand` غيرُ معلَنةٍ
       هنا)، **وهذه درجتُه حين يصير حروفاً** — وهي درجاتُ `accent`
       و`accent-2` المكتوبةُ أدناه نفسُها (٤٫٥١ و٤٫٦ على `#f5f5f3`
       مقيسة)، **ودرجةٌ بينهما**. */
    brandText: ["#8a6d00", "#9c6404", "#b45309"],
    // النسخة النهارية من الهوية: رماديّاتٌ محايدة لا مزرقّة (الكتيّب بلا
    // أزرق أصلاً)، والأصفر يُعتَّم إلى ذهبيٍّ داكن #8A6D00 لأن #FFD200
    // على الأبيض لا يُقرأ نصّاً (تباين ~1.5 — والذهبي ~4.9). لون الهوية
    // في النهار درجةٌ أعمق من نفسه، لا لونٌ آخر.
    ar: "النهاري (فاتح)",
    en: "Daylight (light)",
    vars: {
      background: "#f5f5f3",
      surface: "#ffffff",
      "surface-2": "#ececea",
      foreground: "#0d0d0d",
      muted: "#5f5f5a",
      accent: "#8a6d00",
      "accent-2": "#b45309",
      border: "#dbdbd8",
      "on-accent": "#ffffff",
      "on-accent-2": "#ffffff",
      elevated: "#FFFFFF",
      divider: "rgba(13, 13, 13, 0.10)",
      "surface-inverse": "#0D0D0D",
      "on-surface-inverse": "#FFFFFF",
      /* الدلاليات تُعتَّم كما عُتِّم الأصفر (م٤): درجةٌ أعمق من نفسها
         لا لونٌ آخر — النجاح ‎#15803d (~4.7 على الأبيض) والخطأ ‎#b91c1c
         (~5.9) والتوثيق يستعير ذهبيّ النهار نفسه */
      success: "#15803d",
      error: "#b91c1c",
      verified: "#8a6d00",
      /* 🆕 D-1389 — **والخافتُ يُعتَّم كما عُتِّمت أخواتُه**: كان يرث `#777777` الداكنَ فتباينُه ٤٫١٠ على
         `#f5f5f3` — تحت حدِّ القراءة. `#6b6b66` درجةٌ أعمقُ منه لا لونٌ آخر (٤٫٩١ على الخلفية · ٤٫٥٣ على `surface-2`). */
      disabled: "#6b6b66",
      /* 🆕 **والعلامةُ تُقلب** (D-405): البيضاءُ بالألفا على ورقٍ أبيض
         لا تُرى — **وهذا دَينٌ أُعلن يومَ وُلد الشعار صورةً** (D-256)
         **وسُدَّ اليومَ بعد أن رُئي الثيمُ الفاتح حيّاً** (شرطُ D-220). */
      "logo-invert": "1",
      /* 🆕 **والظلُّ يُقلب كما قُلبت العلامة** (D-737): الحرفُ هنا داكنٌ
         فوق ملصقٍ تحت حجابٍ أبيض — **وهالةٌ سوداءُ تحته وسخٌ لا وضوح**
         (نصُّ `HomeHeader` حرفيّاً). **وأبيضُ ٩٠٪ لا ٧٠٪** لأن الهالةَ
         الفاتحةَ تنافس ورقةً بيضاءَ أصلاً، فما يكفي على السواد يذوب على
         البياض. */
      "art-shadow-color": "rgba(255, 255, 255, 0.9)",
      /* 🆕 **والحجابُ يثقل في النهار** (D-738، بحكمه بعد معاينة): **٦٥٪
         لا ٤٠٪** — الحرفُ هنا داكنٌ والملصقُ متوسّطٌ، **فالمسافةُ إلى
         البياض أطولُ من المسافة إلى السواد.** */
      "art-veil": "65%",
    },
    glowA: "rgba(255, 210, 0, 0.14)",
    glowB: "rgba(245, 158, 11, 0.07)",
  },
];

// تدرّج الهوية صار سُلَّماً أصفرَ واحداً لا ثلاثةَ ألوان: الكتيّب الرسمي
// لونان لا غير — أصفر وأسود — فالتدرّج درجات الأصفر نفسه
/* 🆕 **وسلّمُ العلامة يتبع الأصفرَ الجديد** (D-454): `--brand-1` هو
   `--accent` نفسُه في كلِّ تدرّجٍ في التطبيق — **ولو بقي `#FFD200`
   لجرى في شريط التقدّم لونٌ وفي الأيقونة فوقه لونٌ آخر**، وهو فارقٌ
   لا يُسمّى فيُقرأ خطأَ عرضٍ لا لونين. */
export const DEFAULT_BRAND: [string, string, string] = ["#FFD400", "#FBBF24", "#F59E0B"];

/**
 * 🆕 **درجةُ الهويّة حين تُقرأ نصّاً** (D-846).
 *
 * 🔑 **الهويّةُ لا تتبدّل، ودرجتُها حين تُقرأ تتبدّل**: `--brand-*` هي
 * الأصفرُ الذي يُرى في الشعار وأشرطة التقدّم في كلِّ ثيم — **وذاك
 * صحيحٌ ما دام سطحاً أو علامة.** 📏 **أمّا نصّاً على خلفيّة `daylight`
 * فتباينُه ١٫٣١–١٫٩٧ : ١** — **وهو ما كتبه تعريفُ الثيم النهاريِّ
 * نفسُه يومَ وُلد**: «#FFD200 على الأبيض لا يُقرأ نصّاً».
 *
 * **فالنهاريُّ وحدَه يعمّق الثلاثيَّ، وما عداه يرثه حرفاً** — ولهذا
 * `brandText` اختياريّةٌ لا مطلوبة: **الغيابُ يعني الهويّةَ كما هي**
 * (عُرفُ `success`/`error` في `semantic` — D-454).
 *
 * ⚠️ **ولا يُبنى هذا التدرّجُ من `--accent`/`--accent-2`**: 🔴 **جُرّب
 * فسقط** — **زوجُ الواجهة ليس درجتين من لونٍ واحد في كلِّ ثيم**
 * (`amber`: كهرمانيٌّ `#ffb43a` وأخضرُ `#3ddc97`) — **فيصير عنوانُ
 * العلامة تدرّجاً من لونين مختلفين.** **والقياسُ الحيُّ هو الذي أمسكها
 * بعد النشر** (D-662).
 */
export const DEFAULT_BRAND_TEXT: [string, string, string] = DEFAULT_BRAND;

export const DEFAULT_THEME = THEMES[0];

/**
 * 🆕 **سلّمُ شريط التقدّم — من لون الثيم لا من الهويّة** (D-887، حكمُ
 * أحمد على سؤال D-825 القديم «شريطُ التقدّم هويّةٌ أم واجهة؟»: «هويّة —
 * يتبع لون المستخدم»). **لونُ المستخدم اليومَ هو ثيمُه** (D-848 أسقط
 * اللونَ الراكب) — **فالشريطُ الأزرق في `ocean` والأخضرُ في `forest`**،
 * بينما بقي أصفرَ الهويّة في كلِّ ثيم.
 *
 * 🔑 **درجاتُ لونٍ واحد لا لونان**: القاعدةُ المكتوبة فوق (`DEFAULT_BRAND_TEXT`)
 * حرّمت بناءَ تدرّجٍ من `--accent` + `--accent-2` لأنّهما ليسا درجتين من
 * لونٍ واحد في كلِّ ثيم — **فالسلّمُ هنا من `accent` وحدَه** بتعتيمٍ
 * متدرّج في HSL (الصبغةُ والإشباعُ ثابتان، والإضاءةُ تنزل) — نظيرُ
 * `#FFD400 → #FBBF24 → #F59E0B` في الهويّة. **والثيمُ الذي يملك `brand`
 * صريحاً (لوبز) يبقى على سلّمه** فلا يتغيّر شريطٌ واحدٌ عند من لم يبدّل ثيمَه.
 * ⚠️ **والهويّةُ (`--brand-*`) لا تُمسّ**: الشعارُ وعنوانُ العلامة كما كانا.
 */
export function progressLadder(accent: string): [string, string, string] {
  const hex = accent.replace("#", "");
  const n = parseInt(hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex, 16);
  if (Number.isNaN(n)) return DEFAULT_BRAND;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let sat = 0;
  if (max !== min) {
    const d = max - min;
    sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const toHex = (light: number) => {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    let rr = light;
    let gg = light;
    let bb = light;
    if (sat !== 0) {
      const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
      const pp = 2 * light - q;
      rr = hue2rgb(pp, q, h + 1 / 3);
      gg = hue2rgb(pp, q, h);
      bb = hue2rgb(pp, q, h - 1 / 3);
    }
    const c = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0");
    return `#${c(rr)}${c(gg)}${c(bb)}`;
  };
  /* ثلاثُ درجاتٍ تنزل ٠ · ٨٪ · ١٦٪ — قريبةٌ من فرق الإضاءة بين درجات
     الهويّة الثلاث، فلا يُقرأ الشريطُ لونين */
  return [toHex(l), toHex(Math.max(0.08, l - 0.08)), toHex(Math.max(0.08, l - 0.16))];
}

/* 🗑️ **سجلُّ لون التمييز الشخصيِّ سقط بكامله** (D-848، حكمُ أحمد
   بلقطةٍ محوَّطة: «ألوان الثيم الإضافيّة هذي احذفها بالكامل»).

   **كان `ACCENTS` وثمانيَ دوائرَ و`themeAccent`/`accentVars`/`accentCss`
   و`isThemeAccent`** — **لونٌ يركب فوق أيِّ ثيمٍ ويعبر إلى زائر ملفّك**
   (D-825 · الهجرة ١٦٣).

   🔑 **والحجّةُ التي أسقطته**: **صار للتطبيق مصدران للّون الواحد** —
   **الثيمُ يقول `--accent` وهذا يكتبه فوقه** — **وكلُّ قرارٍ في اللون
   بعدها يسأل «أيّهما يفوز؟».** ⚖️ **وهو نقضٌ صريحٌ لـD-825 بيد
   صاحبها**، **وسؤالُها المفتوح «شريطُ التقدّم هويّةٌ أم واجهة؟» يسقط
   معها.**

   ⚠️ **والثيماتُ كلُّها باقيةٌ كما هي** — **الذي سقط هو ما يركب
   فوقها.** ⚠️ **والعمودُ `profiles.theme_accent` باقٍ بلا كاتبٍ ولا
   قارئ** حتّى تُسقطه هجرةٌ لاحقة (D-214/D-538). */

/** فاتحٌ أم داكن — يقرؤه `color-scheme` في الويب وشريطُ حالة الهاتف في التطبيق، فلا تُكتب القاعدةُ مرّتين */
export function themeScheme(t: Theme): "light" | "dark" {
  return t.scheme ?? (t.id === "daylight" ? "light" : "dark");
}

/* ====== 🆕 T690 — «صمّم لونك» (أحمد ٢ ديسمبر «٢أ»: «بعض الخيارات محدوده و بعضها مسموح اي لون») ======
   ⚖️ **ثيمٌ كاملٌ واحدٌ لا لونٌ يركب فوق ثيم**: D-848 أسقط «اللونَ الإضافيَّ» لأنّه صنع مصدرين للّون الواحد («أيُّهما يفوز؟»).
   هنا لا مصدرَ ثانياً — الأرضُ ولونُ التمييز معرّفٌ واحدٌ في `profiles.theme` نفسِه — بلا عمودٍ ولا هجرة.
   🆕 T695 — **والأرضُ صارت حرّةً أيضاً** (أحمد ٢ ديسمبر: «الفحمي و الأسود احذف هذي الألوان و خلها شريط يختار لون الخلفية الي
   تناسبه و الخط يتم تحديد تلقائي بناء على لون الخلفية» ثمّ «٢ ب»: شريطان، اللونُ ودرجتُه): المعرّفُ `custom:<rrggbb>:<rrggbb>`
   (الأرضُ ثمّ لونُ التمييز)، والحبرُ أبيضُ أو أسودُ بأيِّهما أقرأ على الأرض، والأسطحُ والحدودُ والخافتُ تُشتقّ منهما.
   الصيغةُ الأولى (`custom:loopz|charcoal|daylight:<rrggbb>`) تُقرأ كما هي — أرضُها أرضُ ذلك الثيم بلوحته الأصليّة.
   🔒 **وحارسُ اللون في الخادم والتطبيق معاً** (`guardAccent`): تباينٌ ≥ ٤٫٥ على الأرض لأنّ لونَ التمييز يُقرأ نصّاً، ولا أخضرَ
   قريبٌ من «تمّ» (حجّةُ D-1388 في «الغابة») ولا أحمرَ قريبٌ من الخطأ (حجّتُه في «القرمزي»). */
export const CUSTOM_BASES = ["loopz", "charcoal", "daylight"] as const;
export type CustomBase = (typeof CUSTOM_BASES)[number];
/* 🆕 T708 — **ومقطعٌ ثالثٌ اختياريّ لِلّمسة والتدرّج** (أحمد ٢ ديسمبر «ب»: «اكتفي بلون الخلفية و اللون الثاني و حط خيارات مثل جلوي
   و لامع … تدرج على اسود او ابيض علوي او سفلي»): ثلاثةُ أحرف — اللمسةُ `f` سادة · `g` متوهّج · `s` لامع، ثمّ التدرّجُ `n` بلا ·
   `k` إلى الأسود · `w` إلى الأبيض، ثمّ الحافّةُ `t` أعلى · `b` أسفل. **يُكتب فقط إن خالف «سادةً بلا تدرّج»**، فكلُّ معرّفٍ حُفظ قبله
   هو نفسُه حرفاً ولا يتغيّر عند أحد */
const CUSTOM_RE = /^custom:(loopz|charcoal|daylight|[0-9a-f]{6}):([0-9a-f]{6})(?::([fgs])([nkw])([tb]))?$/;
export type ThemeFinish = "flat" | "glow" | "gloss";
export type WashTo = "none" | "black" | "white";
export type WashFrom = "top" | "bottom";
/** ما يُختار في «صمّم لونك» فوق اللونين */
export type ThemeLook = { finish: ThemeFinish; to: WashTo; from: WashFrom };
export const PLAIN_LOOK: ThemeLook = { finish: "flat", to: "none", from: "top" };
const FINISH_CODE: Record<ThemeFinish, string> = { flat: "f", glow: "g", gloss: "s" };
const WASH_CODE: Record<WashTo, string> = { none: "n", black: "k", white: "w" };
function lookOf(f?: string, w?: string, e?: string): ThemeLook {
  if (!f) return PLAIN_LOOK;
  const finish = (Object.keys(FINISH_CODE) as ThemeFinish[]).find((k) => FINISH_CODE[k] === f) ?? "flat";
  const to = (Object.keys(WASH_CODE) as WashTo[]).find((k) => WASH_CODE[k] === w) ?? "none";
  return { finish, to, from: e === "b" ? "bottom" : "top" };
}
function lookSuffix(l: ThemeLook): string {
  /* الحافّةُ بلا معنى حين لا تدرّج — فتُكتب «أعلى» دائماً، كي لا يصير للون الواحد معرّفان */
  if (l.finish === "flat" && l.to === "none") return "";
  return `:${FINISH_CODE[l.finish]}${WASH_CODE[l.to]}${l.to === "none" ? "t" : l.from === "bottom" ? "b" : "t"}`;
}
/** أرضُ اللوحة حين يُختار تدرّج: الأسودُ أسودُ «لوبز» والأبيضُ أبيضُ «النهاري» — فيأخذ كلٌّ لوحتَه المصمَّمة كما هي */
function washBase(to: WashTo): string | null {
  if (to === "none") return null;
  return THEMES.find((t) => t.id === (to === "black" ? "loopz" : "daylight"))!.vars.background.toLowerCase();
}

/** الأرضُ لوناً: اسمُ أرضٍ قديمة يصير لونَها، واللونُ يُكتب بحروفٍ صغيرة */
function bgHexOf(bg: string): string {
  if ((CUSTOM_BASES as readonly string[]).includes(bg)) return THEMES.find((t) => t.id === bg)!.vars.background.toLowerCase();
  const m = /^#?([0-9a-f]{6})$/i.exec(bg.trim());
  return m ? `#${m[1].toLowerCase()}` : DEFAULT_THEME.vars.background.toLowerCase();
}

/** ثيمٌ مصنوع؟ يُرجع أرضَه ولونَه كما حُفظا (اللونُ بعد الحارس) */
export function parseCustomTheme(id: string | null | undefined): { bg: string; accent: string; look: ThemeLook } | null {
  const m = typeof id === "string" ? CUSTOM_RE.exec(id.trim().toLowerCase()) : null;
  return m ? { bg: bgHexOf(m[1]), accent: `#${m[2]}`, look: lookOf(m[3], m[4], m[5]) } : null;
}

/** الأرضُ التي يُحرس عليها لونُ التمييز ويُقرأ عليها النصّ: أرضُ التدرّج إن وُجد، وإلّا اللونُ المختار نفسُه */
export function paletteBgOf(bg: string, look: ThemeLook = PLAIN_LOOK): string {
  return washBase(look.to) ?? bgHexOf(bg);
}

/** المعرّفُ المحفوظ — اللونُ يمرّ بالحارس على أرضه قبل أن يُكتب، فالمحفوظُ هو ما يُرسم */
export function customThemeId(bg: string, hex: string, look: ThemeLook = PLAIN_LOOK): string {
  const b = bgHexOf(bg);
  return `custom:${b.slice(1)}:${guardAccent(hex, paletteBgOf(b, look)).slice(1)}${lookSuffix(look)}`;
}

/** معرّفٌ يُقبل: أحدُ الثابتة أو مصنوعٌ صحيح — كاتبٌ واحدٌ للخادم والتطبيق */
export function isThemeId(id: unknown): id is string {
  return typeof id === "string" && (THEMES.some((t) => t.id === id) || parseCustomTheme(id) !== null);
}

/** الصيغةُ المحفوظة: الثابتُ كما هو، والمصنوعُ بصيغته الجديدة ولونٍ مرّ بالحارس */
export function normalizeThemeId(id: string): string {
  const c = parseCustomTheme(id);
  return c ? customThemeId(c.bg, c.accent, c.look) : id;
}

/** فاتحٌ؟ — للأماكن التي كانت تسأل `=== "daylight"` نصّاً (الثيمُ المصنوعُ على النهاريّ فاتحٌ مثله) */
export function isLightTheme(id: string | null | undefined): boolean {
  return themeScheme(themeById(id)) === "light";
}

function rgbOf(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hexOf(r: number, g: number, b: number): string {
  const c = (x: number) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
function lum([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** نسبةُ التباين (WCAG) بين لونين */
export function contrastOf(a: string, b: string): number {
  const x = rgbOf(a);
  const y = rgbOf(b);
  if (!x || !y) return 1;
  const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}
function toHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}
export function hslHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return hexOf(f(0) * 255, f(8) * 255, f(4) * 255);
}

/** درجةُ اللون وإشباعُه وإضاءتُه — لمقابض الأشرطة في الواجهتين */
export function hslOf(hex: string): [number, number, number] {
  return toHsl(rgbOf(hex) ?? rgbOf(DEFAULT_THEME.vars.background)!);
}

/** 🆕 T695 — **أرضُ «صمّم لونك» من ثلاثة أشرطة** (أحمد «٢ ب» ثمّ «ضيف شريط ثالث»): الصبغةُ (٠–٣٦٠)، وقوّتُها من الرماديّ الخالص
    إلى `BG_SAT_MAX`، والدرجةُ من الداكن إلى الفاتح. **سقفُ القوّة ٦٠٪**: أرضٌ ملوّنةٌ لا صارخة — الصارخةُ تُتعب العينَ تحت النصّ.
    والرماديُّ (صفر) يعيد «الفحمي» و«الأسود» و«الأبيض» لمن أرادها بعد أن خرجت أزرارُها */
export const BG_SAT = 0.42;
export const BG_SAT_MAX = 0.6;
export const BG_LEVEL_MIN = 0.03;
export const BG_LEVEL_MAX = 0.97;
export function customBg(hue: number, level: number, sat: number = BG_SAT): string {
  return hslHex(((hue % 360) + 360) % 360, Math.min(BG_SAT_MAX, Math.max(0, sat)), Math.min(BG_LEVEL_MAX, Math.max(BG_LEVEL_MIN, level)));
}

/** الأرضُ داكنةٌ أم فاتحة؟ — بأيِّ الحبرين أقرأ عليها (الأبيضُ عند التعادل: هويّةُ لوبز داكنة) */
function bgScheme(bg: string): "light" | "dark" {
  return contrastOf(bg, "#ffffff") >= contrastOf(bg, "#000000") ? "dark" : "light";
}

function mixHex(a: string, b: string, t: number): string {
  const x = rgbOf(a)!, y = rgbOf(b)!;
  return hexOf(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

/** صبغاتٌ ممنوعة: أخضرُ «تمّ» (١٤٢) وأحمرُ الخطأ (٠) — يُزاح اللونُ إلى أقرب طرفٍ آمن ويبقى من عائلته */
const BANNED_HUES: [number, number][] = [
  [105, 158],
  [348, 372],
];
/** هامشٌ خارجَ النطاق الممنوع: الدرجةُ المُزاحة تبقى خارجه بعد تقريبها إلى hex، فالحارسُ مرّتين = مرّةً واحدة */
const HUE_MARGIN = 2;

function banned(h: number, s: number): boolean {
  if (s <= 0.25) return false;
  return BANNED_HUES.some(([a, b]) => {
    const hh = h < a && b > 360 ? h + 360 : h;
    return hh > a && hh < b;
  });
}

/**
 * 🔒 **حارسُ اللون**: يُرجع أقربَ لونٍ إلى ما اختاره يُقرأ على أرضه. اللونُ الحرُّ حرٌّ في صبغته؛ يتغيّر منه ما يلزم فقط —
 * الصبغةُ إن وقعت في نطاقٍ ممنوع (وهو مشبَّع)، ثمّ الإضاءةُ حتّى يبلغ التباينُ ٤٫٥ على أرضه.
 */
export function guardAccent(hex: string, base: string): string {
  /* التقريبُ إلى hex يحرّك الدرجةَ قليلاً حين يقلّ الإشباع — فيُعاد الحارسُ حتّى يثبت (مرّتان تكفيان، والسقفُ أربع):
     ما يُحفظ هو ما يعطيه الحارسُ لنفسه، فالتطبيقُ والخادمُ والجهازُ يتّفقون */
  const bg = bgHexOf(base);
  let cur = guardOnce(hex, bg);
  for (let i = 0; i < 4; i++) {
    const next = guardOnce(cur, bg);
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

function guardOnce(hex: string, bg: string): string {
  const rgb = rgbOf(hex) ?? rgbOf(DEFAULT_THEME.vars.accent)!;
  const [h0, s, l0] = toHsl(rgb);
  /* لونٌ يمرّ بالشرطين يعود كما هو حرفاً — فالحارسُ ثابتٌ إن أُعيد (التطبيقُ ثمّ الخادمُ ثمّ الجهاز) */
  if (!banned(h0, s) && contrastOf(hexOf(...rgb), bg) >= 4.5) return hexOf(...rgb);
  let h = h0;
  let l = l0;
  if (s > 0.25) {
    for (const [a, b] of BANNED_HUES) {
      const hh = h < a && b > 360 ? h + 360 : h;
      if (hh > a && hh < b) h = (hh - a < b - hh ? a - HUE_MARGIN : b + HUE_MARGIN + 360) % 360;
    }
  }
  /* يبتعد اللونُ عن أرضه نحو حبرها: يفتح على الداكنة ويعتم على الفاتحة */
  const light = bgScheme(bg) === "light";
  let out = hslHex(h, s, l);
  for (let i = 0; i < 40 && contrastOf(out, bg) < 4.5; i++) {
    l = light ? Math.max(0, l - 0.02) : Math.min(1, l + 0.02);
    out = hslHex(h, s, l);
  }
  return out;
}

/** 🆕 T708 — **الأرضُ من شريطٍ واحد** (أحمد شطب «قوّتها» و«درجتها»): اللونُ وحدَه يُختار، بقوّةٍ ودرجةٍ ثابتتين داكنتين — أرضٌ
    ملوّنةٌ يُقرأ عليها الأبيض. والفاتحُ لمن أراده صار «تدرّجاً إلى الأبيض» لا درجةً في شريط */
export const PICK_SAT = 0.5;
export const PICK_LEVEL = 0.2;
export function pickBg(hue: number): string {
  return customBg(hue, PICK_LEVEL, PICK_SAT);
}

/** شريطُ لون التدرّج: صبغةُ الأرض المختارة بدرجةٍ تُقرأ عليها حروفُ اللوحة — داكنةٌ فوق الأسود وفاتحةٌ فوق الأبيض */
function washBand(bg: string, to: WashTo): string {
  const [h, s] = hslOf(bg);
  return customBg(h, to === "white" ? 0.86 : 0.22, Math.max(0.35, s));
}

/** بلاطاتُ التدرّج الخمس بترتيبها في الواجهتين (أحمد «ب»): بلا · أسودُ من الأعلى · من الأسفل · أبيضُ من الأعلى · من الأسفل */
export const WASH_CHOICES: { to: WashTo; from: WashFrom }[] = [
  { to: "none", from: "top" },
  { to: "black", from: "top" },
  { to: "black", from: "bottom" },
  { to: "white", from: "top" },
  { to: "white", from: "bottom" },
];
/** لونا البلاطة: شريطُ اللون وأرضُه — تُرسم بلونِ الخلفية المختار الآن، فيُرى كلُّ تدرّجٍ قبل لمسه */
export function washTile(chosen: string, to: WashTo): { band: string; base: string } {
  const c = bgHexOf(chosen);
  return to === "none" ? { band: c, base: c } : { band: washBand(c, to), base: washBase(to)! };
}

const customCache = new Map<string, Theme>();
function customTheme(chosen: string, accentRaw: string, id: string, look: ThemeLook = PLAIN_LOOK): Theme {
  const hit = customCache.get(id);
  if (hit) return hit;
  /* مع التدرّج تصير الأرضُ أسودَ «لوبز» أو أبيضَ «النهاري» بلوحتيهما، ولونُك شريطٌ عند الحافّة يذوب فيها */
  const bg = paletteBgOf(chosen, look);
  const scheme = bgScheme(bg);
  /* أرضٌ هي أرضُ ثيمٍ ثابتٍ حرفاً (الصيغةُ الأولى، أو من اختار الأسودَ نفسَه) تأخذ لوحتَه المصمَّمة كما هي */
  const fixed = THEMES.find((t) => (CUSTOM_BASES as readonly string[]).includes(t.id) && t.vars.background.toLowerCase() === bg);
  const tpl = fixed ?? (scheme === "light" ? THEMES.find((t) => t.id === "daylight")! : DEFAULT_THEME);
  let vars: Theme["vars"] = { ...tpl.vars };
  if (!fixed) {
    /* 🆕 T695 — **الحبرُ من الأرض** (أحمد: «الخط يتم تحديد تلقائي بناء على لون الخلفية»): حبرُ القالب إن قُرئ بقوّة (٧)، وإلّا
       الأبيضُ أو الأسودُ الخالص. وكلُّ سطحٍ وحدٍّ مزيجٌ من الأرض نحو الحبر — سُلَّمُ العمق نفسُه على أيِّ لون */
    const pure = scheme === "dark" ? "#ffffff" : "#000000";
    const fg = contrastOf(tpl.vars.foreground, bg) >= 7 ? tpl.vars.foreground : pure;
    let mt = 0.62;
    while (mt < 1 && contrastOf(mixHex(bg, fg, mt), bg) < 4.5) mt += 0.04;
    vars = {
      ...vars,
      background: bg,
      surface: mixHex(bg, fg, 0.05),
      "surface-2": mixHex(bg, fg, 0.09),
      elevated: mixHex(bg, fg, 0.07),
      border: mixHex(bg, fg, 0.16),
      divider: mixHex(bg, fg, 0.1),
      foreground: fg,
      muted: mixHex(bg, fg, Math.min(1, mt)),
      disabled: mixHex(bg, fg, 0.38),
      "surface-inverse": fg,
      "on-surface-inverse": bg,
    };
  }
  const accent = guardAccent(accentRaw, bg);
  const [h, s, l] = toHsl(rgbOf(accent)!);
  /* الثاني درجةٌ أعمق من اللون نفسِه (قاعدةُ `progressLadder`: درجاتُ لونٍ واحد لا لونان) */
  const accent2 = hslHex(h, s, scheme === "light" ? Math.max(0.12, l - 0.08) : Math.max(0.3, l - 0.12));
  const ink = (c: string) => (contrastOf(c, "#050505") >= contrastOf(c, "#ffffff") ? "#050505" : "#ffffff");
  const [r, g, bl] = rgbOf(accent)!;
  const [r2, g2, b2] = rgbOf(accent2)!;
  const t: Theme = {
    ...tpl,
    id,
    ar: "لونك",
    en: "Your colour",
    vars: { ...vars, accent, "accent-2": accent2, "on-accent": ink(accent), "on-accent-2": ink(accent2) },
    glowA: `rgba(${r}, ${g}, ${bl}, 0.10)`,
    glowB: `rgba(${r2}, ${g2}, ${b2}, 0.05)`,
    /* الهويّةُ (الشعارُ وعنوانُ العلامة) أصفرُها كما هو؛ شريطُ التقدّم يتبع لونَك (D-887) */
    brand: undefined,
    scheme,
    ...(look.finish !== "flat" ? { finish: look.finish } : {}),
    ...(look.to !== "none" ? { wash: { band: washBand(chosen, look.to), from: look.from } } : {}),
  };
  /* السحبُ على الأشرطة يصنع معرّفاتٍ كثيرة — الذاكرةُ تُفرَغ قبل أن تكبر */
  if (customCache.size > 64) customCache.clear();
  customCache.set(id, t);
  return t;
}

export function themeById(id: string | null | undefined): Theme {
  const fixed = THEMES.find((t) => t.id === id);
  if (fixed) return fixed;
  const c = parseCustomTheme(id);
  return c ? customTheme(c.bg, c.accent, `custom:${c.bg.slice(1)}:${c.accent.slice(1)}${lookSuffix(c.look)}`, c.look) : DEFAULT_THEME;
}

export function themeName(t: Theme, locale: "ar" | "en") {
  return locale === "en" ? t.en : t.ar;
}

/**
 * CSS يُحقن في <head> فيتجاوز قيم :root الافتراضية.
 *
 * `elevated` و`divider` و`surface-inverse` تُكتب هنا الآن بعد أن كانت
 * ثابتةً في globals.css: قيمها الداكنة كانت تُطبَّق على الثيم الفاتح أيضاً،
 * فكل ورقةٍ منبثقة تخرج سوداء على صفحةٍ بيضاء، وزرُّ الفعل الأول الأبيض
 * يختفي على سطحٍ أبيض. اللون الدلاليّ (نجاح/خطأ/توثيق) معناه ثابتٌ عبر
 * اللوحات، ودرجتُه تتبدّل حيث لا تُقرأ الافتراضية (النهاري — م٤): الغياب
 * يعني قيمة globals.css فلا يُكتب المتغير أصلاً.
 */
/** تصريحاتُ لوحةٍ واحدة — يقرؤها `:root` وجزيرةُ الحبر الداكن (D-1258) فلا تُكتب القائمةُ مرّتين */
/**
 * 🆕 T708 — **اللمسةُ والتدرّجُ متغيّراتٌ تُكتب دائماً** (لا تُترك للوراثة): جزيرةُ ثيمٍ داخل الصفحة (ملفُّ غيرك بثيمه) تعلن لمستَها
 * هي، وإلّا ورثت هالةَ القارئ. `globals.css` يقرؤها في ثلاثة مواضع فقط: طبقةُ الصفحة خلف المحتوى، والرأسُ الثابتُ المعتم
 * (`.lz-wash-top`)، وهالةُ وبريقُ ما يُضغط ولونُه لونُ التمييز (زرٌّ · رابطٌ · اختيارٌ مختار — كالتطبيق) — وكلُّها في طبقة الأساس،
 * فما كتب ظلَّه أو صورتَه بيده يبقى كما هو.
 */
export function finishGlow(t: Theme): string | null {
  if (t.finish !== "glow") return null;
  const [r, g, b] = rgbOf(t.vars.accent)!;
  /* ١٠ لا أكثر: هالةٌ أعرضُ تُقصّ مسطّحةً عند حافّة ورقةٍ تتمرّر أو صفِّ رقاقاتٍ بلا حشو (مراجعةُ الآيفون والأندرويد) */
  return `0 0 10px rgba(${r}, ${g}, ${b}, 0.6), 0 0 3px rgba(${r}, ${g}, ${b}, 0.7)`;
}
export function finishSheen(t: Theme): string | null {
  if (t.finish !== "gloss") return null;
  return themeScheme(t) === "light"
    ? "linear-gradient(180deg, rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0) 58%)"
    : "linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 58%)";
}
/** تدرّجُ الصفحة نصّاً — من حافّته إلى ٦٥٪ ثمّ الأرضُ وحدها (كرأس الملفّ في TV Time الذي أرسله أحمد) */
export function washCss(t: Theme): string | null {
  if (!t.wash) return null;
  /* النهايةُ لونُ الشريط نفسُه بشفافيّةٍ تامّة لا `transparent` (أسودَ شفّافاً): فلا يمرّ التدرّجُ بظلٍّ رماديّ، والتطبيقُ يقرأ النصَّ نفسَه */
  const [r, g, b] = rgbOf(t.wash.band)!;
  return `linear-gradient(${t.wash.from === "bottom" ? "to top" : "to bottom"}, ${t.wash.band} 0%, rgba(${r}, ${g}, ${b}, 0) 65%)`;
}
function lookDecls(t: Theme): string {
  const wash = washCss(t);
  return `--finish-glow:${finishGlow(t) ?? "none"};--finish-sheen:${finishSheen(t) ?? "none"};--wash:${wash ?? "none"};--body-bg:${wash ? "transparent" : "var(--background)"};`;
}

function themeDecls(t: Theme) {
  const v = t.vars;
  // تدرّج الشعار يتبع الهوية لا الثيم: الثيمات تغيّر لون الواجهة، أما
  // العلامة فتبقى كما هي في كل مكان تُرى فيه
  const b = t.brand ?? DEFAULT_BRAND;
  /* 🆕 ودرجةُ الهويّة حين تُقرأ نصّاً (D-846) — انظر `DEFAULT_BRAND_TEXT` */
  const bt = t.brandText ?? t.brand ?? DEFAULT_BRAND_TEXT;
  /* 🆕 وسلّمُ شريط التقدّم من لون الثيم (D-887) — انظر `progressLadder` */
  const pg = t.brand ?? progressLadder(v.accent);
  const semantic =
    (v.success ? `--success:${v.success};` : "") +
    (v.error ? `--error:${v.error};` : "") +
    (v.verified ? `--verified:${v.verified};` : "") +
    /* 🆕 والخافتُ كأخواته: **يُكتب إن وُجد ويسقط إن غاب** (D-454) —
       فالثيمُ الذي لم يعلن درجتَه يرث افتراضَ `globals.css` */
    (v.disabled ? `--disabled:${v.disabled};` : "") +
    (v["logo-invert"] ? `--logo-invert:${v["logo-invert"]};` : "") +
    /* 🆕 **وظلُّ الفنِّ كأخواته** (D-737): النهاريُّ وحدَه يقلبه أبيض */
    (v["art-shadow-color"] ? `--art-shadow-color:${v["art-shadow-color"]};` : "") +
    /* 🆕 **وحجابُ الفنِّ كأخيه** (D-738): النهاريُّ وحدَه يرفعه */
    (v["art-veil"] ? `--art-veil:${v["art-veil"]};` : "") +
    lookDecls(t);
  return `--background:${v.background};--surface:${v.surface};--surface-2:${v["surface-2"]};--foreground:${v.foreground};--muted:${v.muted};--accent:${v.accent};--accent-2:${v["accent-2"]};--border:${v.border};--on-accent:${v["on-accent"]};--on-accent-2:${v["on-accent-2"]};--glow-a:${t.glowA};--glow-b:${t.glowB};--brand-1:${b[0]};--brand-2:${b[1]};--brand-3:${b[2]};--brand-text-1:${bt[0]};--brand-text-2:${bt[1]};--brand-text-3:${bt[2]};--progress-1:${pg[0]};--progress-2:${pg[1]};--progress-3:${pg[2]};--elevated:${v.elevated};--divider:${v.divider};--surface-inverse:${v["surface-inverse"]};--on-surface-inverse:${v["on-surface-inverse"]};${semantic}`;
}

/* 🆕 D-1258 — ما يعلنه «النهاري» وحدَه من الدلاليّات: الجزيرةُ الداكنةُ داخله تردّها إلى افتراض `globals.css`
   (الثيمُ الرسميُّ لا يعلنها فلا يكتبها `themeDecls`) — وإلّا ورثت أخضرَ النهار وهالتَه البيضاء على أرضٍ سوداء */
const INK_RESETS =
  "--success:#22c55e;--error:#ef4444;--logo-invert:0;--art-shadow-color:rgba(0, 0, 0, 0.7);--art-veil:40%;";

/**
 * 🆕 T690 — **ثيمٌ لجزءٍ من الصفحة** (ملفُّ غيرك بثيم صاحبه، أحمد «٣أ»): اللوحةُ كاملةً على محدِّدٍ واحد، وأرضيّتُه ونصُّه منها —
 * المتغيّراتُ تُورَّث فكلُّ ما فيه يلبسها، وشريطُ التطبيق خارجَه يبقى بثيم القارئ (حجّةُ D-825 نفسُها). القيمُ من `themeById`
 * وحده (الثابتةُ أو المصنوعةُ بعد الحارس) — لا نصَّ مستخدمٍ في الـCSS.
 */
export function themeScopeCss(t: Theme, selector: string) {
  /* الداكنُ داخل صفحةٍ نهاريّة يردّ ما يعلنه «النهاري» وحده (العلامةُ المقلوبة · ظلُّ الفنّ الأبيض · الأخضرُ المعتَّم) — وصفةُ جزيرة D-1258 */
  const reset = themeScheme(t) === "dark" ? INK_RESETS : "";
  return `${selector}{color-scheme:${themeScheme(t)};${reset}${themeDecls(t)}background:var(--background);color:var(--foreground)}`;
}

export function themeCss(t: Theme) {
  /* 🔴 🆕 **`color-scheme` — قماشُ المتصفّح نفسُه** (D-532، برقُ الإقلاع
     والدخول الأبيض): iOS يرسم «قماشَ الوكيل» — لا صفحتَنا — في الفجوات
     التي لا HTML مرسوماً فيها: بين انقضاء splash النظام وأوّل رسم، وبين
     مستندٍ ومستندٍ في التنقّل الكامل، وعند العودة من دخول Google.
     **ولونُه الافتراضيُّ أبيض** — وهو البرقُ بعينه، **ولا تصميمَ شاشةِ
     إقلاعٍ يستطيع تغطيتَه لأنه يظهر قبل أن يوجد HTML أصلاً** (ولهذا نجا
     من تصميمَي الشاشة كليهما). **و`color-scheme` هي أداةُ المنصّة
     المخصَّصةُ لهذا القماش بالذات** — فيصير داكناً مع الثيمات الداكنة
     وفاتحاً مع النهاريّ. */
  const scheme = themeScheme(t);
  /* ⚖️ 🆕 D-1258 — **جزيرةُ حبرٍ داكن داخل الثيم الفاتح** (`data-ink="dark"`): ما بداخلها يلبس لوحةَ الثيم الرسميّ
     كاملةً — بطاقةُ القائمة داكنةٌ في «النهاري» كما في التطبيق (D-1257: «الأبيض وهو مغطّي عالعمل مزعج»). تُكتب
     للفاتح وحدَه: في الثيمات الداكنة السِّمةُ بلا أثر والبطاقةُ بألوان ثيم صاحبها كما كانت. والمتغيّراتُ تُقرأ في
     موضع الاستعمال، فكلُّ ما يُمرَّر إلى البطاقة من أبنائها يتبعها بلا لمس. */
  const ink = scheme === "light" ? `[data-ink="dark"]{color-scheme:dark;${INK_RESETS}${themeDecls(DEFAULT_THEME)}}` : "";
  return `:root{color-scheme:${scheme};${themeDecls(t)}}${ink}`;
}


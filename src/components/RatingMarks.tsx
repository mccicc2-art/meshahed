/**
 * شعارا التقييم — IMDb والطماطم — في بيتٍ واحد (قاعدة ٦: نسخة ثانية خطأ).
 *
 * انفصلا عن `HeroRatings` يوم احتاجهما مكوّن عميل (تقييمات الحلقات في
 * EpisodeTracker): استيراد HeroRatings هناك كان سيجرّ omdb/tmdb —
 * وحدات خادمٍ بمفاتيحها — إلى حزمة المتصفح. الشعاران وسمان خالصان
 * بلا لون ثيم: ألوان العلامتين ثابتة كشعارات المنصّات في WatchChip.
 */

/** شعار IMDb: المستطيل الأصفر بحروفٍ سوداء — هو الشعار نفسه مرسوماً
    بالأنماط لا صورةً تُحمَّل؛ حجمه يتبع حجم خطّ الأب (em) */
export function ImdbMark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block rounded-[0.27em] bg-[#F5C518] px-[0.32em] py-[0.18em] font-black leading-none tracking-tight text-black select-none ${className}`}
    >
      IMDb
    </span>
  );
}

/**
 * شعار TMDB — **عاد بعد أن حُذف، وقصّته مكتوبةٌ هنا لا مطموسة (D-172).**
 *
 * **حُذف في D-132** (وكان قد أُضيف في D-112): كان بديلاً لما لا تقييم IMDb
 * له، فجاءت الانتقادات على أرقامٍ لا تطابق ما يعرفه الناس — TMDB تعطي ٩٫٣
 * لعملٍ تقييمه الحقيقي ٧٫٨، **والشعار المختلف لم يمنع القارئ من قراءة
 * المقياسين مقياساً واحداً**.
 *
 * **وما تغيّر ليعود:** النسخة القديمة كانت تعرض بديل TMDB **كلّما رجع
 * البحث فارغاً** — بما في ذلك حصةُ OMDb محروقة أو معرّفٌ لم يُحلّ. أي أنها
 * كانت تعرض رقم TMDB **لأعمالٍ لها تقييم IMDb**، وهو نصفُ سبب الشكوى.
 * أمّا اليوم فالشرط **يقينُ الغياب** (`imdb_absent`, D-172): لا معرّف IMDb
 * أصلاً، أو OMDb ردَّ ردّاً صحيحاً وقال «لا تقييم».
 *
 * **والنصفُ الآخر من الاعتراض قائمٌ ويُقال:** ٧٫٨ من TMDB بجانب ٨٫٦ من IMDb
 * تُقرأ مقارنةً وإن اختلف الشعار. عُرضت النسبة المئوية (`78%`) بديلاً لأنها
 * لا تُقارَن بصرياً، **واختار أحمد الرقم صراحةً** — فالقرار قراره، والحدّ
 * مسجَّلٌ هنا لمن يقرأ بعدنا.
 *
 * والألوان ألوان العلامة نفسها (`#0D253F` على تدرّج `#90CEA1→#01B4E4`)
 * لا ألوان الثيم — كشعار IMDb أعلاه.
 */
export function TmdbMark({ className = "", muted = false }: { className?: string; muted?: boolean }) {
  /* 🆕 D-1554 — `muted`: **الشعارُ نفسُه رماديّاً** لبديل تقييم الحلقة (اختيارُ أحمد «٢ ب») — مصدرٌ ثانويّ بجانب
     أرقام IMDb الذهبيّة في القائمة نفسِها. **لونُ الثيم هنا عمداً** (لا لونُ العلامة): يتبع `daylight` كبقيّة الرماديّ */
  const look = muted
    ? "bg-muted text-background"
    : "bg-[linear-gradient(90deg,#90CEA1,#01B4E4)] text-[#0D253F]";
  return (
    <span
      aria-hidden
      className={`inline-block rounded-[0.27em] ${look} px-[0.32em] py-[0.18em] font-black leading-none tracking-tight select-none ${className}`}
    >
      TMDB
    </span>
  );
}

/**
 * 🆕 T695 — **شارةُ السينما.كوم**: اسمُهم اللاتينيُّ بالأبيض على رماديِّ شريطهم (`#555`) — شكلُ أختيها وألوانُ موقعهم لا الثيم
 * (كتطبيق الجوّال `ElcinemaBadge`). تظهر حين يغيب IMDb عن عملٍ عربيٍّ تقييمُه هناك.
 */
export function ElcinemaMark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block rounded-[0.27em] bg-[#555555] px-[0.32em] py-[0.18em] font-black leading-none tracking-tight text-white select-none ${className}`}
    >
      elCinema
    </span>
  );
}

/** شعار الطماطم: الثمرة الحمراء بورقتها — رسمٌ متجهيّ مبسّط يُقرأ في ١٤px */
export function RtMark({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path
        fill="#FA320A"
        d="M12 7.2c5.1 0 8.9 3.2 8.9 7.9 0 4.8-3.9 8-8.9 8s-8.9-3.2-8.9-8c0-4.7 3.8-7.9 8.9-7.9Z"
      />
      <path
        fill="#00912D"
        d="M12 1.2c.9 1.1 2.3 1.6 3.7 1.3-.7 1.2-1.9 2-3.2 2.1 1 .4 2 .5 3 .2-.8 1.1-2.1 1.8-3.5 1.7-1.4.1-2.7-.6-3.5-1.7 1 .3 2 .2 3-.2-1.3-.1-2.5-.9-3.2-2.1 1.4.3 2.8-.2 3.7-1.3Z"
      />
    </svg>
  );
}

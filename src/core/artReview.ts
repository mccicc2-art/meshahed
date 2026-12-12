/**
 * 🆕 المهمّة ٩٩٣ — **نصُّ إعلام الرفض** لغلافٍ رفعه العضو (أحمد ١٢ ديسمبر «١أ مع إعلامه»): الصورةُ باقيةٌ عنده كما اختارها، ولا
 * يراها غيرُه. السطرُ يقول ذلك بلا لوم، ويفتح صفحةَ العمل حيث يغيّرها إن شاء.
 */
export function artReviewNotice(kind: "poster" | "backdrop", media: "tv" | "movie", tmdbId: number, lang: "ar" | "en"): { title: string; body: string; url: string } {
  const url = `/${media === "tv" ? "show" : "movie"}/${tmdbId}`;
  if (lang === "ar") {
    const what = kind === "poster" ? "الغلاف" : "الخلفية";
    return { title: `${what} الذي رفعته يظهر لك وحدك`, body: `راجعنا ${what === "الغلاف" ? "الغلاف" : "الخلفية"} ولم نجد ${what === "الغلاف" ? "له" : "لها"} صلة واضحة بالعمل، فلن ${what === "الغلاف" ? "يظهر" : "تظهر"} في ملفك للآخرين. ${what === "الغلاف" ? "يبقى" : "تبقى"} عندك كما اخترت.`, url };
  }
  const what = kind === "poster" ? "poster" : "backdrop";
  return { title: `Your uploaded ${what} is visible only to you`, body: `We reviewed it and couldn't find a clear link to the title, so others won't see it on your profile. It stays on your side as you chose.`, url };
}

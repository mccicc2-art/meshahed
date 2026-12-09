"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/Icon";
import { buttonClass } from "@/components/ui/Button";

/**
 * ====== 🆕 T890 — شريطُ «حمّل التطبيق» للزائر (التصميم «٣»، أحمد ٩ ديسمبر «٣ نفذ») ======
 *
 * من فتح رابطَ عملٍ أو قائمةٍ أو ملفٍّ أو مراجعةٍ من X وليس عنده التطبيق يقع في المتصفّح — وبابُ التطبيق الوحيد كان لوحَ
 * `DownloadLoopzBar` في **آخر** الصفحة. هنا شريطٌ بلون الهويّة **فوق الترويسة**: الضغطُ يفتح متجرَ جهازه، و✕ يُخفيه أسبوعاً.
 *
 * 🔑 **من يراه يُقرَّر في الخادم** (`layout.tsx` › `appBannerHref`): زائرٌ بلا جلسة، خارجَ غلاف التطبيق، على جوّال —
 * **وليس Safari الآيفون**: هناك يرسم iOS شريطَ آبل الرسميّ (`smartBanner`، T874)، وشريطان في رأس صفحةٍ واحدة ضجيج.
 * وهذا الملفُّ يقرّر **أين** وحدَه: صفحاتُ المشاركة التي يصلها الزائرُ من رابط. الهبوطُ والدخولُ والاشتراكُ لها أبوابُها.
 *
 * ⚖️ **الإخفاءُ كوكي لا ذاكرةُ متصفّح**: الخادمُ يقرؤه فلا يُرسم الشريطُ أصلاً في الزيارة التالية — ذاكرةُ المتصفّح لا تُقرأ
 * إلّا بعد الترطيب، فيظهر الشريطُ لحظةً ثمّ يختفي وتقفز الصفحةُ تحته.
 */
const WEEK = 60 * 60 * 24 * 7;

/* صفحاتُ المشاركة — ما يفتحه الزائرُ من رابطٍ وصله (`/s/…` يحوّل إليها) */
const SHARED = /^\/(show|movie|lists|u|review|person|post)\//;

export function AppBanner({
  href,
  title,
  cta,
  closeLabel,
  cookieName,
}: {
  href: string;
  /** اسمُ كوكي الإخفاء — يُكتب في `layout.tsx` الذي يقرؤه (ملفُّ عميلٍ لا يصدّر ثابتاً يقرؤه الخادم) */
  cookieName: string;
  title: string;
  cta: string;
  closeLabel: string;
}) {
  const pathname = usePathname();
  const [closed, setClosed] = useState(false);
  if (closed || !SHARED.test(pathname ?? "")) return null;
  const close = () => {
    document.cookie = `${cookieName}=1; Max-Age=${WEEK}; Path=/; SameSite=Lax`;
    setClosed(true);
  };
  return (
    /* لونُ الهويّة المتدرّج نفسُه في بطاقات المشاركة — الزائرُ بلا ثيمٍ مختار فهو على ثيم Loopz دائماً */
    <div className="lz-appbar flex h-14 items-center gap-2.5 ps-3.5 pe-2.5 bg-[linear-gradient(90deg,#FFD400,#FBBF24_55%,#F59E0B)] rtl:bg-[linear-gradient(270deg,#FFD400,#FBBF24_55%,#F59E0B)]">
      {/* صورةٌ ثابتةٌ صغيرة من `public/` — المحسِّنُ لا يضيف لها شيئاً ويضيف كلفة تحويل (قواعد الكلفة) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/loopz-mark-192.png" alt="" width={30} height={30} className="size-[30px] shrink-0 rounded-lg bg-black" />
      <p className="min-w-0 flex-1 truncate text-sm font-extrabold text-black">{title}</p>
      <a href={href} className={buttonClass({ variant: "onAccent", size: "sm", className: "shrink-0 rounded-full" })}>
        {cta}
      </a>
      <button
        type="button"
        onClick={close}
        aria-label={closeLabel}
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-black/80 active:bg-black/10"
      >
        <Icon name="close" size={18} strokeWidth={2} />
      </button>
    </div>
  );
}

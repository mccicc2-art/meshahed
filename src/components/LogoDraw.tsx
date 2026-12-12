"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * ====== 🆕 T969 — رسمُ شعار لوبز في الويب (خالد ١٢ ديسمبر: «نفذ للتطبيق والويب معاً») ======
 *
 * **الحركةُ نفسُها التي في شاشات انتظار التطبيق** (`Preparing` — D-1348): صورةٌ متحرّكةٌ جاهزةٌ من بكسلات الشعار، تُرسم من
 * زاويته إلى زاويته ثمّ تثبت ثمّ تنفكّ، ودورتُها ٣٫١٨ث (`apps/mobile/scripts/logo-draw/export.py` — الملفّان في `public/`
 * نسختان مطابقتان لملفَّي التطبيق). والظلُّ الباهتُ للشعار كاملاً تحت الرسم في الملفّ نفسِه، فلا تبدو الشاشةُ فارغةً بين دورتين.
 *
 * ⚖️ **في لحظتين لا في كلِّ فتحة** (قرارٌ على اقتراحٍ في المحادثة): آخرُ الترحيب («نجهّز حسابك») والخروج. ستارٌ قبل كلِّ صفحةٍ
 * يبطئ الموقعَ ويحجب روابطَ القوائم والمراجعات التي تُشارك — والعبورُ من الحلقة للتطبيق وحده.
 *
 * **النسخةُ بلون الثيم**: بيضاءُ للداكن وداكنةٌ للنهاريّ، والمخطّطُ يُقرأ من وسم `color-scheme` الذي يكتبه الـlayout من الثيم
 * المختار (`themeScheme`) — الشاشتان تظهران بعد ضغطةٍ لا عند الرسم الأوّل، فلا فرقَ بين الخادم والمتصفّح يُرى. ومن أطفأ
 * الحركةَ في جهازه يرى الشعارَ ثابتاً (`motion-reduce`).
 */
const SIZE = 150;

function readScheme(): "light" | "dark" {
  const m = document.querySelector('meta[name="color-scheme"]')?.getAttribute("content") ?? "";
  return m.trim().startsWith("light") ? "light" : "dark";
}
const noSubscribe = () => () => {};

export function LogoDraw({ size = SIZE }: { size?: number }) {
  const scheme = useSyncExternalStore(noSubscribe, readScheme, () => "dark" as const);
  const src = scheme === "light" ? "/loopz-draw-dark.webp" : "/loopz-draw-light.webp";
  return (
    <span className="relative block" style={{ width: size, height: size }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- صورةٌ متحرّكة: مُحسِّنُ الصور يجمّدها على إطارها الأوّل */}
      <img src={src} alt="" width={size} height={size} className="block motion-reduce:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- الرمزُ الثابتُ الأبيض، يُقلب للنهاريّ */}
      <img
        src="/loopz-mark.png"
        alt=""
        width={size}
        height={size}
        className={`hidden motion-reduce:block ${scheme === "light" ? "invert" : ""}`}
      />
    </span>
  );
}

/** شاشةُ الانتظار: الشعارُ يُرسم في الوسط، وتحته العنوانُ وسطرُه إن وُجدا — فوق كلِّ شيءٍ بلون خلفيّة الثيم */
export function LogoWait({ label, title, sub }: { label: string; title?: string; sub?: string }) {
  return (
    <div
      role="status"
      aria-label={title ?? label}
      aria-busy="true"
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-background px-8 text-center"
    >
      <LogoDraw />
      {title ? <div className="mt-7 text-[22px] font-extrabold">{title}</div> : null}
      {sub ? <div className="mt-1.5 text-14 text-muted">{sub}</div> : null}
    </div>
  );
}

/**
 * **الخروج**: كلُّ نموذجٍ يُرسل إلى `/auth/signout` (أربعةُ مواضع — الإعدادات · الشريطُ الجانبيّ · تنبيهُ الحساب · الترحيب) يُظهر
 * شاشةَ الانتظار حتى تصل الصفحةُ التالية. ⚖️ **يُستمع للإرسال ولا يُعترض**: الخروجُ يبقى نموذجاً يعمل بلا جافاسكربت (D-462)،
 * وهذه طبقةٌ فوقه فقط — إن لم تُركَّب خرج المستخدمُ كما كان. ويُطفأ إن عادت الصفحةُ من ذاكرة الرجوع (`pageshow`)، وبعد عشر ثوانٍ
 * إن لم يقع التنقّل (أُوقف التحميل، أو ردٌّ لم يُغادر): ستارٌ يملأ الشاشةَ لا يبقى عالقاً فوقها.
 */
export function SignOutWait({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let stuck: ReturnType<typeof setTimeout> | null = null;
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      /* `form.action` عنصرٌ لا نصٌّ إن حوى النموذجُ حقلاً اسمُه action — كما في `SessionBridge` */
      const action = form && typeof form.action === "string" ? form.action : "";
      if (e.defaultPrevented || !action.includes("/auth/signout")) return;
      setOn(true);
      if (stuck) clearTimeout(stuck);
      stuck = setTimeout(() => setOn(false), 10_000);
    };
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setOn(false);
    };
    document.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onShow);
    return () => {
      if (stuck) clearTimeout(stuck);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);
  return on ? <LogoWait label={label} /> : null;
}

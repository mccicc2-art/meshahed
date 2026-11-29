"use client";

import { useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * 🆕 T642 («أ») — **السحبُ على شبكة الشهر يقلّبه** كما في التطبيق: سحبٌ أفقيٌّ واضح (٦٠ نقطةً فأكثر، وأفقيٌّ أكثرَ منه عموديّاً)
 * ينقل إلى الشهر المجاور بـ`replace` (الشهرُ في الرابط، D-805). اتّجاهُ القراءة يقرّر: في العربيّة السحبُ نحو اليمين يأتي بالتالي
 * (الصفحاتُ تتقدّم يساراً)، وفي الإنجليزيّة العكس. الحاسوبُ بالفأرة لا يسحب — شريطُ الأشهر هو بابه.
 */
export function CalendarSwipe({ prev, next, rtl, children }: { prev: string | null; next: string | null; rtl: boolean; children: ReactNode }) {
  const router = useRouter();
  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      onTouchStart={(e) => {
        const t = e.touches[0];
        /* إصبعان (تكبير) ليسا سحباً */
        start.current = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const s = start.current;
        const t = e.changedTouches[0];
        start.current = null;
        if (!s || !t) return;
        const dx = t.clientX - s.x;
        const dy = t.clientY - s.y;
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const forward = rtl ? dx > 0 : dx < 0;
        const to = forward ? next : prev;
        if (to) router.replace(to, { scroll: false });
      }}
    >
      {children}
    </div>
  );
}

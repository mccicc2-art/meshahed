import { api, queryClient } from "../api";
import { afterInteractions } from "../afterInteractions";
import type { CalendarPayload } from "@/core/contracts/calendar";

/**
 * ====== مفتاحُ التقويم وجلبُه وتسخينُه — ملفٌّ صغيرٌ تستورده الرئيسيّة (🆕 T947) ======
 *
 * **لماذا ملفٌّ ثانٍ**: الرئيسيّةُ تسخّن التقويم، واستيرادُ `CalendarScreen` لأجل مفتاحٍ ودالّةِ جلبٍ كان سيقيّم الشاشةَ كلَّها معها
 * (نهجُ `profileData.ts`).
 */
export const calendarKey = (month: string | null) => ["me:calendar", month ?? "now"] as const;

export async function fetchCalendarMonth(m: string | null): Promise<CalendarPayload> {
  return (await api<CalendarPayload>(m ? `/api/v1/me/calendar?m=${m}` : "/api/v1/me/calendar")).data;
}

/**
 * 🆕 T947 (البند ٩، أحمد ١٢ ديسمبر «٧٢ د») — **التقويمُ يُجهَّز في الخلفيّة بعد أن ترسم الرئيسيّة**. القياسُ (٨–١٢ ديسمبر): ثلثُ فتحات
 * التقويم بلا نسخةٍ محفوظة (`calendar.open cached=0`) تنتظر الشبكةَ ١٫٩ث في الوسيط، والمحفوظةُ تُرسم في ٠٫٠٣ث. فيُجلب الشهرُ الحاليّ
 * مرّةً في الجلسة **إن لم تكن له نسخةٌ في الذاكرة** (المحفوظةُ في الملفّ تكفي: الشاشةُ ترسمها ثمّ تجدّدها بنفسها) — طلبٌ واحدٌ
 * هادئٌ بعد ثلاث ثوانٍ من هدوء الرئيسيّة، لا يزاحم أوّلَ بياناتها. فشلُه صامت (`prefetchQuery` لا يرمي).
 */
let warmed = false;
export function warmCalendarOnce(): void {
  if (warmed) return;
  warmed = true;
  afterInteractions(() => {
    setTimeout(() => {
      const key = calendarKey(null);
      if (queryClient.getQueryData(key)) return;
      void queryClient.prefetchQuery({ queryKey: key, queryFn: () => fetchCalendarMonth(null), staleTime: 5 * 60_000 });
    }, 3000);
  });
}

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qk, queryClient } from "../api";
import type { HomePayload, HomeExtrasPayload } from "../contracts";
import { takeNetOf, timeNet } from "../title/netTiming";

/**
 * بياناتُ الرئيسية الأصليّة (Phase 11-H · H2، D-1066): موجتان كموجتَي الويب —
 * `me/home` يُرسم فوراً، و`me/home/extras` يُركَّب عليه حين يصل (مشاهدُ «التالي»
 * لبطاقات القوائم، أرقامُ حلقات القادم، الرائج). **لا يحسب هذا الملفُّ شيئاً**:
 * الحساب في `lib/homeCore.ts` على الخادم، وهنا الشكلُ وحدَه.
 *
 * 🔑 **الوسمُ `home`** هو ما تُبطله كتاباتُ التتبّع (`invalidates` من `v1`) —
 * فعلامةُ حلقةٍ في صفحة العمل تعيد جلبَ الرئيسية عند العودة إليها، كالويب.
 */
export const HOME_KEY = qk.tag("home");
export const HOME_EXTRAS_KEY = ["home:extras"] as const;

export function prefetchHome(): void {
  void queryClient.prefetchQuery({ queryKey: HOME_KEY, queryFn: fetchHome, staleTime: 60_000 });
}

/**
 * 🆕 D-1348 — **الرئيسيّةُ تُجلب قبل أن تُفتح، بسقف**: الترحيبُ الأصليُّ ينتظرها خلف شاشة تجهيزه فتُفتح ممتلئةً
 * (تسجيلُ أحمد ١٠ أكتوبر: أوّلُ رئيسيّةٍ بعد الترحيب دوّارةٌ على شاشةٍ فارغة ٣٫٩ث). تعود `true` إن وصلت قبل السقف؛
 * وإن لم تصل يمضي المنادي والجلبُ يكمل في الخلفيّة — الرئيسيّةُ تنتظره كما كانت.
 */
export function homeReady(capMs: number): Promise<boolean> {
  const got = queryClient.fetchQuery({ queryKey: HOME_KEY, queryFn: fetchHome, staleTime: 0 }).then(() => true, () => false);
  return Promise.race([got, new Promise<boolean>((r) => setTimeout(() => r(false), capMs))]);
}

/** 🆕 D-1596 — `lite=1`: طابورُ «للمشاهدة» لا يُرسل مرّتين (`towatchQueueOf` يشتقّه) — وكلُّ جالبٍ للرئيسيّة يطلبه بهذا المسار */
export const HOME_PATH = "/api/v1/me/home?lite=1";

/**
 * 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — **رقمُ الخادم من جوالات الأعضاء**: الرئيسيّةُ الباردةُ p75 ‏3.6ث، والمسارُ يطلب عضواً داخلاً فلا
 * يقيسه الوكيلُ من خارجه. فالرحلةُ (`rtt`) ومراحلُ `Server-Timing` (PF-01) تُحفظ هنا، و`home.open` يأخذها حين يُرسم من الشبكة
 * (`takeHomeNet`) — فيُعرف أيُّ مرحلةٍ تحبس الثواني: `sau` الهويّة · `sw1` القراءاتُ الأولى · `sfr` تحديثُ ما نزلت له حلقة ·
 * `shd` الرأس · `sw2` الجسم · `swk` مقترحاتُ الأسبوع · `smv` الأفلام · `sbl` بناءُ الردّ · `srv` المجموع. والشبكةُ = `rtt` − `srv`.
 */
const HOME_STAGES: Record<string, string> = { total: "srv", auth: "sau", wave1: "sw1", fresh: "sfr", head: "shd", wave2: "sw2", week: "swk", movies: "smv", build: "sbl" };
const HOME_NET = "home";

export async function fetchHome() {
  return (await api<HomePayload>(HOME_PATH, { onTiming: timeNet(HOME_NET, HOME_STAGES) })).data;
}
/** 🆕 PF-05 — أزمنةُ آخر جلبٍ للرئيسيّة إن كانت حديثة — مرّةً واحدة؛ يناديها من يُنهي `home.open` حين لم يكن في الكاش شيء */
export function takeHomeNet(): Record<string, number> | null {
  return takeNetOf(HOME_NET);
}
async function fetchExtras() {
  return (await api<HomeExtrasPayload>("/api/v1/me/home/extras")).data;
}

export function useHome() {
  const home = useQuery({ queryKey: HOME_KEY, queryFn: fetchHome, staleTime: 60_000 });
  /* الإضافاتُ تُطلب بعد الأولى لا معها: رسمٌ أوّلُ من القاعدة، وTMDB يجمّل حين يصل (D-087) */
  const extras = useQuery({ queryKey: HOME_EXTRAS_KEY, queryFn: fetchExtras, staleTime: 5 * 60_000, enabled: !!home.data });
  const backdropOf = useMemo(() => {
    const m = extras.data?.backdrops ?? {};
    return (kind: "tv" | "movie", id: number) => m[`${kind}-${id}`] ?? null;
  }, [extras.data]);
  return { home, extras, backdropOf };
}

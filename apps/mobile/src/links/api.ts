import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../api";
import { SIGNAL_SOURCE_NAME } from "@/core/contracts/stremio";
import type { DeviceKind, DeviceLinksBody, DeviceLinksState, PlatformKind } from "@/core/contracts/deviceLinks";

/**
 * 🆕 **مدارُ الأجهزة** — استعلامٌ واحدٌ لصفحة «الربط» وصفحات الأجهزة وصفِّ الإعدادات (`GET /api/v1/me/links`، هجرة ٢٣٧).
 * المفتاحُ هو الوسمُ نفسُه (`me:links`) فيُسقطه كلُّ إصدارٍ أو فكٍّ يعلنه بلا سطرٍ آخر.
 */
export const LINKS_KEY = ["me:links"] as const;

export function useLinks() {
  return useQuery({
    queryKey: LINKS_KEY,
    queryFn: async () => (await api<DeviceLinksState>("/api/v1/me/links")).data,
    staleTime: 30_000,
  });
}

/** «اختر ما يبقى» · «سجّل بلا سؤال» · فكُّ جهاز — والردُّ الحالةُ الجديدة كلُّها، فتُكتب في الكاش في حينها */
export async function linksWrite(body: DeviceLinksBody): Promise<DeviceLinksState> {
  const next = await write<DeviceLinksState>("/api/v1/me/links", body);
  queryClient.setQueryData(LINKS_KEY, next);
  return next;
}

/** أسماءُ منتجاتٍ لا تُترجم — من عقد المصادر نفسِه */
export const deviceName = (k: DeviceKind) => SIGNAL_SOURCE_NAME[k];

/** صفحةُ الجهاز في الإعدادات (`/settings/<kind>`) */
export const devicePath = (k: DeviceKind) => `/settings/${k}` as const;

/** هل للعضو أن يربط هذا الجهاز الآن؟ — مربوطٌ (استبدالٌ لا خانة) أو بقيت خانة */
export function canLinkNow(d: DeviceLinksState, kind: DeviceKind): boolean {
  if (d.devices.find((x) => x.kind === kind)?.linked) return true;
  return d.limit == null || d.used < d.limit;
}

/** المربوطُ الشغّالُ (لا الموقوف) — لـ«فكّ ربط X أولاً» */
export function linkedNames(d: DeviceLinksState): string[] {
  return d.devices.filter((x) => x.linked && !x.stopped).map((x) => deviceName(x.kind));
}

/** 🆕 هجرة ٢٦٥ — هل للعضو أن يربط نتفليكس الآن؟ المربوطةُ إعادةٌ لا خانة، وإلّا خانةٌ فارغة. 🆕 T551 — للطبقات كلِّها (أحمد ٢٥ نوفمبر):
 *  المجّانيُّ يربطها في خانته الواحدة كأيِّ جهاز — حكمُ الخادم نفسُه (`canLinkPlatform`) */
export function canLinkNetflix(d: DeviceLinksState, platform: PlatformKind = "netflix"): boolean {
  if (d.platforms?.some((p) => p.platform === platform && !p.stopped)) return true;
  return d.limit == null || d.used < d.limit;
}

/**
 * 🆕 T657 — منصّاتٌ لا تُعرض للربط الجديد (أحمد «٢ب» ٣٠ نوفمبر): Apple TV تحفظ الدخولَ في نافذته وحدها، فالمزامنةُ المخفيّة لا ترى
 * الحساب، وسجلُّ المشاهدة لا يُقرأ بطلبٍ عاديّ — تُخفى حتى توجد طريقةٌ أفضل. المربوطةُ قبلها تبقى في المدار وتُفكّ من صفحتها.
 */
export const PLATFORMS_HIDDEN: readonly PlatformKind[] = [
  "appletv",
  /* 🆕 T658 — Disney+ (أحمد ٣٠ نوفمبر: «اخفيها … بعدين نرجع نكمل»): نافذةُ الدخول تبقى سوداء على هاتفه — الصفحةُ لا تصل
     disneyplus.com أصلاً (`disney.login signed-out p0b0k0 go=-`: نطاقٌ فارغ بعد ثانية) بعد منع رابط التطبيق في R375 */
  "disney",
];

/** 🆕 المهمّة ٥٥٧ — اسمُ المنصّة كما يُكتب في كلِّ مكان: اسمُ منتجٍ لا يُترجم — 🆕 المهمّة ٥٦٧: إلّا «شاهد»، اسمٌ عربيٌّ بلغة القارئ */
export function platformName(p: PlatformKind, t: { shahidName: string }): string {
  return p === "osn" ? "OSN+" : p === "shahid" ? t.shahidName : p === "prime" ? "Prime Video" : p === "appletv" ? "Apple TV" : p === "disney" ? "Disney+" : "Netflix";
}

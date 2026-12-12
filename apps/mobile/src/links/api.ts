import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../api";
import { SIGNAL_SOURCE_NAME } from "@/core/contracts/stremio";
import type { DeviceKind, DeviceLinksBody, DeviceLinksState, PlatformKind } from "@/core/contracts/deviceLinks";

/**
 * 🆕 **مدارُ الأجهزة** — استعلامٌ واحدٌ لصفحة «الربط» وصفحات الأجهزة وصفِّ الإعدادات (`GET /api/v1/me/links`، هجرة ٢٣٧).
 * المفتاحُ هو الوسمُ نفسُه (`me:links`) فيُسقطه كلُّ إصدارٍ أو فكٍّ يعلنه بلا سطرٍ آخر.
 */
export const LINKS_KEY = ["me:links"] as const;

/** الجالبُ الواحدُ لحال الربط — الصفحةُ ومضيفو المزامنة الستّة يتشاركونه (المهمّة ٦٧٤) */
export const linksQueryFn = async () => (await api<DeviceLinksState>("/api/v1/me/links")).data;

export function useLinks() {
  return useQuery({
    queryKey: LINKS_KEY,
    queryFn: linksQueryFn,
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

/** 🆕 T657 — منصّاتٌ لا تُعرض للربط الجديد؛ المربوطةُ منها تبقى في المدار وتُفكّ من صفحتها */
/* 🆕 T660 — Apple TV أُخفيت (أحمد ٣٠ نوفمبر بعد تجربة R377: «ابل اخفيه حاليا»)؛ Disney+ ظاهرة: استيرادُها نجح على الهاتف.
   🆕 T919 — Apple TV انتقلت إلى «للإدارة وحدها» تحت (أحمد ١١ ديسمبر: «والاثنين تظهر للادارة فقط») — القراءةُ الجديدة تُجرَّب على الهاتف.
   🆕 T964 — Apple TV مخفيّةٌ عن الجميع، الإدارةُ معهم (خالد ١٢ ديسمبر: «ابل اخفيه حتى من عندي وعند احمد»): الربطُ والقراءةُ نجحا
   (حلقتان من Dark Matter)، لكنّ Apple لا تُعطي إلّا رفَّ «متابعة المشاهدة» — ما خُتم يخرج منه، فلا سجلَّ كاملاً يُستورد */
/* 🆕 T968 — Crunchyroll مخفيّةٌ عن الجميع أيضاً (خالد ١٢ ديسمبر: «اخفي كرنشي رول»): الدخولُ ينجح، وقراءةُ السجلّ تُرفض `403` من
   متصفّح التطبيق بمفتاحنا وبمفتاح الموقع، وصفحةُ الموقع نفسُها لم تطلب سجلَّها فيه (`.h0`) */
export const PLATFORMS_HIDDEN: readonly PlatformKind[] = ["appletv", "crunchyroll"];

/**
 * 🆕 T869 — **منصّاتٌ للإدارة وحدها** (خالد ٨ ديسمبر «١أ»: «تخفي كرنشي رول وتخليه ظاهر بس عند خالد» — لحسابات الإدارة): مزامنتُها
 * لم تنجح بعدُ على الهاتف، فلا يربطها عضوٌ قبل أن تُختبر. والمربوطةُ منها تبقى كالمخفيّة: في المدار، وتُفكّ من صفحتها.
 */
const PLATFORMS_ADMIN_ONLY: readonly PlatformKind[] = [];

/** المخفيّةُ عن الربط الجديد لهذا العضو — والحارسُ عرضٌ لا أمن: الخادمُ لا يمنع ربطها، والصفحةُ نفسُها لا تُفتح إلّا من هنا */
export function platformsHidden(admin: boolean): readonly PlatformKind[] {
  return admin ? PLATFORMS_HIDDEN : [...PLATFORMS_HIDDEN, ...PLATFORMS_ADMIN_ONLY];
}

/** 🆕 المهمّة ٥٥٧ — اسمُ المنصّة كما يُكتب في كلِّ مكان: اسمُ منتجٍ لا يُترجم — 🆕 المهمّة ٥٦٧: إلّا «شاهد»، اسمٌ عربيٌّ بلغة القارئ */
export function platformName(p: PlatformKind, t: { shahidName: string }): string {
  return p === "osn" ? "OSN+" : p === "shahid" ? t.shahidName : p === "prime" ? "Prime Video" : p === "appletv" ? "Apple TV" : p === "disney" ? "Disney+" : p === "crunchyroll" ? "Crunchyroll" : "Netflix";
}

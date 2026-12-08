import type { NetflixAddedItem, PlatformKind } from "@/core/contracts/deviceLinks";
import type { NfxLocal } from "./netflix/sync";
import type { NfxSyncState } from "./netflix/NetflixSyncHost";
import { readLocal, useNetflixAdded } from "./netflix/sync";
import { readOsnLocal, useOsnAdded } from "./osn/sync";
import { readShahidLocal, useShahidAdded } from "./shahid/sync";
import { readPrimeLocal, usePrimeAdded } from "./prime/sync";
import { readAtvLocal, useAtvAdded } from "./appletv/sync";
import { readDisLocal, useDisAdded } from "./disney/sync";
import { readCrLocal, useCrAdded } from "./crunchyroll/sync";
import { requestNetflixSync, useNetflixSync } from "./netflix/NetflixSyncHost";
import { requestOsnSync, useOsnSync } from "./osn/OsnSyncHost";
import { requestShahidSync, useShahidSync } from "./shahid/ShahidSyncHost";
import { requestPrimeSync, usePrimeSync } from "./prime/PrimeSyncHost";
import { requestAtvSync, useAtvSync } from "./appletv/AtvSyncHost";
import { requestDisSync, useDisSync } from "./disney/DisSyncHost";
import { requestCrSync, useCrSync } from "./crunchyroll/CrSyncHost";

/**
 * ====== 🆕 T758 — **المنصّاتُ الستّ من بابٍ واحد** ======
 * بطاقةُ المزامنة في صفحة الربط تقرأ حالَ المنصّات كلِّها معاً (مَن يُزامن الآن، مَن فشل، ماذا أُضيف)، وورقةُ «أُضيف إلى مكتبتك»
 * منها تجمع ما أُضيف من كلّها. لكلِّ منصّةٍ مضيفُها وملفُّها على الجهاز وقائمتُها على الخادم — هنا تُجمع بترتيبٍ ثابت
 * (`PLATFORM_KINDS`) فلا تتكرّر سلسلةُ `osn ? … : shahid ? …` في كلِّ شاشة.
 * ⚠️ الخطّافاتُ تُنادى كلُّها دائماً وبالترتيب نفسِه (قاعدةُ الخطّافات): المنصّةُ غيرُ المربوطة يُطفأ جلبُها بـ`enabled` لا بتركه.
 */
export const REQUEST_SYNC: Record<PlatformKind, (kind: "auto" | "manual" | "import") => boolean> = {
  netflix: requestNetflixSync,
  osn: requestOsnSync,
  shahid: requestShahidSync,
  prime: requestPrimeSync,
  appletv: requestAtvSync,
  disney: requestDisSync,
  crunchyroll: requestCrSync,
};

export const READ_LOCAL: Record<PlatformKind, (uid: string) => NfxLocal> = {
  netflix: readLocal,
  osn: readOsnLocal,
  shahid: readShahidLocal,
  prime: readPrimeLocal,
  appletv: readAtvLocal,
  disney: readDisLocal,
  crunchyroll: readCrLocal,
};

export function useAllSyncs(): Record<PlatformKind, NfxSyncState> {
  const netflix = useNetflixSync();
  const osn = useOsnSync();
  const shahid = useShahidSync();
  const prime = usePrimeSync();
  const appletv = useAtvSync();
  const disney = useDisSync();
  const crunchyroll = useCrSync();
  return { netflix, osn, shahid, prime, appletv, disney, crunchyroll };
}

export type AddedRow = NetflixAddedItem & { platform: PlatformKind };

/** ما أُضيف من كلِّ منصّةٍ مربوطة، مدموجاً والأحدثُ أوّلاً — `on` يقول أيُّها يُجلب */
export function useAllAdded(on: (p: PlatformKind) => boolean): AddedRow[] {
  const lists: [PlatformKind, NetflixAddedItem[] | undefined][] = [
    ["netflix", useNetflixAdded(on("netflix")).data?.items],
    ["osn", useOsnAdded(on("osn")).data?.items],
    ["shahid", useShahidAdded(on("shahid")).data?.items],
    ["prime", usePrimeAdded(on("prime")).data?.items],
    ["appletv", useAtvAdded(on("appletv")).data?.items],
    ["disney", useDisAdded(on("disney")).data?.items],
    ["crunchyroll", useCrAdded(on("crunchyroll")).data?.items],
  ];
  return lists
    .flatMap(([platform, items]) => (on(platform) ? (items ?? []).map((i) => ({ ...i, platform })) : []))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { CONFIG } from "./config";
import { MODEL } from "./device";

/**
 * ====== مفاتيحُ التطبيق من الخادم — D-1140 (Phase 11-K · K2) ======
 *
 * **لماذا**: K2 تنزل عبر الهواء **مطفأةً** وتُشغَّل من `/api/v1/app/flags` بلا تحديثٍ ثانٍ —
 * وتُطفأ منه في دقائق إن ساءت على هاتف أحدٍ.
 *
 * 🔑 **القراءةُ متزامنةٌ من آخر قيمةٍ محفوظة** (نهجُ `theme.ts` و`fontScale.ts`): الشاشةُ تقرأ
 * المفتاحَ لحظةَ تُركَّب، ولا تنتظر شبكة. والسؤالُ يجري في الخلفيّة بعد الإقلاع بثوانٍ (لا
 * يزاحم أوّلَ بيانات — `boot.fresh`) وعند كلِّ عودةٍ من الخلفيّة، **فالقيمةُ الجديدةُ تعمل من
 * الفتح التالي للشاشة**. وبلا شبكةٍ أو بخطأٍ تبقى القيمةُ السابقة — والأصلُ «مطفأ».
 *
 * ⚖️ **بلا رمز**: النداءُ عامٌّ لا يحمل هويّة (`fetch` مباشرةً لا `api()`) — كي لا يطلب رمزاً
 * من الـWebView لأجل مفتاح.
 */
/** 🆕 K4b — `k4`: التطبيقُ يملك جلستَه (`ownSession.ts`). مطفأٌ ويُشغَّل من الخادم لطرازاتٍ بأسمائها أوّلاً */
/** 🆕 D-1370 (V-D) — `vd`: الإقلاعُ بلا صفحة الويب المخفيّة (`webLazy.ts`) */
/** 🆕 T666 — `tr`: تريلرُ «اكتشف» بلا واجهة يوتيوب ويبدأ وحدَه بالصوت (`TrailersRail` · `TrailerPlayer clean`). مطفأً = السلوكُ السابقُ بحرفه */
/** 🆕 T725 — `ipad`: شكلُ الآيباد قبل البناء 1.15.0 (مفتاحُ تشغيل). ↪️ T754 — **لم يعد يُقرأ**: البناءُ 1.15.0 يحمل شكلَ الآيباد
 *  مشغَّلاً في الشيفرة (مراجعةُ الخطّة المستقلّة: مفتاحٌ أصلُه «مطفأ» ويُجلب بعد الإقلاع بأربع ثوانٍ كان سيُري مراجعَ آبل شاشاتِ
 *  الجوال ممطوطةً في أوّل فتح). بقي في الحمولة لأنّ الخادمَ يرسله.
 *  `ipadOff` — **مفتاحُ الإيقاف**: `true` من الخادم يعيد الآيبادَ إلى شكل الجوال من الفتح التالي. أصلُه «لا» فالشكلُ يعمل من أوّل فتح */
export type AppFlags = { k2: boolean; k4: boolean; vd: boolean; tr: boolean; ipad: boolean; ipadOff: boolean };

const KEY = "loopz.flags";
const OFF: AppFlags = { k2: false, k4: false, vd: false, tr: false, ipad: false, ipadOff: false };
const MIN_GAP_MS = 60_000;

function read(): AppFlags {
  try {
    const raw = SecureStore.getItem(KEY);
    if (!raw) return OFF;
    const p = JSON.parse(raw) as Partial<AppFlags> | null;
    return { k2: p?.k2 === true, k4: p?.k4 === true, vd: p?.vd === true, tr: p?.tr === true, ipad: p?.ipad === true, ipadOff: p?.ipadOff === true };
  } catch {
    return OFF;
  }
}

let current = read();
let inflight = false;
let last = 0;

export function flag(name: keyof AppFlags): boolean {
  return current[name];
}

async function refresh() {
  if (inflight || Date.now() - last < MIN_GAP_MS) return;
  inflight = true;
  last = Date.now();
  try {
    /* بلا كوكيز: آخرُ نسخةٍ من الخادم لا نسخةُ الـWebView (D-1409، `NO_COOKIES` في `api.ts`) */
    const res = await fetch(`${CONFIG.apiBase}/api/v1/app/flags?m=${encodeURIComponent(MODEL)}`, { credentials: "omit" });
    if (!res.ok) return;
    const j = (await res.json()) as { data?: Partial<AppFlags> & { ipad_off?: boolean } } | null;
    const next: AppFlags = { k2: j?.data?.k2 === true, k4: j?.data?.k4 === true, vd: j?.data?.vd === true, tr: j?.data?.tr === true, ipad: j?.data?.ipad === true, ipadOff: j?.data?.ipad_off === true };
    if (next.k2 === current.k2 && next.k4 === current.k4 && next.vd === current.vd && next.tr === current.tr && next.ipad === current.ipad && next.ipadOff === current.ipadOff) return;
    current = next;
    SecureStore.setItem(KEY, JSON.stringify(next));
  } catch {
    /* المفتاحُ يبقى على آخر قيمةٍ عُرفت */
  } finally {
    inflight = false;
  }
}

setTimeout(() => void refresh(), 4_000);
AppState.addEventListener("change", (s) => {
  if (s === "active") void refresh();
});

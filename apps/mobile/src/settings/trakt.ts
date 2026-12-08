import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import * as SecureStore from "expo-secure-store";
import { api, ApiError, write } from "../api";
import { session } from "../session";
import { subOf } from "../ownSession";
import type { TraktPending } from "./TraktPendingSheet";

/**
 * ====== 🆕 R281 — استيرادُ Trakt من التطبيق ======
 *
 * **لماذا هكذا**: Trakt لا يقبل عنوانَ عودةٍ إلّا https مسجّلاً، فالرحلةُ تعود إلى عودة الموقع (`/api/trakt/callback`) وهي
 * تحوّلها إلى `com.loopztv.app://trakt` حين تبدأ الحالةُ بـ`app.` — دون أن تصرف الشِفرة. **المُتحقِّقُ (PKCE) يولد هنا ولا
 * يغادر إلّا مع الشِفرة إلى خادمنا** برمز العضو؛ فشِفرةٌ يلتقطها تطبيقٌ آخر يدّعي المخطّطَ نفسَه لا تساوي شيئاً.
 * والوصفةُ وصفةُ ربط Google (`linkGoogle.ts`): `expo-crypto` و`openAuthSessionAsync` — في البناء منذ زمن، فلا ثنائيَّ جديد.
 *
 * ⚖️ الاستيرادُ نفسُه على الخادم (`runTraktImport`، قارئُه الأوّل عودةُ الموقع): ما في المكتبة لا يُكتب فوقه، وتقييمُ Loopz
 * يغلب، والإذنُ يُلغى بعد الجلب. والطلبُ قد يطول بمكتبةٍ كبيرة — الشاشةُ تقول «خلّ التطبيق مفتوح».
 */
export type TraktOutcome =
  /* 🆕 T507 — `reviews`: تعليقاتُه على الأفلام والمسلسلات صارت مراجعات (خادمٌ قبل T507 لا يعيده ⇐ صفر) */
  /* 🆕 T516 — `pending`: تعليقاتُه بلا تقييم بنصوصها (خادمٌ قبل T516 لا يعيدها ⇐ لا ورقة) */
  | { kind: "done"; shows: number; episodes: number; movies: number; reviews: number; unmatched: string[]; pending: TraktPending[] }
  | { kind: "cancel" }
  /* 🆕 T837 — `why: "grant"`: Trakt رفض الرمز (`apiTraktGrant` من الخادم) — رسالتُه غيرُ «تعذّر الاتصال» */
  | { kind: "failed"; why?: "grant" };

/** يطابق `TRAKT_APP_RETURN` في الخادم — مخطّطُ `app.json` */
const RETURN = "com.loopztv.app://trakt";
const HEX = "0123456789abcdef";

function hex(n: number): string {
  let out = "";
  for (const b of Crypto.getRandomBytes(n)) out += HEX[b >> 4] + HEX[b & 15];
  return out;
}

function param(url: string, name: string): string | null {
  const m = new RegExp(`[?&#]${name}=([^&#]*)`).exec(url);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch {
    return m[1];
  }
}

/**
 * 🆕 T841 — **مَن استورد من Trakt على هذا الجهاز آخرَ مرّة** (تسجيلُ خالد ٨ ديسمبر: دخل حسابَه الثاني في Loopz فاستورد
 * مكتبةَ حساب Trakt الأساسيّ بلا سؤال). نافذةُ Trakt في أندرويد تشارك كوكيز Chrome، والتطبيقُ لا يمسحها — وTrakt يوافق
 * تلقائياً لمن سبق أن وافق. فالحلُّ أن يُطلب من Trakt نفسِه عرضُ صفحة الدخول (`prompt=login`، توثيقُ Trakt الرسميّ)
 * في حالتين قرّرهما خالد: **أوّلُ استيرادٍ على الجهاز** («ب») و**حسابُ Loopz غيرُ من استورد آخرَ مرّة**. ونفسُ الحساب
 * يبقى مباشراً كما كان. المحفوظُ رقمُ حساب Loopz وحده — لا شيءَ من Trakt.
 */
const OWNER_KEY = "loopz.trakt.owner";

async function currentUser(): Promise<string | null> {
  const token = session.get() ?? (await session.request().catch(() => null));
  return token ? subOf(token) : null;
}

function rememberedOwner(): string | null {
  try {
    return SecureStore.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

/** هل الضغطةُ العاديّة على سطر Trakt تستورد بلا سؤال؟ — سطرُ «من حساب Trakt آخر» يظهر حينها وحدَها */
export async function traktRemembered(): Promise<boolean> {
  const me = await currentUser();
  return !!me && rememberedOwner() === me;
}

/** `otherAccount`: سطرُ «استيراد من حساب Trakt آخر» — صفحةُ الدخول مهما كان المحفوظ (لمن دخل حساباً غلطاً) */
export async function importFromTrakt(opts: { otherAccount?: boolean } = {}): Promise<TraktOutcome> {
  try {
    const me = await currentUser();
    /* لا رقمَ حساب ⇒ سؤالٌ احتياطاً: لا نعرف من يستورد فلا نفترض أنّه صاحبُ الحساب المحفوظ */
    const askWho = opts.otherAccount === true || !me || rememberedOwner() !== me;
    /* ٩٦ حرفاً ستّ عشريّاً: ضمن ٤٣–١٢٨ وحروفُها من أبجديّة PKCE */
    const verifier = hex(48);
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 });
    const challenge = digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const state = `app.${hex(16)}`;

    const { data } = await api<{ url: string }>(`/api/v1/me/import/trakt?challenge=${challenge}&state=${state}`);
    if (typeof data?.url !== "string" || !data.url.startsWith("https://")) return { kind: "failed" };

    const url = askWho ? `${data.url}${data.url.includes("?") ? "&" : "?"}prompt=login` : data.url;
    const back = await WebBrowser.openAuthSessionAsync(url, RETURN);
    if (back.type !== "success") return back.type === "cancel" || back.type === "dismiss" ? { kind: "cancel" } : { kind: "failed" };
    const error = param(back.url, "error");
    if (error) return error === "access_denied" ? { kind: "cancel" } : { kind: "failed" };
    const code = param(back.url, "code");
    // حالةٌ لا تطابق ما أرسلناه ليست رحلتَنا — لا تُصرف شِفرتُها
    if (!code || param(back.url, "state") !== state) return { kind: "failed" };

    const done = await write<{ shows: number; episodes: number; movies: number; reviews?: number; unmatched: string[]; pending?: TraktPending[] }>(
      "/api/v1/me/import/trakt",
      { code, verifier },
    );
    /* الحفظُ بعد نجاح الاستيراد وحدَه: إلغاءٌ أو فشلٌ لا يجعل الاستيرادَ التالي مباشراً */
    if (me) {
      try {
        SecureStore.setItem(OWNER_KEY, me);
      } catch {
        /* تعذّر الحفظ ⇒ يُسأل في المرّة القادمة أيضاً — أهونُ من استيرادٍ من حسابٍ غلط */
      }
    }
    return {
      kind: "done",
      ...done,
      reviews: Number(done.reviews) || 0,
      unmatched: Array.isArray(done.unmatched) ? done.unmatched : [],
      pending: Array.isArray(done.pending) ? done.pending : [],
    };
  } catch (e) {
    return e instanceof ApiError && e.message === "apiTraktGrant" ? { kind: "failed", why: "grant" } : { kind: "failed" };
  }
}

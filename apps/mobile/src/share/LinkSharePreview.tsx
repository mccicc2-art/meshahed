import React from "react";
import { useApp } from "../state";
import { shareLink } from "../shareSheet";
import { SharePreview } from "./SharePreview";

/**
 * 🆕 T976 — **معاينةُ ما يُشارَك برابطٍ وحدَه** (القائمة · الملف · العمل من أخبار لوبز · الدعوة): أحمد ١٢ ديسمبر «اي موقع فيه مشاركة
 * لازم يكون فيه معاينة». الصورةُ هي **بطاقةُ الرابط نفسُها** (`/api/og/…` ١٢٠٠×٦٣٠) — ما يراه المستلمُ في واتساب وإكس — فيرى
 * المشارِكُ ما سيصل قبل أن يرسله، ويقدر أن يرسل الصورةَ نفسَها أو يحفظها. الشاشةُ `SharePreview` نفسُها لا شكلٌ ثانٍ.
 */
/**
 * 🆕 T976 (المراجع) — **بطاقةُ المعاينة من مسار الرابط** بالقواعد التي يختار بها `/s` صورةَ المستلم: العملُ بطاقتُه، والخبرُ
 * نشرتُه، وغرفةُ العمل بطاقتُه، والقائمةُ والملفُّ بطاقتاهما، وما سواها (النقاشُ العامّ، رأيٌ بلا صورة) صورةُ لوبز العامّة —
 * المعاينةُ ما يصل لا ما نتمنّاه.
 */
export function ogOfSharePath(path: string): string {
  const p = path.split(/[?#]/)[0];
  let m = /^\/(show|movie)\/(\d+)/.exec(p) ?? /^\/talk\/(tv|movie)\/(\d+)/.exec(p);
  if (m) return `/api/og/${m[1] === "show" || m[1] === "tv" ? "tv" : "movie"}/${m[2]}`;
  if ((m = /^\/post\/([^/]+)/.exec(p))) return `/api/og/post/${m[1]}`;
  if ((m = /^\/lists?\/([^/]+)/.exec(p))) return `/api/og/list/${m[1]}`;
  if ((m = /^\/u\/([^/]+)/.exec(p))) return `/api/og/u/${m[1].toLowerCase()}`;
  if (p === "/partners") return "/api/og/partners/0";
  /* 🆕 T976 — بطاقةُ الاستوديو / الأعمال الأصليّة: `/discover/<section>?…&net|cmp=<slug>` (أحمد «أ») */
  const st = /[?&](net|cmp)=([a-z0-9-]+)/.exec(path);
  if (p.startsWith("/discover/") && st) return `/api/og/studio/${st[1]}-${st[2]}`;
  /* رابطُ الشريك `/p/<code>` يحوَّل إلى صفحة الدعوة فيصل ببطاقتها */
  if ((m = /^\/(?:p|join|invite)\/([^/]+)/.exec(p))) return `/api/og/invite/${m[1]}`;
  return "/api/og/root/0";
}

export function LinkSharePreview({ name, url, og, onClose }: { name: string; /** الرابطُ القصيرُ كاملاً */ url: string; /** مسارُ البطاقة تحت `/api/og` */ og: string; onClose: () => void }) {
  const { t, locale } = useApp();
  const en = locale === "en";
  return (
    <SharePreview
      title={t.shareLinkLabel}
      formats={[{ id: "link", label: t.shareLinkCard, ratio: 1200 / 630 }]}
      imagePath={() => `${og}${og.includes("?") ? "&" : "?"}l=${en ? "en" : "ar"}`}
      onLink={() => shareLink(name, url)}
      dialogTitle={name}
      /* بطاقةٌ غير متاحة (حُذفت أو صارت خاصّة) لا تنفع معها الإعادة — والرابطُ يبقى يُشارك */
      errorText={(st) => (st === 404 ? t.shareCardUnavailable : null)}
      onClose={onClose}
    />
  );
}

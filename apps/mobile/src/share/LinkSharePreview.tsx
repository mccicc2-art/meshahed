import React from "react";
import { useApp } from "../state";
import { shareLink } from "../shareSheet";
import { SharePreview } from "./SharePreview";

/**
 * 🆕 T976 — **معاينةُ ما يُشارَك برابطٍ وحدَه** (القائمة · الملف · العمل من أخبار لوبز · الدعوة): أحمد ١٢ ديسمبر «اي موقع فيه مشاركة
 * لازم يكون فيه معاينة». الصورةُ هي **بطاقةُ الرابط نفسُها** (`/api/og/…` ١٢٠٠×٦٣٠) — ما يراه المستلمُ في واتساب وإكس — فيرى
 * المشارِكُ ما سيصل قبل أن يرسله، ويقدر أن يرسل الصورةَ نفسَها أو يحفظها. الشاشةُ `SharePreview` نفسُها لا شكلٌ ثانٍ.
 */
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

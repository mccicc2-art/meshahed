"use client";

import { Icon } from "../Icon";
import { getDict, type Locale } from "@/core/i18n";
import { tap } from "@/lib/haptics";
import { copiedToast } from "@/lib/toast";

/**
 * 🆕 بطاقةُ رابط الدعوة (D-770b): صفُّ الرابط، وتحته زرُّ مشاركةٍ عريضٌ بلون الهوية.
 * 🆕 T792 — حُذف زرُّ النسخ بجوار الرابط (أحمد ٦ ديسمبر «٣ب»: «مشاركة الرابط تكفي، فيها نسخ»): ورقةُ النظام فيها «نسخ»،
 * والرابطُ ظاهرٌ في صفّه يُحدَّد إن أُريد.
 *
 * منطقُ المشاركة منطقُ `ShareTitleButton` حرفاً (D-145): `navigator.share`
 * إن وُجدت وإلا نسخٌ وتوست. وإغلاقُ ورقة النظام ليس خطأً فلا يُتبع
 * بنسخٍ لم يُطلب. والرابطُ يصل جاهزاً من الخادم (`siteUrl` — D-064).
 */
export function InviteLinkCard({ url, locale }: { url: string; locale: Locale }) {
  const t = getDict(locale);

  async function copy() {
    tap(6);
    try {
      await navigator.clipboard.writeText(url);
      copiedToast(t.linkCopied);
    } catch {
      /* متصفّحٌ بلا حافظة — لا رسالةَ تفيد هنا */
    }
  }

  async function share() {
    tap(6);
    try {
      if (navigator.share) {
        await navigator.share({ url });
        return;
      }
    } catch {
      return; // أغلق ورقةَ المشاركة — ليس خطأً
    }
    void copy();
  }

  return (
    <div className="space-y-2.5">
      <div className="flex min-h-13 items-center gap-2 rounded-xl bg-surface p-2">
        <span
          dir="ltr"
          className="min-w-0 flex-1 truncate px-2 py-1.5 text-14 tabular-nums text-foreground/90"
        >
          {url.replace(/^https?:\/\//, "")}
        </span>
        {/* 🆕 T792 — لا زرَّ نسخٍ بجوار الرابط (أحمد ٦ ديسمبر «٣ب»: «مشاركة الرابط تكفي، فيها نسخ»): «مشاركة» تحته، والنسخُ بديلُها حيث لا ورقة */}
      </div>
      <button
        type="button"
        onClick={share}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3.5 text-15 font-bold text-[color:var(--on-accent)] hover:brightness-110 active:scale-[0.99] transition"
      >
        <Icon name="share" size={16} />
        {t.invShare}
      </button>
    </div>
  );
}

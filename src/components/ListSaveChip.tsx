"use client";

import { useState, useTransition } from "react";
import { Icon } from "./Icon";
import { chipClass } from "./ui/controls";
import { saveList } from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import { toast, flashError, copiedToast } from "@/lib/toast";
import { siteUrl } from "@/lib/site";
import { shortPath } from "@/core/shareLink";
import { tap } from "@/lib/haptics";

/**
 * 🆕 **الحفظُ بعد أن صار القلبُ إعجاباً** (أحمد ١٩ نوفمبر ٢٠٢٦، الهجرة ٢٤٩) — فعلٌ واحدٌ بوجهين:
 *  • `ListSaveChip` — رقاقةُ «احفظ» في صفحة القائمة **في مكان «انسخها لقوائمي»** بعد إزالة النسخ (صورةُ page-B
 *    المعتمدة: الإشارةُ صفراء والكلمةُ رمادية، كرقاقة النسخ التي حلّت محلَّها).
 *  • `ListSaveMark` — الإشارةُ وحدَها في الزاوية السفلى من البطاقة على دائرةٍ داكنة (صورةُ card-B المعتمدة).
 * الحفظُ كما كان: مرجعٌ حيٌّ في `list_saves` يُظهر القائمةَ في محفوظاتك (D-068). تفاؤليٌّ يُراجَع عند الفشل.
 */
function useSave(listId: string, saved: boolean, locale: Locale) {
  const t = getDict(locale);
  const [on, setOn] = useState(saved);
  const [pending, start] = useTransition();
  const toggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pending) return;
    const next = !on;
    tap(next ? [12, 30] : 8);
    setOn(next);
    start(async () => {
      try {
        await saveList(listId, next);
        toast(next ? t.listSavedToast : t.listUnsavedToast);
      } catch (err) {
        setOn(!next);
        flashError((err as Error).message);
      }
    });
  };
  return { t, on, pending, toggle };
}

/** رقاقةُ الصفحة — **محكومةٌ من صاحبها** لأن حالةَ الحفظ في صفحة القائمة يقرؤها غيرُها (مفتاحُ التشغيل يظهر للمحفوظة) */
export function ListSaveChip({ on, onToggle, locale }: { on: boolean; onToggle: () => void; locale: Locale }) {
  const t = getDict(locale);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t.listUnsaveLabel : t.listSaveBtn}
      onClick={onToggle}
      /* **رقاقةٌ من عائلة التحكّم الواحدة** (`chipClass`) كالتي حلّت محلَّها — لا صنفٌ ثانٍ يُرسم بيد
         (القاعدة ٣) — **وفي طرف الصفّ** (`ms-auto`) كنظيرتها في التطبيق (`marginStart: "auto"`). */
      className={chipClass(false, "md", "ms-auto shrink-0 inline-flex items-center gap-1.5")}
    >
      <Icon name="bookmark" size={16} strokeWidth={2} className={`text-accent ${on ? "fill-current" : ""}`} />
      {on ? t.listSavedBtn : t.listSaveChip}
    </button>
  );
}

/** `bare` — بلا قرصٍ خلفه: داخلَ حبّةٍ لها حدٌّ وسطحٌ (`UniverseSaveRow`) فلا تُرسم دائرةٌ داخل حبّة */
export function ListSaveMark({ listId, saved = false, locale, bare = false }: { listId: string; saved?: boolean; locale: Locale; bare?: boolean }) {
  const { t, on, pending, toggle } = useSave(listId, saved, locale);
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={on}
      aria-label={on ? t.listUnsaveLabel : t.listSaveBtn}
      title={on ? t.listUnsaveLabel : t.listSaveBtn}
      onClick={toggle}
      className={`shrink-0 grid place-items-center w-8 h-8 rounded-full ${bare ? "" : "bg-[color:var(--background)]/80 "}active:scale-90 disabled:opacity-50 transition ${
        on ? "text-accent" : bare ? "text-muted hover:text-accent" : "text-foreground"
      }`}
    >
      <Icon name="bookmark" size={15} strokeWidth={2} className={on ? "fill-current" : ""} />
    </button>
  );
}

/**
 * 🆕 T624 (م٣١ «١أ» — أحمد ٢٨ نوفمبر: «زر الحفظ احذفه ويكون في مربعٍ فوق العلامات اسمه إضافة للمكتبة») — رقاقةُ البطاقة:
 * «إضافة للمكتبة ＋» ساكنةً، و«في مكتبتك ✓» بتعبئة اللون حين تُضاف، وضغطُها يزيلها. عائلةُ التحكّم الواحدة (`chipClass`) لا صنفٌ
 * يُرسم بيد، ومكانُها مكانُ رقاقة التشغيل تحت سطر العدد — فلا يجتمعان (رقاقةُ التشغيل لقائمةٍ في مكتبتك أصلاً).
 */
export function ListAddChip({ listId, saved = false, locale }: { listId: string; saved?: boolean; locale: Locale }) {
  const { t, on, pending, toggle } = useSave(listId, saved, locale);
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={on}
      aria-label={on ? t.listUnsaveLabel : t.listSaveBtn}
      onClick={toggle}
      className={chipClass(on, "sm", "shrink-0 inline-flex items-center gap-1 disabled:opacity-50 active:scale-95")}
    >
      {on ? t.listSavedBtn : t.listSaveChip}
      <Icon name={on ? "check" : "plus"} size={14} strokeWidth={2.4} />
    </button>
  );
}

/**
 * 🆕 T624 — ↗ آخرُ علامات البطاقة الأربع: ورقةُ النظام إن وُجدت وإلّا نسخُ الرابط. داخلَ رابط البطاقة فيوقف الانتقالَ قبل أن يعمل.
 */
/** 🆕 T934 — `path` بدل `listId` لبطاقةٍ ليست قائمةً (الاستوديو · الأعمال الأصليّة): تُشارك صفحتَها نفسَها */
export function ListShareMark({ listId, path, title, locale }: { listId?: string; path?: string; title: string; locale: Locale }) {
  const t = getDict(locale);
  const run = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    tap(6);
    const url = siteUrl(shortPath(path ?? `/lists/${listId}`, { lang: locale }));
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
    } catch {
      return; // أغلق ورقةَ المشاركة — ليس خطأً
    }
    try {
      await navigator.clipboard.writeText(url);
      copiedToast(t.linkCopied);
    } catch {
      /* متصفّحٌ بلا حافظة */
    }
  };
  return (
    <button
      type="button"
      onClick={(e) => void run(e)}
      aria-label={t.listShare}
      title={t.listShare}
      className="shrink-0 grid place-items-center text-muted hover:text-accent active:scale-90 transition"
    >
      <Icon name="share" size={15} />
    </button>
  );
}

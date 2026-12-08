import { settingsCard } from "@/components/settings/SettingsGroup";

/**
 * 🆕 **المطويُّ الواحد في الإدارة** (المهمّة ٨٤٣): ما لا يُقرأ كلَّ يومٍ عنوانٌ يُفتح بضغطة. كان يُكتب باليد في «الاستقرار»
 * و«الأداء والحماية» بثلاث صيغ («التفاصيل» · «مرجعٌ يتغيّر شهريّاً» · بلا شيء) — والقارئُ لا يعرف أيُّها يُفتح.
 * الكلمةُ في طرفه تقول ما تفعله الضغطة: «اعرض» مطويّاً و«اطوِ» مفتوحاً.
 */
export function Fold({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <details className={`${settingsCard} group p-4 [&[open]>summary]:mb-3`}>
      <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="text-15 font-bold">{title}</span>
          {note && <span className="block text-12 leading-relaxed text-muted">{note}</span>}
        </span>
        <span className="shrink-0 text-12 text-accent group-open:hidden">اعرض</span>
        <span className="hidden shrink-0 text-12 text-accent group-open:inline">اطوِ</span>
      </summary>
      <div className="space-y-3">{children}</div>
    </details>
  );
}

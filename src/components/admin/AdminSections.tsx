"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "../Icon";
import { Ar } from "./Ar";
import { PageTabs, type PageTab } from "../ui/PageTabs";
import { ADMIN_TABS, locateAdmin, sectionStatus, tabRoot, tabWaiting, type AdminStatusInput, type SectionStatus } from "@/core/adminNav";

/**
 * 🆕 **هيكلُ الإدارة: أربعةُ تبويباتٍ وتحتها أقسامٌ مطويّة** (المهمّة ٨٢٩ · أحمد ٧ ديسمبر: «أربع تبويبات لكن ما يكون
 * داخلها تبويبات زيادة، تكون أقسام»، واختار الطريقة ١: كلُّ قسمٍ سطرٌ يعرض حالته ويُفتح في مكانه).
 *
 * 🔴 **ما كان** (`AdminNav`): صفّا تبويباتٍ لاصقان — أربعُ مجموعات، وتحت المفتوحة صفٌّ ثانٍ بثلاثةٍ إلى ستّة. «حالياً كلّ
 * تبويب داخله ٣–٤ تبويبات وهذا سبب الشتات».
 *
 * 🔑 **القسمُ المفتوحُ هو الصفحةُ التي في العنوان**: السطرُ رابطٌ إلى مسار صفحته، والغلافُ يضع `children` (الصفحةَ نفسَها)
 * تحت سطرها بين إخوتها. فلا يُجلب إلا القسمُ المفتوح، والرابطُ القديمُ يهبط على قسمه، و`redirect` بعد فعلٍ يبقيه مفتوحاً،
 * ولا صفحةَ من الستَّ عشرةَ تغيّرت لتدخل في الهيكل. وسطرُ المفتوح رابطٌ إلى صفحة العناوين: ضغطُه يطويه.
 * 🔑 **والشريطُ `PageTabs` نفسُه بلا `extra`** (قرارُ المالك ١٢ أغسطس: لا شكلَ ثانياً للتبويب)، والسطرُ بسطح بطاقات الإدارة.
 * 🔑 **وعنوانُ الصفحة يُخفى عن العين لا عن القارئ الآليّ**: سطرُ القسم يحمل اسمَه، و`h1` الصفحة تحته تكرارٌ له.
 *
 * ⚖️ **بلا جلبٍ مسبق** (`prefetch={false}`): ستّةَ عشرَ رابطاً ظاهراً تجلب مسبقاً ستّةَ عشرَ طلباً عند كلِّ فتح، لصفحةٍ يدخلها
 * مديران. وما يُفقد بذلك (الأثرُ الفوريّ للضغطة) يعوّضه `useLinkStatus`: السطرُ يقول «يُفتح» حتى يصل قسمُه.
 */

function Badge({ n }: { n: number }) {
  return (
    <span dir="ltr" className="inline-grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-accent px-1 text-12 font-bold tabular-nums text-[color:var(--on-accent)]">
      {n}
    </span>
  );
}

function StatusLine({ st }: { st: SectionStatus | null }) {
  if (!st) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-12 text-muted">
      {st.waiting ? <Badge n={st.waiting} /> : null}
      <span className={`truncate ${st.waiting ? "text-foreground/85" : ""}`}>
        <Ar>{st.text}</Ar>
      </span>
    </span>
  );
}

/** داخل `Link`: يعرف أنّ ضغطتَه في الطريق، فيقولها بدل سهمٍ ساكن */
function Tail({ open }: { open: boolean }) {
  const { pending } = useLinkStatus();
  if (pending) return <span className="shrink-0 animate-pulse text-12 text-accent">{open ? "يُطوى" : "يُفتح"}</span>;
  return <Icon name={open ? "chevron-up" : "chevron-down"} size={16} className="shrink-0 text-muted" />;
}

const ROW = "flex min-h-14 items-center justify-between gap-3 rounded-xl px-3 hover:brightness-110";

export function AdminSections({ status, children }: { status: AdminStatusInput; children: React.ReactNode }) {
  const { tab, section } = locateAdmin(usePathname());

  const items: PageTab[] = ADMIN_TABS.map((t) => {
    const n = tabWaiting(t, status);
    return { key: t.key, label: t.label, href: t.home, badge: n, badgeLabel: `${t.label}: ${n} ينتظر` };
  });

  return (
    <>
      <PageTabs items={items} active={tab.key} ariaLabel="تبويبات الإدارة" asNav />
      <div className="space-y-2">
        {tab.sections.map((s) => {
          const open = s.key === section?.key;
          const st = sectionStatus(s.key, status);
          return (
            <section key={s.key} aria-label={s.label}>
              <Link
                href={open ? tabRoot(tab.key) : s.href}
                prefetch={false}
                /* فتحُ قسمٍ وطيُّه وجهٌ آخرُ للصفحة نفسِها لا وجهةٌ ثانية (D-643): من فتح خمسةَ أقسامٍ ثمّ «رجوع» يريد الخروج */
                replace
                aria-expanded={open}
                className={`${ROW} ${open ? "bg-surface-2" : "bg-surface"}`}
              >
                <span className="shrink-0 text-15 font-bold">{s.label}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <StatusLine st={st} />
                  <Tail open={open} />
                </span>
              </Link>
              {/* `scroll-mt`: Next يمرّر إلى أوّل عنصرٍ في الصفحة الجديدة إن لم يكن ظاهراً — وفوقه ترويسةٌ وشريطٌ لاصقان */}
              {open ? <div className="pb-3 pt-4 [&>*]:scroll-mt-32 [&_h1]:sr-only">{children}</div> : null}
            </section>
          );
        })}
        {/* مسارٌ لا قسمَ له في الخريطة يُرسم تحت العناوين ولا يُبتلع؛ وصفحةُ العناوين تعيد `null` فلا يُرسم شيء */}
        {section ? null : children}
      </div>
    </>
  );
}

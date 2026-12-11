"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { SortCycle } from "@/components/ui/SortCycle";
import type { WorkSort } from "@/core/personWorks";

/**
 * 🆕 T929 — **ترتيبُ أعمال الفنان في الويب** («الأدوار الكبيرة أولًا ⌄» · الأشهر · الأحدث): زرُّ الترتيب الدوّار الواحد (`SortCycle`، D-1493)
 * يكتب `?s=` في الرابط كما يكتب التبويبُ `?w=` — الصفحةُ تُرسم في الخادم بالترتيب المختار، والرابطُ يحمله (D-031).
 */
export function WorksSort({ value, labels }: { value: WorkSort; labels: { title: string; roles: string; popular: string; recent: string } }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  return (
    <SortCycle
      options={[
        { key: "roles", label: labels.roles },
        { key: "popular", label: labels.popular },
        { key: "recent", label: labels.recent },
      ]}
      value={value}
      label={labels.title}
      onChange={(next) => {
        const q = new URLSearchParams(params.toString());
        if (next === "roles") q.delete("s");
        else q.set("s", next);
        const qs = q.toString();
        start(() => router.replace(qs ? `${path}?${qs}` : path, { scroll: false }));
      }}
    />
  );
}

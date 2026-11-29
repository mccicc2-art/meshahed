"use client";

import { useState } from "react";
import Image from "next/image";
import { segmentedItem, segmentedTrackFull } from "@/components/ui/controls";

/**
 * 🆕 T646 — ورقةُ «الكل» للناس («٣ب»، أحمد ٢٩ نوفمبر): شبكةُ وجوهٍ ثلاثةٌ في الصفّ بترتيبها، وتبويبا المخرجين والممثّلين في رأسها.
 * **عميلٌ لأنّ التبويبَ حالة** — والمحتوى كلُّه يصل جاهزاً من الخادم (روابطُ الوجوه والنصوص)، فلا قراءةَ هنا.
 * التبويبان من عائلة التحكّم المجزّأ نفسِها (`segmentedTrackFull` + `segmentedItem`) — لا تحكّمَ ثالث.
 */
export function PeopleAll({
  start,
  tabs,
}: {
  start: string;
  tabs: { id: string; label: string; count: string; shown: string; items: { name: string; value: string; face: string | null }[] }[];
}) {
  const [tab, setTab] = useState(tabs.some((x) => x.id === start) ? start : (tabs[0]?.id ?? ""));
  const cur = tabs.find((x) => x.id === tab) ?? tabs[0];
  if (!cur) return null;
  return (
    <div className="space-y-3">
      {tabs.length > 1 && (
        <div role="tablist" className={segmentedTrackFull}>
          {tabs.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === tab} onClick={() => setTab(x.id)} className={segmentedItem(x.id === tab, "flex-1 text-center")}>
              <span className="tabular-nums">{x.count}</span> {x.label}
            </button>
          ))}
        </div>
      )}
      <p className="text-12 text-muted">{cur.shown}</p>
      <ol className="grid grid-cols-3 gap-x-3 gap-y-5">
        {cur.items.map((e, i) => {
          const ini = e.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
          return (
            <li key={e.name} className="flex flex-col items-center text-center min-w-0">
              <span className="relative">
                <span className="relative block w-20 h-20 rounded-full overflow-hidden grid place-items-center text-muted font-bold text-[22px]" style={{ backgroundColor: "color-mix(in srgb, var(--muted) 18%, transparent)" }}>
                  {e.face ? <Image src={e.face} alt="" fill sizes="80px" className="object-cover" /> : ini}
                </span>
                <span className={`absolute -top-0.5 -end-0.5 min-w-6 h-6 px-1 rounded-full grid place-items-center text-[11px] font-extrabold tabular-nums border-2 border-[color:var(--background)] ${i < 3 ? "bg-accent text-on-accent" : "bg-surface-2"}`}>
                  {i + 1}
                </span>
              </span>
              <span className="mt-1.5 text-12 font-bold leading-4 line-clamp-2" dir="auto">{e.name}</span>
              <span className="mt-0.5 text-[11px] font-bold text-accent">{e.value}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

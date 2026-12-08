"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { APP_UA_TAG } from "@/core/platform";
import { TAB_SCREENS, screenOfPath } from "@/core/screens";

/**
 * 🆕 **نبضةُ فتح الصفحة في الموقع** (المهمّة ٨٥٠ — «وش أكثر صفحة يدخلونها؟»). لا يرسم شيئاً.
 *
 * 🔑 **اسمُ الشاشة وحدَه يخرج** (`screenOfPath`: «title» لا `/movie/603`) — لا مسارَ ولا هويّةَ ولا وقت؛ والخادمُ يعدّه في
 * عدّاد اليوم ويستبعد حساباتِ الفريق. وصفحةٌ خارج القائمة (الإدارة · الدخول · الصفحاتُ القانونيّة) لا ترسل شيئاً.
 * 🔑 **التبويباتُ الخمسة مرّةً لكلِّ جلسة** (`sessionStorage`) — كما تُعدّ في التطبيق حيث يبقى التبويبُ مركَّباً؛ وصفحةُ
 * العمل والملفُّ وغيرُهما كلَّ فتحة. فرقمُ الموقع ورقمُ التطبيق يعنيان الشيءَ نفسَه ويُجمعان.
 * ⚖️ **لا يعمل داخل التطبيق**: صفحةُ الويب هناك تحت الشاشات الأصليّة (`WebLayer`) — ونبضتُها كانت ستعدّ «الرئيسيّة» مرّتين،
 * مرّةً من العلامة الأصليّة ومرّةً من الصفحة التي تحتها. والتطبيقُ يُعدّ من علاماته (`/api/v1/app/perf`).
 */
const SEEN = "lz.screens.seen";

export function ScreenBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || navigator.userAgent.includes(APP_UA_TAG) || navigator.webdriver) return;
    const screen = screenOfPath(pathname);
    if (!screen) return;
    if (TAB_SCREENS.has(screen)) {
      try {
        const seen = new Set((sessionStorage.getItem(SEEN) ?? "").split(",").filter(Boolean));
        if (seen.has(screen)) return;
        seen.add(screen);
        sessionStorage.setItem(SEEN, [...seen].join(","));
      } catch {
        /* تخزينٌ مغلق (تصفّحٌ خاصٌّ صارم): يُعدّ كلَّ فتحة — زيادةٌ صغيرةٌ خيرٌ من صمت */
      }
    }
    /* `keepalive`: الانتقالُ إلى صفحةٍ أخرى لا يقطع النبضة. وفشلُها لا يقلق أحداً */
    void fetch("/api/v1/screen", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ screen }),
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => {});
  }, [pathname]);
  return null;
}

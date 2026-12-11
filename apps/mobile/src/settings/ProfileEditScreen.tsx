import React, { useEffect, useState } from "react";
import { PROFILE_NUDGE_DOT_HINT, PROFILE_NUDGE_HINT } from "@/core/profilePrefs";
import { queryClient, write } from "../api";
import type { ProfilePayload } from "@/core/contracts/profile";
import type { UiStateBody } from "../contracts";
import { useLocalSearchParams } from "expo-router";
import { ProfileScreen, profileEditQuery } from "./ProfileScreen";
import { CustomizeScreen, customizeQuery, type EditSeg } from "./CustomizeScreen";
import { settingsQuery } from "./api";
import { AppearanceScreen } from "./AppearanceScreen";

/**
 * 🆕 T892 — **«تعديل الملف» بوجهين** (تصميمُ أحمد ٩ ديسمبر: «اذا ضغط القلم وفك القسم ذا يمينه قسم ثاني حق كوستمايز البروفايل»):
 * «البيانات» شاشةُ التعديل كما كانت، و«التخصيص» شاشةُ التخصيص مقصورةً على الملفّ — **لا نسخةٌ ثالثة** من أيٍّ منهما (القاعدة ٣).
 * كلُّ وجهٍ يحرس مسودّتَه بورقة «تعديلات لم تُحفظ» قبل التبديل كما يحرسها قبل الرجوع؛ والوجهُ الآخرُ يُبنى من كاشه فلا انتظار.
 * `?seg=custom` يفتح على التخصيص (بطاقةُ «صفحتك صارت أقساماً» في الملفّ).
 */
export function ProfileEditScreen() {
  const params = useLocalSearchParams<{ seg?: string }>();
  const [value, setValue] = useState<EditSeg["value"]>(params.seg === "custom" ? "custom" : params.seg === "appearance" ? "appearance" : "data");
  const seg: EditSeg = { value, onPick: setValue };
  /* 🆕 T-EDIT (أحمد ١١ ديسمبر: «البيانات والتخصيص والمظهر يوجد تأخر وثقل في التنقل بينهم») — **الوجوهُ الثلاثةُ تُسخَّن لحظةَ الفتح**:
     كان كلُّ وجهٍ يجلب بياناته حين يُفتح أوّلَ مرّة فيظهر هيكلُه فارغاً حتى تصل. ثلاثةُ طلباتٍ متوازيةٍ مرّةً واحدة (`prefetchQuery`
     يشارك الطلبَ الجاري ولا يكرّره، ولا يجلب ما في الكاش منذ أقلّ من نصف دقيقة)، ثمّ التبديلُ يُرسم من الكاش */
  useEffect(() => {
    void queryClient.prefetchQuery(profileEditQuery);
    void queryClient.prefetchQuery(customizeQuery);
    /* الإعداداتُ في الكاش غالباً منذ الإقلاع: لا تُجلب إلّا إن مضت دقيقة */
    void queryClient.prefetchQuery({ ...settingsQuery, staleTime: 60_000 });
  }, []);
  /* فتحُ «التخصيص» يطفئ النقطةَ الذهبيّة على القلم والبطاقةَ معاً — مرّةً لكلِّ حساب (`ui_state.hints`)؛ الفشلُ صامت: تعود النقطةُ وحدَها */
  useEffect(() => {
    if (value !== "custom") return;
    /* ملفّي في الكاش (أيّاً كان اسمُه) يرى ذلك فوراً عند الرجوع إليه */
    queryClient.setQueriesData<ProfilePayload>({ predicate: (q) => String(q.queryKey[0]).startsWith("profile:") }, (p) =>
      p?.viewer?.is_me ? { ...p, nudge: false, nudge_dot: false } : p,
    );
    void write<{ ok: boolean }>("/api/v1/me/prefs/ui-state", { addHints: [PROFILE_NUDGE_DOT_HINT, PROFILE_NUDGE_HINT] } satisfies UiStateBody).catch(() => {});
  }, [value]);
  return value === "custom" ? <CustomizeScreen seg={seg} /> : value === "appearance" ? <AppearanceScreen seg={seg} /> : <ProfileScreen seg={seg} />;
}

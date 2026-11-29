import React from "react";
import { useLocalSearchParams } from "expo-router";
import { FollowsScreen } from "../src/member/FollowsScreen";
import { ErrorBoundary } from "../src/ErrorBoundary";
import { originOf } from "../src/thread/route";

/**
 * `/follows` — 🆕 T631 (س٨٢): صفحةُ المتابعين الكاملة مكانَ الورقة. يُدفع من رقم المتابِعين بجانب صورة الملفّ ومن القائمة الجانبيّة.
 * `user` معرّفُ صاحب الملفّ (غيابُه = ملفّي) · `dir` التبويبُ الأوّل · `name` عنوانُ الشريط · `followers`/`following` عددا التبويبين
 * قبل وصول القائمة · `priv` حسابي خاصّ ⇒ تبويبُ «الطلبات».
 */
export default function Follows() {
  const p = useLocalSearchParams<{ user?: string; dir?: string; name?: string; followers?: string; following?: string; priv?: string; from?: string }>();
  const dir = p.dir === "following" || p.dir === "requests" ? p.dir : "followers";
  const f = Number(p.followers);
  const g = Number(p.following);
  const counts = Number.isFinite(f) && Number.isFinite(g) && p.followers !== undefined && p.following !== undefined ? { followers: f, following: g } : null;
  return (
    <ErrorBoundary screen="profile">
      <FollowsScreen dir={dir} userId={p.user || undefined} name={p.name ?? ""} counts={counts} priv={p.priv === "1"} from={originOf(p.from)} />
    </ErrorBoundary>
  );
}

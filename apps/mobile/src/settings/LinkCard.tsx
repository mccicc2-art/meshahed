import React from "react";
import { Clipboard, Pressable, View } from "react-native";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import type { ToastHostRef } from "../HoldHost";
import { shareLink } from "../shareSheet";
import { LinkSharePreview } from "../share/LinkSharePreview";

/**
 * بطاقةُ الرابط بزرَّي نسخٍ ومشاركة (`InviteLinkCard` في الويب) — 🆕 D-1362: **قطعةٌ واحدةٌ لموضعيها** (رابطُ الدعوة في «الأصدقاء»
 * ورابطُ الشريك في لوحته) — كانت داخل `InvitesScreen` ولها الآن قارئٌ ثانٍ، ونسخةٌ ثانيةٌ منها عطلٌ لا ميزة.
 * **النسخُ والمشاركةُ فعلان**: المشاركةُ ورقةُ النظام، والنسخُ حافظة.
 */
/** 🆕 T739 — `inset`: داخل بطاقةٍ بلون السطح (بطاقةُ الدعوة في «المكافآت») — الخانةُ أعمقُ بدرجةٍ وبحدٍّ فلا تذوب في البطاقة */
/** 🆕 T792 — `copy={false}`: بلا زرّ نسخ (رابطُ الدعوة — أحمد «٣ب»: المشاركةُ فيها نسخ). ويبقى حيث يُلصق الرابطُ في مكانٍ آخر لا يُرسَل (التقويم · الشريك) */
/** 🆕 T976 — `og`: مسارُ بطاقة الرابط تحت `/api/og` — حين يُعطى تفتح «شارك» المعاينةَ أوّلاً (أحمد ١٢ ديسمبر «اي موقع فيه مشاركة
    لازم يكون فيه معاينة»). رابطُ الشريك يُعايَن ببطاقة صفحة الشركاء (أحمد ١٢ ديسمبر «نفذها») */
export function LinkCard({ url, toast, inset = false, copy: canCopy = true, og }: { url: string; toast: React.RefObject<ToastHostRef | null>; inset?: boolean; copy?: boolean; og?: string }) {
  const { t, tokens } = useApp();
  const [preview, setPreview] = React.useState(false);
  const copy = () => {
    haptic.pick();
    Clipboard.setString(url);
    toast.current?.say(t.linkCopied, undefined, undefined, "success");
  };
  const share = () => {
    haptic.pick();
    if (og) return setPreview(true);
    /* إغلاقُ ورقة النظام ليس خطأً — لا يُتبع بنسخٍ لم يُطلب (حجّةُ `InviteLinkCard`) */
    /* 🆕 T650 — الرابطُ مرّةً واحدة (كان في النصّ وفي خانته — «2 Links» على آيفون) */
    void shareLink("", url).catch(() => {});
  };
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, borderRadius: radius.md, backgroundColor: inset ? tokens.surface2 : tokens.surface, borderWidth: inset ? 1 : 0, borderColor: tokens.border, padding: 8 }}>
        {/* الرابطُ لاتينيٌّ يُقرأ من اليسار في اللغتين، وزرُّ النسخ بعده */}
        <Text size={14} numberOfLines={1} style={{ flex: 1, minWidth: 0, paddingHorizontal: 8 }}>{url.replace(/^https?:\/\//, "")}</Text>
        {canCopy ? <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t.invCopy} hitSlop={6} style={({ pressed }) => ({ width: 36, height: 36, borderRadius: radius.sm, backgroundColor: inset ? tokens.bg : tokens.surface2, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <Icon name="copy" size={16} color={tokens.fg} />
        </Pressable> : null}
      </View>
      <Pressable onPress={share} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.md, backgroundColor: tokens.accent, paddingVertical: 14, opacity: pressed ? 0.8 : 1 })}>
        <Icon name="share" size={16} color={tokens.onAccent} />
        <Text size={15} weight="700" color={tokens.onAccent}>{t.invShare}</Text>
      </Pressable>
      {preview && og ? <LinkSharePreview name="Loopz" url={url} og={og} onClose={() => setPreview(false)} /> : null}
    </>
  );
}

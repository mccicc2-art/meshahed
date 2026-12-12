import React, { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { File, Paths } from "expo-file-system";
import { downloadTo } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon, type IconName } from "../icons";
import { Sheet } from "../library/Sheet";
import { haptic } from "../haptics";
import { SHARE_FORMATS, SharePreview } from "../share/SharePreview";

/**
 * ====== 🆕 T530 — «المراجعة كاملة» أم «التقييم فقط»؟ (أحمد ٢٣ نوفمبر «١أ») ======
 *
 * من يشارك رأياً فيه نصٌّ يختار ما تعرضه صورتُه: النصّ والتقييم، أو التقييم وحده (`?card=rating`). الرابطُ نفسُه يفتح المراجعةَ
 * كاملةً في الحالتين. رأيٌ بلا نصٍّ أو بحرقٍ لا يُسأل عنه: صورتُه التقييمُ أصلاً.
 *
 * 🆕 T917 (أحمد ١١ ديسمبر «س٤٠ أ» · «احذف القصص») — **خطوتان في ورقةٍ واحدة**: أوّلاً «مشاركة رابط» أم «تصدير صورة»، ثمّ — حيث يُغيّر
 * شيئاً — «المراجعة كاملة» أم «التقييم فقط». **والصورةُ صورةُ الرأي الموحّدة** للحلقة والفيلم والمسلسل (`/review/…/card?format=post`،
 * أو بابُ صاحب الرأي لحلقته — يعمل لملفّه الخاصّ أيضاً). **لا «صورة للقصص»** بعد اليوم.
 */
export const ratingOnlyPath = (path: string): string => `${path}${path.includes("?") ? "&" : "?"}card=rating`;

/** صاحبُ الرأي يصدّر حلقتَه من بابه (`/api/v1/me/episode-review-card/image`) — الملفُّ الخاصُّ لا يُرسم من الباب العامّ */
export type OwnEpisode = { id: number; season: number; episode: number };

/** 🆕 T917 — مسارُ رأي الحلقة: صفحتُه على الويب ورابطُه القصير يحملان الحلقة (`?s=&e=`) */
export const episodeReviewPath = (showId: number, userId: string, season: number, episode: number): string =>
  `/review/tv/${showId}/${userId}?s=${season}&e=${episode}`;

/** صورةُ الرأي ⇐ ورقةُ مشاركة النظام. `sharePath` مسارُ المراجعة الأصليّ (`/review/tv/1/<uuid>`، ومعه `?s=&e=` للحلقة) */
export async function shareReviewImage(sharePath: string, ratingOnly: boolean, dialogTitle: string, own?: OwnEpisode | null): Promise<void> {
  /* صورُ المرّات السابقة تُمسح — الكاشُ لا يتضخّم بصورةٍ لكلِّ مشاركة (كسجلّ المشاهدة) */
  for (const f of Paths.cache.list()) {
    if (f instanceof File && f.name.startsWith("loopz-review-")) f.delete();
  }
  const file = new File(Paths.cache, `loopz-review-${Date.now()}.png`);
  const rating = ratingOnly ? "&card=rating" : "";
  let url: string;
  if (own) {
    url = `/api/v1/me/episode-review-card/image?id=${own.id}&s=${own.season}&e=${own.episode}${rating}`;
  } else {
    const [path, query = ""] = sharePath.split("?");
    const q = new URLSearchParams(query);
    const s = q.get("s");
    const e = q.get("e");
    /* 🆕 T953 — من تحت `/api/v1`: جدارُ Vercel يردّ 429 على التنزيل الأصليّ من صفحات الموقع (`/review/…`) */
    url = "/api/v1" + `${path}/card?format=post${s != null && e != null ? `&s=${s}&e=${e}` : ""}${rating}`;
  }
  await downloadTo(url, file);
  /* استيرادٌ عند الحاجة كأخواتها: الوحدةُ الأصليّةُ تُحمَّل حين تُشارَك صورةٌ فقط */
  const Sharing = await import("expo-sharing");
  if (!(await Sharing.isAvailableAsync())) throw new Error("sharing unavailable");
  await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle });
}

/** صفٌّ واحدٌ في الورقة: رمزٌ بلون التمييز ثمّ الكلمة — ودائرةُ الانتظار مكانَ نهايته حين تُرسم الصورة */
function Row({ icon, label, onPress, busy }: { icon: IconName; label: string; onPress: () => void; busy?: boolean }) {
  const { tokens } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 15,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: pressed ? tokens.surface2 : tokens.surface,
      })}
    >
      <Icon name={icon} size={20} color={tokens.accent} />
      <View style={{ flex: 1 }}>
        <Text size={15} weight="700">
          {label}
        </Text>
      </View>
      {busy ? <ActivityIndicator size="small" color={tokens.accent} /> : null}
    </Pressable>
  );
}

/** 🆕 T976 — مسارُ صورة الرأي بمقاسٍ من مقاسات المعاينة (`post45 · story · square · wide`) — البابُ نفسُه الذي يسلكه `shareReviewImage` */
export function reviewImagePath(sharePath: string, ratingOnly: boolean, format: string, own?: OwnEpisode | null): string {
  const rating = ratingOnly ? "&card=rating" : "";
  if (own) return `/api/v1/me/episode-review-card/image?id=${own.id}&s=${own.season}&e=${own.episode}${rating}&format=${format}`;
  const [path, query = ""] = sharePath.split("?");
  const q = new URLSearchParams(query);
  const s = q.get("s");
  const e = q.get("e");
  return "/api/v1" + `${path}/card?format=${format}${s != null && e != null ? `&s=${s}&e=${e}` : ""}${rating}`;
}

export function ReviewShareSheet({
  onLink,
  onImage,
  onClose,
  choose = true,
  source,
}: {
  /**
   * 🆕 T976 (أحمد ١٢ ديسمبر «معاينة المشاركة أ» · «زر واحد ويفتح المعاينة»): مع `source` لا ورقةَ خطوتين — **شاشةُ المعاينة**
   * بالمقاسات الأربعة، و«المراجعة كاملة · التقييم فقط» فوقها، والرابطُ والصورةُ معاً. بلا `source` (مستدعٍ لم يُنقل بعد) تبقى الورقة.
   */
  source?: { path: string; own?: OwnEpisode | null; title: string };
  /** «مشاركة رابط» — `ratingOnly` يختار صورةَ المعاينة. 🆕 T976: يُرجع وعدَ الورقة إن استطاع، فلا تُطلب ورقتان بضغطتين */
  onLink: (ratingOnly: boolean) => void | Promise<unknown>;
  /** «تصدير صورة» — يُنتظر حتى تُغلق ورقةُ النظام */
  onImage: (ratingOnly: boolean) => Promise<void>;
  onClose: () => void;
  /** رأيٌ فيه نصٌّ بلا حرق ⇒ الخطوةُ الثانية «كاملة» أم «التقييم فقط»؛ وإلّا يُنفَّذ الاختيارُ مباشرة */
  choose?: boolean;
}) {
  const { t, locale } = useApp();
  const en = locale === "en";
  const [what, setWhat] = useState<"link" | "image" | null>(null);
  /* الصورةُ تُرسم على الخادم ثانيةً إلى ثلاث: الصفُّ يدور فيها، ولمسةٌ ثانيةٌ لا تطلب صورةً ثانية */
  const [busy, setBusy] = useState<"full" | "rating" | null>(null);
  const run = (kind: "link" | "image", ratingOnly: boolean) => {
    if (busy) return;
    haptic.pick();
    if (kind === "link") {
      onLink(ratingOnly);
      return;
    }
    setBusy(ratingOnly ? "rating" : "full");
    void onImage(ratingOnly).finally(() => setBusy(null));
  };
  const pickKind = (kind: "link" | "image") => {
    if (busy) return;
    if (choose) {
      haptic.pick();
      setWhat(kind);
    } else run(kind, false);
  };
  if (source) {
    return (
      <SharePreview
        title={t.shareReviewTitle}
        formats={SHARE_FORMATS(en)}
        variants={choose ? [{ id: "full", label: t.shareReviewFull }, { id: "rating", label: t.shareReviewRating }] : undefined}
        imagePath={(f, v) => reviewImagePath(source.path, v === "rating", f, source.own)}
        onLink={(v) => onLink(v === "rating")}
        dialogTitle={source.title}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet title={t.shareReviewTitle} onClose={onClose} onBack={what ? () => setWhat(null) : undefined} placement="center">
      <View style={{ gap: 8 }}>
        {what == null ? (
          <>
            <Row icon="link" label={en ? "Share link" : "مشاركة رابط"} onPress={() => pickKind("link")} />
            <Row icon="image" label={en ? "Export image" : "تصدير صورة"} onPress={() => pickKind("image")} busy={!!busy} />
          </>
        ) : (
          <>
            <Row icon="comment" label={t.shareReviewFull} onPress={() => run(what, false)} busy={busy === "full"} />
            <Row icon="star" label={t.shareReviewRating} onPress={() => run(what, true)} busy={busy === "rating"} />
          </>
        )}
      </View>
    </Sheet>
  );
}

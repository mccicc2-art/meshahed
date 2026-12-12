import React, { useState } from "react";
import { Platform } from "react-native";
import { useImageCrop } from "../imageCrop";
import { haptic } from "../haptics";
import { FlatList, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, write, filePart, postForm, ApiError } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Sheet, useSheetWidth } from "../library/Sheet";
import { posterUrl, backdropUrl } from "@/core/media";
import { extrasKey } from "./TitleExtras";
import type { TitleArtBody, TitleArtChoice, TitleArtOptionsPayload, TitlePayload } from "../contracts";
import { qk } from "../api";
import { ART_UPLOAD_PAUSED } from "@/core/artUploadPause";

/**
 * ====== غلافُ العمل أصليّاً — D-1020 (١٨ سبتمبر ٢٠٢٦) ======
 *
 * قرارُ أحمد: «ليش ما تخلّي آرت وورك تطبيق أصليّ وتضيفها؟». وصفةُ `TitleArtSheet` الويب:
 * تبويبان (ملصقات · خلفيّات)، شبكةُ صورٍ من TMDB بلغة القارئ، المختارُ مؤطَّر، «الافتراضيّ» يمسح.
 * الحفظُ فوريٌّ عند الضغط (كالويب) ويُبطل صفحةَ العمل والمكتبةَ فتُرى الصورةُ الجديدة فوراً.
 * **بلس شرطُها** — الخادمُ يقرّر (`plus` في الردّ)؛ من ليس بلس يرى الصورَ ومعها بابُ بلس.
 *
 * 🔴 D-1498 (٢١ أكتوبر، بلاغُ أحمد بتسجيل: «ما تظهر لا الخلفية ولا البوستر اللي انا اخترته») —
 * `current` كان صورةَ TMDB المعروضة لا اختيارَ القارئ: فالعلامةُ تقع على الافتراضيّ، واختيارُ خلفيّةٍ يحفظ
 * ملصقَ TMDB «اختياراً» فيمحو ملصقَه المختار، والعكس. **الآن `current` = `me.art` من الخادم** (null = افتراضيّ)،
 * والتحديثُ متفائلٌ على `me.art` نفسِه ويُرَدّ عند الفشل — لا على `poster_path` الذي يبقى صورةَ TMDB.
 */
const NONE_ART: TitleArtChoice = { poster: null, backdrop: null };

/**
 * 🆕 T894 → T895 — **صورةٌ من مكتبة الهاتف غلافاً** — مشتركٌ بين صفحة العمل وملفّي (ضغطةٌ طويلةٌ على ملصق، أحمد ٩ ديسمبر): المنتقي
 * والقصُّ والرفعُ والحفظ في مكانٍ واحد. الورقةُ تُغلق قبله (`close`) — فوق ورقةٍ (`Modal`) يرفض الآيفون طبقةً ثانيةً بصمت
 * (عائلة D-1404/D-1455). `cropUi` يُرسم في الشاشة المنادية.
 */
export function useArtUpload(onToast: (text: string, tone: "info" | "success" | "error") => void, onSaved?: () => void) {
  const { t } = useApp();
  const qc = useQueryClient();
  const { pickCropped, cropUi } = useImageCrop();
  const upload = async (kind: "tv" | "movie", id: number, which: "poster" | "backdrop", cur: TitleArtChoice, close: () => void) => {
    close();
    await new Promise((r) => setTimeout(r, Platform.OS === "ios" ? 450 : 150));
    /* 🆕 T897 — الرفعُ متوقّفٌ مؤقتاً: الرسالةُ بعد إغلاق الورقة (فوقها لا تُرى على الآيفون)، ولا منتقيَ ولا قصّ */
    if (ART_UPLOAD_PAUSED) {
      onToast(t.apiArtUploadPaused, "info");
      return;
    }
    const cropped = await pickCropped(which).catch(() => {
      onToast(t.errUpload.replace(/[:：]\s*$/, ""), "error");
      return null;
    });
    if (!cropped) return;
    onToast(t.artUploading, "info");
    try {
      const form = new FormData();
      form.append("kind", which);
      form.append("mediaType", kind);
      form.append("tmdbId", String(id));
      form.append("file", filePart(cropped, `${which}.jpg`, "image/jpeg"));
      const { url } = await postForm<{ url: string }>("/api/v1/track/title-art/upload", form);
      const next = which === "poster" ? { poster: url, backdrop: cur.backdrop } : { poster: cur.poster, backdrop: url };
      await write<{ ok: true }>("/api/v1/track/title-art", { tmdbId: id, mediaType: kind, posterPath: next.poster, backdropPath: next.backdrop } satisfies TitleArtBody);
      qc.setQueryData<TitlePayload>(qk.title(kind, id), (prev) => (prev ? ({ ...prev, me: { ...prev.me, art: next } } as TitlePayload) : prev));
      void qc.invalidateQueries({ queryKey: qk.title(kind, id) });
      void qc.invalidateQueries({ queryKey: extrasKey(kind, id) });
      void qc.invalidateQueries({ queryKey: qk.tag("me:library") });
      void qc.invalidateQueries({ queryKey: ["title:art", kind, id] });
      onSaved?.();
      haptic.success();
      /* 🆕 T993 — يراها الآن، والناسُ بعد المراجعة (الهجرة ٣٣٥) */
      onToast(t.artSavedReview, "success");
    } catch (e) {
      const key = e instanceof ApiError ? e.error.message_key : "errUpload";
      const msg = (t as unknown as Record<string, unknown>)[key];
      onToast(typeof msg === "string" ? msg : t.apiInternal, "error");
    }
  };
  return { upload, cropUi };
}

export function ArtSheet({ kind, id, current, onPlus, onClose, onUpload, onSaved }: { kind: "tv" | "movie"; id: number; /** 🆕 T895 — غائبٌ حين تُفتح من الملفّ: يُقرأ من ردّ الخيارات (`mine`) */ current?: TitleArtChoice; onPlus: () => void; onClose: () => void; /** 🆕 T894 — صورةٌ من مكتبة الهاتف: الشاشةُ تغلق الورقةَ وتتولّى المنتقي والقصَّ والرفع */ onUpload?: (which: "poster" | "backdrop", cur: TitleArtChoice) => void; /** 🆕 T895 — بعد كلِّ حفظ (الملفُّ يجدّد ملصقاتِه) */ onSaved?: () => void }) {
  const { t, tokens } = useApp();
  const qc = useQueryClient();
  const width = useSheetWidth(); /* T727 — عرضُ الورقة لا النافذة (الورقةُ ٦٤٠ على الآيباد، وعلى الجوال سواء) */
  const [tab, setTab] = useState<"poster" | "backdrop">("poster");
  const q = useQuery({
    queryKey: ["title:art", kind, id] as const,
    queryFn: async () => (await api<TitleArtOptionsPayload>(`/api/v1/title/${kind}/${id}/art`)).data,
    staleTime: 10 * 60_000,
  });
  /* 🆕 T895 — الاختيارُ المعروض: ما حُفظ في هذه الورقة، ثمّ ما مرّرته صفحةُ العمل، ثمّ ما قاله الخادم — فالإطارُ يتبع اللمسةَ من الملفّ
     أيضاً حيث لا كاشَ لصفحة العمل */
  const [local, setLocal] = useState<TitleArtChoice | null>(null);
  const cur: TitleArtChoice = local ?? current ?? q.data?.mine ?? NONE_ART;
  const setArt = (art: TitleArtChoice | null) => {
    setLocal(art ?? NONE_ART);
    qc.setQueryData<TitlePayload>(qk.title(kind, id), (prev) => (prev ? ({ ...prev, me: { ...prev.me, art } } as TitlePayload) : prev));
  };
  const save = useMutation({
    mutationFn: (v: TitleArtChoice) => write<{ ok: true }>("/api/v1/track/title-art", { tmdbId: id, mediaType: kind, posterPath: v.poster, backdropPath: v.backdrop } satisfies TitleArtBody),
    /* العلامةُ والبطلُ يتغيّران مع اللمسة لا بعد الرحلة؛ والفشلُ يُرجع ما كان */
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: qk.title(kind, id) });
      const prev = cur.poster || cur.backdrop ? cur : null;
      setArt(v.poster || v.backdrop ? v : null);
      return { prev };
    },
    onError: (_e, _v, ctx) => setArt(ctx?.prev ?? null),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.title(kind, id) });
      void qc.invalidateQueries({ queryKey: extrasKey(kind, id) });
      void qc.invalidateQueries({ queryKey: qk.tag("me:library") });
      void qc.invalidateQueries({ queryKey: ["title:art", kind, id] });
      onSaved?.();
    },
  });
  /* 🆕 T894 — أوّلُ خانةٍ «من صورك» (رفعٌ من مكتبة الهاتف — أحمد ٩ ديسمبر)، وصورتُه المرفوعةُ المختارةُ تُرى بعدها مؤطَّرةً
     (رابطٌ لا مسارُ TMDB فلا تكون بين خيارات TMDB) */
  const UPLOAD = "__upload__";
  const tmdbRows = tab === "poster" ? (q.data?.posters ?? []) : (q.data?.backdrops ?? []);
  const mine = tab === "poster" ? cur.poster : cur.backdrop;
  const rows = [...(onUpload ? [UPLOAD] : []), ...(mine && /^https?:\/\//.test(mine) ? [mine] : []), ...tmdbRows];
  const cols = tab === "poster" ? 3 : 2;
  const gap = 8;
  const cellW = (width - 40 - gap * (cols - 1)) / cols;
  const chosen = tab === "poster" ? cur.poster : cur.backdrop;
  const pick = (path: string | null) => {
    if (q.data && !q.data.plus) {
      onPlus();
      return;
    }
    /* لمسُ المختارِ نفسِه يعيده للافتراضيّ (`artChosen`)؛ والتبويبُ الآخرُ يبقى كما اختاره */
    const next = path !== null && path === chosen ? null : path;
    save.mutate(tab === "poster" ? { poster: next, backdrop: cur.backdrop } : { poster: cur.poster, backdrop: next });
  };
  return (
    <Sheet title={t.artTitle} onClose={onClose}>
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, marginBottom: 12 }}>
        {(["poster", "backdrop"] as const).map((k) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? tokens.accent : "transparent" }}>
              <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted}>{k === "poster" ? t.artPosters : t.artBackdrops}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text size={12} muted style={{ marginBottom: 10 }}>{t.artHint}</Text>
      <FlatList
        data={rows}
        key={tab}
        numColumns={cols}
        keyExtractor={(p) => p}
        columnWrapperStyle={{ gap }}
        contentContainerStyle={{ gap, paddingBottom: 8 }}
        style={{ maxHeight: 420 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          if (item === UPLOAD) {
            return (
              <Pressable
                onPress={() => (q.data && !q.data.plus && !ART_UPLOAD_PAUSED ? onPlus() : onUpload?.(tab, cur))}
                accessibilityRole="button"
                accessibilityLabel={t.artUpload}
                style={{ width: cellW, aspectRatio: tab === "poster" ? 2 / 3 : 16 / 9, borderRadius: radius.poster, borderWidth: 1.5, borderStyle: "dashed", borderColor: tokens.border, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center", gap: 6, padding: 6 }}
              >
                <Icon name="image" size={22} color={tokens.accent} />
                <Text size={12} weight="700" style={{ textAlign: "center" }}>{t.artUpload}</Text>
              </Pressable>
            );
          }
          const on = chosen === item;
          const uri = tab === "poster" ? posterUrl(item, "w342") : backdropUrl(item, "w780");
          return (
            <Pressable onPress={() => pick(item)} accessibilityLabel={on ? t.artChosen : t.artChoose} style={{ width: cellW, aspectRatio: tab === "poster" ? 2 / 3 : 16 / 9, borderRadius: radius.poster, overflow: "hidden", borderWidth: 2, borderColor: on ? tokens.accent : "transparent", backgroundColor: tokens.surface2 }}>
              <Image source={{ uri: uri ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={120} />
              {on ? (
                <View style={{ position: "absolute", top: 6, end: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="check-line" size={13} color={tokens.onAccent} />
                </View>
              ) : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text muted style={{ textAlign: "center", paddingVertical: 32 }}>{q.isLoading ? "…" : t.artEmpty}</Text>}
      />
      <Button label={t.artUseDefault} variant="ghost" busy={save.isPending} onPress={() => pick(null)} style={{ marginTop: 8 }} />
    </Sheet>
  );
}

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from "react-native-svg";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Text, TextInput } from "../ui";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { GifPanel, PickBadge } from "../messages/PanelModes";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { useSheetWidth } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { REVIEW_IMAGES_MAX, reviewImageKey, type ReviewImage } from "@/core/reviewImages";
import { reviewImageUrl } from "@/core/reviewImageUrl";
import { num } from "@/core/i18n";
import type { ArtPayload } from "../contracts";

/**
 * ====== 🆕 T784 — صورُ الرأي في التطبيق (أحمد ٥ ديسمبر: «١ أ» صورُ العمل والحلقات · «٢ ب» حتى أربع · و GIF · «١ أ» تتبدّل وحدها) ======
 *
 * ثلاثُ قطع، ولا عائلةَ جديدة: المصغّراتُ فوق صفِّ «فيه حرق · صورة · GIF» في لوحة الرأي (شكلُ كاتب الردود في النقاش حرفاً — تصميمُ «أ»)،
 * ومنتقي صور العمل (الورقةُ نفسُها `Sheet` والمقسّمُ نفسُه للمواسم)، والصورُ المتبدّلةُ في بطاقة الرأي. الـGIF من شبكة لوحة الرسائل نفسِها (`GifPanel` — T788).
 * **لا ملفَّ يُرفع**: مساراتُ TMDB ومعرّفاتُ GIPHY، والعنوانُ يُبنى من قالبه (`reviewImageUrl`، D-362).
 */

/** المصغّراتُ المختارة بزرِّ حذف — تُرسم فوق صفِّ الأدوات */
export function ReviewImageThumbs({ items, onRemove }: { items: ReviewImage[]; onRemove: (im: ReviewImage) => void }) {
  const { t, tokens } = useApp();
  if (!items.length) return null;
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {items.map((im) => {
        const uri = reviewImageUrl(im, "small", "webp");
        return (
          <View key={reviewImageKey(im)} style={{ flex: 1, maxWidth: "25%", aspectRatio: 16 / 9, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
            {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" autoplay /> : null}
            {im.k === "gif" ? <GifTag style={{ bottom: 4, end: 4 }} /> : null}
            <Pressable
              onPress={() => onRemove(im)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t.reviewImagesRemove}
              style={{ position: "absolute", top: 4, end: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={11} color="#fff" />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/**
 * 🆕 T788 — **لوحةُ الصور مكانَ لوحة المفاتيح** (أحمد: «معاينة الصور و الgif سيئة اعملها مثل الي الرسايل تكون الصور داخل الكيبورد» · «٣ أ»):
 * تبويبان «صور العمل · GIF» وشبكةٌ بثلاثة أعمدة بارتفاع لوحة المفاتيح، داخل لوحة الرأي نفسِها لا ورقةٌ فوقها. اللمسةُ تضيف أو تزيل
 * فوراً (كلوحة الرسائل) والرقمُ ترتيبُها. ومراجعةُ الحلقة ترى **صورَ تلك الحلقة وحدها** (أحمد: «فقط يظهر لي صور من تلك الحلقة»).
 */
export function ReviewImagePanel({
  kind,
  id,
  seasons,
  episode,
  value,
  onChange,
  tab,
  onTab,
}: {
  kind: "tv" | "movie";
  id: number;
  /** المواسمُ المبثوثة (بلا الخاصّات) — فارغةٌ للفيلم ولمراجعة الحلقة */
  seasons: number[];
  /** مراجعةُ حلقة: صورُها وحدها */
  episode?: { s: number; e: number };
  value: ReviewImage[];
  onChange: (next: ReviewImage[]) => void;
  tab: "art" | "gif";
  onTab: (t: "art" | "gif") => void;
}) {
  const { t, tokens, locale } = useApp();
  const width = useSheetWidth();
  const { height: winH } = useWindowDimensions();
  /* ارتفاعُ لوحة المفاتيح تقريباً، ويصغر في الشاشات القصيرة فلا يدفع حقلَ الكتابة تحت حافّة الورقة (مراجعةُ T788) */
  const panelH = Math.max(200, Math.min(PANEL_H, Math.round(winH * 0.34)));
  const [season, setSeason] = useState<number | null>(seasons.length ? seasons[seasons.length - 1] : null);
  const [q, setQ] = useState("");
  const art = useQuery({
    queryKey: ["art", kind, id, episode?.s ?? null, episode?.e ?? null] as const,
    queryFn: async () => (await api<ArtPayload>(`/api/v1/art/${kind}/${id}${episode ? `?s=${episode.s}&e=${episode.e}` : ""}`)).data,
    staleTime: 10 * 60_000,
    enabled: tab === "art",
  });
  /* 🆕 T790 — لقطاتٌ من داخل كلِّ حلقةٍ في الموسم المختار (`?s=`)، لا صورتُها الرسميّة وحدَها */
  const eps = useQuery({
    queryKey: ["art", "tv", id, "season", season] as const,
    queryFn: async () => (await api<ArtPayload>(`/api/v1/art/${kind}/${id}?s=${season}`)).data,
    staleTime: 10 * 60_000,
    enabled: tab === "art" && kind === "tv" && !episode && season != null,
  });
  /* 🆕 T833 (أحمد ٨ ديسمبر بتسجيل جوّال مشاعل: «الصور فيها خلل… خليها عند الكل تظهر صورتين بالصف الواحد بدل ثلاثه بحيث تكون اكبر
     و اوضح») — **العرضُ يُقاس من الشبكة نفسِها لا من الشاشة**: كان المربّعُ يُحسب من عرض الشاشة ناقصَ حشوةٍ مفترضة بلا أيّ فسحة، فحيث
     ضاقت الورقةُ قليلاً لم يتّسع الصفُّ للثالثة فنزلت وبقيت فجوةٌ في طرفه. واثنتان في الصفّ أكبرُ وأوضح */
  const [gridW, setGridW] = useState(0);
  const cols = 2;
  const cell = Math.floor(((gridW || width - 32) - GRID_GAP * (cols - 1)) / cols) - 1;
  const order = (im: ReviewImage) => value.findIndex((x) => reviewImageKey(x) === reviewImageKey(im));
  const toggle = (im: ReviewImage) => {
    const n = order(im);
    if (n >= 0) return onChange(value.filter((x) => reviewImageKey(x) !== reviewImageKey(im)));
    if (value.length >= REVIEW_IMAGES_MAX) return;
    haptic.pick();
    onChange([...value, im]);
  };
  const tile = (im: ReviewImage, uri: string | null, label?: string, ratio = 16 / 9, a11y?: string) => {
    const n = order(im);
    return (
      <Pressable
        key={reviewImageKey(im)}
        onPress={() => toggle(im)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: n >= 0 }}
        accessibilityLabel={a11y ?? label ?? (im.k === "gif" ? "GIF" : t.reviewImagesTitleSec)}
        style={{ width: cell, aspectRatio: ratio, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: n >= 0 ? 3 : 0, borderColor: tokens.accent }}
      >
        {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" autoplay /> : null}
        {label ? (
          <View style={{ position: "absolute", start: 0, end: 0, bottom: 0, paddingHorizontal: 6, paddingTop: 8, paddingBottom: 3, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Text size={10.5} weight="700" color="#fff" numberOfLines={1}>{label}</Text>
          </View>
        ) : null}
        <PickBadge n={n} />
      </Pressable>
    );
  };
  const grid = (children: React.ReactNode) => (
    <View onLayout={(e) => setGridW(Math.floor(e.nativeEvent.layout.width))} style={{ alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP }}>
      {children}
    </View>
  );
  const skeleton = <View style={{ height: cell * (9 / 16), borderRadius: radius.md, backgroundColor: tokens.surface2 }} />;
  const backdrops = art.data?.backdrops ?? [];
  const stills = (eps.data?.episodes ?? []).flatMap((e) => e.stills.map((p, k) => ({ p, episode: e.episode, k: k + 1, of: e.stills.length })));
  /* مسلسلٌ بلا مشاهدَ صافيةٍ تكفيه لقطاتُ حلقاته تحته — «لا صور» فوقها تناقضٌ (مراجعةُ T790) */
  const showEpisodes = kind === "tv" && !episode && seasons.length > 0;
  return (
    <View style={{ height: panelH, borderTopWidth: 1, borderTopColor: tokens.divider, marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 4 }}>
      <Segmented items={[{ id: "art", label: episode ? t.reviewImagesTabEp : t.reviewImagesTabArt }, { id: "gif", label: "GIF" }]} value={tab} onChange={(v) => onTab(v as "art" | "gif")} />
      {tab === "gif" ? (
        <TextInput
          maxFontSizeMultiplier={SYSTEM_FONT_CAP}
          value={q}
          onChangeText={(v) => setQ(v.slice(0, 60))}
          placeholder={t.gifSearch}
          placeholderTextColor={tokens.muted}
          accessibilityLabel={t.gifSearch}
          autoCorrect={false}
          returnKeyType="search"
          style={{ marginTop: 8, minHeight: 40, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, fontSize: 15, color: tokens.fg, textAlign: "left" }}
        />
      ) : null}
      {tab === "gif" ? (
        /* شبكةُ الـGIF هي شبكةُ لوحة الرسائل نفسُها (أحمد ٦ ديسمبر «١ ب»: قطعةٌ واحدة) — بالتحميلِ المتتابع ونسبةِ GIPHY،
           وتُركَّب مع تبويبها وحدَه فلا نداءَ لـGIPHY ما دامت صورُ العمل معروضة. حافّتاها السالبتان لأنّها تقيس العرضَ كاملاً */
        <View style={{ flex: 1, marginTop: 6, marginHorizontal: -16 }}>
          <GifPanel term={q} compact={false} width={width} onPick={(gid) => toggle({ k: "gif", id: gid })} order={(gid) => order({ k: "gif", id: gid })} />
        </View>
      ) : (
        <ScrollView nestedScrollEnabled style={{ flex: 1, marginTop: 8 }} contentContainerStyle={{ gap: 10, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
          {art.isLoading ? skeleton : backdrops.length ? grid(backdrops.map((p) => tile({ k: "tmdb", p }, reviewImageUrl({ k: "tmdb", p }, "small")))) : showEpisodes ? null : <Text size={13} muted>{t.reviewImagesEmpty}</Text>}
          {showEpisodes ? (
            <>
              <Text size={12.5} weight="700" muted>{t.reviewImagesEpisodes}</Text>
              {seasons.length > 1 ? (
                <Segmented scroll items={seasons.map((s) => ({ id: String(s), label: t.seasonLabel(s) }))} value={String(season)} onChange={(v) => setSeason(Number(v))} />
              ) : null}
              {eps.isLoading ? skeleton : stills.length ? grid(stills.map((x) => tile({ k: "tmdb", p: x.p }, reviewImageUrl({ k: "tmdb", p: x.p }, "small"), t.episodeNum(x.episode), 16 / 9, `${t.episodeNum(x.episode)} · ${num(x.k, locale)}/${num(x.of, locale)}`))) : <Text size={13} muted>{t.reviewImagesSeasonEmpty}</Text>}
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

/** وسمُ «GIF» فوق الصورة — واحدٌ للمصغّرات والغلاف (T790)؛ `style` موضعُه وحده */
function GifTag({ style }: { style: { top?: number; bottom?: number; start?: number; end?: number } }) {
  return (
    <View pointerEvents="none" style={[{ position: "absolute", backgroundColor: "rgba(0,0,0,0.72)", borderRadius: 5, paddingHorizontal: 5 }, style]}>
      <Text size={9.5} weight="700" color="#fff">GIF</Text>
    </View>
  );
}

/** المسافةُ بين مربّعات منتقي الصور */
const GRID_GAP = 8;

/** أقصى ارتفاعٍ للوحة — قرابةَ لوحة المفاتيح التي تحلّ محلّها */
export const PANEL_H = 300;

/**
 * صورُ الرأي في بطاقته: صورةٌ ١٦:٩ تتبدّل كلَّ ثلاث ثوانٍ (أحمد «١ أ» — «تتكرر»)، وتبدأ دائماً من الأولى، وتقف حين يطلب الجهازُ
 * حركةً أقلّ أو يذهب التطبيقُ للخلفيّة (مراجعةُ المصمّم: بطاقاتٌ كثيرةٌ تتحرّك معاً تشتّت). اللمسةُ تنقل للتالية. والحرقُ يحجبها مع النصّ.
 */
export function ReviewImageCarousel({
  images,
  hidden,
  overlay,
  onOpen,
  label,
  joined = false,
}: {
  images: ReviewImage[];
  hidden?: boolean;
  /** 🆕 T790 (أحمد ٦ ديسمبر «١ أ»: «الصورة غلاف البطاقة والعنوان فوقها») — ما يُكتب فوق أسفل الصورة بتدرّجٍ داكن (عنوانُ مراجعة الحلقة
   *  في نشاط المجتمع). النقاطُ تنتقل إلى الزاوية فلا تقع تحته */
  overlay?: React.ReactNode;
  /** لمسةُ الغلاف تفتح (صفحةَ الحلقة) بدل نقل الصورة — والصورُ تتبدّل وحدَها */
  onOpen?: () => void;
  /** وصفُ الغلاف لقارئ الشاشة (العنوانُ والحلقةُ والتقييم) — ثابتٌ لا يتبدّل مع الصور */
  label?: string;
  /** 🆕 T945 — الغلافُ أعلى بطاقةٍ يلتصق بها شريطُ العمل تحته (مراجعةٌ فيها GIF): بلا هامشٍ ولا زوايا — الحاويةُ تملكها */
  joined?: boolean;
}) {
  const { tokens } = useApp();
  /* معرّفُ التدرّج فريدٌ لكلِّ غلاف — بطاقاتُ الخطّ كثيرةٌ في شاشةٍ واحدة (كـ`WorkBanner`) */
  const shadeId = `rv-cover-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [i, setI] = useState(0);
  const [still, setStill] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (live) setStill(!!v);
    });
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const n = images.length;
  useEffect(() => {
    if (n < 2 || still || !active || hidden) return;
    const timer = setInterval(() => setI((x) => (x + 1) % n), 3000);
    return () => clearInterval(timer);
  }, [n, still, active, hidden]);
  /* 🆕 T945 (أحمد ١٢ ديسمبر «٧٠ ب»: الـGIF لا يظهر في «لك» أبداً ويظهر في صفحة المراجعة) — ثلاثةُ حُرّاس:
     1. **صيغةٌ بديلة**: `webp` لم يُحمَّل (بعضُ ملفّات Giphy بلا نسخة webp) ⇒ `.gif` نفسُه، كما يفعل `GifImage` في الرسائل.
     2. **إعادةُ تركيب الـGIF وحدَه عند كلِّ تركيزٍ للشاشة** (`focusTick`): قائمةُ «لك» تفصل البطاقاتِ عن النافذة
        (`removeClippedSubviews`)، والصورةُ المتحرّكةُ التي فُصلت لا تعود وحدها. الصورُ الثابتةُ لا يتغيّر مفتاحُها (لا وميض).
     ⚠️ والسببُ الأرجحُ (مراجعةُ الوكيل): تعليقٌ كان نصّاً عارياً داخل طبقة العنوان فوق الغلاف — صُحّح تحت، ومراجعةُ الـGIF لم تعد
        تمرّ بتلك الطبقة أصلاً. إن بقي الـGIF فارغاً في «لك» فالخطوةُ التالية `removeClippedSubviews` في `CommunityScreen`.
     3. **تشغيلٌ صريح** (`startAnimating`) عند التحميل وعند العودة من الخلفيّة. */
  const [asGif, setAsGif] = useState<ReadonlySet<string>>(() => new Set());
  const [focusTick, setFocusTick] = useState(0);
  const imgRef = useRef<Image>(null);
  useFocusEffect(
    useCallback(() => {
      setFocusTick((x) => x + 1);
    }, []),
  );
  useEffect(() => {
    if (active) void imgRef.current?.startAnimating().catch(() => {});
  }, [active]);
  const uris = useMemo(() => images.map((im) => reviewImageUrl(im, "full", im.k === "gif" && asGif.has(im.id) ? "gif" : "webp")), [images, asGif]);
  if (!n || hidden) return null;
  const cur = uris[i % n];
  const curIm = images[i % n];
  return (
    <Pressable
      onPress={() => (onOpen ? onOpen() : n > 1 && setI((x) => (x + 1) % n))}
      accessibilityRole={onOpen ? "link" : undefined}
      accessibilityLabel={label}
      accessible={onOpen ? true : undefined}
      style={{ marginTop: joined ? 0 : overlay ? 12 : 10, borderRadius: joined ? 0 : overlay ? radius.card : radius.md, overflow: "hidden", aspectRatio: 16 / 9, backgroundColor: tokens.surface2 }}
    >
      {cur ? (
        <Image
          key={curIm?.k === "gif" ? `${cur}#${focusTick}` : cur}
          ref={imgRef}
          source={{ uri: cur }}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={250}
          autoplay
          onLoad={() => void imgRef.current?.startAnimating().catch(() => {})}
          onError={() => {
            if (curIm?.k === "gif" && !asGif.has(curIm.id)) setAsGif((prev) => new Set(prev).add(curIm.id));
          }}
        />
      ) : null}
      {images[i % n]?.k === "gif" ? <GifTag style={{ top: 8, start: 8 }} /> : null}
      {overlay ? (
        <>
          {/* التدرّجُ أسودُ في الثيمين: الكلامُ فوقه أبيضُ دائماً، والصورةُ تحته لا لونَ ثابتاً لها */}
          <Svg pointerEvents="none" width="100%" height="78%" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <SvgGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
                {/* وقفةٌ وسطى: سطرا العنوان يقعان على ظلٍّ كافٍ في الشاشات الضيّقة أيضاً (مراجعةُ T790) */}
                <Stop offset="0" stopColor="#000" stopOpacity={0} />
                <Stop offset="0.45" stopColor="#000" stopOpacity={0.55} />
                <Stop offset="1" stopColor="#000" stopOpacity={0.92} />
              </SvgGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${shadeId})`} />
          </Svg>
          {/* 🆕 T833 — `box-none` لا `none`: الطبقةُ نفسُها لا تأخذ اللمسة (تمرّ إلى الغلاف)، وما فيها من بابٍ صريح (اسمُ العمل) يأخذها.
              ↪️ T945: كان التعليقُ نصّاً عارياً بين الوسوم، صار داخل {} */}
          <View pointerEvents="box-none" style={{ position: "absolute", start: 14, end: n > 1 ? 14 + 16 + 10 * (n - 1) + 12 : 14, bottom: 12 }}>{overlay}</View>
        </>
      ) : null}
      {n > 1 ? (
        <View style={overlay ? { position: "absolute", bottom: 16, end: 14, flexDirection: "row", gap: 5 } : { position: "absolute", bottom: 8, start: 0, end: 0, flexDirection: "row", justifyContent: "center", gap: 5 }}>
          {images.map((im, k) => (
            <View key={reviewImageKey(im)} style={{ width: k === i % n ? 16 : 5, height: 5, borderRadius: 3, backgroundColor: k === i % n ? tokens.accent : "rgba(255,255,255,0.6)" }} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

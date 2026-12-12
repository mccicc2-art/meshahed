import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, I18nManager, Modal, Pressable, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, downloadTo } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { Segmented } from "../library/ToolsSheet";
import { statusBarStyleOf } from "../theme";

/**
 * ====== 🆕 T976 — شاشةُ معاينة المشاركة الواحدة (أحمد ١٢ ديسمبر: «معاينة المشاركة أ» ثمّ «نعم نفذ» — التصميم share2) ======
 *
 * أحمد: «ابغا خيار مشاركة رابط او تنزيل صوره في مكان واحد يعمل المعاينة ثم يقرر وش يبغا»، و«طريقة المعاينة هذي تطبق في الكل —
 * اي موقع فيه مشاركة لازم يكون فيه معاينة، واي موقع فيه اكثر من خيار مشاركة يكون زر واحد ويفتح المعاينة».
 * - **لمسُ «مشاركة» يفتحها مباشرةً** بلا قائمةٍ قبلها. البطاقةُ في الوسط هي ما سيُشارَك، وجاراتُها تطلّ من الطرفين؛ تُسحب بينها
 *   (التالي في جهة القراءة — يسارَ العربيّة)، وتحتها النقاطُ واسمُ المقاس.
 * - **«المحتوى»** اختياريّ (مثلاً «المراجعة كاملة · التقييم فقط»، أو «تقييمي · تقييم IMDb»): مقسّمٌ فوق البطاقات.
 * - **ثلاثةُ أفعال**: «شارك الصورة» (ورقةُ الجهاز بالصورة الظاهرة) · «احفظ الصورة» (في الصور، بإذن الحفظ وحدَه) · «شارك الرابط».
 * - **الصورُ تُرسم على الخادم حين تُطلب**: الظاهرةُ وجارتاها فقط، وتُحفظ ما دامت الشاشةُ مفتوحة — لا تُرسم ثانيةً بالرجوع إليها.
 * ⚖️ عائلتا التحكّم وحدهما (`Segmented` · `Button`) — لا شكلٌ ثالث (القاعدة ٣).
 */
/** `ratio` العرضُ على الطول حين يُعرف مسبقاً؛ وبدونه يُقاس من الصورة حين تصل (صورُ التقرير والسجلّ طولُها بطول محتواها) */
/** `variantless`: صورةٌ لا يغيّرها اختيارُ المحتوى (بطاقةُ الرابط) — لا يُعاد تنزيلُها ولا يظهر شريطُ الاختيار فوقها (المراجع) */
export type ShareFormat = { id: string; label: string; ratio?: number; variantless?: boolean };
export const SHARE_FORMATS = (en: boolean): ShareFormat[] => [
  { id: "post45", label: en ? "Post · 4:5" : "منشور · 4:5", ratio: 4 / 5 },
  { id: "story", label: en ? "Story · 9:16" : "قصة · 9:16", ratio: 9 / 16 },
  { id: "square", label: en ? "Square · 1:1" : "مربّع · 1:1", ratio: 1 },
  { id: "wide", label: en ? "Wide" : "عريض", ratio: 1200 / 630 },
];

/**
 * 🆕 T986 (أحمد ١٢ ديسمبر بلقطة: «في بعضها حاول مجدداً») — **بطاقةُ الرابط تُطلب من `/s/og/…` لا `/api/og/…`**: الثاني خلف تحدّي
 * البوتات في Vercel (صفحةُ «Security Checkpoint» بـ429 حين يشتدّ)، وتنزيلُ التطبيق لا يحلّ تحدّياً فيفشل؛ و`/s/` مفتوحٌ للجالبين
 * (بابُ المشاركة القصير نفسُه) ويحيل إلى الراسم نفسِه. رمزُ الدعوة بحروفٍ كبيرة كما يقبله ذلك الباب
 */
function edgePath(p: string): string {
  if (!p.startsWith("/api/og/")) return p;
  const [path, query] = p.split("?");
  const [kind, id] = path.slice("/api/og/".length).split("/");
  const q = query ? `?${query}` : "";
  if (kind === "root") return `/s/og/root${q}`;
  return `/s/og/${kind}/${kind === "invite" ? (id ?? "").toUpperCase() : id}${q}`;
}

export function SharePreview({
  title,
  formats,
  variants,
  imagePath,
  onLink,
  dialogTitle,
  errorText,
  onClose,
}: {
  title: string;
  formats: ShareFormat[];
  /** محتوىً يُختار (اثنان فأكثر) — يغيب حين لا اختيار */
  variants?: { id: string; label: string }[];
  /** مسارُ الصورة على الخادم (`/api/v1/…` أو `/api/og/…`) لكلِّ مقاسٍ ومحتوى */
  imagePath: (format: string, variant: string | null) => string;
  /** «شارك الرابط» — يغيب الزرُّ حين لا رابط */
  /** يُرجع وعدَ ورقة المشاركة كي لا تطلب ضغطتان سريعتان ورقتين (المراجع) */
  onLink?: (variant: string | null) => void | Promise<unknown>;
  dialogTitle: string;
  /** سببٌ يُكتب مكانَ «أعد المحاولة» لحالةٍ يعرفها المستدعي (مثلاً `409`: لا أرقامَ IMDb لحلقات هذا المسلسل) */
  errorText?: (status: number, format: string, variant: string | null) => string | null;
  onClose: () => void;
}) {
  const { tokens, locale, t, themeId } = useApp();
  const en = locale === "en";
  const insets = useSafeAreaInsets();
  const { width: sw, height: sh } = useWindowDimensions();
  const [variant, setVariant] = useState<string | null>(variants?.[0]?.id ?? null);
  const [index, setIndex] = useState(0);
  const [files, setFiles] = useState<Record<string, string | "err">>({});
  /** حالةُ الخطأ لكلِّ صورةٍ فشلت — `errorText` يحوّلها جملة */
  const [errs, setErrs] = useState<Record<string, number>>({});
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<"share" | "save" | "link" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const asked = useRef(new Set<string>());
  /* المستدعي يبني `imagePath` في كلِّ رسمة: في مرجعٍ كي لا يعيد كلُّ تحديثٍ للسياق طلبَ صورةٍ فشلت (المراجع) */
  const pathRef = useRef(imagePath);
  pathRef.current = imagePath;
  const alive = useRef(true);
  /* 🆕 (المراجع) — **الكنسُ عند الفتح لا عند الإغلاق**: واتساب وإنستغرام قد يقرآن الصورةَ بعد أن تعود ورقةُ المشاركة، وأندرويد يمسح
     الملفَّ المفتوح بلا خطأ. ما بقي من مشاركةٍ سابقةٍ يُمسح هنا، وما يكتمل تنزيلُه بعد الإغلاق يُمسح في مكانه */
  useEffect(() => {
    try {
      for (const f of Paths.cache.list()) if (f instanceof File && /^loopz-(share|report|history|match)-/.test(f.name)) f.delete();
    } catch {
      /* الكاشُ لا يُقرأ — لا يمنع المعاينة */
    }
    return () => {
      alive.current = false;
    };
  }, []);

  /* الصيغةُ التي لا يغيّرها المحتوى مفتاحُها بلا محتوى: التبديلُ لا يعيد تنزيلَها */
  const vless = useRef(new Set<string>());
  vless.current = new Set(formats.filter((f) => f.variantless).map((f) => f.id));
  const key = (f: string, v: string | null) => `${f}|${vless.current.has(f) ? "" : (v ?? "")}`;
  const load = useCallback(
    (f: string, v: string | null) => {
      const k = key(f, v);
      if (asked.current.has(k)) return;
      asked.current.add(k);
      const file = new File(Paths.cache, `loopz-share-${Date.now()}-${asked.current.size}.png`);
      setFiles((m) => {
        const n = { ...m };
        delete n[k];
        return n;
      });
      downloadTo(edgePath(pathRef.current(f, v)), file)
        .then((d) => {
          if (alive.current) return setFiles((m) => ({ ...m, [k]: d.uri }));
          try {
            d.delete();
          } catch {
            /* يمسحه كنسُ الفتح التالي */
          }
        })
        .catch((e: unknown) => {
          /* لا يُمحى من `asked`: فشلٌ لا يُعاد طلبُه وحدَه مع كلّ رسمةٍ للمستدعي (حصّةُ OMDb) — زرُّ الإعادة وحدَه يعيده (المراجع) */
          if (!alive.current) return;
          setFiles((m) => ({ ...m, [k]: "err" }));
          setErrs((m) => ({ ...m, [k]: e instanceof ApiError ? e.status : 0 }));
        });
    },
    [],
  );
  /* الظاهرةُ أوّلاً ثمّ جارتاها — ما بعدها يُطلب حين يقترب */
  /* التبعيةُ أسماءُ الصيغ لا المصفوفة: المستدعي يبنيها من جديد في كلّ رسمة (المراجع) */
  const ids = formats.map((f) => f.id).join("|");
  useEffect(() => {
    for (const i of [index, index + 1, index - 1]) if (formats[i]) load(formats[i].id, variant);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, variant, ids, load]);
  const retry = (f: string, v: string | null) => {
    asked.current.delete(key(f, v));
    load(f, v);
  };

  const cur = formats[index];
  const curFile = cur ? files[key(cur.id, variant)] : undefined;
  const ready = typeof curFile === "string" && curFile !== "err";

  const shareImage = async () => {
    if (!ready || busy) return;
    setBusy("share");
    try {
      const Sharing = await import("expo-sharing");
      if (!(await Sharing.isAvailableAsync())) throw new Error("sharing unavailable");
      await Sharing.shareAsync(curFile as string, { mimeType: "image/png", UTI: "public.png", dialogTitle });
    } catch {
      setNote(t.shareFailed);
    } finally {
      setBusy(null);
    }
  };
  /* وصفةُ عارض الصور (`PhotoViewer` · `StatsStory`): إذنُ «الحفظ فقط» ثمّ `Asset.create` */
  const saveImage = async () => {
    if (!ready || busy) return;
    setBusy("save");
    haptic.pick();
    try {
      const Media = await import("expo-media-library");
      const perm = await Media.requestPermissionsAsync(true);
      if (!perm.granted) {
        setNote(t.msgSaveDenied);
        return;
      }
      await Media.Asset.create(curFile as string);
      haptic.success();
      setNote(en ? "Saved to Photos" : "حُفظت في الصور");
    } catch {
      setNote(t.apiInternal);
    } finally {
      setBusy(null);
    }
  };
  const shareLink = async () => {
    if (!onLink || busy) return;
    setBusy("link");
    try {
      await onLink(variant);
    } catch {
      /* المعاينةُ ملءُ الشاشة فتغطّي إشعارَ الشاشة تحتها — الخطأُ يُكتب هنا (المراجع) */
      setNote(t.shareLinkFailed);
    } finally {
      setBusy(null);
    }
  };
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 2200);
    return () => clearTimeout(id);
  }, [note]);

  /* البطاقةُ تملأ ما بين الرأس والأزرار — أعرضُها ٧٤٪ من الشاشة وأطولُها ما بقي */
  const top = insets.top + 56 + (variants && variants.length > 1 ? 52 : 0);
  /* صفّا الأزرار يُرسمان دائماً («احفظ» ثمّ «شارك الصورة») — والرابطُ يجاور «احفظ» في الصفّ الأوّل (المراجع) */
  const bottom = insets.bottom + 150 + 40;
  const boxH = Math.max(220, sh - top - bottom - 40);
  const boxW = Math.min(sw * 0.74, 520);
  const step = boxW + 16;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: tokens.bg }}>
        {/* شريطُ الحالة بلون الثيم — الفاتحُ كان يكتب الساعةَ بيضاءَ على أبيض (المراجع) */}
        <StatusBar style={statusBarStyleOf(themeId)} />
        <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, height: insets.top + 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.closeLabel} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={22} color={tokens.fg} />
          </Pressable>
          <Text size={17} weight="800" numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>{title}</Text>
          <View style={{ width: 44 }} />
        </View>
        {variants && variants.length > 1 ? (
          /* فوق صورةٍ لا يغيّرها المحتوى يُعطَّل الشريطُ في مكانه (لا يختفي فيقفز ما تحته — الخانةُ ثابتة) */
          <View
            pointerEvents={formats[index]?.variantless ? "none" : "auto"}
            accessibilityElementsHidden={!!formats[index]?.variantless}
            importantForAccessibility={formats[index]?.variantless ? "no-hide-descendants" : "auto"}
            style={{ paddingHorizontal: 16, height: 52, justifyContent: "center", opacity: formats[index]?.variantless ? 0.35 : 1 }}
          >
            <Segmented items={variants} value={variant ?? ""} onChange={(id) => { haptic.pick(); setVariant(id); }} />
          </View>
        ) : null}

        <Carousel count={formats.length} index={index} onIndex={setIndex} step={step} height={boxH + 20}>
          {(i, pos) => {
            const f = formats[i];
            const k = key(f.id, variant);
            const u = files[k];
            const reason = u === "err" ? (errorText?.(errs[k] ?? 0, f.id, variant) ?? null) : null;
            const ratio = measured[k] ?? f.ratio ?? 4 / 5;
            const w = Math.min(boxW, boxH * ratio);
            const h = w / ratio;
            return (
              <Card key={f.id} i={i} pos={pos} step={step} current={i === index} label={f.label} onPress={() => setIndex(i)}>
                <View style={{ width: w, height: h, borderRadius: 16, overflow: "hidden", backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center" }}>
                  {u && u !== "err" ? (
                    <Image
                      source={{ uri: u }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="contain"
                      transition={150}
                      onLoad={(e) => {
                        const { width, height } = e.source;
                        if (width > 0 && height > 0 && !f.ratio && measured[k] !== width / height) setMeasured((m) => ({ ...m, [k]: width / height }));
                      }}
                    />
                  ) : u === "err" ? (
                    reason ? (
                      /* سببٌ معروف (لا أرقامَ IMDb) لا تنفع معه الإعادة — جملةٌ بلا زرّ (المراجع) */
                      <Text size={13} muted style={{ textAlign: "center", padding: 16 }}>{reason}</Text>
                    ) : (
                      <Pressable onPress={() => retry(f.id, variant)} accessibilityRole="button" accessibilityLabel={t.errorRetry} style={{ alignItems: "center", gap: 8, padding: 16 }}>
                        <Icon name="repeat" size={22} color={tokens.muted} />
                        <Text size={13} muted style={{ textAlign: "center" }}>{t.errorRetry}</Text>
                      </Pressable>
                    )
                  ) : (
                    <ActivityIndicator color={tokens.muted} />
                  )}
                </View>
              </Card>
            );
          }}
        </Carousel>

        <View style={{ alignItems: "center", gap: 6 }}>
          <View style={{ flexDirection: "row", gap: 6, opacity: formats.length > 1 ? 1 : 0 }}>
            {formats.map((f, i) => (
              <View key={f.id} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? tokens.accent : tokens.border }} />
            ))}
          </View>
          {/* صيغةٌ واحدة: اسمُها هو العنوانُ فوقها غالباً — السطرُ يبقى في مكانه فارغاً (الخانةُ ثابتة) */}
          <Text size={13} weight="700" muted>{formats.length > 1 ? (cur?.label ?? "") : " "}</Text>
        </View>

        <View style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 20, gap: 10 }}>
          {note ? <Text size={13} weight="700" style={{ textAlign: "center", marginBottom: 2 }}>{note}</Text> : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {onLink ? (
              <View style={{ flex: 1 }}>
                <Button label={en ? "Share link" : "شارك الرابط"} variant="ghost" busy={busy === "link"} onPress={() => void shareLink()} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Button label={en ? "Save image" : "احفظ الصورة"} variant="ghost" busy={busy === "save"} disabled={!ready} onPress={() => void saveImage()} />
            </View>
          </View>
          <Button label={en ? "Share image" : "شارك الصورة"} busy={busy === "share"} disabled={!ready} onPress={() => void shareImage()} />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * البطاقاتُ متراكبةٌ في مكانٍ واحدٍ وتُزاح بقيمةٍ واحدة (`pos`) على خيط الواجهة — لا `ScrollView` أفقيّ: صفُّ الآيفون بالعربيّ يُقلب
 * ويبدأ من آخره (`ReadingRow`)، وهنا التالي في جهة القراءة صراحةً (`dir`). السحبُ يغيّر `pos`، والإفلاتُ يستقرّ على أقرب بطاقة.
 */
function Carousel({ count, index, onIndex, step, height, children }: { count: number; index: number; onIndex: (i: number) => void; step: number; height: number; children: (i: number, pos: SharedValue<number>) => React.ReactNode }) {
  const pos = useSharedValue(index);
  const start = useSharedValue(index);
  const dir = I18nManager.isRTL ? -1 : 1;
  useEffect(() => {
    pos.value = withSpring(index, { damping: 22, stiffness: 220 });
  }, [index, pos]);
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onBegin(() => {
      start.value = pos.value;
    })
    .onUpdate((e) => {
      const v = start.value - (dir * e.translationX) / step;
      pos.value = Math.max(-0.35, Math.min(count - 0.65, v));
    })
    .onEnd((e) => {
      const fling = -(dir * e.velocityX) / step / 4;
      const to = Math.max(0, Math.min(count - 1, Math.round(pos.value + Math.max(-0.6, Math.min(0.6, fling)))));
      pos.value = withSpring(to, { damping: 22, stiffness: 220 });
      scheduleOnRN(onIndex, to);
    });
  return (
    <GestureDetector gesture={pan}>
      <View style={{ height, alignItems: "center", justifyContent: "center", marginTop: 8 }}>
        {Array.from({ length: count }, (_, i) => children(i, pos))}
      </View>
    </GestureDetector>
  );
}

function Card({ i, pos, step, current, label, onPress, children }: { i: number; pos: SharedValue<number>; step: number; current: boolean; label: string; onPress: () => void; children: React.ReactNode }) {
  const dir = I18nManager.isRTL ? -1 : 1;
  const st = useAnimatedStyle(() => {
    const d = i - pos.value;
    const a = Math.min(1, Math.abs(d));
    return {
      transform: [{ translateX: d * step * dir }, { scale: 1 - 0.1 * a }],
      opacity: 1 - 0.6 * a,
      zIndex: Math.round(10 - Math.abs(d) * 2),
    };
  });
  return (
    /* قارئُ الشاشة يرى البطاقةَ الظاهرةَ وحدَها باسم مقاسها، وجاراتُها مخفيّةٌ عنه (تُبلغ بالسحب أو بلمسها) */
    <Reanimated.View style={[{ position: "absolute" }, st]} importantForAccessibility={current ? "auto" : "no-hide-descendants"} accessibilityElementsHidden={!current}>
      <Pressable onPress={() => { haptic.pick(); onPress(); }} accessibilityRole="button" accessibilityLabel={label}>
        {children}
      </Pressable>
    </Reanimated.View>
  );
}

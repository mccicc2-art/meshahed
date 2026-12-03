import React, { useCallback, useState } from "react";
import { I18nManager, Image as RNImage, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { Sheet } from "../library/Sheet";
import { posterUrl } from "@/core/media";
import { themeById, themeScheme } from "@/core/themes";
import {
  CHAT_BG_DOODLE_OPACITY,
  CHAT_BG_TITLE_SIZE,
  CHAT_BG_TITLE_VEIL,
  DEFAULT_CHAT_BG,
  sameChatBg,
  type ChatBg,
} from "@/core/chatBg";
import type { ChatBgBody, ChatBgChoice, ChatBgPayload, ChatBgPostersPayload, ChatBgResult } from "../contracts";

/**
 * ====== 🆕 D-1382 — خلفيّةُ المحادثات (التطبيق) ======
 *
 * • `useChatBg` — ما يُرسم تحت الخيط (`shown`)؛ قراءةٌ خفيفةٌ بلا مفضّلات، تُخبَّأ طويلاً لأنّ لا كاتبَ لها
 *   إلّا صاحبُها من هذه الورقة نفسِها (أو من الويب — فتُعاد عند العودة إلى التطبيق).
 * • `ChatBackdrop` — الطبقةُ نفسُها: الرسومُ مكرَّرةً (صورتان: بيضاءُ للداكن وسوداءُ للنهاريّ — بلا `tintColor` على
 *   صورةٍ مكرّرة، فسلوكُه على أندرويد غيرُ مضمون)، أو **ملصقُ العمل** ممطوطاً لمقاس منطقة المحادثة تحت غشاءٍ بلون الثيم (D-1386).
 * • `ChatBgSheet` — المنتقي: Loopz · بلا رسوم · «من مفضّلاتك» بشارة Loopz+. 🆕 D-1384 — **خطوتان**: لمسُ عملٍ يفتح
 *   ملصقاتِه (ملصقُك · بلا كتابة · مع العنوان) ولمسُ ملصقٍ يطبّقه — فما يُختار هو ما يُرى بالضبط. يُطبَّق لحظةَ اللمس ولا
 *   تُغلق الورقة؛ وغيرُ المشترك يرى أعمالَه باهتةً بقفلٍ وزرّاً إلى البلس. **والحارسُ في الخادم.**
 */
export const CHAT_BG_KEY = ["me:chat-bg"] as const;
const CHOICES_KEY = ["me:chat-bg", "choices"] as const;

const DOODLE_LIGHT_STROKES = require("../../assets/chat-doodle.png");
const DOODLE_DARK_STROKES = require("../../assets/chat-doodle-dark.png");

export function useChatBg(): ChatBg {
  const q = useQuery({
    queryKey: CHAT_BG_KEY,
    queryFn: async () => (await api<ChatBgPayload>("/api/v1/me/prefs/chat-bg")).data,
    staleTime: 10 * 60_000,
  });
  return q.data?.shown ?? DEFAULT_CHAT_BG;
}

/**
 * 🆕 D-1385/D-1386 — منطقةُ المحادثة وحدَها: `top` أسفلُ الترويسة و`bottom` ارتفاعُ خانة الكتابة — **فالملصقُ يملؤها بالضبط**
 * ممطوطاً للمقاس (`contentFit="fill"`): كاملاً بلا قصٍّ ولا تكبيرٍ ولا تضبيبٍ ولا فراغ («مطّ للمقاس» بحكم أحمد).
 */
export function ChatBackdrop({ bg, top = 0, bottom = 0 }: { bg: ChatBg; top?: number; bottom?: number }) {
  const { tokens, themeId } = useApp();
  if (bg.k === "plain") return null;
  if (bg.k === "loopz") {
    const light = themeScheme(themeById(themeId)) === "light";
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: CHAT_BG_DOODLE_OPACITY }]}>
        <RNImage source={light ? DOODLE_DARK_STROKES : DOODLE_LIGHT_STROKES} resizeMode="repeat" style={{ width: "100%", height: "100%" }} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top, bottom, overflow: "hidden" }]}>
      <Image source={{ uri: posterUrl(bg.path, CHAT_BG_TITLE_SIZE) ?? undefined }} contentFit="fill" cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tokens.bg, opacity: CHAT_BG_TITLE_VEIL }]} />
    </View>
  );
}

/**
 * 🆕 T720 (أحمد ٢ ديسمبر: «خلفية المحادثة اعملها مثل الصورة»، و«٣أ») — **معاينةُ الخلفيّة بفقاعاتها** لمربّعات «المظهر»: الطبقةُ
 * نفسُها التي في الخيط (الرسومُ بشدّة ورقتها، أو الملصقُ تحت غشاء الثيم) وفوقها ثلاثُ فقاعاتٍ — فيرى المرءُ المحادثةَ لا اسمَ الخيار.
 * `path` غائبٌ في «من مفضّلاتك» قبل أن يُختار ملصق: يُكتب «اختر ملصقاً» مكانه.
 */
export function ChatBgPreview({ k, path }: { k: "loopz" | "plain" | "favs"; path?: string | null }) {
  const { t, tokens, themeId } = useApp();
  const light = themeScheme(themeById(themeId)) === "light";
  /* مربّعٌ بعرض ثلث الشاشة: مقاسُ «w342» يكفيه — الأصليُّ (`CHAT_BG_TITLE_SIZE`) للخيط وحده */
  const uri = k === "favs" && path ? posterUrl(path, "w342") : null;
  const bubble = (mine: boolean, w: `${number}%`) => (
    /* كما في الخيط: فقاعتُك في آخر السطر، وفقاعةُ صاحبك في أوّله. ↪️ T753 — شريطُ المعاينة الصغير بلون التمييز الشفيف لا `bubbleMine`:
       المسحةُ الداكنة (١٦٪) لا تُرى في شريطٍ بقامة ١٢ فوق خلفيّةٍ داكنة (مراجعةُ الوكيل) */
    <View style={{ alignSelf: mine ? "flex-end" : "flex-start", width: w, height: 12, borderRadius: 6, backgroundColor: mine ? tokens.accent + "55" : tokens.surface2 }} />
  );
  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, overflow: "hidden" }}>
      {k === "loopz" ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: CHAT_BG_DOODLE_OPACITY * 2.5 }]}>
          <RNImage source={light ? DOODLE_DARK_STROKES : DOODLE_LIGHT_STROKES} resizeMode="repeat" style={{ width: "100%", height: "100%" }} />
        </View>
      ) : k === "favs" ? (
        uri ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={{ uri }} contentFit="fill" cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: tokens.bg, opacity: CHAT_BG_TITLE_VEIL }]} />
          </View>
        ) : (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tokens.surface, alignItems: "center", justifyContent: "flex-end", paddingBottom: 10 }]}>
            <Text size={11} muted numberOfLines={1}>{t.chatBgPickPoster}</Text>
          </View>
        )
      ) : null}
      {k === "favs" && !uri ? null : (
        <View pointerEvents="none" style={{ padding: 10, paddingTop: 16, gap: 9 }}>
          {bubble(true, "62%")}
          {bubble(false, "50%")}
          {bubble(true, "40%")}
        </View>
      )}
    </View>
  );
}

/**
 * 🆕 T711 — **حفظُ الخلفيّة في مكانٍ واحد**: الورقةُ وأزرارُ «المظهر» الظاهرة (Loopz · بلا رسوم) تكتبان به. الخيطُ يتبدّل فوراً
 * («ما يُرسم» هو المحفوظُ نفسُه)، و`needsPlus` يُعيد ويفتح البلس — **والحارسُ في الخادم** (لا يقبل الملصقَ إلّا من مشترك).
 */
export async function saveChatBg(next: ChatBg, onPlus: () => void): Promise<boolean> {
  try {
    const r = await write<ChatBgResult>("/api/v1/me/prefs/chat-bg", { bg: next } satisfies ChatBgBody);
    if (r.needsPlus) {
      onPlus();
      return false;
    }
    if (!r.ok) return false;
    queryClient.setQueryData<ChatBgPayload>(CHAT_BG_KEY, (old) => ({ bg: r.bg, shown: r.bg, plus: old?.plus ?? false, choices: null }));
    queryClient.setQueryData<ChatBgPayload>(CHOICES_KEY, (old) => (old ? { ...old, bg: r.bg, shown: r.bg } : old));
    return true;
  } catch {
    return false;
  }
}

export function ChatBgSheet({ onClose, onPlus }: { onClose: () => void; onPlus: () => void }) {
  const { t, tokens, themeId, me } = useApp();
  const { height: winH } = useWindowDimensions();
  const q = useQuery({
    queryKey: CHOICES_KEY,
    queryFn: async () => (await api<ChatBgPayload>("/api/v1/me/prefs/chat-bg?choices=1")).data,
  });
  const [local, setLocal] = useState<ChatBg | null>(null);
  /* 🆕 D-1384 — العملُ المفتوح في الخطوة الثانية (ملصقاتُه)؛ `null` = الخطوةُ الأولى */
  const [title, setTitle] = useState<ChatBgChoice | null>(null);
  const bg = local ?? q.data?.bg ?? null;
  /* 🆕 D-1383 (تسجيلُ أحمد: مشتركٌ رأى القفلَ وزرَّ الاشتراك حين فشل الطلب) — الحكمُ من الردّ، وإلّا من الحساب المحمَّل */
  const plus = q.data?.plus ?? me?.plus ?? false;
  const choices = q.data?.choices ?? null;
  const light = themeScheme(themeById(themeId)) === "light";

  const pick = useCallback(
    (next: ChatBg) => {
      if (bg && sameChatBg(bg, next)) return;
      haptic.pick();
      const prev = bg;
      setLocal(next);
      void saveChatBg(next, () => {
        setLocal(prev);
        onPlus();
      }).then((ok) => {
        if (!ok) setLocal(prev);
      });
    },
    [bg, onPlus],
  );

  const row = (value: ChatBg, label: string, sub: string, thumb: React.ReactNode) => {
    const on = !!bg && sameChatBg(bg, value);
    return (
      <Pressable
        key={value.k}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => pick(value)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? tokens.accent : tokens.border, backgroundColor: pressed ? tokens.surface2 : tokens.surface })}
      >
        <View style={{ width: 76, height: 46, borderRadius: radius.sm, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg }}>{thumb}</View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={15} weight="700" numberOfLines={1}>{label}</Text>
          <Text size={12} muted numberOfLines={1}>{sub}</Text>
        </View>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? tokens.accent : tokens.muted, alignItems: "center", justifyContent: "center" }}>
          {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tokens.accent }} /> : null}
        </View>
      </Pressable>
    );
  };

  /* 🆕 D-1385 — الورقةُ السفليّة لا تمرِّر بنفسها (`Sheet`): المحتوى في منطقة تمريرٍ بسقفٍ من ارتفاع الشاشة — وصفةُ
     `FilterSheet` و`SmartListSheet` — فلا يُقصّ آخرُ صفٍّ من المفضّلات أو الملصقات (تسجيلُ أحمد: «ما ينزل تحت») */
  const scrollMax = Math.round(winH * 0.68);

  if (title) {
    return (
      <Sheet title={t.chatBgTitle} onClose={onClose}>
        <ScrollView style={{ maxHeight: scrollMax }} showsVerticalScrollIndicator={false}>
          <PosterStep title={title} bg={bg} onBack={() => setTitle(null)} onPick={pick} />
        </ScrollView>
      </Sheet>
    );
  }

  return (
    <Sheet title={t.chatBgTitle} onClose={onClose}>
      <ScrollView style={{ maxHeight: scrollMax }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 20 }}>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        <Text size={12} muted>{t.chatBgSub}</Text>
        {row(
          { k: "loopz" },
          t.chatBgLoopz,
          t.chatBgLoopzSub,
          <View style={{ flex: 1, opacity: CHAT_BG_DOODLE_OPACITY * 2.5 }}>
            <RNImage source={light ? DOODLE_DARK_STROKES : DOODLE_LIGHT_STROKES} resizeMode="repeat" style={{ width: "100%", height: "100%" }} />
          </View>,
        )}
        {row({ k: "plain" }, t.chatBgPlain, t.chatBgPlainSub, null)}
      </View>

      <View style={{ gap: 10 }}>
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text size={15} weight="700">{t.chatBgFavs}</Text>
            <View style={{ borderWidth: 1, borderColor: tokens.accent, borderRadius: radius.pill, paddingHorizontal: 8 }}>
              <Text size={10} weight="700" color={tokens.accent}>{t.plusName}</Text>
            </View>
          </View>
          {plus && choices && choices.length > 0 ? <Text size={12} muted>{t.chatBgFavsHint}</Text> : null}
        </View>

        {q.isError && !q.data ? (
          <View style={{ gap: 8, alignItems: "flex-start" }}>
            <Text size={12} muted>{t.apiInternal}</Text>
            <Button label={t.errorRetry} size="sm" variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : choices === null ? (
          <PosterSkeleton />
        ) : choices.length === 0 ? (
          <Text size={12} muted>{t.chatBgFavsEmpty}</Text>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {choices.map((c) => {
              /* العملُ المختارُ حاليّاً يُعلَّم في الشبكة — ملصقُه قد يختلف عن ملصق المفضّلات */
              const on = !!bg && bg.k === "poster" && bg.type === c.type && bg.id === c.id;
              return (
                <PosterTile
                  key={`${c.type}-${c.id}`}
                  path={c.path}
                  label={c.title}
                  on={on}
                  locked={!plus}
                  onPress={() => {
                    if (!plus) return onPlus();
                    haptic.pick();
                    setTitle(c);
                  }}
                />
              );
            })}
          </View>
        )}

        {!plus && q.data ? <Button label={t.chatBgUnlock} onPress={onPlus} /> : null}
      </View>
      <View style={{ height: 8 }} />
      </ScrollView>
    </Sheet>
  );
}

/** 🆕 D-1384 — الخطوةُ الثانية: ملصقاتُ عملٍ واحد — ملصقُك ثمّ بلا كتابة ثمّ مع العنوان */
function PosterStep({ title, bg, onBack, onPick }: { title: ChatBgChoice; bg: ChatBg | null; onBack: () => void; onPick: (b: ChatBg) => void }) {
  const { t, tokens } = useApp();
  const q = useQuery({
    queryKey: ["me:chat-bg", "posters", title.type, title.id],
    queryFn: async () => (await api<ChatBgPostersPayload>(`/api/v1/me/prefs/chat-bg/posters?type=${title.type}&id=${title.id}`)).data,
    staleTime: 60 * 60_000,
  });
  const d = q.data;
  const mine = d?.mine ?? null;
  const clean = (d?.clean ?? []).filter((p) => p !== mine);
  const titled = (d?.titled ?? []).filter((p) => p !== mine);
  const section = (label: string, paths: string[]) =>
    paths.length === 0 ? null : (
      <View key={label} style={{ gap: 8 }}>
        <Text size={13} weight="700">{label}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {paths.map((path) => {
            const value: ChatBg = { k: "poster", type: title.type, id: title.id, path };
            return <PosterTile key={path} path={path} on={!!bg && sameChatBg(bg, value)} onPress={() => onPick(value)} />;
          })}
        </View>
      </View>
    );
  return (
    <View style={{ gap: 14 }}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t.chatBgBackAria} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ transform: [{ rotate: I18nManager.isRTL ? "-90deg" : "90deg" }] }}>
          <Icon name="chevron-down" size={18} color={tokens.fg} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text size={16} weight="700" numberOfLines={1}>{title.title}</Text>
          <Text size={12} muted>{t.chatBgPickPoster}</Text>
        </View>
      </Pressable>
      {q.isError && !d ? (
        <View style={{ gap: 8, alignItems: "flex-start" }}>
          <Text size={12} muted>{t.apiInternal}</Text>
          <Button label={t.errorRetry} size="sm" variant="ghost" onPress={() => void q.refetch()} />
        </View>
      ) : !d ? (
        <PosterSkeleton />
      ) : !mine && clean.length === 0 && titled.length === 0 ? (
        <Text size={12} muted>{t.chatBgNoPosters}</Text>
      ) : (
        <>
          {mine ? section(t.chatBgMine, [mine]) : null}
          {section(t.chatBgClean, clean)}
          {section(t.chatBgTitled, titled)}
        </>
      )}
      <View style={{ height: 8 }} />
    </View>
  );
}

/** ملصقٌ في الشبكة — ثلاثةٌ في الصفّ بنسبة الملصق (٢:٣)، وعلامةُ الاختيار أو القفل في زاويته */
function PosterTile({ path, label, on, locked, onPress }: { path: string; label?: string; on: boolean; locked?: boolean; onPress: () => void }) {
  const { tokens } = useApp();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width: "31%", flexGrow: 1, maxWidth: "33%", transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View style={{ aspectRatio: 2 / 3, borderRadius: radius.md, overflow: "hidden", borderWidth: 2, borderColor: on ? tokens.accent : "transparent", backgroundColor: tokens.surface2 }}>
        <Image source={{ uri: posterUrl(path, "w342") ?? undefined }} contentFit="cover" style={{ width: "100%", height: "100%", opacity: locked ? 0.45 : 1 }} />
        {on || locked ? (
          <View style={{ position: "absolute", top: 6, end: 6, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? tokens.accent : "rgba(0,0,0,0.7)" }}>
            <Icon name={on ? "check" : "lock"} size={11} color={on ? tokens.onAccent : "#fff"} />
          </View>
        ) : null}
      </View>
      {label ? <Text size={12} muted={locked} numberOfLines={1} style={{ marginTop: 4 }}>{label}</Text> : null}
    </Pressable>
  );
}

function PosterSkeleton() {
  const { tokens } = useApp();
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flex: 1, aspectRatio: 2 / 3, borderRadius: radius.md, backgroundColor: tokens.surface2 }} />
      ))}
    </View>
  );
}

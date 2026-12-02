import React, { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import type { ToastHostRef } from "../HoldHost";
import { SettingsScreen, Group, RowsSkeleton, Pane, Choices, Row } from "./ui";
import { useQuery } from "@tanstack/react-query";
import { POSTER_FX_SUPPORTED } from "../posterFx";
import { PosterFxSheet } from "../member/PosterFxSheet";
import { fetchProfile, profileKey } from "../member/profileData";
import { ChatBgSheet, saveChatBg, useChatBg } from "../messages/chatBg";
import { useSettings, saveSetting, invalidateMe, useOpenWeb } from "./api";
import { useAppearanceActs } from "./appearanceActs";
import { fontPrefs } from "../fontScale";
import { THEMES, parseCustomTheme, themeById, themeName } from "@/core/themes";
import { ThemeMaker } from "./ThemeMaker";
import { themeNeedsPlus } from "@/core/plan";
import { FONT_SIZES, type FontSize } from "@/core/fontPrefs";
import type { Locale } from "@/core/i18n";
import type { FontBody } from "../contracts";

/**
 * ====== المظهر — اللغة · الثيم · حجما الخطّ (Phase 11-I · I1) ======
 *
 * ترجمةُ `appearance/page.tsx`. 🆕 T711 (أحمد ٢ ديسمبر: «كل شي ظاهر يختار… ما يحتاج يمدد ويقلص»، و«١أ»): **لا لوحَ يُطوى** —
 * اللغةُ زرّان، والثيماتُ مربّعاتُها الملوّنةُ ظاهرةٌ (اللونُ هو ما يُختار فلا يُخبّأ في منسدلة)، وخلفيّةُ المحادثات ثلاثةُ أزرار،
 * وحجما الخطّ أربعةُ أزرارٍ لكلٍّ ومعاينةُ كلام الناس بحجمه تحتهما. (القاعدة: ما زاد على أربعة ينسدل — ولا شيءَ هنا يزيد إلّا الثيمات.)
 * • اللغة: البابُ يكتب الكوكي والعمود، **والتطبيقُ يبدّل نفسَه بـ`webLocale.set`**
 *   (D-946 + 1.11.7: يعيد تحميلَ JS إن انقلب الاتّجاه) — فالصفحةُ تحت والشاشاتُ
 *   الأصليّةُ بلغةٍ واحدة.
 * • الثيم: يُطبَّق لحظةَ اللمس على التطبيق كلِّه (الرموزُ تتبع `themePref` على الجهاز) —
 *   اللوحُ لا يُغلق عند الاختيار ليُجرَّب الثاني والثالث. المقفولُ للبلس نجمةٌ
 *   ويفتح بابَ البلس (D-633/D-791) — والحارسُ في الخادم لا هنا.
 * • الخطّ: يُحفظ للحساب والصفحةُ تتبعه؛ ⚠️ **الشاشاتُ الأصليّةُ لا تكبر به بعد**
 *   (قرارٌ مؤجَّل — يمسّ `Text` والتصميمَ المجمَّد D-1076).
 */
export function AppearanceScreen() {
  const { t, tokens, locale, me, themeId } = useApp();
  const q = useSettings();
  const s = q.data;
  const toast = useRef<ToastHostRef>(null);
  const openWeb = useOpenWeb();
  /* 🆕 D-1505 — اللغةُ والثيمُ من الخطّاف الواحد (القائمةُ الجانبيّة تقرؤه أيضاً) */
  const { busy, pickLocale, pickTheme } = useAppearanceActs(() => toast.current?.say(t.errSaveShort));
  /* 🆕 D-1382 — خلفيّةُ المحادثات: بابُها الثاني هنا (الأوّلُ ⋯ داخل المحادثة) — المنتقي نفسُه */
  const chatBg = useChatBg();
  const [bgSheet, setBgSheet] = useState(false);
  const fail = () => toast.current?.say(t.errSaveShort);
  /* 🆕 T711 — الزرُّ يتبدّل لحظةَ اللمس (الحفظُ بعده)، ويعود إن فشل أو احتاج البلس */
  const [bgPick, setBgPick] = useState<"loopz" | "plain" | "favs" | null>(null);
  const bgNow: "loopz" | "plain" | "favs" = chatBg.k === "poster" ? "favs" : chatBg.k;
  useEffect(() => setBgPick(null), [bgNow]);
  async function pickBg(k: "loopz" | "plain" | "favs") {
    if (k === "favs") return setBgSheet(true);
    setBgPick(k);
    let plus = false;
    const ok = await saveChatBg({ k }, () => {
      plus = true;
      openWeb("/plus");
    });
    if (!ok) {
      setBgPick(null);
      if (!plus) fail();
    }
  }

  const langs: { id: Locale; label: string }[] = [
    { id: "ar", label: t.arabicLang },
    { id: "en", label: t.englishLang },
  ];
  const fontLabel: Record<FontSize, string> = { sm: t.fontSizeSm, md: t.fontSizeMd, lg: t.fontSizeLg, xl: t.fontSizeXl };

  async function pickFont(which: "ui" | "content", size: FontSize) {
    if (!s) return;
    const ui = which === "ui" ? size : s.appearance.font_ui;
    const content = which === "content" ? size : s.appearance.font_content;
    /* D-1105 — التطبيقُ كلُّه يتبع لحظةَ اللمس (الشاشةُ التي أنت فيها أوّلُها)، ويعود إن فشل الحفظ */
    const before = fontPrefs.get();
    fontPrefs.set(ui, content);
    const out = await saveSetting<{ ui: string; content: string }>("/api/v1/me/settings/font", { ui, content } satisfies FontBody, (x) => ({ ...x, appearance: { ...x.appearance, font_ui: ui, font_content: content } }));
    if (!out) {
      fontPrefs.set(before.ui, before.content);
      fail();
      return;
    }
    invalidateMe();
  }

  /* 🆕 D-1128 — **مصدرٌ واحدٌ للثيم**: العلامةُ والاسمُ من الثيم الملبوس (`themePref` ← `themeId`)
     لا من إعدادات الخادم — كانا مصدرين فسبقت العلامةُ اللونَ إلى «النهاري» (تسجيلُ أحمد على 1.12.0) */
  const currentTheme = themeId ?? s?.appearance.theme ?? null;
  const theme = themeById(currentTheme);
  /* 🆕 T690 — «صمّم لونك»: المربّعُ الأخير، وورقتُه */
  const custom = parseCustomTheme(theme.id) ? theme : null;
  const [making, setMaking] = useState(false);
  /* 🆕 T712 (أحمد ٢ ديسمبر: «هذي احذفها من البروفايل»، و«٢أ») — فلاترُ البوسترات انتقلت من رأس الملفّ إلى هنا. الورقةُ نفسُها، وتقرأ
     ملفَّك من الكاش نفسِه (`profileKey`) فما تختاره يظهر في ملفّك فوراً؛ والطلبُ لا يجري إلّا حين تُفتح */
  const [fxOpen, setFxOpen] = useState(false);
  const me_ = me?.username ?? "";
  const fxKey = profileKey(me_);
  const fxQ = useQuery({ queryKey: fxKey, queryFn: () => fetchProfile(me_), staleTime: 60_000, enabled: fxOpen && !!me_ });
  /* تعذّر جلبُ ملفّك: لا دوّارةَ بلا نهاية — يُغلق ويقول، ولمسةٌ ثانيةٌ تعيد الطلب */
  useEffect(() => {
    if (fxOpen && fxQ.isError && !fxQ.isFetching) {
      setFxOpen(false);
      toast.current?.say(t.apiInternal);
    }
  }, [fxOpen, fxQ.isError, fxQ.isFetching, t]);
  const plus = me?.plus ?? s?.account.plus ?? false;

  return (
    <SettingsScreen title={t.setAppearance} toast={toast}>
      {!s ? (
        <RowsSkeleton rows={4} />
      ) : (
        <>
          <Group label={t.languageSection}>
            <Pane>
              <Choices block disabled={busy} items={langs} value={s.appearance.locale} onChange={(id) => void pickLocale(id)} />
            </Pane>
          </Group>

          <Group label={t.themeSection}>
            {/* شبكةُ عمودين: شريطُ ألوانٍ (accent · accent-2 · surface → bg) واسمٌ تحته */}
            <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 12, opacity: busy ? 0.7 : 1 }}>
              {THEMES.map((th) => {
                const on = th.id === theme.id;
                const locked = !plus && themeNeedsPlus(th.id);
                return (
                  <Pressable
                    key={th.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => void pickTheme(th.id)}
                    style={({ pressed }) => [{ width: "48%", flexGrow: 1, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: on ? tokens.accent : "transparent", backgroundColor: tokens.surface2, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
                  >
                    <View style={{ height: 32, flexDirection: "row" }}>
                      <View style={{ flex: 38, backgroundColor: th.vars.accent }} />
                      <View style={{ flex: 24, backgroundColor: th.vars["accent-2"] }} />
                      <View style={{ flex: 19, backgroundColor: th.vars.surface }} />
                      <View style={{ flex: 19, backgroundColor: th.vars.background }} />
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, minHeight: 40 }}>
                      <Text size={12} weight="600" numberOfLines={1} style={{ flex: 1 }}>{themeName(th, locale)}</Text>
                      {on ? <Icon name="check" size={14} color={tokens.accent} /> : locked ? <Icon name="sparkle-star" size={13} color={tokens.accent + "B3"} /> : null}
                    </View>
                  </Pressable>
                );
              })}
              {/* 🆕 T690 — «صمّم لونك»: ألوانُ صاحبه إن صنعه، وإلّا قوسُ ألوانٍ يدعو إليه */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: !!custom }}
                accessibilityLabel={t.themeMakeTile}
                onPress={() => setMaking(true)}
                /* 🆕 T695 — **بعرض الصفّ كلِّه وأطول** (أحمد ٢ ديسمبر: «خلها اكبر عشان تكون واضحه انها مختلفه عن البقية»): ليست ثيماً تاسعاً
                   بل بابُ صنعِ ثيم — فلا تقف في الشبكة بمقاس أخواتها (كان T690 يعطيها عرضَ أخيها) */
                style={({ pressed }) => [{ width: "100%", borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: custom ? tokens.accent : tokens.border, backgroundColor: tokens.surface2, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
              >
                <View style={{ height: 56, flexDirection: "row" }}>
                  {custom ? (
                    <>
                      <View style={{ flex: 38, backgroundColor: custom.vars.accent }} />
                      <View style={{ flex: 24, backgroundColor: custom.vars["accent-2"] }} />
                      <View style={{ flex: 19, backgroundColor: custom.vars.surface }} />
                      <View style={{ flex: 19, backgroundColor: custom.vars.background }} />
                    </>
                  ) : (
                    ["#FF6FA3", "#FFD400", "#5EE0B5", "#5CC8FF", "#A78BFA"].map((c) => <View key={c} style={{ flex: 1, backgroundColor: c }} />)
                  )}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, minHeight: 48 }}>
                  <Icon name="palette" size={18} color={tokens.accent} />
                  <Text size={14} weight="700" numberOfLines={1} style={{ flex: 1 }}>{t.themeMakeTile}</Text>
                  {custom ? <Icon name="check" size={16} color={tokens.accent} /> : null}
                </View>
              </Pressable>
            </View>
          </Group>

          <Group label={t.chatBgTitle}>
            <Pane>
              <Choices
                items={[
                  { id: "loopz", label: t.chatBgLoopz },
                  { id: "plain", label: t.chatBgPlain },
                  { id: "favs", label: t.chatBgFavs },
                ]}
                value={bgPick ?? bgNow}
                onChange={(id) => void pickBg(id)}
                onReselect={(id) => id === "favs" && setBgSheet(true)}
              />
            </Pane>
          </Group>

          {POSTER_FX_SUPPORTED && me_ ? (
            <Group>
              <Row icon="image" title={t.posterFxTitle} subtitle={t.posterFxHint} busy={fxOpen && !fxQ.data} onPress={() => setFxOpen(true)} />
            </Group>
          ) : null}

          <Group label={t.fontGroup}>
            <Pane title={t.fontUiShort}>
              <Choices items={FONT_SIZES.map((f) => ({ id: f, label: fontLabel[f] }))} value={s.appearance.font_ui} onChange={(f) => void pickFont("ui", f)} />
            </Pane>
            <Pane title={t.fontContentShort}>
              <Choices items={FONT_SIZES.map((f) => ({ id: f, label: fontLabel[f] }))} value={s.appearance.font_content} onChange={(f) => void pickFont("content", f)} />
              {/* معاينةُ كلام الناس بحجمه — «المراجعات والتعليقات» لا تُرى في هذه الصفحة إلّا هنا */}
              <View style={{ borderRadius: radius.md, backgroundColor: tokens.surface2, padding: 12, gap: 4 }}>
                <Text size={12} muted>{t.cpPreview}</Text>
                <Text size={14} content>{t.fontContentSample}</Text>
              </View>
            </Pane>
          </Group>
        </>
      )}
      {making ? (
        <ThemeMaker
          current={currentTheme}
          busy={busy}
          onClose={() => setMaking(false)}
          onSave={(id) => {
            setMaking(false);
            void pickTheme(id);
          }}
        />
      ) : null}
      {fxOpen && fxQ.data ? <PosterFxSheet d={fxQ.data} profileKeyOf={fxKey} onClose={() => setFxOpen(false)} onFail={fail} /> : null}
      {bgSheet ? (
        <ChatBgSheet
          onClose={() => setBgSheet(false)}
          onPlus={() => {
            setBgSheet(false);
            openWeb("/plus");
          }}
        />
      ) : null}
    </SettingsScreen>
  );
}

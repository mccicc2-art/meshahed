import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon, iconOr, type IconName } from "../icons";
import { radius } from "../theme";
import { Chevron } from "./ui";
import type { Density } from "@/core/density";
import { headerStatMeta, homeSectionMeta, sectionView, STATS_PICK_MAX, type HeaderStatKey, type HomePrefs, type HomeSection } from "@/core/homePrefs";
import { PROFILE_STATS } from "@/core/profilePrefs";
import { orderedProfileTabs, profileSectionMeta, profileTabMeta, type ProfilePrefs } from "@/core/profilePrefs";
import { NoTabletScale } from "../layout";

/**
 * 🆕 D-1322 — **المعاينةُ الحيّة في «التخصيص» أصليّةً** — نظيرُ `CustomizePreview` الويب (D-441)، والدَّينُ المعلَن في
 * D-1112 يُسدَّد (طلبُ أحمد ٨ أكتوبر: «نبغى معاينة في التطبيق»، بعد تسجيلٍ بدّل فيه الخيارات وحفظ فلم يرَ أثراً).
 *
 * 🔑 **تقرأ مسودّةَ الشاشة نفسَها** فتتبدّل مع الإصبع قبل الحفظ — وبها يجرّب غيرُ المشترك ما يبيعه بلس ثمّ يُمنع عند
 * «حفظ» (حكمُ أحمد: «التجربة في المعاينة ثم المنع عند الحفظ»).
 *
 * ⚠️ **رسمٌ لا نسخةٌ من الصفحة** (حجّةُ D-441 قائمة): لا نداء — مستطيلاتٌ بلون `surface2`، 🆕 T762 وفيها ملصقاتُك من كاش
 * الرئيسيّة حين يكون (`PreviewArt`).
 * وما يجب أن يَصدُق فيها: **ما يظهر · بأيِّ ترتيب · بأيِّ شكل (وضعُ العرض) · بأيِّ مقاس**.
 *
 * ⚖️ **وزيادتان على الويب، وكلتاهما لأنّ الخيارَ في هذه الشاشة**: (١) وضعُ العرض — «مزدوج» (D-1321) يُرى هنا قبل
 * الرئيسيّة؛ (٢) صفُّ التبويبات في الملفّ — ترتيبُها وإخفاؤها من خيارات اللوح، ومعاينةُ الويب لا ترسمها.
 * **وسقفُ البطاقات رقمٌ في طرف الصفّ** لا رسماً: ستّةَ عشرَ ملصقاً مصغّراً لا تُقرأ.
 *
 * 🆕 D-1640 — **عادت مثبّتةً وتطوى (اختيارُ أحمد «١ب» في المعمل، ٩ نوفمبر)** بعد أن حذفها D-1630: بلا معاينةٍ لم يعد
 * يُرى «كيف صار» قبل الحفظ. والفرقُ عن نسختها الأولى أنّها **الصفحةُ كاملةً لا أوّلُ قسمين**: صندوقٌ بارتفاعٍ ثابت
 * (`PV_H`) يتمرّر داخله، فقسمٌ نُقل إلى آخر القائمة يُرى في آخرها — كان يصير اسماً صغيراً (`Names`) لا يُرى أثرُه.
 * والمقاسُ أكبر (الملصقُ نحو ٤٠٪ من حقيقته لا ٢٠٪) فالفرقُ بين أحجام الملصق يُرى بالعين. والأرقامُ بقيمها حين نعرفها.
 */
/** ارتفاعُ صندوق المعاينة المفتوح — ثلثُ شاشةٍ متوسّطة، والباقي للخيارات */
export const PV_H = 260;
/**
 * 🆕 T765 — **ارتفاعُ الصندوق بقدر الشاشة** (مراجعةُ الوكيل): رأسُ «الملف الشخصي» (الغلافُ والخانات) أطولُ من رأس الرئيسيّة،
 * وبصندوقٍ ثابتٍ (٢٦٠) لم يبقَ للخيارات تحته في iPhone 15 إلّا ١٥٠ نقطة. فالصندوقُ ما يترك للخيارات نحو ٣٠٠ — بين ١٢٠ و٢٦٠.
 * `rest` ما فوق الصندوق وتحته في الرأس المثبّت مع شريط الشاشة.
 */
export function previewBoxH(winH: number, rest: number): number {
  return Math.max(120, Math.min(PV_H, Math.round(winH - rest - 300)));
}
const POSTER_W: Record<Density, number> = { compact: 40, comfortable: 48, large: 58 };
const WORDS = {
  ar: { fold: "طيّ", show: "إظهار", slotHint: "المس خانة لتغييرها", add: "أضِف", remove: "أزِل", slot: (n: number) => `الخانة ${n}`, empty: "فارغة", tabHint: "المس تبويبًا لترى صفوفه" },
  en: { fold: "Hide", show: "Show", slotHint: "Tap a slot to change it", add: "Add", remove: "Remove", slot: (n: number) => `Slot ${n}`, empty: "Empty", tabHint: "Tap a tab to see its rows" },
} as const;

/**
 * 🆕 T762 — **ملصقاتٌ حقيقيّة من كاش الرئيسيّة** (أحمد ٥ ديسمبر «التخصيص ج»): الرسمُ بمستطيلاتٍ رماديّة كان يُري الترتيبَ ولا
 * يُري صفحتَه — والملصقاتُ في الكاش أصلاً (`HOME_KEY`)، فلا نداءَ جديداً. ما غاب منها (حسابٌ جديد · كاشٌ لم يُملأ) يبقى مستطيلاً.
 */
export type PreviewArt = { posters: string[]; cont: string[]; /** ملصقاتُ «أكمل المشاهدة» الطوليّة — للوضع المختصر (الخلفيّةُ العرضيّة لا تملأ ملصقاً) */ contPosters: string[]; week: (string | null)[] };

export type PreviewWho = {
  name: string;
  username: string | null;
  avatarUrl: string | null;
  avatarPos: number | null;
  coverUrl: string | null;
  coverPos: number | null;
  followers: number | null;
  following: number | null;
};

/* 🆕 T778 — المعاينةُ نسخةٌ مصغّرةٌ من الصفحة (ملصقاتٌ نحو ٤٠٪ من حجمها): سلّمُ الآيباد لا يمسّها، وإلّا كبرت كتابتُها وحدَها */
export function CustomizePreview(props: React.ComponentProps<typeof CustomizePreviewInner>) {
  return (
    <NoTabletScale>
      <CustomizePreviewInner {...props} />
    </NoTabletScale>
  );
}

function CustomizePreviewInner({
  kind,
  who,
  home,
  profile,
  open,
  onToggle,
  values,
  art,
  onSlot,
  onClearSlot,
  profileValues,
  boxH = PV_H,
}: {
  kind: "home" | "profile";
  who: PreviewWho;
  home: HomePrefs;
  profile: ProfilePrefs;
  open: boolean;
  onToggle: () => void;
  /** قيمُ أرقام الرئيسيّة من كاشها — ما لم يُجلب بعدُ يُرسم «—» */
  values: Map<string, string>;
  art?: PreviewArt;
  /** 🆕 T762 — خاناتُ الترويسة تُحرَّر هنا: لمسُ خانةٍ يفتح ورقةَ اختيارها، و«×» يُزيل ما فيها */
  onSlot?: (at: number) => void;
  onClearSlot?: (at: number) => void;
  /** 🆕 T765 — أرقامُ بطاقة الملفّ من كاش صفحتك (`profileKey`) — ما غاب يُرسم «—»، و«الإحصائيات» بابٌ برمزه */
  profileValues?: Map<string, string>;
  /** 🆕 T765 — ارتفاعُ الصندوق المفتوح بقدر الشاشة (`previewBoxH`) — الرأسُ المثبّت لا يأكل الخيارات */
  boxH?: number;
}) {
  const { t, tokens, locale } = useApp();
  const w = WORDS[locale === "en" ? "en" : "ar"];
  const homeMeta = headerStatMeta(t);
  /** 🆕 T796 — ارتفاعُ الغلاف والخانات مقيساً: المطويّةُ بقدره، والمفتوحةُ تزيد عليه صندوقَ الصفوف */
  const [slotsH, setSlotsH] = useState<number | null>(null);
  /* الطيُّ بعد التمرير يعيد الغلافَ والخانات إلى أعلى (مراجعةُ الوكيل): الإطارُ يقصر والإزاحةُ تبقى فتُطوى على وسط الصفوف */
  const scrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (!open) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [open]);
  /* 🆕 T765 — **الخاناتُ في التبويبين** (أحمد ٥ ديسمبر «المفروض التصميم يطبق على الكل»): الرئيسيّةُ بأرقامها التسعة والملفُّ
     بخاناته الأربع (D-1630) — الرسمُ نفسُه (`SlotRow`)، والرأسُ فوقه رأسُ كلِّ صفحة */
  const slots = !onSlot ? null : kind === "home" ? (
    <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Face url={who.avatarUrl} pos={who.avatarPos} size={30} />
        <Text size={14} weight="700" numberOfLines={1} style={{ flex: 1 }}>{who.name}</Text>
      </View>
      <SlotRow
        max={STATS_PICK_MAX}
        items={(home.stats ? home.statsPick : []).map((k: HeaderStatKey) => ({ key: k, label: homeMeta[k].label, value: values.get(k) ?? "—" }))}
        onSlot={onSlot}
        onClear={onClearSlot ?? (() => undefined)}
      />
    </View>
  ) : (
    <View style={{ paddingBottom: 12, gap: 10 }}>
      <ProfileHead who={who} />
      <View style={{ paddingHorizontal: 12 }}>
        <SlotRow
          max={PROFILE_STATS.length}
          items={(profile.stats ? profile.statsPick : []).map((k) => ({ key: k, label: profileCellLabel(t, k), value: k === "stats" ? null : profileValues?.get(k) ?? "—" }))}
          onSlot={onSlot}
          onClear={onClearSlot ?? (() => undefined)}
        />
      </View>
    </View>
  );
  return (
    <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, overflow: "hidden" }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={t.custPreview} hitSlop={4} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 12 }}>
        <Icon name="grid" size={13} color={tokens.muted} />
        <Text size={12} weight="600" muted numberOfLines={1} style={{ flex: 1 }}>
          {slots ? `${t.custPreview} · ${w.slotHint}` : kind === "profile" ? `${t.custPreview} · ${t.custPreviewVisitor}` : t.custPreview}
        </Text>
        <Text size={12} weight="700" color={tokens.accent}>{open ? w.fold : w.show}</Text>
        <Chevron open={open} />
      </Pressable>
      {slots ? (
        /* 🆕 T796 — **المعاينةُ كلُّها تتمرّر، مطويّةً ومفتوحة** (أحمد ٦ ديسمبر: «يبقى الغلاف والخانات ظاهرين، وأقدر أمرّر وسطهم مو
           لازم أوسّع عشان أمرّر»): الغلافُ والخاناتُ وصندوقُ الصفوف في تمريرٍ واحد. المطويّةُ بقدر الغلاف والخانات ومعها حافّةُ الصفوف
           (٢٨) علامةً أنّ تحتها ما يُمرَّر إليه؛ و«إظهار» يطيلها بالصندوق فقط. كان الرأسُ ثابتاً خارج الصندوق والصفوفُ تتمرّر تحته وحدها،
           والمطويّةُ لا تُري الصفوفَ أصلاً. `nestedScrollEnabled` لأندرويد: الصندوقُ فوق تمرير الخيارات */
        /* المفتوحةُ بسقفٍ لا بطول: صفوفٌ قليلةٌ لا تترك فراغاً تحتها */
        <ScrollView ref={scrollRef} nestedScrollEnabled showsVerticalScrollIndicator={false} style={open ? { maxHeight: (slotsH ?? (kind === "profile" ? 200 : 110)) + boxH + 8 } : { height: (slotsH ?? (kind === "profile" ? 200 : 110)) + 28 }}>
          <View onLayout={(e) => setSlotsH(Math.round(e.nativeEvent.layout.height))}>{slots}</View>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ marginHorizontal: 8, marginBottom: 8, borderRadius: radius.md, backgroundColor: tokens.bg, borderWidth: 1, borderColor: tokens.divider, overflow: "hidden" }}>
            {kind === "home" ? <HomeMini who={who} prefs={home} values={values} art={art} bare /> : <ProfileMini who={who} prefs={profile} art={art} bare />}
          </View>
        </ScrollView>
      ) : open ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: boxH, marginHorizontal: 8, marginBottom: 8, borderRadius: radius.md, backgroundColor: tokens.bg, borderWidth: 1, borderColor: tokens.divider, overflow: "hidden" }}>
          {/* تمريرٌ داخل الصندوق — `nestedScrollEnabled` لأندرويد: الصندوقُ فوق تمرير الصفحة لا داخله، والخاصّيّةُ احتياطٌ إن نُقل */}
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
            {kind === "home" ? <HomeMini who={who} prefs={home} values={values} art={art} /> : <ProfileMini who={who} prefs={profile} art={art} />}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

/* ——————————————— الرئيسيّة ——————————————— */

function HomeMini({ who, prefs, values, art, bare }: { who: PreviewWho; prefs: HomePrefs; values: Map<string, string>; art?: PreviewArt; /** الرأسُ مرسومٌ فوق الصندوق (الخانات) */ bare?: boolean }) {
  const { t } = useApp();
  const meta = homeSectionMeta(t);
  const statMeta = headerStatMeta(t);
  return (
    <View style={{ padding: 10, gap: 10 }}>
      {bare ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Face url={who.avatarUrl} pos={who.avatarPos} size={26} />
          <Text size={13} weight="700" numberOfLines={1} style={{ flex: 1 }}>{who.name}</Text>
        </View>
      )}
      {prefs.stats && !bare ? (
        <StatsStrip items={prefs.statsPick.map((k) => ({ key: k, label: statMeta[k].label, value: values.get(k) ?? "—" }))} />
      ) : null}
      {/* 🆕 OW-1 — قسمٌ لا يعرفه قاموسُ هذه النسخة يُترك ولا يُسقط المعاينةَ كلَّها (انهارت شاشةُ الإعدادات في 1.14.1 بقسم «السينما») */}
      {prefs.order.filter((k) => meta[k]).map((k) => (
        <View key={k} style={{ gap: 5 }}>
          {/* 🆕 R266 — مبدّلُ العرض في رأس «أكمل المشاهدة» كالرئيسيّة، ويغيب بمفتاحه. الرمزُ يصف الحال (D-1321) */}
          <Head icon={meta[k].icon} label={meta[k].label} note={k === "week" ? null : t.allWord} lead={k === "continue" && prefs.viewSwitch ? (prefs.view === "mixed" ? "view-rows" : "view-cards") : undefined} />
          <HomeBody section={k} prefs={prefs} art={art} />
        </View>
      ))}
    </View>
  );
}

function HomeBody({ section, prefs, art }: { section: HomeSection; prefs: HomePrefs; art?: PreviewArt }) {
  const { tokens } = useApp();
  const posters = art?.posters ?? [];
  if (section === "week") {
    /* أوّلُ الشريط «اليوم» كما في `WeekStrip` (الخادمُ يبدأ الأيّامَ باليوم)؛ وبملصقاتٍ يطول الشريطُ ليُرى ما فيها */
    const tall = (art?.week ?? []).some(Boolean);
    return (
      <View style={{ flexDirection: "row", gap: 3 }}>
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <View key={n} style={{ flex: 1, height: tall ? 40 : 22, borderRadius: 5, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: n === 0 ? tokens.accent : tokens.border }}>
            <Art uri={art?.week[n] ?? null} />
          </View>
        ))}
      </View>
    );
  }
  if (section === "continue") {
    return sectionView(prefs.view, "continue") === "compact" ? (
      <Lines lead="poster" art={art?.contPosters.length ? art.contPosters : posters} />
    ) : (
      <View style={{ flexDirection: "row", gap: 4, overflow: "hidden" }}>
        {[0, 1, 2].map((n) => (
          <View key={n} style={{ width: 100, height: 56, borderRadius: 8, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
            <Art uri={art?.cont[n] ?? null} />
          </View>
        ))}
      </View>
    );
  }
  if (section === "towatch") return sectionView(prefs.view, "towatch") === "compact" ? <Lines lead="poster" art={posters} /> : <Posters density={prefs.density} art={posters} />;
  /* «القادم» سطورٌ في الوضعين — والفرقُ صدرُ السطر: ملصقٌ في البصريّ ومربّعُ الموعد في المختصر */
  if (section === "upcoming") return <Lines lead={sectionView(prefs.view, "upcoming") === "compact" ? "chip" : "poster"} art={posters.slice(3)} />;
  /* الأقسامُ الأخرى تبدأ من موضعٍ مختلف في الملصقات، فلا تتكرّر الصفوفُ نفسُها تحت بعضها */
  const from = Math.max(0, HOME_SECTION_OFFSET[section] ?? 0);
  return <Posters density={prefs.density} art={posters.length ? [...posters.slice(from % posters.length), ...posters.slice(0, from % posters.length)] : posters} />;
}

/** إزاحةُ كلِّ قسمٍ في ملصقات المعاينة — تنويعٌ لا معنى (للعين وحدها) */
const HOME_SECTION_OFFSET: Partial<Record<HomeSection, number>> = { cinema: 4, friends: 1, recap: 6, shows: 2, movies: 5, ratings: 3, lists: 7 };

/* ——————————————— الملفّ ——————————————— */

function ProfileMini({ who, prefs, art, bare }: { who: PreviewWho; prefs: ProfilePrefs; art?: PreviewArt; /** 🆕 T765 — الغلافُ والاسمُ والخاناتُ فوق الصندوق */ bare?: boolean }) {
  const { t, tokens } = useApp();
  const tabMeta = profileTabMeta(t);
  const secMeta = profileSectionMeta(t);
  const statMeta = headerStatMeta(t);
  const tabs = orderedProfileTabs(prefs).filter((k) => !prefs.hiddenTabs.includes(k));
  const overview = tabs.includes("overview");
  /* «٣ب» — خلايا البطاقة كما اختارها بترتيبه (D-1630)؛ «الإحصائيات» خليّةُ باب */
  const cell: Record<string, string> = { shows: statMeta.shows.label, movies: statMeta.movies.label, anime: secMeta.anime.label, stats: t.custStatsShort };
  return (
    <View>
      {bare ? null : (
        <View style={{ height: 56, backgroundColor: tokens.surface2 }}>
          {who.coverUrl ? <Image source={{ uri: who.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: `${who.coverPos ?? 30}%`, left: "50%" }} cachePolicy="memory-disk" /> : null}
        </View>
      )}
      <View style={{ paddingHorizontal: 10, paddingBottom: 10, paddingTop: bare ? 10 : 0, gap: 8 }}>
        {bare ? null : (
          <>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: -16 }}>
          <View style={{ borderRadius: 22, borderWidth: 2, borderColor: tokens.bg }}>
            <Face url={who.avatarUrl} pos={who.avatarPos} size={40} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text size={13} weight="700" numberOfLines={1}>{who.name}</Text>
            {who.username ? <Text size={10} muted numberOfLines={1}>@{who.username}</Text> : null}
          </View>
          {who.followers != null && who.following != null ? (
            <Text size={10} muted numberOfLines={1}>
              {who.followers} {t.followersLabel} · {who.following} {t.followingLabel}
            </Text>
          ) : null}
        </View>
        {prefs.stats ? (
          <StatsStrip items={prefs.statsPick.map((k) => ({ key: k, label: cell[k] ?? k, value: null }))} />
        ) : null}
          </>
        )}
        {tabs.length > 0 ? (
          <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, overflow: "hidden" }}>
            {tabs.map((k, i) => (
              /* الصفحةُ تفتح على أوّل تبويبٍ ظاهر (`custTabsHint`) — فهو المضاء هنا.
                 D-1324 (بلاغُ أحمد بلقطة: «جاي كله في زاوية وحدة عكس الواقع»): التبويباتُ تتقاسم العرضَ كشريط الملفّ
                 نفسِه (`flexGrow: 1` · النصُّ في الوسط) — كانت متلاصقةً من البداية بفجوةٍ ثابتة. */
              <View key={k} style={{ flexGrow: 1, alignItems: "center", paddingHorizontal: 4, paddingBottom: 4, borderBottomWidth: 2, borderBottomColor: i === 0 ? tokens.accent : "transparent" }}>
                <Text size={11} weight={i === 0 ? "700" : "500"} color={i === 0 ? tokens.fg : tokens.muted} numberOfLines={1}>{tabMeta[k].label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {overview ? (
          <View style={{ gap: 6 }}>
            <Text size={10} muted numberOfLines={1}>{t.custOverviewTab}</Text>
            {prefs.order.length === 0 ? (
              <View style={{ height: 30, borderRadius: 6, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border }} />
            ) : (
              prefs.order.map((k) => (
                <View key={k} style={{ gap: 5 }}>
                  <Head icon={secMeta[k].icon} label={secMeta[k].label} note={t.allWord} />
                  <Posters density={prefs.density} art={rotate(art?.posters ?? [], prefs.order.indexOf(k) * 3)} />
                </View>
              ))
            )}
          </View>
        ) : null}
        {/* «قوائم محفوظة» داخل تبويب القوائم — سطرٌ واحدٌ يُري المفتاحَ أثرَه دون تبديل المعاينة إلى تبويبٍ آخر */}
        {tabs.includes("lists") && prefs.savedLists ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text size={10} muted numberOfLines={1} style={{ flexShrink: 1 }}>{t.custListsTab}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 6, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingVertical: 3, paddingHorizontal: 6 }}>
              <Icon name="bookmark" size={11} color={tokens.muted} />
              <Text size={10} weight="600" numberOfLines={1}>{t.savedListsSection}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/* ——————————————— 🆕 T762 — خاناتُ الترويسة ——————————————— */

/**
 * **أربعُ خاناتٍ في صفٍّ واحد تُحرَّر في مكانها** (صفٌّ لا شبكةُ ٢×٢: الرأسُ مثبّتٌ فوق الخيارات، وسطرٌ ثانٍ يأكل ثلثَ ما يُمرَّر —
 * مراجعةُ الوكيل الثاني) (أحمد ٥ ديسمبر «التخصيص ج»): كانت شبكةَ تسعة أرقامٍ تُلمس بترتيبٍ يُحفظ في الرأس، والأثرُ
 * في معاينةٍ بعيدة. الآن الترويسةُ نفسُها: الملآنةُ قيمتُها واسمُها و«×» يُزيلها (فتنضمّ التي بعدها — لا ثقبَ في الشريط)،
 * وأوّلُ فارغةٍ «+ أضِف عنصرًا» بإطارٍ متقطّع، والباقي فارغٌ هادئ. لا شيء ⇐ البطاقةُ مخفيّة (كما كان).
 */
export type SlotItem = { key: string; label: string; /** `null` = بابٌ لا رقم («الإحصائيات») — يُرسم رمزُه */ value: string | null };

function SlotRow({ items, max, onSlot, onClear }: { items: SlotItem[]; max: number; onSlot: (at: number) => void; onClear: (at: number) => void }) {
  const { tokens, locale } = useApp();
  const w = WORDS[locale === "en" ? "en" : "ar"];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {Array.from({ length: max }, (_, i) => {
        const it = items[i];
        const first = i === items.length;
        /* الفارغةُ كلُّها تضيف إلى أوّل فارغة: الشريطُ بلا ثقوب، فـ«الخانة ٤» وهي وحدَها الثالثة تُكتب الثالثة */
        const at = it ? i : items.length;
        return (
          <Pressable
            key={i}
            onPress={() => onSlot(at)}
            accessibilityRole="button"
            accessibilityLabel={it ? `${w.slot(i + 1)}: ${it.label} ${it.value ?? ""}` : `${w.slot(at + 1)}: ${w.empty}`}
            accessibilityHint={it ? undefined : w.add}
            accessibilityActions={it ? [{ name: "remove", label: w.remove }] : undefined}
            onAccessibilityAction={it ? (e) => e.nativeEvent.actionName === "remove" && onClear(i) : undefined}
            style={({ pressed }) => ({
              flexBasis: "22%",
              flexGrow: 1,
              height: 56,
              paddingTop: it ? 8 : 0,
              paddingHorizontal: 4,
              borderRadius: radius.md,
              borderWidth: first ? 1.5 : 1,
              borderStyle: first ? "dashed" : "solid",
              borderColor: first ? tokens.muted : it ? tokens.border : tokens.divider,
              backgroundColor: it ? tokens.bg : "transparent",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: first ? "row" : "column",
              gap: first ? 6 : 1,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            {it ? (
              <>
                {it.value == null ? <Icon name="chart" size={17} color={tokens.fg} /> : <Text size={15} weight="800" numberOfLines={1}>{it.value}</Text>}
                <Text size={11.5} weight="500" muted numberOfLines={1}>{it.label}</Text>
                {/* «×» في زاويتها — لمسةٌ تُزيل دون ورقة */}
                <Pressable
                  onPress={() => onClear(i)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`${w.remove} ${it.label}`}
                  style={{ position: "absolute", top: 3, end: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}
                >
                  <Icon fixed name="close" size={10} color={tokens.muted} />
                </Pressable>
              </>
            ) : first ? (
              <>
                <Icon name="plus" size={14} color={tokens.muted} />
                <Text size={13} weight="700" muted>{w.add}</Text>
              </>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** 🆕 T765 — اسمُ خانة الملفّ — كما في بطاقة صفحتك (D-1630): «الإحصائيات» بابٌ باسمه القصير */
export function profileCellLabel(t: ReturnType<typeof useApp>["t"], k: (typeof PROFILE_STATS)[number]): string {
  return k === "shows" ? t.shortShows : k === "movies" ? t.shortMovies : k === "anime" ? t.discoverTabAnime : t.custStatsShort;
}

/** 🆕 T765 — رأسُ الملفّ فوق الخانات: الغلافُ والوجهُ بحلقة، والاسمُ والمعرّفُ تحت الغلاف لا عليه (يُقرأ على أيِّ غلاف) */
function ProfileHead({ who }: { who: PreviewWho }) {
  const { t, tokens } = useApp();
  return (
    <View>
      <View style={{ height: 64, marginHorizontal: 8, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
        {who.coverUrl ? <Image source={{ uri: who.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: `${who.coverPos ?? 30}%`, left: "50%" }} cachePolicy="memory-disk" /> : null}
      </View>
      <View style={{ paddingHorizontal: 14, marginTop: -20 }}>
        <View style={{ alignSelf: "flex-start", borderRadius: 23, borderWidth: 2, borderColor: tokens.surface }}>
          <Face url={who.avatarUrl} pos={who.avatarPos} size={42} />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, marginTop: 6 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={14} weight="700" numberOfLines={1}>{who.name}</Text>
          {/* المعرّفُ لاتينيٌّ معزول: في سطرٍ عربيٍّ كان يُقرأ «ahmed@» */}
          {who.username ? <Text size={11} muted numberOfLines={1} style={{ writingDirection: "ltr", textAlign: "left", alignSelf: "flex-start", maxWidth: "100%" }}>{`\u2066@${who.username}\u2069`}</Text> : null}
        </View>
        {who.followers != null && who.following != null ? (
          <Text size={11} muted numberOfLines={1}>
            <Text size={12} weight="700">{who.followers}</Text> {t.followersLabel} · <Text size={12} weight="700">{who.following}</Text> {t.followingLabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/* ——————————————— 🆕 T765 — معاينةُ «مكتبتي» و«اكتشف» و«المجتمع» ——————————————— */

/**
 * **التصميمُ نفسُه على الصفحات الثلاث** (أحمد ٥ ديسمبر «١أ»، وأوصى به المراجعان): بطاقةُ معاينةٍ تُطوى فوق القوائم —
 * شريطُ تبويبات الصفحة بترتيبها وما ظهر منها (يُلمس تبويبٌ فتظهر صفوفُه هنا وفي قائمة الصفوف تحت)، ثمّ صفوفُ التبويب المختار
 * الظاهرةُ بملصقاتك. والإظهارُ والإخفاءُ بالمفتاح في القائمة كالرئيسيّة والملفّ — لا بابَ ثانٍ له هنا.
 * الملصقاتُ ملصقاتُك من كاش الرئيسيّة (`PreviewArt`) — المعاينةُ تُري الترتيبَ والشكل، لا محتوى كلِّ صفٍّ بعينه.
 */
export function PagePreview(props: React.ComponentProps<typeof PagePreviewInner>) {
  return (
    <NoTabletScale>
      <PagePreviewInner {...props} />
    </NoTabletScale>
  );
}

function PagePreviewInner({
  tabs,
  active,
  onActive,
  rails,
  art,
  open,
  onToggle,
  boxH = PV_H,
}: {
  tabs: { key: string; label: string }[];
  active: string;
  onActive: (k: string) => void;
  /** صفوفُ التبويب المختار الظاهرةُ بترتيبها — فارغةٌ لتبويبٍ بلا صفوفٍ تُخصَّص (يُرسم محتواه ملصقاتٍ) */
  rails: { key: string; label: string; icon: IconName }[];
  art?: PreviewArt;
  open: boolean;
  onToggle: () => void;
  boxH?: number;
}) {
  const { t, tokens, locale } = useApp();
  const w = WORDS[locale === "en" ? "en" : "ar"];
  const posters = art?.posters ?? [];
  return (
    <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, overflow: "hidden" }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={t.custPreview} hitSlop={4} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 12 }}>
        <Icon name="grid" size={13} color={tokens.muted} />
        <Text size={12} weight="600" muted numberOfLines={1} style={{ flex: 1 }}>{`${t.custPreview} · ${w.tabHint}`}</Text>
        <Text size={12} weight="700" color={tokens.accent}>{open ? w.fold : w.show}</Text>
        <Chevron open={open} />
      </Pressable>
      {/* شريطُ التبويبات خارجَ الطيّ كالخانات: يُختار منه التبويبُ والمعاينةُ مطويّة — بشكل شريط الصفحة نفسِه (خطٌّ تحت المختار) */}
      <View accessibilityRole="tablist" style={{ flexDirection: "row", marginHorizontal: 12, marginBottom: open ? 8 : 12, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
        {tabs.map((tb) => {
          const on = tb.key === active;
          return (
            <Pressable
              key={tb.key}
              onPress={() => onActive(tb.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flexGrow: 1, minHeight: 40, justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 4, paddingTop: 4, paddingBottom: 7, borderBottomWidth: 2, borderBottomColor: on ? tokens.accent : "transparent", marginBottom: -1 }}
            >
              <Text size={12.5} weight={on ? "700" : "500"} color={on ? tokens.fg : tokens.muted} numberOfLines={1}>{tb.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {open ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: boxH, marginHorizontal: 8, marginBottom: 8, borderRadius: radius.md, backgroundColor: tokens.bg, borderWidth: 1, borderColor: tokens.divider, overflow: "hidden" }}>
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
            <View style={{ padding: 10, gap: 10 }}>
              {rails.length ? (
                rails.map((r, i) => (
                  <View key={r.key} style={{ gap: 5 }}>
                    <Head icon={r.icon} label={r.label} note={t.allWord} />
                    <Posters density="comfortable" art={rotate(posters, i * 3)} />
                  </View>
                ))
              ) : (
                /* تبويبٌ بلا صفوفٍ تُخصَّص (المسلسلات في «مكتبتي» مثلاً): محتواه شبكةُ ملصقات كما في الصفحة */
                [0, 1, 2].map((n) => <Posters key={n} density="comfortable" art={rotate(posters, n * 4)} />)
              )}
            </View>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

/** تدويرُ الملصقات — كلُّ صفٍّ يبدأ من موضع، فلا تتكرّر الصفوفُ نفسُها تحت بعضها (للعين وحدها) */
function rotate(list: string[], by: number): string[] {
  if (!list.length) return list;
  const k = by % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}

/* ——————————————— القطعُ المشتركة ——————————————— */

function Face({ url, pos, size }: { url: string | null; pos: number | null; size: number }) {
  const { tokens } = useApp();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: `${pos ?? 50}%`, left: "50%" }} cachePolicy="memory-disk" /> : <Icon name="people" size={size * 0.6} color={tokens.muted} />}
    </View>
  );
}

function Head({ icon, label, note, lead }: { icon: string; label: string; note: string | null; /** R266 — رمزُ مبدّل العرض قبل «الكلّ» */ lead?: IconName }) {
  const { tokens } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon name={iconOr(icon, "list")} size={12} color={tokens.accent} />
      <Text size={12} weight="700" numberOfLines={1} style={{ flex: 1 }}>{label}</Text>
      {lead ? <Icon name={lead} size={13} color={tokens.accent} /> : null}
      {note ? <Text size={10} weight="600" color={tokens.accent} numberOfLines={1}>{note}</Text> : null}
    </View>
  );
}

/** شريطُ الأرقام كما في الرئيسيّة: القيمةُ فوق والاسمُ تحت — والملفُّ بلا قيمٍ (أسماءُ خلاياه وحدها) */
function StatsStrip({ items }: { items: { key: string; label: string; value: string | null }[] }) {
  const { tokens } = useApp();
  return (
    <View style={{ flexDirection: "row", borderRadius: 10, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface }}>
      {items.map((s, i) => (
        <View key={s.key} style={{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", gap: 1, paddingVertical: 7, paddingHorizontal: 2, borderStartWidth: i > 0 ? 1 : 0, borderStartColor: tokens.divider }}>
          {s.value != null ? <Text size={13} weight="800" numberOfLines={1}>{s.value}</Text> : null}
          <Text size={10} muted numberOfLines={1}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** صفُّ ملصقاتٍ مصغّرة — نحو ٤٠٪ من الحقيقيّ (١٠٠ · ١١٨ · ١٤٠)، فالفرقُ بين المقاسات يُرى لا يُقرأ */
function Posters({ density, art = [] }: { density: Density; art?: string[] }) {
  const { tokens } = useApp();
  const w = POSTER_W[density];
  return (
    <View style={{ flexDirection: "row", gap: 4, overflow: "hidden" }}>
      {Array.from({ length: 8 }, (_, n) => (
        <View key={n} style={{ width: w, height: Math.round(w * 1.5), borderRadius: 6, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
          <Art uri={art[n] ?? null} />
        </View>
      ))}
    </View>
  );
}

/** صورةٌ تملأ مستطيلَها — أو لا شيء فيبقى المستطيلُ كما كان */
function Art({ uri }: { uri: string | null }) {
  return uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={uri} /> : null;
}

/** سطران مضغوطان — صدرُهما ملصقٌ صغير أو مربّعُ موعد */
function Lines({ lead, art = [] }: { lead: "poster" | "chip"; art?: string[] }) {
  const { tokens } = useApp();
  return (
    <View style={{ gap: 4 }}>
      {[0, 1].map((n) => (
        <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 8, borderWidth: 1, borderColor: tokens.border, paddingVertical: 4, paddingHorizontal: 6 }}>
          {lead === "poster" ? (
            <View style={{ width: 20, height: 30, borderRadius: 4, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
              <Art uri={art[n] ?? null} />
            </View>
          ) : (
            <View style={{ width: 26, height: 26, borderRadius: 6, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.accent }} />
          )}
          <View style={{ width: n === 0 ? 140 : 100, height: 6, borderRadius: 3, backgroundColor: tokens.surface2 }} />
        </View>
      ))}
    </View>
  );
}

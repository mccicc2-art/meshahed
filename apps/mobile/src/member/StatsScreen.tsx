import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, View, type ViewInstance } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, downloadTo } from "../api";
import { File, Paths } from "expo-file-system";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Icon, type IconName } from "../icons";
import { radius } from "../theme";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { shell, type NativeRoot } from "../shell";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { haptic } from "../haptics";
import { span, afterPaint } from "../perfMarks";
import { usePullRefresh } from "../pullRefresh";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Sheet, useSheetWidth } from "../library/Sheet";
import { PosterCard } from "../library/PosterCard";
import { displayNameOf } from "@/core/people";
import { num, worksParts } from "@/core/i18n";
import type { MemberStatsPayload, MemberTaste, MemberTasteWork, MyStatsPayload, MyStatsRange } from "@/core/contracts/memberStats";
import { profileUrl } from "@/core/media";
import { Segmented } from "../library/ToolsSheet";
import { useHomeDoor } from "../homeDoor";
import { avatarSource } from "../avatarSource";
import { posterFor } from "../poster";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { matchVerdict } from "@/core/matchVerdict";
import { shareLink } from "../shareSheet";
import { tp, useLayout } from "../layout";

/**
 * ====== إحصاءاتُ العضو أصليّةً — Phase 11-N · N4 (٣٠ سبتمبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد (D-1192): «خلها اصلية»** — كانت آخرَ بابٍ ويبيٍّ في ملفّ الشخص (طبقةً فوقه — K3b). **الحمولةُ ما ترسمه صفحةُ
 * `/u/{username}/stats` حرفاً** (`GET /api/v1/profile/{username}/stats` فوق `lib/memberStatsCore.ts`)، **والشاشةُ ترسم ولا تصوغ**.
 *
 * 🔑 **ما في الويب كلُّه، بمقاسات التطبيق** (قاعدةُ ٢٢ سبتمبر: الميزاتُ تطابق لا البكسل):
 * - **بطاقةُ صاحبها**: ملصقاتُ ذوقه الثلاثة أرضيّةً تحت حجاب · صورتُه واسمُه وشاراتُه · متابِعوه · نبذتُه · **ووقتُ المشاهدة في
 *   الزاوية المقابلة** (D-721/D-724) · ثمّ خطُّ التمييز وشريطُ الأرقام الأربعة (مسلسلات · أفلام شوهدت · حلقات · تعليقات).
 * - **بطاقةُ الذوق** بخاناتها الستّ في عمودين: عنوانُ الخانة يفتح قائمتَها كاملةً حين تزيد على المعروض، وكلُّ صفٍّ يفتح أعمالَه
 *   (الملصقُ يفتح العملَ أصليّاً). أرضيّةُ كلِّ خانةٍ ملصقاتُها باهتة (D-649).
 * - **«أنت وهو»** (D-829) زرٌّ في طرف عنوان الذوق: النسبةُ مفتوحة، والتفصيلُ (تجتمعان · تفترقان · في مكتبته وليست عندك) للبلس
 *   (`PlusPreview`) — لغير المشترك يُرى باهتاً تحت بوّابته.
 * 🔒 الحسابُ الخاصُّ والحظرُ يقولان القفلَ صريحاً (الحارسُ SQL).
 *
 * 🆕 **D-1214 — وإحصائياتي أنا بالشاشة نفسِها** (طلبُ أحمد: «نفّذ الإحصائيات»): كانت `/stats` آخرَ بابٍ ويبيٍّ في «المكتبة»
 * والرئيسيّة وملفّي. **الوجهُ واحدٌ في الويب** (`AnalysisView` — «المختلفُ القارئُ لا الرسم»، D-145) **فهو واحدٌ هنا**: بلا
 * `username` تقرأ الشاشةُ `GET /api/v1/me/stats` وتزيد ما تزيده صفحتُها — **المدى في قائمة ⋯** (D-682: الكلّ · السنة · الشهر)
 * واسمُه تحت وقت المشاهدة، **وبابُ «تقاريرك» في الذيل** (D-796، ويفتح صفحتَه الويبيّة طبقةً)، **و«ذوقك»** بضمير صاحبها.
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);

export const memberStatsKey = (handle: string) => [`profile:${handle.toLowerCase()}:stats`] as const;

export const myStatsKey = (range: MyStatsRange) => ["me:stats", range] as const;

/** بلا `username` ⇐ إحصائياتي أنا (`/stats`)؛ ومعه ⇐ إحصاءاتُ العضو (`/u/{username}/stats`) */
export function StatsScreen({ username, from }: { username?: string; from: NativeRoot | "web" }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tier, width } = useLayout();
  const mine = username == null;
  /* المدى حالةٌ في الشاشة لا في الرابط: التطبيقُ لا يشارك روابطَ شاشاته، ولكلِّ مدًى مفتاحُه فالعودةُ إليه فوريّة من الكاش */
  const [range, setRange] = useState<MyStatsRange>("all");
  /* 🆕 D-1626 — مكانُ ⋯ حين فُتحت قائمةُ الفترة */
  const [rangeSheet, setRangeSheet] = useState<Anchor | null>(null);
  const dotsRef = useRef<ViewInstance>(null);
  const key = mine ? myStatsKey(range) : memberStatsKey(username ?? "");
  const q = useQuery({
    queryKey: key,
    queryFn: async () =>
      (await api<MemberStatsPayload & Partial<Pick<MyStatsPayload, "range_label">>>(mine ? `/api/v1/me/stats?range=${range}` : `/api/v1/profile/${encodeURIComponent(username ?? "")}/stats`)).data,
    staleTime: 5 * 60_000,
  });
  const d = q.data ?? null;
  const refresh = usePullRefresh([key], 0);

  const qc = useQueryClient();
  const [endOpen] = useState(() => span("stats.open", { cached: qc.getQueryData(key) ? 1 : 0 }));
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (!d || opened) return;
    setOpened(true);
    afterPaint(() => endOpen());
  }, [d, opened, endOpen]);

  /* 🆕 D-1611 — ضغطةٌ مطوّلةٌ على الرجوع ترجع إلى أوّل التبويب (`useHomeDoor`) */
  const home = useHomeDoor();
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const openTitle = useCallback(
    (kind: "tv" | "movie", id: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from } }),
    [router, from],
  );
  const openWeb = useCallback((path: string) => void shell.open(path, from === "web" ? undefined : { returnTo: from }), [from]);
  /* 🆕 D-1214 — مشاركتي: **رابطُ صفحة إحصاءاتي العامّة** (`/u/{username}/stats`). صورةُ البطاقة (`/api/share`) تحتاج وحدةً
     أصليّة (`expo-sharing`) لا تصل بتحديثٍ هوائيّ — تأتي مع أوّل بناءٍ أصليٍّ قادم؛ وبلا اسم مستخدمٍ لا رابطَ يُشارك فلا زرّ */
  const shareMine = useCallback(() => {
    const person = q.data?.person;
    const u = person?.username;
    if (!person || !u) return;
    /* 🆕 T647 — `loopztv.com/s/ahmed/stats`: بطاقةُ الملفّ تصل إلى واتساب الآيفون من مسار المشاركة القصير */
    const url = `${CONFIG.apiBase}${shortPath(`/u/${u}/stats`, { lang: locale })}`;
    /* 🆕 T650 — الرابطُ مرّةً واحدة (آيفون كان يرسله في النصّ وفي خانته — «2 Links»): وصفةُ صفحة العمل نفسُها */
    const title = `${t.statsPageTitle} — ${person.hide_name ? `@${u}` : displayNameOf(person, t.anonymousUser)}`;
    void shareLink(title, url).catch(() => {});
  }, [q.data, locale, t]);

  const [sheet, setSheet] = useState<null | { kind: "works"; title: string; works: MemberTasteWork[]; total: number; head?: { face?: string | null; sub?: string } } | { kind: "all"; key: keyof MemberTaste["all"] } | { kind: "match" }>(null);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* D-1624 — الشريطُ الواحد؛ 🆕 D-1214 — مشاركةٌ ثمّ ⋯ المدى في طرفه (لإحصاءاتي وحدَها — لا مدى للزائر) */}
      <View style={{ paddingTop: insets.top }}>
        <TopBar
          title={t.statsPageTitle}
          onBack={back}
          onBackLong={home}
          backLabel={t.closeLabel}
          end={
            mine ? (
              <>
                {d?.person.username ? <HeadBtn icon="share" label={t.shareLinkLabel} onPress={shareMine} /> : null}
                <HeadBtn
                  btnRef={dotsRef}
                  icon="dots"
                  label={t.statsRangeMenu}
                  onPress={() => {
                    haptic.pick();
                    measureAnchor(dotsRef.current, setRangeSheet);
                  }}
                />
              </>
            ) : undefined
          }
        />
      </View>

      {!d ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAGE_PAD }}>
            <Text muted style={{ textAlign: "center" }}>{q.error instanceof ApiError && q.error.status === 404 ? t.userNotFound : t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: PAGE_PAD, gap: 16 }}>
            <View style={{ height: 230, borderRadius: radius.card, backgroundColor: tokens.surface2 }} />
            <View style={{ height: 320, borderRadius: radius.card, backgroundColor: tokens.surface2 }} />
          </View>
        )
      ) : (
        <ScrollView refreshControl={refresh} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, paddingBottom: insets.bottom + 40, gap: GAP }}>
          {d.locked ? (
            <View style={{ marginTop: 20, padding: 20, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, alignItems: "center", gap: 8 }}>
              <Icon name="shield" size={24} color={tokens.muted} />
              <Text size={15} weight="700">{t.privateCoverTitle}</Text>
              <Text size={13} muted style={{ textAlign: "center" }}>{t.privateCoverHint}</Text>
            </View>
          ) : d.empty ? (
            <Text size={14} muted style={{ textAlign: "center", paddingVertical: 40 }}>{mine ? t.analysisEmpty : t.analysisEmptyOther}</Text>
          ) : (
            <>
              {/* 🆕 T644 «ج» — رأسٌ ثمّ كتلةُ الوقت ثمّ الأرقامُ ثمّ خاناتُ الذوق (🗑️ `HeroCard` و`TasteCard`: جدولان صارا خانات) */}
              {/* ↪️ T752 (الصورةُ المعتمدة v2-member-stats عموديّاً) — العمودان أفقياً وحده؛ عموديّاً عمودٌ واحدٌ كالجوال بعرض الصفحة */}
              {tier === "tabletLandscape" ? (
                /* 🆕 T730 (إحصائيات عضو على الآيباد — التصميمُ المعتمد) — **عمودان**: الرأسُ والوقتُ والأرقامُ في جهة البداية (ثلثُ العرض
                   تقريباً)، وخاناتُ الذوق بجانبها تأخذ الباقي — المكوّناتُ نفسُها بلا نسخة */
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 20 }}>
                  <View style={{ width: Math.round(Math.min(420, Math.max(300, width * 0.32))), gap: GAP }}>
                    <StatsHead d={d} onMatch={() => setSheet({ kind: "match" })} />
                    <TimeBlock d={d} rangeLabel={mine && range !== "all" ? (d.range_label ?? null) : null} />
                    <CountTiles d={d} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: GAP }}>
                    {d.taste ? <TasteCards d={d} mine={mine} onAll={(key) => setSheet({ kind: "all", key })} onWorks={(title, works, total, head) => setSheet({ kind: "works", title, works, total, head })} /> : null}
                  </View>
                </View>
              ) : (
                <>
                <StatsHead d={d} onMatch={() => setSheet({ kind: "match" })} />
                <TimeBlock d={d} rangeLabel={mine && range !== "all" ? (d.range_label ?? null) : null} />
                <CountTiles d={d} />
                {d.taste ? <TasteCards d={d} mine={mine} onAll={(key) => setSheet({ kind: "all", key })} onWorks={(title, works, total, head) => setSheet({ kind: "works", title, works, total, head })} /> : null}
                </>
              )}
            </>
          )}
          {/* 🆕 D-1366 — والبابُ شاشةٌ أصليّة (`ReportScreen`) لا صفحةُ ويب */}
          {/* 🆕 D-1214 — بابُ «تقاريرك» صفٌّ في الذيل لا رمزٌ ثالثٌ في الترويسة (D-796)، ورقاقةُ PLUS تقول ما يقوله الويب (D-803) */}
          {mine && !d.empty ? <ReportsDoor onPress={() => router.push({ pathname: "/reports", params: { from } })} /> : null}
        </ScrollView>
      )}

      {rangeSheet ? (
        /* 🆕 D-1626 — تنسدل من ⋯ (`DropMenu`) لا من أسفل الشاشة («١ب»)؛ الصحُّ على الفترة المختارة كما كان */
        <DropMenu
          anchor={rangeSheet}
          onClose={() => setRangeSheet(null)}
          rows={(
            [
              { key: "all", label: t.statsRangeAll },
              { key: "year", label: String(new Date().getUTCFullYear()) },
              { key: "month", label: t.statsRangeMonth },
            ] as const
          ).map((it) => ({
            key: it.key,
            label: it.label,
            icon: range === it.key ? ("check-line" as const) : undefined,
            tone: "accent" as const,
            selected: range === it.key,
            onPress: () => {
              setRangeSheet(null);
              if (it.key !== range) {
                haptic.pick();
                setRange(it.key);
              }
            },
          }))}
        />
      ) : null}
      {sheet?.kind === "all" && d?.taste ? <AllSheet taste={d.taste} start={sheet.key} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === "works" ? (
        <WorksSheet
          title={sheet.title}
          works={sheet.works}
          total={sheet.total}
          head={sheet.head}
          onClose={() => setSheet(null)}
          onTitle={(k, id) => {
            setSheet(null);
            openTitle(k, id);
          }}
        />
      ) : null}
      {sheet?.kind === "match" && d?.match ? (
        <MatchSheet
          d={d}
          onClose={() => setSheet(null)}
          onPlus={() => {
            setSheet(null);
            openWeb("/plus");
          }}
          onTitle={(k, id) => {
            setSheet(null);
            openTitle(k, id);
          }}
        />
      ) : null}
    </View>
  );
}

/** «١٢ ساعة» حتى اليوم، ثمّ «٣ يوم» — `fmtWatchTime` الويب بحرفه */
function fmtWatchTime(minutes: number, t: ReturnType<typeof useApp>["t"]) {
  const h = Math.round(minutes / 60);
  return h < 24 ? t.hours(h) : t.days(Math.floor(h / 24));
}

/* ——————————————————— بطاقةُ صاحبها ——————————————————— */

/** زرٌّ في ترويسة الشاشة — مقاسُ زرِّ الرجوع نفسِه (٤٠) */
function HeadBtn({ icon, label, onPress, btnRef }: { icon: IconName; label: string; onPress: () => void; btnRef?: React.RefObject<ViewInstance | null> }) {
  const { tokens } = useApp();
  return (
    <Pressable ref={btnRef} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => ({ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={20} color={tokens.fg} />
    </Pressable>
  );
}

/** بابُ «تقاريرك» — `Link` ذيل `/stats` في الويب بنصّه (D-796/D-803): أيقونةٌ · سطران (رقاقةُ PLUS سقطت في T540) */
function ReportsDoor({ onPress }: { onPress: () => void }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="chart" size={18} color={tokens.accent} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={14} weight="700">{en ? "Your reports" : "تقاريرك"}</Text>
        <Text size={12} muted style={{ marginTop: 2 }}>{en ? "Your week, month and year." : "أسبوعك وشهرك وسنتك."}</Text>
      </View>
      {/* 🗑️ T540 — رقاقةُ PLUS سقطت كما في الويب: «تقاريرك» صارت للجميع */}
    </Pressable>
  );
}

/* ——————————————————— 🆕 T644 — «ج» خانات (أحمد ٢٩ نوفمبر: «ماهي حيه ولا عصريه» ← «١ ج» ← «نفذ») ———————————————————
   **لماذا خانات**: البطاقتان كانتا جدولَين من نصٍّ أبيض ورقمٍ أصفر — كلُّ حقيقةٍ بوزن جارتها. الآن لكلِّ حقيقةٍ شكلُها: الوقتُ كتلةٌ
   بلون الهويّة تخرج منها ملصقاتُ ذوقه، والأرقامُ الأربعةُ خاناتٌ كبيرة، والأنواعُ حلقة، والسنواتُ أعمدة، والأسماءُ بأعمالها.
   **والأبوابُ لم تُفقد**: عنوانُ الخانة يفتح قائمتَها حين تزيد، وكلُّ صفٍّ يفتح أعمالَه، ورقاقةُ التطابق تفتح «أنت وهو» (D-829).
   **والخانةُ بلا بياناتٍ تغيب** (D-217) — وجارتُها تأخذ العرضَ كلَّه فلا يبقى ثقب. */

const GAP = 12;

/* 🗑️ T646 — `Tile` و`Pair` (خانتان متجاورتان لكلِّ قسم): الأقسامُ صارت بطاقاتٍ تضمّ أختين (`TasteCards`) */

/** رأسُ الصفحة: الوجهُ والاسمُ والمتابِعون، وفي الطرف رقاقةُ التطابق بحلقتها (بابُ «أنت وهو» — D-829) */
function StatsHead({ d, onMatch }: { d: MemberStatsPayload; onMatch: () => void }) {
  const { t, tokens, locale } = useApp();
  const name = displayNameOf(d.person, t.anonymousUser);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, overflow: "hidden", borderWidth: 1.5, borderColor: tokens.accent, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
          {!d.person.hide_name && d.person.avatar_url ? (
            <Image source={avatarSource(d.person.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <Icon name="people" size={20} color={tokens.muted} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <NameRow name={name}>
              <Text size={17} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
              {d.person.hide_name ? null : <IdentityBadges flags={identityFlags(d.person)} nameSize={17} />}
            </NameRow>
          </View>
          {d.person.followers != null ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 }}>
              <Icon name="people" size={13} color={tokens.muted} />
              <Text size={12} muted>{t.suggestFollowers(d.person.followers)}</Text>
            </View>
          ) : null}
        </View>
        {d.match ? (
          <Pressable onPress={onMatch} accessibilityRole="button" accessibilityLabel={`${num(d.match.pct, locale)}% ${t.tasteMatchLabel}`} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingStart: 6, paddingEnd: 12, borderRadius: radius.pill, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, opacity: pressed ? 0.7 : 1 })}>
            <MiniRing pct={d.match.pct} />
            <Text size={13} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{`${num(d.match.pct, locale)}%`}</Text>
            <Text size={12} muted>{t.tasteMatchShort}</Text>
          </Pressable>
        ) : null}
      </View>
      {/* 🗑️ T646 — النبذةُ تحت الرأس («عبارة البايو احذفها»): مكانُها الملفّ لا الإحصاءات */}
    </View>
  );
}

/** حلقةٌ صغيرة بنسبة التطابق — تبدأ من الأعلى وتدور مع عقارب الساعة */
function MiniRing({ pct, size = 22, stroke = 3.5 }: { pct: number; size?: number; stroke?: number }) {
  const { tokens } = useApp();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={tokens.surface2} strokeWidth={stroke} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={tokens.accent} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(c * Math.min(100, pct)) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </Svg>
  );
}

/** كتلةُ الوقت: لونُ الهويّة صلباً (تدرّج accent ← accent-2 من الثيم)، الرقمُ كبيرٌ والوحدةُ أصغر، وملصقاتُ ذوقه الثلاثة مروحةً في الطرف */
/** `rangeLabel` اسمُ الفترة حين لا تكون «كلّ الأوقات» — و`null` للكلّ: السطرُ «مجموع المشاهدة» وحدَه */
function TimeBlock({ d, rangeLabel }: { d: MemberStatsPayload; rangeLabel: string | null }) {
  const { t, tokens } = useApp();
  const H = 148;
  const time = fmtWatchTime(d.totals.minutes, t);
  /* الرقمُ قيمةٌ والكلمةُ وحدتُها («9» · «يوم») — نصٌّ لا يُقسم يُكتب كما هو */
  const m = /^([\d,]+)\s*(\D.*)$/.exec(time);
  const posters = d.hero_posters.slice(0, 3);
  /* الأوسطُ أكبرُ وفي المقدّمة، والجانبان مائلان خلفه — ترتيبُ الرسم: الجانبان ثمّ الأوسط */
  const fan = posters.length >= 3 ? [{ p: posters[1], x: 0, r: "-10deg" }, { p: posters[2], x: 76, r: "10deg" }, { p: posters[0], x: 36, r: "0deg", big: true }] : posters.map((p, i) => ({ p, x: i * 44, r: i ? "8deg" : "-4deg" }));
  return (
    <View style={{ height: H, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.accent }}>
      {/* بالنسبة لا بالقياس: يُرسم التدرّجُ من الإطار الأوّل بلا انتظار `onLayout` */}
      <Svg width="100%" height="100%" style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="tb" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={tokens.accent2} />
            <Stop offset="1" stopColor={tokens.accent} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tb)" />
      </Svg>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 18 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {m ? (
            /* «يوم» على منتصف ارتفاع الرقم لا على خطِّ أساسه («كلمة يوم تحتاج ترتفع») — مركزا الصندوقين، والرقمُ بلا ذيلٍ تحته */
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text size={m[1].length > 3 ? 44 : m[1].length > 2 ? 52 : 64} weight="800" color={tokens.onAccent} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ lineHeight: 76, fontVariant: ["tabular-nums"], flexShrink: 1 }}>{m[1]}</Text>
              <Text size={30} weight="800" color={tokens.onAccent} maxFontSizeMultiplier={1} style={{ marginTop: -6 }}>{m[2]}</Text>
            </View>
          ) : (
            <Text size={44} weight="800" color={tokens.onAccent} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{time}</Text>
          )}
          <Text size={13} weight="700" color={tokens.onAccent} numberOfLines={2} style={{ opacity: 0.75, marginTop: 2 }}>{rangeLabel ? `${t.statsTotalWatch} · ${rangeLabel}` : t.statsTotalWatch /* T646 «٢ب» */}</Text>
        </View>
        {fan.length ? (
          <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: 132, height: H }}>
            {fan.map((f) => {
              const pw = "big" in f && f.big ? 62 : 54;
              return (
                <Image
                  key={f.p}
                  source={posterFor(f.p, pw)}
                  style={{ position: "absolute", left: f.x /* يسارٌ فعليٌّ لا منطقيّ: الميلُ ثابتُ الإشارة فالمروحةُ واحدةٌ في الاتّجاهين */, top: (H - pw * 1.5) / 2 + ("big" in f && f.big ? -4 : 6), width: pw, height: pw * 1.5, borderRadius: 8, transform: [{ rotate: f.r }], borderWidth: 1, borderColor: "rgba(0,0,0,0.25)" }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** الأرقامُ الأربعة خاناتٍ ٢×٢: الرقمُ كبيرٌ في البداية، والرمزُ في مربّعٍ ملوّنٍ في الطرف، والاسمُ تحته */
function CountTiles({ d }: { d: MemberStatsPayload }) {
  const { t, tokens, locale } = useApp();
  const cells: { icon: IconName; value: number; label: string }[] = [
    { icon: "tv", value: d.totals.shows, label: t.statsCellShows },
    { icon: "film", value: d.totals.movies, label: t.statsCellMoviesWatched },
    { icon: "play", value: d.totals.episodes, label: t.statsCellEpisodesWatched },
    { icon: "comment", value: d.totals.reviews, label: t.statsCellComments },
  ];
  const tile = (c: (typeof cells)[number]) => (
    <View key={c.label} accessible accessibilityLabel={`${num(c.value, locale)} ${c.label}`} style={{ flex: 1, minWidth: 0, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 14, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <Text size={30} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1} style={{ flex: 1, minWidth: 0, lineHeight: 36, fontVariant: ["tabular-nums"] }}>{num(c.value, locale)}</Text>
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: tokens.accent + "1F", alignItems: "center", justifyContent: "center" }}>
          <Icon name={c.icon} size={17} color={tokens.accent} />
        </View>
      </View>
      <Text size={13} muted numberOfLines={1}>{c.label}</Text>
    </View>
  );
  return (
    <View style={{ gap: GAP }}>
      <View style={{ flexDirection: "row", gap: GAP }}>{cells.slice(0, 2).map(tile)}</View>
      <View style={{ flexDirection: "row", gap: GAP }}>{cells.slice(2).map(tile)}</View>
    </View>
  );
}

/* 🆕 T646 — كلُّ نافذةٍ تحمل صورها (وجوهٌ للناس، ملصقان لغيرهم)؛ وبطاقاتُ الشرائط والرقائق والأعمدة حلّت محلَّها «الأكثر» والوجوهُ (T790، أدناه) */

/** وجهُ شخصٍ مستدير: صورتُه من TMDB، وبلاها حرفاه الأوّلان */
function Face({ path, name, size }: { path?: string | null; name: string; size: number }) {
  const { tokens } = useApp();
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: tokens.muted + "2E" /* surface2 يذوب في الورقة */, alignItems: "center", justifyContent: "center" }}>
      {path ? (
        <Image source={profileUrl(path, size > 90 ? "h632" : "w185")} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
      ) : (
        <Text size={Math.round(size * 0.3)} weight="700" muted>{ini}</Text>
      )}
    </View>
  );
}

type OnAll = (key: keyof MemberTaste["all"], title: string) => void;
type OnWorks = (title: string, works: MemberTasteWork[], total: number, head?: { face?: string | null; sub?: string }) => void;

/* ——————————————————— 🆕 T790 — «الأكثر» ثمّ الوجوه (أحمد ٦ ديسمبر بلقطة: «القسم السفلي حسّن التصميم بحيث يظهر صور الممثلين»
   ثمّ «هذي الاثنين ممتازة، الكاردات فوق والممثلون تحت» ثمّ مراجعةُ وكيلٍ للمقاسات والمسافات ثمّ «نفذ») ———————————————————
   **لماذا**: الشريطان المكدّسان ورقائقُ اللغات تقول الجوابَ بعد قراءة أسطورة؛ والسؤالُ الذي يُسأل فعلاً «ما الأكثر؟». فصار لكلّ محورٍ
   بطاقةٌ تجيبه في نظرة: العنوانُ «النوع الأكثر»، ثمّ الاسمُ كبيراً، ثمّ قيمتُه وما بعده («٢٠٪ · ثم الدراما ١٧٪») — والبطاقةُ كلُّها تفتح
   القائمةَ الكاملة (`AllSheet`). والمخرجون والممثّلون صاروا شريطَي وجوهٍ يُسحبان، أوّلُهم بإطار الهويّة.
   🗑️ `StackBar` · `Legend` · رقائقُ اللغات والبلدان · عمودا الأسماء (T646) — حلّت محلَّها هذه.
   📐 المقاساتُ من مراجعة الوكيل: البطاقةُ ١٠٥ · الحشوةُ ١٢/١٤ · العنوانُ ١٣ · الاسمُ ١٨ بسطرين · القيمةُ ١٧ وما بعدها ١٢ في سطرٍ واحد،
   والارتفاعاتُ في الصفّ متساوية (سطرُ القيمة يُدفع إلى القاع). */

/** `next`/`nextValue` سطرُ ما بعده نصّان لا نصٌّ واحد: الاسمُ ينقطع بنقاطٍ إن ضاق والرقمُ يبقى، و«%» لا يقفز في سطرٍ عربيّ (مراجعةُ الوكيل ١ و٢).
 *  `say` ما يسمعه قارئُ الشاشة بوحدته («٨٢ عملًا» لا «٨٢») */
type Most = { key: "genres" | "decades" | "languages" | "countries"; label: string; name?: string; ltr?: boolean; value?: string; next?: string; nextValue?: string; say?: string; tone: "accent" | "accent2" };

/** بطاقةُ «الأكثر»: العنوانُ والسهمُ ثمّ الاسمُ ثمّ القيمةُ وما يليها — كلُّها بابُ القائمة الكاملة */
function MostCard({ m, onPress }: { m: Most; onPress: () => void }) {
  const { tokens, locale } = useApp();
  const tone = m.tone === "accent2" ? tokens.accent2 : tokens.accent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[m.label, m.name, m.say ?? m.value, m.next ? `${m.next} ${m.nextValue ?? ""}` : null].filter(Boolean).join(" · ")}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 105, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingVertical: 12, paddingHorizontal: 14, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text size={13} weight="500" muted numberOfLines={1} style={{ flex: 1, minWidth: 0, lineHeight: 18 }}>{m.label}</Text>
        {/* سهمُ «إلى الأمام» في طرف السطر: يسارٌ في العربيّة ويمينٌ في الإنجليزيّة */}
        <View style={{ transform: [{ rotate: locale === "ar" ? "90deg" : "-90deg" }] }}>
          <Icon name="chevron-down" size={16} color={tokens.muted} />
        </View>
      </View>
      <Text size={18} weight="800" numberOfLines={2} style={{ marginTop: 4, lineHeight: 24, writingDirection: m.ltr ? "ltr" : undefined, textAlign: "auto" }}>{m.name}</Text>
      {m.value ? (
        <View style={{ marginTop: "auto", paddingTop: 6, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Text size={17} weight="700" color={tone} style={{ lineHeight: 22, fontVariant: ["tabular-nums"] }}>{m.value}</Text>
          {m.next ? (
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 4 }}>
              <Text size={12} weight="500" muted numberOfLines={1} style={{ flexShrink: 1, minWidth: 0, lineHeight: 16 }}>{m.next}</Text>
              {m.nextValue ? <Text size={12} weight="700" muted style={{ flexShrink: 0, lineHeight: 16, fontVariant: ["tabular-nums"] }}>{m.nextValue}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/** شريطُ وجوه: العنوانُ و«الكل» ثمّ الوجوهُ تُسحب — الأوّلُ بإطار الهويّة، والوجهُ يفتح أعمالَه (أو القائمةَ إن لم تصل أعمالُه) */
function FaceRail({
  title,
  role,
  list,
  rows,
  where,
  onAll,
  onWorks,
}: {
  title: string;
  role: string;
  list: MemberTaste["all"]["actors"];
  rows: MemberTaste["actors"];
  where: string;
  onAll: () => void;
  onWorks: OnWorks;
}) {
  const { t, tokens } = useApp();
  const items = list.items.slice(0, 12);
  if (!items.length) return null;
  const byName = new Map(rows.map((r) => [r.name, r]));
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text size={16} weight="800" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{title}</Text>
        {list.total > 1 ? (
          <Pressable onPress={onAll} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${title} · ${t.allWord}`} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
            <Text size={13} weight="500" muted>{t.allWord}</Text>
          </Pressable>
        ) : null}
      </View>
      <ReadingRow contentContainerStyle={{ gap: 10 }}>
        {items.map((e, i) => {
          const row = byName.get(e.name);
          const count = e.unit ? `${e.value} ${e.unit}` : e.value;
          return (
            <Pressable
              key={e.name}
              onPress={() => (row && row.works.length ? onWorks(e.name, row.works, row.total, { face: e.face ?? null, sub: `${role} · ${count} ${where}` }) : onAll())}
              accessibilityRole="button"
              accessibilityLabel={`${e.name} · ${role} · ${count}`}
              style={({ pressed }) => ({ width: 76, alignItems: "center", opacity: pressed ? 0.7 : 1 })}
            >
              {/* الإطارُ في كلّ وجهٍ (شفّافٌ لغير الأوّل) فلا يختلف ارتفاعُ الصفّ ولا مقاسُ الوجه */}
              <View style={{ padding: 2, borderRadius: 34, borderWidth: 2, borderColor: i === 0 ? tokens.accent : "transparent" }}>
                <Face path={e.face} name={e.name} size={60} />
              </View>
              <Text size={12} weight="700" numberOfLines={2} style={{ marginTop: 6, textAlign: "center", lineHeight: 16 }}>{e.name}</Text>
              <Text size={11} muted numberOfLines={1} style={{ marginTop: 2 }}>{count}</Text>
            </Pressable>
          );
        })}
      </ReadingRow>
    </View>
  );
}

function TasteCards({ d, mine, onAll, onWorks }: { d: MemberStatsPayload; mine: boolean; onAll: OnAll; onWorks: OnWorks }) {
  const { t, tokens, locale } = useApp();
  const taste = d.taste!;
  const where = mine ? t.statsInMyLibrary : t.statsInHisLibrary;
  const [g1, g2] = taste.genres;
  const [y1, y2] = taste.decades;
  const [l1, l2] = taste.languages;
  const [c1, c2] = taste.countries;
  /* النسبُ والأعدادُ أرقامٌ لاتينيّة كبقيّة الخانات؛ و«ثم …» سطرٌ واحدٌ ينقطع بنقاطٍ إن ضاق */
  const pct = (n: number) => `${num(n, locale)}%`;
  const nowDecade = Math.floor(new Date().getFullYear() / 10) * 10;
  /* خادمٌ أقدم بلا `year` ⇒ تسميتُه كما هي */
  const decade = (y?: { label: string; year?: number }) => (y ? (y.year != null ? t.statsDecadeName(y.year, nowDecade) : y.label) : undefined);
  const works = (n: number) => {
    const p = worksParts(n, t, locale);
    return p.unit ? `${p.value} ${p.unit}` : p.value;
  };
  const most: Most[] = [
    { key: "genres", label: t.statsMostGenre, name: g1?.name, value: g1 ? pct(g1.pct) : undefined, next: g2 ? t.statsMostThen(g2.name) : undefined, nextValue: g2 ? pct(g2.pct) : undefined, tone: "accent" },
    { key: "decades", label: t.statsMostDecade, name: decade(y1), value: y1 ? pct(y1.pct) : undefined, next: y2 ? t.statsMostThen(decade(y2)!) : undefined, nextValue: y2 ? pct(y2.pct) : undefined, tone: "accent" },
    { key: "languages", label: t.statsMostLanguage, name: l1?.name, value: l1 ? num(l1.titles, locale) : undefined, say: l1 ? works(l1.titles) : undefined, next: l2 ? t.statsMostThen(l2.name) : undefined, nextValue: l2 ? num(l2.titles, locale) : undefined, tone: "accent2" },
    { key: "countries", label: t.statsMostCountry, name: c1?.name, value: c1 ? num(c1.titles, locale) : undefined, say: c1 ? works(c1.titles) : undefined, next: c2 ? t.statsMostThen(c2.name) : undefined, nextValue: c2 ? num(c2.titles, locale) : undefined, tone: "accent2" },
  ];
  /* بطاقةٌ بلا جوابٍ لا تُرسم؛ والصفُّ يبقى زوجاً فلا تمتدّ بطاقةٌ وحيدةٌ على العرض كلّه */
  const shown = most.filter((m) => m.name);
  const pairs: Most[][] = [];
  for (let i = 0; i < shown.length; i += 2) pairs.push(shown.slice(i, i + 2));
  const actors = taste.all.actors.items.length ? (
    <FaceRail title={t.tasteActors} role={t.tasteRoleActing} list={taste.all.actors} rows={taste.actors} where={where} onAll={() => onAll("actors", t.tasteActors)} onWorks={onWorks} />
  ) : null;
  const directors = taste.all.directors.items.length ? (
    <FaceRail title={t.tasteDirectors} role={t.tasteRoleDirecting} list={taste.all.directors} rows={taste.directors} where={where} onAll={() => onAll("directors", t.tasteDirectors)} onWorks={onWorks} />
  ) : null;

  return (
    <View style={{ gap: GAP }}>
      {pairs.map((pair) => (
        <View key={pair[0].key} style={{ flexDirection: "row", gap: GAP }}>
          {pair.map((m) => (
            <MostCard key={m.key} m={m} onPress={() => onAll(m.key, m.label)} />
          ))}
          {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
      {actors || directors ? (
        <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingVertical: 14, paddingHorizontal: 14 }}>
          {actors}
          {actors && directors ? <View style={{ height: 1, backgroundColor: tokens.divider, marginVertical: 14 }} /> : null}
          {directors}
        </View>
      ) : null}
    </View>
  );
}

/** ورقةُ «الكل» — للناس شبكةُ وجوهٍ بترتيبها وتبويبا المخرجين والممثّلين («٣ب»)؛ ولغيرهم صفوفٌ بملصقين وشريط («٤أ» · ٢) */
function AllSheet({ taste, start, onClose }: { taste: MemberTaste; start: keyof MemberTaste["all"]; onClose: () => void }) {
  const { t, tokens, locale } = useApp();
  const width = useSheetWidth(); /* T727 — عرضُ الورقة لا النافذة (الورقةُ ٦٤٠ على الآيباد، وعلى الجوال سواء) */
  const peopleKey = start === "directors" || start === "actors";
  const [tab, setTab] = useState<"directors" | "actors">(start === "actors" ? "actors" : "directors");
  const key = peopleKey ? tab : start;
  const list = taste.all[key];
  const titles: Record<keyof MemberTaste["all"], string> = { genres: t.tasteGenres, decades: t.tasteYears, languages: t.tasteLanguages, countries: t.tasteDiversity, directors: t.tasteDirectors, actors: t.tasteActors };
  const max = Math.max(1, ...list.items.map((e) => e.n ?? 0));
  const count = list.total > list.items.length ? t.entriesShownOf(num(list.items.length, locale), num(list.total, locale)) : num(list.total, locale);
  const cw = Math.floor((width - 40 - 2 * 12) / 3);
  return (
    <Sheet title={peopleKey ? t.tastePeople : titles[key]} onClose={onClose}>
      {peopleKey ? (
        <View style={{ marginBottom: 12 }}>
          <Segmented
            items={(["directors", "actors"] as const).filter((k) => taste.all[k].total > 0).map((k) => ({ id: k, label: titles[k], count: num(taste.all[k].total, locale) }))}
            value={tab}
            onChange={(v) => setTab(v as "directors" | "actors")}
          />
        </View>
      ) : null}
      <Text size={12} muted style={{ marginBottom: 10 }}>{count}</Text>
      <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
        {peopleKey ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 18, columnGap: 12 }}>
            {list.items.map((e, i) => (
              <View key={e.name} style={{ width: cw, alignItems: "center" }} accessible accessibilityLabel={`${i + 1}. ${e.name} · ${e.value}${e.unit ? ` ${e.unit}` : ""}`}>
                <View>
                  <Face path={e.face} name={e.name} size={Math.min(96, cw - 12)} />
                  <View style={{ position: "absolute", top: -2, end: -2, minWidth: 24, height: 24, paddingHorizontal: 5, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: i < 3 ? tokens.accent : tokens.surface2, borderWidth: 2, borderColor: tokens.bg }}>
                    <Text size={11} weight="800" color={i < 3 ? tokens.onAccent : tokens.fg} style={{ fontVariant: ["tabular-nums"] }}>{String(i + 1)}</Text>
                  </View>
                </View>
                <Text size={12} weight="700" numberOfLines={2} style={{ marginTop: 6, textAlign: "center", lineHeight: 16 }}>{e.name}</Text>
                <Text size={11} weight="700" color={tokens.accent} style={{ marginTop: 2 }}>{e.unit ? `${e.value} ${e.unit}` : e.value}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {list.items.map((e, i) => (
              <View key={e.name} style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessible accessibilityLabel={`${i + 1}. ${e.name} · ${e.value}`}>
                <Text size={13} weight="700" color={i < 3 ? tokens.accent : tokens.muted} style={{ width: 20, fontVariant: ["tabular-nums"] }}>{String(i + 1)}</Text>
                <View style={{ width: 58, height: 52 }}>
                  {(e.imgs ?? []).slice(0, 2).reverse().map((p, j, arr) => (
                    <Image key={p} source={posterFor(p, 36)} style={{ position: "absolute", top: arr.length > 1 && j === 0 ? 0 : 2, start: arr.length > 1 && j === 0 ? 20 : 0, width: 34, height: 51, borderRadius: 6, borderWidth: 1, borderColor: tokens.bg }} contentFit="cover" cachePolicy="memory-disk" />
                  ))}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Text size={14} weight="700" numberOfLines={1} style={{ writingDirection: e.ltr ? "ltr" : undefined }}>{e.name}</Text>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: tokens.surface2, overflow: "hidden" }}>
                    <View style={{ width: `${Math.max(4, ((e.n ?? 0) / max) * 100)}%`, height: "100%", borderRadius: 3, backgroundColor: tokens.accent }} />
                  </View>
                </View>
                <Text size={13} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{e.unit ? `${e.value} ${e.unit}` : e.value}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

/** ورقةُ أعمال صفّ: رأسٌ بالوجه (للناس) والاسم وسطرِ عددها، ثمّ الملصقاتُ بالسنة وتقييمِ صاحب المكتبة («٤أ» · ٣) */
function WorksSheet({
  title,
  works,
  total,
  head,
  onClose,
  onTitle,
}: {
  title: string;
  works: MemberTasteWork[];
  total: number;
  head?: { face?: string | null; sub?: string };
  onClose: () => void;
  onTitle: (k: "tv" | "movie", id: number) => void;
}) {
  const { t, tokens, locale } = useApp();
  const width = useSheetWidth(); /* T727 — عرضُ الورقة لا النافذة (الورقةُ ٦٤٠ على الآيباد، وعلى الجوال سواء) */
  const cols = 3;
  const gap = 10;
  const w = Math.floor((width - 40 - gap * (cols - 1)) / cols);
  return (
    <Sheet
      title={title}
      onClose={onClose}
      /* للناس رأسٌ بالوجه والاسم وسطرِ عددها مكانَ سطر العنوان؛ ولغيرهم العنوانُ كما هو وسطرُه تحته */
      header={
        head?.face !== undefined ? (
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ borderRadius: 32, borderWidth: 2, borderColor: tokens.accent, padding: 2 }}>
              <Face path={head.face} name={title} size={52} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size={18} weight="800" numberOfLines={1}>{title}</Text>
              {head.sub ? <Text size={12} muted numberOfLines={1} style={{ marginTop: 2 }}>{head.sub}</Text> : null}
            </View>
          </View>
        ) : undefined
      }
    >
      {head?.face === undefined ? (
        <Text size={12} muted style={{ marginBottom: 10 }}>
          {head?.sub ?? num(total, locale)}
        </Text>
      ) : null}
      {total > works.length ? <Text size={12} muted style={{ marginBottom: 10 }}>{t.worksShownOf(num(works.length, locale), num(total, locale))}</Text> : null}
      <ScrollView style={{ maxHeight: 540 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap, rowGap: 14 }}>
          {works.map((x) => (
            <View key={`${x.mediaType}-${x.tmdbId}`} style={{ width: w }}>
              <PosterCard
                item={{ key: `${x.mediaType}-${x.tmdbId}`, kind: x.mediaType, id: x.tmdbId, title: x.title, posterPath: x.poster, progress: 0, completed: false, dropped: false, stars: x.rating ?? undefined }}
                width={w}
                marquee={false}
                onPress={(it) => onTitle(it.kind, it.id)}
              />
              {x.year ? <Text size={11} muted style={{ marginTop: 4, fontVariant: ["tabular-nums"] }}>{String(x.year)}</Text> : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

/* ——————————————————— «أنت وهو» («٤أ» · ٤) ——————————————————— */

/** حلقةٌ كبيرة بالنسبة — `MiniRing` بمقاسٍ أكبر */
function MatchSheet({
  d,
  onClose,
  onPlus,
  onTitle,
}: {
  d: MemberStatsPayload;
  onClose: () => void;
  onPlus: () => void;
  onTitle: (k: "tv" | "movie", id: number) => void;
}) {
  const { t, tokens, locale, me } = useApp();
  const m = d.match!;
  const ar = locale !== "en";
  const name = displayNameOf(d.person, t.anonymousUser);
  const [sharing, setSharing] = useState(false);
  const [shareErr, setShareErr] = useState(false);
  async function shareMatch() {
    if (sharing || !d.person.username) return;
    setSharing(true);
    setShareErr(false);
    try {
      for (const f of Paths.cache.list()) {
        if (f instanceof File && f.name.startsWith("loopz-match-")) f.delete();
      }
      const file = new File(Paths.cache, `loopz-match-${Date.now()}.png`);
      await downloadTo(`/api/v1/me/match-card/image?u=${encodeURIComponent(d.person.username)}`, file);
      const Sharing = await import("expo-sharing");
      if (!(await Sharing.isAvailableAsync())) throw new Error("sharing unavailable");
      await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: ar ? "شارك التطابق" : "Share the match" });
    } catch {
      setShareErr(true);
    } finally {
      setSharing(false);
    }
  }
  const maxShared = Math.max(1, ...m.shared.flatMap((r) => [r.mine, r.theirs]));
  const avatar = (url: string | null | undefined, label: string, ring: string) => (
    <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: ring, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
      {url ? <Image source={avatarSource(url)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Text size={14} weight="800">{label}</Text>}
    </View>
  );
  const locked = (
    <View>
      {m.shared.length ? (
        <View style={{ marginTop: 22 }}>
          <Text size={15} weight="800">{ar ? "تجتمعان على" : "You both watch"}</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6, marginBottom: 8 }}>
            <Text size={12} weight="700" color={tokens.accent}>{ar ? "أنت" : "You"}</Text>
            <Text size={12} muted numberOfLines={1}>{name}</Text>
          </View>
          <View style={{ gap: 14 }}>
            {m.shared.map((r) => (
              <View key={r.name} style={{ gap: 6 }}>
                <Text size={13} weight="700" style={{ textAlign: "center" }}>{r.name}</Text>
                {/* شريطان متقابلان من الوسط: نصيبُك نحو البداية بلون الهويّة، ونصيبُه نحو النهاية رماديّاً */}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text size={12} weight="700" color={tokens.accent} style={{ width: 40, fontVariant: ["tabular-nums"] }}>{`${num(r.mine, locale)}%`}</Text>
                  <View style={{ flex: 1, flexDirection: "row", justifyContent: "flex-end" }}>
                    <View style={{ width: `${(r.mine / maxShared) * 100}%`, height: 10, borderRadius: 5, backgroundColor: tokens.accent }} />
                  </View>
                  <View style={{ width: 2 }} />
                  <View style={{ flex: 1, flexDirection: "row" }}>
                    <View style={{ width: `${(r.theirs / maxShared) * 100}%`, height: 10, borderRadius: 5, backgroundColor: tokens.muted }} />
                  </View>
                  {/* المحاذاةُ بالحاوية لا بـ`textAlign` (أندرويد لا يقلبه في RTL — كـ`SideDrawer`) */}
                  <View style={{ width: 40, alignItems: "flex-end" }}>
                    <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{`${num(r.theirs, locale)}%`}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {m.apart.length ? (
        <View style={{ marginTop: 22 }}>
          <Text size={15} weight="800" style={{ marginBottom: 10 }}>{ar ? "وتفترقان في" : "Where you differ"}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {m.apart.map((r) => (
              <View key={r.name} style={{ maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: tokens.surface2 }}>
                <Text size={13} weight="700">{r.name}</Text>
                <Text size={12} weight="700" color={tokens.accent}>{`${ar ? "أنت" : "You"} ${num(r.mine, locale)}%`}</Text>
                <Text size={12} muted numberOfLines={1} style={{ flexShrink: 1 }}>{`${name} ${num(r.theirs, locale)}%`}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {m.picks.length ? (
        <View style={{ marginTop: 24 }}>
          <Text size={15} weight="800" style={{ marginBottom: 10 }}>{ar ? "في مكتبته وليست عندك" : "In their library, not yours"}</Text>
          <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {m.picks.map((p) => (
              <PosterCard
                key={`${p.media_type}-${p.tmdb_id}`}
                item={{ key: `${p.media_type}-${p.tmdb_id}`, kind: p.media_type, id: p.tmdb_id, title: p.title, posterPath: p.poster_path, progress: 0, completed: false, dropped: false }}
                width={120}
                marquee={false}
                onPress={(it) => onTitle(it.kind, it.id)}
              />
            ))}
          </ReadingRow>
        </View>
      ) : null}
    </View>
  );
  return (
    <Sheet title={ar ? `أنت و${name}` : `You and ${name}`} onClose={onClose}>
      <ScrollView style={{ maxHeight: 600 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
        {/* الرأس: الصورتان متداخلتان، ثمّ الحلقةُ بالنسبة، ثمّ الحكم */}
        <View style={{ alignItems: "center" }}>
          <View style={{ flexDirection: "row" }}>
            {avatar(me?.avatar_url, ar ? "أنت" : "You", tokens.border)}
            <View style={{ marginStart: -14 }}>{avatar(d.person.hide_name ? null : d.person.avatar_url, name.slice(0, 1), tokens.accent)}</View>
          </View>
          <View style={{ marginTop: 14, alignItems: "center", justifyContent: "center" }}>
            <MiniRing pct={m.pct} size={132} stroke={12} />
            <View style={{ position: "absolute" }}>
              <Text size={34} weight="800" style={{ fontVariant: ["tabular-nums"] }}>{`${num(m.pct, locale)}%`}</Text>
            </View>
          </View>
          <Text size={22} weight="800" style={{ marginTop: 12, textAlign: "center" }}>{matchVerdict(m.pct, ar ? "ar" : "en")}</Text>
          <Text size={12} muted style={{ marginTop: 6, textAlign: "center" }}>
            {ar ? "محسوبٌ من حصص الأنواع في مكتبتيكما — لا من الأعمال نفسها." : "Measured from the genre mix of both libraries — not the titles themselves."}
          </Text>
        </View>
        {d.person.username ? (
          <View style={{ marginTop: 14, gap: 6 }}>
            <Button size="sm" variant="ghost" label={ar ? "شارك التطابق" : "Share the match"} busy={sharing} onPress={() => void shareMatch()} />
            {shareErr ? <Text size={12} muted>{t.shareFailed}</Text> : null}
          </View>
        ) : null}
        {m.plus ? (
          locked
        ) : (
          /* 🔒 `PlusPreview`: التفصيلُ يُرى باهتاً تحت بوّابة البلس — لا ضبابيّةَ في التطبيق فالخفوتُ يقوم مقامها */
          <View style={{ marginTop: 4 }}>
            <View pointerEvents="none" style={{ opacity: 0.18, maxHeight: 300, overflow: "hidden" }}>{locked}</View>
            <View style={{ alignItems: "center", gap: 8, marginTop: 16 }}>
              <Icon name="star" size={24} color={tokens.accent} />
              <Text size={15} weight="700" style={{ textAlign: "center" }}>{t.plusGateTitle}</Text>
              <Button size="sm" label={t.plusLearnMore} onPress={onPlus} />
            </View>
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

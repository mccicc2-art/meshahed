import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, Share, View, useWindowDimensions, type ViewInstance } from "react-native";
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
import { haptic } from "../haptics";
import { span, afterPaint } from "../perfMarks";
import { usePullRefresh } from "../pullRefresh";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Sheet } from "../library/Sheet";
import { PosterCard } from "../library/PosterCard";
import { displayNameOf } from "@/core/people";
import { num, worksParts } from "@/core/i18n";
import type { MemberStatsPayload, MemberTasteEntry, MemberTasteList, MemberTasteWork, MyStatsPayload, MyStatsRange } from "@/core/contracts/memberStats";
import { useHomeDoor } from "../homeDoor";
import { avatarSource } from "../avatarSource";
import { posterFor } from "../poster";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { matchVerdict } from "@/core/matchVerdict";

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
const PAGE_PAD = 16;

export const memberStatsKey = (handle: string) => [`profile:${handle.toLowerCase()}:stats`] as const;

export const myStatsKey = (range: MyStatsRange) => ["me:stats", range] as const;

/** بلا `username` ⇐ إحصائياتي أنا (`/stats`)؛ ومعه ⇐ إحصاءاتُ العضو (`/u/{username}/stats`) */
export function StatsScreen({ username, from }: { username?: string; from: NativeRoot | "web" }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
    const u = q.data?.person.username;
    if (!u) return;
    const url = `${CONFIG.apiBase}/u/${u}/stats`;
    void Share.share({ message: url, url }).catch(() => {});
  }, [q.data]);

  const [sheet, setSheet] = useState<null | { kind: "works"; title: string; works: MemberTasteWork[]; total: number } | { kind: "all"; title: string; all: MemberTasteList } | { kind: "match" }>(null);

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
              <StatsHead d={d} onMatch={() => setSheet({ kind: "match" })} />
              <TimeBlock d={d} rangeLabel={d.range_label || t.statsAllTime} />
              <CountTiles d={d} />
              {d.taste ? <TasteBento d={d} onAll={(title, all) => setSheet({ kind: "all", title, all })} onWorks={(title, works, total) => setSheet({ kind: "works", title, works, total })} /> : null}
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
      {sheet?.kind === "all" ? (
        <Sheet title={sheet.title} onClose={() => setSheet(null)}>
          <Text size={12} muted style={{ marginBottom: 10 }}>
            {sheet.all.total > sheet.all.items.length ? t.entriesShownOf(num(sheet.all.items.length, locale), num(sheet.all.total, locale)) : num(sheet.all.total, locale)}
          </Text>
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
            {sheet.all.items.map((e) => (
              <EntryFace key={e.name} e={e} />
            ))}
          </ScrollView>
        </Sheet>
      ) : null}
      {sheet?.kind === "works" ? (
        <WorksSheet
          title={sheet.title}
          works={sheet.works}
          total={sheet.total}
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

/** خانةٌ واحدة — السطحُ والحدُّ والزاويةُ من النظام؛ العنوانُ يفتح «الكل» حين يزيد على المعروض */
function Tile({ title, all, shown, onAll, children, style }: { title: string; all?: MemberTasteList; shown?: number; onAll?: (title: string, all: MemberTasteList) => void; children: React.ReactNode; style?: object }) {
  const { tokens } = useApp();
  const opens = !!(all && onAll && all.total > (shown ?? 0));
  return (
    <View style={[{ flex: 1, minWidth: 0, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 14 }, style]}>
      <Pressable onPress={opens ? () => onAll!(title, all!) : undefined} disabled={!opens} accessibilityRole={opens ? "button" : undefined} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", opacity: pressed ? 0.7 : 1 })}>
        <Text size={13} weight="700" muted>{title}</Text>
        {opens ? <Icon name="list" size={12} color={tokens.muted} /> : null}
      </Pressable>
      {children}
    </View>
  );
}

/** صفٌّ من خانتين، والوحيدةُ تأخذ العرضَ كلَّه */
function Pair({ children }: { children: React.ReactNode }) {
  const kids = React.Children.toArray(children).filter(Boolean);
  if (!kids.length) return null;
  return <View style={{ flexDirection: "row", gap: GAP }}>{kids}</View>;
}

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
      {d.person.bio ? <Text autoDir size={13} numberOfLines={2} style={{ lineHeight: 18 }}>{d.person.bio}</Text> : null}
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
function TimeBlock({ d, rangeLabel }: { d: MemberStatsPayload; rangeLabel: string }) {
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
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text size={m[1].length > 3 ? 44 : m[1].length > 2 ? 52 : 64} weight="800" color={tokens.onAccent} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ lineHeight: 76, fontVariant: ["tabular-nums"], flexShrink: 1 }}>{m[1]}</Text>
              <Text size={30} weight="800" color={tokens.onAccent} maxFontSizeMultiplier={1}>{m[2]}</Text>
            </View>
          ) : (
            <Text size={44} weight="800" color={tokens.onAccent} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{time}</Text>
          )}
          <Text size={13} weight="700" color={tokens.onAccent} numberOfLines={2} style={{ opacity: 0.75, marginTop: 2 }}>{`${t.statWatchTime} · ${rangeLabel}`}</Text>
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

/** حلقةُ الأنواع: الأوّلُ بلون الهويّة، والثاني بـ`accent-2`، و«أخرى» رماديّة — بفواصلَ صغيرة بين الأقواس */
function Donut({ parts, size = 112, stroke = 16 }: { parts: { pct: number; color: string }[]; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = parts.filter((p) => p.pct > 0).length > 1 ? 2.5 : 0;
  /* البداياتُ محسوبةٌ قبل الرسم — لا متغيّرَ يُعاد إسنادُه أثناءه */
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, q) => a + (c * q.pct) / 100, 0));
  return (
    <Svg width={size} height={size}>
      {parts.map((p, i) => {
        const len = Math.max(0, (c * p.pct) / 100 - gap);
        const off = starts[i];
        return len > 0 ? (
          <Circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={p.color} strokeWidth={stroke} fill="none" strokeDasharray={`${len} ${c}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null;
      })}
    </Svg>
  );
}

function TasteBento({
  d,
  onAll,
  onWorks,
}: {
  d: MemberStatsPayload;
  onAll: (title: string, all: MemberTasteList) => void;
  onWorks: (title: string, works: MemberTasteWork[], total: number) => void;
}) {
  const { t, tokens, locale } = useApp();
  const { width } = useWindowDimensions();
  const taste = d.taste!;
  /* «أخرى» من الخادم (T644)؛ خادمٌ أقدم لا يرسلها فتُطرح هنا — النسبُ نفسُها التي يرسلها */
  const rest = (rows: { pct: number }[], k: "genres" | "decades") => taste.rest?.[k] ?? (rows.length ? Math.max(0, 100 - rows.reduce((a, r) => a + r.pct, 0)) : 0);
  const gRest = rest(taste.genres, "genres");
  const dRest = rest(taste.decades, "decades");
  const works = (n: number) => {
    const p = worksParts(n, t, locale);
    return p.unit ? `${p.value} ${p.unit}` : p.value;
  };
  const genreColors = [tokens.accent, tokens.accent2];

  const genres = taste.genres.length ? (
    <Tile key="g" title={t.tasteGenres} all={taste.all.genres} shown={taste.genres.length} onAll={onAll}>
      <View style={{ alignItems: "center", marginVertical: 10 }}>
        <Donut parts={[...taste.genres.map((g, i) => ({ pct: g.pct, color: genreColors[i] ?? tokens.accent })), { pct: gRest, color: tokens.muted + "59" }]} />
        <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: "center", justifyContent: "center" }}>
          <Text size={20} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{`${taste.genres[0].pct}%`}</Text>
          <Text size={11} muted numberOfLines={1} style={{ maxWidth: 70 }}>{taste.genres[0].name}</Text>
        </View>
      </View>
      <View style={{ gap: 6 }}>
        {taste.genres.map((g, i) => (
          <Pressable key={g.name} disabled={!g.works.length} onPress={() => onWorks(g.name, g.works, g.total)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: genreColors[i] ?? tokens.accent }} />
            <Text size={13} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{g.name}</Text>
            <Text size={13} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{`${g.pct}%`}</Text>
          </Pressable>
        ))}
        {gRest > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tokens.muted + "59" }} />
            <Text size={13} muted numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{t.tasteOther}</Text>
            <Text size={13} weight="700" muted style={{ fontVariant: ["tabular-nums"] }}>{`${gRest}%`}</Text>
          </View>
        ) : null}
      </View>
    </Tile>
  ) : null;

  /* الأعمدة: الأعلى بطول الخانة والباقي بنسبته منه؛ «أخرى» رماديّةٌ لا تُفتح */
  const cols = [
    ...taste.decades.map((x) => ({ key: x.label, label: x.year != null ? String(x.year) : x.label, ltr: x.year != null, pct: x.pct, on: true, works: x.works, total: x.total, name: x.label })),
    ...(dRest > 0 && taste.decades.length ? [{ key: "rest", label: t.tasteOther, ltr: false, pct: dRest, on: false, works: [] as MemberTasteWork[], total: 0, name: t.tasteOther }] : []),
  ];
  const maxPct = Math.max(1, ...cols.map((c) => c.pct));
  const BAR_H = 118;
  const decades = taste.decades.length ? (
    <Tile key="d" title={t.tasteYears} all={taste.all.decades} shown={taste.decades.length} onAll={onAll}>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", marginTop: 12, minHeight: BAR_H + 44 }}>
        {cols.map((c) => (
          <Pressable key={c.key} disabled={!c.works.length} onPress={() => onWorks(c.name, c.works, c.total)} accessibilityLabel={`${c.name} ${c.pct}%`} style={({ pressed }) => ({ width: 48, alignItems: "center", gap: 4, opacity: pressed ? 0.7 : 1 })}>
            <Text size={12} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{`${c.pct}%`}</Text>
            <View style={{ width: 34, height: Math.max(8, (BAR_H * c.pct) / maxPct), borderRadius: 10, backgroundColor: c.on ? tokens.accent : tokens.muted + "59" /* «أخرى» رماديٌّ ٣٥٪ — surface2 فوق السطح لا يُرى */ }} />
            <Text size={11} muted numberOfLines={1} style={{ writingDirection: c.ltr ? "ltr" : undefined, fontVariant: ["tabular-nums"] }}>{c.label}</Text>
          </Pressable>
        ))}
      </View>
    </Tile>
  ) : null;

  /** خانةُ «الأعلى ثمّ الثاني»: اللغاتُ والتنوّع */
  const topTile = (key: "languages" | "countries", title: string, rows: { name: string; titles: number; works: MemberTasteWork[]; total: number }[]) =>
    rows.length ? (
      <Tile key={key} title={title} all={taste.all[key]} shown={rows.length} onAll={onAll}>
        <Pressable disabled={!rows[0].works.length} onPress={() => onWorks(rows[0].name, rows[0].works, rows[0].total)} style={({ pressed }) => ({ marginTop: 8, opacity: pressed ? 0.7 : 1 })}>
          <Text size={20} weight="800" numberOfLines={2} style={{ lineHeight: 24 }}>{rows[0].name}</Text>
          <Text size={14} weight="700" color={tokens.accent} style={{ marginTop: 2 }}>{works(rows[0].titles)}</Text>
        </Pressable>
        {rows[1] ? (
          <Pressable disabled={!rows[1].works.length} onPress={() => onWorks(rows[1].name, rows[1].works, rows[1].total)} style={({ pressed }) => ({ marginTop: 6, opacity: pressed ? 0.7 : 1 })}>
            <Text size={12} muted numberOfLines={1}>{`${rows[1].name} · ${works(rows[1].titles)}`}</Text>
          </Pressable>
        ) : null}
      </Tile>
    ) : null;

  /* الأسماءُ في صفٍّ واحد: المخرجون ثمّ الممثّلون، لكلٍّ ملصقُ أوّلِ أعماله ودورُه؛ أربعُ خاناتٍ ثابتة العرض */
  const people = [
    ...taste.directors.map((p) => ({ ...p, role: t.tasteRoleDirecting })),
    ...taste.actors.map((p) => ({ ...p, role: t.tasteRoleActing })),
  ].slice(0, 4);
  const cardW = Math.floor((width - PAGE_PAD * 2 - 28 - 2 - 10 * 3) / 4); /* الحشوةُ ٢٨ والحدّان ٢ */
  const moreDirectors = taste.all.directors.total > taste.directors.length;
  const moreActors = taste.all.actors.total > taste.actors.length;
  const moreLink = (label: string, title: string, all: MemberTasteList) => (
    <Pressable key={label} onPress={() => onAll(title, all)} hitSlop={6} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.7 : 1 })}>
      <Text size={12} muted>{label}</Text>
      <Icon name="list" size={12} color={tokens.muted} />
    </Pressable>
  );

  return (
    <View style={{ gap: GAP }}>
      <Pair>
        {genres}
        {decades}
      </Pair>
      <Pair>
        {topTile("languages", t.tasteLanguages, taste.languages)}
        {topTile("countries", t.tasteDiversity, taste.countries)}
      </Pair>
      {people.length ? (
        <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 14 }}>
          <Text size={13} weight="700" muted numberOfLines={1}>{t.tastePeople}</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            {people.map((p) => (
              <Pressable key={`${p.role}-${p.name}`} disabled={!p.works.length} onPress={() => onWorks(p.name, p.works, p.total)} accessibilityLabel={`${p.name} · ${p.role} · ${works(p.titles)}`} style={({ pressed }) => ({ width: cardW, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: cardW, height: Math.round(cardW * 1.5), borderRadius: 10, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                  {p.works[0]?.poster ? (
                    <Image source={posterFor(p.works[0].poster, cardW)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
                  ) : (
                    <Icon name="film" size={20} color={tokens.muted} />
                  )}
                </View>
                <Text size={12} weight="700" numberOfLines={1} style={{ marginTop: 6 }}>{p.name}</Text>
                <Text size={11} muted numberOfLines={1}>{`${p.role} · ${works(p.titles)}`}</Text>
              </Pressable>
            ))}
          </View>
          {/* البابان في الذيل لا في الرأس: ثلاثةُ نصوصٍ في سطرٍ واحد كانت تقصّ العنوان */}
          {moreDirectors || moreActors ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 12 }}>
              {moreDirectors ? moreLink(t.tasteAllDirectors, t.tasteDirectors, taste.all.directors) : null}
              {moreActors ? moreLink(t.tasteAllActors, t.tasteActors, taste.all.actors) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** صفُّ اسمٍ وقيمته — `TasteRow` الويب: الاسمُ يُقصّ والقيمةُ بلون التمييز في الطرف */
function EntryFace({ e }: { e: MemberTasteEntry }) {
  const { tokens } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      <Text size={14} numberOfLines={1} style={{ flex: 1, minWidth: 0, writingDirection: e.ltr ? "ltr" : undefined }}>{e.name}</Text>
      <Text size={14} weight="600" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>
        {e.value}
        {e.unit ? <Text size={14} muted>{` ${e.unit}`}</Text> : null}
      </Text>
    </View>
  );
}

function WorksSheet({
  title,
  works,
  total,
  onClose,
  onTitle,
}: {
  title: string;
  works: MemberTasteWork[];
  total: number;
  onClose: () => void;
  onTitle: (k: "tv" | "movie", id: number) => void;
}) {
  const { t, locale } = useApp();
  const { width } = useWindowDimensions();
  const cols = 3;
  const gap = 10;
  const w = Math.floor((width - 40 - gap * (cols - 1)) / cols);
  return (
    <Sheet title={title} onClose={onClose}>
      <Text size={12} muted style={{ marginBottom: 10 }}>
        {total > works.length ? t.worksShownOf(num(works.length, locale), num(total, locale)) : num(total, locale)}
      </Text>
      <ScrollView style={{ maxHeight: 540 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
          {works.map((x) => (
            <PosterCard
              key={`${x.mediaType}-${x.tmdbId}`}
              item={{ key: `${x.mediaType}-${x.tmdbId}`, kind: x.mediaType, id: x.tmdbId, title: x.title, posterPath: x.poster, progress: 0, completed: false, dropped: false }}
              width={w}
              marquee={false}
              onPress={(it) => onTitle(it.kind, it.id)}
            />
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

/* ——————————————————— «أنت وهو» ——————————————————— */

function Bar({ pct, on }: { pct: number; on: boolean }) {
  const { tokens } = useApp();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: tokens.surface2, overflow: "hidden" }}>
      <View style={{ width: `${Math.min(100, pct)}%`, height: "100%", borderRadius: 3, backgroundColor: on ? tokens.accent : tokens.muted }} />
    </View>
  );
}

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
  const { t, tokens, locale } = useApp();
  const m = d.match!;
  const ar = locale !== "en";
  const name = displayNameOf(d.person, t.anonymousUser);
  /* 🆕 T596 — «شارك التطابق» (ن٧ «ص٨»): صورةُ قصّةٍ ١٠٨٠×١٩٢٠ بالحكم والنسبة وما شاهدتماه معاً. اسمُ صاحب الملفّ وصورتُه فيها
     بإذنه فقط (إعدادٌ في خصوصيّته)، وإلّا «صديق». متاحةٌ للجميع: النسبةُ على وجه الباب أصلاً، والتفصيلُ وحده للبلس */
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
  const locked = (
    <View>
      {m.shared.length ? (
        <View style={{ marginTop: 22 }}>
          <Text size={14} weight="700">{ar ? "تجتمعان على" : "You both watch"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4, marginBottom: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tokens.accent }} />
              <Text size={12} muted>{ar ? "أنت" : "You"}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tokens.muted }} />
              <Text size={12} muted numberOfLines={1}>{name}</Text>
            </View>
          </View>
          <View style={{ gap: 10 }}>
            {m.shared.map((r) => (
              <View key={r.name} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Text size={14} numberOfLines={2} style={{ width: "30%", lineHeight: 17 }}>{r.name}</Text>
                <View style={{ flex: 1, gap: 4 }}>
                  <Bar pct={r.mine} on />
                  <Bar pct={r.theirs} on={false} />
                </View>
                <View style={{ width: 52, alignItems: "flex-end" }}>
                  <Text size={12} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{`${num(r.mine, locale)}%`}</Text>
                  <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{`${num(r.theirs, locale)}%`}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {m.apart.length ? (
        <View style={{ marginTop: 22 }}>
          <Text size={14} weight="700" style={{ marginBottom: 10 }}>{ar ? "وتفترقان في" : "Where you differ"}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {m.apart.map((r) => (
              <View key={r.name} style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface }}>
                <Text size={12}>{r.name}</Text>
                <Text size={12} muted>{" · "}</Text>
                <Text size={12} weight="700" color={tokens.accent}>{`${num(r.mine, locale)}%`}</Text>
                <Text size={12} muted>{" / "}</Text>
                <Text size={12} muted>{`${num(r.theirs, locale)}%`}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {m.picks.length ? (
        <View style={{ marginTop: 24 }}>
          <Text size={14} weight="700" style={{ marginBottom: 10 }}>{ar ? "في مكتبته وليست عندك" : "In their library, not yours"}</Text>
          <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {m.picks.map((p) => (
              <PosterCard
                key={`${p.media_type}-${p.tmdb_id}`}
                item={{ key: `${p.media_type}-${p.tmdb_id}`, kind: p.media_type, id: p.tmdb_id, title: p.title, posterPath: p.poster_path, progress: 0, completed: false, dropped: false }}
                width={104}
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
      <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
          <Text size={52} weight="700" color={tokens.accent} style={{ lineHeight: 56, fontVariant: ["tabular-nums"] }}>{`${num(m.pct, locale)}%`}</Text>
          <Text size={14} muted>{t.tasteMatchLabel}</Text>
        </View>
        {/* 🆕 T644 — الحكمُ تحت النسبة: الجدولُ نفسُه الذي على صورة القصّة (`core/matchVerdict`، سبعُ درجات) */}
        <Text size={20} weight="800" style={{ marginTop: 4 }}>{matchVerdict(m.pct, ar ? "ar" : "en")}</Text>
        <Text size={12} muted style={{ marginTop: 8, lineHeight: 18 }}>
          {ar ? "محسوبٌ من حصص الأنواع في مكتبتيكما — لا من الأعمال نفسها." : "Measured from the genre mix of both libraries — not the titles themselves."}
        </Text>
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

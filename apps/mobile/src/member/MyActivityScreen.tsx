import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, write } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import type { NativeRoot } from "../shell";
import { usePullRefresh } from "../pullRefresh";
import { ActivityList } from "./ActivityList";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { errorText } from "../community/communityActs";
import { SCOPES, label as scopeLabel, type ActivityItem, type Scope } from "@/core/activityDays";
import { Segmented } from "../library/ToolsSheet";
import { haptic } from "../haptics";
import { TabSlide, useTabAim } from "../TabSlide";
import type { MoveWatchDayBody, ToggleMovieBody, TrackResult, UnmarkEpisodesBody } from "../contracts";
import type { MyActivityPayload } from "@/core/contracts/profile";
import { useHomeDoor } from "../homeDoor";
import { HistoryShareSheet } from "./HistoryShareSheet";
import { Icon } from "../icons";
import { tp, useLayout } from "../layout";

/**
 * ====== «النشاط» أصليّاً — سجلُّك أنت (🆕 D-1213، ١ أكتوبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد: «نفّذ النشاط»** — كان بابُ «النشاط» في المكتبة وبطاقةُ «حصيلة الأسبوع» في الرئيسيّة يفتحان صفحةَ الويب طبقةً
 * (K3b). **الحمولةُ ما ترسمه `/activity` حرفاً** (`GET /api/v1/me/activity` فوق `lib/activityCore.ts`)، **والجسمُ `ActivityList`
 * نفسُه الذي يرسم تبويبَ «النشاط» في ملفّ الشخص** (القاعدة ٣): الرقاقاتُ الخمس · حصيلةُ الأسبوع · الأيّامُ بساعة القارئ · الصفُّ
 * يفتح العملَ أصليّاً. **بلا سقفٍ ولا «المزيد»** كالصفحة (D-710: وجهةٌ قصدها صاحبُها ليقرأ سجلَّه كلَّه).
 * الرأسُ رأسُ «الإحصائيات» الأصليّة (سهمٌ وعنوان) — شاشةٌ في المكدّس لا جذر، فلا شريطَ سفليّ.
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
export const myActivityKey = ["me:activity"] as const;

export function MyActivityScreen({ from, scope }: { from: NativeRoot | "web"; scope?: Scope }) {
  const { t, tokens, me } = useApp();
  /* 🆕 T732 — على الآيباد تملأ الرقاقاتُ العرضَ بخاناتٍ متساوية (سجلُّ المشاهدة «أ» المعتمد)؛ وعلى الجوال تتمرّر كما كانت */
  const { tablet } = useLayout();
  /* 🆕 T526 — الرقاقةُ هنا لا في القائمة: اللوحُ يُسحب إليها */
  const [tab, setTab] = useState<Scope>(scope ?? "all");
  const [aim, setAim] = useTabAim<Scope>(tab);
  const lit = aim ?? tab;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = useQuery({
    queryKey: myActivityKey,
    queryFn: async () => (await api<MyActivityPayload>("/api/v1/me/activity?ep=1")).data,
    staleTime: 60_000,
  });
  const refresh = usePullRefresh([myActivityKey], 0);
  const qc = useQueryClient();
  const toast = useRef<ToastHostRef>(null);
  /* 🆕 «شارك سجلّك» من رأس السجلّ («٤ب») — بطاقةُ الأسبوع أو الشهر */
  const [sharing, setSharing] = useState(false);

  /**
   * 🆕 D-1504 — **«ما شفتها، احذفها من السجل»**: لا مسارَ جديد — مسارا التتبّع اللذان يلغيان التأشيرَ اليوم.
   * الحلقاتُ بعينها (`episodes-unmark` — المدموجةُ كلُّها دفعةً) والفيلمُ بـ`watched: false`. وسومُ الردِّ تُبطل
   * المكتبةَ والإحصائياتِ وصفحةَ العمل؛ **والسجلُّ نفسُه ليس بينها** فيُبطَل هنا صراحةً.
   */
  const removeWatch = useCallback(
    async (it: ActivityItem): Promise<boolean> => {
      try {
        if (it.mediaType === "movie") {
          await write<TrackResult>("/api/v1/track/movie", { movieTmdbId: it.tmdbId, runtime: null, watched: false } satisfies ToggleMovieBody);
        } else {
          const episodes = it.eps ?? (it.season != null && it.episode != null ? [{ s: it.season, e: it.episode }] : []);
          if (!episodes.length) return false;
          await write<TrackResult>("/api/v1/track/episodes-unmark", { showTmdbId: it.tmdbId, episodes } satisfies UnmarkEpisodesBody);
        }
        await qc.invalidateQueries({ queryKey: myActivityKey });
        return true;
      } catch (e) {
        toast.current?.say(errorText(t, e), undefined, undefined, "error");
        return false;
      }
    },
    [qc, t],
  );

  /** 🆕 D-1505 — «غيّر يوم المشاهدة»: الصفُّ بحلقاته بعينها يُزاح أيّاماً (الخادمُ يقصّ المستقبل — `moveWatchDay`) */
  const moveDay = useCallback(
    async (it: ActivityItem, shiftDays: number): Promise<boolean> => {
      try {
        const episodes = it.mediaType === "tv" ? (it.eps ?? (it.season != null && it.episode != null ? [{ s: it.season, e: it.episode }] : [])) : undefined;
        await write<TrackResult>("/api/v1/track/history-day", { mediaType: it.mediaType, tmdbId: it.tmdbId, episodes, shiftDays } satisfies MoveWatchDayBody);
        await qc.invalidateQueries({ queryKey: myActivityKey });
        return true;
      } catch (e) {
        toast.current?.say(errorText(t, e), undefined, undefined, "error");
        return false;
      }
    },
    [qc, t],
  );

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
  /* 🆕 T525 — «راجع» يفتح مراجعتَك نفسَها («٣أ») */
  /* 🆕 T790 — مراجعةُ الحلقة في السجلّ تفتح صفحةَ الحلقة (أحمد ٦ ديسمبر «١أ») */
  const openEpisode = useCallback(
    (id: number, season: number, episode: number) => router.push({ pathname: "/episode/[id]/[s]/[e]", params: { id: String(id), s: String(season), e: String(episode), from: "library" } }),
    [router],
  );
  const openReview = useCallback(
    (kind: "tv" | "movie", id: number) => {
      if (!me) return;
      router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind, id: String(id), user: me.id, from } });
    },
    [router, from, me],
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* D-1624 — الشريطُ الواحد */}
      <View style={{ paddingTop: insets.top }}>
        <TopBar
          title={t.activityTitle}
          onBack={back}
          onBackLong={home}
          backLabel={t.closeLabel}
          end={
            <Pressable onPress={() => setSharing(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.historyShareTitle} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="share" size={22} color={tokens.fg} />
            </Pressable>
          }
        />
      </View>

      {!q.data ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAGE_PAD }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          /* هيكلٌ بشكل الشاشة: صفُّ الرقاقات · سطرُ الحصيلة · صفوفٌ بملصقٍ صغير */
          <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 14, gap: 14 }}>
            <View style={{ height: 34, width: "80%", borderRadius: 17, backgroundColor: tokens.surface2 }} />
            <View style={{ height: 18, borderRadius: 6, backgroundColor: tokens.surface2 }} />
            {Array.from({ length: 7 }, (_, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 44, aspectRatio: 2 / 3, borderRadius: 6, backgroundColor: tokens.surface2 }} />
                <View style={{ flex: 1, height: 14, borderRadius: 6, backgroundColor: tokens.surface2 }} />
              </View>
            ))}
          </View>
        )
      ) : (
        /* 🆕 T526 — **الرقاقاتُ تُسحب** (أحمد ٢٣ نوفمبر: «امكانية اللف بالايماء» · «١أ»): `TabSlide` نفسُه (المكتبة · المجتمع ·
           الإحصاءات)، لوحٌ لكلِّ رقاقةٍ من حمولةٍ واحدة، والرقاقاتُ فوقه تُضيء الوجهةَ لحظةَ رفع الإصبع (`useTabAim`) */
        <View style={{ flex: 1 }}>
          {/* «ت٥أ» (أحمد ٢٦ نوفمبر): النطاقاتُ عائلةُ المقسّم بخطٍّ أصفر تتمرّر — لا كبسولات */}
          <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 6, paddingBottom: 4 }}>
            <Segmented
              scroll={!tablet}
              items={SCOPES.map((s) => ({ id: s, label: scopeLabel(s, t) }))}
              value={lit}
              onChange={(v) => {
                const s = v as typeof tab;
                if (s === tab) return;
                haptic.pick();
                setAim(s);
                setTab(s);
              }}
            />
          </View>
          <TabSlide
            order={SCOPES}
            tab={tab}
            onTab={setTab}
            onAim={setAim}
            keepVisited
            style={{ flex: 1 }}
            render={(s) => (
              <ScrollView refreshControl={refresh} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
                <ActivityList rows={q.data!.items} scope={s} onTitle={openTitle} onReview={me ? openReview : undefined} onEpisode={openEpisode} emptyText={t.activityEmpty} onRemove={removeWatch} onMoveDay={moveDay} />
              </ScrollView>
            )}
          />
        </View>
      )}
      {sharing ? <HistoryShareSheet onClose={() => setSharing(false)} /> : null}
      <ToastHost hostRef={toast} bottom={insets.bottom + 24} />
    </View>
  );
}

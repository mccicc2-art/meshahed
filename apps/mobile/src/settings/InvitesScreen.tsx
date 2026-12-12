import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon, type IconName } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { IdentityBadges, PlusBadge } from "../IdentityBadges";
import { openProfile } from "../member/open";
import type { ToastHostRef } from "../HoldHost";
import { SettingsScreen, RowsSkeleton, Chevron } from "./ui";
import { LinkCard } from "./LinkCard";
import { displayNameOf } from "@/core/people";
import { formatDate, timeAgo } from "@/core/when";
import { PartnersTab } from "./PartnersTab";
import type { MyInvite, MyInvitesPayload, MyPartnerPayload } from "@/core/contracts/profile";
import { avatarSource } from "../avatarSource";
import { useLayout } from "../layout";

/**
 * ====== «المكافآت» — كانت «الدعوات والمكافآت» (🆕 D-1360 · ١١ أكتوبر ٢٠٢٦، ثمّ 🆕 T715 · ٢ ديسمبر ٢٠٢٦) ======
 *
 * ↪️ **T715** (أحمد بلقطة: «هذي تحتاج إعادة تصميم»، و«توزيع حسابات بلس في المجتمع المعلومة ما هي مسجّلة في ولا مكان»، ثمّ
 * «١أ ٢أ ٣أ» وصياغةٌ راجعها ثمّ «نفذ») — **صفحةٌ واحدةٌ تجمع طرقَ كسب Plus الثلاث** بدل صفحةٍ للدعوات وحدَها:
 *  - **فوقُ**: ما كسبه كلَّه (الدعواتُ + جوائزُ أوائل الأسبوع) وتاريخُ نهاية Plus — وللجديد سطرٌ يقول كيف يكسب، **لا أصفار**
 *    (صفُّ «٠ · ٠ · ٠ · ٠» وبطاقةُ «لا دعوات بعد» حُذفا: رقمٌ صفرٌ لا يخبر الجديدَ بشيء).
 *  - **«طرق الكسب» بطاقةٌ بثلاثة صفوف**: الدعوةُ بشريطِ تقدّمٍ رفيع (بدل الدرجات الخمس والجملة التي تكرّرها) · أوائلُ الأسبوع
 *    بجوائزهم وترتيبِك (كانت الجائزةُ تُمنح منذ أكتوبر ولا تُذكر في التطبيق) · Loopz Partners صفّاً يفتح صفحتَه — **لا تبويبٌ
 *    أصفرُ** لميزةٍ تخصّ قلّة («١أ»)، فيبقى زرُّ «شارك رابطك» وحده الأصفرَ الكبيرَ في الصفحة.
 *  - **«دعواتك» حين تكون** دعوة، بحالةٍ مكتوبةٍ بلونها لا حبّة · والشروطُ سطران في الذيل لا «كيف تعمل» في الأسفل خلف طيّ.
 *  - الأرقامُ لاتينيّةٌ كالويب في الصفحة كلِّها (كان «٥» العربيّ يجاور «5»).
 *
 * ↪️ **T739** (أحمد ٣ ديسمبر بلقطة: «حسّن التصميم»، ثمّ على النموذج: «حط بادج بلس»، «كلمة يوم في منتصف ارتفاع الرقم»، «أوائل الأسبوع
 * رقم وتحته الجائزة»، «المراكز سيئة»، ثمّ «نفذ بنفس التصميم»):
 *  - **فوقُ**: قرصُ PLUS نفسُه (`PlusBadge`) في طرف البطاقة، و«يوم» في وسط ارتفاع الرقم، والنهايةُ شارةٌ بلون النجاح الواحد.
 *  - **«ادعُ أصدقاءك» بطاقةٌ واحدةٌ فيها كلُّ الدعوة**: خمسُ خاناتٍ بدل الشريط الذي لا يُرى فارغاً، وسطرٌ واحدٌ لا رقمٌ يتكرّر،
 *    والرابطُ وزرُّ المشاركة داخلها — كانا قسماً منفصلاً أسفلَ الصفحة عن طريق الكسب الذي يخدمانه. والشروطُ تُفتح تحت
 *    «متى يُحتسب صديقك؟» بدل فقرةٍ طويلةٍ في الذيل لا تُقرأ.
 *  - **أوائلُ الأسبوع منصّةُ تتويج**: الأوّلُ في الوسط أعلاها، والثاني في البداية والثالثُ في النهاية، وتحت كلِّ رقمٍ جائزتُه
 *    وقرصُ PLUS (كي لا يُسأل «أسبوعين ماذا؟»)، ومركزُه إن كان فيها بإطارٍ و«أنت».
 */
const STEPS = 5;
const FIRST = 6;

/** 🆕 T976 — بطاقةُ الدعوة من رمز الرابط (`/join/<code>`) */
function inviteOg(url: string): string | undefined {
  const code = /\/join\/([^/?#]+)/.exec(url)?.[1];
  return code ? `/api/og/invite/${code}` : undefined;
}
export const myInvitesKey = ["me:invites"] as const;
export const myPartnerKey = ["me:partner"] as const;

function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  const { tokens } = useApp();
  return <View style={[{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden" }, style]}>{children}</View>;
}

export function InvitesScreen() {
  const { t } = useApp();
  const toast = useRef<ToastHostRef>(null);
  /* 🆕 D-gold-perks — زرُّ «انضم» في صفحة الاشتراك يفتح الشاشةَ على صفحة الشركاء (`?tab=partners`): الرجوعُ منها يخرج من الشاشة */
  const params = useLocalSearchParams<{ tab?: string }>();
  const direct = params.tab === "partners";
  const [tab, setTab] = useState<"friends" | "partners">(direct ? "partners" : "friends");
  /* نموذجُ التقديم مفتوحٌ بيد صاحبه (تقديمٌ أوّل · تعديل) — هنا لا في الصفحة كي يُغلقه رجوعُ الشاشة قبل أن يغادرها */
  const [form, setForm] = useState(false);
  /* حالُ الشريك تُقرأ مع الشاشة: صفحتُه تُفتح على وجهها لا على هيكل */
  const partner = useQuery({
    queryKey: myPartnerKey,
    queryFn: async () => (await api<MyPartnerPayload>("/api/v1/me/partner")).data,
    staleTime: 60_000,
  });
  /* العودةُ إلى الشاشة تسأل عن الحال من جديد (من الظهور الثاني): شرطا التقديم يُستكملان خارجها */
  const seen = useRef(false);
  const refetchPartner = partner.refetch;
  useFocusEffect(
    useCallback(() => {
      if (!seen.current) {
        seen.current = true;
        return;
      }
      void refetchPartner();
    }, [refetchPartner]),
  );
  const goPartners = () => {
    haptic.pick();
    setTab("partners");
  };
  /* 🆕 T715 — Partners صفحةٌ داخل الشاشة لا تبويب: رجوعُها يعود إلى «المكافآت» (إلّا من جاء إليها مباشرة)، ونموذجُها يُغلق أوّلاً */
  const onBack = tab === "partners" ? (form ? () => setForm(false) : direct ? undefined : () => setTab("friends")) : undefined;
  /* سحبُ الحافّة في آيفون لا يمرّ بـ`onBack` (أندرويد يمرّ به من `SettingsScreen`): فيُطفأ ما دام للرجوع وجهةٌ داخل الشاشة،
     وإلّا أخرج السحبُ من «المكافآت» كلِّها وهو في صفحة الشركاء أو نموذجِها (المراجعة) */
  const navigation = useNavigation();
  const inner = tab === "partners" && (form || !direct);
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !inner });
    /* T752 — والصفحةُ صارت في لوح تقسيم الآيباد: تبديلُ القسم من القائمة يزيلها وهي في نموذج الشركاء — فيعود السحبُ كما كان */
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [navigation, inner]);
  return (
    <SettingsScreen wide title={tab === "partners" ? t.invTabPartners : t.rwTitle} toast={toast} onBack={onBack}>
      {tab === "friends" ? <RewardsPage toast={toast} onPartners={goPartners} /> : <PartnersTab q={partner} form={form} setForm={setForm} toast={toast} />}
    </SettingsScreen>
  );
}

/** شارةُ رمز طريق الكسب — واحدةٌ لبطاقة الدعوة وأوائل الأسبوع وصفّ Partners */
function WayIcon({ icon }: { icon: IconName }) {
  const { tokens } = useApp();
  return (
    <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: `${tokens.accent}1F`, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={20} color={tokens.accent} />
    </View>
  );
}

/**
 * 🆕 T739 — **منصّةُ الأوائل** (أحمد: «رقم واحد تحته شهر، ٢ أسبوعين، ٣ أسبوع»، ثمّ «المراكز سيئة»): الأوّلُ في الوسط أعلاها
 * وبلون الهويّة، والثاني في البداية والثالثُ في النهاية — ترتيبُ المنصّات المعروف، يُقلب مع اتّجاه الصفحة. تحت كلِّ رقمٍ جائزتُه
 * وقرصُ PLUS فلا يُسأل «أسبوعين ماذا؟»، ومركزُه إن كان بين الثلاثة بإطارٍ و«أنت» فوقه.
 */
function Podium({ rank }: { rank: number | null }) {
  const { t, tokens } = useApp();
  const cols = [
    { n: 2, prize: t.rwPrize2, h: 100 },
    { n: 1, prize: t.rwPrize1, h: 120 },
    { n: 3, prize: t.rwPrize3, h: 86 },
  ];
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 16, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
      {cols.map((c) => {
        const first = c.n === 1;
        const me = rank === c.n;
        return (
          <View key={c.n} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            {me ? (
              <View style={{ borderRadius: radius.pill, backgroundColor: tokens.accent, paddingHorizontal: 9, paddingVertical: 1 }}>
                <Text size={10.5} weight="800" color={tokens.onAccent}>{t.rwYou}</Text>
              </View>
            ) : null}
            <View
              style={{
                alignSelf: "stretch",
                height: c.h,
                alignItems: "center",
                gap: 6,
                paddingTop: 12,
                borderTopLeftRadius: 10,
                borderTopRightRadius: 10,
                borderWidth: me ? 1.5 : 1,
                borderBottomWidth: 0,
                borderColor: me ? tokens.accent : first ? `${tokens.accent}59` : tokens.border,
                backgroundColor: first ? `${tokens.accent}24` : tokens.surface2,
              }}
            >
              <Text size={24} weight="800" color={first ? tokens.accent : tokens.fg} style={{ fontVariant: ["tabular-nums"] }}>{String(c.n)}</Text>
              <Text size={13} weight="700" muted={!first}>{c.prize}</Text>
              <PlusBadge height={18} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** صفٌّ من «طرق الكسب»: شارةُ الرمز · العنوانُ وسطرُه · وما تحته — وسهمٌ حين يُفتح */
function WayRow({ icon, title, body, children, onPress, first = false }: { icon: IconName; title: string; body: string; children?: React.ReactNode; onPress?: () => void; first?: boolean }) {
  const { tokens } = useApp();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16, borderTopWidth: first ? 0 : 1, borderTopColor: tokens.divider, opacity: pressed ? 0.7 : 1 })}
    >
      <WayIcon icon={icon} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="700">{title}</Text>
        <Text size={13} muted style={{ marginTop: 4, lineHeight: 20 }}>{body}</Text>
        {children}
      </View>
      {onPress ? <View style={{ alignSelf: "center" }}><Chevron /></View> : null}
    </Pressable>
  );
}

function RewardsPage({ toast, onPartners }: { toast: React.RefObject<ToastHostRef | null>; onPartners: () => void }) {
  const { t, tokens } = useApp();
  const lay = useLayout();
  const router = useRouter();
  const [all, setAll] = useState(false);
  /* 🆕 T739 — شروطُ الاحتساب تُفتح تحت سؤالها (أحمد «ب») */
  const [fine, setFine] = useState(false);
  const q = useQuery({
    queryKey: myInvitesKey,
    queryFn: async () => (await api<MyInvitesPayload>("/api/v1/me/invites")).data,
    staleTime: 60_000,
  });
  const d = q.data;

  if (!d) {
    return q.isError ? (
      <View style={{ alignItems: "center", gap: 12, paddingTop: 48 }}>
        <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
        <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
      </View>
    ) : (
      <>
        <View style={{ height: 132, borderRadius: radius.card, backgroundColor: tokens.surface }} />
        <RowsSkeleton rows={3} />
        <RowsSkeleton rows={2} />
      </>
    );
  }

  const toward = d.stats.qualified % STEPS;
  /* إلى تبويب «الأعضاء» في المجتمع: تُنزَل الشاشاتُ فوق مجموعة التبويبات ثمّ يُبدَّل التبويب — لا مجموعةٌ ثانيةٌ تُدفع فوق الإعدادات
     بلا سحبِ رجوع (نمطُ `goRoot` في `WebLayer`) */
  const openBoard = () => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate({ pathname: "/community", params: { tab: "people" } });
  };
  /* خادمٌ أقدمُ بلا `earned_days`: أيّامُ الدعوات وحدَها، كما كانت «مكافآتك» */
  const earned = d.earned_days ?? d.stats.reward_days;
  /* `formatDate`: أرقامٌ لاتينيّةٌ وتقويمٌ ميلاديٌّ صريحان (وسمُ اللغة وحدَه لا يُضمن في Hermes)، والسنةُ معه — قد تبعد النهايةُ سنوات */
  const until = d.plus_until ? formatDate(d.plus_until, t) : null;
  const shown = all ? d.items : d.items.slice(0, FIRST);
  const statusOf = (s: MyInvite["status"]): { label: string; fg: string } =>
    s === "qualified" || s === "subscribed"
      ? { label: s === "qualified" ? t.rwStQualified : t.rwStSubscribed, fg: tokens.success }
      : s === "rejected"
        ? { label: t.rwStRejected, fg: tokens.error }
        : { label: s === "in_progress" ? t.rwStProgress : t.rwStJoined, fg: tokens.muted };

  /* 🆕 T749 — **«المكافآت» على الآيباد** (الاستوديو، الجولة ٢٤ «اعتمد»): أفقياً عمودان — في البداية ما كسبته وبطاقةُ الدعوة، وفي
     النهاية «طرق أخرى» و«دعواتك»؛ عموديّاً عمودٌ واحدٌ بعرض ٧٦٠ في الوسط. الجوالُ كما كان */
  const top = (
    <>
        {/* فوقُ: ما كسبه كلَّه — وللجديد طريقُ الكسب في سطرٍ بلا صفر */}
        {earned > 0 ? (
          <Card style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size={13} weight="700" muted>{t.rwEarned}</Text>
              {/* «يوم» في وسط ارتفاع الرقم لا على خطّه (أحمد) */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
                <Text size={40} weight="800" style={{ fontVariant: ["tabular-nums"] }}>{earned.toLocaleString("en-US")}</Text>
                <Text size={18} weight="700" color={tokens.accent}>{t.invDayUnit}</Text>
              </View>
              {until ? (
                <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, marginTop: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: `${tokens.success}1F` }}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tokens.success }} />
                  <Text size={12.5} weight="600" color={tokens.success} numberOfLines={1} style={{ flexShrink: 1 }}>{t.rwPlusUntil(until)}</Text>
                </View>
              ) : null}
            </View>
            <PlusBadge height={40} />
          </Card>
        ) : (
          <Card style={{ padding: 20 }}>
            <Text size={22} weight="800" style={{ lineHeight: 30 }}>{t.rwHeroTitle}</Text>
            <Text size={14} muted style={{ marginTop: 6, lineHeight: 22 }}>{t.rwHeroBody}</Text>
          </Card>
        )}
    </>
  );
  const invite = (
    <>
        {/* ادعُ أصدقاءك — الدعوةُ كلُّها في بطاقةٍ واحدة: ما تكسبه، وأين وصلت، والرابطُ، والشروطُ تحت سؤالها */}
        <View style={{ gap: 10 }}>
          <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.rwInviteTitle}</Text>
          <Card style={{ padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <WayIcon icon="person-plus" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text size={15} weight="700">{t.rwInviteHead}</Text>
                <Text size={13} muted style={{ marginTop: 4, lineHeight: 20 }}>{t.rwInviteSub}</Text>
              </View>
            </View>
            {/* خمسُ خاناتٍ تُرى فارغةً قبل أن تمتلئ (الشريطُ الرفيعُ الفارغ كان لا يُرى) */}
            <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: STEPS, now: toward }} style={{ flexDirection: "row", gap: 6, marginTop: 14 }}>
              {Array.from({ length: STEPS }, (_, i) => (
                <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < toward ? tokens.accent : tokens.surface2, borderWidth: 1, borderColor: i < toward ? tokens.accent : tokens.border }} />
              ))}
            </View>
            <Text size={12} muted style={{ marginTop: 8 }}>
              <Text size={12} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{t.rwInviteLine(toward)}</Text>
              {` · ${t.rwInviteLeft(STEPS - toward)}`}
            </Text>
            <View style={{ gap: 10, marginTop: 14 }}>
              {d.url ? (
                <LinkCard
                  url={d.url}
                  toast={toast}
                  inset
                  copy={false}
                  /* 🆕 T976 — بطاقةُ الدعوة (`/api/og/invite`) كما تصل في المعاينة قبل الإرسال */
                  og={inviteOg(d.url)}
                />
              ) : (
                /* بلا كودٍ (عطلُ قاعدةٍ عارض): لا خانةَ ميتةً — الزيارةُ التاليةُ تولّده */
                <Text size={12} muted>{t.invEmpty}</Text>
              )}
            </View>
            <Pressable onPress={() => setFine((v) => !v)} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: fine }} style={{ alignSelf: "center", marginTop: 12 }}>
              <Text size={12.5} weight="700" color={tokens.accent}>{t.rwWhenCounted}</Text>
            </Pressable>
            {fine ? (
              <View style={{ marginTop: 10, padding: 12, borderRadius: radius.md, backgroundColor: tokens.surface2 }}>
                <Text size={12.5} muted style={{ lineHeight: 20 }}>{t.rwFine}</Text>
              </View>
            ) : null}
          </Card>
        </View>
    </>
  );
  const other = (
    <>
        {/* طرقٌ أخرى: أوائلُ الأسبوع منصّةً، وLoopz Partners صفّاً */}
        <View style={{ gap: 10 }}>
          <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.rwOtherWays}</Text>
          <Card>
            <Pressable onPress={openBoard} accessibilityRole="button" style={({ pressed }) => ({ padding: 16, paddingBottom: 14, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <WayIcon icon="trophy" />
                <Text size={15} weight="700" style={{ flex: 1 }}>{t.rwTopTitle}</Text>
                <Chevron />
              </View>
              <Podium rank={d.week_rank ?? null} />
              {d.week_rank && d.week_rank > 3 ? <Text size={12} weight="700" color={tokens.accent} style={{ textAlign: "center", marginTop: 10 }}>{t.rwTopRank(d.week_rank)}</Text> : null}
              <Text size={12} muted style={{ textAlign: "center", marginTop: 10, lineHeight: 18 }}>{t.rwTopHow}</Text>
            </Pressable>
            <WayRow icon="sparkles" title={t.invTabPartners} body={t.rwPartnersBody} onPress={onPartners} />
          </Card>
        </View>
    </>
  );
  const list = (
    <>
        {/* دعواتُك — حين تكون فقط */}
        {d.items.length > 0 ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
              <Text size={15} weight="700">{t.rwInvites}</Text>
              {d.items.length > shown.length ? (
                <Pressable onPress={() => setAll(true)} hitSlop={8}><Text size={13} weight="700" color={tokens.accent}>{t.invViewAll}</Text></Pressable>
              ) : null}
            </View>
            <Card>
              {shown.map((r, i) => {
                const name = displayNameOf(r.person, t.anonymousUser);
                const username = r.person?.username ?? null;
                const st = statusOf(r.status);
                return (
                  <Pressable key={r.id} disabled={!username} onPress={() => username && openProfile(router, username, "home")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.divider, opacity: pressed ? 0.7 : 1 })}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                      {r.person?.avatar_url ? <Image source={avatarSource(r.person.avatar_url)} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="people" size={18} color={tokens.muted} />}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Text size={14} weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
                        {/* D-1142 — للآخرين التوثيقُ وحدَه في صفوف الناس (عُرفُ `PersonRow` في الخصوصيّة) */}
                        {r.person?.verified ? <IdentityBadges flags={{ partner: false, plus: false, founder: false, verified: true }} nameSize={14} /> : null}
                      </View>
                      {/* 🆕 T715 — لمن لم يُحتسب: كم بقي له (شرطا الاحتساب) بدل متى انضمّ — هذا ما يحرّك الداعي */}
                      <Text size={12} muted numberOfLines={1}>{r.progress && (r.status === "joined" || r.status === "in_progress") ? t.rwProgress(r.progress.works, r.progress.days) : timeAgo(r.joined_at, t)}</Text>
                    </View>
                    <Text size={13} weight="700" color={st.fg} numberOfLines={1}>{st.label}</Text>
                  </Pressable>
                );
              })}
            </Card>
          </View>
        ) : null}
    </>
  );

  if (lay.tier === "tabletLandscape") {
    return (
      <View style={{ flexDirection: "row", gap: 20, alignItems: "flex-start" }}>
        <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
          {top}
          {invite}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
          {other}
          {list}
        </View>
      </View>
    );
  }
  if (lay.tablet) {
    return (
      <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: 16 }}>
        {top}
        {invite}
        {other}
        {list}
      </View>
    );
  }
  return (
    <>
      {top}
      {invite}
      {other}
      {list}
    </>
  );
}

import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import type { UseQueryResult } from "@tanstack/react-query";
import { api, ApiError } from "../api";
import { useApp } from "../state";
import * as Clipboard from "expo-clipboard";
import { Button, Text, TextInput } from "../ui";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { Icon } from "../icons";
import { GOLD_FRAME, IdentityBadges, useGoldText } from "../IdentityBadges";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { Group, Row, RowsSkeleton, Chevron } from "./ui";
import { invalidateSettings, messageOf } from "./api";
import { PartnerDashboard } from "./PartnerDashboard";
import type { ToastHostRef } from "../HoldHost";
import { formatDate } from "@/core/when";
import { partnerExample, partnerMoney, PARTNER_EXAMPLE_PRICE } from "@/core/billing";
import type { MyPartnerPayload, PartnerApplicationFields, PartnerApplyBody } from "@/core/contracts/profile";
import { partnerWords, PARTNERS_PATH, type PartnerYoutube } from "@/core/partnerWords";
import { LinkCard } from "./LinkCard";
import { ogOfSharePath } from "../share/LinkSharePreview";
import { CONFIG } from "../config";
import { Sheet } from "../library/Sheet";

/**
 * ====== تبويبُ «Loopz Partners» أصليّاً — الدفعةُ ١ (🆕 D-1361 · Phase 11-V · V-C · C7 — ١١ أكتوبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد: «الشركاء الآن» ثمّ «نفذ»** بعد صورةٍ للحالات الأربع. هذه الدفعةُ ثلاثٌ منها، بترتيب `PartnersTab` في الويب (نموذجُه،
 * D-770/D-855): **قبل التقديم** (بطاقةُ «شارك القصص» · شريطُ ٢٥–٣٥٪/سنة/١٠٠ (T818) · «كيف يعمل» · «من يمكنه التقديم؟») · **النموذج**
 * (تقديمٌ أوّل · تعديلُ طلبٍ قيد المراجعة · إعادةُ تقديمٍ بعد الرفض) · **قيد المراجعة** (تعديلٌ وسحب).
 *  - 🔑 **شرطا التقديم يُعرضان مكانَ النموذج لمن لم يستوفِهما** (حجّةُ الصفحة: نموذجٌ يُملأ ثمّ يُرفض عند الباب إهدار)، وكلُّ شرطٍ
 *    ناقصٍ بابٌ إلى إكماله: توثيقُ X شاشةٌ أصليّة (`settings/verify`)، وبلس صفحتُه الويبيّة (باقيةٌ بقرار ٤ في خطّة 11-V).
 *  - 🆕 D-1362 (الدفعة ٢) — **ولوحةُ الموافَق عليه أصليّة** (`PartnerDashboard`: الأرباحُ · بياناتُ التحويل · الهويّة) — كانت الحبّةُ
 *    تفتح له لوحةَ الويب، وهي آخرُ ما بقي من هذا التبويب خارج التطبيق.
 *  - الموافقةُ على الشروط تُعاد مع كلِّ إرسال (خانةُ الويب لا تُحفظ). 🆕 T871 — لا حقول: حسابُ X الموثّق يُرسل، والزرُّ ينتظر الشروط،
 *    و«تعديل الطلب» سقط (لا شيءَ يُعدَّل، وإعادةُ الإرسال كانت تمحو خاناتِ طلبٍ أُرسل بالنموذج الطويل).
 */
const EMPTY: PartnerApplicationFields = { channelUrl: "", contentType: "", platforms: "", followersRange: "", country: "", contentLanguage: "", reason: "" };

function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  const { tokens } = useApp();
  return <View style={[{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden" }, style]}>{children}</View>;
}

/** علامةُ «مستوفى» — دائرةٌ بحدِّ التمييز وصحّ (نموذجُ الصفحة) */
function Done() {
  const { tokens } = useApp();
  return (
    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
      <Icon name="check" size={11} color={tokens.accent} />
    </View>
  );
}

/** سطرٌ مطويٌّ يفتح ما تحته في مكانه (`<details>` في الويب) */
function Disclosure({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, paddingVertical: 4 }}>
        <Text size={14} weight="600" muted>{label}</Text>
        <Chevron open={open} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

function TermsCard() {
  const { t, tokens, locale } = useApp();
  /* 🆕 المهمة ٣٧٠ — سطرا الويب منذ R184 كانا غائبين هنا: المثالُ المحسوب من السعر في الكود (`partnerExample`، لا رقمٌ منسوخ)
     وعكسُ العمولة عند الاسترجاع — بترتيب الويب نفسِه */
  const ex = partnerExample(PARTNER_EXAMPLE_PRICE);
  const example = t.prtTermExample(partnerMoney(PARTNER_EXAMPLE_PRICE, locale), partnerMoney(ex.net, locale), partnerMoney(ex.commission, locale));
  return (
    <Group label={t.prtTermsTitle}>
      {[t.prtTermRate, example, t.prtTermDirect, t.prtTermHold, t.prtTermRefund, t.prtTermMin, t.prtTermNature].map((line) => (
        <View key={line} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14 }}>
          <Icon name="shield" size={15} color={tokens.accent} />
          <Text size={14} style={{ flex: 1, lineHeight: 22 }}>{line}</Text>
        </View>
      ))}
      {/* الصدقُ في وجه الصفحة: لا مالَ قبل فتح الاشتراكات */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14 }}>
        <Icon name="clock" size={15} color={tokens.muted} />
        <Text size={14} muted style={{ flex: 1, lineHeight: 22 }}>{t.prtMoneyLater}</Text>
      </View>
    </Group>
  );
}

/** شرطُ التقديم (D-855): المستوفى صفٌّ ساكنٌ بعلامة صحّ، والناقصُ بابٌ إلى إكماله.
 *  🆕 T818 — **سقط شرطُ بلس** (أحمد ٧ ديسمبر «٢أ»): الشراكةُ نفسُها تعطيه، فطلبُه قبلها يطرد صانعَ المحتوى قبل أن يجرّب
 *  🆕 T921 (أحمد ١١ ديسمبر «٢ب») — **أو قناةُ يوتيوب** لمن لم يوثّق X: رابطُ القناة، ورمزٌ يضعه في وصفها (`YoutubeApply`) */
function Requirements({ x, onApplied }: { x: boolean; onApplied?: () => void }) {
  const { t } = useApp();
  const router = useRouter();
  return (
    <View style={{ gap: 10 }}>
      <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtReqTitle}</Text>
      <Group>
        <Row icon="person-check" title={t.prtReqX} subtitle={x ? undefined : t.prtReqGo} onPress={x ? undefined : () => router.push({ pathname: "/settings/[section]", params: { section: "verify" } })} trailing={x ? <Done /> : undefined} />
      </Group>
      {x || !onApplied ? null : <YoutubeApply onApplied={onApplied} />}
    </View>
  );
}

/** 🆕 T921 — التقديمُ بقناة يوتيوب: رابطٌ وموافقةٌ على الشروط وزرّ. الحكمُ في الخادم (`/api/v1/me/partner/youtube`) */
function YoutubeApply({ onApplied }: { onApplied: () => void }) {
  const { t, tokens, locale } = useApp();
  const pw = partnerWords(locale);
  const [channel, setChannel] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = agree && channel.trim().length > 10;
  const send = async () => {
    if (busy || !ready) return;
    haptic.pick();
    setBusy(true);
    setError(null);
    try {
      await api<{ code: string }>("/api/v1/me/partner/youtube", { method: "POST", body: { channel: channel.trim(), terms: true } });
      haptic.success();
      onApplied();
    } catch (e) {
      setError(e instanceof ApiError && e.error.field === "channel" ? pw.ytInvalid : messageOf(e, t as unknown as Record<string, unknown>, t.apiPartnerSubmit));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Text size={14} weight="700">{pw.ytOr}</Text>
        <Text size={12} muted style={{ lineHeight: 18 }}>{pw.ytHint}</Text>
      </View>
      <TextInput
        maxFontSizeMultiplier={SYSTEM_FONT_CAP}
        value={channel}
        onChangeText={setChannel}
        placeholder={pw.ytPlaceholder}
        placeholderTextColor={tokens.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        maxLength={300}
        accessibilityLabel={pw.ytOr}
        style={{ borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: tokens.fg, textAlign: "left", writingDirection: "ltr" }}
      />
      <AgreeBox checked={agree} onToggle={() => setAgree((v) => !v)} />
      {error ? <Text size={12} color={tokens.error}>{error}</Text> : null}
      <Button label={pw.ytSubmit} variant="ghost" busy={busy} disabled={!ready} onPress={() => void send()} />
    </Card>
  );
}

/** 🆕 T921 — رمزُ التحقّق فوق بطاقة «قيد المراجعة» لطلب يوتيوب، بزرِّ نسخ (والنصُّ قابلٌ للتحديد أيضاً) */
function YoutubeCode({ yt, toast }: { yt: PartnerYoutube; toast: React.RefObject<ToastHostRef | null> }) {
  const { tokens, locale } = useApp();
  const pw = partnerWords(locale);
  let channel = yt.channel.replace(/^https:\/\/www\./, "");
  try {
    channel = decodeURI(channel);
  } catch {}
  return (
    <Card style={{ padding: 16, gap: 8 }}>
      <Text size={14} weight="700">{pw.ytCodeTitle}</Text>
      <Pressable
        onPress={() => {
          haptic.pick();
          void Clipboard.setStringAsync(yt.code).then(() => toast.current?.say(pw.ytCopied));
        }}
        accessibilityRole="button"
        accessibilityLabel={pw.ytCopy}
        style={{ borderRadius: radius.control, borderWidth: 1, borderColor: tokens.accent, backgroundColor: tokens.surface2, paddingVertical: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}
      >
        <Text selectable size={18} weight="700" style={{ letterSpacing: 3, writingDirection: "ltr" }}>{yt.code}</Text>
        <Text size={12} weight="700" color={tokens.accent}>{pw.ytCopy}</Text>
      </Pressable>
      <Text size={12} muted style={{ lineHeight: 18 }}>{pw.ytCodeBody}</Text>
      <Text size={12} muted numberOfLines={1}>{`${pw.ytChannel}: ${channel}`}</Text>
    </Card>
  );
}

type TabProps = { q: UseQueryResult<MyPartnerPayload>; form: boolean; setForm: (v: boolean) => void; toast: React.RefObject<ToastHostRef | null> };

/**
 * 🆕 T853 — **رابطُ صفحة التقديم للإدارة** (أحمد ٨ ديسمبر: «اهم شي في صفحة الاشتراك زر ارسال صفحه طلب البارتنر عشان اقدر أرسله على
 * الصناع»، ثمّ «١أ»: للإدارة وحدَها) — فوق التبويب أيّاً كان وجهُه (تقديمٌ أو لوحةٌ أو شراكةٌ منتهية)، لأنّ المديرَ يرسله وهو ليس شريكاً.
 * بطاقةُ الرابط نفسُها (`LinkCard`: نسخٌ ومشاركة) لا زرٌّ ثانٍ؛ و`me.admin` للرسم وحدَه — الصفحةُ عامّةٌ أصلاً فلا سرَّ يُحرس.
 * وتغيب حين يفتح المديرُ نموذجَ طلبه بنفسه (`form`): هناك يملأ طلبَه، والبطاقةُ فوقه تشتّت.
 */
export function PartnersTab(props: TabProps) {
  const { me, locale } = useApp();
  const pw = partnerWords(locale);
  const admin = !!me?.admin && !props.form;
  return (
    <>
      {admin ? (
        <View style={{ gap: 10 }}>
          <View style={{ paddingHorizontal: 4, gap: 2 }}>
            <Text size={12} weight="600" muted>{pw.adminShareTitle}</Text>
            <Text size={12} muted>{pw.adminShareHint}</Text>
          </View>
          <LinkCard url={`${CONFIG.apiBase}${PARTNERS_PATH}`} toast={props.toast} og={ogOfSharePath(PARTNERS_PATH)} />
        </View>
      ) : null}
      <PartnersBody {...props} />
    </>
  );
}

function PartnersBody({ q, form, setForm, toast }: TabProps) {
  const { t, tokens, locale } = useApp();
  const pw = partnerWords(locale);
  /* 🆕 T853 — إنهاءُ الشراكة (أحمد «١ب»): سؤالُ تأكيدٍ وسطَ الشاشة يقول الثمنَ قبل الفعل — الورقةُ نفسُها التي يحذف بها مراجعتَه */
  const [askLeave, setAskLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /* 🆕 T853 — «انضم من جديد» من لوحة المنتهية شراكتُه: يفتح وجهَ التقديم نفسَه (انضمامُ Gold أو النموذج) */
  const [rejoin, setRejoin] = useState(false);
  const d = q.data;
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState<"submit" | "withdraw" | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* الموافقةُ على الشروط تُعاد كلَّ مرّة يُفتح النموذج (🆕 T871: لا خاناتٍ تُعبّأ — حسابُ X يبنيه الخادم) */
  const showForm = !!d && (d.status === "rejected" || (form && d.status !== "approved"));
  useEffect(() => {
    if (!showForm) return;
    setTerms(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm]);

  if (!d) {
    return q.isError ? (
      <View style={{ alignItems: "center", gap: 12, paddingTop: 48 }}>
        <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
        <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
      </View>
    ) : (
      <>
        <View style={{ height: 220, borderRadius: radius.card, backgroundColor: tokens.surface }} />
        <RowsSkeleton rows={3} />
      </>
    );
  }
  /* الموافَقُ عليه: لوحتُه (D-1362). `dashboard` غائبٌ = خادمٌ أقدمُ من هذه النسخة (دقائقُ النشر) أو موافَقٌ بلا كود — يُعاد السؤال */
  const leave = async () => {
    if (leaving) return;
    haptic.pick();
    setLeaving(true);
    try {
      const r = await api<{ done: boolean }>("/api/v1/me/partner/leave", { method: "POST", body: {} });
      haptic.success();
      setAskLeave(false);
      setRejoin(false);
      /* شارةُ PARTNER وبلس المجّانيّ يُقرآن من الإعدادات وصفحة الاشتراك — تُبطَل كما بعد الانضمام */
      invalidateSettings();
      await q.refetch();
      /* «لم تكن قائمةً» (نقرةٌ ثانية) لا تُعلَن انتهاءً */
      if (r.data.done) toast.current?.say(pw.leaveDone);
    } catch (e) {
      toast.current?.say(messageOf(e, t as unknown as Record<string, unknown>, pw.leaveFailed));
    } finally {
      setLeaving(false);
    }
  };
  const ended = d.status === "ended";
  if ((d.status === "approved" || (ended && !rejoin && !form)) && d.dashboard) {
    return (
      <>
        <PartnerDashboard
          d={d.dashboard}
          xDone={d.requirements.x}
          /* 🆕 T921 — من دخل بقناة يوتيوب لا يُطلب منه توثيقُ X (صفُّه يُخفى كشريك Gold) — الخانةُ من الخادم الجديد وحده */
          gold={!!d.requirements.gold || !!(d as MyPartnerPayload & { via_youtube?: boolean }).via_youtube}
          refetch={q.refetch}
          toast={toast}
          disclosure={(label, children) => <Disclosure label={label}>{children}</Disclosure>}
          terms={<TermsCard />}
          ended={ended}
          head={
            ended ? (
              <Card style={{ padding: 20, alignItems: "center" }}>
                <Icon name="info" size={26} color={tokens.muted} />
                <Text size={15} weight="700" style={{ marginTop: 8, textAlign: "center" }}>{pw.endedTitle}</Text>
                <Text size={14} muted style={{ marginTop: 4, textAlign: "center", lineHeight: 22 }}>{pw.endedBody}</Text>
                <View style={{ marginTop: 14 }}>
                  <Button size="sm" variant="ghost" label={pw.rejoin} onPress={() => { haptic.pick(); setRejoin(true); }} />
                </View>
              </Card>
            ) : null
          }
          footer={
            ended ? null : (
              <Pressable onPress={() => { haptic.pick(); setAskLeave(true); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: "center", paddingVertical: 10, paddingHorizontal: 16 }}>
                <Text size={14} weight="700" color={tokens.error}>{pw.leave}</Text>
              </Pressable>
            )
          }
        />
        {askLeave ? (
          <Sheet title={pw.leaveAsk} onClose={() => setAskLeave(false)} placement="center">
            <Text size={13} muted style={{ lineHeight: 20, marginBottom: 16 }}>{pw.leaveBody}</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button label={pw.leaveCancel} variant="ghost" onPress={() => setAskLeave(false)} />
              <View style={{ flex: 1 }}>
                <Button label={pw.leave} variant="danger" busy={leaving} onPress={() => void leave()} />
              </View>
            </View>
          </Sheet>
        ) : null}
      </>
    );
  }
  if (d.status === "approved") {
    return (
      <View style={{ alignItems: "center", gap: 12, paddingTop: 48 }}>
        <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
        <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
      </View>
    );
  }

  const eligible = d.requirements.x;
  /* 🆕 D-gold-perks — عضو Gold ينضمّ مباشرة (أحمد ١٠ نوفمبر «٢ أ»): لا نموذجَ ولا مراجعة، الموافقةُ على الشروط ثمّ «انضم الآن» */
  if (d.requirements.gold) return <GoldJoin q={q} xDone={d.requirements.x} terms={<Disclosure label={t.prtTermsLink}><TermsCard /></Disclosure>} />;
  const dict = t as unknown as Record<string, unknown>;
  /* 🆕 T871 — لا خانات (أحمد ٨ ديسمبر: «قللها … تويتر شرط الان»): حسابُ X الموثّق يُرسل مع الطلب ويبنيه الخادم، فالزرُّ ينتظر الشروطَ وحدَها */
  const ready = terms;

  const submit = async () => {
    if (busy || !ready) return;
    haptic.pick();
    setBusy("submit");
    setError(null);
    try {
      await api<{ done: boolean }>("/api/v1/me/partner/apply", { method: "POST", body: { ...EMPTY, terms: true } satisfies PartnerApplyBody });
      await q.refetch();
      setForm(false);
    } catch (e) {
      /* رفضٌ على الرابط = لم يجد الخادمُ معرّفَ X في الملفّ (ربطٌ قديمٌ ناقص) — جملتُنا لا جملةُ «https://» */
      setError(e instanceof ApiError && e.error.field === "channelUrl" ? pw.formNoAccount : messageOf(e, dict, t.apiPartnerSubmit));
    } finally {
      setBusy(null);
    }
  };
  const withdraw = async () => {
    if (busy) return;
    haptic.pick();
    setBusy("withdraw");
    try {
      await api<{ done: boolean }>("/api/v1/me/partner/withdraw", { method: "POST", body: {} });
      await q.refetch();
    } catch (e) {
      setError(messageOf(e, dict, t.apiInternal));
    } finally {
      setBusy(null);
    }
  };

  /* ———— قيد المراجعة ———— */
  if (d.status === "pending" && !showForm) {
    /* 🆕 T921 — `youtube` خانةٌ يرسلها الخادمُ الجديد وحده (خارج العقد، انظر المسار) */
    const yt = (d as MyPartnerPayload & { youtube?: PartnerYoutube | null }).youtube ?? null;
    return (
      <>
        {yt ? <YoutubeCode yt={yt} toast={toast} /> : null}
        <Card style={{ padding: 20, alignItems: "center" }}>
          <Icon name="hourglass" size={26} color={tokens.accent} />
          <Text size={15} weight="700" style={{ marginTop: 8, textAlign: "center" }}>{t.prtUnderReview}</Text>
          <Text size={14} muted style={{ marginTop: 4, textAlign: "center" }}>{t.prtReviewBody}</Text>
          {d.applied_at ? <Text size={12} muted style={{ marginTop: 4, textAlign: "center" }}>{t.prtAppliedAt(formatDate(d.applied_at, t))}</Text> : null}
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginTop: 14 }}>
            <Button size="sm" variant="ghost" label={t.prtCancelApp} busy={busy === "withdraw"} onPress={() => void withdraw()} />
          </View>
          {error ? <Text size={12} color={tokens.error} style={{ marginTop: 10, textAlign: "center" }}>{error}</Text> : null}
        </Card>
        <Disclosure label={t.prtTermsLink}><TermsCard /></Disclosure>
      </>
    );
  }

  /* ———— النموذج: تقديمٌ أوّل · تعديل · بعد الرفض ———— */
  if (showForm) {
    if (!eligible) {
      return (
        <>
          <Requirements x={d.requirements.x} onApplied={() => { setForm(false); void q.refetch(); }} />
          <Disclosure label={t.prtTermsLink}><TermsCard /></Disclosure>
        </>
      );
    }
    return (
      <>
        {d.status === "rejected" ? (
          <Card style={{ padding: 16, alignItems: "center" }}>
            <Icon name="info" size={24} color={tokens.muted} />
            <Text size={15} weight="700" style={{ marginTop: 8, textAlign: "center" }}>{t.prtRejectedTitle}</Text>
            <Text size={14} muted style={{ marginTop: 4, textAlign: "center" }}>{t.prtRejectedBody}</Text>
          </Card>
        ) : null}
        <Group label={t.prtApplyTitle}>
          {/* 🆕 T871 — لا خانات: سطرٌ يقول ما يُرسل (حسابُه في X الموثّق) ثمّ الشروطُ والزرّ */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 14 }}>
            <Icon name="person-check" size={16} color={tokens.accent} />
            <Text size={14} style={{ flex: 1, lineHeight: 22 }}>{pw.formAccountNote}</Text>
          </View>
          <View style={{ padding: 14, gap: 14 }}>
            <AgreeBox checked={terms} onToggle={() => setTerms((v) => !v)} />
            {error ? <Text size={13} color={tokens.error} style={{ lineHeight: 20 }}>{error}</Text> : null}
            <Button label={t.prtSubmit} disabled={!ready} busy={busy === "submit"} onPress={() => void submit()} />
          </View>
        </Group>
        <TermsCard />
      </>
    );
  }

  /* ———— قبل التقديم: وجهُ البرنامج (نموذجُه) ———— */
  const apply = eligible ? <Button label={t.prtApplyJoin} onPress={() => { haptic.pick(); setForm(true); }} /> : null;
  const facts: [string, string][] = [
    [t.prtValRate, t.prtStatCommission],
    [t.prtValPeriod, t.prtStatPeriod],
    [t.prtValMin, t.prtStatMin],
  ];
  const steps: [number, string, string][] = [
    /* 🆕 T871 — الطلبُ ضغطةٌ بحساب X الموثّق، فلا «أخبرنا أين تنشر» */
    [1, t.prtStep1, pw.step1Sub],
    [2, t.prtStep2, t.prtStep2Sub],
    [3, t.prtStep3, t.prtStep3Sub],
  ];
  return (
    <>
      <Card style={{ padding: 22, alignItems: "center" }}>
        <Icon name="people" size={40} color={tokens.accent} />
        <Text size={24} weight="800" style={{ marginTop: 12, textAlign: "center", lineHeight: 34 }}>{t.prtHeroTitle1}</Text>
        <Text size={24} weight="800" style={{ textAlign: "center", lineHeight: 34 }}>{t.prtHeroTitle2}</Text>
        <Text size={14} muted style={{ marginTop: 8, textAlign: "center", lineHeight: 23 }}>{t.prtHeroBody}</Text>
        {apply ? <View style={{ alignSelf: "stretch", marginTop: 16 }}>{apply}</View> : null}
      </Card>

      {eligible ? null : <Requirements x={d.requirements.x} onApplied={() => void q.refetch()} />}

      <Card style={{ flexDirection: "row" }}>
        {facts.map(([v, label], i) => (
          <View key={label} style={{ flex: 1, alignItems: "center", paddingVertical: 14, paddingHorizontal: 4, borderStartWidth: i > 0 ? 1 : 0, borderStartColor: tokens.divider }}>
            <Text size={20} weight="800" color={tokens.accent} numberOfLines={1}>{v}</Text>
            <Text size={12} muted numberOfLines={1} style={{ marginTop: 2 }}>{label}</Text>
          </View>
        ))}
      </Card>

      {/* 🆕 T818 — «ماذا تحصل كشريك» (أحمد «١أ»: المزايا قائمةً قبل التقديم) — صفوفُ الإعدادات نفسُها بلا سهم: شرحٌ لا أبواب */}
      <View style={{ gap: 10 }}>
        <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtPerksTitle}</Text>
        <Group>
          <Row icon="trending" title={t.prtPerkTier} subtitle={t.prtPerkTierSub} />
          <Row icon="sparkle-star" title={t.prtPerkPlus} subtitle={t.prtPerkPlusSub} />
          <Row icon="person-plus" title={t.prtPerkGift} subtitle={t.prtPerkGiftSub} />
          <Row icon="chart" title={t.prtPerkBadge} subtitle={t.prtPerkBadgeSub} />
        </Group>
      </View>

      <View style={{ gap: 10 }}>
        <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtHowTitle}</Text>
        <Card>
          {steps.map(([n, title, sub], i) => (
            <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.divider }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text size={14} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{String(n)}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text size={14} weight="700">{title}</Text>
                <Text size={12} muted style={{ marginTop: 2 }}>{sub}</Text>
              </View>
            </View>
          ))}
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtWhoTitle}</Text>
        <Card>
          <View style={{ padding: 14 }}><Text size={14} weight="700">{t.prtWhoHead}</Text></View>
          {[t.prtWho1, t.prtWho2, t.prtWho3].map((line) => (
            <View key={line} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: tokens.divider }}>
              <Done />
              <Text size={14} style={{ flex: 1 }}>{line}</Text>
            </View>
          ))}
        </Card>
      </View>

      {apply}

      <Disclosure label={t.prtTermsLink}><TermsCard /></Disclosure>

      <Text size={12} muted style={{ textAlign: "center" }}>{t.prtReviewNote}</Text>
    </>
  );
}

const GOLD_JOIN_WORDS = {
  ar: {
    head: "أنت عضو Gold — مقعدك محجوز",
    link: "رابط إحالة خاص بك من أول يوم",
    x: "اربط حساب X لتعرض قناتك",
    join: "انضم الآن",
    after: "بعد الانضمام يظهر رابطك وأرباحك في هذه الصفحة",
  },
  en: {
    head: "You're Gold — your seat is reserved",
    link: "Your own referral link from day one",
    x: "Link your X account to show your channel",
    join: "Join now",
    after: "Once you join, your link and earnings appear on this page",
  },
} as const;

/**
 * 🆕 D-gold-perks — **انضمامُ عضو Gold** (تصميمُ «Partner للذهبي» الذي اختاره أحمد: «مثل هنا»): بطاقةٌ بإطارٍ ذهبيّ فيها الشارةُ
 * وسطرا الميزة، ثمّ الموافقةُ و«انضم الآن». حسابُ X هنا اختياريّ (يعرض القناة) لا شرط — الشرطان لطلب بلس وحدَه (D-855).
 * الحارسُ في جسم `join_partner_gold`، والنجاحُ يعيد السؤالَ فتظهر لوحةُ الشريك (`PartnerDashboard`) مكانَ هذا.
 */
function GoldJoin({ q, xDone, terms }: { q: UseQueryResult<MyPartnerPayload>; xDone: boolean; terms: React.ReactNode }) {
  const { t, tokens, locale } = useApp();
  const w = GOLD_JOIN_WORDS[locale === "en" ? "en" : "ar"];
  const goldInk = useGoldText();
  const router = useRouter();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const join = async () => {
    if (busy || !agree) return;
    haptic.pick();
    setBusy(true);
    setError(null);
    try {
      await api<{ code: string | null }>("/api/v1/me/partner/join", { method: "POST", body: { terms: true } });
      haptic.success();
      /* صحُّ «برنامج الشركاء» في صفحة الاشتراك يقرأ `account.partner` من الإعدادات — تُبطَل هنا وإلا بقي «انضم» بعد الرجوع */
      invalidateSettings();
      await q.refetch();
    } catch (e) {
      setError(messageOf(e, t as unknown as Record<string, unknown>, t.apiPartnerSubmit));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Card style={{ padding: 22, alignItems: "center" }}>
        <Icon name="people" size={40} color={tokens.accent} />
        <Text size={24} weight="800" style={{ marginTop: 12, textAlign: "center", lineHeight: 34 }}>{t.prtHeroTitle1}</Text>
        <Text size={24} weight="800" style={{ textAlign: "center", lineHeight: 34 }}>{t.prtHeroTitle2}</Text>
        <Text size={14} muted style={{ marginTop: 8, textAlign: "center", lineHeight: 23 }}>{t.prtHeroBody}</Text>
      </Card>
      <View style={{ borderRadius: radius.card, borderWidth: 1.5, borderColor: GOLD_FRAME, backgroundColor: tokens.surface, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <IdentityBadges flags={{ partner: false, plus: true, founder: false, verified: false, gold: true }} nameSize={18} />
          <Text size={15} weight="700" color={goldInk} style={{ flex: 1 }}>{w.head}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Done />
          <Text size={14} style={{ flex: 1 }}>{w.link}</Text>
        </View>
        <Pressable
          onPress={xDone ? undefined : () => router.push({ pathname: "/settings/[section]", params: { section: "verify" } })}
          disabled={xDone}
          accessibilityRole={xDone ? undefined : "button"}
          style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          {xDone ? <Done /> : <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: tokens.muted }} />}
          <Text size={14} muted={!xDone} style={{ flex: 1 }}>{w.x}</Text>
          {xDone ? null : <Chevron />}
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 4 }}>
        <AgreeBox checked={agree} onToggle={() => setAgree((v) => !v)} />
      </View>
      {error ? <Text size={13} color={tokens.error} style={{ lineHeight: 20, paddingHorizontal: 4 }}>{error}</Text> : null}
      <Button label={w.join} disabled={!agree} busy={busy} onPress={() => void join()} />
      <Text size={12} muted style={{ textAlign: "center" }}>{w.after}</Text>
      {terms}
    </>
  );
}

/** خانةُ الموافقة على الشروط — واحدةٌ لطلب بلس ولانضمام Gold (مراجعةٌ مستقلّة: نسختان كانتا ستتباعدان) */
function AgreeBox({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  const { t, tokens } = useApp();
  return (
    <Pressable onPress={() => { haptic.pick(); onToggle(); }} accessibilityRole="checkbox" accessibilityState={{ checked }} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: checked ? tokens.accent : tokens.muted, backgroundColor: checked ? tokens.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
        {checked ? <Icon name="check" size={12} color={tokens.onAccent} /> : null}
      </View>
      <Text size={14} style={{ flex: 1 }}>{t.prtTermsAgree}</Text>
    </Pressable>
  );
}

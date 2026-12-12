import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon, type IconName } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import type { ToastHostRef } from "../HoldHost";
import { Group, Row, Field } from "./ui";
import { messageOf } from "./api";
import { LinkCard } from "./LinkCard";
import { ogOfSharePath } from "../share/LinkSharePreview";
import { formatDate, timeAgo } from "@/core/when";
import { PARTNER_TIERS, partnerMoney, partnerRateLabel, partnerTier } from "@/core/billing";
import type { PartnerDashboard as Dash, PartnerDetailsBody, PartnerPayout } from "@/core/contracts/profile";

/**
 * ====== لوحةُ الشريك أصليّةً — الدفعةُ ٢ (🆕 D-1362 · Phase 11-V · V-C · C7 — ١١ أكتوبر ٢٠٢٦) ======
 *
 * **أمرُ أحمد: «نفذ الدفعة الثانية»**. أقسامُ لوحة الويب بترتيبها (نموذجُه الثالث، D-770c · D-858 · D-901): استكمالُ البيانات في
 * رأسها ما دام فيها نقص · الأرباحُ المتاحة وزرُّ التحويل · طلباتُ التحويل · رابطُ الشريك · العدّاداتُ الأربعة · «عمولتك» · حركةُ
 * الأرباح · «بيانات التحويل» مطويّةً بعد الاكتمال · «شروط الشركاء».
 *  - 🔑 **الأرقامُ تُقرأ ولا تُثبَّت**: الرصيدُ صفرٌ **بالواقع** حتى يُفتح الدفع، والزرُّ يقول «بانتظار الربط» ما دام صفراً ويصير
 *    طلباً حقيقيّاً من نفسه حين يبلغ الحدّ (D-901) — والحارسُ في جسم `request_payout` لا هنا.
 *  - 🗑️ D-1364 — **لا وثيقةَ هويّة** (قرارُ أحمد «1 أ»، نقضُ شطرها في D-858): لم يشترطها حارسٌ ولا تحويل، فكانت تُجمع بلا
 *    غرض. الاستكمالُ ثلاثة: توثيقُ X · بياناتُ البنك · الجوال. يُعاد بحثُها مع فتح الدفع.
 *  - ⚖️ **«اشتركوا» صفرٌ حقيقيّ**: `subscribed_at` لا يكتبه شيءٌ قبل قناة الاشتراك (حجّةُ الصفحة).
 *  - الأرقامُ لاتينيّةٌ كبقيّة الشاشة؛ والمبلغُ بخانتين.
 */
const MIN_PAYOUT = 100;


function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  const { tokens } = useApp();
  return <View style={[{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden" }, style]}>{children}</View>;
}

function Done() {
  const { tokens } = useApp();
  return (
    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
      <Icon name="check" size={11} color={tokens.accent} />
    </View>
  );
}

export function PartnerDashboard({
  d,
  xDone,
  gold = false,
  refetch,
  toast,
  disclosure,
  terms,
  ended = false,
  head,
  footer,
}: {
  d: Dash;
  xDone: boolean;
  /** 🆕 المهمة ٣٧٠ (قرارُ أحمد «٣ ب فقط للقولد يسقط») — شريكُ Gold لا يُطلب منه توثيقُ X في الاستكمال */
  gold?: boolean;
  refetch: () => Promise<unknown>;
  toast: React.RefObject<ToastHostRef | null>;
  /** السطرُ المطويُّ وبطاقةُ الشروط من `PartnersTab` — نسخةٌ واحدةٌ منهما في التبويب كلِّه */
  disclosure: (label: string, children: React.ReactNode) => React.ReactNode;
  terms: React.ReactNode;
  /** 🆕 T853 — شراكةٌ انتهت (الهجرة ٣١٤): اللوحةُ نفسُها بلا رابطٍ ولا مستوى عمولة — رصيدُه وتحويلاتُه تبقى («٢أ») */
  ended?: boolean;
  /** 🆕 T853 — «انتهت شراكتك» وبابُ العودة في رأس اللوحة */
  head?: React.ReactNode;
  /** 🆕 T853 — «إنهاء الشراكة» في ذيلها */
  footer?: React.ReactNode;
}) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  /* 🆕 المهمة ٣٧٠ — المبلغُ بفاصلة الويب نفسِها («١٨٫٤٨» بالعربيّة) */
  const money = (n: number) => partnerMoney(n, locale);
  const dict = t as unknown as Record<string, unknown>;
  const [f, setF] = useState<PartnerDetailsBody>({ iban: d.details.iban, bankName: d.details.bank_name, accountName: d.details.account_name, phone: d.details.phone });
  const [busy, setBusy] = useState<"save" | "payout" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  /* المحفوظُ يعود من الخادم مطبَّعاً (آيبانٌ بلا فراغات · جوالٌ دوليّ) — الحقولُ تأخذه بعد كلِّ حفظٍ ناجح */
  useEffect(() => {
    setF({ iban: d.details.iban, bankName: d.details.bank_name, accountName: d.details.account_name, phone: d.details.phone });
  }, [d.details.iban, d.details.bank_name, d.details.account_name, d.details.phone]);

  const bankDone = !!(d.details.iban && d.details.bank_name && d.details.account_name);
  const setupDone = (xDone || gold) && bankDone && !!d.details.phone;
  const canRequest = d.available >= MIN_PAYOUT && !d.has_pending_payout;
  const conv = d.clicks > 0 ? Math.round((d.joined / d.clicks) * 100) : 0;
  /* 🆕 T818 — مستوى العمولة (التصميم «ج»): بعدد «اشتركوا» نفسِه الذي يحسب به الخادمُ نسبةَ كلِّ مشترك (`partnerShareFor`) */
  const subs = d.subscribed ?? 0;
  const tier = partnerTier(subs);
  const ready = !!(f.iban.trim() && f.bankName.trim() && f.accountName.trim() && f.phone.trim());
  const set = (k: keyof PartnerDetailsBody) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const save = async () => {
    if (busy || !ready) return;
    haptic.pick();
    setBusy("save");
    setFormError(null);
    try {
      await api<{ done: boolean }>("/api/v1/me/partner/details", { method: "POST", body: f });
      await refetch();
      toast.current?.say(t.prtDetailsSaved, undefined, undefined, "success");
    } catch (e) {
      setFormError(messageOf(e, dict, t.apiPartnerSave));
    } finally {
      setBusy(null);
    }
  };

  const requestPayout = async () => {
    if (busy || !canRequest) return;
    haptic.pick();
    setBusy("payout");
    setPayError(null);
    try {
      /* الرصيدُ كلُّه كما في الويب — والخادمُ يعيد فحصَه على رصيده هو لا على هذا الرقم */
      await api<{ done: boolean }>("/api/v1/me/partner/payout", { method: "POST", body: { amount: d.available } });
      await refetch();
      setPaid(true);
    } catch (e) {
      setPayError(messageOf(e, dict, t.apiInternal));
    } finally {
      setBusy(null);
    }
  };

  const payoutChip = (s: PartnerPayout["status"]): { label: string; bg: string; fg: string } =>
    s === "paid"
      ? { label: t.prtPayoutStPaid, bg: `${tokens.success}26`, fg: tokens.success }
      : s === "rejected"
        ? { label: t.prtPayoutStRejected, bg: tokens.surface2, fg: tokens.muted }
        : { label: s === "approved" ? t.prtPayoutStApproved : t.prtPayoutStPending, bg: `${tokens.accent}26`, fg: tokens.accent };

  /* كتلةُ الاستكمال — قطعةٌ واحدةٌ لموضعيها (رأسُ اللوحة ما دام فيها نقص · خلف «بيانات التحويل» بعد الاكتمال): D-858 */
  const setup = (
    <View style={{ gap: 12 }}>
      {gold ? null : (
        <Group>
          <Row icon="person-check" title={t.prtReqX} onPress={xDone ? undefined : () => router.push({ pathname: "/settings/[section]", params: { section: "verify" } })} trailing={xDone ? <Done /> : undefined} />
        </Group>
      )}
      <Group>
        <Field label={t.prtBankIban} value={f.iban} onChange={set("iban")} maxLength={34} ltr placeholder="SA0380000000608010167519" />
        <Field label={t.prtBankName} value={f.bankName} onChange={set("bankName")} maxLength={60} />
        <Field label={t.prtBankHolder} value={f.accountName} onChange={set("accountName")} maxLength={80} />
        <Field label={t.prtPhoneField} value={f.phone} onChange={set("phone")} maxLength={20} ltr placeholder="05xxxxxxxx" />
        <View style={{ padding: 14, gap: 12 }}>
          {formError ? <Text size={13} color={tokens.error} style={{ lineHeight: 20 }}>{formError}</Text> : null}
          <Button label={t.prtSaveDetails} disabled={!ready} busy={busy === "save"} onPress={() => void save()} />
        </View>
      </Group>
    </View>
  );

  const stats: [number, string, string][] = [
    [d.clicks, t.prtStatClicks, ""],
    [d.joined, t.prtStatJoined, ""],
    /* 🆕 المهمة ٣٧٠ — «اشتركوا» من دفتر العمولات (كان صفراً مثبَّتاً)؛ خادمٌ أقدمُ لا يرسله ⇒ صفرٌ كما كان */
    [d.subscribed ?? 0, t.prtStatPaid, ""],
    [conv, t.prtStatConv, "%"],
  ];
  const chips: [IconName, string][] = [
    ["people", t.prtChipDirect],
    ["calendar", t.prtChipHold],
    ["chart", t.prtChipNet],
  ];

  return (
    <>
      {head}
      {setupDone ? null : (
        <View style={{ gap: 10 }}>
          <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtSetupTitle}</Text>
          <Text size={12} muted style={{ paddingHorizontal: 4, lineHeight: 19 }}>{t.prtSetupBody}</Text>
          {setup}
        </View>
      )}

      {/* الأرباحُ المتاحة — المبلغُ بلون الهويّة والتحويلُ في الطرف */}
      <Card style={{ padding: 16 }}>
        <Text size={12} weight="600" muted>{t.prtEarnLabel}</Text>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 }}>
          <Text size={30} weight="800">{t.prtCurrency}</Text>
          <Text size={30} weight="800" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{money(d.available)}</Text>
        </View>
        {/* 🆕 المهمة ٣٧٠ — «قيد التعليق» عمولاتٌ في ثلاثينها الأولى كالويب منذ R184 (كان مجموعَ طلبات الصرف، وهي في قائمتها أسفل) */}
        <Text size={14} muted style={{ marginTop: 2 }}>{`${t.prtCurrency} ${money(d.on_hold ?? d.pending)} ${t.prtPendingSuffix}`}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 12 }}>
          <Text size={12} muted style={{ flex: 1 }}>{t.prtMinPayout}</Text>
          {/* ثلاثُ حالاتٍ صادقة (D-901): صفرٌ = «بانتظار الربط» · دون الحدّ أو طلبٌ معلَّق = «سحب» معطَّل · بلغ الحدّ = طلبٌ حقيقيّ */}
          <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: tokens.accent, opacity: canRequest ? 1 : 0.5 }}>
            <Button
              size="sm"
              variant="ghost"
              label={canRequest ? t.prtRequestPayout : d.available === 0 && !d.has_pending_payout ? t.prtAwaitingLink : t.prtWithdraw}
              disabled={!canRequest}
              busy={busy === "payout"}
              onPress={() => void requestPayout()}
            />
          </View>
        </View>
        {payError ? <Text size={12} color={tokens.error} style={{ marginTop: 8 }}>{payError}</Text> : null}
        {paid && !payError ? <Text size={12} color={tokens.success} style={{ marginTop: 8 }}>{t.prtPayoutOk}</Text> : null}
      </Card>

      {/* طلباتُ التحويل — تظهر حين يكون لها صفٌّ واحدٌ على الأقلّ (فراغُها اليوم حقيقيّ) */}
      {d.payouts.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtPayoutsListTitle}</Text>
          <Card>
            {d.payouts.map((r, i) => {
              const chip = payoutChip(r.status);
              const when = r.requested_at ? formatDate(r.requested_at, t) : "";
              return (
                <View key={r.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.divider }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text size={14} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{`${t.prtCurrency} ${money(r.amount)}`}</Text>
                    <Text size={12} muted>{[when, r.note].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <View style={{ borderRadius: radius.pill, backgroundColor: chip.bg, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text size={12} weight="700" color={chip.fg}>{chip.label}</Text>
                  </View>
                </View>
              );
            })}
          </Card>
        </View>
      ) : null}

      {ended || !d.url ? null : (
        <View style={{ gap: 10 }}>
          <Text size={12} weight="600" muted style={{ paddingHorizontal: 4, marginBottom: -4 }}>{t.prtYourLink}</Text>
          <LinkCard url={d.url} toast={toast} og={ogOfSharePath(d.url.replace(/^https?:\/\/[^/]+/, ""))} />
        </View>
      )}

      {/* الأرقامُ الأربعة — نقرات · انضمّوا · اشتركوا · التحويل */}
      <Card style={{ flexDirection: "row" }}>
        {stats.map(([n, label, unit], i) => (
          <View key={label} style={{ flex: 1, alignItems: "center", paddingVertical: 14, paddingHorizontal: 4, borderStartWidth: i > 0 ? 1 : 0, borderStartColor: tokens.divider }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 2, direction: "ltr" }}>
              <Text size={22} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{n.toLocaleString("en-US")}</Text>
              {unit ? <Text size={12} weight="700" muted>{unit}</Text> : null}
            </View>
            <Text size={12} muted numberOfLines={1} style={{ marginTop: 2 }}>{label}</Text>
          </View>
        ))}
      </Card>

      {/* عمولتك وثلاثُ رقائقِ شروطٍ مصغّرة (D-781) — 🆕 T818 (التصميم «ج»): نسبةُ مشتركك القادم، ومسارُ المستويات، وكم بقي.
          🆕 T853 — وتسقط للمنتهية شراكتُه: لا مشتركَ قادماً يُحتسب له */}
      {ended ? null : (
      <Card style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
          <Text size={15} weight="700">{t.prtCommTitle}</Text>
          <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{t.prtTierPaid(subs)}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 }}>
          <Text size={30} weight="800" color={tokens.accent}>{partnerRateLabel(tier.share, locale)}</Text>
          <Text size={12} muted>{t.prtTierNext}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 12 }}>
          {PARTNER_TIERS.map((step, i) => {
            const end = PARTNER_TIERS[i + 1]?.from ?? step.from;
            const fill = end === step.from ? (subs + 1 >= step.from ? 1 : 0) : Math.min(1, Math.max(0, (subs + 1 - step.from) / (end - step.from)));
            return (
              <View key={step.from} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: tokens.surface2, overflow: "hidden" }}>
                <View style={{ width: `${Math.round(fill * 100)}%`, height: "100%", borderRadius: 3, backgroundColor: tokens.accent }} />
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
          {PARTNER_TIERS.map((step) => (
            <Text key={step.from} size={12} weight="700" color={tier.share >= step.share ? tokens.accent : tokens.muted} style={{ flex: 1, textAlign: "center" }}>{partnerRateLabel(step.share, locale)}</Text>
          ))}
        </View>
        <Text size={14} weight="600" style={{ marginTop: 10, lineHeight: 22 }}>
          {tier.next ? t.prtTierLeft(tier.next.left, partnerRateLabel(tier.next.share, locale)) : t.prtTierTop}
        </Text>
        <Text size={14} muted style={{ marginTop: 4, lineHeight: 22 }}>{t.prtCommBody}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14 }}>
          {chips.map(([icon, label], i) => (
            <View key={icon} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 4, borderStartWidth: i > 0 ? 1 : 0, borderStartColor: tokens.divider }}>
              <Icon name={icon} size={15} color={tokens.muted} />
              <Text size={12} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>
      )}

      {/* حركةُ الأرباح — 🆕 المهمة ٣٧٠: سطورُ الدفتر (عمولةٌ · استرجاع) بآخرها أوّلاً كالويب، وفارغةٌ بحقٍّ حتى أوّل دفعة */}
      <View style={{ gap: 10 }}>
        <Text size={15} weight="700" style={{ paddingHorizontal: 4 }}>{t.prtActivityTitle}</Text>
        {d.activity && d.activity.length > 0 ? (
          <Card>
            {d.activity.map((r, i) => (
              <View key={`${r.created_at}-${i}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.divider }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text size={14} weight="600">{r.kind === "reversed" ? t.prtActReversed : t.prtActEarned}</Text>
                  <Text size={12} muted>{timeAgo(r.created_at, t)}</Text>
                </View>
                <Text size={14} weight="700" color={r.kind === "reversed" ? tokens.error : tokens.accent} style={{ fontVariant: ["tabular-nums"], writingDirection: "ltr" }}>{`${t.prtCurrency} ${money(r.amount)}`}</Text>
              </View>
            ))}
          </Card>
        ) : (
        <Card style={{ padding: 24, alignItems: "center" }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            <Icon name="card" size={24} color={tokens.accent} />
          </View>
          <Text size={15} weight="700" style={{ marginTop: 12, textAlign: "center" }}>{t.prtNoEarnTitle}</Text>
          <Text size={14} muted style={{ marginTop: 4, textAlign: "center" }}>{t.prtNoEarnBody}</Text>
        </Card>
        )}
      </View>

      {setupDone ? disclosure(t.prtDetailsTitle, setup) : null}
      {disclosure(t.prtTermsLink, terms)}
      {footer}
    </>
  );
}

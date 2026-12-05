import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { FlatList, Linking, Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { softGet, write } from "../api";
import { useApp } from "../state";
import { Button, Text, TextInput } from "../ui";
import { Icon } from "../icons";
import { Chip } from "../library/Chip";
import { Sheet } from "../library/Sheet";
import { radius } from "../theme";
import { posterUrl, profileUrl } from "@/core/media";
import { num } from "@/core/i18n";
import { ageBadge, ageInfo, ageA11y, type AgeBadge } from "@/core/ageRating";
import type { CreateListBody, FavoriteBody, ListToggleItemBody, TitleExtrasPayload } from "../contracts";
import type { IconName } from "../icons";
import { haptic } from "../haptics";
import { railGrow, useRtlRailPin } from "../rtlRailPin";
import { SYSTEM_FONT_CAP } from "../fontScale";
/* T727 — الصفوفُ الأفقيّةُ تنزف إلى حافّة الشاشة بحشوة الصفحة نفسِها (٣٦ على الآيباد) لا ١٦ صمّاء */
import { PAGE_PAD } from "../layout";

/**
 * ====== ملحقاتُ صفحة العمل أصليّةً — Phase 11-D · D2 (D-956) ======
 *
 * ردٌّ ثانٍ (`/api/v1/title/{kind}/{id}/extras`) يلحق بالبطل: **سطرُ IMDb/RT/العمر**
 * (`HeroRatings`) و**نبضُ العمل** (`TitlePulse`) و**أين أشاهده** (`WatchChip` —
 * ورقةٌ بمجموعات اشتراك/مجّاني/إيجار/شراء وروابطِ المزوّدين؛ بلا رابطٍ ⇢ بحثٌ في
 * المزوّد) و**المفضّل** و**«إلى قائمة»** (`TitleActions`) و**الطاقم** (`CastRail` —
 * الوجهُ إلى `/person/:id` باباً) و**السلسلةُ والمشابهات** (`RelatedTitles` — دفعٌ إلى
 * شاشة العمل نفسِها). **لا يحبس البطلَ**: كلُّ قسمٍ يظهر حين يصل.
 */
export const extrasKey = (kind: "tv" | "movie", id: number) => ["title:extras", kind, id] as const;

export function useExtras(kind: "tv" | "movie", id: number) {
  return useQuery({
    queryKey: extrasKey(kind, id),
    /* D-1141 — التقييماتُ و«أين تشاهد» عامّة: لا تنتظر الرمز؛ `containing`/`favorite` تُقرأ بعد الترقية */
    queryFn: () => softGet<TitleExtrasPayload>(`/api/v1/title/${kind}/${id}/extras`),
    staleTime: 5 * 60_000,
  });
}

/** سطرُ التقييمات الخارجيّة + النبض — تحت الأنواع في البطل */
/** D-1020 — `compact`: IMDb وRT وحدَهما في سطر الترويسة (النبضُ يبقى في المجتمع) */
/**
 * 🆕 D-1030 — **نبضُ المجتمع قطعةٌ واحدة** (طلبُ أحمد بلقطتين: «حطّ تقييم المجتمع مثل ما هو ظاهر في
 * الويب فيو» — في طرف سطر الاسم): نجمةٌ بمتوسّط تقييمهم وعددُهم بين قوسين — شكلُ الويب
 * (`★ 9.0 (2)`) **بلا القلب** (حكمُ أحمد أدناه). كان مرسوماً داخل `RatingsLine` غيرِ المضغوط وحدَه، والترويسةُ
 * (المضغوطة) لا تراه. **استخراجٌ لا نسخ** (درسُ D-289): المكانان يقرآن هذا المكوّن. والبياناتُ `x.pulse`
 * في الردّ أصلاً. عملٌ بلا قلبٍ ولا تقييم لا يرسم شيئاً — صفرٌ بجانب قلبٍ إعلانُ فراغ.
 */
export function Pulse({ x, mine, onPress }: { x: TitleExtrasPayload | undefined; mine?: number | null; onPress?: () => void }) {
  const { t, tokens, locale } = useApp();
  const p = x?.pulse;
  /* 🆕 D-1034 — **النجمةُ بابُ التقييم الدائم** حين يُمرَّر `onPress` (الترويسة): صفُّ النجوم حُذف و«شاهدته»
     قلّاب، فلا بدّ من بابٍ للتعديل ولمن يقيّم في منتصف الموسم. فبلا مقيِّمين تُرسم **نجمةٌ مفرَّغةٌ خافتة**
     بدل الفراغ — بابٌ يختفي حين لا أحدَ قيّم بابٌ مكسور. وممتلئةٌ لمن قيّم. */
  if (onPress)
    return (
      <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.rateTitle} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.7 : 1 })}>
        <Icon name={p && p.votes > 0 || mine != null ? "star-filled" : "star"} size={p && p.votes > 0 ? 13 : 16} color={p && p.votes > 0 || mine != null ? tokens.accent : tokens.muted} />
        {p && p.votes > 0 ? (
          <>
            <Text size={12} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{p.avg.toFixed(1)}</Text>
            <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>({num(p.votes, locale)})</Text>
          </>
        ) : null}
      </Pressable>
    );
  /* ⚖️ حكمُ أحمد على المسودّة: «القلب شيله، بس تقييم المجتمع» — النجمةُ والمتوسّطُ والعددُ وحدَها.
     القلبُ عدّادُ إعجابٍ لا تقييم، ومكانُه تبويبُ المجتمع. فبلا مقيِّمين لا يُرسم شيء. */
  if (!p || p.votes === 0) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {p.votes > 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="star-filled" size={13} color={tokens.accent} />
          <Text size={12} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{p.avg.toFixed(1)}</Text>
          <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>({num(p.votes, locale)})</Text>
        </View>
      ) : null}
    </View>
  );
}

/** 🆕 D-1506 — `onArt`: السطرُ فوق بطل صفحة العمل الداكن في كلِّ ثيم — الأرقامُ بيضاء (والعمرُ شارةٌ ملوّنة منذ T492) */
export function RatingsLine({ x, compact = false, onArt = false }: { x: TitleExtrasPayload | undefined; compact?: boolean; onArt?: boolean }) {
  if (!x) return null;
  const r = x.ratings;
  const age = ageBadge(r?.rated);
  const p = x.pulse;
  if (!r && p.hearts === 0 && p.votes === 0) return null;
  if (compact && !r?.imdb && !r?.rt) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: compact ? 2 : 6 }}>
      {r?.imdb ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {/* 🆕 D-1479 — شارةُ IMDb الصفراء بخطٍّ أسود كالويب (`RatingMarks`)، لا كلمةٌ صفراء تضيع فوق الصورة (لقطةُ أحمد) */}
          <View style={{ backgroundColor: "#F5C518", borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
            <Text size={10} weight="800" color="#000">IMDb</Text>
          </View>
          <Text size={13} weight="700" color={onArt ? "#fff" : undefined} style={{ fontVariant: ["tabular-nums"] }}>{r.imdb}</Text>
        </View>
      ) : null}
      {r?.rt ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Text size={9} weight="800" color="#FA320A">RT</Text>
          <Text size={13} weight="700" color={onArt ? "#fff" : undefined} style={{ fontVariant: ["tabular-nums"] }}>{r.rt}</Text>
        </View>
      ) : null}
      {/* ⚖️ T492 → 🆕 T494 — **الرمزُ الرسميُّ بلون درجته، والضغطُ يفتح تعريفه** (`AgeChip` — وصفةُ الويب نفسُها `core/ageRating`) */}
      {age ? <AgeChip b={age} /> : null}
      {!compact ? <Pulse x={x} /> : null}
    </View>
  );
}

/**
 * 🆕 T494 — **شارةُ التصنيف العمريّ وورقةُ تعريفه** (أحمد ٢١ نوفمبر: «خلها بالأحرف مثل الرسمي و إذا ضغط عليها الشخص يطلع التعريف و شرح
 * لها»، ثمّ «نفذ» على الصور): الرمزُ الرسميُّ (R · TV-MA · PG-13…) بلون درجته، والضغطُ يفتح الورقةَ الواحدة (`Sheet`): العنوانُ
 * المعنى بكلمة، وتحته الشارةُ ومصدرُها، ثمّ الشرحُ، ثمّ «السُّلَّم» — رموزُ عائلته من الأطفال إلى الكبار، رمزُه مضاءٌ بحلقة والباقي
 * باهت. النصُّ كلُّه من `ageInfo` — ما يقوله الويبُ حرفاً (`AgeMark.tsx`). مكوّنٌ مستقلٌّ لأنّ `RatingsLine` يعود مبكّراً قبل أيِّ hook.
 */
function AgeTag({ b, big = false }: { b: AgeBadge; big?: boolean }) {
  return (
    <View style={{ backgroundColor: b.bg, borderRadius: big ? 6 : 4, paddingHorizontal: big ? 8 : 5, paddingVertical: big ? 3 : 1 }}>
      <Text size={big ? 13 : 10} weight="800" color={b.fg} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>{b.text}</Text>
    </View>
  );
}

/** 🆕 T682 — شارةُ العمر وحدَها (التصميم ب يضعها في طرف سطر «مسلسل · السنة · المواسم»): الشارةُ نفسُها وورقتُها نفسُها */
export function AgeMark({ x }: { x: TitleExtrasPayload | undefined }) {
  const b = ageBadge(x?.ratings?.rated);
  return b ? <AgeChip b={b} /> : null;
}

function AgeChip({ b }: { b: AgeBadge }) {
  const { t, tokens, locale } = useApp();
  const [open, setOpen] = useState(false);
  const info = ageInfo(b, locale);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={ageA11y(b, t.ageRating, locale)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        <AgeTag b={b} />
      </Pressable>
      {open ? (
        <Sheet
          title={info.name}
          onClose={() => setOpen(false)}
          header={
            <View style={{ gap: 6 }}>
              <Text size={17} weight="800">{info.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <AgeTag b={b} big />
                <Text size={12} muted style={{ flexShrink: 1 }}>{info.source}</Text>
              </View>
            </View>
          }
        >
          <View style={{ gap: 20, paddingBottom: 8 }}>
            <Text size={15} style={{ lineHeight: 25 }}>{info.desc}</Text>
            <View style={{ gap: 10 }}>
              <Text size={12} weight="700" muted>{info.ladderLabel}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                {info.ladder.map((x) => (
                  <View key={x.text} style={x.on ? { borderRadius: 7, borderWidth: 2, borderColor: tokens.fg, padding: 2, margin: -4 } : { opacity: 0.35 }}>
                    <AgeTag b={x} />
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text size={11} muted>{info.young}</Text>
                <Text size={11} muted>{info.old}</Text>
              </View>
            </View>
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

/** «أين أشاهده» — رقاقةٌ تفتح ورقةَ المزوّدين (نسخةُ `WatchChip`) */
/**
 * D-1020 — `icon`: صيغةُ الترويسة (أسفل يمين الصورة)؛ الضغطُ يفتح الورقةَ نفسَها.
 * D-1111 — صارت رقاقةَ شاشةٍ بكلمة بدل شعار المنصّة الأولى؛ ثمّ D-1119 — مربّعُ شاشةٍ بعدد منصّات الاشتراك.
 */
export function WatchWhere({ x, icon = false, bar }: { x: TitleExtrasPayload | undefined; icon?: boolean; bar?: string }) {
  const { t, tokens, locale } = useApp();
  const [open, setOpen] = useState(false);
  if (!x?.watch) return null;
  const w = x.watch;
  const first = w.groups[0]?.providers.slice(0, 3) ?? [];
  return (
    <>
      {bar ? (
        /* 🆕 T682 — **التصميم ب**: أيقونةُ الشاشة في الشريط العلويّ بلا مربّع (أحمد ١ ديسمبر: «بدون المربع والعدد فوقها»)،
           والعددُ دائرةٌ صفراءُ صافيةٌ على زاويتها العليا من جهة الطرف — بلا حلقةٍ داكنة («بدون حدود»). لونُ الأيقونة لونُ الشريط
           (`bar`): أبيضُ فوق الخلفيّة ولونُ النصّ حين يصير الشريطُ بلون الصفحة. العددُ منصّاتُ الاشتراك وحدَها كما في D-1119 */
        (() => {
          const subs = w.groups.find((g) => g.key === "flatrate")?.providers.length ?? 0;
          return (
            <Pressable
              onPress={() => setOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={subs > 0 ? `${t.watchWhereTitle} · ${num(subs, locale)}` : t.watchWhereTitle}
              hitSlop={{ top: 6, bottom: 6 }}
              style={({ pressed }) => ({ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
            >
              <Icon name="tv" size={22} color={bar} />
              {subs > 0 ? (
                <View style={{ position: "absolute", top: 2, end: 2, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                  <Text fixed size={11} weight="700" color="#111" style={{ lineHeight: 13 }}>{num(subs, locale)}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })()
      ) : icon ? (
        /* D-1111 ⇒ 🆕 D-1119 — **مربّعُ شاشةٍ زجاجيٌّ بعدد المنصّات** (أحمد بدّل اختيارَه من «E» الرقاقة إلى
           «B»، ثمّ: «لا يحسب الإيجار والشراء — بس منصّات العرض الرسميّة باشتراك»). المربّعُ زجاجُ زرّي الرجوع
           والنقاط فوقه نفسُه (`rgba(0,0,0,.45)`) ومقاسُ الشعار القديم (٤٠ · D-1020) — لا شكلَ جديد في الترويسة.
           **الرقمُ عددُ منصّات الاشتراك وحدَها** — الإيجارُ والشراءُ متجرٌ لا «أين يُعرض»، ويبقيان في الورقة.
           🆕 D-1137 — **والرقمُ يظهر من واحد** (أحمد بلقطةٍ محوَّطة على The Pitt: «لأنّه منصّة وحدة ما يطلع رقم ..
           إذا منصّة وحدة خلّه يظهر رقم 1»): غيابُه عند الواحد كان يُقرأ «لا منصّة» لا «منصّةٌ واحدة» — ينقض ذيلَ D-1119.
           ويغيب عند الصفر وحده (لا اشتراك: إيجارٌ أو شراءٌ فقط). والورقةُ نفسُها تفتح. */
        (() => {
          const subs = w.groups.find((g) => g.key === "flatrate")?.providers.length ?? 0;
          return (
            <Pressable
              onPress={() => setOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={subs > 0 ? `${t.watchWhereTitle} · ${num(subs, locale)}` : t.watchWhereTitle}
              hitSlop={6}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: radius.control, backgroundColor: "rgba(0,0,0,0.45)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
            >
              <Icon name="tv" size={20} color="#fff" />
              {subs > 0 ? (
                <View style={{ position: "absolute", top: -6, end: -6, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: tokens.accent, borderWidth: 2, borderColor: tokens.bg, alignItems: "center", justifyContent: "center" }}>
                  <Text fixed size={11} weight="700" color={tokens.bg} style={{ lineHeight: 13 }}>{num(subs, locale)}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })()
      ) : (
      <Pressable onPress={() => setOpen(true)} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingStart: 6, paddingEnd: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface }}>
        <View style={{ flexDirection: "row" }}>
          {first.map((p, i) => (
            <View key={p.id} style={{ width: 24, height: 24, borderRadius: 6, overflow: "hidden", marginStart: i ? -6 : 0, borderWidth: 1, borderColor: tokens.bg, backgroundColor: tokens.surface2 }}>
              {p.logo_path ? <Image source={{ uri: `https://image.tmdb.org/t/p/w92${p.logo_path}` }} style={{ width: "100%", height: "100%" }} /> : null}
            </View>
          ))}
        </View>
        <Text size={13} weight="600">{t.watchWhereTitle}</Text>
        <Icon name="chevron-down" size={12} color={tokens.muted} />
      </Pressable>
      )}
      {open ? (
        <Sheet title={t.watchWhereTitle} onClose={() => setOpen(false)}>
          <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
            <WatchList w={w} />
          </ScrollView>
        </Sheet>
      ) : null}
    </>
  );
}

/** 🆕 T728 — **قائمةُ المنصّات الواحدة**: محتوى ورقة «أين أشاهده» نفسُه، تقرؤه الورقةُ وبطاقةُ العمود الجانبيّ في الآيباد — لا نسخةٌ ثانية */
function WatchList({ w }: { w: NonNullable<TitleExtrasPayload["watch"]> }) {
  const { t, tokens, locale } = useApp();
  const label = (k: "flatrate" | "free" | "rent" | "buy") =>
    locale === "en" ? { flatrate: "Subscription", free: "Free", rent: "Rent", buy: "Buy" }[k] : { flatrate: "اشتراك", free: "مجّاني", rent: "إيجار", buy: "شراء" }[k];
  return (
    <View style={{ gap: 14 }}>
      {w.groups.map((g) => (
        <View key={g.key} style={{ gap: 6 }}>
          <Text size={12} weight="700" muted>{label(g.key)}</Text>
          {g.providers.map((p) => (
            <Pressable
              key={p.id}
              // A-39 (المدقّق ٣ نوفمبر) — رابطُ المنصّة يُدخله المشرف؛ لا يُفتح إلّا
              // إن كان https (رابطُ نتفليكس هذا نفسُه يفتح تطبيقها على صفحة العمل)،
              // وما سواه يرجع إلى البحث كأنّه لا رابط.
              onPress={() => void Linking.openURL(p.link && /^https:\/\//i.test(p.link) ? p.link : `https://www.google.com/search?q=${encodeURIComponent(p.name)}`)}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 8, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                {p.logo_path ? <Image source={{ uri: `https://image.tmdb.org/t/p/w92${p.logo_path}` }} style={{ width: "100%", height: "100%" }} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text size={14} weight="600">{p.name}</Text>
                {!p.link ? <Text size={11} muted>{t.provSearchIn(p.name)}</Text> : null}
              </View>
            </Pressable>
          ))}
        </View>
      ))}
      <Text size={11} muted>{t.provJustwatch}</Text>
    </View>
  );
}

/**
 * 🆕 T728 (صفحةُ العمل «أ» على الآيباد — أحمد في الاستوديو) — **بطاقاتُ العمود الجانبيّ**: إطارٌ واحدٌ بعنوانٍ وأيقونةٍ ذهبيّة، وفيه
 * «أين أشاهده» مفتوحةً (لا ورقةً خلف زرّ: المساحةُ موجودة) ثمّ طاقمُ العمل والأعمالُ المرتبطة بصفوفها نفسِها.
 */
export function SideCard({ children }: { children: React.ReactNode }) {
  const { tokens } = useApp();
  return <View style={{ borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, backgroundColor: tokens.bg, padding: SIDE_PAD, gap: 12 }}>{children}</View>;
}
/**
 * 🆕 T728 — **إلى أين تنزف صفوفُ عمود المحتوى من جهة النهاية**: حافّةُ الشاشة (حشوةُ الصفحة — الافتراض) أو لا نزفَ حين يجاورها العمودُ
 * الجانبيّ في الآيباد — وإلّا مرّت الصفوفُ تحته وأخذ سحبُها لمسَه (مراجعةُ الوكيل). سياقٌ لا خاصّيّة: صفُّ المقيّمين في تبويب المراجعات عميق
 */
export const RailEndBleed = createContext<number | null>(null);
function useEndBleed(): number {
  return useContext(RailEndBleed) ?? PAGE_PAD;
}
/** حشوةُ بطاقة العمود الجانبيّ — والصفوفُ داخلها تنزف بقدرها إلى حافّة البطاقة لا حافّة الشاشة */
export const SIDE_PAD = 16;

export function WatchCard({ x }: { x: TitleExtrasPayload | undefined }) {
  const { t, tokens } = useApp();
  if (!x?.watch || x.watch.groups.length === 0) return null;
  return (
    <SideCard>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="tv" size={14} color={tokens.accent} />
        <Text size={15} weight="700">{t.watchWhereTitle}</Text>
      </View>
      <WatchList w={x.watch} />
    </SideCard>
  );
}

/** القلبُ في الترويسة — تفاؤلٌ ثمّ الحالةُ الحقيقيّة من الخادم */
export function FavoriteButton({ kind, id, name, posterPath, x }: { kind: "tv" | "movie"; id: number; name: string; posterPath: string | null; x: TitleExtrasPayload | undefined }) {
  const { t, tokens } = useApp();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => write<{ favorite: boolean }>("/api/v1/track/favorite", { tmdbId: id, mediaType: kind, title: name, posterPath } satisfies FavoriteBody),
    onMutate: () => qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) => (prev ? { ...prev, favorite: !prev.favorite } : prev)),
    onSuccess: (r) => qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) => (prev ? { ...prev, favorite: r.favorite } : prev)),
    onError: () => qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) => (prev ? { ...prev, favorite: !prev.favorite } : prev)),
  });
  if (!x) return null;
  return (
    <Pressable onPress={() => m.mutate()} hitSlop={10} accessibilityLabel={t.favAria} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
      <Icon name={x.favorite ? "heart-filled" : "heart"} size={20} color={x.favorite ? tokens.accent : tokens.fg} />
    </Pressable>
  );
}

/** «إلى قائمة» — ورقةٌ بقوائمي وعلاماتِ الاحتواء (نسخةُ ورقة `TitleActions`) */
/**
 * D-1014 — ورقةُ «إلى قائمة» وحدَها: صفُّ الأفعال الجديد يفتحها مباشرةً بلا زرٍّ وسيط،
 * و`AddToListButton` تبقى لمن ينادي الزرَّ (لا مستدعيَ لها في صفحة العمل بعد اليوم).
 *
 * 🆕 D-1327 (تسجيلُ أحمد ٨ أكتوبر: «حتى إذا أزلته من قائمة وسوّيت حفظ يوديني لليست»): كلُّ ضغطةٍ على قائمةٍ تحفظ
 * فوراً، **والزرُّ السفليُّ لم يكن «حفظاً»** — كان بابَ «قائمة جديدة» يحمل اسمَ الورقة («إضافة إلى قائمة») فيُضغط
 * تأكيداً ويُغلق الورقةَ ويأخذ إلى تبويب القوائم. سقط الزرّ؛ و«＋ قائمة جديدة» صفٌّ آخرَ القوائم **ينفتح في مكانه**
 * حقلَ اسمٍ و«إنشاء وإضافة» (حكمُ أحمد: لا انبثاق، «يكون في القائمة نفسها»): تُنشأ القائمة ويوضع العملُ فيها
 * وتبقى الورقةُ مفتوحةً في صفحة العمل. والخطأُ يُقال تحت الحقل — الإشعارُ يُرسم تحت الورقة فلا يُرى.
 */
export function ListSheet({ kind, id, name, posterPath, x, onClose }: { kind: "tv" | "movie"; id: number; name: string; posterPath: string | null; x: TitleExtrasPayload | undefined; onClose: () => void }) {
  const { t, tokens } = useApp();
  const qc = useQueryClient();
  /* D-1328 — بلاغُ أحمد (قائمة «nn» حُذفت من المكتبة وبقيت هنا): القوائمُ تُحذف وتُسمّى من صفحاتٍ أخرى — وفي
     الويب — وكاشُ الإضافات يعيش خمسَ دقائق. فتحُ الورقة يجلبها بهدوء: ما في الكاش يُرسم فوراً ثمّ يُصحَّح */
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: extrasKey(kind, id) });
  }, [qc, kind, id]);
  const m = useMutation({
    mutationFn: ({ listId, add }: { listId: string; add: boolean }) =>
      write<{ done: true }>("/api/v1/lists/toggle-item", { listId, tmdbId: id, mediaType: kind, title: name, posterPath, add } satisfies ListToggleItemBody),
    onMutate: ({ listId, add }) =>
      qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) =>
        prev ? { ...prev, containing: add ? [...new Set([...prev.containing, listId])] : prev.containing.filter((v) => v !== listId) } : prev,
      ),
    onError: (_e, { listId, add }) =>
      qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) =>
        prev ? { ...prev, containing: add ? prev.containing.filter((v) => v !== listId) : [...prev.containing, listId] } : prev,
      ),
  });
  const [naming, setNaming] = useState(false);
  const [listName, setListName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const create = async () => {
    const clean = listName.trim();
    if (!clean) return setErr(t.listNameRequired);
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await write<{ id: string | null }>("/api/v1/lists/create", { name: clean } satisfies CreateListBody);
      if (!r.id) throw new Error("no id");
      const listId = r.id;
      await write<{ done: true }>("/api/v1/lists/toggle-item", { listId, tmdbId: id, mediaType: kind, title: name, posterPath, add: true } satisfies ListToggleItemBody);
      qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) =>
        prev ? { ...prev, my_lists: [...prev.my_lists, { id: listId, name: clean }], containing: [...new Set([...prev.containing, listId])] } : prev,
      );
      haptic.success();
      setListName("");
      setNaming(false);
    } catch {
      /* ما كُتب يبقى في الحقل — تُعاد المحاولةُ بلا كتابةٍ ثانية؛ وقائمةٌ أُنشئت ولم يُضف إليها تظهر بإعادة الجلب */
      setErr(t.errSaveShort);
      void qc.invalidateQueries({ queryKey: extrasKey(kind, id) });
    } finally {
      setBusy(false);
    }
  };
  if (!x) return null;
  return (
    <Sheet title={t.listAddTo} onClose={onClose}>
      <View style={{ gap: 4 }}>
        {x.my_lists.length === 0 && !naming ? <Text size={13} muted>{t.listNoLists}</Text> : null}
        {x.my_lists.map((l) => {
          const on = x.containing.includes(l.id);
          return (
            <Pressable key={l.id} onPress={() => m.mutate({ listId: l.id, add: !on })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: on ? tokens.accent : tokens.border, backgroundColor: on ? tokens.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
                {on ? <Icon name="check-line" size={13} color={tokens.onAccent} /> : null}
              </View>
              <Text size={14} style={{ flex: 1 }} numberOfLines={1}>{l.name}</Text>
            </Pressable>
          );
        })}
        {naming ? (
          <View style={{ marginTop: 4, padding: 10, gap: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface }}>
            <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
              value={listName}
              onChangeText={(v) => {
                setListName(v);
                if (err) setErr(null);
              }}
              placeholder={t.listNamePlaceholder}
              placeholderTextColor={tokens.muted}
              autoFocus
              maxLength={60}
              returnKeyType="done"
              onSubmitEditing={() => void create()}
              style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: err ? tokens.error : tokens.border, backgroundColor: tokens.surface2, color: tokens.fg, fontSize: 15 }}
            />
            {err ? <Text size={12} color={tokens.error}>{err}</Text> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button
                label={t.cancelLabel}
                variant="ghost"
                size="sm"
                style={{ flex: 1 }}
                disabled={busy}
                onPress={() => {
                  setNaming(false);
                  setListName("");
                  setErr(null);
                }}
              />
              <Button label={t.listCreateAdd} size="sm" style={{ flex: 1 }} busy={busy} onPress={() => void create()} />
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setNaming(true)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderStyle: "dashed", borderColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
              <Icon name="plus" size={12} color={tokens.accent} />
            </View>
            <Text size={14} weight="700" color={tokens.accent} style={{ flex: 1 }} numberOfLines={1}>{t.listNewGroup}</Text>
          </Pressable>
        )}
      </View>
    </Sheet>
  );
}

export function AddToListButton({ kind, id, name, posterPath, x, onNewList }: { kind: "tv" | "movie"; id: number; name: string; posterPath: string | null; x: TitleExtrasPayload | undefined; onNewList: () => void }) {
  const { t, tokens } = useApp();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const m = useMutation({
    mutationFn: ({ listId, add }: { listId: string; add: boolean }) =>
      write<{ done: true }>("/api/v1/lists/toggle-item", { listId, tmdbId: id, mediaType: kind, title: name, posterPath, add } satisfies ListToggleItemBody),
    onMutate: ({ listId, add }) =>
      qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) =>
        prev ? { ...prev, containing: add ? [...new Set([...prev.containing, listId])] : prev.containing.filter((x) => x !== listId) } : prev,
      ),
    onError: (_e, { listId, add }) =>
      qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) =>
        prev ? { ...prev, containing: add ? prev.containing.filter((x) => x !== listId) : [...prev.containing, listId] } : prev,
      ),
  });
  if (!x) return null;
  const n = x.containing.length;
  return (
    <>
      <Button label={n ? `${t.listAddTo} · ${n}` : t.listAddTo} variant="ghost" onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title={t.listAddTo} onClose={() => setOpen(false)}>
          <View style={{ gap: 4 }}>
            {x.my_lists.length === 0 ? <Text size={13} muted>{t.listNoLists}</Text> : null}
            {x.my_lists.map((l) => {
              const on = x.containing.includes(l.id);
              return (
                <Pressable key={l.id} onPress={() => m.mutate({ listId: l.id, add: !on })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: on ? tokens.accent : tokens.border, backgroundColor: on ? tokens.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {on ? <Icon name="check-line" size={13} color={tokens.onAccent} /> : null}
                  </View>
                  <Text size={14} weight="600" style={{ flex: 1 }} numberOfLines={1}>{l.name}</Text>
                </Pressable>
              );
            })}
            <View style={{ flexDirection: "row", marginTop: 8 }}>
              <Chip label={t.listsTitle + " ↗"} active={false} leading={<Icon name="plus" size={12} color={tokens.muted} />} onPress={() => { setOpen(false); onNewList(); }} />
            </View>
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

/** الطاقم — دوائرُ الوجوه، والوجهُ بابٌ إلى `/person/:id` */
/* T728 — `bleed`: إلى أين ينزف الصفّ — حشوةُ الصفحة (الافتراض)، أو حشوةُ بطاقة العمود الجانبيّ في الآيباد */
export function CastRail({ x, onPerson, bleed = PAGE_PAD }: { x: TitleExtrasPayload | undefined; onPerson: (id: number) => void; bleed?: number }) {
  const { t, tokens } = useApp();
  /* D-1492 — صفٌّ أفقيٌّ افتراضيّ: العلاجُ المشترك على الآيفون بالعربيّ (D-1478) — قبل الرجوع المبكّر لأنه خطّاف */
  const { props: castPin } = useRtlRailPin<TitleExtrasPayload["cast"][number]>();
  if (!x || x.cast.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="people" size={14} color={tokens.accent} />
        <Text size={15} weight="700">{t.castTitle}</Text>
      </View>
      <FlatList
        {...castPin}
        horizontal
        data={x.cast}
        keyExtractor={(c) => String(c.id)}
        renderItem={({ item }) => (
          <Pressable onPress={() => onPerson(item.id)} style={{ width: 84, alignItems: "center", gap: 6 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
              {item.profile_path ? <Image source={{ uri: profileUrl(item.profile_path, "w185") ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}
            </View>
            <Text size={12} weight="600" numberOfLines={2} style={{ textAlign: "center", lineHeight: 15 }}>{item.name}</Text>
            {item.character ? <Text size={10} muted numberOfLines={1} style={{ textAlign: "center" }}>{item.character}</Text> : null}
          </Pressable>
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, marginHorizontal: -bleed, paddingHorizontal: bleed }}
        style={{ marginHorizontal: -bleed }}
      />
    </View>
  );
}

/** السلسلةُ والمشابهات — ملصقاتٌ ١١٢ تدفع شاشةَ العمل نفسَها */
export function RelatedRails({ x, onOpen, bleed = PAGE_PAD }: { x: TitleExtrasPayload | undefined; onOpen: (kind: "tv" | "movie", id: number) => void; bleed?: number }) {
  const { t } = useApp();
  if (!x || (!x.collection && x.related.length === 0)) return null;
  return (
    <>
      {x.collection ? <RelatedRail title={t.relatedPartsTitle} subtitle={x.collection.name} onOpen={onOpen} bleed={bleed} items={x.collection.parts.map((p) => ({ kind: "movie" as const, id: p.id, title: p.title, poster_path: p.poster_path, year: p.year }))} /> : null}
      {x.related.length ? <RelatedRail title={t.relatedTitlesTitle} subtitle={null} onOpen={onOpen} bleed={bleed} items={x.related} /> : null}
    </>
  );
}

type RelatedItem = { kind: "tv" | "movie"; id: number; title: string; poster_path: string | null; year: string | null };

/** صفٌّ واحدٌ من «السلسلة والمشابهات» — مكوّنٌ لا دالّة (D-1492): لكلِّ صفٍّ تثبيتُه الخاصّ (`useRtlRailPin`)، والخطّافُ لا يُنادى في دالّةٍ تُستدعى مرّتين */
function RelatedRail({ title, subtitle, items, onOpen, bleed }: { title: string; subtitle: string | null; items: RelatedItem[]; onOpen: (kind: "tv" | "movie", id: number) => void; bleed: number }) {
  const { tokens } = useApp();
  const { props: pin } = useRtlRailPin<RelatedItem>();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="sparkle-star" size={14} color={tokens.accent} />
        <Text size={15} weight="700" style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
      </View>
      {subtitle ? <Text size={12} muted style={{ marginTop: -6 }}>{subtitle}</Text> : null}
      <FlatList
        {...pin}
        horizontal
        data={items}
        keyExtractor={(i) => `${i.kind}-${i.id}`}
        renderItem={({ item }) => (
          <Pressable onPress={() => onOpen(item.kind, item.id)} style={{ width: 112 }}>
            <View style={{ width: 112, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
              {item.poster_path ? <Image source={{ uri: posterUrl(item.poster_path, "w342") ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}
            </View>
            <Text size={12} weight="500" numberOfLines={2} style={{ marginTop: 6, lineHeight: 16 }}>{item.title}</Text>
            {item.year ? <Text size={11} muted>{item.year}</Text> : null}
          </Pressable>
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={railGrow({ gap: 12, paddingHorizontal: bleed })}
        style={{ marginHorizontal: -bleed }}
      />
    </View>
  );
}


/* ====== 🆕 T680 — أقسامُ «معلومات» الجديدة وشريطُها (أحمد ١ ديسمبر) ======
   كلُّها من بياناتٍ كانت تصلنا ونرميها: الطاقمُ خلف الكاميرا، والتفاصيلُ، والجوائزُ (سطرُ OMDb)، والمقاطعُ. لا نداءَ جديد،
   ولا صورَ ثقيلة (قرارُ أحمد: «أيُّ شيءٍ يثقل على الأداء لا تعمله») — معرضُ الصور والطاقمُ الكامل تُركا عمداً. */

export type InfoSection = "story" | "videos" | "cast" | "crew" | "details" | "awards" | "related";

const SECTION_ICON: Record<InfoSection, IconName> = {
  story: "list",
  videos: "play",
  cast: "people",
  crew: "film",
  details: "info",
  awards: "trophy",
  related: "sparkle-star",
};

/**
 * 🆕 T680 — **شريطُ الأقسام**: رقاقاتُ العائلة الواحدة (`Chip` بأيقونة) في صفٍّ أفقيّ، يلتصق مع التبويبات ويضيء القسمَ
 * الذي وصله القارئ، والضغطُ ينزل إليه. القسمُ الفارغُ لا رقاقةَ له (لا رقاقةَ باهتة — الغيابُ أصدق). الصفُّ يتحرّك وحده
 * ليبقى المضيءُ ظاهراً: `scrollToIndex` بمنتصفٍ (كالمحادثة) لأنّ إزاحةَ x تنقلب على الآيفون بالعربيّ.
 */
export function SectionBar({ sections, active, onPick }: { sections: InfoSection[]; active: InfoSection; onPick: (s: InfoSection) => void }) {
  const endPad = useEndBleed();
  const { t, tokens } = useApp();
  /* مرجعٌ خاصّ لا `useRtlRailPin`: الصفُّ قصيرٌ (≤٧) فيُرسم كلُّه، والتثبيتُ هنا هو `scrollToIndex` نفسُه — يضع المضيءَ في
     الوسط، والأوّلُ يقف عند أوّل الصفّ (الآيفون بالعربيّ كان يبدأ الصفوفَ من غير أوّلها، D-1478). ما لمسه القارئُ لا يُعاد. */
  const ref = useRef<FlatList<InfoSection>>(null);
  const touched = useRef(false);
  /* إعادةُ المحاولة مرّةً واحدةً وضمن طول الصفّ الحاليّ: صفٌّ قصُر في الخمسين جزءاً من الثانية كان يرمي خارجَ المدى في مؤقّتٍ
     فيسقط التطبيق (مراجعةُ وكيل الأندرويد) */
  const lenRef = useRef(sections.length);
  lenRef.current = sections.length;
  const retried = useRef(false);
  const label: Record<InfoSection, string> = {
    story: t.storyTitle,
    videos: t.infoVideos,
    cast: t.castTitle,
    crew: t.crewTitle,
    details: t.infoDetails,
    awards: t.infoAwards,
    related: t.relatedTitlesTitle,
  };
  const idx = sections.indexOf(active);
  const last = useRef(idx);
  useEffect(() => {
    if (idx < 0 || idx === last.current) return;
    last.current = idx;
    touched.current = false;
    if (idx === 0) ref.current?.scrollToOffset({ offset: 0, animated: true });
    else ref.current?.scrollToIndex({ index: idx, viewPosition: 0.5, animated: true });
  }, [idx]);
  return (
    <FlatList
      ref={ref}
      horizontal
      data={sections}
      keyExtractor={(k) => k}
      showsHorizontalScrollIndicator={false}
      onScrollBeginDrag={() => (touched.current = true)}
      onMomentumScrollBegin={() => (touched.current = true)}
      onContentSizeChange={() => {
        if (touched.current) return;
        /* الأوّلُ بالإزاحة صفراً لا بالفهرس: لا يحتاج قياسَ خانة، وقد يصل هذا قبل أن تُقاس (مراجعةُ وكيل الآيفون) */
        if (idx <= 0) ref.current?.scrollToOffset({ offset: 0, animated: false });
        else ref.current?.scrollToIndex({ index: idx, viewPosition: 0.5, animated: false });
      }}
      onScrollToIndexFailed={(info) => {
        if (retried.current) return;
        retried.current = true;
        setTimeout(() => {
          if (info.index < lenRef.current) ref.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: false });
        }, 50);
      }}
      /* الحشوُ في الحاوية لا في القائمة: مساحةُ اللمس (`hitSlop`) خارجَ الحاوية لا تصلها اللمسةُ على الأندرويد */
      contentContainerStyle={railGrow({ gap: 8, paddingStart: PAGE_PAD, paddingEnd: endPad, paddingVertical: 10 })}
      renderItem={({ item }) => {
        const on = item === active;
        return (
          <Chip
            label={label[item]}
            active={on}
            size="md"
            hitSlop={{ top: 6, bottom: 6, left: 3, right: 3 }}
            leading={<Icon name={SECTION_ICON[item]} size={14} color={on ? tokens.onAccent : tokens.muted} />}
            onPress={() => onPick(item)}
          />
        );
      }}
    />
  );
}

/** عنوانُ قسمٍ بأيقونته — كعنوان «طاقم العمل» حرفاً */
function SectionHead({ icon, title }: { icon: IconName; title: string }) {
  const { tokens } = useApp();
  return (
    <View accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name={icon} size={14} color={tokens.accent} />
      <Text size={15} weight="700">{title}</Text>
    </View>
  );
}

/** «خلف الكاميرا» — بطاقاتُ الطاقم نفسُها (`CastRail`) والوظيفةُ مكانَ الشخصيّة؛ أسماءُ الوظائف كصفّ الويب (`jobName`) */
export function CrewRail({ x, onPerson }: { x: TitleExtrasPayload | undefined; onPerson: (id: number) => void }) {
  const endPad = useEndBleed();
  const { t, tokens } = useApp();
  const { props: crewPin } = useRtlRailPin<NonNullable<TitleExtrasPayload["crew"]>[number]>();
  const crew = x?.crew ?? [];
  if (crew.length === 0) return null;
  const job = (j: string) => (j === "Director" ? t.jobDirector : j === "Creator" ? t.jobCreator : j === "Writer" || j === "Screenplay" ? t.jobWriter : j === "Executive Producer" ? t.jobProducer : j);
  return (
    <View style={{ gap: 10 }}>
      <SectionHead icon={SECTION_ICON.crew} title={t.crewTitle} />
      <FlatList
        {...crewPin}
        horizontal
        data={crew}
        keyExtractor={(c) => `${c.id}-${c.job}`}
        renderItem={({ item }) => (
          <Pressable onPress={() => onPerson(item.id)} accessibilityRole="button" accessibilityLabel={`${item.name}، ${job(item.job)}`} style={{ width: 84, alignItems: "center", gap: 6 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
              {item.profile_path ? <Image source={{ uri: profileUrl(item.profile_path, "w185") ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="people" size={22} color={tokens.muted} />}
            </View>
            <Text size={12} weight="600" numberOfLines={2} style={{ textAlign: "center", lineHeight: 15 }}>{item.name}</Text>
            <Text size={10} muted numberOfLines={1} style={{ textAlign: "center" }}>{job(item.job)}</Text>
          </Pressable>
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, marginStart: -PAGE_PAD, marginEnd: -endPad, paddingStart: PAGE_PAD, paddingEnd: endPad }}
        style={{ marginStart: -PAGE_PAD, marginEnd: -endPad }}
      />
    </View>
  );
}

/**
 * 🆕 T695 — **صفوفُ السينما.كوم في «التفاصيل»** (أحمد ٢ ديسمبر «١ ج»: «اعرض في التطبيق التقييم و مدة الحلقة و منصه البث»):
 * مدّةُ الحلقة للمسلسل (الفيلمُ مدّتُه في صفّ الأرقام)، وأسماءُ المنصّات، **وسطرُ المصدر يفتح صفحةَ العمل عندهم** — ما جاء
 * منهم يُنسب إليهم في مكانه. تُحسب هنا لا في الخادم: مفاتيحُ `details` عقدٌ يقرؤه التطبيقُ الأقدمُ، ومفتاحٌ لا يعرفه صفٌّ بلا عنوان
 */
export function elcinemaRows(kind: "tv" | "movie", x: TitleExtrasPayload | undefined, t: ReturnType<typeof useApp>["t"], locale: ReturnType<typeof useApp>["locale"]): { key: string; label: string; value: string }[] {
  const e = x?.elcinema;
  if (!e) return [];
  const rows: { key: string; label: string; value: string }[] = [];
  if (kind === "tv" && e.minutes) rows.push({ key: "elc-minutes", label: t.detailEpisodeLength, value: t.elcinemaMinutes(num(e.minutes, locale)) });
  if (e.platforms.length) rows.push({ key: "elc-platforms", label: t.detailPlatforms, value: e.platforms.join(" · ") });
  return rows;
}

/** «التفاصيل» — صفوفٌ جاهزةٌ بلغة القارئ من الخادم؛ العنوانُ هنا والقيمةُ تبدأ من جهة لغتها (`autoDir`: اسمٌ أصليٌّ لاتينيّ) */
export function DetailsCard({ x, kind }: { x: TitleExtrasPayload | undefined; kind: "tv" | "movie" }) {
  const { t, tokens, locale } = useApp();
  const rows = x?.details ?? [];
  const elc = elcinemaRows(kind, x, t, locale);
  if (rows.length === 0 && elc.length === 0) return null;
  const elcUrl = x?.elcinema?.url && /^https:\/\/elcinema\.com\//.test(x.elcinema.url) ? x.elcinema.url : null;
  const label: Record<NonNullable<TitleExtrasPayload["details"]>[number]["key"], string> = {
    status: t.detailStatus,
    network: t.detailNetwork,
    aired: t.detailAired,
    release: t.detailRelease,
    original: t.detailOriginal,
    language: t.detailLanguage,
    companies: t.detailCompanies,
    budget: t.detailBudget,
    revenue: t.detailRevenue,
  };
  return (
    <View style={{ gap: 10 }}>
      <SectionHead icon={SECTION_ICON.details} title={t.infoDetails} />
      <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, paddingHorizontal: 14 }}>
        {rows.map((r, i) => (
          <View key={r.key} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: tokens.divider }}>
            <Text size={13} muted style={{ width: 104 }}>{label[r.key] ?? r.key}</Text>
            {/* `textAlign: left` = بدايةُ الواجهة في RN (تنقلب مع العربيّة)، و`autoDir` يبقى للاتّجاه داخل السطر — فلا تتشتّت القيمُ اللاتينيّة إلى الطرف الآخر */}
            <Text size={13} weight="600" autoDir style={{ flex: 1, lineHeight: 19, textAlign: "left" }}>{r.value}</Text>
          </View>
        ))}
        {elc.map((r, i) => (
          <View key={r.key} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 11, borderTopWidth: rows.length + i ? 1 : 0, borderTopColor: tokens.divider }}>
            <Text size={13} muted style={{ width: 104 }}>{r.label}</Text>
            <Text size={13} weight="600" autoDir style={{ flex: 1, lineHeight: 19, textAlign: "left" }}>{r.value}</Text>
          </View>
        ))}
        {elc.length && elcUrl ? (
          <Pressable
            onPress={() => void Linking.openURL(elcUrl)}
            accessibilityRole="link"
            accessibilityLabel={`${t.detailElcinema}: ${t.elcinemaName}`}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: tokens.divider, opacity: pressed ? 0.7 : 1 })}
          >
            <Text size={13} muted style={{ width: 104 }}>{t.detailElcinema}</Text>
            <Text size={13} weight="700" color={tokens.accent} style={{ flex: 1, textAlign: "left" }}>{t.elcinemaName}</Text>
            <Icon name="link" size={14} color={tokens.accent} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** «الجوائز» — خاناتٌ بأرقامٍ لا جملٌ تُصرَّف: الكبرى (أوسكار/إيمي…) ثمّ مجموعُ الفوز والترشيح؛ الصفرُ لا يُكتب */
export function AwardsCard({ x }: { x: TitleExtrasPayload | undefined }) {
  const { t, tokens, locale } = useApp();
  const a = x?.awards;
  if (!a) return null;
  const major = { oscar: t.awardOscar, emmy: t.awardEmmy, golden_globe: t.awardGlobe, bafta: t.awardBafta } as const;
  const tiles: { n: number; label: string; big?: boolean }[] = [];
  if (a.top) tiles.push(a.top.won ? { n: a.top.won, label: `${major[a.top.award]} · ${t.awardWon}`, big: true } : { n: a.top.nominated, label: `${major[a.top.award]} · ${t.awardNominated}`, big: true });
  if (a.wins) tiles.push({ n: a.wins, label: t.awardAllWins });
  if (a.nominations) tiles.push({ n: a.nominations, label: t.awardAllNominations });
  if (tiles.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionHead icon={SECTION_ICON.awards} title={t.infoAwards} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {tiles.map((k) => (
          <View key={k.label} accessible accessibilityLabel={`${num(k.n, locale)} ${k.label}`} style={{ flex: 1, borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, paddingVertical: 12, paddingHorizontal: 8, alignItems: "center", gap: 4 }}>
            <Text size={20} weight="700" color={k.big ? tokens.accent : tokens.fg} style={{ fontVariant: ["tabular-nums"] }}>{num(k.n, locale)}</Text>
            <Text size={11} muted numberOfLines={2} style={{ textAlign: "center" }}>{k.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * «المقاطع» — صفُّ صورٍ مصغّرة (`mqdefault` ~١٥KB) تحت المشغّل الواحد؛ اللمسةُ تضع المقطعَ في المشغّل خاملاً بثقبه ▶ —
 * التشغيلُ بلمسةٍ في الإطار نفسِه كما قرّر D-1004 (يوتيوب لا يشغّل برمجيّاً على الجوّال). مقطعٌ واحدٌ ⇒ لا صفّ.
 */
export function VideoRail({ x, current, onPick }: { x: TitleExtrasPayload | undefined; current: string | null; onPick: (key: string) => void }) {
  const endPad = useEndBleed();
  const { t, tokens } = useApp();
  const { props: vidPin } = useRtlRailPin<NonNullable<TitleExtrasPayload["videos"]>[number]>();
  const vids = x?.videos ?? [];
  if (vids.length < 2) return null;
  const kind = (ty: string) =>
    ty === "Trailer" ? t.videoTrailer : ty === "Teaser" ? t.videoTeaser : ty === "Featurette" ? t.videoFeaturette : ty === "Behind the Scenes" ? t.videoBehind : ty === "Bloopers" ? t.videoBloopers : t.videoClip;
  return (
    <FlatList
      {...vidPin}
      horizontal
      data={vids}
      keyExtractor={(v) => v.key}
      renderItem={({ item }) => {
        const on = item.key === current;
        return (
          <Pressable onPress={() => onPick(item.key)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${kind(item.type)} · ${item.name}`} style={{ width: 144, gap: 6 }}>
            <View style={{ width: 144, height: 81, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: on ? 2 : 1, borderColor: on ? tokens.accent : tokens.border }}>
              <Image source={{ uri: `https://i.ytimg.com/vi/${item.key}/mqdefault.jpg` }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
            </View>
            <Text size={11} weight="600" color={on ? tokens.fg : tokens.muted} numberOfLines={1}>{kind(item.type)}</Text>
          </Pressable>
        );
      }}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, marginStart: -PAGE_PAD, marginEnd: -endPad, paddingStart: PAGE_PAD, paddingEnd: endPad }}
      style={{ marginStart: -PAGE_PAD, marginEnd: -endPad }}
    />
  );
}

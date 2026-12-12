import React, { useMemo, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  BROWSE_COUNTRIES,
  BROWSE_LENGTHS,
  BROWSE_ERAS,
  BROWSE_GENRES,
  BROWSE_LANGS,
  BROWSE_RATES,
  BROWSE_SEASONS,
  BROWSE_STATUSES,
  BROWSE_STUDIOS,
  BROWSE_TAGS,
  browseCountryName,
  browseEraName,
  browseGenreName,
  browseLangName,
  browseSeasonName,
  browseStatusName,
  browseStudioName,
  browseTagName,
  genreFitsType,
  browseLengthName,
  splitCountries,
} from "@/core/browse";
import { AWARDS, awardName } from "@/core/awards";
import { ANIME_STUDIO_LOGOS, BROWSE_COMPANIES, BROWSE_NETWORKS, companyName, companyLogoUrl, type BrowseCompany } from "@/core/studios";
import { CONFIG } from "../config";
import { regionName } from "@/core/region";
import { Segmented } from "../library/ToolsSheet";
import { Bubble, BubbleRow, BUBBLE, LANG_GLYPH, STATUS_ICON, initials } from "./FilterBubbles";
import { posterFor } from "../poster";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Sheet } from "../library/Sheet";
import { axesForTab, axisValueLabel, axisValues, browseActive, EMPTY_BROWSE, MULTI_AXES, toggleAxisValue, type AxisKey, type BrowseState } from "./browseState";
import type { CuratedTab, ProvidersPayload } from "../contracts";
import { FILTER_ART } from "@/core/filterArtFixed";

/**
 * 🆕 T806 — استعلامُ منصّات الاشتراك **مشتركٌ** بين الورقة ورقاقات الفلتر النشط في «اكتشف»: الرقاقةُ كانت تُعطى
 * قائمةً فارغة فتكتب معرّفاتِ TMDB الخامَ («1715، 8 ×» بدل «Shahid VIP، Netflix» — ظهرت في الإعلان الرسميّ). المفتاحُ
 * واحد، فما جلبته الورقةُ تقرؤه الرقاقةُ من الكاش بلا طلبٍ ثانٍ.
 */
export const providersQuery = (tab: CuratedTab) => ({
  queryKey: ["discover:providers", tab] as const,
  queryFn: async () => (await api<ProvidersPayload>(`/api/v1/discover/providers?tab=${tab}`)).data,
  staleTime: 60 * 60_000,
});

/**
 * ====== ورقةُ الفلاتر الأصليّة — Phase 11-C4 (D-992، ١٦ سبتمبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد بتسجيل: «خلّي الفلتر تطبيق»** — ينقض قرارَ C3 («ورقةُ الفلاتر تبقى ويبيّة»)
 * ويتّسق مع «كلّها أصليّة». الورقةُ `Sheet` المشتركة نفسُها (القاعدة ٣)، ومحاورُها محاورُ
 * `DiscoverFilterSheet` الويب بترتيبها وشروطها: النوعُ بحسب التبويب، الوسمُ، اللغةُ،
 * البلدُ، المنصّةُ (من `/api/v1/discover/providers` مع بلد المشاهدة في العنوان)، الحقبةُ،
 * التقييمُ، الجائزةُ للأفلام والمسلسلات، الحالةُ للمسلسلات، الموسمُ والاستوديو للأنمي.
 *
 * 🔑 **محورٌ = صفٌّ يفتح قائمةَ اختيارٍ واحدة** (Radio)، لا تسعُ قوائمَ منسدلةٍ في شاشةٍ عرضُها
 * ٣٦٠: الصفُّ يقول القيمةَ الحاليّة، والضغطةُ تفتح القائمةَ في الورقة نفسِها وتعود.
 * 🆕 **D-1550**: صار بطاقتين في الصفّ، والضغطةُ تفتح رقائقَ الخيارات تحت صفّها بدل قائمةٍ تحلّ محلَّ الورقة.
 *
 * 🔑 **مسودّةٌ ثمّ تطبيق** كالويب: التغييراتُ تُجمع في `draft`، و«عرض النتائج» يسلّمها
 * دفعةً واحدة — الصفوفُ لا تُعاد بعد كلِّ لمسة.
 */
/**
 * 🗑️ T724 — **لوحُ «عرض» خرج من الورقة** (أحمد ٣ ديسمبر: «احذف عرض من مكتبتي واكتشف والمجتمع» ثمّ «١أ»): ترتيبُ التبويبات
 * وإظهارُها وصفوفُ كلِّ تبويبٍ صارت في الإعدادات › «تخصيص» (تبويبُ «اكتشف»)، و«صفوفك الخاصة» دائمةٌ بلا محرّر (`permanentMyRows`).
 * الورقةُ للتصفية وحدَها: إعدادُ شكلِ الصفحة ليس فلتراً — كانا بابين في مكانٍ واحد.
 */
export function FilterSheet({
  tab,
  value,
  onApply,
  onClose,
}: {
  tab: CuratedTab;
  value: BrowseState;
  onApply: (next: BrowseState) => void;
  onClose: () => void;
}) {
  const { t, locale } = useApp();
  const lang = locale === "en" ? "en" : "ar";
  const [draft, setDraft] = useState<BrowseState>(value);
  /* 🆕 T722 — قامةُ الدوائر من الشاشة: الورقةُ لا تتجاوز ٨٨٪ منها، ورأسُها وزرّاها نحو ٢١٠ (🆕 T724: بلا صفِّ التبويبين
     الذي كان يأخذ ٥٠) — فما بقي للتمرير وحدَه، فلا يُدفع «عرض النتائج» تحت الحافّة على الآيفون الصغير (مراجعةُ الوكيل) */
  const winH = useWindowDimensions().height;
  const listMax = Math.max(240, Math.min(600, Math.round(winH * 0.88 - 210)));
  const providers = useQuery(providersQuery(tab));
  /* D-1049 — `?? []` كان يصنع مصفوفةً جديدةً كلَّ رسمة فيُعاد حسابُ ما يعتمد عليها بلا سبب (أوّلُ ما كشفه الفحص) */
  const provs = useMemo(() => providers.data?.providers ?? [], [providers.data]);
  const region = providers.data?.region ?? "SA";
  /* 🆕 T722 — صورُ الدوائر: ملصقٌ لكلِّ تصنيفٍ وموضوعٍ وبلدٍ وحقبة.
     🆕 T731 — **ثابتةٌ في الحزمة للجميع** (أحمد ٣ ديسمبر «أ»): كانت تُطلب من الخادم وتقرأ المكتبة فتتأخّر في أوّل فتح — الآن تُرسم مع الورقة */
  const art = { data: FILTER_ART[tab === "movies" ? "movies" : tab === "anime" ? "anime" : "shows"] };
  const type = tab === "shows" ? "tv" : tab === "anime" ? "all" : "movie";
  const axes = axesForTab(tab);

  const groupLabel: Record<AxisKey, string> = {
    g: t.browseGenreGroup,
    tag: t.browseTagGroup,
    lang: t.browseLangGroup,
    co: t.browseCountryGroup,
    p: t.browseProviderGroup(regionName(region, lang)),
    era: t.browseEraGroup,
    rate: t.browseRateGroup,
    award: t.browseAwardGroup,
    st: t.browseStatusGroup,
    se: t.browseSeasonGroup,
    std: t.browseStudioGroup,
    /* D-1551 — المقياسُ يتبع التبويب: حلقاتُ الأنمي ومواسمُ المسلسلات */
    len: tab === "anime" ? t.browseEpisodesGroup : t.browseSeasonsGroup,
    cmp: t.browseCompanyGroup,
    net: t.browseNetworkGroup,
  };
  const anyLabel: Record<AxisKey, string> = {
    g: t.browseAllGenres,
    tag: t.browseAnyTag,
    lang: t.browseAnyLang,
    co: t.browseAnyCountry,
    p: t.browseAnyProvider,
    era: t.browseAnyEra,
    rate: t.browseAnyRate,
    award: t.browseAnyAward,
    st: t.browseAnyStatus,
    se: t.browseAnySeason,
    std: t.browseAnyStudio,
    len: tab === "anime" ? t.browseAnyEpisodes : t.browseAnySeasons,
    cmp: t.browseAnyCompany,
    net: t.browseAnyNetwork,
  };
  /* خياراتُ كلِّ محور — من `core/browse` حرفاً، بالقيمة التي يقرؤها الرابط */
  const options = useMemo((): Record<AxisKey, { value: string | number; label: string }[]> => ({
    g: BROWSE_GENRES.filter((g) => genreFitsType(g, type)).map((g) => ({ value: g.slug, label: browseGenreName(g, lang) })),
    tag: BROWSE_TAGS.map((x) => ({ value: x.slug, label: browseTagName(x, lang) })),
    lang: BROWSE_LANGS.map((x) => ({ value: x.code, label: browseLangName(x, lang) })),
    co: BROWSE_COUNTRIES.map((x) => ({ value: x.code, label: browseCountryName(x, lang) })),
    p: provs.map((x) => ({ value: x.id, label: x.name })),
    era: BROWSE_ERAS.map((x) => ({ value: x.slug, label: browseEraName(x, lang) })),
    rate: BROWSE_RATES.map((n) => ({ value: n, label: t.browseRateFrom(String(n)) })),
    award: AWARDS.filter((a) => a.kind === (type === "tv" ? "tv" : "movie")).map((a) => ({ value: a.slug, label: awardName(a, lang) })),
    st: BROWSE_STATUSES.map((x) => ({ value: x.slug, label: browseStatusName(x, lang) })),
    se: BROWSE_SEASONS.map((x) => ({ value: x.slug, label: browseSeasonName(x, lang) })),
    std: BROWSE_STUDIOS.map((x) => ({ value: x.slug, label: browseStudioName(x, lang) })),
    cmp: BROWSE_COMPANIES.map((x) => ({ value: x.slug, label: companyName(x, lang) })),
    net: BROWSE_NETWORKS.map((x) => ({ value: x.slug, label: t.browseNetworkName(companyName(x, lang)) })),
    len: BROWSE_LENGTHS.filter((x) => x.kind === (tab === "anime" ? "episodes" : "seasons")).map((x) => ({ value: x.slug, label: browseLengthName(x, lang) })),
  }), [type, lang, provs, t, tab]);

  const set = (key: AxisKey, v: string | number | null) => setDraft((d) => ({ ...d, [key]: v }) as BrowseState);
  const valueOf = (key: AxisKey) => draft[key];

  /* 🆕 T722 — **ترتيبُ أحمد** (٢ ديسمبر، بعد ثلاث مراجعات: «البلد أهمّ من التقييم وسنة الإصدار»، «الحالة قبل الأخير، والتقييم قبل عدد
     المواسم»): ما يسأل عنه الباحثُ أوّلاً — أين أشاهد، ثمّ ماذا، ثمّ من أين — والأقلُّ استعمالاً آخراً. محاورُ التبويب وحدَها تُرسم
     (الحالةُ والطولُ للمسلسلات، والجائزةُ لغير الأنمي، وموسمُ الأنمي واستوديوهه له) */
  /* 🆕 T934 — «الأعمالُ الأصليّة» ثمّ «الاستوديوهات» بعد المنصّات مباشرةً (اللوحةُ المعتمدة ١٢ ديسمبر): من أين تشاهد، ثمّ من صنع */
  const ORDER: AxisKey[] = ["p", "net", "cmp", "g", "co", "tag", "era", "lang", "rate", "len", "se", "st", "award", "std"];
  const rows = ORDER.filter((k) => axes.includes(k));
  const img = (path: string | undefined | null) => (path ? posterFor(path, BUBBLE) : null);
  /* 🆕 T723 — المتعدّدُ يضيف ويرفع (أكثرُ من دائرةٍ في السطر)، والواحدُ يختار ويُلغي كما كان */
  /* وسمُ الأنمي واحد: كلمةُ الأنمي المفتاحيّة تُطلب معه بـ«و» ولا تُخلط بـ«أو» — فلا يُعرض اختيارٌ لا يعمل (مراجعةُ الوكيل) */
  const multiAxis = (k: AxisKey) => MULTI_AXES.includes(k) && !(tab === "anime" && k === "tag");
  const pick = (key: AxisKey, v: string | number) =>
    multiAxis(key) ? set(key, toggleAxisValue(valueOf(key), v)) : set(key, String(valueOf(key)) === String(v) ? null : v);
  const shown = (key: AxisKey) => {
    const v = valueOf(key);
    return v === null ? null : axisValueLabel(key, v as string | number, lang, provs, t);
  };
  const countries = (() => {
    const { top, rest } = splitCountries();
    return [...top, ...rest];
  })();

  const row = (key: AxisKey) => {
    const cur = valueOf(key);
    const isOn = (v: string | number) => axisValues(cur).includes(String(v));
    /* النصّيّةُ القصيرة: العائلةُ المقسّمة لا الدوائر */
    if (key === "rate" || key === "len" || key === "se") {
      return (
        <View key={key} style={{ gap: 8 }}>
          <Text size={15} weight="800">{groupLabel[key]}</Text>
          <Segmented
            scroll={key === "len"}
            items={[{ id: "", label: anyLabel[key] }, ...options[key].map((o) => ({ id: String(o.value), label: o.label }))]}
            value={cur === null ? "" : String(cur)}
            onChange={(id) => {
              const o = options[key].find((x) => String(x.value) === id);
              set(key, o ? o.value : null);
            }}
          />
        </View>
      );
    }
    let bubbles: React.ReactNode[] = [];
    if (key === "p") {
      /* منصّةٌ مختارةٌ من فلترٍ قديمٍ غابت من القائمة: تبقى دائرتُها لتُرفع، لا تُصفّي بصمت (مراجعةُ الوكيل) */
      const lost = axisValues(cur).filter((id) => !provs.some((x) => String(x.id) === id));
      bubbles = [...lost.map((id) => ({ id: Number(id), name: id, logo_path: null as string | null })), ...provs].map((x) => (
        <Bubble multi={multiAxis(key)} key={x.id} on={isOn(x.id)} label={x.name} image={x.logo_path ? `https://image.tmdb.org/t/p/w92${x.logo_path}` : null} glyph={x.logo_path ? undefined : initials(x.name)} onPress={() => pick("p", x.id)} />
      ));
    } else if (key === "co") {
      bubbles = countries.map((c) => (
        <Bubble multi={multiAxis(key)} key={c.code} on={isOn(c.code)} label={browseCountryName(c, lang)} image={img(art.data?.co[c.code])} onPress={() => pick("co", c.code)} />
      ));
    } else if (key === "lang") {
      bubbles = options.lang.map((o) => <Bubble multi={multiAxis(key)} key={String(o.value)} on={isOn(o.value)} label={o.label} glyph={LANG_GLYPH[String(o.value)] ?? String(o.value).toUpperCase()} onPress={() => pick("lang", o.value)} />);
    } else if (key === "st") {
      bubbles = options.st.map((o) => <Bubble multi={multiAxis(key)} key={String(o.value)} on={isOn(o.value)} label={o.label} icon={STATUS_ICON[String(o.value)] ?? "clock"} onPress={() => pick("st", o.value)} />);
    } else if (key === "award") {
      bubbles = options.award.map((o) => <Bubble multi={multiAxis(key)} key={String(o.value)} on={isOn(o.value)} label={o.label} icon="trophy" onPress={() => pick("award", o.value)} />);
    } else if (key === "std") {
      /* 🆕 T934 — شعارٌ حيث يملكه TMDB، وإلّا حرفان كما كان */
      bubbles = BROWSE_STUDIOS.map((x) => {
        const lg = ANIME_STUDIO_LOGOS[x.slug];
        return <Bubble multi={multiAxis(key)} key={x.slug} on={isOn(x.slug)} label={browseStudioName(x, lang)} logo={lg ? { uri: `https://image.tmdb.org/t/p/w154${lg}`, mono: true } : null} glyph={initials(x.name)} onPress={() => pick("std", x.slug)} />;
      });
    } else if (key === "cmp" || key === "net") {
      const list: BrowseCompany[] = key === "net" ? BROWSE_NETWORKS : BROWSE_COMPANIES;
      bubbles = list.map((x) => (
        <Bubble
          multi={multiAxis(key)}
          key={x.slug}
          on={isOn(x.slug)}
          /* «إنتاج Netflix» تحت شعار «الأصليّة» — أحمد: «حط كلمة انتاج فالشعار تحت» */
          label={key === "net" ? t.browseNetworkName(companyName(x, lang)) : companyName(x, lang)}
          logo={x.logo ? { uri: companyLogoUrl(x.logo, CONFIG.apiBase), mono: x.mono, cover: x.cover } : null}
          glyph={initials(x.en)}
          onPress={() => pick(key, x.slug)}
        />
      ));
    } else {
      /* التصنيفُ والموضوعُ والحقبة: ملصقُ عملٍ منها */
      const src = key === "g" ? art.data?.g : key === "tag" ? art.data?.tag : art.data?.era;
      bubbles = options[key].map((o) => <Bubble multi={multiAxis(key)} key={String(o.value)} on={isOn(o.value)} label={o.label} image={img(src?.[String(o.value)])} onPress={() => pick(key, o.value)} />);
    }
    return (
      <BubbleRow key={key} title={groupLabel[key]} value={shown(key)} count={bubbles.length}>
        {bubbles}
      </BubbleRow>
    );
  };

  return (
    <Sheet title={t.discoverToolsTitle} onClose={onClose}>
      <ScrollView style={{ maxHeight: listMax }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 22, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
        {rows.map(row)}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", marginTop: 8 }}>
        <Button label={t.browseClearAll} variant="ghost" style={{ flex: 1 }} onPress={() => setDraft(EMPTY_BROWSE)} disabled={!browseActive(draft)} />
        <Button label={t.browseApply} variant="primary" style={{ flex: 1.4 }} onPress={() => onApply(draft)} />
      </View>
    </Sheet>
  );
}


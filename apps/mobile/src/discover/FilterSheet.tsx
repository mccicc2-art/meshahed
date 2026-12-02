import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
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
import { regionName } from "@/core/region";
import { MY_ROWS_MAX, type MyRow } from "@/core/myRows";
import { guardLastVisible, moveTab, toggleTab, type TabPref } from "@/core/tabPrefs";
import { railsOf, railToken, railsHiddenFor, type RailTab } from "@/core/railPrefs";
import { num } from "@/core/i18n";
import { Arrow, Segmented } from "../library/ToolsSheet";
import { Bubble, BubbleRow, BUBBLE, LANG_GLYPH, STATUS_ICON, initials } from "./FilterBubbles";
import { posterFor } from "../poster";
import { SwitchPill } from "../settings/ui";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Sheet } from "../library/Sheet";
import { OneTimeHint } from "../library/OneTimeHint";
import { axesForTab, axisValueLabel, axisValues, browseActive, EMPTY_BROWSE, MULTI_AXES, toggleAxisValue, type AxisKey, type BrowseState } from "./browseState";
import type { CuratedTab, ProvidersPayload, DiscoverViewPayload, FilterArtPayload } from "../contracts";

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
 * 🆕 D-997 — **لوحُ «عرض» في الورقة نفسِها** (بلاغُ أحمد بلقطتين: «وين الفيو؟»): تبويبا
 * «الأدوات» و«عرض» كالويب (`DiscoverFilterSheet`) — «عرض» يحمل صفوفَك (نوع + موضوع ×٢)،
 * التبويباتِ ترتيباً وإظهاراً، وصفوفَ هذا التبويب. **الحالةُ كوكيٌّ في الخادم** كما في الويب
 * (`/api/v1/discover/view` + `me/prefs/{tabs,hidden-rails,my-rows}`)، والمفاتيحُ (`Switch` ·
 * `Arrow` · `toggleTab` · `moveTab` · `railsOf`) هي مفاتيحُ `ToolsSheet` المكتبة — عائلةٌ واحدة.
 */
export function FilterSheet({
  tab,
  value,
  onApply,
  onClose,
  view,
  onView,
  initialPane = "tools",
  viewOnly = false,
  rowsHint = false,
}: {
  tab: CuratedTab;
  value: BrowseState;
  onApply: (next: BrowseState) => void;
  onClose: () => void;
  /** D-997 — تفضيلاتُ «عرض» الحاليّة (تصل من `/api/v1/discover/view`) */
  view: DiscoverViewPayload | null;
  /** كتابةٌ واحدة لكلِّ تغيير — الشاشةُ تحفظ وتحدّث */
  onView: (patch: { tabs?: TabPref[]; hidden?: string[]; rows?: MyRow[]; rowsTab?: "shows" | "movies" | "anime" }) => void;
  initialPane?: "tools" | "view";
  /** من تبويب «القوائم»: لا فلاترَ ولا صفوفَ أعمال — «عرض» وحدَه (D-826) */
  viewOnly?: boolean;
  /**
   * 🆕 D-1318 (T2) — تلميحُ «صفوفك الخاصة» لمرّةٍ واحدة (حكمُ أحمد: «تلميحه»، وموضعُه أعلى الورقة: «نعم»). **في لوح
   * «الأدوات»** لأنّ الورقةَ تفتح عليه والصفوفُ في لوح «عرض» المجاور — ومن لم يقلب اللوحَ لا يعرف أنّها موجودة.
   * تحت عنوانها هناك سطرُ شرحٍ دائم (`myRowsHint`)؛ هذا يدلّ على الباب لا يكرّر الشرح.
   */
  rowsHint?: boolean;
}) {
  const [pane, setPane] = useState<"tools" | "view">(viewOnly ? "view" : initialPane);
  const { t, tokens, locale } = useApp();
  const lang = locale === "en" ? "en" : "ar";
  const [draft, setDraft] = useState<BrowseState>(value);
  /* 🆕 T722 — قامةُ الدوائر من الشاشة: الورقةُ لا تتجاوز ٨٨٪ منها، ورأسُها وتبويباها وزرّاها نحو ٢٦٠ — فما بقي للتمرير
     وحدَه، فلا يُدفع «عرض النتائج» تحت الحافّة على الآيفون الصغير (مراجعةُ الوكيل) */
  const winH = useWindowDimensions().height;
  const listMax = Math.max(240, Math.min(560, Math.round(winH * 0.88 - 260)));
  /* D-997 — منتقي صفوفك: `{i, field}` — القائمةُ نفسُها (Radio) بخيارات النوع أو الموضوع */
  const [rowPick, setRowPick] = useState<{ i: number; field: "genre" | "tag" } | null>(null);
  const providers = useQuery({
    queryKey: ["discover:providers", tab] as const,
    queryFn: async () => (await api<ProvidersPayload>(`/api/v1/discover/providers?tab=${tab}`)).data,
    staleTime: 60 * 60_000,
  });
  /* D-1049 — `?? []` كان يصنع مصفوفةً جديدةً كلَّ رسمة فيُعاد حسابُ ما يعتمد عليها بلا سبب (أوّلُ ما كشفه الفحص) */
  const provs = useMemo(() => providers.data?.providers ?? [], [providers.data]);
  const region = providers.data?.region ?? "SA";
  /* 🆕 T722 — صورُ الدوائر: ملصقٌ لكلِّ تصنيفٍ (من مكتبتك أوّلاً) وموضوعٍ وبلدٍ وحقبة — تُطلب حين تُفتح الورقة على «التصفية» */
  const art = useQuery({
    queryKey: ["discover:filter-art", tab] as const,
    queryFn: async () => (await api<FilterArtPayload>(`/api/v1/discover/filter-art?tab=${tab}`)).data,
    staleTime: 60 * 60_000,
    enabled: !viewOnly,
  });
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
    len: BROWSE_LENGTHS.filter((x) => x.kind === (tab === "anime" ? "episodes" : "seasons")).map((x) => ({ value: x.slug, label: browseLengthName(x, lang) })),
  }), [type, lang, provs, t, tab]);

  const set = (key: AxisKey, v: string | number | null) => setDraft((d) => ({ ...d, [key]: v }) as BrowseState);
  const valueOf = (key: AxisKey) => draft[key];

  /* 🆕 D-1304 — **صفوفُ التبويب المفتوح وحدَه** (أحمد: «ابغى حتى الرو منفصله عن بعض»): تُقرأ وتُكتب لتبويبها.
     حمولةٌ محفوظةٌ من قبل بلا `my_rows_by_tab` تسقط إلى القائمة القديمة حتى يصل الردُّ الجديد */
  const myRows: MyRow[] = view?.my_rows_by_tab?.[tab] ?? view?.my_rows ?? [];

  if (rowPick) {
    const rows = myRows;
    const row = rows[rowPick.i] ?? null;
    const isGenre = rowPick.field === "genre";
    const list = isGenre
      ? /* D-1304 — ما يملك هذا التبويبُ منه شيئاً: نوعٌ بلا أعمالٍ هنا صفٌّ لا يظهر (الرعبُ للأفلام وحدَها) */
        BROWSE_GENRES.filter((g) => (tab === "movies" ? g.movie.length > 0 : g.tv.length > 0) || g.slug === row?.genre).map((g) => ({ value: g.slug, label: browseGenreName(g, lang) }))
      : BROWSE_TAGS.map((x) => ({ value: x.slug, label: browseTagName(x, lang) }));
    const current = isGenre ? (row?.genre ?? null) : (row?.tag ?? null);
    const pick = (v: string | null) => {
      const next = [...rows];
      if (isGenre) {
        if (!v) next.splice(rowPick.i, 1);
        else next[rowPick.i] = { genre: v, tag: row?.tag ?? null };
      } else if (row) next[rowPick.i] = { genre: row.genre, tag: v };
      onView({ rows: next.filter(Boolean).slice(0, MY_ROWS_MAX), rowsTab: tab });
      setRowPick(null);
    };
    return (
      <Sheet title={isGenre ? t.myRowsRow(num(rowPick.i + 1, locale)) : t.browseTagGroup} onClose={() => setRowPick(null)}>
        <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
          {[{ value: "", label: isGenre ? t.myRowsGenreOff : t.myRowsTagAny }, ...list].map((o) => {
            const on = o.value === "" ? current === null : current === o.value;
            return (
              <Pressable key={o.value} onPress={() => pick(o.value || null)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: on ? tokens.accent : tokens.border, alignItems: "center", justifyContent: "center" }}>
                  {on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tokens.accent }} /> : null}
                </View>
                <Text size={14} weight={on ? "700" : "500"} style={{ flex: 1 }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    );
  }

  const railTab: RailTab | null = viewOnly ? null : tab;
  const tabLabel = (k: string) => (k === "shows" ? t.discoverTabShows : k === "movies" ? t.discoverTabMovies : k === "anime" ? t.discoverTabAnime : t.discoverTabLists);
  const seg = viewOnly ? null : (
    /* segmented — كتبويبَي الورقة الويبيّة */
    <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, marginBottom: 12 }}>
      {(["tools", "view"] as const).map((k) => {
        const on = pane === k;
        return (
          <Pressable key={k} onPress={() => setPane(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? tokens.accent : "transparent" }}>
            <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted}>{k === "tools" ? t.filtersTab : lang === "ar" ? "عرض" : "View"}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  if (pane === "view") {
    const tabs = view?.tabs ?? [];
    const hiddenAll = new Set(view?.hidden_rails ?? []);
    const hiddenHere = railTab ? railsHiddenFor(hiddenAll, railTab) : new Set<string>();
    const shownCount = tabs.filter((p) => !p.hidden).length;
    const rows = myRows;
    const rowLabel = (r: MyRow | null, field: "genre" | "tag") => {
      if (!r) return field === "genre" ? t.myRowsGenreOff : t.myRowsTagAny;
      if (field === "genre") {
        const g = BROWSE_GENRES.find((x) => x.slug === r.genre);
        return g ? browseGenreName(g, lang) : r.genre;
      }
      const x = BROWSE_TAGS.find((y) => y.slug === r.tag);
      return x ? browseTagName(x, lang) : t.myRowsTagAny;
    };
    return (
      <Sheet title={t.discoverToolsTitle} onClose={onClose}>
        {seg}
        <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 18 }}>
          {/* صفوفُك — نوعٌ وموضوعٌ لكلِّ صفّ (D-822/D-997)؛ 🆕 D-1304: لهذا التبويب وحدَه، وتغيب في «القوائم» */}
          {viewOnly ? null : (
          <View style={{ gap: 8 }}>
            <Text size={12} weight="700" muted>{`${t.myRowsTitle} · ${tabLabel(tab)}`}</Text>
            <Text size={12} muted>{t.myRowsHint}</Text>
            {Array.from({ length: MY_ROWS_MAX }, (_, i) => {
              const row = rows[i] ?? null;
              return (
                <View key={i} style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable onPress={() => setRowPick({ i, field: "genre" })} style={{ flex: 1, borderWidth: 1, borderColor: row ? tokens.accent : tokens.border, borderRadius: radius.control, backgroundColor: tokens.surface, paddingHorizontal: 12, paddingVertical: 10 }}>
                    <Text size={11} muted>{t.myRowsRow(num(i + 1, locale))}</Text>
                    <Text size={14} weight="600" numberOfLines={1} color={row ? tokens.fg : tokens.muted}>{rowLabel(row, "genre")}</Text>
                  </Pressable>
                  <Pressable disabled={!row} onPress={() => setRowPick({ i, field: "tag" })} style={{ flex: 1, opacity: row ? 1 : 0.5, borderWidth: 1, borderColor: row?.tag ? tokens.accent : tokens.border, borderRadius: radius.control, backgroundColor: tokens.surface, paddingHorizontal: 12, paddingVertical: 10 }}>
                    <Text size={11} muted>{t.browseTagGroup}</Text>
                    <Text size={14} weight="600" numberOfLines={1} color={row?.tag ? tokens.fg : tokens.muted}>{rowLabel(row, "tag")}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          )}
          {/* التبويبات — الترتيبُ والإظهار (`ToolsSheet` المكتبة حرفاً، بلس في الخادم) */}
          <View style={{ gap: 6 }}>
            <Text size={12} weight="700" muted>{t.tabsPrefsGroup}</Text>
            {tabs.map((pref, i) => {
              const label = tabLabel(pref.key);
              const lastVisible = !pref.hidden && shownCount <= 1;
              return (
                <View key={pref.key} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Pressable
                    disabled={lastVisible}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: !pref.hidden }}
                    accessibilityLabel={label}
                    onPress={() => onView({ tabs: guardLastVisible(toggleTab(tabs, pref.key)) })}
                    style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, opacity: lastVisible ? 0.5 : 1 }}
                  >
                    <Icon name={pref.hidden ? "eye-off" : "eye"} size={16} color={pref.hidden ? tokens.muted : tokens.fg} />
                    <Text size={14} style={{ flex: 1 }} color={pref.hidden ? tokens.muted : tokens.fg}>{label}</Text>
                    <SwitchPill checked={!pref.hidden} />
                  </Pressable>
                  <Arrow up disabled={i === 0} label={t.tabsPrefsMoveUp(label)} onPress={() => onView({ tabs: moveTab(tabs, pref.key, -1) })} />
                  <Arrow disabled={i === tabs.length - 1} label={t.tabsPrefsMoveDown(label)} onPress={() => onView({ tabs: moveTab(tabs, pref.key, 1) })} />
                </View>
              );
            })}
          </View>
          {/* صفوفُ هذا التبويب (D-826) — تغيب في «القوائم» */}
          {railTab ? (
            <View style={{ gap: 6 }}>
              <Text size={12} weight="700" muted>{lang === "ar" ? "صفوف هذا التبويب" : "This tab's rows"}</Text>
              {railsOf(railTab).map((r) => {
                const off = hiddenHere.has(r.key);
                const tok = railToken(railTab, r.key);
                return (
                  <Pressable
                    key={r.key}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: !off }}
                    onPress={() => {
                      const next = new Set(hiddenAll);
                      if (off) next.delete(tok);
                      else next.add(tok);
                      onView({ hidden: [...next] });
                    }}
                    style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }}
                  >
                    <Icon name={off ? "eye-off" : "eye"} size={16} color={off ? tokens.muted : tokens.fg} />
                    <Text size={14} style={{ flex: 1 }} color={off ? tokens.muted : tokens.fg}>{r.label(t, railTab)}</Text>
                    <SwitchPill checked={!off} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      </Sheet>
    );
  }

  /* 🆕 T722 — **ترتيبُ أحمد** (٢ ديسمبر، بعد ثلاث مراجعات: «البلد أهمّ من التقييم وسنة الإصدار»، «الحالة قبل الأخير، والتقييم قبل عدد
     المواسم»): ما يسأل عنه الباحثُ أوّلاً — أين أشاهد، ثمّ ماذا، ثمّ من أين — والأقلُّ استعمالاً آخراً. محاورُ التبويب وحدَها تُرسم
     (الحالةُ والطولُ للمسلسلات، والجائزةُ لغير الأنمي، وموسمُ الأنمي واستوديوهه له) */
  const ORDER: AxisKey[] = ["p", "g", "co", "tag", "era", "lang", "rate", "len", "se", "st", "award", "std"];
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
      bubbles = BROWSE_STUDIOS.map((x) => <Bubble multi={multiAxis(key)} key={x.slug} on={isOn(x.slug)} label={browseStudioName(x, lang)} glyph={initials(x.name)} onPress={() => pick("std", x.slug)} />);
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
      {seg}
      {rowsHint && !viewOnly ? <OneTimeHint id="discover-rows" text={t.hintMyRows} style={{ marginBottom: 12 }} /> : null}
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


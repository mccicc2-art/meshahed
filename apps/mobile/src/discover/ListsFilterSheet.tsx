import React, { useMemo, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { BROWSE_GENRES, browseGenreName, genreFitsType } from "@/core/browse";
import { AWARD_SETS, DIRECTORS, FRANCHISES, franchiseName, universeName } from "@/core/universes";
import { BROWSE_COMPANIES, BROWSE_NETWORKS, companyName, companyLogoUrl, type BrowseCompany } from "@/core/studios";
import { CONFIG } from "../config";
import { EMPTY_LISTS_FILTER, LF_HAS, LF_PROG, LF_SIZE, lfToggleMany, listsFilterActive, type ListsFilterQuery, type ListsFilterType } from "@/core/contracts/discover";
import { FILTER_ART } from "@/core/filterArtFixed";
import { Segmented } from "../library/ToolsSheet";
import { Sheet } from "../library/Sheet";
import { Button, Text } from "../ui";
import { useApp } from "../state";
import { posterFor } from "../poster";
import type { IconName } from "../icons";
import { Bubble, BubbleRow, BUBBLE, FilterTile, initials } from "./FilterBubbles";
import { listsQuery } from "./ListsRails";

/**
 * ====== 🆕 T934 — ورقةُ «تصفية القوائم» في «اكتشف › القوائم» (أحمد ١٢ ديسمبر، اللوحتان b12/b13 «أ» ثمّ «نفذ») ======
 *
 * **تصميمُ ورقة المسلسلات وألوانُها** (أحمد: «خلها بنفس تصميم والوان تصفية المسلسل»): `Sheet` نفسُها، سطورُ دوائر `BubbleRow`،
 * و«مسح الكل» شبحيٌّ بجوار «عرض النتائج» الأوّليّ. الترتيب: نوعُ القائمة ← سياقُه (العالمُ · المخرجُ · الجائزةُ · المنصّةُ ·
 * الاستوديو) ← التصنيف ← مصدرُ القائمة ← تحتوي على ← تقدّمُك ← العدد ← الترتيب. **والنصّيّةُ بلاطاتٌ بأيقونات التطبيق** («ج»)،
 * والمصدرُ `Segmented` العائلةُ النصّيّةُ الواحدة.
 * 🔑 مسودّةٌ ثمّ تطبيق كورقة الأعمال: لا يُطلب شيءٌ حتى «عرض النتائج».
 */
const TYPES: { id: ListsFilterType; icon?: IconName; mark?: true }[] = [
  { id: "curated", mark: true },
  { id: "community", icon: "people" },
  { id: "top", icon: "star" },
  { id: "worlds", icon: "sparkle-star" },
  { id: "awards", icon: "trophy" },
  { id: "directors", icon: "film" },
  { id: "originals", icon: "tv" },
  { id: "studios", icon: "popcorn" },
];
const WORLD_FRS = ["marvel", "dcworld", "wizardingworld", "starwarsworld", "disneyworld", "anime", "minionsworld", "actionworlds", "adventure"];
const LOOPZ_MARK = require("../../assets/loopz-avatar.png") as number;

export function ListsFilterSheet({ value, onApply, onClose }: { value: ListsFilterQuery; onApply: (q: ListsFilterQuery) => void; onClose: () => void }) {
  const { t, locale, tokens } = useApp();
  const lang = locale === "en" ? "en" : "ar";
  const [d, setD] = useState<ListsFilterQuery>(value);
  const winH = useWindowDimensions().height;
  const listMax = Math.max(240, Math.min(600, Math.round(winH * 0.88 - 210)));
  /* ملصقُ كلِّ عالمٍ ومخرجٍ من موجة القوائم المخبّأة أصلاً (لا طلبَ جديد) — **ولا صورَ لأشخاصٍ حقيقيّين**: المخرجُ بملصق فيلمه */
  const lists = useQuery(listsQuery).data;
  const posterOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of lists?.franchises ?? []) {
      if (f.sets[0]?.posters[0]) m.set(`fr:${f.slug}`, f.sets[0].posters[0]);
      for (const c of f.sets) if (c.posters[0]) m.set(`list:${c.name}`, c.posters[0]);
    }
    return m;
  }, [lists]);
  const img = (p: string | undefined) => (p ? posterFor(p, BUBBLE) : null);
  const set = (patch: Partial<ListsFilterQuery>) => setD((x) => ({ ...x, ...patch }));
  /* 🆕 T966 — التصنيفُ والمحتوى والتقدّمُ والعددُ تقبل أكثرَ من خيار (أحمد: «أقدر أحدّد أكثر من نوع») */
  type ManyKey = "g" | "has" | "prog" | "size";
  const ALL: Record<Exclude<ManyKey, "g">, readonly string[]> = { has: LF_HAS, prog: LF_PROG, size: LF_SIZE };
  const toggleMany = (k: ManyKey, v: string) => set({ [k]: lfToggleMany(d[k] as string[], v, k === "g" ? undefined : ALL[k]) } as Partial<ListsFilterQuery>);

  const typeLabel: Record<ListsFilterType, string> = {
    curated: t.lfCurated,
    community: t.lfCommunity,
    top: t.lfTop,
    worlds: t.lfWorlds,
    awards: t.lfAwards,
    directors: t.lfDirectors,
    originals: t.browseNetworkGroup,
    studios: t.browseCompanyGroup,
  };

  /* سطرُ السياق يتبع النوع — ويغيب لنوعٍ بلا سياق (منسّقة · المجتمع · الأفضل) */
  const ctxRow = (() => {
    const pickCtx = (v: string) => set({ ctx: d.ctx === v ? null : v });
    const studioBubble = (x: BrowseCompany, net: boolean) => (
      <Bubble
        key={x.slug}
        on={d.ctx === x.slug}
        label={net ? t.browseNetworkName(companyName(x, lang)) : companyName(x, lang)}
        logo={x.logo ? { uri: companyLogoUrl(x.logo, CONFIG.apiBase), mono: x.mono, cover: x.cover } : null}
        glyph={initials(x.en)}
        onPress={() => pickCtx(x.slug)}
      />
    );
    switch (d.type) {
      case "worlds":
        return { title: t.listsFilterWorld, items: FRANCHISES.filter((f) => WORLD_FRS.includes(f.slug)).map((f) => <Bubble key={f.slug} on={d.ctx === f.slug} label={franchiseName(f, lang)} image={img(posterOf.get(`fr:${f.slug}`))} onPress={() => pickCtx(f.slug)} />) };
      case "directors":
        return { title: t.lfDirector, items: DIRECTORS.map((u) => <Bubble key={u.slug} on={d.ctx === u.slug} label={universeName(u, lang)} image={img(posterOf.get(`list:${universeName(u, lang)}`))} glyph={initials(u.en)} onPress={() => pickCtx(u.slug)} />) };
      case "awards":
        /* `ctx` هو slug الجائزة (`award-<slug>` في القوائم المنسّقة) */
        return { title: t.lfAward, items: AWARD_SETS.map((u) => { const slug = u.slug.replace(/^award-/, ""); return <Bubble key={u.slug} on={d.ctx === slug} label={universeName(u, lang)} icon="trophy" onPress={() => pickCtx(slug)} />; }) };
      case "originals":
        return { title: t.lfPlatform, items: BROWSE_NETWORKS.map((x) => studioBubble(x, true)) };
      case "studios":
        return { title: t.lfStudio, items: BROWSE_COMPANIES.map((x) => studioBubble(x, false)) };
      default:
        return null;
    }
  })();
  const ctxShown = (() => {
    if (!d.ctx || !ctxRow) return null;
    if (d.type === "worlds") { const f = FRANCHISES.find((x) => x.slug === d.ctx); return f ? franchiseName(f, lang) : null; }
    if (d.type === "directors") { const u = DIRECTORS.find((x) => x.slug === d.ctx); return u ? universeName(u, lang) : null; }
    if (d.type === "awards") { const u = AWARD_SETS.find((x) => x.slug === `award-${d.ctx}`); return u ? universeName(u, lang) : null; }
    const x = (d.type === "originals" ? BROWSE_NETWORKS : BROWSE_COMPANIES).find((c) => c.slug === d.ctx);
    return x ? companyName(x, lang) : null;
  })();
  /* «الأعمالُ الأصليّة» و«الاستوديوهات» بطاقاتُ أقسامٍ لا قوائم: المحاورُ الخاصّةُ بالقوائم لا تعمل عليها فلا تُعرض */
  const listAxes = d.type !== "originals" && d.type !== "studios";
  const art = FILTER_ART.shows;
  const genres = BROWSE_GENRES.filter((g) => genreFitsType(g, "tv"));
  /* بلاطاتُ المحور المتعدّد: «الكل» (`v: null`) تُفرغه، وما سواها يُضاف ويُزال */
  const tiles = (k: Exclude<ManyKey, "g">, opts: { v: string | null; label: string; icon?: IconName }[]) => (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {opts.map((o) => {
        const cur = d[k] as string[];
        return (
          <FilterTile
            key={String(o.v)}
            on={o.v === null ? !cur.length : cur.includes(o.v)}
            label={o.label}
            icon={o.icon}
            onPress={() => (o.v === null ? set({ [k]: [] } as Partial<ListsFilterQuery>) : toggleMany(k, o.v))}
          />
        );
      })}
    </View>
  );
  const sortTiles = (opts: { v: NonNullable<ListsFilterQuery["sort"]>; label: string; icon?: IconName }[]) => (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {opts.map((o) => (
        <FilterTile key={o.v} on={d.sort === o.v} label={o.label} icon={o.icon} onPress={() => set({ sort: d.sort === o.v ? null : o.v })} />
      ))}
    </View>
  );
  /* العنوانُ ومعه المختارُ بلون التمييز — كسطور الدوائر: يُرى ما اخترتَ قبل «عرض النتائج» */
  const head = (title: string, value?: string | null) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text size={15} weight="800">{title}</Text>
      {value ? <Text size={12} weight="700" color={tokens.accent} numberOfLines={1} style={{ flex: 1 }}>{value}</Text> : null}
    </View>
  );
  const joined = (xs: string[], label: Record<string, string>) => (xs.length ? xs.map((x) => label[x] ?? x).join(" · ") : null);
  const hasLabel: Record<string, string> = { tv: t.lfShows, movie: t.lfMovies, anime: t.lfAnime };
  const progLabel: Record<string, string> = { started: t.lfStarted, not: t.lfNotStarted, finished: t.lfFinished };
  const sizeLabel: Record<string, string> = { s: t.lfSizeS, m: t.lfSizeM, l: t.lfSizeL };

  return (
    <Sheet title={t.discoverToolsTitle} onClose={onClose}>
      <ScrollView style={{ maxHeight: listMax }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 22, paddingBottom: 8 }}>
        <BubbleRow title={t.lfType} value={d.type ? typeLabel[d.type] : null} count={TYPES.length}>
          {TYPES.map((x) => (
            <Bubble
              key={x.id}
              on={d.type === x.id}
              label={typeLabel[x.id]}
              icon={x.icon}
              mark={x.mark ? LOOPZ_MARK : undefined}
              /* تبديلُ النوع يُسقط سياقَ النوع السابق: «مارفل» لا معنى لها تحت «الجوائز» */
              onPress={() => set({ type: d.type === x.id ? null : x.id, ctx: null })}
            />
          ))}
        </BubbleRow>
        {ctxRow ? (
          <BubbleRow title={ctxRow.title} value={ctxShown} count={ctxRow.items.length}>
            {ctxRow.items}
          </BubbleRow>
        ) : null}
        {listAxes ? (
          <>
            <BubbleRow title={t.browseGenreGroup} value={joined(d.g, Object.fromEntries(genres.map((g) => [g.slug, browseGenreName(g, lang)])))} count={genres.length}>
              {genres.map((g) => (
                <Bubble key={g.slug} on={d.g.includes(g.slug)} label={browseGenreName(g, lang)} image={img(art.g[g.slug])} onPress={() => toggleMany("g", g.slug)} />
              ))}
            </BubbleRow>
            <View style={{ gap: 8 }}>
              {head(t.lfSource)}
              <Segmented
                items={[
                  { id: "", label: t.browseAll },
                  { id: "following", label: t.lfFollowing },
                  { id: "saved", label: t.lfSaved },
                ]}
                value={d.src ?? ""}
                onChange={(id) => set({ src: id === "following" || id === "saved" ? id : null })}
              />
            </View>
            <View style={{ gap: 8 }}>
              {head(t.lfHas, joined(d.has, hasLabel))}
              {tiles("has", [
                { v: null, label: t.browseAll, icon: "grid" },
                { v: "tv", label: t.lfShows, icon: "tv" },
                { v: "movie", label: t.lfMovies, icon: "film" },
                { v: "anime", label: t.lfAnime, icon: "torii" },
              ])}
            </View>
            <View style={{ gap: 8 }}>
              {head(t.lfProg, joined(d.prog, progLabel))}
              {tiles("prog", [
                { v: null, label: t.browseAll, icon: "grid" },
                { v: "started", label: t.lfStarted, icon: "play" },
                { v: "not", label: t.lfNotStarted, icon: "hourglass" },
                { v: "finished", label: t.lfFinished, icon: "check-double" },
              ])}
            </View>
            <View style={{ gap: 8 }}>
              {head(t.lfSize, joined(d.size, sizeLabel))}
              {tiles("size", [
                { v: null, label: t.browseAll },
                { v: "s", label: t.lfSizeS },
                { v: "m", label: t.lfSizeM },
                { v: "l", label: t.lfSizeL },
              ])}
            </View>
            <View style={{ gap: 8 }}>
              {head(t.lfSort)}
              {sortTiles([
                { v: "saved", label: t.lfMostSaved, icon: "bookmark" },
                { v: "active", label: t.lfMostActive, icon: "trending" },
                { v: "newest", label: t.lfNewest, icon: "clock" },
                { v: "rated", label: t.lfTopRated, icon: "star" },
              ])}
            </View>
          </>
        ) : null}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", marginTop: 8 }}>
        <Button label={t.browseClearAll} variant="ghost" style={{ flex: 1 }} onPress={() => setD(EMPTY_LISTS_FILTER)} disabled={!listsFilterActive(d)} />
        <Button
          label={t.browseApply}
          variant="primary"
          style={{ flex: 1.4 }}
          /* أنواعُ البطاقات تُسقط محاورَ القوائم كي لا يبقى في الحالة ما لا يُرى */
          onPress={() => onApply(listAxes ? d : { ...EMPTY_LISTS_FILTER, type: d.type, ctx: d.ctx })}
        />
      </View>
    </Sheet>
  );
}

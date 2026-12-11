import type { NativeRoot } from "../shell";
import React, { useCallback, useEffect, useMemo, useState, useReducer } from "react";
import { BackHandler, I18nManager, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, qk, write } from "../api";
import { useApp } from "../state";
import { Button, Text, Toast, TopBar, toastReducer } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { gridCards, RailCard, type LibMark } from "../discover/RailCard";
import { profileUrl } from "@/core/media";
import { formatDate } from "@/core/when";
import type { FollowArtistBody, LibraryPayload, ListFromPersonBody, ListFromPersonResult, PersonPayload, PersonWork, UnfollowArtistBody } from "../contracts";
import { useHomeDoor } from "../homeDoor";
import { tp, useLayout } from "../layout";
import { SortCycle } from "../library/SortCycle";
import { sortWorks, type WorkSort } from "@/core/personWorks";

/**
 * ====== صفحةُ الشخص أصليّةً — Phase 11-E · E1 (D-983، ١٥ سبتمبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد: «نبيها كلّها أصليّة بالكامل»** — كانت السلسلةُ فيلم → ممثّل → عمل آخر تبدأ
 * أصليّةً (D-956) وتنتقل إلى الويب من أوّل ممثّل ولا تعود. الآن الممثّلُ شاشةٌ أصليّة،
 * وأعمالُه تفتح `TitleScreen` الأصليّة — **المكدّسُ كلُّه أصليّ.**
 *
 * 🔑 **الوصفةُ وصفةُ `src/app/person/[id]/page.tsx` حرفاً** (القاعدة ٣): ترويسةٌ بعمودين
 * (الصورةُ إلى جانب الحقائق لا فوقها — الصفحةُ تُفتح لتُقرأ)، المتابعةُ أوّلاً ثمّ «أضِف
 * أعماله إلى قائمة»، النبذةُ بـ«المزيد» (وتنبيهُ الإنجليزيّة حين تكون بديلاً)، ثمّ الأعمالُ
 * بتبويباتٍ أربع (الكلّ · أفلام · مسلسلات · برامج) بأعدادها — **والتقسيمُ من الخادم**
 * (`group`) لا من هنا.
 *
 * 🔑 **البطاقاتُ بطاقاتُ «اكتشف»** (`RailCard`) في شبكةٍ من ثلاثة: خيطُ المكتبة نفسُه تحت كلِّ
 * ملصق، والضغطُ يفتح `TitleScreen` بـ`from` الشاشة التي بدأت السلسلة.
 *
 * 🔑 **لا بابَ ويبيّاً في الشاشة**: «أضِف أعماله إلى قائمة» فعلٌ واحدٌ في الويب أيضاً
 * (`createListFromPerson`) لا ورقة — فصار `POST /api/v1/lists/from-person` والتوستُ نفسُه.
 * الويبُ يبقى بديلَ الحارس فقط (D-974).
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
const GRID_GAP = 10;
const BIO_LINES = 5;
/* 🆕 T732 — رأسُ الآيباد («صفحة الفنان — تصميم الويب «أ»» المعتمد في الاستوديو): الصورةُ ٢٠٠ في عمود البداية، والاسمُ والحقائقُ والزرّان
   والنبذةُ في عمودٍ بجانبها. النبذةُ ثلاثةُ أسطرٍ و«المزيد» حين تُقصّ فعلاً — يُقاس سطرُها لا عددُ حروفها (العمودُ ٤٤٠–٩٠٠ نقطة) */
const TAB_PHOTO_W = 200;
const TAB_BIO_LINES = 3;

type WorksTab = "all" | "movie" | "tv" | "show";

export function PersonScreen({ id, from }: { id: number; from: NativeRoot }) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  /* 🆕 T732 — النافذةُ تقرّر الشكل (`useLayout`): الشاشةُ المقسومةُ الأضيقُ من ٧٠٠ بشكل الجوال */
  const { width, tablet } = useLayout();
  const [tab, setTab] = useState<WorksTab>("all");
  /* 🆕 T929 — ترتيبُ الأعمال: الأدوارُ الكبيرةُ أوّلاً (الافتراضيّ، والخادمُ يرسلها به) · الأشهر · الأحدث — بلا نداء */
  const [sort, setSort] = useState<WorkSort>("roles");
  const [more, setMore] = useState(false);
  /* 🆕 T732 — على الآيباد: هل تزيد النبذةُ على أسطرها؟ (نسخةٌ مخفيّةٌ بلا حدٍّ تُقاس) */
  const [bioClamped, setBioClamped] = useState(false);
  /* 🆕 T602 — الاسمُ في الشريط حين يخرج العنوانُ من الشاشة فقط: كان مكتوباً مرّتين في الإطار الأوّل */
  const [named, setNamed] = useState(false);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const [toast, setToast] = useReducer(toastReducer, null);

  const q = useQuery({
    queryKey: qk.person(id),
    queryFn: async () => (await api<PersonPayload>(`/api/v1/person/${id}`)).data,
    staleTime: 5 * 60_000,
  });
  const d = q.data;
  /* خيطُ المكتبة تحت الملصقات — الاستعلامُ نفسُه الذي تقرؤه «اكتشف» (كاشٌ مشترك) */
  const lib = useQuery({
    queryKey: qk.tag("me:library"),
    queryFn: async () => (await api<LibraryPayload>("/api/v1/me/library")).data,
    staleTime: 5 * 60_000,
  });
  const marks = useMemo(() => {
    /* حسابُ الخيط حسابُ «اكتشف» حرفاً (`DiscoverScreen.marks`) */
    const m = new Map<string, LibMark>();
    for (const x of lib.data?.items ?? []) {
      const aired = x.aired;
      const watched = Math.min(x.watched, aired || Infinity);
      const done = x.status === "completed";
      const progress = x.kind === "tv" ? (aired > 0 ? Math.round((watched / aired) * 100) : 0) : done ? 100 : 0;
      m.set(`${x.kind}-${x.id}`, { saved: x.status === "unstarted", progress, completed: done, dropped: x.status === "dropped" });
    }
    return m;
  }, [lib.data]);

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
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

  const fail = useCallback(
    (e: unknown) => {
      const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[key];
      setToast(typeof msg === "string" ? msg : t.apiInternal);
      void q.refetch();
    },
    [t, q],
  );

  /* المتابعةُ تفاؤليّةً في كاش الصفحة — كصفحة العمل (`patchMe`) */
  const follow = useMutation({
    mutationFn: async (want: boolean) => {
      if (!d) return;
      if (want) await write<unknown>("/api/v1/track/follow-artist", { personId: id, name: d.name, profilePath: d.profile_path } satisfies FollowArtistBody);
      else await write<unknown>("/api/v1/track/unfollow-artist", { personId: id } satisfies UnfollowArtistBody);
    },
    onMutate: (want) => qc.setQueryData<PersonPayload>(qk.person(id), (prev) => (prev ? { ...prev, me: { following: want } } : prev)),
    onError: fail,
  });

  /* «أضِف أعماله إلى قائمة» — فعلٌ واحد لا ورقة (`AddWorksToList`): أصليٌّ بالردّ نفسِه */
  const toList = useMutation({
    mutationFn: async () => write<ListFromPersonResult>("/api/v1/lists/from-person", { personId: id } satisfies ListFromPersonBody),
    onSuccess: (res) => (res.created ? setToast({ text: t.listMadeToast(res.name), tone: "success" }) : res.added > 0 ? setToast({ text: t.listGrewToast(res.added), tone: "success" }) : setToast({ text: t.listHadAllToast, tone: "info" })),
    onError: fail,
  });
  const openTitle = useCallback((w: PersonWork) => router.push({ pathname: "/title/[kind]/[id]", params: { kind: w.kind, id: String(w.id), from } }), [router, from]);
  /* فشلُ التحميل: «ابحث» كما في الصفحة — أصليٌّ منذ Phase 11-G (يحلّ محلَّ هذه الشاشة فلا تبقى صفحةٌ ساقطةٌ في المكدّس) */
  /* K3 — البحثُ تبويبٌ ثابت: انتقالٌ إليه (يعود إلى المجموعة إن كانت تحت هذه الصفحة) لا استبدالٌ يبني نسخةً ثانية */
  const openSearch = useCallback(() => router.navigate("/search"), [router]);

  const works = useMemo(() => {
    const rows = d ? (tab === "all" ? d.works : d.works.filter((w) => w.group === tab)) : [];
    /* «الأدوار الكبيرة» ترتيبُ الخادم نفسُه — لا يُعاد؛ وخادمٌ أقدمُ بلا `tier` يبقى بترتيبه */
    return sort === "roles" ? rows : sortWorks(rows, sort);
  }, [d, tab, sort]);
  const counts = useMemo(() => {
    const c = { all: 0, movie: 0, tv: 0, show: 0 };
    for (const w of d?.works ?? []) {
      c.all++;
      c[w.group]++;
    }
    return c;
  }, [d]);
  const photo = profileUrl(d?.profile_path ?? null, "h632");
  const facts = d
    ? ([d.department, d.birthday ? lifeSpan(d, t) : null, d.place_of_birth].filter(Boolean) as string[])
    : [];
  /* D-1625 — الحقائقُ بخاناتها الثلاث (المتوفّرُ يتقدّم والباقي فارغٌ بمقاسه) */
  const factRows = [facts[0] ?? null, facts[1] ?? null, facts[2] ?? null];
  /* شبكةُ ثلاثة أعمدة بعرض بطاقة الصفّ — لا عرضَ ثانياً للملصق (القاعدة ٣) */
  /* 🆕 الشبكةُ تملأ عرضَها (`gridCards`): كان الباقي فراغاً على اليمين */
  const { w: cardW } = gridCards(width, PAGE_PAD, GRID_GAP);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      {/* D-1624 — الشريطُ الواحد: الرجوعُ في مكانه في كلِّ صفحة */}
      <TopBar title={named ? (d?.name ?? "") : ""} onBack={back} onBackLong={home} backLabel={t.closeLabel} bordered />

      {!d && q.isError ? (
        <View style={{ padding: PAGE_PAD, alignItems: "center", gap: 12, paddingTop: 48 }}>
          <Text muted>{t.personLoadFailed}</Text>
          <Button label={t.navSearch} variant="ghost" onPress={openSearch} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: PAGE_PAD, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const past = e.nativeEvent.contentOffset.y > 72;
            if (past !== named) setNamed(past);
          }}
        >
          {/* الترويسةُ بعمودين — `w-28` الصورة، والحقائقُ إلى جانبها.
              🆕 D-1625 — **شجرةٌ واحدةٌ بخاناتٍ ثابتة** (أحمد ٢ نوفمبر: «كل شي له مكان ثابت سواءا المعلومة موجودة او لا» — «١أ · ٢ب»):
              كان هيكلٌ بثلاثة أسطر ثمّ شجرةٌ أخرى بعدد حقائقَ متغيّر وزرّين يظهران فجأة. الآن: الاسمُ في سطرين محجوزين، ثلاثُ خاناتٍ
              للحقائق (القسم · العمر · مكان الولادة) سطراً سطراً بـ«…» — فارغةٌ إن غابت — والزرّان في مكانهما من أوّل إطار، معطَّلين حتى يصل */}
          {tablet ? (
            <View style={{ flexDirection: "row", gap: 28, alignItems: "flex-start" }}>
              <View style={{ width: TAB_PHOTO_W, aspectRatio: 2 / 3, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
                {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : d ? <Icon name="people" size={56} color={tokens.muted} /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingTop: 4, gap: 6 }}>
                {/* الخاناتُ ثابتةٌ كالجوال (D-1625): سطرُ الاسم، ثمّ الحقائقُ الثلاث، ثمّ الزرّان معطَّلين حتى يصل */}
                {/* سطرٌ واحدٌ محجوزٌ كالتصميم، والاسمُ الطويلُ يصغر حتى ٠٫٧ ولا يُزيح ما تحته حين يصل (D-1625) */}
                <View style={{ height: 40, justifyContent: "center" }}>{d ? <Text fixed size={30} weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ lineHeight: 40 }}>{d.name}</Text> : null}</View>
                {[0, 1, 2].map((i) => (
                  /* 🆕 T778 — ١٢ يصير ١٤ بسلّم الآيباد (الاسمُ فوقها ٣٠ رُسم للآيباد بيده فهو `fixed`) */
                  <View key={i} style={{ height: 22, justifyContent: "center" }}>
                    {d && factRows[i] ? <Text size={12} muted numberOfLines={1}>{factRows[i]}</Text> : null}
                  </View>
                ))}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
                  <Button
                    style={{ minWidth: 150 }}
                    label={d?.me.following ? t.followingUser : t.followUser}
                    variant={d?.me.following ? "ghost" : "primary"}
                    busy={follow.isPending}
                    disabled={!d}
                    onPress={() => { if (d) follow.mutate(!d.me.following); }}
                  />
                  <Button style={{ minWidth: 150 }} label={t.worksToListShort} variant="ghost" busy={toList.isPending} disabled={!d} onPress={() => { if (d) toList.mutate(); }} />
                </View>
                {d?.biography ? (
                  /* 🆕 T778 — عمودُ قراءةٍ ٧٢٠ على الآيباد: كان سطرُ النبذة يمتدّ إلى ١٠٧٦ (مراجعةُ الأحجام) */
                  <View style={{ marginTop: 14, gap: 8, maxWidth: 720 }}>
                    {d.biography_is_fallback ? <Text size={12} muted>{t.personBioEnglishOnly}</Text> : null}
                    <View>
                      <Text size={15} style={{ lineHeight: 24, writingDirection: d.biography_is_fallback ? "ltr" : undefined }} numberOfLines={more ? undefined : TAB_BIO_LINES}>{d.biography}</Text>
                      {/* النسخةُ المقيسة: بعرض النصِّ نفسِه وبلا حدّ، لا تُرى ولا تُلمس ولا تُقرأ */}
                      <Text
                        size={15}
                        pointerEvents="none"
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        onTextLayout={(e) => setBioClamped(e.nativeEvent.lines.length > TAB_BIO_LINES)}
                        style={{ position: "absolute", top: 0, start: 0, end: 0, opacity: 0, lineHeight: 24, writingDirection: d.biography_is_fallback ? "ltr" : undefined }}
                      >
                        {d.biography}
                      </Text>
                    </View>
                    {bioClamped ? (
                      /* «المزيد» تحت آخر النصّ: تحت النبذة الإنجليزيّة في يسارها وإن كانت الواجهةُ عربيّة */
                      <Pressable onPress={() => setMore((v) => !v)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: d.biography_is_fallback && I18nManager.isRTL ? "flex-end" : "flex-start" }}>
                        <Text size={13} weight="600" color={tokens.accent}>{more ? t.showLess : t.showMore}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <>
            <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-start" }}>
              <View style={{ width: 96, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
                {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : d ? <Icon name="people" size={30} color={tokens.muted} /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingTop: 4, gap: 4 }}>
                <View style={{ height: 56 }}>
                  {/* D-1627 — الخانةُ فارغةٌ حتى يصل الاسم، لا شريطَ رماديّ */}
                  {d ? <Text size={22} weight="700" numberOfLines={2} style={{ lineHeight: 28 }}>{d.name}</Text> : null}
                </View>
                {[0, 1, 2].map((i) => (
                  <View key={i} style={{ height: 17, justifyContent: "center" }}>
                    {d && factRows[i] ? <Text size={12} muted numberOfLines={1}>{factRows[i]}</Text> : null}
                  </View>
                ))}
              </View>
            </View>
            {/* 🆕 T602 (q29 «أ») — **الزرّان في صفٍّ واحد تحت الرأس**: كانا مكدّسَين بعرض عمود الحقائق فثقُلا ولم يُعرف أيُّهما الفعلُ
                الأوّل. المتابعةُ أوّلاً بلون التمييز، والقائمةُ بجانبها محدَّدة — وكلاهما في مكانه من أوّل إطار، معطَّلٌ حتى يصل (D-1625) */}
            <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
              <Button
                style={{ flex: 1 }}
                label={d?.me.following ? t.followingUser : t.followUser}
                variant={d?.me.following ? "ghost" : "primary"}
                busy={follow.isPending}
                disabled={!d}
                onPress={() => { if (d) follow.mutate(!d.me.following); }}
              />
              <Button style={{ flex: 1 }} label={t.worksToListShort} variant="ghost" busy={toList.isPending} disabled={!d} onPress={() => { if (d) toList.mutate(); }} />
            </View>

            {d?.biography ? (
              <View style={{ marginTop: 28, gap: 10 }}>
                <SectionTitle icon="info" label={t.personBioTitle} tokens={tokens} />
                {d.biography_is_fallback ? (
                  <View style={{ borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 10 }}>
                    <Text size={12} muted>{t.personBioEnglishOnly}</Text>
                  </View>
                ) : null}
                <Text size={14} style={{ lineHeight: 22, writingDirection: d.biography_is_fallback ? "ltr" : undefined }} numberOfLines={more ? undefined : BIO_LINES}>{d.biography}</Text>
                {d.biography.length > 280 ? (
                  <Pressable onPress={() => setMore((v) => !v)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: "flex-start" }}>
                    <Text size={13} weight="600" color={tokens.accent}>{more ? t.showLess : t.showMore}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            </>
          )}

          <View style={{ marginTop: 32 }}>
            <SectionTitle icon="play" label={t.personWorksTitle} tokens={tokens} />
            {/* D-1625 — رأسُ الأعمال ثابتٌ من أوّل إطار · D-1627 — وتحته لا شيءَ رماديّ حتى تصل الأعمال */}
            {!d ? null : counts.all === 0 ? (
              <Text size={13} muted style={{ textAlign: "center", paddingVertical: 40 }}>{t.personNoWorks}</Text>
            ) : (
              <>
                {/* segmented — التبويبات الأربع بأعدادها كما في الصفحة */}
                <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, marginTop: 12, marginBottom: 12 }}>
                  {(["all", "movie", "tv", "show"] as const).map((k) => {
                    const on = tab === k;
                    const label = k === "all" ? t.browseAll : k === "movie" ? t.shortMovies : k === "tv" ? t.shortShows : t.personTabPrograms;
                    return (
                      <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 5, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? tokens.accent : "transparent" }}>
                        <Text size={13} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={1}>{label}</Text>
                        <Text size={11} color={on ? tokens.fg : tokens.muted} style={{ opacity: 0.75 }}>{String(counts[k])}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {/* 🆕 T929 — العددُ في البداية وزرُّ الترتيب في النهاية (الصورةُ المعتمدة) — **زرُّ الترتيب الدوّار الواحد** (`SortCycle`، D-1493:
                    «الأحدث ⌄» يدور بين خياراته) لا رقاقةٌ وورقة: ترتيبٌ من هذا النوع له مكوّنٌ واحد (القاعدة ٣) */}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
                  <Text size={12} muted>{t.personWorksCount(works.length)}</Text>
                  <SortCycle
                    options={[
                      { key: "roles", label: t.worksSortRoles },
                      { key: "popular", label: t.worksSortPopular },
                      { key: "recent", label: t.worksSortRecent },
                    ]}
                    value={sort}
                    onChange={setSort}
                    label={t.worksSortTitle}
                  />
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP }}>
                  {works.map((w) => (
                    <RailCard
                      key={`${w.kind}-${w.id}`}
                      card={{ kind: w.kind, id: w.id, title: w.title, poster_path: w.poster_path, year: w.year || null, vote_average: 0, imdb_rating: null, date: null }}
                      rank={null}
                      lib={marks.get(`${w.kind}-${w.id}`) ?? null}
                      onPress={() => openTitle(w)}
                      width={cardW}
                      note={w.role ?? null}
                      noteTone="accent"
                    />
                  ))}
                </View>
              </>
            )}
          </View>
        </ScrollView>
      )}
      {toast ? <Toast text={toast.text} tone={toast.tone} bottom={insets.bottom + 16} /> : null}
    </View>
  );
}

function SectionTitle({ icon, label, tokens }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; tokens: ReturnType<typeof useApp>["tokens"] }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name={icon} size={16} color={tokens.accent} />
      <Text size={17} weight="700">{label}</Text>
    </View>
  );
}

/** سطرُ الميلاد ومعه العمر أو سنةُ الوفاة — `lifeSpan` الصفحة حرفاً (من مات لا يكبر) */
function lifeSpan(p: { birthday: string | null; deathday: string | null }, t: ReturnType<typeof useApp>["t"]): string {
  if (!p.birthday) return "";
  const born = formatDate(p.birthday, t);
  const end = p.deathday ? new Date(p.deathday) : new Date();
  const start = new Date(p.birthday);
  let age = end.getUTCFullYear() - start.getUTCFullYear();
  const m = end.getUTCMonth() - start.getUTCMonth();
  if (m < 0 || (m === 0 && end.getUTCDate() < start.getUTCDate())) age--;
  if (p.deathday) return `${born} — ${formatDate(p.deathday, t)} (${t.personAgeAtDeath(age)})`;
  return `${born} · ${t.personAge(age)}`;
}


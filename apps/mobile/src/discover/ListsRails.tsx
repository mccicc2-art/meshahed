import React, { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { Sheet, useSheetWidth } from "../library/Sheet";
import { FAN_CARD_H, FAN_MIN_W, ListCard, useListCardW } from "../library/ListCard";
import type { DiscoverListsPayload, LibraryListCard } from "../contracts";
import { scrollJank } from "../scrollJank";
import { railGrow, useRtlRailPin } from "../rtlRailPin";
import { useAppAway } from "../appActive";
import { NewListBar } from "../newlist/NewListBar";
import { tp, useLayout } from "../layout";

/**
 * ====== تبويبُ «القوائم» في «اكتشف» — نسخةُ `ListsDiscovery` (الويب) ======
 * (Phase 11-C · C3 — D-955)
 *
 * 🔑 **الموجةُ من `/api/v1/discover/lists` في ردٍّ واحد**، والبطاقةُ بطاقةُ
 * المكتبة نفسُها (`ListCard` — D-947، لا بطاقةَ ثانية). **الصفوفُ أفقيّةٌ بعرضٍ
 * واحد** (`PublicListsRail` — ٢٦٠ ≈ `w-[260px]`)، والعوالمُ المنسَّقة صفٌّ لكلِّ
 * عالمٍ و«الكل» ورقةٌ أصليّة بمجموعاته كلِّها (D-996 — كان باباً إلى `/news?tab=lists&fr=`).
 * **ما بقي ويبيّاً هنا صفحةُ القائمة نفسُها** (`/lists/[id]`) — المحطّةُ ٤ في ترتيب النقل.
 * 🆕 T602 — سقطت رقاقاتُ المصدر (الكل · منسّقة · المجتمع): الأقسامُ تقولها. **ولا فلترَ عالمٍ هنا**:
 * «الكل» على الصفّ يكفي.
 */
/* 🆕 T726 — حشوةُ الصفحة ٣٦ على الآيباد كما في التصاميم المعتمدة (لا عمودَ ضيّقٌ وفراغان)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
/** T726 — الفراغُ بين بطاقات المروحة ١٤ (التصميم المعتمد) */
const RAIL_GAP_TAB = 14;

/** D-1085 — خيارُ الاستعلام الواحد، يشاركه `prefetchDiscover` */
export const listsQuery = {
  queryKey: ["discover:lists"] as const,
  queryFn: async () => (await api<DiscoverListsPayload>("/api/v1/discover/lists")).data,
  staleTime: 5 * 60_000,
};

export function ListsRails({ onOpenWeb }: { onOpenWeb: (path: string) => void }) {
  const { t, tokens, me } = useApp();
  /* T608 (q57) — العرضُ ثابتُ البطاقة المشترك (`listCardW`: ٣٥٤ للجوال منذ T751) ويُقصّ على الشاشة الضيّقة */
  const phoneW = useListCardW();
  /* 🆕 T726 (قوائم اكتشف «ب» — أحمد ٣ ديسمبر: «خل 3 قوائم ظاهره والباقي يظهر بالايماء») — على الآيباد **بطاقةُ المروحة** بعرضٍ
     يُحسب من النافذة: ثلاثٌ كاملةٌ في الأفقيّ العريض (١١٨٠ فأكثر) واثنتان دونه، وطرفُ التالية (٧٠) يدعو للسحب. والنافذةُ الضيّقةُ
     (الشاشةُ المقسومة تحت ٧٠٠) تأخذ بطاقةَ الجوال كما تقول القاعدة «أ» */
  const { tablet, width } = useLayout();
  /* 🆕 T755 — عرضُ ورقة «الكل» (على الآيباد ٦٤٠ لا عرضُ النافذة) — منه تقديرُ بطاقتها */
  const sheetW = useSheetWidth();
  /* ⚖️ وإن ضاقت البطاقةُ عن المروحة المضغوطة (آيباد ميني عموديّاً ٧٤٤) قلّ العددُ — عمودُ الكلام يحمل ♥ 💬 ★ ↗ ولا يُقصّ (مراجعةُ الوكيل) */
  const fanW = (n: number) => Math.floor((width - PAGE_PAD - 70 - RAIL_GAP_TAB * n) / n);
  let perRow = width >= 1180 ? 3 : 2;
  while (perRow > 1 && fanW(perRow) < FAN_MIN_W) perRow--;
  const cardW = tablet ? fanW(perRow) : phoneW;
  /* 🆕 T750 (الاستوديو، الجولة ٢٣ — أحمد: «اعتمد للجوال نفس شكل بوسترات القوائم فالآيباد») — **المروحةُ على الجوال أيضاً**: المضغوطةُ
     (ملصقاتُها في ١٨٠ من جهة النهاية) في بطاقة الصفّ نفسِها — يبقى للكلام وعلامات ♥ 💬 ★ ↗ ما لا يقلّ عن ١٣٦
     — والحدُّ من الحساب لا تقديراً: ١٤ حشوةً + ١٨٠ مروحةً + ١٣٦ للعلامات = ٣٣٠ (مراجعةُ الوكيل: ٣٢٠ كانت تقصّ ★ و↗ في عرض ٣٨٤ —
     جالكسي S24 ألترا). ما دونها يبقى على البطاقة القائمة */
  /* ↪️ T751 — على الجوال لا تُمرَّر المروحة: البطاقةُ تختار مقاسَها من عرضها (مروحةُ الجوال في كلّ مكانٍ فيه قوائم)، وقامتُها ١٦٤ دائماً */
  /* ↪️ T755 (أحمد ٤ ديسمبر: «اعتمد» على صورة المقارنة) — **ولا مروحةَ مفروضةً على الآيباد أيضاً**: مروحةُ T726 (٨٢×١٢٣ أعلى البطاقة بلا عدد)
     كانت الشكلَ الوحيدَ المختلف بعد أن صارت قوائمُ الآيباد كلُّها «ب١»؛ الآن تختار البطاقةُ مقاسَها من عرضها (`widthHint` = عرضُ الخانة)
     كبقيّة الشاشات — ٤٠٩ في ١٣ إنشاً أفقيّاً تأخذ الكبير، والخانةُ الأضيق (حدُّها `FAN_MIN_W` ٣٣٦) تأخذ مقاساً أصغرَ بالنسبة نفسِها.
     فسقط تمريرُ `fan` من هنا */
  const cardH = FAN_CARD_H;
  /* 🆕 T-ALL (أحمد ١١ ديسمبر: «القوائم القليله ما يحتاج لها زر الكل») — «الكل» لعالمٍ لا يُرى كلُّه بسحبةٍ أو سحبتين: أربعُ قوائمَ فأكثر
     على الجوال، وعلى الآيباد أكثرُ ممّا يتّسع له صفُّه وواحدةٌ بعده. كان يظهر من قائمتين — وصفٌّ فيه اثنتان يُقرأ كلُّه بسحبةٍ واحدة */
  const allMin = tablet ? perRow + 1 : 3;
  /* 🆕 D-996 — «الكلّ» للعالم ورقةٌ أصليّة (كان باباً إلى `/news?tab=lists&fr=`): الردُّ يحمل
     مجموعاتِ العالم كاملةً، فالورقةُ تعرضها شبكةً بالبطاقة نفسِها ولا تطلب شيئاً */
  const [allOf, setAllOf] = useState<{ name: string; sets: LibraryListCard[] } | null>(null);
  const q = useQuery(listsQuery);
  const p = q.data;
  /* 🆕 T450 — **العودةُ إلى التطبيق تجدّد القوائم** (أحمد: «لا تجددت اساسا»): التبويبُ يبقى مركَّباً، والتطبيقُ لا يجلب
     عند التركيز (`refetchOnWindowFocus: false`) والكاشُ محفوظٌ في القرص — فكان «لك» يبقى على ترتيب أمس. فالرجوعُ بعد
     دقيقةٍ فأكثر يجلب، بلا هيكل: البطاقاتُ القديمةُ مرسومةٌ حتى تصل الجديدة */
  const away = useAppAway();
  const wasAway = useRef(away);
  const { refetch, dataUpdatedAt } = q;
  useEffect(() => {
    if (wasAway.current && !away && Date.now() - dataUpdatedAt > 60_000) void refetch();
    wasAway.current = away;
  }, [away, refetch, dataUpdatedAt]);

  const rail = (key: string, title: string, lists: LibraryListCard[], seeAll?: boolean, curated?: boolean) =>
    lists.length === 0 ? null : (
      <View key={key}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: PAGE_PAD, marginBottom: 10 }}>
          <Icon name={curated ? "sparkle-star" : "list"} size={16} color={tokens.accent} />
          <Text size={17} weight="700" style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
          {seeAll ? (
            <Pressable onPress={() => setAllOf({ name: title, sets: lists })} hitSlop={8}>
              <Text size={12} weight="600" color={tokens.accent}>{t.seeAll}</Text>
            </Pressable>
          ) : null}
        </View>
        <ListsRailList lists={lists} cardW={cardW} onOpenWeb={onOpenWeb} />
      </View>
    );

  return (
    <View style={{ gap: 24 }}>
      {/* 🆕 T602 (q32 «أ») — **سقط صفُّ المصدر «الكل · منسّقة · المجتمع»**: كان طبقةَ تنقّلٍ ثالثةً قبل أوّل قائمة، والأقسامُ
          نفسُها تقوله. وبابا الإنشاء أوّلُ ما في التبويب */}
      {me ? <NewListBar from="discover" style={{ marginHorizontal: PAGE_PAD }} /> : null}
      {!p ? (
        <View style={{ flexDirection: "row", gap: tablet ? RAIL_GAP_TAB : 10, paddingHorizontal: PAGE_PAD }}>
          {[0, 1].map((i) => (
            <View key={i} style={{ width: cardW, height: cardH, borderRadius: 14, backgroundColor: tokens.surface2 }} />
          ))}
        </View>
      ) : (
        <>
          {/* الترتيب: لك · أوّلُ العوالم المنسَّقة (كان يُبلَغ برقاقة «منسّقة») · الرائجة · المجتمع · بقيّةُ العوالم */}
          {rail("foryou", t.listsForYou, p.for_you)}
          {p.franchises.slice(0, 1).map((f) => rail(f.slug, f.name, f.sets, f.sets.length > allMin, true))}
          {rail("trending", t.listsTrending, p.trending)}
          {rail("community", t.publicListsRail, p.community)}
          {p.franchises.slice(1).map((f) => rail(f.slug, f.name, f.sets, f.sets.length > allMin, true))}
        </>
      )}
      {allOf ? (
        <Sheet title={allOf.name} onClose={() => setAllOf(null)}>
          <FlatList
            data={allOf.sets}
            keyExtractor={(l) => l.id}
            /* 🆕 T755 («كل القوائم بالشكل الجديد») — **عمودٌ واحدٌ في ورقة الآيباد**: عمودان في ٦٤٠ يتركان للبطاقة ~٢٩٩ وهي دون أصغر مروحة
               (٣١٨) فتعود إلى شريطها القديم؛ بطاقةٌ بعرض الورقة تأخذ المروحةَ الكبيرة. الجوالُ عمودان كما كان. `key` لأنّ `numColumns` لا يتبدّل حيّاً */
            key={tablet ? "one" : "two"}
            numColumns={tablet ? 1 : 2}
            columnWrapperStyle={tablet ? undefined : { gap: 10 }}
            contentContainerStyle={{ gap: 10, paddingBottom: 8 }}
            style={{ maxHeight: 560 }}
            /* 🆕 T-ALL (أحمد: «زر الكل يتأخر جدا») — الورقةُ لا تجلب شيئاً (المجموعاتُ في اليد)، فالتأخّرُ رسمُ البطاقات كلِّها قبل أن تنزلق:
               كانت `FlatList` ترسم عشراً بمراوحها وصورها في الإطار الأوّل (افتراضُها). الآن ما يملأ الورقةَ أوّلاً (أربعةُ صفوف — العددُ بالصفوف مع `numColumns`) والباقي بعد ظهورها */
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={{ flex: 1 }}>
                <ListCard
                  card={{
                    id: item.id,
                    name: item.name,
                    icon: item.kind === "smart" || item.kind === "curated" ? "sparkle-star" : undefined,
                    owner: item.owner,
                    owner_avatar: item.owner_avatar,
                    countText: item.count_label ?? t.listCount(item.item_count),
                    count: item.item_count,
                    posters: item.posters,
                    cover: item.cover,
                    stats: { saves: item.saves, likes: item.likes ?? 0, reviews: item.reviews, rating: item.rating },
                    playlist: null,
                    canSave: item.can_save,
                    savedByMe: item.saved_by_me,
                    likedByMe: item.liked_by_me,
                    canReview: !!item.can_review,
                    hasMyReview: !!item.my_review,
                    event: item.event,
                  }}
                  onPress={() => {
                    setAllOf(null);
                    onOpenWeb(`/lists/${item.id}`);
                  }}
                  /* T751 — عمودان في الورقة (حشوتُها ١٦ والفاصلُ ١٠): البطاقةُ أضيقُ من المروحة فتبقى على شريطها من أوّل إطار.
                     ↪️ T755 — من عرض الورقة لا النافذة (على الآيباد الورقةُ ٦٤٠)، وعمودٌ واحدٌ هناك */
                  widthHint={tablet ? sheetW - 32 : Math.floor((sheetW - 42) / 2)}
                />
              </View>
            )}
          />
        </Sheet>
      ) : null}
    </View>
  );
}

/** صفُّ قوائمٍ أفقيّ — مكوّنٌ لا دالّة (D-1492): لكلِّ صفٍّ تثبيتُه على الآيفون بالعربيّ (`useRtlRailPin`، D-1478)، والخطّافُ لا يُنادى في دالّةٍ تُستدعى لكلِّ صفّ */
function ListsRailList({ lists, cardW, onOpenWeb }: { lists: LibraryListCard[]; cardW: number; onOpenWeb: (path: string) => void }) {
  /* T750 — المسافةُ بين البطاقات ١٤ للآيباد و١٠ للجوال كما كانت (المروحةُ صارت على الجوال أيضاً) */
  const { tablet } = useLayout();
  const { t } = useApp();
  const { props: pin } = useRtlRailPin<LibraryListCard>(scrollJank("discover", "h").onScrollBeginDrag, scrollJank("discover", "h").onMomentumScrollBegin);
  return (
    <FlatList
      horizontal
      {...scrollJank("discover", "h")}
      {...pin}
      data={lists}
      keyExtractor={(l) => l.id}
      renderItem={({ item }) => (
        <View style={{ width: cardW }}>
          <ListCard
            card={{
              id: item.id,
              name: item.name,
              icon: item.kind === "smart" || item.kind === "curated" ? "sparkle-star" : undefined,
              owner: item.owner,
              owner_avatar: item.owner_avatar,
              countText: item.count_label ?? t.listCount(item.item_count),
              count: item.item_count,
              posters: item.posters,
              cover: item.cover,
              stats: { saves: item.saves, likes: item.likes ?? 0, reviews: item.reviews, rating: item.rating },
              playlist: null,
              canSave: item.can_save,
              savedByMe: item.saved_by_me,
              likedByMe: item.liked_by_me,
              canReview: !!item.can_review,
              hasMyReview: !!item.my_review,
              event: item.event,
            }}
            onPress={() => onOpenWeb(`/lists/${item.id}`)}
            widthHint={cardW}
          />
        </View>
      )}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={railGrow({ paddingHorizontal: PAGE_PAD, gap: tablet ? RAIL_GAP_TAB : 10 })}
      initialNumToRender={3}
      windowSize={5}
    />
  );
}

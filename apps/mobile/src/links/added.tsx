import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useApp } from "../state";
import { Text } from "../ui";
import { radius } from "../theme";
import { posterFor } from "../poster";
import { Sheet } from "../library/Sheet";
import { Chevron } from "../settings/ui";
import { Rail, SectionHeader } from "../home/Section";
import { platformName } from "./api";
import type { Dict } from "@/core/i18n";
import type { NetflixAddedItem, PlatformKind } from "@/core/contracts/deviceLinks";

/**
 * ====== 🆕 T758 — «أُضيف إلى مكتبتك»: الورقةُ وصفُّ «آخر ما أُضيف» (التصاميمُ المعتمدة ٤ ديسمبر) ======
 * كانت الورقةُ سطراً لكلِّ حلقة («Money Heist · S3 E8» تسعاً وثلاثين مرّة) فلا يُعرف ما دخل إلّا بالعدّ. الآن: يومٌ ثمّ عملٌ بملصقه،
 * وتحته سطرٌ لكلِّ موسمٍ بحلقاته مضمومة («الحلقات من 1 إلى 8»). الضغطُ على العمل يفتح صفحتَه.
 * - العملُ يُعرف برقمه (`tmdb_id`) — وخادمٌ أقدمُ لا يرسله: يُجمع بالاسم حينها، ولا ملصقَ (حرفُه الأوّل مكانه) ولا يُفتح.
 * - المدى بكلمتين لا بشرطة: «1–8» تنقلب «8–1» في سطرٍ عربيّ (الشرطةُ محايدةٌ بين رقمين) — لهذا «من 1 إلى 8».
 */
type Row = NetflixAddedItem & { platform?: PlatformKind };

type Work = {
  key: string;
  title: string;
  poster: string | null;
  kind: "tv" | "movie" | null;
  tmdbId: number | null;
  platform?: PlatformKind;
  /** أحدثُ مشاهدةٍ فيه */
  at: string;
  /** الموسمُ ⇐ حلقاتُه */
  seasons: Map<number, number[]>;
  movie: boolean;
  episodes: number;
};

const workKey = (r: Row) => (r.tmdb_id && r.kind ? `${r.kind}-${r.tmdb_id}` : `t-${r.title}`);

function addTo(map: Map<string, Work>, r: Row) {
  const k = workKey(r);
  let w = map.get(k);
  if (!w) {
    w = { key: k, title: r.title, poster: r.poster ?? null, kind: r.kind ?? null, tmdbId: r.tmdb_id ?? null, platform: r.platform, at: r.at, seasons: new Map(), movie: false, episodes: 0 };
    map.set(k, w);
  }
  if (r.season != null && r.episode != null) {
    const eps = w.seasons.get(r.season) ?? [];
    if (!eps.includes(r.episode)) {
      eps.push(r.episode);
      w.episodes += 1;
    }
    w.seasons.set(r.season, eps);
  } else w.movie = true;
  if (Date.parse(r.at) > Date.parse(w.at)) w.at = r.at;
}

/** يومُ المشاهدة بتوقيت الجهاز — «اليوم» · «أمس» · «2 ديسمبر» */
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
function dayLabel(iso: string, t: Dict): string {
  const d = new Date(iso);
  const now = new Date();
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayOf(iso) === dayOf(now.toISOString())) return t.whenToday;
  if (dayOf(iso) === dayOf(y.toISOString())) return t.agoYesterday.charAt(0).toUpperCase() + t.agoYesterday.slice(1);
  return new Intl.DateTimeFormat(t.code === "en" ? "en-GB" : "ar", {
    day: "numeric",
    month: "long",
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" as const }),
    calendar: "gregory",
    numberingSystem: "latn",
  }).format(d);
}

/** حلقاتُ موسمٍ في سطر: ثلاثٌ متتاليةٌ فأكثر مدى («من 1 إلى 8»)، وما عداها أرقامٌ تُعدّ — «الحلقتان 1 و3» · «الحلقات من 1 إلى 3 و5» */
export function episodesLine(eps: number[], t: Dict): string {
  const xs = [...new Set(eps)].sort((a, b) => a - b);
  if (xs.length === 1) return t.addedEpOne(xs[0]);
  const parts: string[] = [];
  for (let i = 0; i < xs.length; ) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
    if (j - i >= 2) parts.push(t.addedRange(xs[i], xs[j]));
    else for (let k = i; k <= j; k++) parts.push(String(xs[k]));
    i = j + 1;
  }
  if (parts.length === 2 && xs.length === 2) return t.addedEpTwo(parts[0], parts[1]);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(t.addedSep)}${t.addedAnd}${parts[parts.length - 1]}` : parts[0];
  return t.addedEpMany(list);
}

function seasonLines(w: Work, t: Dict): { season: string | null; line: string }[] {
  const out: { season: string | null; line: string }[] = [...w.seasons.entries()].sort((a, b) => b[0] - a[0]).map(([s, eps]) => ({ season: t.addedSeason(s), line: episodesLine(eps, t) }));
  if (w.movie) out.push({ season: null, line: t.addedMovie });
  return out;
}

/** الملصقُ أو حرفُ الاسم الأوّل مكانَه — عملٌ بلا ملصقٍ في المكتبة (أو خادمٌ أقدم) */
function Cover({ w, width, height }: { w: Work; width: number; height: number }) {
  const { tokens } = useApp();
  const uri = w.poster ? posterFor(w.poster, width) : null;
  return (
    <View style={{ width, height, borderRadius: width > 60 ? radius.poster : radius.sm, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
      {uri ? (
        <Image source={{ uri }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
      ) : (
        <Text size={width > 60 ? 28 : 18} weight="700" muted>{(w.title.trim()[0] ?? "?").toUpperCase()}</Text>
      )}
    </View>
  );
}

function useOpenTitle() {
  const router = useRouter();
  return (w: Work, before?: () => void) => {
    if (!w.tmdbId || !w.kind) return;
    before?.();
    router.push({ pathname: "/title/[kind]/[id]", params: { kind: w.kind, id: String(w.tmdbId), from: "links" } });
  };
}

/**
 * الورقة — من صفحة المنصّة (منصّتُها وحدها) أو من بطاقة المزامنة في صفحة الربط (المنصّاتُ كلُّها، واسمُ المنصّة بجانب العمل).
 * `sub` سطرُ ما تحت العنوان («47 حلقة وفيلم · الأحدث أولاً»).
 */
export function AddedSheet({ rows, sub, showSource, onClose }: { rows: Row[]; sub: string; showSource?: boolean; onClose: () => void }) {
  const { t, tokens } = useApp();
  const open = useOpenTitle();
  const days = useMemo(() => {
    const out: { key: string; label: string; works: Work[] }[] = [];
    for (const r of rows) {
      const dk = dayOf(r.at);
      let day = out[out.length - 1];
      if (!day || day.key !== dk) {
        day = { key: dk, label: dayLabel(r.at, t), works: [] };
        out.push(day);
      }
      const map = new Map(day.works.map((w) => [w.key, w]));
      const had = map.has(workKey(r));
      addTo(map, r);
      if (!had) day.works.push(map.get(workKey(r)) as Work);
    }
    return out;
  }, [rows, t]);
  return (
    <Sheet
      title={t.nfxShowImported}
      onClose={onClose}
      scroll
      header={
        <View>
          <Text size={17} weight="800">{t.nfxShowImported}</Text>
          {rows.length ? <Text size={13} muted style={{ marginTop: 2 }}>{sub}</Text> : null}
        </View>
      }
    >
      {days.length ? (
        <View style={{ gap: 8, paddingBottom: 8 }}>
          {days.map((d) => (
            <View key={d.key} style={{ gap: 8 }}>
              <Text size={13} weight="700" muted style={{ paddingHorizontal: 4, marginTop: 8 }}>{d.label}</Text>
              {d.works.map((w) => (
                <Pressable
                  key={w.key}
                  disabled={!w.tmdbId}
                  onPress={() => open(w, onClose)}
                  accessibilityRole={w.tmdbId ? "button" : undefined}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.card, backgroundColor: pressed ? tokens.surface2 : tokens.surface })}
                >
                  <Cover w={w} width={46} height={69} />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                      <Text size={15} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{w.title}</Text>
                      {showSource && w.platform ? <Text size={12} muted numberOfLines={1}>{platformName(w.platform, t)}</Text> : null}
                    </View>
                    {seasonLines(w, t).map((l) => (
                      <Text key={`${l.season}-${l.line}`} size={13} muted numberOfLines={2}>
                        {l.season ? <Text size={13} weight="700">{`${l.season} · `}</Text> : null}
                        {l.line}
                      </Text>
                    ))}
                  </View>
                  {w.tmdbId ? <Chevron /> : null}
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <Text size={14} muted style={{ textAlign: "center", paddingVertical: 12 }}>{t.nfxEmpty}</Text>
      )}
    </Sheet>
  );
}

/** ملخّصُ ما في القائمة لسطر الورقة: الحلقاتُ والأفلامُ بعددها */
export function addedCounts(rows: Row[]): { episodes: number; movies: number } {
  let episodes = 0;
  let movies = 0;
  for (const r of rows) {
    if (r.season != null && r.episode != null) episodes++;
    else movies++;
  }
  return { episodes, movies };
}

/**
 * صفُّ «آخر ما أُضيف» في صفحة المنصّة — عملٌ لكلِّ بطاقة (أحدثُه أوّلاً)، تحتها كم حلقة ومتى. «جديد» على ما شوهد بعد آخر
 * زيارةٍ للصفحة (`seen`) — أوّلُ زيارةٍ بلا علامةٍ فلا يُوسم كلُّ القديم «جديداً».
 */
export function AddedRail({ rows, seen, onAll }: { rows: Row[]; seen: string | null; onAll: () => void }) {
  const { t, tokens } = useApp();
  const open = useOpenTitle();
  const works = useMemo(() => {
    const map = new Map<string, Work>();
    for (const r of rows) addTo(map, r);
    return [...map.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 12);
  }, [rows]);
  if (!works.length) return null;
  const seenAt = seen ? Date.parse(seen) : NaN;
  /* القسمُ بحشوة الصفحة كأقسام الرئيسيّة — والحاويةُ في صفحة المنصّة تمدّه إلى حافّتي الشاشة (`marginHorizontal: -PAGE_PAD`) */
  return (
    <View>
      <SectionHeader title={t.railAdded} seeAll={t.railAll} onSeeAll={onAll} />
      <Rail>
        {works.map((w) => {
          const fresh = Number.isFinite(seenAt) && Date.parse(w.at) > seenAt;
          return (
            <Pressable key={w.key} disabled={!w.tmdbId} onPress={() => open(w)} accessibilityRole={w.tmdbId ? "button" : undefined} style={{ width: 104 }}>
              <View>
                <Cover w={w} width={104} height={156} />
                {fresh ? (
                  <View style={{ position: "absolute", top: 6, end: 6, borderRadius: radius.pill, backgroundColor: tokens.accent, paddingHorizontal: 7, paddingVertical: 1 }}>
                    <Text size={11} weight="800" color={tokens.onAccent}>{t.railNew}</Text>
                  </View>
                ) : null}
              </View>
              <Text size={13} weight="600" numberOfLines={1} style={{ marginTop: 7 }}>{w.title}</Text>
              <Text size={12} muted numberOfLines={1}>{`${w.episodes ? t.railEpisodes(w.episodes) : t.addedMovie} · ${dayLabel(w.at, t)}`}</Text>
            </Pressable>
          );
        })}
      </Rail>
    </View>
  );
}

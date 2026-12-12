import { afterInteractions } from "../afterInteractions";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import { api, queryClient } from "../api";
import { posterFor } from "../poster";
import type { ProfilePayload } from "@/core/contracts/profile";
import { posterWidthFor } from "../posterSizes";
import { mark } from "../perfMarks";

/**
 * ====== بياناتُ ملفّ الشخص — المفتاحُ والجلبُ في ملفٍّ صغير (🆕 D-1238) ======
 *
 * **لماذا ملفٌّ ثانٍ**: الرئيسيّةُ تسخّن ملفَّ صاحبها (أدناه)، واستيرادُ `ProfileScreen` (١٢٠٠ سطر) لأجل مفتاحٍ ودالّةِ جلبٍ
 * كان سيقيّم الشاشةَ كلَّها مع الرئيسيّة.
 */
export const profileKey = (username: string) => [`profile:${username.toLowerCase()}`] as const;

/**
 * 🆕 T947 (البند ٩، أحمد ١٢ ديسمبر «٧٢ د») — **لمحةُ الشخص قبل ملفّه**: ملفُّ عضوٍ آخر بلا نسخةٍ محفوظة ينتظر الشبكةَ ١٫٠ث في الوسيط
 * (`profile.open cached=0`، ثلثُ الفتحات)، وطوالَها هيكلٌ رماديّ — مع أنّ الاسمَ والصورةَ كانا على الشاشة التي ضُغط منها. ما يصل في
 * خطّ المجتمع من أشخاصٍ يُحفظ هنا (في الذاكرة، آخرُ ٥٠٠)، فيرسم الملفُّ صورتَه واسمَه من أوّل إطارٍ ثمّ يكتمل.
 * ⚖️ الاسمُ كما يُرسم في البطاقة: المخفيُّ اسمُه (`hide_name`) يُرسم بمعرّفه وحدَه.
 */
export type ProfilePeek = { name: string; avatar: string | null };
const PEEK_MAX = 500;
const peeks = new Map<string, ProfilePeek>();
type PeekPerson = { username: string | null; nickname: string | null; avatar_url: string | null; hide_name: boolean } | null | undefined;
export function notePeople(people: Iterable<PeekPerson>): void {
  for (const p of people) {
    if (!p?.username) continue;
    const k = p.username.toLowerCase();
    peeks.delete(k);
    peeks.set(k, { name: (!p.hide_name && p.nickname?.trim()) || p.username, avatar: p.avatar_url });
    if (peeks.size > PEEK_MAX) {
      const old = peeks.keys().next().value;
      if (old !== undefined) peeks.delete(old);
    }
  }
}
export function peekOf(username: string): ProfilePeek | null {
  return peeks.get(username.toLowerCase()) ?? null;
}

/**
 * 🆕 T663 — **الجلبُ الأوّل خفيفٌ، والتتمّةُ بعد أوّل رسم** (أحمد ٣٠ نوفمبر بتسجيل: ملفُّه ينتظر ~٣ث «لأنّه يحمّل كلَّ
 * شيءٍ ثمّ يفتح»؛ والقياسُ: ردٌّ من ١٧٣ك.ب، سجلُّ النشاط ٦١٪ منه والمراجعاتُ ١٥٪).
 * · لا شيءَ في الكاش، أو فيه حمولةٌ ما زالت خفيفة ⇒ `?part=first`: الرأسُ والتبويبُ الأوّل.
 * · فيه حمولةٌ اكتملت ⇒ الطلبُ الكامل كما كان: **تجديدٌ لا يُنقص قائمةً يقرؤها صاحبُها**.
 * 🔑 وإن اكتملت الحمولةُ (`completeProfile`) وطلبُ خفيفةٍ ما زال في الطريق، فردُّه لا يعيدها ناقصة: يُؤخذ منه ما
 *    فوق اللوحين (الرأسُ والعلاقةُ والأعداد) ويبقى اللوحان المكتملان.
 */
const pathOf = (username: string, part?: "first" | "rest") => `/api/v1/profile/${encodeURIComponent(username)}${part ? `?part=${part}` : ""}`;

export async function fetchProfile(username: string, src: "open" | "warm" | "acct" = "open") {
  const key = profileKey(username);
  const have = queryClient.getQueryData<ProfilePayload>(key);
  if (have && !have.partial) return (await api<ProfilePayload>(pathOf(username))).data;
  /* 🆕 المهمّة ٨٦٢ — أين تذهب ثانيةُ الفتح الأوّل؟ الرحلةُ على الجوال وحصّةُ الخادم بمراحلها (`Server-Timing` في المسار منذ R380)
     — بلا هذه كان يُعرف زمنُ الخادم من قياس الوكيل وحدَه، لا من جوالات الأعضاء، ولا كم يأخذ الرسم.
     ⚖️ الرحلةُ تشمل انتظارَ رمز الجلسة وإعادةَ المحاولة بعد 401 (كما في `title.open`)، و`src=refetch` حين في الكاش حمولةٌ خفيفةٌ قديمة
     (`profile.open` يقول حينها `cached=1`، فلا تُطرح منه) */
  const t0 = performance.now();
  const light = (
    await api<ProfilePayload>(pathOf(username, "first"), {
      onTiming: (st) => mark("profile.net", performance.now() - t0, { src: have ? "refetch" : src, ...stagesOf(st) }),
    })
  ).data;
  const now = queryClient.getQueryData<ProfilePayload>(key);
  if (now && !now.partial && light.partial && !light.locked) return { ...light, activity: now.activity, reviews: now.reviews, partial: null };
  return light;
}

/** مراحلُ `Server-Timing` في مسار الملفّ ← مفاتيحُ العلامة (أسماءٌ ومددٌ فقط) */
/* 🆕 T921 — `nxt` و`tr` جزءا `names` يجريان معاً («وين واصل» والترجمة): أيُّهما يحبس الملفّ */
const STAGE_KEY: Record<string, string> = { total: "srv", auth: "sau", wave: "swv", names: "snm", nxt: "snx", tr: "str" };
function stagesOf(serverTiming: string | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of (serverTiming ?? "").split(",")) {
    const m = /^\s*([a-z]+)\s*;\s*dur=([0-9.]+)/.exec(part);
    const k = m ? STAGE_KEY[m[1]] : undefined;
    if (m && k) out[k] = Math.round(Number(m[2]));
  }
  return out;
}

/** ما وصل من اللوحين — كلُّه، أو النشاطُ وحدَه في الخطوة الأولى من التتمّة */
function withRest(cur: ProfilePayload, rest: ProfilePayload, reviewsToo: boolean): ProfilePayload {
  if (!cur.partial) return cur;
  /* القلبُ الذي ضُغط على بطاقةٍ في «الأعلى تقييماً» والتتمّةُ في الطريق يبقى: حالُه من الكاش لا من ردٍّ سبق الضغطة */
  const hearts = new Map(cur.overview.ratings.map((r) => [`${r.media_type}-${r.tmdb_id}`, r] as const));
  const reviews = rest.reviews.map((r) => {
    const mine = hearts.get(`${r.media_type}-${r.tmdb_id}`);
    return mine ? { ...r, likes: mine.likes, liked_by_me: mine.liked_by_me } : r;
  });
  const waiting = cur.partial.withheld.includes("reviews") && !reviewsToo;
  return {
    ...cur,
    activity: cur.partial.withheld.includes("activity") ? rest.activity : cur.activity,
    reviews: waiting ? cur.reviews : cur.partial.withheld.includes("reviews") ? reviews : cur.reviews,
    partial: waiting ? { ...cur.partial, withheld: ["reviews"] } : null,
  };
}

/**
 * 🆕 T663 — **تتمّةُ الحمولة الخفيفة**: طلبٌ واحدٌ لكلِّ ملفّ مهما تعدّد مناديه (الشاشةُ بعد أوّل رسم · ضغطةُ تبويب ·
 * «حاول مجدداً» في اللوح). `?part=rest` لا تُحسب زيارةً ثانية. تعيد `false` إن تعذّرت بعد ثلاث محاولات: اللوحُ يقول ذلك
 * ويعرض زرَّه، لا دوّاراً بلا نهاية (المراجعةُ الخارجيّة ٣٠ نوفمبر).
 * 🔑 **تُدمج في ما في الكاش لا تستبدله**: ما تغيّر محلّيّاً والطلبُ في الطريق (متابعة · ترتيب · قلب · رايةُ المحفوظات)
 *    يبقى — الردُّ يملأ اللوحين الغائبين وحدَهما.
 * 🔑 **واللوحان على رسمتين**: سجلُّ النشاط ثمّ المراجعاتُ بعد هدوء الأولى — رسمُهما معاً التزامٌ واحدٌ ثقيل يتجاهل
 *    اللمسَ في أثنائه (ما فكّه D-1241 في أوّل الفتح).
 */
const completing = new Map<string, Promise<boolean>>();
export function completeProfile(username: string): Promise<boolean> {
  const key = profileKey(username);
  if (!queryClient.getQueryData<ProfilePayload>(key)?.partial) return Promise.resolve(true);
  const k = username.toLowerCase();
  let p = completing.get(k);
  if (!p) {
    const attempt = async (left: number): Promise<boolean> => {
      try {
        const rest = (await api<ProfilePayload>(pathOf(username, "rest"))).data;
        const cur = queryClient.getQueryData<ProfilePayload>(key);
        if (!cur?.partial) return true;
        const both = cur.partial.withheld.length > 1;
        queryClient.setQueryData<ProfilePayload>(key, (c) => (c ? withRest(c, rest, !both) : c));
        if (both)
          await new Promise<void>((done) =>
            afterInteractions(() => {
              queryClient.setQueryData<ProfilePayload>(key, (c) => (c ? withRest(c, rest, true) : c));
              done();
            }),
          );
        return true;
      } catch {
        if (left <= 0 || !queryClient.getQueryData<ProfilePayload>(key)?.partial) return false;
        await new Promise((ok) => setTimeout(ok, 2000));
        return attempt(left - 1);
      }
    };
    p = attempt(2).finally(() => void completing.delete(k));
    completing.set(k, p);
  }
  return p;
}


/**
 * ====== طولا رأس الملفّ وشريطِه — يعيشان بين الجلسات (🆕 D-1243) ======
 * D-1222 حفظهما في الذاكرة فتُرسم الألواحُ مع الرأس في التزامٍ واحد من الزيارة الثانية. لكنّ **أوّلَ دخولٍ بعد كلِّ تشغيل**
 * بقي على التزامين: رأسٌ فوق جسمٍ أسود ثمّ الجسم (تسجيلُ أحمد ٣ أكتوبر: ~٠٫٤ث بينهما) — والجلسةُ تبدأ من جديدٍ مع كلِّ
 * تحديثٍ هوائيّ. ملفٌّ صغيرٌ يُقرأ عند تقييم هذا الملفّ (الرئيسيّةُ تستورده، فيسبق أيَّ ضغطة) ويُكتب بعد هدوء.
 * ⚖️ طولٌ قديم (سيرةٌ عُدّلت، خطٌّ كُبّر) يُرسم به مرّةً ثمّ يصحّحه القياسُ كما كان — التزامٌ زائدٌ لا خطأ.
 */
export const headMemo = new Map<string, { head: number; bar: number }>();
const HEAD_KEEP = 24;
/* 🆕 T629 — v2: المفتاحُ صار «الاسم@العرض» ونزولُ الصورة تغيّر، فالأطوالُ المحفوظةُ قبله لا تصلح (كانت تُرسم الألواحُ أوّلَ زيارةٍ أخفضَ ثمّ تقفز) */
const headFile = () => new File(Paths.document, "profile-head-v2.json");
void (async () => {
  try {
    const f = headFile();
    if (!f.exists) return;
    const saved = JSON.parse(await f.text()) as Record<string, { head?: unknown; bar?: unknown }>;
    for (const [k, v] of Object.entries(saved))
      if (typeof v?.head === "number" && typeof v?.bar === "number" && v.head > 0 && v.bar > 0 && !headMemo.has(k)) headMemo.set(k, { head: v.head, bar: v.bar });
  } catch {
    /* ملفٌّ تالف: يُقاس من جديد */
  }
})();
let headTimer: ReturnType<typeof setTimeout> | null = null;
export function rememberHead(username: string, head: number, bar: number) {
  const cur = headMemo.get(username);
  if (cur && cur.head === head && cur.bar === bar) return;
  /* الأحدثُ في الآخر: `Map` يحفظ ترتيبَ الإدراج، فالقصُّ يرمي الأقدم */
  headMemo.delete(username);
  headMemo.set(username, { head, bar });
  if (headTimer) clearTimeout(headTimer);
  headTimer = setTimeout(() => {
    headTimer = null;
    afterInteractions(() => {
      try {
        const f = headFile();
        if (!f.exists) f.create();
        f.write(JSON.stringify(Object.fromEntries([...headMemo].slice(-HEAD_KEEP))));
      } catch {
        /* الحفظُ ليس شرطاً */
      }
    });
  }, 3000);
}

/**
 * 🆕 D-1243 — **صورُ الشاشة الأولى تُحمَّل مع الحمولة**: الصورةُ الشخصيّة والغلافُ وملصقاتُ أوّل ثلاثة صفوفٍ من التبويب
 * الأوّل (ما يملأ عرضَ الشاشة منها). تسجيلُ أحمد ٣ أكتوبر: الشاشةُ تظهر ثمّ «تتحمّض» صورُها صفّاً بعد صفّ، والصورةُ
 * الشخصيّة دائرةٌ رماديّةٌ ~٠٫٣ث. الروابطُ هنا **هي روابطُ الشاشة حرفاً** (`posterFor` بعرض كثافة القارئ) — رابطٌ آخر
 * لا يصيب الكاش. ⚖️ ~١٢ صورةً في الخلفيّة لكلِّ جلسةٍ ولو لم يُفتح الملفّ؛ والفشلُ صامت.
 */
const PER_ROW = 4;
const ROWS = 3;
export function profileFirstImages(d: ProfilePayload): string[] {
  const out: string[] = [];
  if (!d.person.hide_name && d.person.avatar_url) out.push(d.person.avatar_url);
  if (d.person.cover_url) out.push(d.person.cover_url);
  if (d.locked) return out;
  /* التسخينُ يبني الروابطَ من العرض نفسِه الذي ترسمه الشاشة (D-1379: بنسبة الشاشة) */
  const w = posterWidthFor(d.viewer.density ?? "comfortable");
  const rows: { poster_path: string | null }[][] = [];
  /* 🆕 T892 — التبويبُ الأوّلُ من `tab_keys` (الأنواعُ منها)؛ خادمٌ أقدم ⇒ `tabs` */
  const first = (d.tab_keys ?? d.tabs)[0];
  if (first === "overview") {
    /* 🔴 D-1244 — **الصفوفُ المرسومةُ وحدَها تُعدّ** (كما في `Overview`: قسمٌ فارغٌ لا يُرسم). كان القسمُ الفارغ يأخذ
       خانةً من الثلاث، فخرج صفُّ الأنمي عند أحمد من التسخين وبقي آخرَ ما يظهر في كلِّ دخول. */
    for (const s of d.sections) {
      if (s === "shows" || s === "movies" || s === "anime") {
        if (d.overview[s].length) rows.push(d.overview[s]);
      } else if (s === "ratings") {
        if (d.overview.ratings.length) rows.push(d.overview.ratings);
      } else if (s === "activity") {
        /* 🆕 T892 — صفُّ «النشاط» ملصقاتُه روابطُ جاهزةٌ (`poster`) لا مساراتٌ — تُسخَّن كما ترسمها الشاشة */
        const act = d.overview.activity ?? [];
        if (act.length) for (const a of act.slice(0, PER_ROW)) if (a.poster) out.push(a.poster);
        if (act.length) rows.push([]);
      } else if (d.overview[s].length) rows.push([]); /* القوائمُ والفنّانون: صفٌّ يأخذ مكانَه في الشاشة بلا ملصقاتِ أعمال */
    }
  } else if (first === "series" || first === "movies" || first === "anime") {
    /* 🆕 T892 — تبويبُ النوع يبدأ بمفضّلته ثمّ آخر مشاهداته */
    const fav = first === "series" ? d.favorites.shows : first === "movies" ? d.favorites.movies : d.favorites.anime;
    if (fav.length) rows.push(fav);
    for (const a of (d.recent?.[first] ?? []).slice(0, PER_ROW)) if (a.poster) out.push(a.poster);
  } else if (first === "favorites") {
    const f = d.favorites;
    for (const k of f.order) {
      const r = k === "shows" ? f.shows : f.movies;
      if (r.length) rows.push(r);
    }
    if (f.anime.length) rows.push(f.anime);
  }
  for (const r of rows.slice(0, ROWS))
    for (const x of r.slice(0, PER_ROW)) {
      const u = posterFor(x.poster_path, w);
      if (u) out.push(u);
    }
  return out;
}
function warmImages(d: ProfilePayload) {
  const urls = profileFirstImages(d);
  if (urls.length) void Image.prefetch(urls, "memory-disk").catch(() => false);
}

/**
 * 🆕 D-1238 — **ملفُّ صاحب الحساب يُجلب قبل أن يضغط صورتَه**. أرقامُ جهاز أحمد (٧ أيّام حتى ٣ أكتوبر): `profile.open`
 * وسيطُه ١٠٩٤ms من الشبكة و٤٩٠ms من الكاش — والرئيسيّةُ تعرف الاسمَ منذ رسمت رأسَها، فالانتظارُ الأوّلُ كلُّه شبكةٌ
 * كان يمكن أن تسبق الإصبع.
 * 🔴 D-1243 — **فورَ وصول حمولة الرئيسيّة لا بعد ٢٫٥ث من هدوئها**: تسجيلُ أحمد ٣ أكتوبر يضغط صورتَه بعد ثانيةٍ من التشغيل،
 * فكان الجلبُ لم يبدأ والدخولُ الأوّل ٧٦٦–١٢٥٢ms من الشبكة. الطلبُ واحدٌ خفيف، ومن ضغط وهو في الطريق يكمل عليه
 * (`useQuery` بالمفتاح نفسِه يشارك الطلبَ الجاري) لا يبدأ من جديد.
 * 🔑 **يُعاد حين يغيب من الكاش لا مرّةً في الجلسة**: الكاشُ يُكنس بعد ٣٠ دقيقةً بلا مشاهد (`gcTime`)، والرئيسيّةُ تنادي
 * هذا مع كلِّ حمولةٍ جديدةٍ لها. وما في الكاش لا يُجلب ثانيةً هنا: الشاشةُ نفسُها تجدّد الشائخَ عند فتحها.
 * ⚖️ فشلُه صامت (`prefetchQuery` لا يرمي)، والشاشةُ تجلب بنفسها كما كانت.
 */
const imagesWarmed = new Set<string>();
/** 🆕 D-1325 — البابُ نفسُه لأيِّ ملفٍّ يُفتح: `openProfile` يناديه لحظةَ الضغط (والطلبُ يشاركه `useQuery` الشاشة) */
export function warmProfile(username: string | null | undefined): void {
  warmOwnProfile(username);
}
export function warmOwnProfile(username: string | null | undefined): void {
  if (!username) return;
  const key = profileKey(username);

  const have = queryClient.getQueryData<ProfilePayload>(key);
  const after = (d: ProfilePayload | undefined) => {
    if (!d || imagesWarmed.has(username)) return;
    imagesWarmed.add(username);
    warmImages(d);
  };
  if (have) return after(have);
  void queryClient.prefetchQuery({ queryKey: key, queryFn: () => fetchProfile(username, "warm"), staleTime: 60_000 }).then(() => after(queryClient.getQueryData<ProfilePayload>(key)));
}

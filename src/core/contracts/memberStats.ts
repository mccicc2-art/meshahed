/**
 * ====== عقدُ «إحصاءات العضو» في التطبيق — `GET /api/v1/profile/{username}/stats` (Phase 11-N · N4) ======
 *
 * 🔑 **الحمولةُ ما ترسمه صفحةُ `/u/{username}/stats` حرفاً** (`lib/memberStatsCore.ts`): بطاقةُ صاحبها (الملصقاتُ الثلاثة ·
 * الصورة · الاسم · المتابِعون · النبذة · وقتُ المشاهدة) · شريطُ الأرقام الأربعة · بطاقةُ الذوق بخاناتها الستّ (وقوائمُها الكاملة
 * وأعمالُ كلِّ صفّ) · وبابُ «أنت وهو» (D-829). **والتطبيقُ يرسم ولا يصوغ** — النسبُ والأسماءُ والترجمةُ محسوبةٌ هنا.
 * 🔒 **الحسابُ الخاصُّ والحظر**: الحارسُ في SQL (`can_view_profile` · `is_blocked`)؛ و`locked` للرسم وحدَه والمحتوى فارغ.
 * 🔒 **«أنت وهو» من البلس** (`PlusPreview`): لغير المشترك النسبةُ مفتوحةٌ والتفصيلُ مقفل — `match.plus` يقول أيّهما.
 */
import type { PersonLite } from "../people.ts";

/** 🆕 T646 — `year` و`rating` (تقييمُ صاحب المكتبة) اختياريّان: خادمٌ أقدم لا يرسلهما */
export type MemberTasteWork = { mediaType: "tv" | "movie"; tmdbId: number; title: string; poster: string | null; year?: number | null; rating?: number | null };
type Row = { works: MemberTasteWork[]; total: number };
/** 🆕 T646 — `n` الوزنُ رقماً (طولُ الشريط) · `face` صورةُ الشخص · `imgs` ملصقان من أعمال الصفّ (مسارات TMDB) */
export type MemberTasteEntry = { name: string; value: string; unit?: string; ltr?: boolean; n?: number; face?: string | null; imgs?: string[] };
export type MemberTasteList = { items: MemberTasteEntry[]; total: number };

/** بطاقةُ الذوق — شكلُ `TasteData` في الويب بحرفه (الملصقاتُ خلف كلِّ خانةٍ روابطُ جاهزة، وملصقاتُ الأعمال مساراتُ TMDB) */
export type MemberTaste = {
  themes: string[];
  genres: ({ name: string; pct: number } & Row)[];
  /** 🆕 T644 — `year` رقمُ العقد وحدَه لأعمدة السنوات (اختياريٌّ: خادمٌ أقدمُ لا يرسله فيُكتب `label`) */
  decades: ({ label: string; year?: number; pct: number } & Row)[];
  languages: ({ code: string; name: string; titles: number } & Row)[];
  countries: ({ name: string; titles: number } & Row)[];
  directors: ({ name: string; titles: number; face?: string | null } & Row)[];
  actors: ({ name: string; titles: number; face?: string | null } & Row)[];
  /** 🆕 T644 — ما بقي بعد الصفَّين المعروضَين (٪) — اختياريٌّ لخادمٍ أقدم */
  rest?: { genres: number; decades: number };
  all: Record<"genres" | "decades" | "languages" | "countries" | "directors" | "actors", MemberTasteList>;
  posters: Record<"genres" | "decades" | "languages" | "countries" | "directors" | "actors", string[]>;
};

export type MemberMatchRow = { name: string; mine: number; theirs: number };

export type MemberStatsPayload = {
  person: PersonLite & { bio: string | null; followers: number | null };
  locked: boolean;
  /** بلا متابعاتٍ ⇒ الصفحةُ تقول `analysisEmptyOther` */
  empty: boolean;
  totals: { minutes: number; episodes: number; movies: number; shows: number; reviews: number };
  /** ملصقاتُ البطاقة الثلاثة (مسارات TMDB — `trioPosterPaths`) */
  hero_posters: string[];
  taste: MemberTaste | null;
  /** «أنت وهو» — `null` لنفسي وللزائر ولمن لا تُقارَن مكتبتُه (`thin`) */
  match: {
    pct: number;
    shared: MemberMatchRow[];
    apart: MemberMatchRow[];
    picks: { media_type: "tv" | "movie"; tmdb_id: number; title: string; poster_path: string | null }[];
    plus: boolean;
  } | null;
};

/**
 * 🆕 D-1214 — **إحصائياتي أنا** (`GET /api/v1/me/stats?range=all|year|month`): **شكلُ إحصاءات العضو نفسُه** لأنّ الوجهَ واحد
 * (`AnalysisView` في الويب · `StatsScreen` في التطبيق — القاعدة ٣)، وتزيد عليه **المدى** (D-438/D-682: كلُّ العمر · السنة · الشهر)
 * واسمَه جاهزاً للبطاقة («كل الأوقات» · «2026» · «أكتوبر»). `match` دائماً `null`: لا مقارنةَ بيني وبيني.
 */
export type MyStatsRange = "all" | "year" | "month";
export type MyStatsPayload = MemberStatsPayload & { range: MyStatsRange; range_label: string };

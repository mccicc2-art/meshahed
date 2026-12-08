// التجميع — من سجلاتٍ متفرّقة إلى أعمالٍ بحلقاتها. **وحدةٌ نقيّةٌ يقرؤها الطرفان** (🆕 D-1369 · V-C · C6).
//
// كانت هذه المئةُ والعشرون سطراً داخل `ImportPanel` (الويب). الاستيرادُ الأصليُّ يحتاجها بحرفها،
// ونسخُها إلى التطبيق نسختان تنحرفان بصمت: قاعدةٌ تُصحَّح في واحدةٍ («مشاهدةٌ سابقةٌ تغلب قائمةَ
// المشاهدة لاحقاً») وتبقى خطأً في الأخرى — بلا خطأٍ يُرى، فقط مكتبةٌ مستوردةٌ تختلف بين الويب والتطبيق.

import { recordKey, type RawRecord } from "./importParse.ts";
import { earliestAt as earliest, IMPORT_CAPS, type ImportEpisode, type ImportList, type ImportReview, type ImportMovie, type ImportShow, type ResolveResult } from "./importer.ts";

export interface BuiltImport {
  shows: ImportShow[];
  movies: ImportMovie[];
  /** 🆕 IMDb («٤ أ») — قوائمُ صاحبها بأعمالها مرتّبة؛ `[]` لكلِّ مصدرٍ آخر */
  lists: ImportList[];
  /** 🆕 Bingers («٢ أ») — أعمالُ المفضّلة بترتيبها؛ `[]` لكلِّ مصدرٍ آخر */
  favorites: ImportList["items"];
  /** ما لم يُطابَق — بالاسم كما ورد في التصدير، مرّةً واحدةً لكلِّ اسم */
  unmatched: string[];
}

/** `resolved`: مفتاحُ `recordKey` → نتيجةُ المطابقة (ما وصل بمعرّف TMDB لا يمرّ من المطابقة أصلاً — D-154) */
export function buildImport(records: RawRecord[], resolved: Map<string, ResolveResult>): BuiltImport {
  const showMap = new Map<number, ImportShow>();
  const movieMap = new Map<number, ImportMovie>();
  const unmatched = new Set<string>();
  /** 🆕 IMDb — اسمُ القائمة ⇐ أعمالُها بمواضعها (تُرتَّب وتُطوى في الختام) */
  const listMap = new Map<string, (ImportList["items"][number] & { pos: number })[]>();
  /** 🆕 Bingers — المفضّلةُ قائمةٌ واحدةٌ بلا اسمٍ من المصدر (اسمُها اسمُ قائمة المفضّلة عند صاحبها) */
  const favs: (ImportList["items"][number] & { pos: number })[] = [];
  /** 🆕 MyAnimeList — تقييماتُ مواسم العمل الواحد (يُؤخذ متوسّطها)، وحالةُ أبعدِ مواسمه */
  const malScores = new Map<number, number[]>();
  const malFront = new Map<number, { pos: number; state: ImportShow["state"] | "active" }>();

  const addShow = (hit: NonNullable<ResolveResult>) => {
    let sh = showMap.get(hit.tmdbId);
    if (!sh) {
      sh = { tmdbId: hit.tmdbId, title: hit.title, posterPath: hit.posterPath, episodes: [] };
      showMap.set(hit.tmdbId, sh);
    }
    return sh;
  };

  for (const r of records) {
    /* المعرّف بيده — يُبنى مباشرةً. والعنوان من المصدر، والملصق
       يُترك فارغاً تملؤه `FollowMetaSync` عند أوّل زيارة (نفس قاعدة
       مستورد الخادم: مئاتُ طلبات TMDB داخل استيرادٍ واحد تُنهي المهلة) */
    if (r.kind === "tmdb-show") {
      const sh = showMap.get(r.tmdbId) ?? {
        tmdbId: r.tmdbId,
        title: r.title,
        posterPath: null,
        episodes: [],
      };
      sh.episodes.push(...r.episodes);
      if (r.rating != null) sh.rating = r.rating;
      if (r.state) sh.state = r.state;
      /* 🆕 T876 — الموسمُ الكاملُ مدىً بلا عدد (`count: null` = بقيّةُ الموسم كلُّه)، يُحسب على الخادم كأخيه في MyAnimeList */
      for (const se of r.seasons ?? []) (sh.spans ??= []).push({ season: se.season, offset: 0, count: null, at: se.at });
      if (r.review) sh.review = latestReview(sh.review, r.review);
      showMap.set(r.tmdbId, sh);
      continue;
    }

    /* 🆕 **عملُ قائمةٍ أو مفضّلة** (Bingers): بمعرّف TMDB يُبنى مباشرةً، وبـTVDB من المطابقة. والملصقُ يُستكمل على الخادم */
    if (r.kind === "list-item") {
      const hit = r.tmdbId
        ? { tmdbId: r.tmdbId, mediaType: r.mediaType, title: r.title, posterPath: null as string | null }
        : resolved.get(recordKey(r));
      if (!hit) {
        unmatched.add(r.title);
        continue;
      }
      const item = { tmdbId: hit.tmdbId, mediaType: hit.mediaType, title: hit.title || r.title, posterPath: hit.posterPath, pos: r.pos };
      if (r.list == null) favs.push(item);
      else listMap.set(r.list, [...(listMap.get(r.list) ?? []), item]);
      continue;
    }
    if (r.kind === "tmdb-movie") {
      const prev = movieMap.get(r.tmdbId);
      movieMap.set(r.tmdbId, {
        tmdbId: r.tmdbId,
        title: r.title,
        posterPath: null,
        /* «أنوي مشاهدته» لا يُختم مشاهَداً — ومشاهدةٌ سابقة تغلبه */
        watched: (prev?.watched ?? false) || !r.planned,
        at: prev?.at ?? r.at,
        rating: r.rating ?? prev?.rating,
      });
      continue;
    }

    /* 🆕 **صفُّ IMDb** — معناه في `role` (`imdb.ts` يشرح القرارات)، وأبكرُ تاريخٍ يُحفظ في كلِّ دمجٍ كما في الأفلام */
    /* 🆕 **صفُّ MyAnimeList** — الموسمُ والإزاحةُ من المطابقة (`span`)، والحلقاتُ نفسُها على الخادم (`spans`) */
    if (r.kind === "mal") {
      const hit = resolved.get(recordKey(r));
      if (!hit) {
        unmatched.add(r.name); // «٣ أ»: أوفا وخاصّاتٌ بلا موسمٍ عاديٍّ، وما ليس في الجدول
        continue;
      }
      if (hit.mediaType === "movie") {
        const prev = movieMap.get(hit.tmdbId);
        const watched = r.status === "completed";
        movieMap.set(hit.tmdbId, {
          tmdbId: hit.tmdbId,
          title: prev?.title || r.name,
          posterPath: hit.posterPath,
          watched: (prev?.watched ?? false) || watched,
          at: watched ? earliest(prev?.at, r.at) : prev?.at,
          rating: r.rating ?? prev?.rating,
        });
        continue;
      }
      if (!hit.span) continue;
      const sh = addShow({ ...hit, title: hit.title || r.name });
      /* «١ أ»: المكتملُ موسمُه كلُّه (بعدده المعلن إن عُرف — موسمُ TMDB قد يحمل جزأين من MAL بإزاحتين)، وغيرُه ما سجّله */
      const count = r.status === "completed" ? Math.max(r.watched, r.total) || null : r.watched;
      if (r.status !== "plan" && count !== 0) (sh.spans ??= []).push({ season: hit.span.season, offset: hit.span.offset, count, at: r.at });
      if (r.rating != null) malScores.set(hit.tmdbId, [...(malScores.get(hit.tmdbId) ?? []), r.rating]);
      /* حالةُ العمل حالةُ **أبعدِ** مواسمه: تَرَكَ الثالثَ بعد أن أكمل الأوّلين ⇐ متروك؛ أكمل الثالثَ بعد أن ترك الأوّل ⇐ لا */
      const pos = (hit.span.season ?? 0) * 100_000 + hit.span.offset;
      const state = r.status === "dropped" ? "dropped" : r.status === "onhold" ? "paused" : "active";
      const front = malFront.get(hit.tmdbId);
      if (!front || pos >= front.pos) malFront.set(hit.tmdbId, { pos, state });
      continue;
    }

    /* 🆕 T500 — **صفٌّ من تطبيقٍ لا نعرفه** (`importAuto.ts`، بعد مراجعة صاحبه):
       - فيلم ⇐ «شاهدته» يختمه مشاهَداً بتاريخه، وغيرُه («أنوي» · «أشاهده») يدخل المكتبةَ بلا مشاهدة — ومشاهدةٌ سابقةٌ تغلب.
       - حلقة (موسمٌ ورقمٌ من الصفّ، أو من المطابقة لمعرّف حلقةٍ في IMDb) ⇐ مشاهَدةٌ بتاريخها، إلا ما وُسم «أنوي».
       - مسلسلٌ بلا حلقة ⇐ حالُه: «شاهدته» كلُّه (`all` — يُحسب على الخادم كأخيه في IMDb)، «تركته» متروك، «أوقفته» موقوف،
         وما سواه يدخل المكتبةَ وحدَه. والتقييمُ حيث ورد. */
    if (r.kind === "auto") {
      const hit = r.tmdb
        ? { tmdbId: r.tmdb, mediaType: r.media, title: r.name, posterPath: null as string | null }
        : resolved.get(recordKey(r));
      if (!hit) {
        unmatched.add(r.name);
        continue;
      }
      if (hit.mediaType === "movie") {
        const prev = movieMap.get(hit.tmdbId);
        const watched = r.status === "watched";
        movieMap.set(hit.tmdbId, {
          tmdbId: hit.tmdbId,
          title: hit.title || r.name,
          posterPath: hit.posterPath,
          watched: (prev?.watched ?? false) || watched,
          at: watched ? earliest(prev?.at, r.at) : prev?.at,
          rating: r.rating ?? prev?.rating,
          review: latestReview(prev?.review, r.review ? { text: r.review, at: r.at } : undefined),
        });
        continue;
      }
      /* معرّفُ حلقةٍ في IMDb يعيد اسمَ الحلقة لا المسلسل — فالعنوانُ من الملفّ */
      const epHit = "season" in hit && hit.season != null && hit.episode != null ? { s: hit.season, e: hit.episode } : null;
      const sh = addShow({ ...hit, title: epHit ? r.name : hit.title || r.name });
      const ep = epHit ?? (r.s != null && r.e != null ? { s: r.s, e: r.e } : null);
      if (ep) {
        if (r.status !== "plan") sh.episodes.push({ ...ep, at: r.at });
      } else if (r.status === "watched") sh.all = { at: earliest(sh.all?.at, r.at) };
      else if (r.status === "dropped" || r.status === "paused") sh.state = r.status;
      if (r.rating != null) sh.rating = r.rating;
      /* 🆕 T507 — رأيُ صفِّ الحلقة رأيٌ في الحلقة لا في المسلسل — ورأيُ الحلقات ليس في هذا الاستيراد، فلا يُنسب للمسلسل */
      if (!ep && r.review) sh.review = latestReview(sh.review, { text: r.review, at: r.at });
      continue;
    }
    if (r.kind === "imdb") {
      const hit = resolved.get(recordKey(r));
      if (!hit) {
        unmatched.add(r.media === "episode" ? showOfEpisodeTitle(r.name) : r.name);
        continue;
      }
      if (r.role === "list") {
        if (hit.season != null) continue; // حلقةٌ لا تدخل قائمة
        const items = listMap.get(r.list ?? "IMDb") ?? [];
        items.push({ tmdbId: hit.tmdbId, mediaType: hit.mediaType, title: hit.title, posterPath: hit.posterPath, pos: r.pos ?? items.length + 1 });
        listMap.set(r.list ?? "IMDb", items);
      } else if (r.media === "movie") {
        const prev = movieMap.get(hit.tmdbId);
        const watched = r.role === "rated";
        movieMap.set(hit.tmdbId, {
          tmdbId: hit.tmdbId,
          title: hit.title,
          posterPath: hit.posterPath,
          /* «أشاهده لاحقاً» لا يدهس مشاهدةً — والتقييمُ يختمه مشاهَداً أينما ورد */
          watched: (prev?.watched ?? false) || watched,
          at: watched ? earliest(prev?.at, r.at) : prev?.at,
          rating: r.rating ?? prev?.rating,
        });
      } else if (r.media === "tv") {
        const sh = addShow(hit);
        if (r.role === "rated") {
          if (r.rating != null) sh.rating = r.rating;
          sh.all = { at: earliest(sh.all?.at, r.at) };
        }
      } else if (r.role === "rated" && hit.season != null && hit.episode != null) {
        /* حلقةٌ قيّمها: هي بتاريخها، وما قبلها يُعلَّم على الخادم (`upTo`) — والعنوانُ من الملف لا من الحلقة */
        const sh = addShow({ ...hit, title: showOfEpisodeTitle(r.name) });
        const ep: ImportEpisode = { s: hit.season, e: hit.episode, at: r.at };
        sh.episodes.push(ep);
        (sh.upTo ??= []).push({ ...ep });
      }
      continue;
    }

    /* المفتاح من `importParse` نفسه لا نسخةً منه: لو انحرف أحدهما عن
       الآخر لفشلت كل مطابقةٍ بصمتٍ تامّ — لا خطأ، فقط نتيجةٌ فارغة */
    const hit = resolved.get(recordKey(r));
    if (!hit) {
      const label =
        r.kind === "ep-name" || r.kind === "rating-show" || r.kind === "show-watchlist"
          ? r.show
          : r.kind === "movie-name" || r.kind === "movie-watchlist" || r.kind === "ep-tvdbshow"
            ? r.name
            : r.kind === "show-tvdb"
              ? (r.name ?? "")
              : "";
      if (label) unmatched.add(label);
      continue;
    }

    if (r.kind === "ep-name") {
      /* 🆕 T869 — حلقةُ نتفليكس طوبقت وحدها (`epMap`): رقمُها في TMDB، أو لا تُكتب حين لم تُعرف — رقمُ نتفليكس قد يكون حلقةً
         أخرى (مواسمُ مرقّمةٌ من جديد). ردٌّ بلا خريطة (خادمٌ أقدم، أو حلقةٌ فوق السقف) ⇐ رقمُ نتفليكس كما كان */
      const mapped = r.nfx && hit.epMap ? hit.epMap[`${r.s}:${r.e}`] : undefined;
      if (mapped === null) {
        unmatched.add(`${r.show} — ${r.nfx?.title || `S${r.s}E${r.e}`}`);
        continue;
      }
      addShow(hit).episodes.push(mapped ? { s: mapped[0], e: mapped[1], at: r.at } : { s: r.s, e: r.e, at: r.at });
    } else if (r.kind === "ep-tvdb") {
      // المطابقة أعادت المسلسل والموسم والحلقة معاً
      if (hit.season != null && hit.episode != null) {
        addShow(hit).episodes.push({ s: hit.season, e: hit.episode, at: r.at });
      }
    } else if (r.kind === "show-tvdb") {
      const sh = addShow(hit);
      if (r.rating != null) sh.rating = r.rating;
      if (r.state) sh.state = r.state;
    } else if (r.kind === "ep-tvdbshow") {
      addShow(hit).episodes.push({ s: r.s, e: r.e, at: r.at });
    } else if (r.kind === "rating-show") {
      addShow(hit).rating = r.rating;
    } else if (r.kind === "show-watchlist") {
      /* T769 — يُتابَع بلا حلقة: ما شوهد منه قبلُ يبقى (`keep`) */
      addShow(hit);
    } else if (r.kind === "movie-watchlist") {
      /* لا يدهس مشاهدةً سبقته: من شاهد الفيلم ثم بقي في قائمته،
         المشاهدة هي الحقيقة الأقوى */
      if (!movieMap.has(hit.tmdbId)) {
        movieMap.set(hit.tmdbId, {
          tmdbId: hit.tmdbId,
          title: hit.title,
          posterPath: hit.posterPath,
          watched: false,
        });
      }
    } else if (r.kind === "movie-name") {
      const prev = movieMap.get(hit.tmdbId);
      movieMap.set(hit.tmdbId, {
        tmdbId: hit.tmdbId,
        title: hit.title,
        posterPath: hit.posterPath,
        watched: true,
        /* أقدمُ تاريخٍ يُحفظ: اليوميات تحمل يوم المشاهدة الحقيقي،
           وملفُّ «watched» يحمل يوم التسجيل — والأوّل أصدق */
        at: prev?.at && r.at ? (prev.at < r.at ? prev.at : r.at) : (prev?.at ?? r.at),
        rating: r.rating ?? prev?.rating,
        review: latestReview(prev?.review, r.review ? { text: r.review, at: r.reviewAt } : undefined),
      });
    }
  }

  // حلقةٌ واحدة مهما تكرّرت في التصدير (إعادة مشاهدةٍ أو خطأ تصدير)
  for (const sh of showMap.values()) {
    const seen = new Set<string>();
    sh.episodes = sh.episodes.filter((ep) => {
      const k = `${ep.s}-${ep.e}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    /* 🆕 ومرساةُ «حتى هنا» واحدةٌ لكلِّ حلقة — بأبكر تاريخها (قيّمها في ملفّين) */
    if (sh.upTo) {
      const best = new Map<string, ImportEpisode>();
      for (const a of sh.upTo) {
        const k = `${a.s}-${a.e}`;
        const prev = best.get(k);
        best.set(k, prev ? { ...a, at: earliest(prev.at, a.at) } : a);
      }
      sh.upTo = [...best.values()];
    }
  }

  /* 🆕 MyAnimeList: تقييمُ المسلسل متوسّطُ تقييمات مواسمه هناك (مقياسُنا من عشرة واحد) — وحالتُه حالةُ أبعدِ مواسمه */
  for (const [id, scores] of malScores) {
    const sh = showMap.get(id);
    if (sh) sh.rating = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }
  for (const [id, f] of malFront) {
    const sh = showMap.get(id);
    if (sh && f.state !== "active") sh.state = f.state;
  }

  /* 🆕 القوائمُ بترتيب مصدرها، والعملُ مرّةً في قائمته — وسقفاها سقفا `upsertListWithItems` وحساب القوائم */
  const ordered = (items: (ImportList["items"][number] & { pos: number })[]): ImportList["items"] => {
    const seen = new Set<string>();
    return items
      .sort((a, b) => a.pos - b.pos)
      .filter((it) => {
        const k = `${it.mediaType}-${it.tmdbId}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, IMPORT_CAPS.listItems)
      .map(({ tmdbId, mediaType, title, posterPath }) => ({ tmdbId, mediaType, title, posterPath }));
  };
  const lists: ImportList[] = [...listMap].slice(0, IMPORT_CAPS.lists).map(([name, items]) => ({ name, items: ordered(items) }));

  return {
    shows: [...showMap.values()].slice(0, IMPORT_CAPS.shows),
    movies: [...movieMap.values()].slice(0, IMPORT_CAPS.movies),
    lists: lists.filter((l) => l.items.length),
    favorites: ordered(favs),
    unmatched: [...unmatched],
  };
}

/**
 * 🆕 T507 — **أحدثُ الرأيين** لعملٍ واحد: من شاهد فيلماً مرّتين في Letterboxd كتب رأيين، وآخرُهما ما انتهى إليه.
 * رأيٌ بلا تاريخٍ لا يغلب رأياً مؤرَّخاً — لا نعرف أهو الأحدث.
 */
export function latestReview(a: ImportReview | undefined, b: ImportReview | undefined): ImportReview | undefined {
  if (!a?.text) return b?.text ? b : undefined;
  if (!b?.text) return a;
  if (!a.at) return b;
  if (!b.at) return a;
  return b.at > a.at ? b : a;
}

/** «Breaking Bad: Pilot» ⇐ «Breaking Bad» — عنوانُ الحلقة في IMDb يحمل اسمَ مسلسلها قبل النقطتين */
export function showOfEpisodeTitle(name: string): string {
  const i = name.indexOf(": ");
  return (i > 0 ? name.slice(0, i) : name).trim();
}

/** دفعاتُ الكتابة — خمسةُ مسلسلاتٍ أو ستّون فيلماً أو قائمةٌ في الطلب (تحت سقوف `applyImportChunk`) */
export const IMPORT_CHUNK = { resolve: 40, shows: 5, movies: 60, lists: 1, favorites: 60 } as const;

import type { ToastTone } from "../ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, queryClient, write } from "../api";
import { haptic } from "../haptics";
import type { Dict } from "@/core/i18n";
import type {
  CommunityFeedRow,
  CommunityPostRow,
  CommunityPayload,
  CommunityPeopleAllPayload,
  CommunityRoom,
  FollowUserResult,
  LikeBody,
  ReplyBody,
  RoomPinBody,
  ThreadPayload,
} from "../contracts";

/**
 * ====== أفعالُ «المجتمع» الأصليّة — Phase 11-M · M2 ======
 *
 * 🔑 **الحالةُ في الكاش لا في البطاقة**: القلبُ والردودُ والدبّوسُ حقولٌ في حمولة `["community"]` تُعدَّل تفاؤليّاً
 * (`setQueryData`) — فالبطاقةُ ترسم ما في الكاش وحده، **ولا نسخةَ ثانيةً تتخلّف عنه** حين تُعاد البطاقةُ من القائمة
 * الافتراضيّة أو يُقرأ الكاشُ المحفوظ. والفشلُ يُرجع الحقلَ ويقول السببَ بالرسالة العابرة الواحدة (D-047).
 *
 * 🔑 **كأفعال الويب حرفاً**: القلبُ ينقلب فورَ اللمس ويُكتب (`LikeButton`)، وضغطةٌ ثانيةٌ في أثناء الكتابة تُتجاهَل
 * (`if (pending) return`) · الدبّوسُ يمتلئ ولا يعيد الترتيبَ تحت الإصبع (`RoomPinButton`، D-008) · المتابعةُ ترسم ما
 * أعاده الخادم («طلبتَ» للحساب الخاصّ، `FollowUserButton`) · الردُّ يُرسل ثمّ «أُرسل» ويزيد العدّاد (`NewsComment`).
 * **واللمسةُ الحسّيّة حيث ينادي الويبُ `tap`**: القلبُ والدبّوسُ والمتابعة (`pick`) ونجاحُ الردّ (`success`).
 */

/* 🆕 T503 — **النغمةُ تُعلَن** (أحمد ٢٢ نوفمبر: «التنبيه اللي يجي تم ارسال رسالتك يكون باللون الاحمر»، ثمّ «الوان التنبيهات تكون
   ثلاثة: اخضر · رمادي · احمر»): الإشعارُ بلا نغمةٍ خطأٌ أحمر (`Toast`، D-1323)، فكان «أُرسِل ردُّك» يُقرأ فشلاً. النجاحُ أخضرُ صراحةً */
type Say = (text: string, tone?: ToastTone) => void;

/** 🆕 D-1613 — صفُّ الخطّ أو فاصلُ «منشورات جديدة» بينه (`FreshMark` في الشاشة) — الفاصلُ لا يُعدّ مشاهدةً ولا قلبَ له */
export type FeedItem = CommunityFeedRow | { kind: "fresh"; key: string; count: number };
export type FollowState = FollowUserResult["state"];

export type CommunityActs = {
  signedIn: boolean;
  meId: string | null;
  admin: boolean;
  like: (row: CommunityPostRow) => void;
  reply: (row: CommunityPostRow, body: string) => Promise<boolean>;
  pin: (room: CommunityRoom) => void;
  /** 🆕 T751 — `asked`: طلبٌ معلّقٌ من الخادم (`requested_ids`) فيُرسم «طلبتَ المتابعة» من أوّل فتح لا بعد ضغطةٍ في الجلسة */
  followState: (userId: string, following: boolean, asked?: boolean) => FollowState;
  /** 🆕 T751 — يعيد وعدَه فيُظهر المستدعي «جارٍ» على زرّه (بطاقةُ العضو في بحث الآيباد) — ومن يتجاهله يبقى كما كان */
  follow: (userId: string, following: boolean, asked?: boolean) => Promise<void>;
};

const KEY = ["community"] as const;

function patchPayload(fn: (d: CommunityPayload) => CommunityPayload): void {
  queryClient.setQueryData<CommunityPayload>(KEY, (prev) => (prev ? fn(prev) : prev));
}

function patchRow(key: string, fn: (r: CommunityPostRow) => CommunityPostRow): void {
  /* 🆕 T457 — بطاقةُ التقييمات لا إعجابَ فيها ولا ردّ: لا تُرقَّع */
  const on = (r: CommunityFeedRow): CommunityFeedRow => (r.key === key && r.kind !== "ratings" ? fn(r) : r);
  /* D-1228 — الصفُّ قد يكون في شريحةٍ أخرى (`extra`) — يُرقَّع حيث كان */
  patchPayload((d) => ({ ...d, feed: { ...d.feed, rows: d.feed.rows.map(on), ...(d.feed.extra ? { extra: d.feed.extra.map(on) } : {}) } }));
}

/** القلبُ في الحقل الذي يرسمه ذيلُ هذا الصفّ — رأيُ العمل · رأيُ القائمة (D-370) · خبرُنا */
export function likeOf(row: CommunityPostRow): { likes: number; liked: boolean } {
  if (row.kind === "news" || row.kind === "talk") return { likes: row.likes, liked: row.liked_by_me };
  if (row.item.listId) return { likes: row.list_social?.likes ?? 0, liked: row.list_social?.liked_by_me ?? false };
  return { likes: row.item.likes, liked: row.item.likedByMe };
}

function setLike(row: CommunityPostRow, liked: boolean): CommunityPostRow {
  const d = liked ? 1 : -1;
  if (row.kind === "news" || row.kind === "talk") return { ...row, liked_by_me: liked, likes: Math.max(0, row.likes + d) };
  if (row.item.listId) {
    const s = row.list_social ?? { likes: 0, replies: 0, liked_by_me: false };
    return { ...row, list_social: { ...s, liked_by_me: liked, likes: Math.max(0, s.likes + d) } };
  }
  return { ...row, item: { ...row.item, likedByMe: liked, likes: Math.max(0, row.item.likes + d) } };
}

/**
 * 🆕 D-1612 — **القلبُ واحدٌ في الخطّ والخيط** (فيديو أحمد ٣١ أكتوبر: «حطيت للرد قلب من برا ادخل عليه و ما احصل فيه قلبه
 * و ابغا احط له يعطيني فشل»). الخيطُ يُجلب مع الضغطة ويبقى طازجاً ٣٠ث (`threadQuery`)، فإن سُخّن قبل القلب فتح بنسخةِ ما قبله:
 * القلبُ فارغ، وضغطتُه «أضف» على إعجابٍ قائمٍ — فيرفضه المفتاحُ الأساسيّ (والخادمُ صار يقبله، A-37). العلاجُ هنا:
 * **كلُّ قلبٍ يُكتب في كلِّ نسخةٍ محفوظةٍ للشيء نفسه** — الخطُّ (`["community"]`) والخيوطُ (`["thread", …]`: رأسُ المراجعة
 * أو الخبر، وسطرُها في غرفة العمل R56، ومنشورُ الغرفة بمعرّفه) — لحظةَ اللمس، ويُرجَع معه إن فشل.
 * 🔑 **يُضبط على حالةٍ لا يُعكس**: نسخةٌ هي على المطلوب أصلاً لا يُمسّ عدّادُها، فلا قلبَ يُعدّ مرّتين.
 */
export type LikeRef =
  | { t: "review"; user: string; tmdb: number; media: "tv" | "movie" }
  /* D-1623 — كان إعجابُ الخبر للعمل لا للبطاقة. 🆕 T686 (أحمد «١ب»، الهجرة ٢٩١) — **للخبر نفسِه بمفتاحه**: لكلّ بطاقةٍ قلبُها */
  | { t: "news"; key: string; tmdb: number; media: "tv" | "movie" }
  | { t: "post"; id: string }
  /* 🆕 T807 — مراجعةُ حلقة: قلبُها غيرُ قلب مراجعة العمل لصاحبها نفسِه (جدولُ الهجرة ٣٠٤) — فمفتاحُها بالحلقة */
  | { t: "ep"; user: string; tmdb: number; season: number; episode: number };

/** 🆕 T807 — صفُّ مراجعة حلقةٍ مكتوبة (له قلبٌ وردود) — الرقمُ المجرّدُ بلا نصٍّ ليس منها (عدّادُه غائب: `views == null`) */
export function isEpReview(row: CommunityFeedRow): boolean {
  return row.kind === "comment" && row.item.kind === "ep_rate" && row.views != null && row.item.epSeason != null && row.item.epEpisode != null;
}

export function likeRefOf(row: CommunityFeedRow): LikeRef | null {
  if (row.kind === "ratings") return null;
  if (row.kind === "talk") return { t: "post", id: row.item.id };
  if (row.kind === "news") return { t: "news", key: row.item.key, tmdb: row.item.tmdb_id, media: row.item.media_type };
  if (row.item.listId) return null;
  if (row.item.kind === "ep_rate") {
    return isEpReview(row) ? { t: "ep", user: row.item.person.id, tmdb: row.item.tmdb_id, season: row.item.epSeason as number, episode: row.item.epEpisode as number } : null;
  }
  return { t: "review", user: row.item.person.id, tmdb: row.item.tmdb_id, media: row.item.media_type };
}

function sameLike(row: CommunityFeedRow, ref: LikeRef): boolean {
  const r = likeRefOf(row);
  if (!r || r.t !== ref.t) return false;
  if (r.t === "post" && ref.t === "post") return r.id === ref.id;
  if (r.t === "news" && ref.t === "news") return r.key === ref.key;
  if (r.t === "ep" && ref.t === "ep") return r.user === ref.user && r.tmdb === ref.tmdb && r.season === ref.season && r.episode === ref.episode;
  return r.t === "review" && ref.t === "review" && r.user === ref.user && r.tmdb === ref.tmdb && r.media === ref.media;
}

/** الخطّ ⇐ قلبٌ ضُغط في خيط */
export function mirrorFeedLike(ref: LikeRef, liked: boolean): void {
  const fix = (rows: CommunityFeedRow[]) => {
    let hit = false;
    const next = rows.map((r) => {
      if (r.kind === "ratings" || !sameLike(r, ref) || likeOf(r).liked === liked) return r;
      hit = true;
      return setLike(r, liked);
    });
    return hit ? next : rows;
  };
  patchPayload((d) => {
    const rows = fix(d.feed.rows);
    const extra = d.feed.extra ? fix(d.feed.extra) : undefined;
    return rows === d.feed.rows && extra === d.feed.extra ? d : { ...d, feed: { ...d.feed, rows, ...(extra ? { extra } : {}) } };
  });
}

/** الخيوطُ المحفوظة ⇐ قلبٌ ضُغط في الخطّ أو في خيطٍ آخر */
export function mirrorThreadLike(ref: LikeRef, liked: boolean): void {
  const flip = <T extends { likes: number; liked_by_me: boolean }>(x: T): T => ({ ...x, liked_by_me: liked, likes: Math.max(0, x.likes + (liked ? 1 : -1)) });
  queryClient.setQueriesData<ThreadPayload>({ queryKey: ["thread"] }, (p) => {
    if (!p) return p;
    const work = (ref.t === "review" || ref.t === "news") && p.work.tmdb_id === ref.tmdb && p.work.media_type === ref.media;
    const h = p.head;
    /* 🆕 T807 — خيطُ مراجعة الحلقة رأسُه `review` ومعه حلقتُه: لا يطابقه إلّا قلبُ الحلقة نفسِها، ولا قلبُ مراجعة العمل */
    const epHit = h.kind === "review" && ref.t === "ep" && p.work.tmdb_id === ref.tmdb && h.author.id === ref.user && h.episode?.season === ref.season && h.episode?.episode === ref.episode;
    const headHit = epHit || (h.kind === "review" && !h.episode && work && ref.t === "review" && h.author.id === ref.user) || (h.kind === "post" && ref.t === "news" && h.key === ref.key);
    const head = headHit && (h.kind === "review" || h.kind === "post") && h.liked_by_me !== liked ? flip(h) : h;
    let hit = head !== h;
    const rows = p.rows.map((r) => {
      const mine = ref.t === "post" ? r.id === ref.id : ref.t === "review" && work && !(h.kind === "review" && h.episode) && r.review?.user_id === ref.user;
      if (!mine || r.liked_by_me === liked) return r;
      hit = true;
      return flip(r);
    });
    return hit ? { ...p, head, rows } : p;
  });
}

function likeBody(row: Exclude<CommunityPostRow, { kind: "talk" }>, on: boolean): LikeBody {
  if (row.kind === "news") return { target: "news", post_key: row.item.key, on };
  if (row.item.listId) return { target: "list_review", user_id: row.item.person.id, list_id: row.item.listId, on };
  /* 🆕 T807 — قلبُ مراجعة الحلقة في جدولها — كان سيُكتب على مراجعة العمل كلِّه (لذلك كان الذيلُ بلا قلبٍ قبلها، D-1503) */
  if (isEpReview(row)) return { target: "ep_review", user_id: row.item.person.id, tmdb_id: row.item.tmdb_id, season: row.item.epSeason as number, episode: row.item.epEpisode as number, on };
  return { target: "review", user_id: row.item.person.id, tmdb_id: row.item.tmdb_id, media_type: row.item.media_type, on };
}

/** رسالةُ الخطأ من مفتاحه في القاموس (`message_key`) — نهجُ المكتبة (`savePrefs`) */
export function errorText(t: Dict, e: unknown): string {
  const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
  const msg = (t as unknown as Record<string, unknown>)[key];
  return typeof msg === "string" ? msg : t.apiInternal;
}

export function useCommunityActs(d: CommunityPayload | null, t: Dict, say: Say): CommunityActs {
  const signedIn = !!d?.viewer.signed_in;
  const meId = d?.viewer.me_id ?? null;
  const admin = !!d?.viewer.admin;
  /* ما في الطريق إلى الخادم — ضغطةٌ ثانيةٌ عليه تُتجاهَل كـ`pending` في الويب */
  const busy = useRef(new Set<string>());
  /* «طلبتَ المتابعة» لا يصل في الحمولة (`following_ids` وحدَها، كالويب) — يُحفظ هنا لما طُلب في هذه الجلسة */
  const [requested, setRequested] = useState<ReadonlySet<string>>(() => new Set());
  const [followingNow, setFollowingNow] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const tRef = useRef(t);
  const sayRef = useRef(say);
  useEffect(() => {
    tRef.current = t;
    sayRef.current = say;
  }, [t, say]);

  const like = useCallback((row: CommunityPostRow) => {
    /* 🆕 T807 — تقييمُ حلقةٍ برقمٍ بلا نصّ لا قلبَ له، ولا يسقط إلى قلب مراجعة العمل (`likeBody`) — الذيلُ يخفي القلب، وهذا حارسُه الثاني */
    if (row.kind === "comment" && row.item.kind === "ep_rate" && !isEpReview(row)) return;
    const k = `like:${row.key}`;
    if (busy.current.has(k)) return;
    busy.current.add(k);
    haptic.pick();
    const was = likeOf(row).liked;
    patchRow(row.key, (r) => setLike(r, !was));
    /* D-1612 — والخيطُ المسخَّنُ لهذا الصفّ يرى القلبَ نفسَه؛ 🆕 D-1623 — وبطاقاتُ الخطّ الأخرى للشيء نفسه (رأيُه في يومٍ آخر · خبرٌ آخر للعمل) */
    const ref = likeRefOf(row);
    if (ref) {
      mirrorFeedLike(ref, !was);
      mirrorThreadLike(ref, !was);
    }
    /* 🆕 R58 — منشورُ النقاش يُعجَب بمعرّفه في الغرفة (`thread/like`) — بابُ الغرفة نفسُه */
    (row.kind === "talk"
      ? write<{ done: true }>("/api/v1/thread/like", { post_id: row.item.id, on: !was })
      : write<{ done: true }>("/api/v1/community/like", likeBody(row, !was)))
      .catch((e: unknown) => {
        patchRow(row.key, (r) => setLike(r, was));
        if (ref) {
          mirrorFeedLike(ref, was);
          mirrorThreadLike(ref, was);
        }
        sayRef.current(errorText(tRef.current, e));
      })
      .finally(() => busy.current.delete(k));
  }, []);

  const reply = useCallback(async (row: CommunityPostRow, body: string): Promise<boolean> => {
    const b: ReplyBody | null =
      /* 🆕 R58 — منشورُ النقاش يُردّ عليه في غرفته لا من الخطّ (البطاقةُ تفتحها) */
      row.kind === "talk"
        ? null
        : row.kind === "news"
        ? { target: "news", post_key: row.item.key, body }
        : row.item.listId
          ? null
          : isEpReview(row)
            ? { target: "ep_review", user_id: row.item.person.id, tmdb_id: row.item.tmdb_id, season: row.item.epSeason as number, episode: row.item.epEpisode as number, body }
            : row.item.kind === "ep_rate"
              ? null
              : { target: "review", user_id: row.item.person.id, tmdb_id: row.item.tmdb_id, media_type: row.item.media_type, body };
    if (!b) return false;
    try {
      await write<{ reply_id: string | null }>("/api/v1/community/reply", b);
      patchRow(row.key, (r) => ({ ...r, replies: r.replies + 1 }));
      haptic.success();
      sayRef.current(tRef.current.replySentToast, "success");
      return true;
    } catch (e) {
      sayRef.current(errorText(tRef.current, e));
      return false;
    }
  }, []);

  const pin = useCallback(
    (room: CommunityRoom) => {
      const k = `pin:${room.mediaType}-${room.tmdbId}`;
      if (busy.current.has(k)) return;
      busy.current.add(k);
      haptic.pick();
      /* الإدارةُ دبّوسُها للجميع (درجة ٢) ويحلّ محلَّ الشخصيّ (D-314)؛ وغيرُها درجةُ ١ */
      const level: 1 | 2 = admin ? 2 : 1;
      const was = room.pin;
      const on = was !== level;
      const next: CommunityRoom["pin"] = on ? level : 0;
      const setPin = (p: CommunityRoom["pin"]) =>
        patchPayload((x) => ({
          ...x,
          rooms: x.rooms.map((r) => (r.tmdbId === room.tmdbId && r.mediaType === room.mediaType ? { ...r, pin: p } : r)),
        }));
      setPin(next);
      const body: RoomPinBody = { tmdb_id: room.tmdbId, media_type: room.mediaType, on, ...(admin ? { global: true } : {}) };
      write<{ done: true }>("/api/v1/community/pin", body)
        .catch((e: unknown) => {
          setPin(was);
          sayRef.current(errorText(tRef.current, e));
        })
        .finally(() => busy.current.delete(k));
    },
    [admin],
  );

  const followState = useCallback(
    (userId: string, following: boolean, asked = false): FollowState => {
      const now = followingNow.get(userId);
      /* ما فعلتُه في الجلسة يغلب ما قاله الخادم (إلغاءُ طلبٍ قديمٍ يعيده «تابِع») */
      if (now !== undefined) return now ? "following" : requested.has(userId) ? "requested" : "none";
      return following ? "following" : requested.has(userId) || asked ? "requested" : "none";
    },
    [followingNow, requested],
  );

  const follow = useCallback(
    (userId: string, following: boolean, asked = false) => {
      const k = `follow:${userId}`;
      if (busy.current.has(k)) return Promise.resolve();
      busy.current.add(k);
      haptic.pick();
      const prev = followState(userId, following, asked);
      const on = prev === "none";
      const mark = (state: FollowState) => {
        setFollowingNow((m) => new Map(m).set(userId, state === "following"));
        setRequested((s) => {
          const n = new Set(s);
          if (state === "requested") n.add(userId);
          else n.delete(userId);
          return n;
        });
      };
      /* الإلغاءُ متفائلٌ؛ والمتابعةُ تنتظر الجوابَ لأنه قد يكون «طلبتَ» لا «تتابعه» (`FollowUserButton`) */
      if (!on) mark("none");
      return write<FollowUserResult>("/api/v1/community/follow", { user_id: userId, on })
        .then((r) => {
          mark(r.state);
          if (r.state === "requested") sayRef.current(tRef.current.followRequestSent, "success");
          /* `following_ids` في الحمولتين تتبع الخادم — فالمعاينةُ و«عرض الكل» يتّفقان بعد الرجوع */
          const put = (ids: string[]) => (r.state === "following" ? [...new Set([...ids, userId])] : ids.filter((x) => x !== userId));
          /* 🆕 T751 — والطلباتُ المعلّقةُ معها (`requested_ids`)، وقائمةُ من أتابع تُبطَل: بحثُ الآيباد والمجتمع نسختان من هذا الفعل،
             فما فعلتُه في إحداهما يراه الآخر لا بعد إعادة الجلب */
          const putAsked = (ids: string[] = []) => (r.state === "requested" ? [...new Set([...ids, userId])] : ids.filter((x) => x !== userId));
          patchPayload((x) => ({ ...x, following_ids: put(x.following_ids), requested_ids: putAsked(x.requested_ids) }));
          queryClient.setQueriesData<CommunityPeopleAllPayload>({ queryKey: ["community", "people"] }, (p) => (p ? { ...p, following_ids: put(p.following_ids), requested_ids: putAsked(p.requested_ids) } : p));
          void queryClient.invalidateQueries({ queryKey: ["me:follows"] });
        })
        .catch((e: unknown) => {
          mark(prev);
          sayRef.current(errorText(tRef.current, e));
        })
        .finally(() => busy.current.delete(k));
    },
    [followState],
  );

  return useMemo(
    () => ({ signedIn, meId, admin, like, reply, pin, followState, follow }),
    [signedIn, meId, admin, like, reply, pin, followState, follow],
  );
}

/**
 * ====== عدُّ المشاهدات — `PostViews` الويب ======
 * البطاقةُ تُعدّ مرّةً حين يظهر نصفُها (`itemVisiblePercentThreshold: 50` = `threshold: 0.5`)، والدفعةُ تُرسل بعد
 * سكونٍ ثانيةً ونصفاً وعند المغادرة. **صفُّ القائمة لا يُعدّ** (D-237 — لا خانةَ له)، **والزائرُ لا يكتب**.
 * **والعدُّ في عمر التطبيق لا الشاشة**: الخادمُ يعدّ الشخصَ مرّةً على أيّ حال، فإرسالُ ما أُرسل هدرٌ صافٍ.
 */
const counted = new Set<string>();

export function useViewCounter(enabled: boolean) {
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!pending.current.size) return;
    const keys = [...pending.current];
    pending.current.clear();
    /* لا انتظارَ ولا رسالة: عدّادٌ ضائعٌ لا يوقف القارئ */
    void write("/api/v1/community/views", { keys }).catch(() => {});
  }, []);
  useEffect(() => flush, [flush]);
  /* آخرُ ما ظهر — يُعدّ حين يصير اللوحُ هو المفتوح: الجارُ المسخَّن (K2) يُرسم خارج الشاشة أفقيّاً، والقائمةُ لا تعرف ذلك */
  const last = useRef<{ item: FeedItem }[]>([]);
  const enabledRef = useRef(enabled);
  const take = useCallback(() => {
    for (const v of last.current) {
      const row = v.item;
      if (row.kind === "fresh" || row.kind === "talk" || row.kind === "ratings" || row.views == null || (row.kind === "comment" && row.item.listId)) continue;
      if (counted.has(row.view_key)) continue;
      counted.add(row.view_key);
      pending.current.add(row.view_key);
    }
    if (pending.current.size) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 1500);
    }
  }, [flush]);
  useEffect(() => {
    enabledRef.current = enabled;
    if (enabled) take();
  }, [enabled, take]);
  /* ثابتُ المرجع لزاماً: `FlatList` يرفض تبديلَ `onViewableItemsChanged` بعد التركيب */
  const takeRef = useRef(take);
  useEffect(() => {
    takeRef.current = take;
  }, [take]);
  const [onViewableItemsChanged] = useState(() => ({ viewableItems }: { viewableItems: { item: FeedItem }[] }) => {
    last.current = viewableItems;
    if (enabledRef.current) takeRef.current();
  });
  /* 🆕 T620 — بطاقةٌ في رأس القائمة («الأبرز اليوم») خارجَ ما تعدّه `FlatList`: تُعدّ حين تُرسم، بالحارس نفسِه (`counted`) */
  const mark = useCallback(
    (row: FeedItem) => {
      last.current = [...last.current, { item: row }];
      if (enabledRef.current) take();
    },
    [take],
  );
  return { onViewableItemsChanged, viewabilityConfig: VIEWABILITY, mark };
}

const VIEWABILITY = { itemVisiblePercentThreshold: 50 } as const;

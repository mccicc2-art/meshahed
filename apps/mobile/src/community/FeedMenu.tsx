import React, { useRef, useState } from "react";
import { View } from "react-native";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import type { IconName } from "../icons";
import { Sheet } from "../library/Sheet";
import { DropMenu, type Anchor, type DropRow } from "../library/HoldMenu";
import { shortPath } from "@/core/shareLink";
import { CONFIG } from "../config";
import { LinkSharePreview } from "../share/LinkSharePreview";
import { write } from "../api";
import { displayNameOf, profileHref } from "@/core/people";
import type { CommunityPostRow, TrackResult, UnrateBody } from "../contracts";
import type { CardDoors } from "./CommunityCards";
import { ReviewShareSheet, episodeReviewPath, ratingOnlyPath, shareReviewImage } from "./ReviewShareSheet";

/**
 * ====== 🆕 D-1448 — ورقةُ ⋯ في بطاقة «المجتمع» ======
 *
 * أحمد ١٧ أكتوبر: «ثلاث نقاط في زاوية الصفّ الأوّل». الصفوفُ بوصفة «المزيد» في صفحة العمل (`TitleScreen`، D-1020) — رمزٌ
 * وكلمة — لا ورقةَ جديدة: صفحةُ العمل (أو القائمة) · صفحةُ صاحبه · المشاركة، **ولرأيك وحدَك** «حذف تقييمي»
 * بتأكيدٍ في الورقة نفسِها (الحذفُ لا يُتراجع عنه بضغطة) — المسارُ نفسُه في صفحة العمل (`track/unrate`).
 * 🆕 D-1595 — **«إبلاغ» على رأي غيرك** (مهمّةُ Asana «زر إبلاغ في قائمة بطاقة المنشور»): المسارُ صار موجوداً —
 * `POST /api/v1/thread/report` بـ`what: "review"`، وهو نفسُه زرُّ «إبلاغ» في صفحة الرأي (`ThreadScreen`). للرأي المكتوب
 * وحدَه: القائمةُ وتقييمُ الحلقة لا هدفَ بلاغٍ لهما في الخادم، ورأيُك لا تُبلغ عنه، والزائرُ لا يُبلغ (`requireUser`).
 * الحدُّ والتكرارُ في الخادم (عشرةٌ في الدقيقة · `ignoreDuplicates`)، فالبلاغُ الثاني على الرأي نفسِه لا يضرّ.
 */
/** `keep`: الضغطةُ لا تغلق اللوح — تفتح خطوةً ثانيةً فيه (🆕 T530: اختيارُ صورة المشاركة) */
/** 🆕 T626 — `present`: الفعلُ يفتح ورقةَ النظام، فيُنتظر قبل إغلاق اللوح (آيفون لا يعرض ورقةً واللوحُ يختفي في اللحظة نفسها) */
type Item = { icon: IconName; label: string; run: () => void | Promise<void>; danger?: boolean; keep?: boolean; present?: boolean };

export function FeedMenu({
  row,
  anchor,
  meId,
  doors,
  onShare,
  onClose,
  onDeleted,
  onReported,
  onError,
}: {
  /* 🆕 R58 — صفُّ النقاش بلا ⋯ (بابُه غرفتُه) */
  row: Exclude<CommunityPostRow, { kind: "talk" }>;
  /** 🆕 D-1626 — مكانُ ⋯ على الشاشة */
  anchor: Anchor;
  meId: string | null;
  doors: CardDoors;
  onShare: (path: string, title: string) => void | Promise<void>;
  onClose: () => void;
  onDeleted: () => void;
  /** 🆕 D-1595 — وصل البلاغ */
  onReported: () => void;
  onError: (e: unknown) => void;
}) {
  const { t, locale } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  /* 🆕 T626 — ضغطتان سريعتان على «مشاركة» لا تفتحان ورقتين: اللوحُ يبقى حتى تُغلق ورقةُ النظام */
  const presenting = useRef(false);
  /* 🆕 T530 — مشاركةُ رابط مراجعةٍ فيها نصٌّ تسأل أوّلاً: «المراجعة كاملة» أم «التقييم فقط» (والنسخُ حُذف في T792) */
  const [pick, setPick] = useState(false);
  /* 🆕 T976 — ما لا ورقةَ خطوتين له (خبر · قائمة · رأيٌ بلا صورة) يفتح معاينةَ بطاقة رابطه أوّلاً (أحمد ١٢ ديسمبر) */
  const [linkPrev, setLinkPrev] = useState(false);
  let og = `/api/og/${row.item.media_type}/${row.item.tmdb_id}`;
  const it = row.item;
  const titlePath = `/${it.media_type === "tv" ? "show" : "movie"}/${it.tmdb_id}`;
  const items: Item[] = [];
  let link = titlePath;
  let shareTitle = it.title ?? "";
  let mine = false;
  let reportable = false;
  /* 🆕 T647 — اسمُ صاحب الرأي يجعل رابطَ مراجعته `/s/ahmed/t4607` بدل معرّفه الطويل */
  let author: string | null = null;

  if (row.kind === "news") {
    link = `/post/${encodeURIComponent(row.item.key)}`;
    items.push({ icon: "film", label: t.postMenuOpenTitle(row.item.title), run: () => doors.onTitle(row.item.media_type, row.item.tmdb_id) });
  } else {
    const a = row.item;
    const name = displayNameOf(a.person, t.anonymousUser);
    const who = profileHref(a.person);
    if (a.listId) {
      link = `/list/${a.listId}`;
      og = `/api/og/list/${encodeURIComponent(a.listId)}`;
      items.push({ icon: "list", label: t.postMenuOpenTitle(a.title ?? ""), run: () => doors.onList(a.listId as string) });
    } else {
      /* 🆕 T917 — رأيُ الحلقة رابطُه رابطُ الحلقة (`?s=&e=`) لا رأيُ العمل */
      link =
        a.kind === "ep_rate" && a.media_type === "tv" && a.epSeason != null && a.epEpisode != null
          ? episodeReviewPath(a.tmdb_id, a.person.id, a.epSeason, a.epEpisode)
          : `/review/${a.media_type}/${a.tmdb_id}/${a.person.id}`;
      author = a.person.username ?? null;
      items.push({ icon: a.media_type === "tv" ? "tv" : "film", label: t.postMenuOpenTitle(a.title ?? ""), run: () => doors.onTitle(a.media_type, a.tmdb_id) });
      mine = !!meId && a.person.id === meId;
      reportable = !!meId && !mine && a.kind !== "ep_rate";
    }
    if (who && !mine) items.push({ icon: "people", label: t.viewProfileOf(name), run: () => doors.onWeb(who) });
    shareTitle = a.title ?? "";
  }
  /* 🆕 T647 — ما يخرج من التطبيق قصيرٌ (`core/shareLink`) فتمرّ بطاقتُه من جدار البوتات؛ و`link` الأصليُّ باقٍ لصورة القصّة (`…/card`) */
  const out = (path: string) => shortPath(path, { author, lang: locale });
  /* 🆕 T917 (أحمد ١١ ديسمبر «س٤٠ أ») — **كلُّ رأيٍ له درجةٌ** (حلقةً أو عملاً، لي أو لغيري) يفتح الورقةَ بخطوتيها: «مشاركة رابط» أم
     «تصدير صورة»، ثمّ «كاملة» أم «التقييم فقط» حيث يُغيّر ذلك شيئاً (نصٌّ بلا حرق). وما سواه (قائمةٌ، خبر) يُشارَك رابطُه مباشرة.
     كان رأيُ حلقتي صورةً مباشرةً بلا سؤال (T887)، ورأيُ حلقة غيري رابطَ العمل — صار الاثنان كأخيهما */
  /* مراجعةُ الوكيل (T917، البند ١) — رأيُ حلقةٍ لغيري بلا نصٍّ (صورٌ فقط) لا يرسمه البابُ العامّ (`episode_review_of` يطلب نصّاً):
     يُشارَك رابطُه مباشرةً بلا «تصدير صورة» لا ينجح */
  const sheet =
    row.kind === "comment" &&
    !row.item.listId &&
    row.item.rating != null &&
    !(row.item.kind === "ep_rate" && !mine && !row.item.review?.trim());
  const asks = sheet && !!row.item.review?.trim() && !row.item.hasSpoiler;
  /* صاحبُ الرأي يصدّر حلقتَه من بابه (يعمل لملفّه الخاصّ)؛ ورأيُ غيري من صورته العامّة */
  const own =
    row.kind === "comment" && row.item.kind === "ep_rate" && mine && row.item.epSeason != null && row.item.epEpisode != null
      ? { id: row.item.tmdb_id, season: row.item.epSeason, episode: row.item.epEpisode }
      : null;
  /* 🆕 T792 — لا «نسخ الرابط» (أحمد ٦ ديسمبر «٢ب»: «مشاركة الرابط تكفي، فيها نسخ») — ورقةُ النظام فيها «نسخ» أصلاً */
  items.push({
    icon: "share",
    label: t.shareLinkLabel,
    keep: true,
    present: false,
    run: () => (sheet ? setPick(true) : setLinkPrev(true)),
  });

  const remove = async () => {
    if (row.kind !== "comment") return;
    setBusy(true);
    try {
      await write<TrackResult>("/api/v1/track/unrate", { tmdbId: row.item.tmdb_id, mediaType: row.item.media_type } satisfies UnrateBody);
      onDeleted();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const report = () => {
    if (row.kind !== "comment") return;
    const a = row.item;
    write("/api/v1/thread/report", { target: { kind: "review", user_id: a.person.id, tmdb_id: a.tmdb_id, media_type: a.media_type }, what: "review" })
      .then(onReported)
      .catch(onError);
  };

  if (pick) {
    return (
      <ReviewShareSheet
        onClose={onClose}
        choose={asks}
        /* 🆕 T976 — شاشةُ المعاينة بالمقاسات الأربعة */
        source={{ path: link, title: shareTitle, own }}
        onImage={(ratingOnly) =>
          shareReviewImage(link, ratingOnly, shareTitle, own)
            .then(onClose)
            .catch(onError)
        }
        onLink={(ratingOnly) => {
          const path = ratingOnly ? ratingOnlyPath(link) : link;
          /* المعاينةُ تبقى بعد الرابط، وخطؤه يُكتب فيها (سلوكُ صفحة العمل) */
          return onShare(out(path), shareTitle);
        }}
      />
    );
  }

  if (confirm) {
    return (
      <Sheet title={t.deleteRating} onClose={onClose} placement="center">
        <Text size={13} muted style={{ lineHeight: 20, marginBottom: 16 }}>{t.postDeleteConfirm}</Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label={t.cancelLabel} variant="ghost" onPress={onClose} />
          <View style={{ flex: 1 }}>
            <Button label={t.deleteRating} variant="danger" busy={busy} onPress={() => void remove()} />
          </View>
        </View>
      </Sheet>
    );
  }

  /* 🆕 D-1626 — اللوحُ المنسدلُ من النقاط نفسِها (`DropMenu`)، لا الورقةُ السفليّة؛ الصفوفُ والترتيبُ كما كانت.
     تأكيدُ الحذف يبقى في الوسط أعلاه («٢أ») */
  const rows: DropRow[] = items.map((x) => ({
    key: x.label,
    icon: x.icon,
    label: x.label,
    onPress: () => {
      if (x.present) {
        if (presenting.current) return;
        presenting.current = true;
        void Promise.resolve(x.run()).finally(onClose);
        return;
      }
      if (!x.keep) onClose();
      void x.run();
    },
  }));
  if (reportable)
    /* الرمزُ والكلمةُ نفسُهما في صفحة الرأي (`ThreadScreen`) — بلاغٌ واحدٌ بشكلٍ واحد */
    rows.push({ key: "report", icon: "shield", label: t.reportLabel, divider: true, onPress: () => (onClose(), report()) });
  if (mine) rows.push({ key: "delete", icon: "trash", label: t.deleteRating, tone: "danger", tint: true, divider: true, onPress: () => setConfirm(true) });
  if (linkPrev) return <LinkSharePreview name={shareTitle} url={`${CONFIG.apiBase}${out(link)}`} og={og} onClose={onClose} />;
  return <DropMenu anchor={anchor} rows={rows} onClose={onClose} />;
}

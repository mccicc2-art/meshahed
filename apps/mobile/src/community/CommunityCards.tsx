import { plainReview } from "@/core/reviewMarkup";
import { ReviewText } from "../title/ReviewText";
import React, { memo, useRef, useState } from "react";
import { useTabletUI } from "../layout";
import { talkActivity } from "@/core/talkSort";
import { I18nManager, Pressable, StyleSheet, View, type ViewInstance } from "react-native";
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from "react-native-svg";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api, write } from "../api";
import { haptic } from "../haptics";
import type { FollowBody } from "../contracts";
import { useApp } from "../state";
import { Button, Text, contentIsRtl } from "../ui";
import { Icon, STAR } from "../icons";
import { radius } from "../theme";
import { posterFor } from "../poster";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { StatusThread } from "../library/PosterCard";
import { measureAnchor, type Anchor } from "../library/HoldMenu";
import { backdropUrl } from "@/core/media";
import { num } from "@/core/i18n";
import { formatDateShort, timeAgo, timeAgoShort } from "@/core/when";
import { displayNameOf, profileHref } from "@/core/people";
import { curatedName } from "@/core/universes";
import { LOOPZ_PERSON, LOOPZ_USERNAME } from "@/core/loopz";
import { LoopzNewsCard, NewsTypeWord } from "../member/LoopzNewsCard";
import { isEpReview, likeOf, type CommunityActs, type FollowState } from "./communityActs";
import type { CommunityFeedRow, CommunityPostRow, CommunityRatingsRow, CommunityLeaderRow, CommunityRoom, CommunityTopReview } from "../contracts";
import { avatarSource } from "../avatarSource";
import { ReviewImageCarousel } from "../reviewImages/ReviewImages";
import { tabSwipeBlocksPress } from "../TabSlide";

/**
 * ====== بطاقاتُ «المجتمع» الأصليّة — Phase 11-M · M1 (قراءةٌ وحدَها) ======
 *
 * 🔑 **الخياراتُ والوجهاتُ وجهاتُ الويب، والمقاساتُ للتطبيق** (قاعدةُ أحمد، ٢٢ و٢٤ سبتمبر): صفُّ «مجتمعي» هو
 * `CommentRow`/`NewsRow` في `ActivityFeed` — وجهٌ واسمٌ وشاراتٌ وعمرٌ مختصر · العملُ و★ صاحبِ الرأي · الكلامُ تحت الوجه
 * (والمحجوبُ خلف «فيها حرق» حتى يُضغط، D-315) · الذيلُ إعجابٌ وردودٌ ومشاهدات · الملصقُ في النهاية بخيط حالتك (D-850).
 * **الحمولةُ تصل جاهزة** (D-1172): الترجمةُ والسطرُ والأرقامُ من الخادم، وهنا الرسمُ وحدُه.
 *
 * ⚖️ **الأفعالُ في M1 أبواب** (خطّة §٣): العملُ ⇐ صفحتُه الأصليّة · القائمةُ ⇐ صفحتُها الأصليّة · الشخصُ والرأيُ
 * والنشرةُ والغرفة ⇐ بابٌ ويبيٌّ يعود رجوعُه إلى هنا.
 *
 * 🆕 **M2 — الذيلُ يفعل** (`RowComment`/`NewsComment` + `LikeButton` + `StatChip` + `ShareTitleButton`): قلبٌ يكتب ·
 * «تعليق» يفتح صندوقَ الردّ (وفي صفّ القائمة بابُ صفحتها — لا ردَّ على قائمةٍ في الخطّ، D-370) · المشاهداتُ تُقرأ ·
 * المشاركةُ بورقة النظام. **ودبّوسُ الغرفة** (`RoomPinButton`) **وزاويةُ المتابعة** في «عرض الكل» (`FollowUserButton
 * variant="corner"`). **والحالةُ في الكاش** (`communityActs`) — البطاقةُ ترسمها ولا تحملها.
 */

/**
 * 🆕 D-1353 — **«المزيد / أقل» تحت النصّ الطويل** (أحمد بلقطتين ١١ أكتوبر، الويبُ والتطبيق: «الويب يظهر التعليق كامل،
 * التطبيق لا — ابغى تضيف مزيد والشخص يضغط عليها لإظهار النصّ كامل»، ثمّ اعتمد صورتَي قبل/بعد). النصُّ كان يُقصّ عند
 * أربعة أسطرٍ بلا بابٍ لباقيه إلّا فتحُ الخيط. الضغطُ على النصّ نفسِه يفتح الخيطَ كما كان؛ الكلمةُ وحدَها تبسط وتطوي.
 *
 * 🔑 **الكلمةُ تظهر فقط حين يُقصّ شيءٌ فعلاً**: نسخةٌ غيرُ مرئيّةٍ من النصّ تُقاس مرّةً بلا قصّ (عددُ أسطرها) ثمّ تُنزع —
 * `onTextLayout` على النصّ المقصوص لا يقول كم كان سيبلغ. **وجهتُها جهةُ النصّ** لا جهةُ الواجهة: مراجعةٌ عربيّةٌ في
 * واجهةٍ إنجليزيّةٍ كلمتُها تحت بداية سطورها (اليمين)، كما في الصورة المعتمدة.
 */
/* 🆕 T625 (أحمد ٢٨ نوفمبر: «المزيد وأقلّ لا تصير إلّا إذا تجاوز ١٢ سطر وتكون الكلمة بالأصفر») — كان ٤: النصُّ يظهر كاملاً إلى ١٢
   سطراً، وما زاد يُقصّ عند ١٢ وتحته «المزيد» (١أ) */
const CLAMP_LINES = 12;

/** 🆕 D-1448 — جهةُ الكلام من أوّل حرفٍ قويّ: عربيٌّ/عبريٌّ ⇒ يمين، لاتينيٌّ ⇒ يسار، ولا حرف ⇒ جهةُ الواجهة («بوست جديد» يقرؤها) */
export function textIsRtl(text: string): boolean {
  /* T-RTL — نسخةٌ واحدةٌ للقاعدة (`contentIsRtl` في `ui`) لا ثانيةٌ بقواعدَ أخرى: غالبُ الكلمات لا أوّلُ حرف */
  return contentIsRtl(text) ?? I18nManager.isRTL;
}

/** 🆕 T602 (q22 «أ») — `big`: نصُّ الرأي أكبرُ بتباعدٍ أوسع (الكلامُ هو البطل)؛ منشوراتُ النقاش تبقى ١٤.
 *  🆕 T625 (أحمد: «خطّ المراجعات في النشاط صغّره درجة») — ١٧/٢٧ ⇐ ١٦/٢٥ */
function ClampedText({ text, onPress, big = false, markup = false }: { text: string; onPress: () => void; big?: boolean; markup?: boolean }) {
  /* ↪️ T778 — كان ×١٫١٦ بالطول على الآيباد وحده (T753)؛ صار سلّمُ الآيباد في `Text` يكبّر النصَّ في الاتّجاهين (١٤⇐١٨ · ١٦⇐١٩)
     فيساوي غرفةَ النقاش (قاعدةُ R54: «حجمٌ واحد» في الغرفة والخطّ) — والضربُ هنا كان سيكبّره مرّتين */
  const size = big ? 16 : 14;
  const lh = big ? 25 : 21;
  const { t, tokens } = useApp();
  const [long, setLong] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const rtl = textIsRtl(text);
  return (
    <View style={{ marginTop: 8 }}>
      <Pressable onPress={onPress}>
        {/* 🆕 T924 — المراجعةُ بتنسيقها (`ReviewText`): العريضُ والحرقُ الجزئيُّ وغيرُهما — وكلامُ النقاش نصٌّ كما كان */}
        {markup ? (
          <ReviewText text={text} size={size} lineHeight={lh} numberOfLines={open ? undefined : CLAMP_LINES} from="community" />
        ) : (
          <Text size={size} content numberOfLines={open ? undefined : CLAMP_LINES} style={{ lineHeight: lh }}>{text}</Text>
        )}
      </Pressable>
      {long === null ? (
        <Text size={size} content pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onTextLayout={(e) => setLong(e.nativeEvent.lines.length > CLAMP_LINES)} style={{ lineHeight: lh, position: "absolute", left: 0, right: 0, top: 0, opacity: 0 }}>{markup ? plainReview(text, { mark: "▒▒▒▒▒▒▒▒▒▒▒▒" }) : text}</Text>
      ) : null}
      {long ? (
        <Pressable onPress={() => setOpen((v) => !v)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: rtl === I18nManager.isRTL ? "flex-start" : "flex-end", marginTop: 4 }}>
          <Text size={13} weight="700" color={tokens.accent}>{open ? t.showLess : t.showMore}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const POSTER_W = 72;
const AVATAR = 40;

export type CardDoors = {
  onTitle: (kind: "tv" | "movie", id: number) => void;
  onList: (id: string) => void;
  /** بابٌ ويبيّ (ملفٌّ · رأيٌ · نشرةٌ · غرفة) */
  onWeb: (path: string) => void;
};

export function Avatar({ uri, size = AVATAR }: { uri: string | null; size?: number }) {
  const { tokens } = useApp();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
      {uri ? <Image source={avatarSource(uri)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={size * 0.45} color={tokens.muted} />}
    </View>
  );
}

/** أفعالُ البطاقة — حالتُها في الكاش (`useCommunityActs`)، والتعليقُ والمشاركةُ ورقتان يملكهما المستدعي */
export type CardActs = Pick<CommunityActs, "like" | "signedIn" | "meId"> & {
  comment: (row: CommunityPostRow) => void;
  share: (path: string, title: string) => void;
  /** 🆕 T887 — مراجعةُ حلقةٍ لي تُشارَك صورةً (كصفحة الحلقة) لا رابطاً */
  shareEpCard: (row: CommunityPostRow) => void;
  /** 🆕 D-1448 — ⋯ بجوار العمر: القائمةُ يملكها المستدعي (`FeedMenu`) · D-1626: ومعها مكانُ النقاط */
  menu: (row: CommunityPostRow, anchor: Anchor) => void;
};

/**
 * 🆕 M2 — **الذيلُ** (`RowComment` + `LikeButton` + `StatChip` + `ShareTitleButton`) موزَّعاً بعرض العمود (`justify-between`):
 * - **القلبُ** رمزٌ وكلمةٌ ورقم (D-294 المنقوض: «رجّعها»)، والصفرُ لا يُرسم (D-219)، ولونُ التمييز حين أعجبك (`actionTailItem`).
 *   **الزائرُ رقمٌ بلا زرّ** (`readOnly`، D-221) — ورأيُك أنت تُعجب به منذ T610 (الهجرة ٢٧٧).
 * - **«تعليق»** رمزٌ وكلمةٌ ورقمُ الردود — وفي صفّ القائمة بابُ صفحتها (الخيطُ يسكن تبويبَ تقييماتها، D-333).
 * - **المشاهداتُ** رقمٌ يُقرأ (`StatChip`: باهتٌ على الصفر) · **المشاركةُ** رمزٌ عارٍ — ولا مشاهداتَ ولا مشاركةَ لصفِّ قائمة (D-370).
 * ⚠️ **٤٤ تُلمس** وإن رُسم الرمزُ ١٦ (`hitSlop` + حشوة، D-033).
 * 🆕 D-1484 · D-1485 (ينقض D-294 «رجّعها») — **الرمزُ والرقمُ بلا كلمة** (أحمد ٢٠ أكتوبر: «احذف كلمة تعليق وإعجاب، الأيقونات تكفي»):
 *   الكلمتان كانتا أعرضَ ما في الذيل وأوّلَ ما يُقصّ تحت خطٍّ كبير، والمشاهداتُ جنبهما رمزٌ ورقمٌ أصلاً. الكلمةُ باقيةٌ
 *   لقارئ الشاشة (`accessibilityLabel`) — العينُ ترى الرمز، والأذنُ تسمع الاسم.
 */
function Tail({ row, acts, onList, share }: { row: CommunityPostRow; acts: CardActs; onList?: () => void; share?: { path: string; title: string } }) {
  const { t, tokens, locale } = useApp();
  /* 🆕 T887 — مراجعةُ حلقةٍ لي: زرُّ المشاركة يعطي صورتَها كقائمة ⋯ وصفحة الحلقة (الخادمُ يرسم رأيي وحدي) */
  const epCard =
    row.kind === "comment" && row.item.kind === "ep_rate" && !!acts.meId && row.item.person.id === acts.meId && row.item.rating != null && row.item.epSeason != null && row.item.epEpisode != null;
  const doShare = () => (epCard ? acts.shareEpCard(row) : share ? acts.share(share.path, share.title) : undefined);
  /* 🆕 D-1503 — **صفُّ تقييم الحلقة: مشاركةٌ وحدَها** — لا قلبَ ولا ردَّ لتقييم الحلقة في القاعدة بعد.
     ↪️ T807 (أحمد «قلب رد و مشاهده و نشر عشان الكل يكون نفس التناسق» · «٣ أ») — **المراجعةُ المكتوبةُ لها الذيلُ كاملاً** (الهجرة ٣٠٤
     وقلبُها في جدولها — `likeBody`). يبقى هذا الفرعُ للتقييم برقمٍ بلا نصّ: لا منشورَ يُعجَب به أو يُردّ عليه */
  if (row.kind === "comment" && row.item.kind === "ep_rate" && !isEpReview(row)) {
    return share ? (
      <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: "auto", paddingTop: 4, marginHorizontal: -10 }}>
        <Pressable onPress={doShare} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 10, minHeight: 36 }}>
          <Icon name="share" size={16} color={tokens.muted} />
        </Pressable>
      </View>
    ) : null;
  }
  const { likes, liked } = likeOf(row);
  /* 🆕 R58 — منشورُ النقاش يُعجَب صاحبُه به كما في الغرفة (D-1512)
     ↪️ T610 (س٤٧ «ب» — أحمد: «اسمح للشخص يعمل إعجاب لنفسه»، الهجرة ٢٧٧): والرأيُ أيضاً — يُحسب كأيّ إعجاب. الزائرُ وحدَه رقمٌ بلا زرّ */
  const readOnly = !acts.signedIn;
  const replies = row.kind === "comment" && row.item.listId ? row.list_social?.replies ?? 0 : row.replies;
  /* ↪️ T718 (أحمد: «دائماً ضيف عدد المشاهدات ويبدأ من ١ من أوّل ما ينشر») — ينقض «١أ» في T713b: خبرُ لوبز يُعدّ كأخواته */
  const views = row.kind === "talk" || (row.kind === "comment" && row.item.listId) ? null : row.kind === "news" ? row.views ?? 0 : row.views;
  const pad = { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, paddingVertical: 8, paddingHorizontal: 10, minHeight: 36 };
  const heartColor = liked ? tokens.accent : tokens.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: "auto", paddingTop: 4, marginHorizontal: -10 }}>
      {readOnly ? (
        likes > 0 ? (
          <View style={pad} accessibilityLabel={`${t.likesLabel}: ${likes}`}>
            <Icon name="heart" size={16} color={tokens.muted} />
            <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(likes, locale)}</Text>
          </View>
        ) : null
      ) : (
        <Pressable onPress={() => acts.like(row)} hitSlop={4} accessibilityRole="button" accessibilityState={{ selected: liked }} accessibilityLabel={t.likesLabel} style={pad}>
          <Icon name={liked ? "heart-filled" : "heart"} size={16} color={heartColor} />
          {likes > 0 ? <Text size={12} color={heartColor} style={{ fontVariant: ["tabular-nums"] }}>{num(likes, locale)}</Text> : null}
        </Pressable>
      )}
      <Pressable
        onPress={() => (onList ? onList() : acts.signedIn ? acts.comment(row) : undefined)}
        disabled={!onList && !acts.signedIn}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={onList ? t.talkReply : t.actionComment}
        style={pad}
      >
        <Icon name="comment" size={15} color={tokens.muted} />
        {replies > 0 ? <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(replies, locale)}</Text> : null}
      </Pressable>
      {views != null ? (
        /* 🆕 T606 (q46 «أ» — أحمد: «دائماً أظهر فيها عدد مرّات المشاهدة… والجديد يبدأ من 1») — العدّادُ ظاهرٌ دائماً، وأقلُّه واحد:
           صاحبُ المنشور رآه وإن لم يُعدّ (لا يمرّ منشورُه في خطّه دائماً) */
        <View style={[pad, { gap: 4 }]} accessibilityLabel={`${t.postViewsHint}: ${Math.max(1, views)}`}>
          <Icon name="chart" size={14} color={tokens.muted} />
          <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(Math.max(1, views), locale)}</Text>
        </View>
      ) : null}
      {share ? (
        <Pressable onPress={doShare} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={pad}>
          <Icon name="share" size={16} color={tokens.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** 🆕 D-1448 — `dark`: لا أخَ ملوّناً لملصقه الداكن (`poster_dark` من الخادم) ⇒ إطارٌ رفيعٌ بلون النصّ فلا يذوب في الخلفيّة */
function RowPoster({ path, kind, lib, dark = false, onPress, small = false }: { path: string | null; kind: "tv" | "movie"; lib: CommunityPostRow["lib"]; dark?: boolean; onPress: () => void; small?: boolean }) {
  const { tokens } = useApp();
  /* T602 — `small`: ملصقُ اللافتة تحت الرأي — ↪️ T608 (q56) ٦٤ لا ٥٦، يأخذ الزيادةَ من هامش اللافتة.
     🆕 T778 (استوديو الآيباد «ب»): ٨٠ على الآيباد — بعد سلّم الخطّ صار العنوانُ ١٧ بجانب ملصقٍ ٦٤؛ اللافتةُ تطول ٢٤ على الآيباد وحده */
  const tab = useTabletUI();
  const w = small ? (tab ? 80 : 64) : POSTER_W;
  const uri = posterFor(path, w);
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ width: w, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, alignSelf: "flex-start", borderWidth: dark ? 1 : 0, borderColor: tokens.fg + "59" }}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" transition={120} /> : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Icon name={kind === "tv" ? "tv" : "film"} size={18} color={tokens.muted} />
        </View>
      )}
      {/* خيطُ حالتك (D-850): سماويٌّ «عندك» · أصفرُ بمقدار التقدّم · أخضرُ للمنتهي · أحمرُ للموقوف — وصفةُ المكتبة */}
      {lib.added || lib.watched || lib.progress > 0 || lib.dropped ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <StatusThread progress={lib.progress} completed={lib.watched} dropped={lib.dropped} saved={lib.added} />
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * 🆕 R58 — **منشورُ نقاشٍ في الأنشطة** (أحمد ٢١ أكتوبر — الصورة ⑮): جذرٌ من القلم، أو جذرُ غرفةٍ نشط («٤ أ»: ٥ ردود أو ١٠
 * إعجابات). نفسُ هيكل صفِّ الرأي (الوجه · الاسم · العمر · الكلام · الذيل · الملصق)، والفارقُ وسمٌ واحدٌ بعد اسم العمل:
 * «نقاش» · «م·ح» للحلقة (ومحجوبٌ حتى يُضغط) · «النقاش العام» بلا ملصق · «نشط» لما جاء من الغرفة. **وكلُّ لمسةٍ تفتح مكانَه في
 * غرفته** (`?r=`) — الردُّ هناك لا في الخطّ.
 */
/**
 * 🆕 T636 (q90 — أحمد ٢٩ نوفمبر: «كلمة بارز اليوم حطها يمين الوقت وما تكون دائماً فوق، تنخلط مع الأحدث حسب الأولوية، وعادي تظهر
 * عدّة مراجعات بارزة») — **الوسمُ بجوار الوقت لا رأسٌ مثبّت**: بحجم الوقت ووزنه، أصفرُ التمييز، وفاصلٌ «·» خافت. يسبقه في اتّجاه
 * السطر فيقع يمينَه بالعربيّة. بلا `hot` ⇒ الوقتُ وحدَه كما كان. قارئُ الشاشة يقرؤه من الزرّ الحاوي (اسمُه هناك) لا من الداخل —
 * عنصرٌ داخليٌّ قابلٌ للقراءة كان يجعل الزرّ في TalkBack تركيزاً صامتاً (مراجعةُ أندرويد)
 */
function When({ at, hot }: { at: string; hot: boolean }) {
  const { t, tokens } = useApp();
  const ago = timeAgoShort(at, t);
  if (!hot) return <Text size={12} muted numberOfLines={1}>{ago}</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text size={12} color={tokens.accent} numberOfLines={1}>{t.feedTopToday}</Text>
      <Text size={12} muted>·</Text>
      <Text size={12} muted>{ago}</Text>
    </View>
  );
}

function TalkRow({ row, doors, acts, hot = false }: { row: Extract<CommunityFeedRow, { kind: "talk" }>; doors: CardDoors; acts: CardActs; hot?: boolean }) {
  const { t, tokens } = useApp();
  const [reveal, setReveal] = useState(false);
  const p = row.item;
  const general = p.media_type === "general";
  const kind = p.media_type === "movie" ? "movie" : "tv";
  const room = general ? "/talk/general/0" : `/talk/${p.media_type}/${p.tmdb_id}`;
  const open = () => doors.onWeb(`${room}?r=${p.id}`);
  const openTitle = () => (general ? doors.onWeb(room) : doors.onTitle(kind, p.tmdb_id));
  const who = displayNameOf(p.person, t.anonymousUser);
  const whoPath = profileHref(p.person);
  const ep = p.season != null && p.episode != null;
  const hidden = p.has_spoiler && !reveal;
  const chip = (label: string, color: string, border: string, icon?: Parameters<typeof Icon>[0]["name"]) => (
    <Pressable onPress={open} hitSlop={4} style={{ flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: border, backgroundColor: tokens.surface2, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 }}>
      {icon ? <Icon name={icon} size={11} color={color} /> : null}
      <Text size={11} weight="600" color={color} style={{ fontVariant: ["tabular-nums"] }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable onPress={() => whoPath && doors.onWeb(whoPath)} disabled={!whoPath} accessibilityRole="link" accessibilityLabel={who}>
            <Avatar uri={p.person.hide_name ? null : p.person.avatar_url} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <NameRow name={who}>
              <Pressable onPress={() => whoPath && doors.onWeb(whoPath)} disabled={!whoPath} style={{ flexShrink: 1 }}>
                <Text size={14} weight="700" numberOfLines={1}>{who}</Text>
              </Pressable>
              {p.person.hide_name ? null : <IdentityBadges flags={identityFlags(p.person)} nameSize={14} />}
              </NameRow>
              <Pressable onPress={open} hitSlop={6} accessibilityLabel={hot ? `${t.feedTopToday} · ${timeAgoShort(p.created_at, t)}` : undefined} style={{ marginStart: "auto" }}>
                <When at={p.created_at} hot={hot} />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {general ? (
                chip(t.talkGeneralTitle, tokens.accent, tokens.accent + "59", "people")
              ) : (
                <>
                  <Pressable onPress={openTitle} style={{ flexShrink: 1 }}>
                    <Text size={12} muted numberOfLines={1}>{p.title ?? ""}</Text>
                  </Pressable>
                  {ep ? chip(t.epChip(p.season as number, p.episode as number, 0), tokens.fg, tokens.border) : p.hot ? null : chip(t.feedTalkTag, tokens.accent, tokens.accent + "59", "comment")}
                </>
              )}
              {p.hot ? chip(t.feedHotTag(row.replies), "#ff9a3c", "#ff9a3c59", "trending") : null}
            </View>
          </View>
        </View>
        {hidden ? (
          <Pressable onPress={() => setReveal(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: tokens.surface2 }}>
            <Icon name="eye-off" size={14} color={tokens.muted} />
            <Text size={13} muted>{ep ? t.epSpoilerUnwatched : t.spoilerMark}</Text>
          </Pressable>
        ) : p.body?.trim() ? (
          <ClampedText key={p.body} text={p.body} onPress={open} />
        ) : p.image ? (
          <Pressable onPress={open} style={{ marginTop: 8, width: 160, aspectRatio: 4 / 3, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
            <Image source={{ uri: p.image }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
          </Pressable>
        ) : null}
        <Tail row={row} acts={acts} onList={open} share={{ path: room, title: general ? t.talkGeneralTitle : p.title ?? "" }} />
      </View>
      {general ? null : <RowPoster path={p.poster_path} kind={kind} lib={row.lib} onPress={openTitle} />}
    </View>
  );
}

/**
 * 🆕 T457 — **بطاقةُ «التقييمات بلا كتابة»** (الاقتراح «أ» على لقطة أحمد؛ نظيرُ `RatingsRow` في `ActivityFeed` على الويب):
 * متابَعٌ واحدٌ في يومٍ واحد، **ثلاثةُ تقييماتٍ فأكثر** («لا يظهر اذا الشخص قيم عملين»)، **وبلا ذيل** — لا كلامَ يُعجَب به أو
 * يُردّ عليه، فقلبٌ هنا كان سيُكتب على مراجعةٍ لا وجودَ لها. أربعةُ ملصقاتٍ ثمّ «+N» إلى ملفّه — إلا الخامسَ وحدَه.
 */
const RATED_W = 44;
const RATED_SHOWN = 4;
function RatingsGroupCard({ row, doors }: { row: CommunityRatingsRow; doors: CardDoors }) {
  const { t, tokens, locale } = useApp();
  const g = row.item;
  const who = displayNameOf(g.person, t.anonymousUser);
  const whoPath = profileHref(g.person);
  const n = g.items.length;
  const cut = n > RATED_SHOWN + 1 ? RATED_SHOWN : n;
  const rest = n - cut;
  return (
    <View style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => whoPath && doors.onWeb(whoPath)} disabled={!whoPath} accessibilityRole="link" accessibilityLabel={who}>
          <Avatar uri={g.person.hide_name ? null : g.person.avatar_url} size={34} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <NameRow name={who}>
            <Pressable onPress={() => whoPath && doors.onWeb(whoPath)} disabled={!whoPath} style={{ flexShrink: 1 }}>
              <Text size={14} weight="700" numberOfLines={1}>{who}</Text>
            </Pressable>
            {g.person.hide_name ? null : <IdentityBadges flags={identityFlags(g.person)} nameSize={14} />}
            </NameRow>
            <Text size={14} numberOfLines={1} style={{ flexShrink: 0, marginStart: 2 }}>{t.feedRatedN(n)}</Text>
            <Text size={12} muted style={{ marginStart: "auto" }}>{timeAgoShort(g.updated_at, t)}</Text>
          </View>
          <Text size={12} muted>{t.feedRatingsOnly}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
        {g.items.slice(0, cut).map((it) => {
          const uri = posterFor(it.poster_path, RATED_W);
          const lib = it.lib;
          return (
            <Pressable
              key={`${it.media_type}-${it.tmdb_id}`}
              onPress={() => doors.onTitle(it.media_type, it.tmdb_id)}
              accessibilityRole="link"
              accessibilityLabel={`${it.title ?? ""} ${t.rateOutOf(it.rating)}`}
              style={{ width: RATED_W }}
            >
              <View style={{ width: RATED_W, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" transition={120} /> : (
                  <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                    <Icon name={it.media_type === "tv" ? "tv" : "film"} size={16} color={tokens.muted} />
                  </View>
                )}
                {lib.added || lib.watched || lib.progress > 0 || lib.dropped ? (
                  <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
                    <StatusThread progress={lib.progress} completed={lib.watched} dropped={lib.dropped} saved={lib.added} />
                  </View>
                ) : null}
              </View>
              <Text size={12} weight="700" color={tokens.accent} style={{ textAlign: "center", marginTop: 4, fontVariant: ["tabular-nums"] }}>
                {`★ ${Number.isInteger(it.rating) ? num(it.rating, locale) : it.rating.toFixed(1)}`}
              </Text>
            </Pressable>
          );
        })}
        {rest > 0 ? (
          <Pressable
            onPress={() => whoPath && doors.onWeb(whoPath)}
            disabled={!whoPath}
            accessibilityRole="link"
            style={{ width: RATED_W, aspectRatio: 2 / 3, borderRadius: radius.poster, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}
          >
            <Text size={14} weight="700" muted style={{ fontVariant: ["tabular-nums"] }}>{t.feedRatingsMore(rest)}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* 🆕 T636 (q90) — `hot`: «الأبرز اليوم» بجوار الوقت (يقرّره الخطُّ في `CommunityScreen.hotKeysOf`، البطاقةُ ترسمه فقط) */
export const FeedCard = memo(function FeedCard({ row, doors, acts, hot = false }: { row: CommunityFeedRow; doors: CardDoors; acts: CardActs; hot?: boolean }) {
  if (row.kind === "talk") return <TalkRow row={row} doors={doors} acts={acts} hot={hot} />;
  if (row.kind === "ratings") return <RatingsGroupCard row={row} doors={doors} />;
  return <ReviewOrNewsCard row={row} doors={doors} acts={acts} hot={hot} />;
});

/**
 * 🆕 T602 (q22 «أ») — **العملُ لافتةً تحت الكلام** (استوديو المشاركة «م٢ أ»): كان ملصقُه على جانب البطاقة يأكل ثلثَ عرضها فينحشر
 * الرأيُ في ثلاثة أسطرٍ بخطّ ١٤. الآن الكلامُ بعرض البطاقة كلِّها، وتحته خلفيّةُ العمل (`backdrop_path` من الخادم، وإلّا لونُ
 * السطح) بظلٍّ من جهة البداية حيث الاسمُ — لا كلامَ فوق صورةٍ مكشوفة — وملصقُه بخيط حالتك في النهاية، ووسمُ الحلقة والتقييم.
 */
/**
 * سطرُ ما تحت العنوان: قرصُ الحلقة (أو نوعُ العمل) والنجمة — واحدٌ للّافتة ولغلاف صورة الحلقة (🆕 T790 «١ أ»).
 * `onImage`: فوق تدرّجٍ أسود في الثيمين، فالقرصُ زجاجٌ داكنٌ وكلامُه أبيض — ألوانُ الثيم لا تُقرأ فوق صورة
 */
function WorkMeta({ item: a, onImage = false }: { item: Extract<CommunityPostRow, { kind: "comment" }>["item"]; onImage?: boolean }) {
  const { t, tokens } = useApp();
  const isEp = a.kind === "ep_rate";
  /* 🆕 T799 (أحمد ٦ ديسمبر: «اكتب مسلسل وحلقة بدون اختصارات» · «عنوان الحلقة كذلك» · «٣أ») — **«الموسم ١ · الحلقة ٢» بالكلمتين لا
     «م١ · ح٢ +١»**، و«+ن» (ما قُيّم معها ذلك اليوم) خرج: لا يقول أيّ حلقةٍ ولا يُرى تقييمُها، والرأيُ والنجمةُ للحلقة المذكورة وحدَها.
     واسمُ الحلقة سطرٌ فوقه حين يعرفه الخادم (`epTitle`) — بلا اسمٍ لا سطر */
  const epTitle = isEp ? a.epTitle?.trim() || null : null;
  const row = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {isEp && a.epSeason != null && a.epEpisode != null ? (
        <Text size={12.5} weight="700" color={onImage ? "#fff" : undefined} style={{ fontVariant: ["tabular-nums"] }}>{t.seasonEpLine(a.epSeason, a.epEpisode)}</Text>
      ) : (
        <Text size={12} muted={!onImage} color={onImage ? "rgba(255,255,255,0.8)" : undefined}>{a.media_type === "tv" ? t.typeSeries : t.typeMovie}</Text>
      )}
      {a.rating != null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          {/* فوق الصورة أصفرُ لوبز الثابت: لونُ الثيم قد يكون داكناً (`daylight` وثيماتُ الأعضاء) فلا يُقرأ فوق الأسود (مراجعةُ T790) */}
          <Icon name="star-filled" size={13} color={onImage ? "#FFD400" : STAR} />
          <Text size={14} weight="700" color={onImage ? "#FFD400" : tokens.accent} style={{ writingDirection: "ltr" }}>{a.rating.toFixed(1)}</Text>
        </View>
      ) : null}
    </View>
  );
  if (!epTitle) return row;
  return (
    <View style={{ gap: 4 }}>
      <Text size={13} muted={!onImage} color={onImage ? "rgba(255,255,255,0.85)" : undefined} numberOfLines={1} autoDir>{epTitle}</Text>
      {row}
    </View>
  );
}

/** 🆕 T945 — ملصقُ الشريط القصير: ٣٢×٤٨ داخل شريطٍ بقامة ٥٦، بلا خيط الحالة (أصغرُ من أن يُقرأ) — اللمسةُ للشريط كلِّه */
function CompactPoster({ path, kind }: { path: string | null; kind: "tv" | "movie" }) {
  const { tokens } = useApp();
  const uri = posterFor(path, 64);
  return (
    <View pointerEvents="none" style={{ width: 32, height: 48, borderRadius: 6, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" transition={120} /> : <Icon name={kind === "tv" ? "tv" : "film"} size={14} color={tokens.muted} />}
    </View>
  );
}

/** 🆕 T945 (أحمد ١٢ ديسمبر «٦٩ ب» برأي وكيل التصميم) — `compact`: شريطُ العمل بنصف القامة تحت GIF المراجعة — لا كلامَ فوق الـGIF.
 *  سطرٌ واحدٌ للاسم، وملصقٌ صغيرٌ في النهاية كاللافتة، وبلا هامشٍ ولا إطار: الحاويةُ التي تجمعه بالـGIF تملكهما */
function WorkBanner({ row, onPress, compact = false }: { row: Extract<CommunityPostRow, { kind: "comment" }>; onPress: () => void; compact?: boolean }) {
  const { tokens } = useApp();
  const a = row.item;
  /* 🆕 T716 — **وصلت بلا خلفيّة؟ تسأل عنها مرّةً** (`/api/v1/feed-backdrop`): أوّلُ ظهورٍ لعملٍ يتجاوز مهلةَ الخطّ (مراجعاتُ الشخصيّات
     تُكتب في القاعدة مباشرةً فلا يُسخَّن غلافُها عند الكتابة)، فتظهر صورتُه بعد لحظةٍ لا في فتحٍ تالٍ. بلا ضيفٍ ولا رمز (صورةٌ عامّة) */
  const late = useQuery({
    queryKey: ["feed-backdrop", a.media_type, a.tmdb_id],
    queryFn: async () => (await api<{ path: string | null }>(`/api/v1/feed-backdrop?m=${a.media_type}&id=${a.tmdb_id}`, { auth: false })).data.path,
    enabled: !row.backdrop_path,
    /* صورةٌ وصلت تبقى؛ و«لا صورة بعد» يُسأل عنه ثانيةً بعد دقيقة — الجلبُ في الخادم قد يكون أكمل */
    staleTime: (q) => (q.state.data ? Infinity : 60_000),
    retry: false,
  });
  const path = row.backdrop_path ?? late.data ?? null;
  const bg = path ? backdropUrl(path, "w780") : null;
  const shadeId = `rv-shade-${row.key}`;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={a.title ?? undefined} style={({ pressed }) => (compact ? { minHeight: 56, overflow: "hidden", backgroundColor: tokens.surface, borderTopWidth: 1, borderTopColor: tokens.border, opacity: pressed ? 0.85 : 1 } : { marginTop: 12, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, opacity: pressed ? 0.85 : 1 })}>
      {bg ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={{ uri: bg }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
          <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <SvgGradient id={shadeId} x1={I18nManager.isRTL ? "1" : "0"} y1="0" x2={I18nManager.isRTL ? "0" : "1"} y2="0">
                <Stop offset="0" stopColor={tokens.surface} stopOpacity={0.96} />
                <Stop offset="0.55" stopColor={tokens.surface} stopOpacity={0.8} />
                <Stop offset="1" stopColor={tokens.surface} stopOpacity={0.15} />
              </SvgGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${shadeId})`} />
          </Svg>
        </View>
      ) : null}
      {/* T608 (q56 — أحمد: «ارتفاع الغلاف ممتاز لا تغيّر فيه، فقط البوستر ياخذ منه شوي زيادة من فوق وتحت ويسار بالتساوي») —
          الملصقُ ٦٤ لا ٥٦ (ارتفاعُه ٩٦)، والهامشُ ٦ فوقه وتحته وفي جهته، والكلامُ يبقى على ١٢ من البداية: ٩٦ + ٦×٢ = ٨٤ + ١٢×٢ فلا تتغيّر قامةُ اللافتة */}
      {compact ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4, paddingStart: 12, paddingEnd: 8 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text size={15} weight="700" numberOfLines={1} autoDir style={{ lineHeight: 20 }}>{a.title}</Text>
            <WorkMeta item={a} />
          </View>
          <CompactPoster path={a.poster_path} kind={a.media_type} />
        </View>
      ) : (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, paddingStart: 12, paddingEnd: 6 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          {/* الاسمُ كاملاً بسطرين لا «…» (q27) */}
          <Text size={15} weight="700" numberOfLines={2} autoDir style={{ lineHeight: 20 }}>{a.title}</Text>
          <WorkMeta item={a} />
        </View>
        <RowPoster path={a.poster_path} kind={a.media_type} lib={row.lib} dark={row.poster_dark} onPress={onPress} small />
      </View>
      )}
    </Pressable>
  );
}

function ReviewOrNewsCard({ row, doors, acts, hot = false }: { row: Exclude<CommunityPostRow, { kind: "talk" }>; doors: CardDoors; acts: CardActs; hot?: boolean }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const [reveal, setReveal] = useState(false);
  /* 🆕 T718 — «أضِف لقائمتي» من خبر لوبز: يتبدّل الزرُّ في مكانه فوراً (الخطُّ نفسُه يُعاد بناؤه في الزيارة التالية) */
  /* العملُ نفسُه لا البطاقة: مفتاحُ صفّ الخبر يومُه، وقد يحلّ فيه خبرٌ عن عملٍ آخر (المراجعة) */
  const [addedId, setAddedId] = useState<number | null>(null);
  /* «النص الأصلي» ⇄ «الترجمة» (`FeedReviewText`، D-307) — حالةُ ضغطةٍ في البطاقة لا تفضيل */
  const [original, setOriginal] = useState(false);
  /* 🆕 D-1626 — ⋯ يُقاس لحظةَ الضغط فتنسدل القائمةُ منه */
  const dotsRef = useRef<ViewInstance>(null);
  const titleDoor = () => (row.kind === "comment" && row.item.listId ? doors.onList(row.item.listId) : doors.onTitle(row.item.media_type, row.item.tmdb_id));

  if (row.kind === "news") {
    const n = row.item;
    const post = `/post/${encodeURIComponent(n.key)}`;
    const sharePath = `/${n.media_type === "tv" ? "show" : "movie"}/${n.tmdb_id}`;
    /* 🆕 T713 (أحمد ٢ ديسمبر بلقطتين: «هذا التصميم القديم للوبز ما ابغاه، ابغاه مثل هذا الي اعتمدناه»، و«٢أ») — **خبرُ Loopz في المجتمع
       بطاقةُ صفحة الحساب نفسُها** (`LoopzNewsCard`، التصميم «د»): رقاقةُ النوع · العنوانُ · المصدرُ والعمر · خلفيّةُ العمل بعرض البطاقة ·
       القلبُ والتعليقُ والمشاركة. بطاقةٌ واحدةٌ للخبر لا اثنتان. وفوقها هنا ما لا تحتاجه صفحةُ الحساب: ختمُ Loopz واسمُه **بختم التوثيق**
       (أحمد: «علامة التوثيق جنب ايقونه لوبز») وعمرُ الخبر و⋯ البلاغ — وتحت العنوان «+ أخبار أخرى اليوم» (T683) */
    /* 🆕 T713b (أحمد ٢ ديسمبر بلقطة: «تأخذ نفس تنسيق المجتمع: الوقت فوق، والشريط السفلي يترتّب، وكلمة موعد تأخذ نفس موقع كلمة
       الأبرز اليوم») — **رأسُ بطاقة الرأي نفسُه**: الختمُ ٤٠ والاسمُ الموثَّق، وفي طرف السطر نوعُ الخبر فـ«رائج» إن كان فالعمرُ فـ⋯ —
       فلا رقاقةَ فوق العنوان ولا عمرَ تحته (`inHead`)، والذيلُ ذيلُ بطاقات المجتمع (`Tail`) بلا مشاهدات */
    const ago = timeAgoShort(n.published_at, t);
    const head = (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <Pressable onPress={() => doors.onWeb(`/u/${LOOPZ_USERNAME}`)} accessibilityRole="link" accessibilityLabel="Loopz">
          <View style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, overflow: "hidden", backgroundColor: tokens.surface2 }}>
            <Image source={require("../../assets/loopz-mark.png")} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          </View>
        </Pressable>
        {/* سطرُ الرأي نفسُه (فجوةُ ٤ بين الاسم والوقت و⋯): الاسمُ علامةٌ قصيرةٌ لا تنضغط، والذي ينضغط عند ضيق السطر كلمةُ النوع */}
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Pressable onPress={() => doors.onWeb(`/u/${LOOPZ_USERNAME}`)} style={{ flexShrink: 0 }}>
            <NameRow name="Loopz">
              <Text size={14} weight="700" numberOfLines={1} style={{ writingDirection: "ltr" }}>Loopz</Text>
              <IdentityBadges flags={identityFlags(LOOPZ_PERSON)} nameSize={14} />
            </NameRow>
          </Pressable>
          {/* 🆕 T790 (أحمد ٦ ديسمبر بلقطة: «كلمة موعد طايرة وما هي موزونة في نفس السطر» ثمّ «نعم لكن الوقت يروح يسار») —
              **نوعُ الخبر يلاصق الاسمَ** («Loopz ✓ · موعد») على خطّ وسطه، والعمرُ وحدَه في طرف السطر بجوار ⋯ كبطاقة الرأي */}
          <Pressable
            onPress={() => doors.onWeb(post)}
            hitSlop={6}
            accessibilityRole="link"
            accessibilityLabel={[t.newsChip(row.news_type ?? n.kind), hot ? t.feedTopToday : null, ago].filter(Boolean).join(" · ")}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Text size={12} muted>·</Text>
              <NewsTypeWord type={row.news_type ?? n.kind} />
            </View>
          </Pressable>
          <Pressable onPress={() => doors.onWeb(post)} hitSlop={6} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginStart: "auto", flexShrink: 0, paddingStart: 8 }}>
            <When at={n.published_at} hot={hot} />
          </Pressable>
          <Pressable ref={dotsRef} onPress={() => measureAnchor(dotsRef.current, (anc) => acts.menu(row, anc))} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.moreMenuTitle} style={({ pressed }) => ({ width: 24, height: 18, marginEnd: -4, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <Icon name="dots" size={16} color={tokens.muted} />
          </Pressable>
        </View>
      </View>
    );
    const foot =
      row.more && row.more.length > 0 ? (
        <Pressable onPress={() => doors.onWeb(`/u/${LOOPZ_USERNAME}`)} accessibilityRole="link" hitSlop={8} style={{ alignSelf: "flex-start" }}>
          <Text size={12} weight="700" color={tokens.accent}>{t.newsMoreToday(row.more.length)}</Text>
        </Pressable>
      ) : null;
    return (
      <LoopzNewsCard
        row={{ ...row, lib: addedId === n.tmdb_id ? { ...row.lib, added: true } : row.lib, mine: false, mine_line: null }}
        head={head}
        foot={foot}
        inHead
        tail={<Tail row={row} acts={acts} share={{ path: sharePath, title: n.title ?? "" }} />}
        onTitle={() => doors.onTitle(n.media_type, n.tmdb_id)}
        onThread={() => doors.onWeb(post)}
        /* الأفعالُ هنا في `tail` (ذيلُ المجتمع: الزائرُ يرى عددَ الإعجاب بلا زرّ، D-221) — وهذان لصفحة الحساب، يبقيان احتياطاً */
        onLike={() => (acts.signedIn ? acts.like(row) : router.push("/sign-in"))}
        onShare={() => acts.share(sharePath, n.title)}
        onCalendar={() => router.push("/calendar")}
        onAdd={() => {
          if (!acts.signedIn) return router.push("/sign-in");
          haptic.success();
          setAddedId(n.tmdb_id);
          write<unknown>("/api/v1/track/follow", { tmdbId: n.tmdb_id, mediaType: n.media_type, title: n.title, posterPath: n.poster_path } satisfies FollowBody).catch(() => setAddedId(null));
        }}
      />
    );
  }

  const a = row.item;
  const isList = !!a.listId;
  const who = displayNameOf(a.person, t.anonymousUser);
  const whoPath = profileHref(a.person);
  /* D-1503 — تقييمُ الحلقة لا صفحةَ مراجعةٍ له: نصُّه يفتح العمل */
  const isEp = a.kind === "ep_rate";
  const reviewPath = isList || isEp ? null : `/review/${a.media_type}/${a.tmdb_id}/${a.person.id}`;
  const rowTitle = isList ? curatedName(a.listSlug, a.title ?? "", locale === "en" ? "en" : "ar") : a.title;
  /* المحجوبُ لا يُترجَم (D-315) — والخادمُ لا يرسل له ترجمة أصلاً */
  const translated = isList ? null : row.translated;
  const text = translated && !original ? translated : a.review ?? "";
  const hidden = a.hasSpoiler && !reveal;
  /* 🆕 T790 «١ أ» — غلافُ الصورة لمراجعة حلقةٍ بصورٍ مكشوفة.
     🆕 T833 (أحمد ٧ ديسمبر «١أ»: «المفروض الصوره تكون برا بدل البوستر») — ومراجعةُ العمل كذلك: صورُها كانت لا تُرى إلّا بعد
     فتح المراجعة، فالبطاقةُ بشكلٍ واحدٍ لكلِّ مراجعةٍ فيها صور */
  const epCover = (isEp || a.kind === "rate") && !hidden && (a.images?.length ?? 0) > 0;
  /* 🆕 T945 — مراجعةٌ فيها GIF ⇒ شريطُ العمل تحت الصور لا العنوانُ فوقها */
  const hasGif = (a.images ?? []).some((im) => im.k === "gif");
  /* 🆕 T790 — مراجعةُ الحلقة تفتح صفحةَ الحلقة نفسِها (فيها المراجعاتُ وصورُها) لا العمل */
  const openText = () =>
    isList && a.listId
      ? doors.onList(a.listId)
      : reviewPath
        ? doors.onWeb(reviewPath)
        : isEp && a.epSeason != null && a.epEpisode != null
          ? /* سحبةٌ بين التبويبين لا تفتح الحلقة — حارسُ أبواب البطاقة نفسُه (D-1497) */
            tabSwipeBlocksPress()
            ? undefined
            : router.push({ pathname: "/episode/[id]/[s]/[e]", params: { id: String(a.tmdb_id), s: String(a.epSeason), e: String(a.epEpisode), from: "community" } })
          : isEp
            ? doors.onTitle(a.media_type, a.tmdb_id)
            : undefined;
  const cover = isList && a.listCover ? backdropUrl(a.listCover, "w300") : null;

  return (
    <View style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable onPress={() => whoPath && doors.onWeb(whoPath)} disabled={!whoPath} accessibilityRole="link" accessibilityLabel={who}>
            <Avatar uri={a.person.hide_name ? null : a.person.avatar_url} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <NameRow name={who}>
              <Pressable onPress={() => whoPath && doors.onWeb(whoPath)} disabled={!whoPath} style={{ flexShrink: 1 }}>
                <Text size={14} weight="700" numberOfLines={1}>{who}</Text>
              </Pressable>
              {a.person.hide_name ? null : <IdentityBadges flags={identityFlags(a.person)} nameSize={14} />}
              </NameRow>
              <Pressable onPress={openText} hitSlop={6} accessibilityLabel={hot ? `${t.feedTopToday} · ${timeAgoShort(a.updated_at, t)}` : undefined} style={{ marginStart: "auto" }}>
                <When at={a.updated_at} hot={hot} />
              </Pressable>
              <Pressable ref={dotsRef} onPress={() => measureAnchor(dotsRef.current, (a) => acts.menu(row, a))} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.moreMenuTitle} style={({ pressed }) => ({ width: 24, height: 18, alignItems: "center", justifyContent: "center", marginEnd: -4, opacity: pressed ? 0.5 : 1 })}>
                <Icon name="dots" size={16} color={tokens.muted} />
              </Pressable>
            </View>
            {/* 🆕 T602 (q22 «أ») — سطرُ العمل تحت الاسم للقوائم وحدَها؛ الرأيُ يحمل عملَه في اللافتة تحت الكلام */}
            {isList ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Pressable onPress={titleDoor} style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 }}>
                {isList ? <Icon name="list" size={13} color={tokens.muted} /> : null}
                <Text size={12} muted numberOfLines={1} style={{ flexShrink: 1 }}>{rowTitle}</Text>
              </Pressable>
              {a.rating != null ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                  <Icon name="star-filled" size={12} color={STAR} />
                  <Text size={13} weight="700" color={tokens.accent} style={{ writingDirection: "ltr" }}>{a.rating.toFixed(1)}</Text>
                </View>
              ) : null}
            </View>
            ) : null}
          </View>
        </View>

        {hidden ? (
          <Pressable onPress={() => setReveal(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: tokens.surface2 }}>
            <Icon name="eye-off" size={14} color={tokens.muted} />
            <Text size={13} muted>{isEp ? t.epSpoilerUnwatched : t.spoilerMark}</Text>
          </Pressable>
        ) : (
          <>
            {text ? <ClampedText key={text} text={text} onPress={openText} big={!isList} markup /> : null}
            {translated ? (
              <Pressable onPress={() => setOriginal((v) => !v)} hitSlop={8} style={{ alignSelf: "flex-start", marginTop: 4 }}>
                <Text size={12} weight="700" muted>{original ? t.showTranslation : t.showOriginalText}</Text>
              </Pressable>
            ) : null}
          </>
        )}

        {isList ? (
          <Tail row={row} acts={acts} onList={() => a.listId && doors.onList(a.listId)} />
        ) : (
          <>
            {epCover && hasGif ? (
              /* 🆕 T945 (أحمد ١٢ ديسمبر: «إذا الشخص حط GIF في المراجعة ماينكتب عليه اسم المسلسل» · «٦٩ ب») — **الـGIF نظيفٌ والعملُ
                 شريطٌ بنصف القامة تحته**، في بطاقةٍ واحدةٍ بزاويةٍ واحدة. القرارُ للمراجعة كلِّها لا للصورة الظاهرة (مراجعةُ وكيل
                 التنفيذ): صورٌ تتبدّل بين GIF وثابتة لا تقلب الشكلَ كلَّ ثلاث ثوانٍ. اللمسةُ على الـGIF كما كانت (صفحةُ الحلقة)،
                 والشريطُ بابُ الحلقة أو العمل */
              <View style={{ marginTop: 12, borderRadius: radius.card, overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                <ReviewImageCarousel
                  images={a.images ?? []}
                  onOpen={openText}
                  joined
                  label={[a.title, a.epTitle ?? null, a.epSeason != null && a.epEpisode != null ? t.seasonEpLine(a.epSeason, a.epEpisode) : null, a.rating != null ? a.rating.toFixed(1) : null].filter(Boolean).join(" · ")}
                />
                <WorkBanner row={row} onPress={isEp ? openText : titleDoor} compact />
              </View>
            ) : epCover ? (
              /* 🆕 T790 (أحمد ٦ ديسمبر «١ أ» · «نفذ») — **صورةُ الحلقة غلافُ البطاقة**: العنوانُ والحلقةُ والنجمةُ فوقها، فلا لافتةَ عملٍ
                 ولا ملصقَ تحت الصورة. اللمسةُ تفتح صفحةَ الحلقة، والصورُ تتبدّل وحدَها. والحرقُ المحجوبُ يُبقي اللافتةَ حتى يُكشف */
              <ReviewImageCarousel
                images={a.images ?? []}
                onOpen={openText}
                label={[a.title, a.epTitle ?? null, a.epSeason != null && a.epEpisode != null ? t.seasonEpLine(a.epSeason, a.epEpisode) : null, a.rating != null ? a.rating.toFixed(1) : null].filter(Boolean).join(" · ")}
                overlay={
                  <View style={{ gap: 6 }}>
                    {/* 🆕 T833 — اسمُ العمل فوق غلاف مراجعة العمل بابُ صفحته: اللافتةُ التي كانت البابَ غابت (مراجعةُ الوكيل) */}
                    <Pressable onPress={isEp ? undefined : titleDoor} disabled={isEp} accessibilityRole={isEp ? undefined : "link"} style={{ alignSelf: "flex-start" }}>
                      <Text size={17} weight="700" color="#fff" numberOfLines={2} autoDir style={{ lineHeight: 22, textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 4 }}>{a.title}</Text>
                    </Pressable>
                    <WorkMeta item={a} onImage />
                  </View>
                }
              />
            ) : (
              <WorkBanner row={row} onPress={titleDoor} />
            )}
            <Tail row={row} acts={acts} share={{ path: `/${a.media_type === "tv" ? "show" : "movie"}/${a.tmdb_id}`, title: a.title ?? "" }} />
          </>
        )}
      </View>
      {isList && cover ? (
        <Pressable onPress={titleDoor} style={{ width: POSTER_W, aspectRatio: 16 / 9, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, alignSelf: "flex-start" }}>
          <Image source={{ uri: cover }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** غرفةُ نقاش — `TalkRoomCard` الويب: الملصقُ في البداية، والغلافُ خلفها باهتاً، والعنوانُ المولَّد هو البطاقة */
/**
 * 🆕 M2 — **دبّوسُ الغرفة** (`RoomPinButton` · `Wrap` في `WorksTalk`): **الإدارةُ** دبّوسُها للجميع ويحلّ محلَّ الشخصيّ (D-314) ·
 * **المثبَّتةُ من لوبز** علامةٌ لا زرّ لغير الإدارة (D-217) · **وغيرُها** دبّوسُك (D-301). **ولا دبّوسَ في بطاقة اللوحة** (`hero`:
 * ليست قائمةً تُرتَّب) **ولا للزائر**. والدبّوسُ أخو البطاقة لا ابنُها — ضغطتُه لا تفتح الغرفة (D-155).
 */
/** `readOnly` = الزائر: لا دبّوسَ له، وتبقى علامةُ لوبز وحدَها (`globalPinned` في `Wrap`) */
export type RoomPin = { admin: boolean; readOnly: boolean; onPin: (room: CommunityRoom) => void } | null;

export const RoomCard = memo(function RoomCard({ room, doors, hero = false, pin = null, activity = false, general = false }: { room: CommunityRoom; doors: CardDoors; hero?: boolean; pin?: RoomPin; activity?: boolean; general?: boolean }) {
  const { t, tokens } = useApp();
  /* 🆕 R58 — «النقاش العام» (الصورة ⑯): البطاقةُ نفسُها، شعارُ لوبز مكانَ الملصق، وسطرُها «أي شي عن الأفلام والمسلسلات»،
     ودبّوسُها علامةٌ ثابتة — مثبّتةٌ للجميع فوق القائمة (أحمد «٢ أ») ولا تُفكّ */
  /* 🆕 R61 — «النقاش العام» بطاقةٌ مختصرةٌ بارتفاع 76 (أحمد ٢١ أكتوبر: «ب»): بلا عملٍ فلا ملصقَ يحتاج طولاً — مربّعٌ 52 فيه
     الرمز، والعنوان، وتحته الوصفُ والعددُ في سطرٍ واحد، والدبّوسُ علامةٌ ثابتة */
  const tab = useTabletUI();
  if (general) return <GeneralRoomCard room={room} doors={doors} />;
  /* 🆕 D-1494 — **التصميمُ الجديد** (لقطةُ أحمد ٢٠ أكتوبر): بوسترٌ كبيرٌ بطول البطاقة، والغلافُ ظاهرٌ كاملاً تحت ظلٍّ قويٍّ في
     البداية (حيث البوسترُ والنصّ) يخفّ نحو النهاية — كان الغلافُ باهتاً كلُّه (٣٥٪) بلا ظلّ. وثلاثةُ أسطرٍ قصيرة: العنوان ·
     «الحلقة ١٠ · الموسم ٣» · «٧ مشاركات · منذ ٨ دقائق»، ثمّ الوجوه. `hero` يكبّر المقاساتِ وحدَها (القاعدة ٣). */
  /* 🆕 R61 — **البطاقةُ أخفّ** (أحمد ٢١ أكتوبر: «كبيرة الحجم مو عاجبني» ← «١+»): ملصقٌ 64×96 فارتفاعُها نحو 120 بدل 152،
     فتظهر ثلاثُ غرفٍ ونصفٌ بدل اثنتين ونصف. و`hero` (بطاقةُ «الأكثر كلاماً» في الأنشطة) بمقاسها لم تتغيّر */
  /* 🆕 T778 (استوديو الآيباد «ب»): على الآيباد ٨٤ (والكبيرة ١٢٠) والوجوه ٣٤ — البطاقةُ عرضُها ٣١٥–٦٣١ فكان الملصقُ ٦٤ ضائعاً فيها */
  const posterW = hero ? (tab ? 120 : 96) : tab ? 84 : 64;
  const poster = posterFor(room.posterPath, posterW);
  const bg = backdropUrl(room.backdropPath, "w780");
  const title = hero ? t.talkRoomTitle(room.title?.trim() || "", room.mediaType === "tv") : t.talkRoomCard(room.title?.trim() || "");
  const shadeId = `room-shade-${room.mediaType}-${room.tmdbId}`;
  const card = (
    <Pressable
      onPress={() => doors.onWeb(`/talk/${room.mediaType}/${room.tmdbId}`)}
      accessibilityRole="link"
      style={({ pressed }) => ({ flexDirection: "row", gap: 14, padding: 12, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, transform: [{ scale: pressed ? 0.99 : 1 }] })}
    >
      {/* 🔴 D-1201-fix — الخلفيّةُ داخل قاطعٍ بحوافّ البطاقة نفسِها (أندرويد لا يقصّ ابنَ عنصرٍ يحمل `transform`) */}
      {bg ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderRadius: radius.card, overflow: "hidden" }}>
          <Image source={{ uri: bg }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
          {/* الظلُّ من لون السطح: قويٌّ في البداية خفيفٌ في النهاية. Svg لا يعرف اتّجاهَ الواجهة — فالبدايةُ يمينٌ بالعربيّ تُحدَّد بيدنا */}
          <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <SvgGradient id={shadeId} x1={I18nManager.isRTL ? "1" : "0"} y1="0" x2={I18nManager.isRTL ? "0" : "1"} y2="0">
                <Stop offset="0" stopColor={tokens.surface} stopOpacity={0.96} />
                <Stop offset="0.45" stopColor={tokens.surface} stopOpacity={0.82} />
                <Stop offset="1" stopColor={tokens.surface} stopOpacity={0.2} />
              </SvgGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${shadeId})`} />
          </Svg>
        </View>
      ) : null}
      <View style={{ width: posterW, aspectRatio: 2 / 3, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
        {poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: hero ? 6 : 5, paddingVertical: hero ? 4 : 2 }}>
        <Text size={hero ? 18 : 16} weight="700" numberOfLines={1} style={{ marginEnd: (pin && !(pin.readOnly && room.pin !== 2)) ? 28 : 0 }}>{title}</Text>
        {room.episode_line && hero ? <Text size={13} numberOfLines={1}>{room.episode_line}</Text> : null}
        {/* 🆕 R61 — في البطاقة الخفيفة الحلقةُ والعددُ سطرٌ واحد («م٢ · ح٣ · ٠ مشاركة») — ثلاثةُ أسطرٍ ووجوهٌ لا تسعها 96 */}
        <Text size={12} muted numberOfLines={1}>
          {room.episode_line && !hero ? <Text size={13}>{room.episode_line}{" · "}</Text> : null}
          {/* 🆕 D-1201 — مع «الأكثر تفاعلاً» الرقمُ رقمُ الترتيب (تفاعلُ الشهر) — وإلّا بدا الترتيبُ عشوائيّاً */}
          {activity ? t.talkRoomActivityMonth(talkActivity(room)) : hero && room.postsWeek > 0 ? t.talkRoomPostsWeek(room.postsWeek) : t.talkRoomPosts(room.posts)}
          {/* 🔴 D-1207 — الوقتُ من مشاركات الأعضاء لا من إشعار الحلقة؛ غرفةٌ بلا مشاركةٍ لا تقول وقتاً */}
          {room.lastPostAt ? ` · ${timeAgo(room.lastPostAt, t)}` : null}
        </Text>
        {room.faces.length ? (
          <View style={{ flexDirection: "row", marginTop: "auto" }}>
            {room.faces.slice(0, 3).map((f, i) => (
              <View key={f.id} style={{ marginStart: i ? -8 : 0, borderWidth: 2, borderColor: tokens.surface, borderRadius: tab ? 19 : 16 }}>
                <Avatar uri={f.hide_name ? null : f.avatar_url} size={tab ? 34 : 28} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {room.airing ? <AiringBadge airing={room.airing} /> : null}
    </Pressable>
  );
  if (!pin || (pin.readOnly && room.pin !== 2)) return card;
  const level = pin.admin ? 2 : 1;
  /* درجتا التثبيت (D-301/D-314): لوبز ثمّ أنا — وما ثبّتته لوبز علامةٌ لا تُضغط لغير الإدارة */
  const lockedByLoopz = !pin.admin && room.pin === 2;
  const on = lockedByLoopz || room.pin === level;
  const label = lockedByLoopz ? t.talkPinnedByLoopz : pin.admin ? (on ? t.talkUnpinAll : t.talkPinAll) : on ? t.talkUnpin : t.talkPin;
  return (
    <View>
      {card}
      <Pressable
        onPress={() => pin.onPin(room)}
        disabled={lockedByLoopz}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        style={({ pressed }) => ({ position: "absolute", top: 8, end: 8, width: 30, height: 30, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.9 : 1 }] })}
      >
        <Icon name={on ? "pin-filled" : "pin"} size={17} color={on ? tokens.accent : tokens.fg + "B3"} />
      </Pressable>
    </View>
  );
});

function GeneralRoomCard({ room, doors }: { room: CommunityRoom; doors: CardDoors }) {
  const { t, tokens } = useApp();
  return (
    <Pressable
      onPress={() => doors.onWeb("/talk/general/0")}
      accessibilityRole="link"
      accessibilityLabel={t.talkGeneralTitle}
      style={({ pressed }) => ({ height: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, transform: [{ scale: pressed ? 0.99 : 1 }] })}
    >
      <View style={{ width: 52, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
        <Image source={require("../../assets/loopz-mark.png")} style={{ width: 34, height: 34, borderRadius: 17 }} contentFit="cover" />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3, marginEnd: 28 }}>
        <Text size={16} weight="700" numberOfLines={1}>{t.talkGeneralTitle}</Text>
        <Text size={13} numberOfLines={1}>
          {t.talkGeneralCard}
          <Text size={12} muted>{` · ${t.talkRoomPosts(room.posts)}`}</Text>
        </Text>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", top: 8, end: 8, width: 30, height: 30, alignItems: "center", justifyContent: "center" }}>
        <Icon name="pin-filled" size={17} color={tokens.accent} />
      </View>
    </Pressable>
  );
}

/**
 * 🆕 R56 — **شارةُ «يعرض الآن»** في زاوية البطاقة السفلى من جهة النهاية (أحمد ٢١ أكتوبر: «يمين تحت داخل ايطار العمل»؛ «ج»):
 * نقطةٌ خضراءُ وموعدُ القادمة («الأحد» إن كانت خلال أسبوع، وإلّا التاريخ)، ويومَ النزول أو بعده بيومٍ شارةٌ خضراءُ برقم الحلقة.
 * لونُ النجاح الواحد (القاعدة ٣)، والخلفيّةُ معتمةٌ لتُقرأ فوق أيّ غلاف.
 */
function AiringBadge({ airing }: { airing: NonNullable<CommunityRoom["airing"]> }) {
  const { t, tokens, locale } = useApp();
  const today = new Date().toISOString().slice(0, 10);
  const day = (d: string) => {
    const days = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    return days <= 6 ? new Date(`${d}T12:00:00Z`).toLocaleDateString(locale === "ar" ? "ar" : "en", { weekday: "short", timeZone: "UTC" }) : formatDateShort(d, t);
  };
  const out = airing.out != null;
  /* 🆕 R57 — «On break» رماديّة: في القسم مع ما يعرض، لكنّها لا تدّعي حلقةً قريبة */
  const pause = !!airing.pause;
  const label = out ? t.talkAiringOut(airing.out!) : pause ? t.talkAiringBreak : airing.next === today ? t.talkAiringToday : airing.next ? t.talkAiringNext(day(airing.next)) : t.talkAiringNow;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", bottom: 10, end: 10, flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: out ? tokens.success : "rgba(0,0,0,0.6)", borderWidth: out ? 0 : 1, borderColor: pause ? "rgba(255,255,255,0.35)" : tokens.success }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: out ? "#04120A" : pause ? "rgba(255,255,255,0.55)" : tokens.success }} />
      <Text size={12} weight="800" color={out ? "#04120A" : pause ? "rgba(255,255,255,0.8)" : "#E9FBEF"} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** بطاقةُ شخصٍ في اللوحة — `PeopleLeaderboard` الويب: وجهٌ · اسمٌ · الرقمُ وتفصيلُه (D-219/D-275) */
/** 🆕 M2 — زاويةُ المتابعة (`FollowUserButton variant="corner"`، D-281): في «عرض الكل» وحدَه، ولا على وجهك */
export type LeaderFollow = { state: FollowState; onPress: () => void } | null;

/** 🆕 D-1608 — سطرا البطاقة تحت الاسم حين لا يكونان أرقامَ اللوحة (شخصيّاتُ لوبز AI: عددُ المراجعات ثمّ الأنواع) */
export type LeaderStats = { main: string; sub: string };

/**
 * 🆕 T603 — `pill`: **بطاقةُ صفّ الأعضاء كما اعتمدها أحمد** (الجولة الأولى «أ»، ٢٧ نوفمبر: «لا اعتمد هذا تصميمك الاول»): رقمٌ واحدٌ
 * تحت الاسم — آراؤه حين لا مشاركاتٍ له وإلّا تفاعلاته — وزرُّ متابعةٍ تحته بدل علامة الزاوية. ينقض D-281 («المتابعةُ في عرض الكل
 * وحدَه») بكلمته؛ والزرُّ زرُّ التطبيق الواحد (`Button` الصغير).
 */
/** 🆕 T896 — `veterans`: «كتّاب مخضرمون» — الرقمُ عددُ مراجعاته كلِّها (المكتوبةُ هنا والمستوردة) لا تفاعلاتُه */
export type LeaderMode = "veterans" | "featured" | "top" | "rising";

export function LeaderCard({ p, mode, rank, doors, follow = null, stats = null, pill = false }: { p: CommunityLeaderRow; mode: LeaderMode; rank: number; doors: CardDoors; follow?: LeaderFollow; stats?: LeaderStats | null; pill?: boolean }) {
  const { t, tokens, locale } = useApp();
  const who = displayNameOf(p, t.anonymousUser);
  const path = profileHref(p);
  const medal = rank === 1 ? tokens.accent : rank === 2 ? "#C8CCD4" : rank === 3 ? "#B77B45" : null;
  return (
    <Pressable onPress={() => path && doors.onWeb(path)} disabled={!path} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 6, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.card, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }}>
      <View>
        <Avatar uri={p.hide_name ? null : p.avatar_url} size={52} />
        {mode === "top" && medal ? (
          <View style={{ position: "absolute", bottom: -2, start: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: medal, alignItems: "center", justifyContent: "center" }}>
            <Text size={11} weight="700" color="#000">{num(rank, locale)}</Text>
          </View>
        ) : null}
        {follow && !pill ? (
          /* الزاويتان متقابلتان فلا تصطدم بالميداليّة: هذه `top-end` وتلك `bottom-start` · ٢٦ تُرى و٤٤ تُلمس */
          <Pressable
            onPress={follow.onPress}
            hitSlop={9}
            accessibilityRole="button"
            accessibilityLabel={follow.state === "following" ? t.followingUser : follow.state === "requested" ? t.followRequested : t.followUser}
            style={{ position: "absolute", top: -4, end: -4, width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: tokens.bg, alignItems: "center", justifyContent: "center", backgroundColor: follow.state === "none" ? tokens.accent : tokens.surface2 }}
          >
            <Icon name={follow.state === "following" ? "check" : follow.state === "requested" ? "clock" : "plus"} size={14} color={follow.state === "none" ? tokens.onAccent : tokens.muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 3, maxWidth: "100%" }}>
        <NameRow name={who} gap={3}>
        <Text size={13} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{who}</Text>
        {p.hide_name ? null : <IdentityBadges flags={identityFlags(p)} nameSize={12} />}
        </NameRow>
      </View>
      <Text size={12} weight="700" color={mode === "rising" && !stats ? tokens.success : tokens.accent}>
        {stats ? stats.main : mode === "rising" ? t.peopleBoardDelta(p.total - p.prevTotal) : mode === "veterans" || (pill && p.posts <= 0) ? t.peopleBoardReviews(p.reviews) : t.peopleBoardActions(p.total)}
      </Text>
      {pill ? (
        follow ? (
          <Button
            size="sm"
            variant={follow.state === "none" ? "primary" : "ghost"}
            label={follow.state === "following" ? t.followingPill : follow.state === "requested" ? t.followRequested : t.followPill}
            onPress={follow.onPress}
            style={{ marginTop: 2, minHeight: 28, paddingHorizontal: 14 }}
          />
        ) : (
          <View style={{ height: 30 }} />
        )
      ) : (
        /* T602 — السطرُ يحجز مكانه وإن غاب تفصيلُه (لا صفرَ مطبوعاً): البطاقاتُ في الصفّ بقامةٍ واحدة */
        <Text size={10} muted numberOfLines={stats ? 2 : 1} style={stats ? { textAlign: "center" } : { minHeight: 14 }}>
          {stats ? stats.sub : mode === "rising" ? t.peopleBoardVsLast(p.total, p.prevTotal) : mode === "veterans" ? "" : t.peopleBoardBreakdown(p.posts, p.reviews)}
        </Text>
      )}
    </Pressable>
  );
}

/**
 * 🆕 T619 (س٦١ «ب» — أحمد ٢٨ نوفمبر: «مازال المجتمع يحتاج تحسين»، واختار «الوجوه أوّلاً») — **وجهُ العضو دائرةً في صفٍّ يُمرَّر**:
 * المميّزون بحلقة الميداليّة للثلاثة الأوائل وعددِ آرائهم كلِّه، والصاعدون بحلقةٍ خضراء وزيادتِهم في سبعة أيّام. الضغطةُ تفتح الملف
 * (فيه زرُّ المتابعة) — أخفُّ من بطاقة الصفّ بزرّها، ويُرى نحو خمسة بدل ثلاثٍ ونصف.
 */
/** 🆕 T625 — و`top` (الأكثر مشاركةً هذا الأسبوع) بوجه المميّزين نفسِه، والرقمُ قاعدتُه هي. (حلقاتُ الذهب والفضّة والبرونز أُزيلت في T630) */
export function FaceCell({ p, mode, doors }: { p: CommunityLeaderRow; mode: LeaderMode; doors: CardDoors }) {
  const { t, tokens } = useApp();
  const who = displayNameOf(p, t.anonymousUser);
  const path = profileHref(p);
  const rising = mode === "rising";
  /* 🆕 T630 — **بلا حلقة ذهبٍ وفضّةٍ وبرونز** (أحمد ٢٩ نوفمبر: «أعضاء مميّزون بدون إطار ذهبي فضي برونزي») — في «المميّزين» و«الأكثر»
     معاً (الوجهُ واحد)؛ والصاعدون بحلقتهم الخضراء كما هي. المكانُ محجوزٌ بحدٍّ شفّاف فلا تتغيّر قامةُ الصفّ */
  const ring = rising ? tokens.success : "transparent";
  const delta = p.total - p.prevTotal;
  /* الرقمُ قاعدةُ بطاقة الصفّ نفسُها (`LeaderCard` · `pill`): آراؤه حين لا مشاركاتٍ له وإلّا تفاعلاته */
  /* T630 — بكلمةٍ ثابتةٍ بلا تنوين («٤٠ تفاعل» لا «٤٠ تفاعلاً») */
  const stat = rising ? `↑ ${t.peopleFaceActions(delta)}` : mode === "veterans" || p.posts <= 0 ? t.peopleFaceReviews(p.reviews) : t.peopleFaceActions(p.total);
  return (
    <Pressable onPress={() => path && doors.onWeb(path)} disabled={!path} accessibilityRole="link" accessibilityLabel={`${who} · ${stat}`} style={{ width: FACE_W, alignItems: "center", gap: 4 }}>
      <View style={{ padding: 2, borderRadius: 999, borderWidth: 2, borderColor: ring }}>
        <Avatar uri={p.hide_name ? null : p.avatar_url} size={54} />
      </View>
      <Text size={12} weight="700" numberOfLines={1} style={{ maxWidth: FACE_W }}>{who}</Text>
      {/* يصغر الرقمُ حتى ٨٠٪ قبل أن يُقصّ: «↑ ٦ تفاعلات» بخطٍّ كبير يتجاوز الخانة */}
      <Text size={11} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} color={rising ? tokens.success : tokens.accent} style={{ maxWidth: FACE_W, fontVariant: ["tabular-nums"] }}>
        {stat}
      </Text>
    </Pressable>
  );
}
export const FACE_W = 72;


/** أعلى التعليقات إعجاباً — `TopReviews` الويب: الغلافُ خلفها، والوجهُ في البداية، والملصقُ في النهاية */
export function TopReviewCard({ r, doors }: { r: CommunityTopReview; doors: CardDoors }) {
  const { t, tokens } = useApp();
  const [reveal, setReveal] = useState(false);
  const who = displayNameOf(r, t.anonymousUser);
  const bg = backdropUrl(r.backdropPath, "w780");
  const poster = posterFor(r.posterPath, 72);
  const reviewPath = `/review/${r.mediaType}/${r.tmdbId}/${r.id}`;
  return (
    <View style={{ flexDirection: "row", gap: 12, padding: 14, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }}>
      {bg ? <Image source={{ uri: bg }} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, opacity: 0.3 }} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable onPress={() => { const p = profileHref(r); if (p) doors.onWeb(p); }}>
            <Avatar uri={r.hide_name ? null : r.avatar_url} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <NameRow name={who}>
              <Text size={14} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{who}</Text>
              {r.hide_name ? null : <IdentityBadges flags={identityFlags(r)} nameSize={14} />}
              </NameRow>
              <Text size={12} muted style={{ marginStart: "auto" }}>{timeAgoShort(r.createdAt, t)}</Text>
            </View>
            <Pressable onPress={() => doors.onTitle(r.mediaType, r.tmdbId)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text size={12} muted numberOfLines={2} style={{ flexShrink: 1 }}>{/* T602 (q27) — اسمُ العمل كاملاً بسطرين */}{r.title}</Text>
              {r.rating > 0 ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                  <Icon name="star-filled" size={12} color={STAR} />
                  <Text size={13} weight="700" color={tokens.accent} style={{ writingDirection: "ltr" }}>{r.rating.toFixed(1)}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>
        {r.hasSpoiler && !reveal ? (
          <Pressable onPress={() => setReveal(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, alignSelf: "flex-start" }}>
            <Icon name="eye-off" size={14} color={tokens.muted} />
            <Text size={13} muted>{t.spoilerMark}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => doors.onWeb(reviewPath)} style={{ marginTop: 8 }}>
            <ReviewText text={r.review} numberOfLines={3} from="community" />
          </Pressable>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
          <Icon name="heart-filled" size={13} color={tokens.muted} />
          <Text size={12} muted>{t.peopleBoardLikes(r.likes)}</Text>
        </View>
      </View>
      <Pressable onPress={() => doors.onTitle(r.mediaType, r.tmdbId)} style={{ width: 72, aspectRatio: 2 / 3, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, alignSelf: "flex-start" }}>
        {poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
      </Pressable>
    </View>
  );
}

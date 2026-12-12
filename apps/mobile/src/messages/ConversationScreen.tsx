import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLayout, useTabletUI } from "../layout";
import { ActivityIndicator, BackHandler, FlatList, I18nManager, Keyboard, Platform, Pressable, View, useWindowDimensions, type TextInputInstance, type ViewInstance } from "react-native";
import { Image } from "expo-image";
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../api";
import { GifImage } from "../thread/GifPicker";
import { useApp } from "../state";
import { push } from "../push";
import { BackChevron, Button, Text, contentIsRtl, type ToastTone } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { posterFor } from "../poster";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Sheet } from "../library/Sheet";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { Avatar } from "../community/CommunityCards";
import { errorText } from "../community/communityActs";
import { MESSAGES_KEY } from "./live";
import { dropBadges, patchConversation, patchKeep, presenceOf, useDoors, useMessages, type Origin } from "./common";
import { useDraft } from "./drafts";
import { displayNameOf, profileHref } from "@/core/people";
import { timeAgo } from "@/core/when";
import type { LastSeenPayload, MessagesPayload, MsgDeleteKind, MsgEvent, MsgImage, MsgPeerBody, MsgReplyRef, MsgShareBody, MsgTextBody, SearchTitle } from "../contracts";
import { ChatBackdrop, ChatBgSheet, useChatBg } from "./chatBg";
import { clockOf, copyableOf, copyTextOf, dayKeyOf, dayLabelOf } from "./chatFormat";
import { ReplyQuote, TitleQuote, replyRefOf } from "./ReplyQuote";
import { PhotoViewer } from "./PhotoViewer";
import { ChatDock, useKeyboardInset, usePicUpload } from "./chatDock";
import { DeleteSheet, canUnsend, deleteRemote } from "./DeleteSheet";
import { richNodes } from "../richText";
import { useHomeDoor } from "../homeDoor";
import { tp } from "../layout";
import { useMessagesPane } from "./pane";

/**
 * ====== خيطُ المحادثة أصليّاً — كالدردشة · Phase 11-M · M4 (خطّة §٣) ======
 *
 * 🔑 **`ConversationView` الويب بأفعاله كلِّها**: الفقاعاتُ (عملٌ مُشارَك · قائمة · ردّ) مصطفّةً بجهة المرسِل · الترويسةُ كلُّها
 * بابُ الملفّ مع سطر الحضور (D-765/D-767) · ⋯ ورقةٌ فيها الملفُّ ثمّ الإخفاءُ ثمّ الحظر، الأخطرُ أخيراً (D-018) · الواردُ
 * يُعلَّم مقروءاً عند الفتح وكلّما وصل جديدٌ والخيطُ مفتوح.
 *
 * 🆕 D-1380 (ينقض D-051) — **الرسالةُ نصٌّ مباشرٌ في كلِّ محادثة** (`/api/v1/me/messages/text`)، والخيطُ يُفتح لشخصٍ لا
 * محادثةَ معه بعد (من ملفّه أو من «ابدأ محادثة»): هويّتُه وحكمُ البوّاب من `?with=`، فيُرسم فارغاً بـ«قل هلا» أو بسطر
 * «لا يستقبل رسائل».
 *
 * ⚖️ **الحقلُ مثبَّتٌ أسفل الشاشة لا ورقةٌ وسطى** (خلافاً لـ`Composer`، D-1175): حجّةُ الورقة كانت حقلاً داخل قائمةٍ افتراضيّة
 * يُدوَّر وتغطّيه اللوحة — **وهنا الحقلُ خارج القائمة**، والدردشةُ تُكتب وأنت ترى آخرَ ما قيل. يمتدّ مع الكتابة حتى أربعة
 * أسطر ثمّ يمرّر داخله (D-765)، **ويرتفع فوق لوحة المفاتيح بقياس موضعه** (يعمل سواءٌ صغّر النظامُ النافذةَ أم لا).
 *
 * 🆕 D-1401/D-1402/D-1403 — **كالواتس** (تسجيلاتُ أحمد ١٥ أكتوبر): الوقتُ في زاوية كلِّ فقاعة ومعه ✓ وصلت · ✓✓ قرأها
 * على رسائلي، وفاصلُ «اليوم/أمس» بين الأيّام · ضغطةٌ طويلةٌ تحدّد الرسالة فيصير الشريطُ العلويّ أزراراً (رد · نسخ)،
 * ولمسةٌ على غيرها تضيفها · «رد» يقتبسها فوق خانة الكتابة، والاقتباسُ في الفقاعة ينزل إلى الأصل · الصورةُ تُفتح
 * بملء الشاشة (`PhotoViewer`).
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
/** مفتاحُ الحدث — نوعُه ومعرّفُه، فلا يتصادم ردٌّ ومشاركةٌ بمعرّفٍ واحد */
const keyOf = (e: MsgEvent) => `${e.kind}-${e.id}`;
/** 🆕 D-1441 — ما يُحذف فرادى: الرسالةُ المباشرةُ والبطاقتان؛ الردودُ القديمةُ في خيوط الأعمال لا */
const delKind = (e: MsgEvent): MsgDeleteKind | null => (e.kind === "reply" ? (e.dm ? "dm" : null) : e.kind);
type Row = { type: "day"; key: string; label: string } | { type: "ev"; key: string; e: MsgEvent };

/**
 * 🆕 D-1434 — نصُّ الرسالة ١٦ بسطر ٢٣ وبوزن ٥٠٠ (أحمد ١٦ أكتوبر: «حجم الخط صغير… ونوع نمط الخط سيء»، «١ أ ٣ أ»):
 * كان ١٤/٤٠٠ — Tajawal العاديُّ رفيعٌ وحروفُه قصيرة فيبدو أصغرَ من مقاسه في فقاعةٍ صغيرة. الخطُّ نفسُه، أثقلُ درجة.
 */
const MSG_SIZE = 16;
const MSG_LINE = 23;

export function ConversationScreen({ peer, from }: { peer: string; from: Origin }) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = useMessages();
  const d = q.data ?? null;
  const conv = d?.conversations.find((c) => c.person_id === peer) ?? null;
  /* 🆕 D-1380 — خيطٌ لم يبدأ: هويّةُ صاحبه وحكمُ البوّاب (`can_message`) من الحمولة نفسِها بـ`?with=` */
  const fresh = useQuery({
    queryKey: [...MESSAGES_KEY, "with", peer],
    queryFn: async () => (await api<MessagesPayload>(`/api/v1/me/messages?with=${peer}`)).data,
    enabled: !!d && !conv,
    staleTime: 15_000,
  });
  const person = conv?.person ?? fresh.data?.peer ?? null;
  const canMsg = fresh.data?.can_message ?? null;
  const doors = useDoors(from);
  /* 🆕 D-1307 — **الشاشةُ في العين؟** يعلن الخيطَ المفتوح لـ`push` (لا شريطَ إشعارٍ فوق محادثةٍ أقرؤها) ويشغّل تجديدَ
     سطر الحضور. بالتركيز لا بالتركيب: شاشةٌ مدفونةٌ تحت أخرى ليست «مفتوحة»، وكتمُ رسائل صاحبها هناك يُضيّعها. */
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      push.setOpenPeer(peer);
      return () => {
        setFocused(false);
        push.setOpenPeer(null, peer);
      };
    }, [peer]),
  );
  /* 🆕 D-1307 (تسجيلُ خالد: «آخر ظهور قبل ٧ دقائق» وصاحبُه يكتب له): السطرُ كان يُقرأ مرّةً عند الفتح ثمّ يشيخ على
     الشاشة. يتجدّد كلَّ ٢٠ث والشاشةُ في العين (إيقاعُ الويب، D-765)، وفورَ وصول رسالةٍ منه (أسفل). */
  const seen = useQuery({
    queryKey: [...MESSAGES_KEY, "seen", peer],
    queryFn: async () => (await api<LastSeenPayload>(`/api/v1/me/messages/seen?with=${peer}`)).data,
    staleTime: 15_000,
    refetchInterval: focused ? 20_000 : false,
  });
  const incoming = conv ? conv.events.reduce((n, e) => n + (e.mine ? 0 : 1), 0) : 0;
  const refetchSeen = seen.refetch;
  const incomingRef = useRef(incoming);
  useEffect(() => {
    if (incoming > incomingRef.current) void refetchSeen();
    incomingRef.current = incoming;
  }, [incoming, refetchSeen]);

  const toastHost = useRef<ToastHostRef>(null);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const say = useCallback((text: string, tone?: ToastTone) => toastHost.current?.say(text, undefined, undefined, tone), []);

  /* ——— 🆕 D-1401 — التحديدُ كالواتس: مفاتيحُ الرسائل المحدَّدة؛ والمرجعُ يقرؤه زرُّ الرجوع بلا إعادة اشتراك ——— */
  const [selected, setSelected] = useState<string[]>([]);
  const selectedRef = useRef<string[]>([]);
  selectedRef.current = selected;
  /* 🆕 D-1403 — الرسالةُ المقتبَسة فوق خانة الكتابة */
  const [replyTo, setReplyTo] = useState<MsgEvent | null>(null);
  const inputRef = useRef<TextInputInstance>(null);

  /* ——— الملاحة ——— */
  /* 🆕 D-1611 — ضغطةٌ مطوّلةٌ على الرجوع ترجع إلى أوّل التبويب (`useHomeDoor`) */
  const home = useHomeDoor();
  /* 🆕 T729 — في لوحة الآيباد بجانب الصندوق: لا رجوعَ للمحادثة، ومغادرتُها تُفرغ اللوحة (`MessagesPane`) */
  const pane = useMessagesPane();
  const back = useCallback(() => {
    /* 🆕 D-1307 (تسجيلُ خالد، ٦ أكتوبر): الرجوعُ كان يترك لوحةَ المفاتيح مفتوحةً فوق قائمة الرسائل — تُغلق قبل الانتقال */
    Keyboard.dismiss();
    if (pane) return pane.close();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/messages", params: { from } });
  }, [router, from, pane]);
  useEffect(() => {
    /* T729 — في لوحة الآيباد الرجوعُ للشريط الواحد فوق اللوحتين */
    if (Platform.OS !== "android" || pane) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      /* 🆕 D-1438 — لوحةُ «+» مفتوحة: الرجوعُ يغلقها أوّلاً */
      if (attachRef.current) {
        setAttach(false);
        return true;
      }
      /* 🆕 D-1401 — زرُّ الرجوع يلغي التحديدَ أوّلاً ولا يخرج من المحادثة (كالواتس) */
      if (selectedRef.current.length) {
        setSelected([]);
        return true;
      }
      back();
      return true;
    });
    return () => sub.remove();
  }, [back, pane]);
  /* خيطٌ زال (أُخفي · حُظر صاحبه · رابطٌ قديم) ⇐ الصندوقُ لا شاشةٌ فارغة — كما يسقط `?with=` الميّت إلى القائمة في الويب */
  /* M4-fix — الحكمُ على جلبٍ حيٍّ لا على الصندوق المحفوظ من فتحةٍ سابقة (محادثةٌ جديدةٌ لا تكون فيه بعد) */
  /* 🆕 D-1380 — ولا خيطٌ يبدأ: لا محادثةَ ولا هويّةَ لصاحبها (حسابٌ زال · حظر · رابطٌ ميّت) */
  const gone = !!d && !conv && q.isFetchedAfterMount && fresh.isFetched && !fresh.data?.peer;
  /* الإخفاءُ والحظرُ يغادران بأنفسهما — وزوالُ الخيط بعدهما لا يُطلق مغادرةً ثانية */
  const closing = useRef(false);
  useEffect(() => {
    if (gone && !closing.current) {
      if (pane) pane.close();
      else router.replace({ pathname: "/messages", params: { from } });
    }
  }, [gone, router, from, pane]);

  /* ——— مقروء: عند الفتح وكلّما وصل جديدٌ والخيطُ مفتوح ——— */
  const unread = conv?.unread ?? 0;
  useEffect(() => {
    if (unread <= 0) return;
    patchConversation(peer, (c) => ({ ...c, unread: 0 }));
    dropBadges({ messages: unread });
    void write("/api/v1/me/messages/read", { person_id: peer } satisfies MsgPeerBody).catch(() => {});
  }, [unread, peer]);

  /* ——— الردّ ——— */
  /* T752 — المسوّدةُ لمحادثتها: تبقى إن أُعيد تركيبُ المحادثة (عبورُ ٧٠٠ على الآيباد) */
  const [text, setText] = useDraft(`dm:${peer}`);
  const [sending, setSending] = useState(false);
  const tmp = useRef(0);
  /* 🆕 D-1387 — صورةُ الرسالة: تُصغَّر وتُرفع فورَ اختيارها (`path` حين يعود الخادم)، وتُرى فوق الحقل بـ✕ قبل الإرسال (`chatDock`) */
  const { pic, setPic, pickImage } = usePicUpload(say);
  const [attach, setAttach] = useState(false);
  /* 🆕 D-1435 — «بحث لوبز» في الخاص: العملُ المختار مشاركةٌ إلى الطرف الآخر (`/api/v1/me/messages/share` نفسُه) — بطاقتُها
     تصل الخيطَ مع الجلب التالي */
  /* 🆕 R57 — **العملُ لا يُرسَل بلمسته** (أحمد: «ابغى اقدر اضيف رسالة مع العمل .. الان ينرسل مباشرة»؛ «٢ أ»): يتعلّق فوق الخانة
     (`TitleQuote`) ولوحةُ المفاتيح تُفتح، و«أرسل» يرسله ومعه ما كُتب في `note` — الحقلُ الذي يحمله الخادمُ أصلاً ولم يُملأ قطّ */
  const [picked, setPicked] = useState<SearchTitle | null>(null);
  const sendTitle = useCallback((r: SearchTitle) => {
    haptic.pick();
    setPicked(r);
    setAttach(false);
    setTimeout(() => inputRef.current?.focus(), 120);
  }, []);
  const sendPicked = useCallback(() => {
    const r = picked;
    if (!r || sending) return;
    const note = text.trim();
    setPicked(null);
    setText("");
    setSending(true);
    haptic.pick();
    write<{ done: true }>("/api/v1/me/messages/share", { recipient_id: peer, tmdb_id: r.id, media_type: r.mediaType, title: r.title, poster_path: r.posterPath ?? null, note: note || null } satisfies MsgShareBody)
      .then(() => void queryClient.invalidateQueries({ queryKey: MESSAGES_KEY }))
      .catch((e: unknown) => {
        /* الفشلُ يُرجع العملَ والنصَّ كما كانا */
        setPicked((cur) => cur ?? r);
        setText((cur) => cur || note);
        say(errorText(t, e));
      })
      .finally(() => setSending(false));
  }, [picked, sending, text, peer, say, t, setText]);
  /* 🆕 D-1402 — العارضُ يعرف الرسالةَ كلَّها: صاحبُها ووقتُها وتعليقُها، و«رد…» يقتبسها */
  const [viewer, setViewer] = useState<{ e: MsgEvent; image: MsgImage } | null>(null);

  /** الإرسالُ الواحد — نصٌّ أو صورةٌ بتعليقٍ أو GIF: فقاعةٌ متفائلةٌ فوراً، والفشلُ يسحبها ويُرجع ما كان (`undo`) */
  const deliver = useCallback(
    (ev: MsgEvent, payload: MsgTextBody, undo: () => void, onOk?: () => void) => {
      haptic.pick();
      /* جلبٌ في الطريق بدأ قبل الردّ لا يمحو الفقاعةَ المتفائلة حين يصل */
      void queryClient.cancelQueries({ queryKey: MESSAGES_KEY });
      if (conv) patchConversation(peer, (c) => ({ ...c, events: [...c.events, ev], last_at: ev.created_at }));
      else
        /* 🆕 D-1380 — أوّلُ رسالةٍ تصنع المحادثةَ في الكاش (ويخرج صاحبُها من «ابدأ محادثة») — الخيطُ لا ينتظر جلباً */
        patchKeep<MessagesPayload>(MESSAGES_KEY, (p) => ({
          ...p,
          conversations: [{ person_id: peer, person, events: [ev], last_at: ev.created_at, unread: 0, latest_share_id: "" }, ...p.conversations],
          startable: p.startable.filter((x) => x.id !== peer),
        }));
      setSending(true);
      write("/api/v1/me/messages/text", payload)
        .then(() => {
          onOk?.();
          void queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
        })
        .catch((e: unknown) => {
          /* الفشلُ يُرجع: الفقاعةُ تُسحب وما كُتب أو أُرفق يعود، والسببُ يُقال (D-1179) */
          patchConversation(peer, (c) => ({ ...c, events: c.events.filter((x) => x.id !== ev.id) }));
          undo();
          say(errorText(t, e));
        })
        .finally(() => setSending(false));
    },
    [conv, person, peer, say, t],
  );

  /* 🆕 D-1403 — المقتبَسُ: مختصرُه في الفقاعة المتفائلة (الشكلُ الذي سيعود به من الخادم)، ومعرّفُه للخادم */
  const quoteOf = useCallback((): { ref: MsgReplyRef | null; id: string | null } => {
    const r = replyTo ? replyRefOf(replyTo) : null;
    return { ref: r, id: r ? r.id : null };
  }, [replyTo]);

  const send = useCallback(() => {
    const body = text.trim();
    const image = pic;
    /* الصورةُ ما زالت تُرفع ⇒ «أرسل» ينتظرها (معطّلٌ في الرسم) */
    if ((!body && !image) || (image && !image.path) || sending || (!conv && !person)) return;
    const id = `tmp-${tmp.current++}`;
    const quote = quoteOf();
    const quoted = replyTo;
    const ev: MsgEvent = {
      kind: "reply",
      id,
      mine: true,
      body,
      created_at: new Date().toISOString(),
      dm: true,
      ...(image ? { image: { url: image.local, key: image.local } } : {}),
      ...(quote.ref ? { reply: quote.ref } : {}),
    };
    setText("");
    setPic(null);
    setReplyTo(null);
    deliver(ev, { recipient_id: peer, body, ...(image?.path ? { image_path: image.path } : {}), ...(quote.id ? { reply_to: quote.id } : {}) }, () => {
      setText((cur) => (cur ? cur : body));
      if (image) setPic((cur) => cur ?? image);
      if (quoted) setReplyTo((cur) => cur ?? quoted);
    });
  }, [text, pic, sending, conv, person, peer, deliver, quoteOf, replyTo, setPic, setText]);

  /* 🆕 D-1387 — الـGIF يُرسَل بضغطته (بلا خطوة تأكيد)، ويدخل «الأخيرة» في المنتقي حين يُقبل */
  const sendGif = useCallback(
    (gif: string) => {
      if (!conv && !person) return;
      const quote = quoteOf();
      const quoted = replyTo;
      const ev: MsgEvent = {
        kind: "reply",
        id: `tmp-${tmp.current++}`,
        mine: true,
        body: "",
        gif_id: gif,
        created_at: new Date().toISOString(),
        dm: true,
        ...(quote.ref ? { reply: quote.ref } : {}),
      };
      setReplyTo(null);
      deliver(
        ev,
        { recipient_id: peer, body: "", gif_id: gif, ...(quote.id ? { reply_to: quote.id } : {}) },
        () => {
          if (quoted) setReplyTo((cur) => cur ?? quoted);
        }
      );
    },
    [conv, person, peer, deliver, quoteOf, replyTo],
  );

  /* ——— ⋯: الملفّ · الإخفاء · الحظر ——— */
  /* 🆕 D-1626 — مكانُ ⋯ حين فُتحت */
  const [menu, setMenu] = useState<Anchor | null>(null);
  const dotsRef = useRef<ViewInstance>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);
  /* 🆕 D-1382 — خلفيّةٌ واحدةٌ لكلِّ المحادثات، ومنتقيها من ⋯ */
  const chatBg = useChatBg();
  const [bgSheet, setBgSheet] = useState(false);
  /* 🆕 D-1385 — ارتفاعُ الترويسة: الملصقُ يبدأ تحتها مباشرةً (لا فراغ فوق ولا جزءَ مخفيٌّ خلفها) */
  const [headH, setHeadH] = useState(0);
  /* 🆕 D-1386 — ارتفاعُ خانة الكتابة **بلا لوحة مفاتيح وبسطرٍ واحد**: الملصقُ يُمطّ إلى حافّتها العليا، ولا يتبدّل مقاسُه كلّما
     فُتحت اللوحةُ أو طال النصّ (الحقلُ يكبر فوقه ويغطّيه — ولا يُعاد مطُّه تحت الإصبع) */
  const [dockH, setDockH] = useState(0);
  const [busy, setBusy] = useState(false);
  const name = displayNameOf(person, t.anonymousUser);
  const profile = person && !person.hide_name ? profileHref(person) : null;
  const leaveToInbox = useCallback(() => {
    if (pane) return pane.close();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/messages", params: { from } });
  }, [router, from, pane]);
  const hide = useCallback(() => {
    setMenu(null);
    haptic.pick();
    setBusy(true);
    closing.current = true;
    write("/api/v1/me/messages/hide", { person_id: peer } satisfies MsgPeerBody)
      .then(() => {
        /* T729 — في لوحة الآيباد الصندوقُ ظاهرٌ بجانبها: تسقط المحادثةُ منه فوراً كما في الحذف من الصندوق (`dropHeld`) */
        if (pane) patchKeep<MessagesPayload>(MESSAGES_KEY, (p) => ({ ...p, conversations: p.conversations.filter((c) => c.person_id !== peer) }));
        leaveToInbox();
      })
      .catch((e: unknown) => {
        closing.current = false;
        say(errorText(t, e));
      })
      .finally(() => setBusy(false));
  }, [peer, leaveToInbox, say, t, pane]);
  const block = useCallback(() => {
    setConfirmBlock(false);
    haptic.pick();
    setBusy(true);
    closing.current = true;
    write("/api/v1/me/messages/block", { person_id: peer } satisfies MsgPeerBody)
      .then(() => {
        haptic.success();
        leaveToInbox();
      })
      .catch((e: unknown) => {
        closing.current = false;
        say(errorText(t, e));
      })
      .finally(() => setBusy(false));
  }, [peer, leaveToInbox, say, t]);

  /* ——— لوحةُ المفاتيح: الحشوةُ ما يغطّيه منها أسفلَ الشاشة فعلاً ——— */
  const rootRef = useRef<ViewInstance>(null);
  const kb = useKeyboardInset(rootRef);
  /* 🆕 D-1438 — لوحةُ «+» مكانَ لوحة المفاتيح، و«+» يبدّل بينهما كالواتس. 🆕 D-1440 — إغلاقُها حين تظهر لوحةُ المفاتيح صار في
     `ChatDock`: في بحث GIF/لوبز تبقى اللوحةُ ولوحةُ المفاتيح معاً */
  const closeAttach = useCallback(() => setAttach(false), []);
  const attachRef = useRef(false);
  attachRef.current = attach;
  const toggleAttach = useCallback(() => {
    if (attachRef.current) {
      setAttach(false);
      inputRef.current?.focus();
    } else {
      Keyboard.dismiss();
      setAttach(true);
    }
  }, []);

  /* الأحدثُ أسفل: قائمةٌ مقلوبة — تبدأ من آخر ما قيل ويبقى تحت الإصبع حين يصل جديد.
     🆕 D-1401 — وفاصلُ يومٍ قبل أوّل رسالةٍ من كلِّ يوم («اليوم» · «أمس» · اسمُ اليوم · التاريخ)، بيوم الجهاز */
  const rows = useMemo<Row[]>(() => {
    if (!conv) return [];
    const out: Row[] = [];
    let day = "";
    for (const e of conv.events) {
      const k = dayKeyOf(e.created_at);
      if (k && k !== day) {
        day = k;
        out.push({ type: "day", key: `day-${k}`, label: dayLabelOf(k, t) });
      }
      out.push({ type: "ev", key: keyOf(e), e });
    }
    return out.reverse();
  }, [conv, t]);

  /* ——— 🆕 D-1401 — التحديد: الرسالةُ المؤقّتة (لم تصل الخادمَ) لا تُحدَّد ——— */
  const selecting = selected.length > 0;
  const startSelect = useCallback((e: MsgEvent) => {
    if (e.id.startsWith("tmp-")) return;
    haptic.pick();
    Keyboard.dismiss();
    setSelected((cur) => (cur.includes(keyOf(e)) ? cur : [...cur, keyOf(e)]));
  }, []);
  const toggleSelect = useCallback((e: MsgEvent) => {
    if (e.id.startsWith("tmp-")) return;
    haptic.pick();
    setSelected((cur) => (cur.includes(keyOf(e)) ? cur.filter((k) => k !== keyOf(e)) : [...cur, keyOf(e)]));
  }, []);
  const selectedEvents = useMemo(() => (conv ? conv.events.filter((e) => selected.includes(keyOf(e))) : []), [conv, selected]);
  /* خيطٌ تغيّر تحت التحديد (رسالةٌ أُخفيت) ⇒ يسقط ما لم يعد موجوداً */
  useEffect(() => {
    if (selected.length && selectedEvents.length !== selected.length) setSelected(selectedEvents.map(keyOf));
  }, [selected, selectedEvents]);
  const canCopy = selectedEvents.some((e) => !!copyableOf(e));
  /* الردُّ على رسالةٍ مباشرةٍ واحدة — الردودُ القديمة في خيوط الأعمال والبطاقاتُ لا يُقتبس منها (الهجرة ٢٠٣ على `direct_messages`) */
  const replyable = selectedEvents.length === 1 && selectedEvents[0].kind === "reply" && !!selectedEvents[0].dm && !selectedEvents[0].deleted ? selectedEvents[0] : null;
  const copySelected = useCallback(() => {
    const text = copyTextOf(selectedEvents, (mine) => (mine ? t.convYou : displayNameOf(person, t.anonymousUser)), t);
    if (!text) return;
    void Clipboard.setStringAsync(text)
      .then(() => {
        haptic.success();
        say(t.msgCopied, "success");
      })
      .catch(() => say(t.apiInternal));
    setSelected([]);
  }, [selectedEvents, person, t, say]);
  /* ——— 🆕 D-1441 — الحذف: الرسالةُ المباشرةُ والبطاقتان (عملٌ · قائمة)؛ الردودُ القديمةُ في خيوط الأعمال لا تُحذف فرادى ——— */
  const [delOpen, setDelOpen] = useState(false);
  const canDelete = selectedEvents.length > 0 && selectedEvents.every((e) => !!delKind(e));
  const canAll = canDelete && canUnsend(selectedEvents) && selectedEvents.every((e) => !(e.kind === "reply" && e.deleted));
  const runDelete = useCallback(
    (scope: "me" | "all") => {
      const items = selectedEvents.map((e) => ({ kind: delKind(e)!, id: e.id }));
      const ids = new Set(items.map((i) => i.id));
      setDelOpen(false);
      setSelected([]);
      haptic.pick();
      /* متفائلٌ: «عندي» يزيلها، و«للجميع» يمحو الرسالةَ ويُبقي سطرَها (والبطاقةُ تختفي من الطرفين) */
      patchConversation(peer, (c) => ({
        ...c,
        events:
          scope === "me"
            ? c.events.filter((e) => !ids.has(e.id))
            : c.events.flatMap((e): MsgEvent[] =>
                !ids.has(e.id) ? [e] : e.kind === "reply" ? [{ kind: "reply", id: e.id, mine: e.mine, body: "", created_at: e.created_at, dm: true, deleted: true }] : [],
              ),
      }));
      deleteRemote({ scope, items })
        .then((r) => {
          if (r.refused.length) {
            say(scope === "all" ? t.apiUnsendWindow : t.apiInternal);
            void queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
          }
        })
        .catch((err: unknown) => {
          say(errorText(t, err));
          void queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
        });
    },
    [selectedEvents, peer, say, t],
  );
  const beginReply = useCallback((e: MsgEvent) => {
    setSelected([]);
    setViewer(null);
    setReplyTo(e);
    /* الكتابةُ تبدأ فوراً كالواتس — بعد أن يُغلق العارضُ إن كان مفتوحاً */
    setTimeout(() => inputRef.current?.focus(), 250);
  }, []);

  /* ——— 🆕 D-1403 — لمسةُ الاقتباس تنزل إلى الأصل وتومضه ——— */
  const listRef = useRef<FlatList<Row>>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const jumpTo = useCallback(
    (id: string) => {
      const index = rows.findIndex((r) => r.type === "ev" && r.e.kind === "reply" && r.e.id === id);
      if (index < 0) return;
      listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
      setFlash(`reply-${id}`);
      setTimeout(() => setFlash((f) => (f === `reply-${id}` ? null : f)), 1400);
    },
    [rows],
  );
  const presence = presenceOf(seen.data?.last_seen, t, (iso) => timeAgo(iso, t));
  /* 🆕 T-DM — السحبُ الجانبيّ للأوقات، وآخرُ ما أرسلتُ (سطرُ حالته)، وصورةُ صاحبه عند آخر رسالةٍ من كلِّ دفعة («١٠ أ») */
  const { width: winW } = useWindowDimensions();
  const { swipe, gesture: swipeGesture } = useSwipeTimes(winW);
  const lastMine = useMemo(() => rows.find((r) => r.type === "ev" && r.e.mine)?.key ?? null, [rows]);
  const peerAvatar = person?.hide_name ? null : (person?.avatar_url ?? null);
  const canSend = picked ? !sending : (!!text.trim() || !!pic) && !(pic && !pic.path) && !sending;

  return (
    <View ref={rootRef} style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* 🆕 D-1382 — الخلفيّةُ تحت كلِّ شيء؛ الترويسةُ والحقلُ بسطحهما فوقها، والخيطُ شفّافٌ عليها */}
      <ChatBackdrop bg={chatBg} top={0} bottom={dockH} />
      {/* 🆕 T-DM («١٢ أ») — **الرأسُ شبهُ شفّافٍ فوق الخيط** (كان أسودَ صلباً): الرسائلُ تمرّ تحته فتُرى من خلفه. لونُ الصفحة نفسُه بشفافيّة ٨٦٪
          فيصحّ في «النهاري»؛ والضبابيّةُ الحقيقيّةُ مع أوّل بناءٍ مدفوع (مكتبتُها أصليّة) */}
      <View onLayout={(e) => setHeadH(Math.round(e.nativeEvent.layout.height))} style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 3, paddingTop: pane ? 0 : insets.top, borderBottomWidth: 1, borderBottomColor: tokens.border, backgroundColor: alpha(tokens.bg, 0.86) }}>
        {selecting ? (
          /* 🆕 D-1401 — شريطُ التحديد مكانَ الترويسة كالواتس: رجوعٌ يلغي، والعدد، ثمّ «رد» و«نسخ» */
          <View style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 4 }}>
            <Pressable onPress={() => setSelected([])} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.msgSelectCancel} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
              <BackChevron color={tokens.fg} />
            </Pressable>
            <Text size={17} weight="700" accessibilityLabel={t.msgSelectedCount(selected.length)} style={{ flex: 1, paddingHorizontal: 4 }}>{String(selected.length)}</Text>
            {replyable ? (
              <Pressable onPress={() => beginReply(replyable)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.msgReply} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? tokens.surface2 : "transparent" })}>
                <Icon name="reply" size={21} color={tokens.fg} />
              </Pressable>
            ) : null}
            <Pressable onPress={copySelected} disabled={!canCopy} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.msgCopy} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", opacity: canCopy ? 1 : 0.35, backgroundColor: pressed ? tokens.surface2 : "transparent" })}>
              <Icon name="copy" size={20} color={tokens.fg} />
            </Pressable>
            {/* 🆕 D-1441 — «حذف» بعد «نسخ» كالواتس */}
            <Pressable onPress={() => setDelOpen(true)} disabled={!canDelete} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.msgDelete} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", opacity: canDelete ? 1 : 0.35, backgroundColor: pressed ? tokens.surface2 : "transparent" })}>
              <Icon name="trash" size={20} color={tokens.fg} />
            </Pressable>
          </View>
        ) : (
        <View style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 4 }}>
          {/* T729 — لا رجوعَ للمحادثة في لوحة الآيباد: الشريطُ الواحد فوق اللوحتين يملكه */}
          {pane ? null : (
          <Pressable onPress={back} onLongPress={home} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.convBackAria} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
            <BackChevron color={tokens.fg} />
          </Pressable>
          )}
          {/* الهويّةُ كلُّها — صورةٌ واسمٌ وسطرُ الحضور — بابُ الملفّ (D-767)؛ والمخفيُّ لا صفحةَ له فيبقى نصّاً */}
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Pressable
              disabled={!profile}
              onPress={() => profile && doors.openWeb(profile)}
              accessibilityRole={profile ? "link" : undefined}
              /* الشاراتُ صارت داخل الباب فلا يقرؤها قارئُ الشاشة وحدَها: كلماتُها تُلحق بوصفه — GOLD يغلب PARTNER وPLUS كما تُرسم */
              accessibilityLabel={(() => {
                const base = profile ? t.viewProfileOf(name) : name;
                if (!person || person.hide_name) return base;
                const f = identityFlags(person);
                const words = [f.gold ? t.goldBadge : f.partner ? t.partnerBadge : f.plus ? t.plusBadge : null, f.verified ? t.verifiedBadge : null].filter(Boolean);
                return words.length ? `${base}، ${words.join("، ")}` : base;
              })()}
              style={({ pressed }) => ({ flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4, paddingHorizontal: 4, borderRadius: radius.md, opacity: pressed ? 0.7 : 1 })}
            >
              <Avatar uri={person?.hide_name ? null : person?.avatar_url ?? null} size={34} />
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                {/* 🆕 T991 — **الشارةُ في سطر الاسم** (أحمد ١٢ ديسمبر بلقطتَي norah وsara: «شعار البلس والقولد بالمحادثة» ثمّ «نفذ»): كانت
                    أختاً للباب في الصفّ (D-773ب) فتتوسّط ارتفاعَ السطرين وتقع على «آخر ظهور» فتقصّه. الآن بجانب الاسم كما في قائمة الرسائل
                    والملفّ، وسطرُ الحضور تحتهما بعرضه. الشارةُ هنا لا تُلمس (لا `onGold`) فلا يتنازع لمسُها وبابُ الملفّ — ولهذا كان D-773ب */}
                {/* `NameRow`: الشارةُ في آخر الاسم بخطّ الاسم نفسِه (T627) — «KHALID» في الواجهة العربية شارتُه على يمينه كما في القائمة */}
                <NameRow name={name}>
                  <Text size={14} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{person ? name : ""}</Text>
                  {person && !person.hide_name ? <IdentityBadges flags={identityFlags(person)} nameSize={14} /> : null}
                </NameRow>
                {presence ? <Text size={12} muted numberOfLines={1}>{presence}</Text> : null}
              </View>
            </Pressable>
          </View>
          <Pressable
            ref={dotsRef}
            onPress={() => {
              haptic.pick();
              measureAnchor(dotsRef.current, setMenu);
            }}
            disabled={!conv}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t.moreMenuTitle}
            style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="dots" size={18} color={tokens.muted} />
          </Pressable>
        </View>
        )}
      </View>

      {!conv && person ? (
        /* 🆕 D-1380 — خيطٌ لم يبدأ: دعوةٌ لا فراغ، أو سطرُ الإغلاق حين لا يقبل صاحبُه رسائل */
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6, padding: 24, paddingTop: headH + 24 }}>
          <Icon name={canMsg === false ? "lock" : "comment"} size={26} color={tokens.muted} />
          <Text size={14} weight="700" style={{ textAlign: "center" }}>{canMsg === false ? t.msgNotAcceptingOf(name) : t.convSayHi(name)}</Text>
          {canMsg === false ? null : <Text size={12} muted style={{ textAlign: "center" }}>{t.convSayHiSub}</Text>}
        </View>
      ) : !conv ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, paddingTop: headH + 24 }}>
          {q.isError || fresh.isError ? (
            <>
              <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
              <Button label={t.errorRetry} onPress={() => void q.refetch()} />
            </>
          ) : (
            <ActivityIndicator color={tokens.accent} />
          )}
        </View>
      ) : (
        <GestureHandlerRootView style={{ flex: 1 }}>
        <GestureDetector gesture={swipeGesture}>
        <FlatList
          ref={listRef}
          /* 🆕 D-1438 — لمسُ المحادثة أو سحبُها يغلق لوحةَ «+» */
          onTouchStart={() => attachRef.current && setAttach(false)}
          inverted
          data={rows}
          keyExtractor={(r) => r.key}
          extraData={`${selected.join(",")}|${flash ?? ""}|${peerAvatar ?? ""}|${lastMine ?? ""}`}
          renderItem={({ item, index }) =>
            item.type === "day" ? (
              <DayChip label={item.label} />
            ) : (
              <Bubble
                e={item.e}
                swipe={swipe}
                /* الخيطُ مقلوب: الأحدثُ أوّلاً، فآخرُ رسالةٍ من دفعته هي التي ليس قبلها في المصفوفة رسالةٌ منه */
                avatar={item.e.mine ? undefined : index > 0 && rows[index - 1].type === "ev" && !(rows[index - 1] as Extract<Row, { type: "ev" }>).e.mine ? "slot" : { uri: peerAvatar }}
                status={item.key === lastMine}
                peerName={name}
                selecting={selecting}
                selected={selected.includes(item.key)}
                flash={flash === item.key}
                onSelect={startSelect}
                onToggle={toggleSelect}
                onQuote={jumpTo}
                onTitle={doors.openTitle}
                onPath={doors.openPath}
                onList={doors.openList}
                onImage={(e, image) => {
                  Keyboard.dismiss();
                  setViewer({ e, image });
                }}
                onImageFail={refreshLinks}
              />
            )
          }
          onScrollToIndexFailed={(info) => {
            /* الأصلُ خارجَ ما رُسم بعد: يُقرَّب بمتوسّط الارتفاع ثمّ يُعاد الطلب */
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
            setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }), 300);
          }}
          contentContainerStyle={{ paddingHorizontal: PAGE_PAD, paddingVertical: 16 }}
          /* T-DM — الرأسُ فوق الخيط: أعلى الخيط (ذيلُه في القائمة المقلوبة) يُفسح له فلا تختفي أقدمُ رسالةٍ تحته */
          ListFooterComponent={<View style={{ height: headH }} />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          initialNumToRender={16}
          windowSize={11}
        />
        </GestureDetector>
        </GestureHandlerRootView>
      )}

      {/* 🆕 D-1380 — الحقلُ في كلِّ محادثة، وفي خيطٍ لم يبدأ ما لم يقفل صاحبُه الخاص */}
      {conv || (person && canMsg !== false) ? (
        <ChatDock
          text={text}
          onText={setText}
          pic={pic}
          onClearPic={() => setPic(null)}
          quote={
            picked ? (
              <TitleQuote title={picked.title} kind={picked.mediaType} poster={picked.poster ?? null} onClear={() => setPicked(null)} />
            ) : replyTo && replyRefOf(replyTo) ? (
              <ReplyQuote r={replyRefOf(replyTo)!} peerName={name} onClear={() => setReplyTo(null)} />
            ) : null
          }
          placeholder={picked ? t.msgAddNote : undefined}
          inputRef={inputRef}
          kb={kb}
          bottomInset={insets.bottom}
          sending={sending}
          canSend={canSend}
          onAttach={toggleAttach}
          attach={attach}
          onAttachClose={closeAttach}
          onImage={() => void pickImage()}
          onGif={sendGif}
          onLoopz={sendTitle}
          onSend={picked ? sendPicked : send}
          onRestingHeight={setDockH}
        />
      ) : null}

      {viewer ? (
        <PhotoViewer
          image={viewer.image}
          who={viewer.e.mine ? t.convYou : name}
          at={viewer.e.created_at}
          caption={viewer.e.kind === "reply" ? viewer.e.body : ""}
          onClose={() => setViewer(null)}
          onReply={viewer.e.kind === "reply" && viewer.e.dm && !viewer.e.id.startsWith("tmp-") && (conv || person) ? () => beginReply(viewer.e) : undefined}
          onToast={(m) => say(m)}
        />
      ) : null}

      {menu ? (
        /* 🆕 D-1626 — تنسدل من ⋯ في الرأس (`DropMenu`) لا من أسفل الشاشة؛ والحظرُ يبقى بتأكيده في الوسط («٢أ») */
        <DropMenu
          anchor={menu}
          onClose={() => setMenu(null)}
          rows={[
            ...(profile ? [{ key: "profile", icon: "people" as const, label: t.viewProfileOf(name), tone: "accent" as const, onPress: () => { setMenu(null); doors.openWeb(profile); } }] : []),
            { key: "bg", icon: "palette", label: t.chatBgTitle, tone: "accent", onPress: () => { setMenu(null); setBgSheet(true); } },
            { key: "hide", icon: "eye-off", label: t.convHide, onPress: hide },
            { key: "block", icon: "close", label: t.blockOption, tone: "danger", tint: true, divider: true, onPress: () => { setMenu(null); setConfirmBlock(true); } },
          ]}
        />
      ) : null}

      {bgSheet ? (
        <ChatBgSheet
          onClose={() => setBgSheet(false)}
          onPlus={() => {
            setBgSheet(false);
            doors.openWeb("/plus");
          }}
        />
      ) : null}

      {confirmBlock ? (
        /* الحظرُ من داخل المحادثة يُخفي الخيطَ أيضاً (`BlockConfirmSheet` ⇐ `hideConversation`) — تأكيدٌ وسطيّ لأنّه لا يُتراجع عنه بضغطة */
        <Sheet title={t.blockConfirmTitle} onClose={() => setConfirmBlock(false)} placement="center">
          <Text size={13} muted style={{ lineHeight: 20, marginBottom: 16 }}>{t.blockConfirmBody}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label={t.cancelLabel} variant="ghost" onPress={() => setConfirmBlock(false)} />
            <View style={{ flex: 1 }}>
              <Button label={t.blockConfirmButton} variant="danger" onPress={block} />
            </View>
          </View>
        </Sheet>
      ) : null}

      {delOpen ? <DeleteSheet count={selectedEvents.length} canAll={canAll} onMe={() => runDelete("me")} onAll={() => runDelete("all")} onClose={() => setDelOpen(false)} /> : null}
      {busy || doors.leaving ? (
        <View pointerEvents="auto" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={tokens.accent} />
        </View>
      ) : null}
      <ToastHost hostRef={toastHost} bottom={insets.bottom + 84} />
    </View>
  );
}

/** 🆕 T-DM — لونٌ بشفافيّة (`#rrggbb` ⇐ `#rrggbbaa`)؛ صيغةٌ أخرى تبقى كما هي */
export function alpha(hex: string, a: number): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}` : hex;
}

/** 🆕 D-1401 — فاصلُ اليوم: شارةٌ صغيرةٌ وسطَ الخيط فوق أوّل رسالةٍ منه */
export function DayChip({ label }: { label: string }) {
  const { tokens } = useApp();
  return (
    <View style={{ alignSelf: "center", marginVertical: 8, paddingHorizontal: 11, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: tokens.surface }}>
      <Text size={12} muted>{label}</Text>
    </View>
  );
}

/** 🆕 D-1401 — حالةُ رسالتي: ساعةٌ وهي تُرسل · ✓ وصلت الخادم · ✓✓ قرأها صاحبُها — ورسالةُ الطرف الآخر بلا علامة */
function tickOf(e: MsgEvent): "clock" | "check-line" | "check-double" | null {
  if (!e.mine) return null;
  if (e.id.startsWith("tmp-")) return "clock";
  if (typeof e.read !== "boolean") return null;
  return e.read ? "check-double" : "check-line";
}

/**
 * 🆕 D-1401 — الوقتُ في زاوية الفقاعة كالواتس: سطرٌ صغيرٌ باهت (١١ مقابل ١٤ للنصّ) في الزاوية السفلى من جهة نهاية
 * الكلام، **ويُحجز له مكانٌ في آخر سطرٍ** بمسافاتٍ لا تنكسر (`NBSP`) فلا يركب على النصّ؛ وإن لم يتّسع السطرُ نزلت
 * الكلمةُ الأخيرةُ ومسافاتُها معاً فصار الوقتُ تحتها.
 */
function Meta({ e, onDark }: { e: MsgEvent; onDark?: boolean }) {
  const { t, tokens } = useApp();
  const tick = tickOf(e);
  const ink = onDark ? "#fff" : tokens.fg;
  const label = tick === "check-double" ? t.msgRead : tick === "check-line" ? t.msgDelivered : tick === "clock" ? t.msgSending : undefined;
  return (
    <View accessible accessibilityLabel={label ? `${clockOf(e.created_at, t)} · ${label}` : clockOf(e.created_at, t)} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
      <Text size={11} color={ink} style={{ opacity: onDark ? 0.95 : 0.55 }}>{clockOf(e.created_at, t)}</Text>
      {tick ? (
        <View style={{ opacity: onDark ? 0.95 : tick === "check-double" ? 1 : 0.55 }}>
          <Icon name={tick} size={tick === "clock" ? 11 : 14} color={ink} />
        </View>
      ) : null}
    </View>
  );
}
/** مكانُ الوقت في آخر السطر: عرضُ الساعة والعلامة بمسافاتٍ لا تنكسر */
function metaPad(e: MsgEvent, t: ReturnType<typeof useApp>["t"]): string {
  const n = Math.ceil(clockOf(e.created_at, t).length * 1.6) + (tickOf(e) ? 5 : 0) + 2;
  return "\u00A0".repeat(n);
}
/** جهةُ الوقت: نهايةُ الكلام — يسارُ العربيّ ويمينُ الإنجليزيّ أيّاً كانت لغةُ الواجهة (`start`/`end` منطقيّتان فتُقلبان في RTL) */
function metaSide(body: string): { end: number } | { start: number } {
  /* T-RTL — جهةُ الفقاعة نفسُها (`Text chat` ⇐ `contentIsRtl`)، وإلّا وقع الوقتُ فوق آخر سطرٍ في «Dexter حلو مره» */
  const rtl = contentIsRtl(body) ?? I18nManager.isRTL;
  return rtl === I18nManager.isRTL ? { end: 10 } : { start: 10 };
}

/** 🆕 D-1407 — صورةٌ فشلت ⇒ المحادثةُ تُجلب بروابطَ موقَّعةٍ جديدة؛ مرّةً كلَّ عشر ثوانٍ مهما فشل من صور (لا عاصفةَ طلبات) */
let linksAt = 0;
function refreshLinks() {
  if (Date.now() - linksAt < 10_000) return;
  linksAt = Date.now();
  void queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
}

/** فقاعةٌ واحدة: عملٌ مُشارَك (بطاقة) · قائمة · ردٌّ نصّيّ — والملاحظةُ فقاعةٌ تحت البطاقة (`ConvBubble`) */
export function Bubble({
  e,
  peerName,
  selecting,
  selected,
  flash,
  onSelect,
  onToggle,
  onQuote,
  onTitle,
  onList,
  onImage,
  onImageFail,
  mentions,
  onMention,
  onPath,
  swipe,
  avatar,
  status,
  above,
  who,
}: {
  e: MsgEvent;
  peerName: string;
  selecting: boolean;
  selected: boolean;
  flash: boolean;
  onSelect: (e: MsgEvent) => void;
  onToggle: (e: MsgEvent) => void;
  onQuote: (id: string) => void;
  onTitle: (kind: "tv" | "movie", id: number) => void;
  onList: (id: string) => void;
  onImage: (e: MsgEvent, img: { url: string; key: string }) => void;
  /** صورةٌ لم تُرسم ⇒ روابطُ جديدةٌ للمحادثة (الرابطُ موقَّعٌ مؤقّت) */
  onImageFail: () => void;
  /** 🆕 D-1436 — في القروب: أسماءُ الأعضاء (صغيرة) — `@اسم` منهم يُرسم مميّزاً ولمستُه تفتح ملفَّه */
  mentions?: ReadonlySet<string>;
  onMention?: (username: string) => void;
  /** 🆕 D-1439 — رابطُ لوبز في رسالة: المسارُ يُفتح بالشاشة الأصليّة */
  onPath?: (path: string) => void;
  /** 🆕 T-DM (أحمد ١١ ديسمبر «١٠ أ») — المحادثةُ الثنائيّة: الوقتُ خارج الفقاعة يظهر بالسحب الجانبيّ (`swipe` مقدارُ السحب)؛ القروبُ بلا هذا كما كان */
  swipe?: SharedValue<number>;
  /** 🆕 T-DM — صورةُ صاحب الرسالة بجانب آخر رسالةٍ من دفعته (`uri`)، وفراغُها في باقي الدفعة (`slot`) كي تصطفّ الفقاعات */
  avatar?: { uri: string | null } | "slot";
  /** 🆕 T-DM — آخرُ رسالةٍ أرسلتُها: سطرُ حالتها («قرأها ✓✓») ظاهرٌ تحتها دائماً — إخفاءُ الأوقات لا يُخفي القراءة */
  status?: boolean;
  /** 🆕 T-DM (القروب «١٣ أ») — ما يعلو الفقاعةَ وينزاح معها (اسمُ المرسل الملوّن فوق أوّل رسالةٍ من دفعته) */
  above?: React.ReactNode;
  /** 🆕 T-DM — اسمُ مرسل هذه الرسالة لقارئ الشاشة (في القروب يختلف عن `peerName` الذي هو اسمُ صاحب الاقتباس) */
  who?: string;
}) {
  const { t, tokens } = useApp();
  const tabUI = useTabletUI();
  const swiped = !!swipe;
  /* 🆕 D-1436 — `@عضو` بوزنٍ أثقل ومسطَّر، بلون النصّ نفسِه (على فقاعتي الذهبيّة لونُ التمييز لا يُقرأ). مقاطعُ `Text` داخل
     `Text`: كلُّ مقطعٍ يأخذ خطَّ حروفه (عربيّ/لاتينيّ) كالنصّ الكامل */
  /* 🆕 D-1439 — الروابطُ تُلمس (أحمد ١٦ أكتوبر: «إذا أحد رسل رابط لازم يكون لونه أزرق وأقدر أفتحه»): أزرقُ مسطّرٌ في فقاعات
     الآخرين، وفي فقاعتي الذهبيّة بلون نصّها مسطّراً («٣ أ» — الأزرقُ على الذهبيّ لا يُقرأ). 🆕 D-1443 — الرسمُ صار في
     `richText.tsx` يقرؤه النقاشُ أيضاً */
  const bodyOf = (str: string): React.ReactNode =>
    richNodes(str, { size: MSG_SIZE, weight: "500", chat: true, color: e.mine ? tokens.onBubbleMine : tokens.fg, linkColor: tokens.info, mentions, onMention, onPath });
  /* نسبةُ الصورة من الصورة نفسِها حين تُحمَّل — قبلها ٤:٣ */
  const [ratio, setRatio] = useState(4 / 3);
  /*
   * 🆕 D-1407 (لقطةُ أحمد ١٥ أكتوبر، أوّلُ فتحٍ لبناء 82): صورتان بقيتا مربّعاً أسود — ذاكرةُ الصور مُسحت بعد التحديث
   * (`imageCacheGuard`) فنزلت الصورُ كلُّها معاً، وفشلت رسمةٌ ولم يكن بعدها شيء. الآن: الفشلُ الأوّلُ يطلب روابطَ جديدة ويعيد
   * المحاولة وحدَه، والثاني يُظهر «إعادة التحميل» مكانَ السواد — لمستُه تعيد الدورة.
   */
  const [fails, setFails] = useState(0);
  const [attempt, setAttempt] = useState(0);
  /* 🆕 T753 — على الآيباد الفقاعةُ ٤٤٠ أقصاها (r2-msg-a): ٨٠٪ من لوح المحادثة بالعرض سطرٌ بنحو ٨٠٠ نقطة */
  const { tablet } = useLayout();
  const side = { alignSelf: e.mine ? ("flex-end" as const) : ("flex-start" as const), maxWidth: tablet ? 440 : ("80%" as const), marginVertical: 3 };
  /* 🆕 D-1401 — اللمسةُ في وضع التحديد تضيف/تزيل؛ والضغطةُ الطويلةُ تبدأ التحديد — على الفقاعة كلِّها وعلى بطاقاتها */
  const tap = (open: () => void) => () => (selecting ? onToggle(e) : open());
  const hold = () => onSelect(e);
  const quote =
    e.kind === "reply" && e.reply ? (
      <View style={{ marginBottom: 6 }}>
        <ReplyQuote r={e.reply} peerName={peerName} onPress={tap(() => e.reply && e.reply.kind !== "gone" && onQuote(e.reply.id))} />
      </View>
    ) : null;
  const textBubble = (body: string, withMeta0: boolean, withQuote = false) => {
    const withMeta = withMeta0 && !swiped;
    return (
    <View style={{ borderRadius: 18, paddingHorizontal: 14, paddingTop: withQuote ? 6 : 7, paddingBottom: 7, backgroundColor: e.mine ? tokens.bubbleMine : tokens.surface2, alignSelf: e.mine ? "flex-end" : "flex-start", minWidth: withQuote ? 180 : undefined }}>
      {withQuote ? quote : null}
      <Text size={MSG_SIZE} weight="500" chat color={e.mine ? tokens.onBubbleMine : tokens.fg} style={{ lineHeight: MSG_LINE }}>{bodyOf(withMeta ? body + metaPad(e, t) : body)}</Text>
      {withMeta ? (
        <View style={[{ position: "absolute", bottom: 6 }, metaSide(body)]}>
          <Meta e={e} />
        </View>
      ) : null}
    </View>
    );
  };

  let inner: React.ReactNode;
  /* 🆕 D-1441 — حذفها صاحبُها للجميع: سطرٌ خافتٌ مائلٌ بإطارٍ متقطّع مكانَها (لا لونُ صاحبها — لم يبق محتوى)، كالواتس */
  if (e.kind === "reply" && e.deleted) {
    inner = (
      <View style={side}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Icon name="trash" size={13} color={tokens.muted} />
          <Text size={14} muted style={{ fontStyle: "italic" }}>{e.mine ? t.msgDeletedMine : t.msgDeleted}</Text>
        </View>
      </View>
    );
  } else if (e.kind === "reply" && (e.gif_id || e.image)) {
    const img = e.image ?? null;
    const w = 234;
    inner = (
      <View style={[side, { maxWidth: w + 6 }]}>
        <Pressable
          onPress={tap(() => img && onImage(e, img))}
          onLongPress={hold}
          delayLongPress={300}
          accessibilityRole={img ? "imagebutton" : undefined}
          accessibilityLabel={img ? t.msgPickImage : "GIF"}
          style={{ padding: 3, borderRadius: 16, backgroundColor: e.mine ? tokens.bubbleMine : tokens.surface2 }}
        >
          {quote ? <View style={{ padding: 3, paddingBottom: 0, maxWidth: w }}>{quote}</View> : null}
          <View>
            {e.gif_id ? (
              <View style={{ width: 220, height: 165, borderRadius: 13, overflow: "hidden", backgroundColor: tokens.surface }}>
                <GifImage id={e.gif_id} />
              </View>
            ) : img ? (
              <View>
                <Image
                  key={`${img.key}:${attempt}`}
                  source={{ uri: img.url, cacheKey: img.key }}
                  onLoad={(ev) => {
                    const { width, height } = ev.source;
                    if (width > 0 && height > 0) setRatio(Math.max(0.6, Math.min(2, width / height)));
                    setFails(0);
                  }}
                  onError={() => {
                    setFails((n) => n + 1);
                    if (fails === 0) {
                      onImageFail();
                      setAttempt((a) => a + 1);
                    }
                  }}
                  style={{ width: w, aspectRatio: ratio, borderRadius: 13, backgroundColor: tokens.surface }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                {fails >= 2 ? (
                  <Pressable
                    onPress={() => {
                      setFails(0);
                      onImageFail();
                      setAttempt((a) => a + 1);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t.msgImageReload}
                    style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: "center", justifyContent: "center", gap: 6 }}
                  >
                    <Icon name="repeat" size={20} color={tokens.fg} />
                    <Text size={12} weight="700" color={tokens.fg}>{t.msgImageReload}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {/* بلا تعليق: الوقتُ على الصورة نفسِها في شريطٍ غامقٍ صغير — لا يصغّرها سطرٌ تحتها */}
            {!e.body && !swiped ? (
              <View style={{ position: "absolute", bottom: 7, end: 7, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 9, backgroundColor: "rgba(0,0,0,0.5)" }}>
                <Meta e={e} onDark />
              </View>
            ) : null}
          </View>
          {e.body ? (
            <View>
              <Text size={MSG_SIZE} weight="500" chat color={e.mine ? tokens.onBubbleMine : tokens.fg} style={{ lineHeight: MSG_LINE, paddingHorizontal: 11, paddingTop: 6, paddingBottom: 6, maxWidth: w }}>
                {bodyOf(swiped ? e.body : e.body + metaPad(e, t))}
              </Text>
              {swiped ? null : (
              <View style={[{ position: "absolute", bottom: 6 }, metaSide(e.body)]}>
                <Meta e={e} />
              </View>
              )}
            </View>
          ) : null}
        </Pressable>
      </View>
    );
  } else if (e.kind === "reply") {
    inner = (
      <Pressable onPress={selecting ? () => onToggle(e) : undefined} onLongPress={hold} delayLongPress={300} style={side}>
        {textBubble(e.body, true, !!e.reply)}
      </Pressable>
    );
  } else {
    const card = (onPress: () => void, art: React.ReactNode, title: string, sub: string) => (
      <Pressable
        onPress={tap(onPress)}
        onLongPress={hold}
        delayLongPress={300}
        accessibilityRole="link"
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: 16, borderWidth: 1, borderColor: tokens.border, backgroundColor: pressed ? tokens.surface2 : tokens.surface, minWidth: 180 })}
      >
        {art}
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text size={14} weight="700" numberOfLines={1}>{title}</Text>
          <Text size={12} muted>{sub}</Text>
        </View>
      </Pressable>
    );
    const art = (child: React.ReactNode) => (
      /* 🆕 T778 — ملصقُ بطاقة العمل ٦٤ على الآيباد (كان ٤٠) — مراجعةُ الأحجام */
      <View style={{ width: tabUI ? 64 : 40, aspectRatio: 2 / 3, borderRadius: radius.sm, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>{child}</View>
    );
    /* البطاقةُ بلا ملاحظة: الوقتُ سطرٌ صغيرٌ تحتها من جهة صاحبها */
    const tail = e.note ? (
      <Pressable onPress={selecting ? () => onToggle(e) : undefined} onLongPress={hold} delayLongPress={300}>
        {textBubble(e.note, true)}
      </Pressable>
    ) : swiped ? null : (
      <View style={{ alignSelf: e.mine ? "flex-end" : "flex-start", paddingHorizontal: 6 }}>
        <Meta e={e} />
      </View>
    );
    if (e.kind === "list") {
      inner = (
        <View style={[side, { gap: 4 }]}>
          {card(() => onList(e.list_id), art(<Icon name="list" size={15} color={tokens.muted} />), e.list_name ?? "—", e.item_count ? `${t.convListBadge} · ${t.personWorksCount(e.item_count)}` : t.convListBadge)}
          {tail}
        </View>
      );
    } else {
      const poster = posterFor(e.poster_path, tabUI ? 64 : 40);
      inner = (
        <View style={[side, { gap: 4 }]}>
          {card(
            () => onTitle(e.media_type, e.tmdb_id),
            art(poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="film" size={13} color={tokens.muted} />),
            e.title ?? "—",
            e.media_type === "tv" ? t.typeSeries : t.typeMovie,
          )}
          {tail}
        </View>
      );
    }
  }
  /* 🆕 D-1401 — المحدَّدةُ يتلوّن سطرُها كلُّه كالواتس (لونُ التطبيق خفيفاً)؛ والأصلُ الذي نزل إليه الاقتباسُ يومض مثلَه */
  if (swipe) {
    /* 🆕 T-DM — الصورةُ في طرف الفقاعة الخارجيّ (أوّلُ ابنٍ في صفٍّ يبدأ من جهة الواجهة)، والقارئُ الآليّ يسمع الوقتَ والحالةَ مع الرسالة:
       العمودُ المكشوفُ بالسحب لا يبلغه من لا يسحب */
    const tick = tickOf(e);
    const state = tick === "check-double" ? t.msgRead : tick === "check-line" ? t.msgDelivered : tick === "clock" ? t.msgSending : null;
    const what = e.kind === "reply" ? (e.deleted ? (e.mine ? t.msgDeletedMine : t.msgDeleted) : e.body || (e.gif_id ? "GIF" : t.msgPickImage)) : e.kind === "list" ? (e.list_name ?? "") : (e.title ?? "");
    const a11y = [e.mine ? t.convYou : (who ?? peerName), what, clockOf(e.created_at, t), state].filter(Boolean).join("، ");
    return (
      <Pressable
        onPress={selecting ? () => onToggle(e) : undefined}
        onLongPress={hold}
        delayLongPress={300}
        accessibilityLabel={a11y}
        accessibilityState={selecting ? { selected } : undefined}
        style={{ marginHorizontal: -PAGE_PAD, paddingHorizontal: PAGE_PAD, paddingVertical: 2, backgroundColor: selected || flash ? `${tokens.accent}2e` : "transparent" }}
      >
        <SwipeTime e={e} swipe={swipe} />
        <SwipeRow swipe={swipe}>
          {avatar ? (
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
              {avatar === "slot" ? <View style={{ width: AVATAR_DM }} /> : <Avatar uri={avatar.uri} size={AVATAR_DM} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                {above}
                {inner}
              </View>
            </View>
          ) : (
            inner
          )}
        </SwipeRow>
        {status && state ? (
          <View style={{ alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, marginTop: 2 }}>
            <Text size={11} muted>{state}</Text>
            {tick ? <Icon name={tick} size={tick === "clock" ? 11 : 13} color={tick === "check-double" ? tokens.accent : tokens.muted} /> : null}
          </View>
        ) : null}
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={selecting ? () => onToggle(e) : undefined}
      onLongPress={hold}
      delayLongPress={300}
      accessibilityState={selecting ? { selected } : undefined}
      style={{ marginHorizontal: -PAGE_PAD, paddingHorizontal: PAGE_PAD, paddingVertical: 2, backgroundColor: selected || flash ? `${tokens.accent}2e` : "transparent" }}
    >
      {inner}
    </Pressable>
  );
}

/* ——— 🆕 T-DM (أحمد ١١ ديسمبر: «إخفاء الوقت وإظهاره في حال التمرير على النص المرسل مثل الواتس» — «١٠ أ») ———
   سحبٌ جانبيٌّ واحدٌ على المحادثة كلِّها (`useSwipeTimes`) يقرؤه كلُّ صفّ: الفقاعاتُ تنزاح نحو بداية الواجهة حتّى `REVEAL`، وعمودُ
   الأوقات في طرفها الآخر يظهر تحتها ثمّ يعود كلُّ شيءٍ بنابضٍ عند رفع الإصبع. الصفُّ لا يسمع اللمسَ بنفسه (لا إيماءةَ لكلّ صفّ) */
const REVEAL = 62;
const AVATAR_DM = 26;
/** اتّجاهُ الانزياح: نحو بداية الواجهة (يمينٌ في العربيّة) فيتكشّف طرفُ النهاية حيث رسائلي */
const SHIFT_SIGN = I18nManager.isRTL ? 1 : -1;
function SwipeRow({ swipe, children }: { swipe: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: swipe.value * SHIFT_SIGN }] }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}
function SwipeTime({ e, swipe }: { e: MsgEvent; swipe: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, swipe.value / (REVEAL * 0.7)) }));
  return (
    <Reanimated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[{ position: "absolute", end: 4, bottom: 6, alignItems: "center" }, style] /* بلا عرضٍ ثابت: «11:45 PM ✓✓» والخطُّ المكبَّر لا ينكسران سطرين — مراجعةُ الوكيل */}
    >
      <Meta e={e} />
    </Reanimated.View>
  );
}
/**
 * الإيماءةُ نفسُها: تبدأ أفقيّةً بعد ١٢ نقطة وتفشل إن سبقها العمودُ (فيمضي تمريرُ الخيط)، ولا تبدأ من حافّة الشاشة (٢٤ نقطة) حيث
 * رجوعُ النظام. تفعيلُها يلغي الضغطةَ المطوّلة الجارية، فالتحديدُ والسحبُ لا يجتمعان
 */
export function useSwipeTimes(width: number) {
  const swipe = useSharedValue(0);
  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .manualActivation(true)
        .onTouchesDown((ev, m) => {
          const p = ev.changedTouches[0];
          if (!p) return;
          if (p.absoluteX < 24 || p.absoluteX > width - 24) {
            m.fail();
            return;
          }
          x0.value = p.absoluteX;
          y0.value = p.absoluteY;
        })
        .onTouchesMove((ev, m) => {
          const p = ev.allTouches[0];
          if (!p) return;
          const dx = (p.absoluteX - x0.value) * SHIFT_SIGN;
          const dy = Math.abs(p.absoluteY - y0.value);
          if (dy > 10 && dy > Math.abs(dx)) m.fail();
          else if (dx > 12) m.activate();
          else if (dx < -12) m.fail();
        })
        .onUpdate((ev) => {
          swipe.value = Math.max(0, Math.min(REVEAL, ev.translationX * SHIFT_SIGN));
        })
        .onFinalize(() => {
          swipe.value = withSpring(0, { damping: 20, stiffness: 260 });
        }),
    [width, swipe, x0, y0],
  );
  return { swipe, gesture };
}

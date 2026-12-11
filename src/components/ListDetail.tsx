"use client";

import Link from "next/link";
import Image from "next/image";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteList,
  renameList,
  reorderList,
  setListKind,
  setListPlaylist,
  setSavedListPlaylist,
  toggleInList,
  saveList,
  likeList,
} from "@/lib/actions";
import { posterUrl } from "@/core/media";
import { profileHref } from "@/core/people";
import { tap } from "@/lib/haptics";
import { toast, flashError } from "@/lib/toast";
import { getDict, num, type Locale } from "@/core/i18n";
import { webWords } from "./webWords";
import { chipClass } from "./ui/controls";
import { Icon, type IconName } from "./Icon";
import type { ListItem, ListKind } from "@/lib/data";
import type { TitleState } from "@/lib/libState";
import { StatusThread } from "./StatusThread";
import { BackCrumb } from "./BackButton";
import { Logo } from "./Logo";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { buttonClass } from "./ui/Button";
import { HEADER_ICON } from "./ui/controls";
import { QuickAdd } from "./QuickAdd";
import { RailScroll } from "./RailScroll";
import { ListInviteBanner, ListMembersRow } from "./ListMembers";
import type { ListMember } from "@/core/contracts/library";
/* ⚖️ 🆕 **ورقةُ الترتيب خرجت إلى ملفِّها** (D-567): صفوفُ المفضّلة
   في البروفايل تحتاجها أيضاً — **وهي هنا خمسون سطراً من رياضيّات
   سحبٍ لا تُنسخ** (القاعدة ٣/D-145). */
import { ReorderSheet, listItemKey as keyOf } from "./ReorderSheet";
import dynamic from "next/dynamic";
/* الورقةُ تُحمَّل عند أوّل فتحٍ لا مع الصفحة (نمطُ TitleSearchSheet في
   الشريط السفليّ): لا تُرسم إلا بضغطةٍ، فشحنُها مع أوّل رسمةٍ ثمنٌ بلا
   قارئ — و`ssr: false` لأن لا HTML لها قبل الضغطة. */
const ShareListSheet = dynamic(() => import("./ShareListSheet").then((m) => m.ShareListSheet), { ssr: false });
/* الورقةُ تُحمَّل عند أوّل فتحٍ لا مع الصفحة (نمطُ TitleSearchSheet في
   الشريط السفليّ): لا تُرسم إلا بضغطةٍ، فشحنُها مع أوّل رسمةٍ ثمنٌ بلا
   قارئ — و`ssr: false` لأن لا HTML لها قبل الضغطة. */
const ListCoverSheet = dynamic(() => import("./ListCoverSheet").then((m) => m.ListCoverSheet), { ssr: false });

type Dict = ReturnType<typeof getDict>;

/** الأرقام لاتينية في اللغتين (D-015) */
const NUMBERED: ListKind[] = ["ranked", "watch_order"];

/**
 * صفحة القائمة الواحدة.
 *
 * القائمة ثلاثة أنواع لا نوعٌ واحد: مجموعةٌ لا ترتيب لها، وقائمةٌ مرتّبة،
 * وترتيبُ مشاهدة. النوع هو ما يمنح الرقم على الملصق معناه — ولذلك لا رقم
 * على قائمةٍ عادية أصلاً.
 *
 * والأفعال كلّها انتقلت إلى قائمة النقاط الثلاث: كان القلم يعيش في الترويسة
 * والحذف في شبكة القوائم فقط، فصار للاسم بابان وللحذف بابٌ بعيد. بابٌ واحد
 * لكل فعل: تسمية، نوع، ترتيب، حذف.
 *
 * والترتيب لا يجري إلا داخل ورقة «أعد الترتيب»: السحب في الشبكة نفسها كان
 * سيتنازع مع التمرير ومع فتح العمل، وفصلُ الوضع يجعل كل لمسةٍ في مكانها
 * تعني شيئاً واحداً.
 */
export function ListDetail({
  brandPlus = false,
  listId,
  name,
  subtitle,
  isPublic,
  kind,
  smart = null,
  smartSource = null,
  openShare = false,
  items,
  badges,
  ratings,
  isOwner,
  owner,
  locale,
  initialSaved,
  cover,
  reviews,
  reviewsSlot,
  libState,
  initialPlaylist,
  likes,
  initialLiked,
  initialSavedPlaylist,
  saves,
  members = [],
  myMembership = null,
  canInvite = false,
  meId = null,
}: {
  /** 🆕 تجربةُ Loopz+ (D-773ب) — `isPlus || isPartner` عند المستدعي */
  brandPlus?: boolean;
  /** 🆕 249 — عددُ المعجبين لخانة ♥ (القلبُ صار إعجاباً منفصلاً عن الحفظ) — الغيابُ صفر */
  likes?: number;
  /** 🆕 249 — «أأعجبتني؟» — `null`/غائبٌ لزائرٍ بلا حساب أو لصاحبها فالقلبُ ساكن */
  initialLiked?: boolean | null;
  /** 🆕 234 — القائمةُ المشتركة: أعضاؤها (صاحبُها أوّلاً، والمعلّقون لصاحبها وحدَه) — `[]` لقائمةٍ لم تُشارَك */
  members?: ListMember[];
  /** 🆕 234 — عضويّتي: «pending» ⇒ الدعوةُ فوق القائمة · «active» ⇒ أضيف وأحذف (٣أ) */
  myMembership?: "active" | "pending" | null;
  /** 🆕 234 — «+ ادعُ» لصاحبها: ليست ذكيّةً ولا من قوائم لوبز */
  canInvite?: boolean;
  meId?: string | null;
  listId: string;
  name: string;
  subtitle: string | null;
  isPublic: boolean;
  kind: ListKind;
  /**
   * 🆕 **القائمةُ الذكيّة** (D-823) — **نصُّ استعلامِ شرطها، أو `null`**.
   * **وقيمةٌ واحدةٌ تحمل معنيين عمداً**: **«أهي ذكيّة» و«أين شرطُها»** —
   * **ورايةٌ منفصلةٌ عن الشرط تفترقان يوماً** (D-462: حقلٌ واحد، كاتبٌ
   * واحد). **والقائمةُ تُقرأ ولا تُحرَّر**: **زرُّ إضافةٍ في قائمةٍ تملأ
   * نفسَها زرٌّ لا أثرَ له** (D-346)، **وحذفُ عملٍ منها يعود عند أوّل
   * فتحة** — **وهو أسوأُ من منعه** (D-217).
   */
  smart?: string | null;
  /** 🆕 D-876: مصدرُ الشرط — **يقرّر جملةَ التفسير وبابَ التعديل** (اكتشف أم المكتبة) */
  smartSource?: "catalog" | "library" | null;
  /** 🆕 D-952 — تُفتح ورقةُ الإعلان/المشاركة من أوّل رسمة (`?share=1`، بابُ التطبيق) */
  openShare?: boolean;
  items: ListItem[];
  /**
   * 🆕 D-995 — **شارةُ العنصر رقمٌ يفرضه المصدر لا رتبتُه** (طلبُ أحمد بلقطة: «في ليست الجوائز
   * تظهر مرقّمة ١ ٢ ٣، أبغى أرقّمها بتاريخ الجائزة ٢٠٢٥ ٢٠٢٤…»): لقوائم الجوائز الخريطةُ
   * `tmdbId → سنةُ الفوز` من `awardWinners`؛ فالشارةُ سنةٌ، والغيابُ يعيد الرتبةَ. القائمةُ
   * تبقى `ranked` (الترتيبُ بالسنة تنازليّاً كما تُبنى)، فكلُّ ما سواها كما هو.
   */
  badges?: Record<string, number>;
  ratings: Record<string, number>;
  isOwner: boolean;
  /**
   * 🆕 **تثبيتُ «يرشّحها لوبز»** (D-349) — **يُرسم للإداريّ وحدَه**:
   * `undefined` تعني «لستُ إداريّاً» فلا زرّ. **والحارسُ الحقيقيُّ
   * `am_admin()` في جسم دالّة القاعدة** (D-011/D-193).
   */
  /** صاحب القائمة — يُمرَّر حين يفتحها غيرُه. قائمةٌ بلا صاحبٍ ظاهرٍ
      مجهولةُ المصدر، ومن أخفى اسمه يصل هنا فارغاً فلا يُنسب شيء */
  owner?: {
    /** 🆕 معرّفُه — بابُ ملفِّه حين لا اسمَ مستخدمٍ له (D-655) */
    id?: string | null;
    nickname: string | null;
    username: string | null;
    avatar: string | null;
  } | null;
  locale: Locale;
  /** حالة الحفظ لغير المالك (D-068) — الغياب يعني زائراً بلا حساب فلا زرّ */
  initialSaved?: boolean | null;
  /** غلافُ القائمة (D-208) — يُعرض لكل من يفتحها، ولا يبدّله إلا صاحبها.
      الغيابُ (أو هجرةٌ لم تُشغَّل بعد) يعني صفحةً كما كانت بالضبط */
  cover?: {
    backdrop: string | null;
    tmdbId?: number | null;
    mediaType?: "tv" | "movie" | null;
  } | null;
  /** 🆕 خلاصةُ التقييم لسطر الرأس (D-332) — الغيابُ يعني قائمةً خاصّة
      أو صفحةً لا تعرض التقييمات فلا رقم */
  reviews?: { avg: number | null; count: number } | null;
  /** 🆕 **قسمُ التقييمات تبويباً** (D-333، طلبُ أحمد: «أبغاها شي يشبه
      صفحة العمل — تبويب قائمة الأفلام وتبويب التعليقات»). يُرسم في
      الصفحة ويُمرَّر جاهزاً — **والغيابُ يعني شبكةً بلا تبويبات** كما
      كانت (قائمةٌ خاصّة أو زائرٌ بلا حساب). */
  reviewsSlot?: React.ReactNode;
  /**
   * ⚖️ 🆕 **حالةُ كلِّ عملٍ عندك لا بولياناً واحداً** (D-542، طلبُ أحمد
   * بلقطةٍ للقائمة: «البوسترات في اللستات حطّ تحتها خط الأخضر والأزرق
   * بحيث أعرف موجود عندي أو لا وهل شاهدته أو لا»).
   *
   * **كان `Record<string, boolean>` يجيب سؤالاً واحداً** («عندك؟»)
   * **لأن قارئَه كان زرَّ «+» وحدَه** (D-495). **والسؤالان الآن
   * أربعة** — وهي بعينها حقولُ `TitleState` التي يقرؤها كلُّ رفٍّ في
   * التطبيق (D-322). **ونداءُ `getLibState` هو النداءُ نفسُه**، **وما
   * كان يُرمى بعد قراءة `added` صار يُسلسَل كلُّه**: لا استعلامَ زائد.
   *
   * **يُحسب في الصفحة مرّةً للقائمة كلِّها ويُسلسَل** (D-205): **ولو
   * سأل كلُّ ملصقٍ عن نفسه لصارت القائمةُ خمسةَ عشرَ استعلاماً.**
   * **والغيابُ يعني نداءً سقط** — فلا خيطَ ولا زرّ (D-063).
   */
  libState?: Record<string, TitleState>;
  /** 🆕 رايةُ قائمة التشغيل (D-505) — الغيابُ يعني هجرةً لم تُشغَّل فلا صفّ */
  initialPlaylist?: boolean | null;
  /** عددُ من حفظها (D-677) — 🆕 T599 يعود في الصفّ بجوار علامة الحفظ (أحمد ٢٦ نوفمبر: «يظهر عدد الي حفظوها») */
  saves?: number;
  /** 🆕 **رايةُ تشغيلي على المحفوظة** (D-674/١٤٩) — لغير المالك؛
      `null` = زائرٌ بلا حساب فلا مفتاح */
  initialSavedPlaylist?: boolean | null;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  /* حفظ القائمة مرجعاً حيّاً — متفائلٌ مع تراجُع (D-007) */
  const [saved, setSaved] = useState(initialSaved ?? false);
  /* 🆕 249 — **والمعلنةُ وحدَها**: سياستا `list_saves` و`list_likes` تشترطان `is_public`،
     فعضوُ قائمةٍ خاصّةٍ مشترَكة (٢٣٤) كان يرى ♥ و«احفظ» يتراجعان بخطأ عند كلِّ ضغطة —
     وزرٌّ يفشل عند الضغط وعدٌ كاذب (D-217). وهو شرطُ `can_save` في واجهة التطبيق حرفاً. */
  const canSave = isPublic && !isOwner && initialSaved !== undefined && initialSaved !== null;
  /* 🆕 249 — الإعجابُ منفصلٌ عن الحفظ (أحمد ١٩ نوفمبر ٢٠٢٦): متفائلٌ مع تراجُع كأخيه، وشرطُه شرطُه */
  const [liked, setLiked] = useState(!!initialLiked);
  const canLike = canSave && initialLiked !== undefined && initialLiked !== null;
  const likeCount = Math.max(0, (likes ?? 0) + (liked ? 1 : 0) - (initialLiked ? 1 : 0));
  const saveCount = Math.max(0, (saves ?? 0) + (saved ? 1 : 0) - (initialSaved ? 1 : 0));
  /* 🆕 249 — **نداءٌ واحدٌ في الطريق لكلِّ مفتاح**: ضغطاتٌ سريعةٌ متتالية كانت تُطلق
     «أعجب/ألغِ/أعجب» معاً، **وإن وصلت بغير ترتيبها خالف الخادمُ ما تراه** — فالضغطةُ
     أثناء الطلب تُهمَل حتى يعود. */
  const likeBusy = useRef(false);
  const saveBusy = useRef(false);
  function toggleLike() {
    if (likeBusy.current) return;
    likeBusy.current = true;
    const next = !liked;
    tap(next ? [12, 30] : 8);
    setLiked(next);
    likeList(listId, next)
      .catch((e) => {
        setLiked(!next);
        flashError((e as Error).message);
      })
      .finally(() => {
        likeBusy.current = false;
      });
  }
  /* 🆕 رايةُ قائمة التشغيل (D-505) — متفائلةٌ مع تراجُع كالحفظ سواء.
     ⚖️ 🆕 **ولغير المالك رايتُه على صفِّ حفظه** (D-674/D-677): **حالةٌ
     واحدةٌ وكاتبان لأن المالكَ اثنان** — `setListPlaylist` لقائمتك
     و`setSavedListPlaylist` لمحفوظتك. */
  const [playlist, setPlaylist] = useState(
    isOwner ? !!initialPlaylist : !!initialSavedPlaylist,
  );
  function togglePlaylist() {
    const next = !playlist;
    tap(next ? [12, 30] : 8);
    setPlaylist(next);
    (isOwner ? setListPlaylist : setSavedListPlaylist)(listId, next)
      .then(() => toast(next ? t.listPlaylistOnToast : t.listPlaylistOffToast))
      .catch((err) => {
        setPlaylist(!next);
        flashError((err as Error).message);
      });
  }

  function toggleSave() {
    if (saveBusy.current) return;
    saveBusy.current = true;
    const next = !saved;
    tap(next ? [12, 30] : 8);
    setSaved(next);
    saveList(listId, next)
      /* ↩️ T915 (أحمد ١١ ديسمبر) — **الحفظُ يضيفها موقوفةً** ولا يقلب رايةَ التشغيل (كان T599 يقلبها مع الحفظ، كمسار
         `/api/v1/lists/save` الذي رجع عنه أيضاً): يشغّلها بنفسه من مفتاح «تشغيل». وإلغاءُ الحفظ يحذف الصفَّ فتنطفئ معه */
      .then(() => {
        if (!next) setPlaylist(false);
      })
      /* رسالة الحفظ تحمل باب الوجهة (تدقيق 8 Aug م٣-١): «حفظت وما
         حصلتها» كان قابلية اكتشاف لا عطلاً — القسم يسكن أسفل /lists.
         الزر يأخذك إليه فلا تبحث (نمط زرّ «افتح» في D-074) */
      .then(() =>
        toast(
          next ? t.listSavedToast : t.listUnsavedToast,
          next
            ? {
                tone: "success",
                /* الوجهة تبويب الليستات في المكتبة — بيت القوائم المحفوظة
                   (طلب أحمد: المكتبة لا صفحة منفصلة) */
                action: { label: t.openMyLists, run: () => router.push("/library?filter=list") },
              }
            : undefined,
        ),
      )
      .catch((e) => {
        setSaved(!next);
        flashError((e as Error).message);
      })
      .finally(() => {
        saveBusy.current = false;
      });
  }
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState<
    "menu" | "rename" | "type" | "reorder" | "delete" | "share" | "cover" | null
  >(openShare ? "share" : null);
  /* الترتيب المحليّ يسبق الخادم: بعد «تمّ» تتبدّل الأرقام في اللحظة نفسها،
     ثم يلحق `router.refresh()` بالتأكيد. الانتظار كان سيجعل أهم لحظةٍ في
     الميزة تبدو معطّلة نصف ثانية. */
  const [order, setOrder] = useState<string[] | null>(null);

  /* 🆕 **«أضف الكل»** (D-495) — **ولا حالةَ تفاؤليّةٍ هنا**: الفعلُ
     يمسّ خمسةَ عشرَ ملصقاً لا واحداً، **وقلبُها كلَّها قبل الجواب
     يجعل الفشلَ يتراجع عن خمسةَ عشرَ شيئاً أمام العين.** فالانتظارُ
     ظاهرٌ في الزرّ، **والتجديدُ بعده يقلب علاماتِ الملصقات من الحقيقة.** */
  const visible = useMemo(() => {
    /* T450 — سقطت الإضافاتُ المتفائلة مع ورقة البحث: الإضافةُ صارت صفحةً تعود إلى هنا بعد الحفظ */
    const live = items.filter((i) => !removed.has(keyOf(i)));
    if (!order) return live;
    const rank = new Map(order.map((k, i) => [k, i]));
    return [...live].sort((a, b) => (rank.get(keyOf(a)) ?? 1e9) - (rank.get(keyOf(b)) ?? 1e9));
  }, [items, removed, order]);

  /* ⚖️ 🆕 **`startWatching` وزرُّها حُذفا** (D-681، حكمُ أحمد: «احذف
     ستارت واتشينغ») — **نقضٌ صريحٌ لـD-538 بيد صاحب تصميمها**: مفتاحُ
     التشغيل في شريط الحال (D-674) هو طريقُ «تابِع المشاهدة» الآن،
     وأزرارُ «+» على الملصقات باقيةٌ لعملٍ بعينه. */

  const numbered = NUMBERED.includes(kind);
  /* 🔑 **وصاحبُ القائمة الذكيّة مالكٌ لا محرّر** — **شرطٌ واحدٌ يُشتقّ
     منه كلُّ منعٍ** (D-145)، **ولا يُكتب `!smart` في ستّة مواضعَ تُنسى
     واحدةٌ منها.** */
  /* 🆕 234 — والعضوُ الفعّالُ يضيف ويحذف (٣أ) — الترتيبُ والتحريرُ في قائمة النقاط لصاحبها وحدَه */
  const canEditItems = (isOwner || myMembership === "active") && !smart;
  const sharedRow = members.filter((m) => m.role !== "pending").length > 1;
  const avatarOf = new Map(members.map((m) => [m.id, m.avatar]));


  function remove(it: ListItem) {
    setRemoved((prev) => new Set(prev).add(keyOf(it)));
    start(async () => {
      try {
        await toggleInList({
          listId,
          tmdbId: it.tmdb_id,
          mediaType: it.media_type,
          title: it.title ?? "",
          posterPath: it.poster_path,
          add: false,
        });
        router.refresh();
      } catch (e) {
        flashError((e as Error).message);
      }
    });
  }


  /* الزرّ نفسه في موضعين — الترويسة وحالةُ الفراغ — فوصفتُه هنا مرّةً
     واحدة (قاعدة D-145) */
  const addButton = (
    <button
      type="button"
      onClick={() => {
        tap(8);
        /* 🆕 T450 — **«أضف أعمالاً» صفحةُ الاختيار نفسُها** (`/lists/new?add=`): دفعةٌ من الملصقات بضغطةٍ
           واحدة بدل بحثٍ يُضيف عملاً واحداً ويُغلق */
        router.push(`/lists/new?add=${listId}`);
      }}
      className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent px-3 py-1.5 text-14 font-semibold text-[color:var(--on-accent)] hover:brightness-110 active:scale-95 transition"
    >
      <Icon name="plus" size={14} strokeWidth={2.2} />
      {t.listAddTitles}
    </button>
  );

  /* 🆕 R266 — حصيلةُ «تقدّمك» من حالة المكتبة التي تحملها البلاطاتُ أصلاً — والتالي أوّلُ عملٍ لم تشاهده بترتيب القائمة */
  const watchedCount = libState ? visible.filter((it) => libState[keyOf(it)]?.watched).length : 0;
  const nextUp = libState ? (visible.find((it) => !libState[keyOf(it)]?.watched) ?? null) : null;
  /* 🆕 T599 — وجهةُ «ابدأ/أكمل المشاهدة»: أوّلُ ما لم يُكمَل، و«أكمل» متى شوهد منها شيء */
  const started = watchedCount > 0;
  const startTarget = nextUp ? { href: nextUp.media_type === "movie" ? `/movie/${nextUp.tmdb_id}` : `/show/${nextUp.tmdb_id}` } : null;
  const w = webWords(locale);
  const [unseenOnly, setUnseenOnly] = useState(false);

  return (
    <div>
      {/* 🆕 R266 — **صفحةُ القائمة على الحاسوب عمودان** (أحمد ١٨ نوفمبر — «ب»): الرأسُ والأعمالُ (شبكةٌ خمسةً في الصفّ بدل
          الرفّ) في العمود العريض، وبجانبه عمودٌ ثابتٌ فيه تقدّمُك في القائمة وصفُّ الحفظ والآراء ومفتاحُ «تابِع المشاهدة»
          والآراء — في القوائم الطويلة تبقى أمامك وأنت تنزل. وتحت ١٢٨٠ كما كان حرفاً (الغلافان بلا صنفٍ هناك). */}
      <div className="desk:grid desk:grid-cols-[minmax(0,1fr)_340px] desk:items-start desk:gap-x-10">
      <div className="min-w-0">
      {/* 🗑️ **وشريطُ الغلاف داخل الصفحة سقط** (D-848، حكمُ أحمد
          بلقطة: «الهيدر تبع اللسته إذا دخلت اللسته يطلع فوق وهذا غلط،
          احذفه ما يحتاج يكون هنا يكفي في الخارج»).

          🔑 **والحجّةُ أنّ الغلافَ وجهُ القائمة لا محتواها**: **وجهٌ
          يُعرَف به الشيءُ من بين أشباهه** — **وأنت داخلَه فقد عرفتَه.**
          **وهو باقٍ حيث يعمل**: أرضيّةَ بطاقة القائمة في صفِّ
          «القوائم» وفي المكتبة والمجتمع (`ListCardShell`).

          📏 **والثمنُ الذي كان يُدفع مقيسٌ**: `aspect-[16/9]` بعرض
          الشاشة — **أكثرُ من ثلث الشاشة الأولى قبل أن يُقرأ اسمُ
          القائمة** — **وصفحةٌ عن أعمالٍ تفتح على صورةٍ ليست عملاً
          منها.** (D-437: أوّلُ ما يُرى في صفحةٍ يجب أن يكون سببَ
          فتحها.)

          ⚠️ **وباب الغلاف باقٍ في قائمة النقاط**: **يُختار من هنا
          ويُرى هناك** — **ولا فعلٌ فقد بابَه** (D-030). */}
      {/* ⚖️ 🆕 **ترويسةُ الصفحة بتصميم D-681**: رجوعٌ في الطرف،
          **الشعارُ وسطاً**، والمشاركةُ والنقاطُ في الطرف الآخر — وشريطُ
          التطبيق مخفيٌّ (`chromeRules`) **فترويسةٌ واحدةٌ لا اثنتان**
          (حجّةُ D-643 حرفاً). **وزرُّ «أضف أعمالاً» انتقل إلى قائمة
          النقاط** — الترويسةُ ترويسةُ اللقطة، **والبابُ باقٍ في القائمة
          وفي حالة الفراغ** (D-167 لا تُنقض: بابان قائمان). */}
      {/* 🔴 D-685: الصفُّ كان يبدأ من صفر الشاشة فركب شريطَ حالة iOS —
          **وموضعُ الترويسة يُشتقّ من `--safe-top` لا يُفترض** (قاعدة
          D-561، وهندسةُ `SettingsHeader` حرفاً: `-mt-6` تُبطل حشوةَ
          الصفحة ثم `--safe-top` يبني فوق النتوء) */}
      <div className="-mx-4 px-4 -mt-6 pt-[calc(var(--safe-top)+0.5rem)] pb-2 mb-2 flex items-center gap-2 min-h-11">
        <BackCrumb label={t.listsTitle} fallback="/library?filter=list" />
        <span className="flex-1 grid place-items-center" aria-hidden>
          {/* 🆕 **والشعارُ يتبع خطّةَ القارئ** (D-773ب): صاحبُ البلس
              والبارتنر يرى `Loopz+` هنا كما يراه في الشريط والرئيسيّة
              — **والعلامةُ لا تختلف من صفحةٍ إلى صفحة.** */}
          {/* ⚖️ 🆕 **والمقاسُ صار مقاسَ الشريط** (D-848، بلاغُ أحمد
              بلقطةٍ محوَّطة على هذا الصفِّ: «الصفّ اللي أنا محدّده طالع
              صغير»).
              📏 **والمقيسُ أنّ هذا الصفَّ وحدَه كان دون كلِّ ترويسةٍ
              في التطبيق**: **الشعارُ ٢٦ حيث هو ٤٤ في `Navbar`**،
              **وصندوقُ الأيقونة ٣٦ حيث هو ٤٤** (`headerIconControl`،
              وهو رقمُ أحمد نفسُه في D-543: «مساحة اللمس ٤٤×٤٤»)،
              **والرمزُ ١٦ حيث هو ١٨** (`HEADER_ICON`).
              🔑 **وهذا الصفُّ يحلُّ محلَّ شريط التطبيق في هذه الصفحة**
              (`chromeRules` تخفيه — D-643: ترويسةٌ واحدةٌ لا اثنتان) —
              **فبديلُ الشريط يجب أن يكون بمقاس الشريط**، **وإلّا انكمشت
              العلامةُ عند كلِّ دخولٍ إلى قائمة.**
              ⚠️ **والشكلُ لم يُمسّ**: الدائرةُ المحدودةُ باقيةٌ كما
              هي — **الذي تغيّر ثلاثةُ أرقامٍ صارت أرقامَ إخوتها.** */}
          <Logo size={44} plus={brandPlus} />
        </span>
        {(isOwner || isPublic) && (
          <button
            type="button"
            onClick={() => {
              tap(8);
              setSheet("share");
            }}
            aria-label={t.listShare}
            title={t.listShare}
            aria-haspopup="dialog"
            className="shrink-0 -m-1 p-1 grid place-items-center"
          >
            <span className="grid place-items-center w-11 h-11 rounded-full border border-border bg-surface text-muted transition active:scale-95 hover:border-accent hover:text-foreground">
              <Icon name="share" size={HEADER_ICON} />
            </span>
          </button>
        )}
        {isOwner && (
          <button
            type="button"
            onClick={() => {
              tap(8);
              setSheet("menu");
            }}
            aria-label={t.listMenu}
            aria-haspopup="dialog"
            className="shrink-0 -m-1 p-1 grid place-items-center"
          >
            <span className="grid place-items-center w-11 h-11 rounded-full border border-border bg-surface text-muted transition active:scale-95 hover:border-accent hover:text-foreground">
              <Icon name="dots" size={HEADER_ICON} />
            </span>
          </button>
        )}
      </div>

      {/* 🆕 234 — **الدعوةُ فوق القائمة** (٢أ) */}
      {myMembership === "pending" && (
        <ListInviteBanner
          listId={listId}
          owner={{ name: members.find((m) => m.role === "owner")?.name ?? t.anonymousUser, avatar: members.find((m) => m.role === "owner")?.avatar ?? null }}
          locale={locale}
        />
      )}
      <h1 className="text-22 leading-tight font-bold break-words mb-1.5">{name}</h1>

      {/* الوصف امتدادٌ للاسم لا منافسٌ له: نصف وزنه ولونٌ خافت وسطران على
          الأكثر ثم قصّ. وحين لا وصف لا يبقى فراغه — لا هامش ولا عنصر أصلاً */}
      {subtitle && (
        <p className="mt-2 text-14 font-normal leading-snug text-muted line-clamp-2 max-w-[46ch]">
          {subtitle}
        </p>
      )}

      {/* 🆕 T599 — **زرُّ الغلاف كالتطبيق** (أحمد «١ب»): «احفظ» لمن لم يحفظ، وبعد الحفظ «ابدأ المشاهدة» ثمّ «أكمل المشاهدة» —
          أوّلُ عملٍ لم تُكمله بترتيب القائمة. وللزائر بلا حساب لا زرّ: الحفظُ يفتح ورقةَ الدخول من علامة الصفّ */}
      {canSave && (!saved || startTarget) ? (
        <div className="mt-4">
          {!saved ? (
            <button type="button" onClick={toggleSave} className={buttonClass({ variant: "primary", size: "md" })}>
              <Icon name="bookmark" size={18} />
              {t.listSave}
            </button>
          ) : startTarget ? (
            <Link href={startTarget.href} className={buttonClass({ variant: "primary", size: "md" })}>
              <Icon name="play" size={18} />
              {started ? t.continueWatching : t.listStartWatching}
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* 🆕 **وسطرٌ يقول لماذا لا يوجد زرُّ إضافة** (D-823 · D-063:
          الغيابُ يُكتب غياباً): **قائمةٌ بلا «أضف» وبلا تفسيرٍ تُقرأ
          معطوبةً** — **وهي مملوءةٌ بشرطها لا معطّلة.**
          **والرابطُ يفتح الشرطَ نفسَه في «اكتشف»**: **من أراد تعديله
          يعدّله حيث بُني** — **ولا ورقةَ فلاترَ ثانيةً بلغةٍ ثانية**
          (D-145). */}
      {smart && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-12 text-muted">
          <Icon name="sparkle-star" size={13} className="shrink-0 text-accent" />
          <span>
            {smartSource === "library"
              ? locale === "en"
                ? "Fills itself from your library — nothing is added by hand."
                : "تمتلئ وحدَها من مكتبتك — لا يُضاف إليها شيءٌ يدويّاً."
              : locale === "en"
                ? "Fills itself from the Loopz catalogue — nothing is added by hand."
                : "تمتلئ وحدَها من كتالوج Loopz — لا يُضاف إليها شيءٌ يدويّاً."}
          </span>
          {/* 🆕 **وللمالك يحمل الرابطُ `edit`** (D-875): **فيفتح البابَ الذي
              بُني فيه الشرطُ في وضع التعديل وزرُّ «حدِّث» جاهز** — **اكتشف
              للكتالوج، وورقةُ أدوات المكتبة للمكتبة** (D-876) — **ولغيره
              الشرطُ للاطّلاع وحدَه**، **وشرطُ مكتبةٍ لا يُطّلع عليه في مكتبة
              غيرك** فلا رابطَ له. */}
          {/* 🆕 T454 — **لصاحبها: «عدّل الشرط» في صفحة «قائمة جديدة» نفسِها** (مكتبةً كانت أو كتالوجاً)، ولغيره «افتحه
              في اكتشف» لشرطِ الكتالوج وحدَه */}
          {isOwner && (
            <Link href={`/lists/new?edit=${listId}`} className="text-accent hover:opacity-80 transition">
              {locale === "en" ? "Edit the rule" : "عدّل الشرط"}
            </Link>
          )}
          {smartSource !== "library" && (
            <Link href={`/news?${smart}`} className="text-accent hover:opacity-80 transition">
              {locale === "en" ? "Open in Discover" : "افتحه في اكتشف"}
            </Link>
          )}
        </p>
      )}

      {/* نسبة القائمة إلى صاحبها: صفٌّ واحدٌ تحت الوصف يظهر لغير المالك
          وحده. من أخفى اسمه لا اسم له هنا ولا رابط — القرار محفوظٌ في
          SQL لا في هذا السطر (D-011) */}
      {/* 🆕 **وصفُّ الصاحب يحمل «أضف الكل» في طرفه** (D-495، طلبُ أحمد:
          «فوق في نفس سطر لوبز أقصى اليمين خيار أضف اللستة تو واتش»).
          **ولماذا هذا الصفّ لا صفُّ الأزرار فوقه**: ذاك صفُّ القائمة
          نفسِها (حفظٌ ومشاركة)، **وهذا فعلٌ على محتواها** — والفرقُ
          يُقرأ من الموضع قبل أن يُقرأ من الاسم.
          **والصفُّ يُرسم إن وُجد أحدُهما**: قائمةٌ بلا صاحبٍ ظاهر
          تحتفظ بزرّها، **وزرٌّ يختفي لأن اسماً غاب عطلٌ لا ترتيب.** */}
      {/* 🆕 234 — **الشكلُ «أ»**: القائمةُ المشتركةُ تضع أعضاءها في خانة صاحبها، و«+ ادعُ» في طرفها لصاحبها */}
      {(sharedRow || canInvite) && (
        <ListMembersRow listId={listId} name={name} members={members} canInvite={canInvite} isOwner={isOwner} meId={meId} locale={locale} />
      )}
      {!sharedRow && !isOwner && owner && (owner.nickname || owner.username) && (
        <div className="flex items-center gap-2 mt-3.5">
          {owner && (owner.nickname || owner.username) && (
            <>
              <span className="relative w-6 h-6 rounded-full overflow-hidden bg-surface-2 border border-border shrink-0">
                {owner.avatar ? (
                  <Image src={owner.avatar} alt="" fill sizes="24px" className="object-cover" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-muted">
                    <Icon name="people" size={12} />
                  </span>
                )}
              </span>
              {profileHref(owner) ? (
                <Link
                  href={profileHref(owner)!}
                  className="text-12 text-muted hover:text-foreground transition min-w-0 truncate"
                >
                  {owner.nickname || `@${owner.username}`}
                </Link>
              ) : (
                <span className="text-12 text-muted min-w-0 truncate">{owner.nickname}</span>
              )}
            </>
          )}

          {/* ⚖️ 🆕 **وزرُّ «ابدأ المشاهدة» حُذف** (D-681، حكمُ أحمد:
              «احذف ستارت واتشينغ») — **نقضٌ صريحٌ لـD-538/D-495 بيد
              صاحبهما**: مفتاحُ التشغيل في شريط الحال (D-674) صار
              الطريقَ إلى «تابِع المشاهدة»، وأزرارُ «+» على الملصقات
              باقيةٌ لمن أراد عملاً بعينه. */}
        </div>
      )}

      {/* ⚖️ 🆕 **صفُّ التعريف كلماتٍ لا رقائق** (D-677، تصميمُه:
          «🎬 15 titles · ☰ Watch order · 🌐 Public list»): رمزٌ وكلمةٌ
          لكلِّ صفة — **والرقاقةُ لبوسُ فعلٍ لا صفة** (D-217)، فبقيت
          لمفتاح العلانية وحدَه لأنه زرٌّ يقلبها.
          **ورقاقةُ التقييم غادرت إلى شريط الحال** (أدناه). */}
      <div className="flex items-center flex-wrap gap-x-3 gap-y-2 mt-3.5 mb-4">
        <span className="inline-flex items-center gap-1.5 text-12 text-muted">
          <Icon name="film" size={14} className="text-accent" />
          {t.listCount(visible.length)}
        </span>
        {numbered && (
          <span className="inline-flex items-center gap-1.5 text-12 text-muted">
            <Icon name="list" size={14} className="text-accent" />
            {kind === "ranked" ? t.listTypeRanked : t.listTypeWatch}
          </span>
        )}
        {isOwner ? (
          <button
            type="button"
            onClick={() =>
              start(async () => {
                try {
                  await renameList(listId, name, !isPublic);
                  router.refresh();
                } catch (e) {
                  flashError((e as Error).message);
                }
              })
            }
            disabled={pending}
            className={`text-12 px-2 py-0.5 rounded-full border transition disabled:opacity-50 ${
              isPublic
                ? "border-accent/50 bg-accent/10 text-accent"
                : "border-border text-muted hover:border-accent/50"
            }`}
            title={t.listPublicHint}
          >
            {isPublic ? t.listPublic : t.listPrivate}
          </button>
        ) : (
          isPublic && (
            <span className="inline-flex items-center gap-1.5 text-12 text-muted">
              <Icon name="eye" size={14} className="text-accent" />
              {t.listOwnerOther}
            </span>
          )
        )}
        {/* 🆕 233 — **المصدرُ صفةٌ لا فعل** فيجلس هنا كلمةً برمزها (D-677)، **والضغطةُ تفتح الأصل** */}
        {sharedRow && (
          <span className="inline-flex items-center gap-1.5 text-12 text-muted">
            <Icon name="people" size={14} className="text-accent" />
            {t.listShared}
          </span>
        )}
      </div>


      {/* ⚖️ 🆕 **صفحةٌ واحدةٌ بلا تبويبات** (D-678، حكمُ أحمد على
          المنشور: «من الداخل سيء، نفّذه مثل التصميم بدون تبويب
          التعليقات — كلها في صفحة وحدة») — **نقضٌ صريحٌ لتبويبَي
          D-333 بيد صاحبهما**: الأعمالُ رفٌّ أفقيٌّ مرقَّمٌ كلقطته،
          **ثمّ شريطُ الحال، ثمّ الآراءُ تحتَه مباشرة.**
          ⚠️ **والرفُّ الأفقيُّ ثمنُه مُعلَن**: قائمةُ مئةِ عملٍ تُقرأ
          بالتمرير الأفقيِّ وحدَه — **وهو حكمُه بعد أن رأى الشبكةَ
          ورفضها.** */}
      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16">
          <p className="text-sm text-muted text-center">{t.listItemsEmpty}</p>
          {/* والبابُ في حالة الفراغ أيضاً: هنا يقف من لا يملك شيئاً
              يفعله غيرَ الإضافة — فالنصّ وحده كان يتركه واقفاً */}
          {canEditItems && addButton}
        </div>
      ) : (
        /* 🆕 **`RailScroll` لا حاويةٌ خاصّة** (D-943، طلبُ أحمد بلقطةِ «Top 250
           Shows»: «حطّ سهم يمين ويسار لتحريك الأفلام الظاهرة»): كان الرفُّ
           `overflow-x-auto` عارياً — **وقائمةُ مئتين وخمسين عملاً تُقرأ بالسحب
           وحدَه على سطح المكتب** (ثمنُ D-678 المُعلَن، وقد استُحقّ). الحاويةُ
           المشتركةُ هي التي تحمل السهمين في «القوائم المرتّبة» والمقاطع
           (`RankedRail` · `TrailerRail`) — **وسهمان يُرسمان مرّةً ثانيةً عائلةٌ
           ثانية** (القاعدة ٣). على الجوال تختفي والسحبُ كما كان. */
        <>
        <div className="desk:hidden">
        <RailScroll prevLabel="السابق / Previous" nextLabel="التالي / Next">
          {visible.map((it, i) => (
            <div key={keyOf(it)} className="w-[126px] sm:w-[150px] shrink-0 snap-start">
              <PosterTile
                item={it}
                n={badges?.[keyOf(it)] ?? (numbered ? i + 1 : null)}
                rating={ratings[keyOf(it)] ?? null}
                canRemove={canEditItems}
                onRemove={() => remove(it)}
                /* 🆕 234 — صورةُ من أضافه (٥أ) — في المشتركة وحدَها */
                addedBy={sharedRow && it.added_by ? (avatarOf.get(it.added_by) ?? null) : undefined}
                /* **زرُّ «+» على الملصق** (D-495): `undefined` تعني
                   «لا زرّ» — للزائر بلا حساب، **ولصاحب القائمة**
                   الذي تسكن زاويتُه علامةُ الإزالة (D-205). */
                quickAdd={
                  libState && !isOwner
                    ? { added: !!libState[keyOf(it)]?.added, locale }
                    : undefined
                }
                /* 🆕 **وخيطُ الحالة لصاحب القائمة أيضاً** (D-542) */
                state={libState?.[keyOf(it)]}
                t={t}
              />
            </div>
          ))}
        </RailScroll>
        </div>
        {/* 🆕 R266 — الشبكةُ على الحاسوب: البلاطةُ نفسُها (`PosterTile`) برقمها وزرّها وخيطِ حالتها — العرضُ وحده يتغيّر */}
        {libState && watchedCount > 0 && watchedCount < visible.length ? (
          /* 🆕 R272 — «لم أشاهدها» على الحاسوب: تُخفي ما شاهدته من الشبكة ويبقى رقمُ ترتيبه كما هو — رقاقاتُ العائلة نفسِها */
          <div className="hidden desk:flex items-center gap-1.5 mb-3">
            <button type="button" aria-pressed={!unseenOnly} onClick={() => setUnseenOnly(false)} className={chipClass(!unseenOnly, "sm")}>
              {w.listAllItems}
            </button>
            <button type="button" aria-pressed={unseenOnly} onClick={() => setUnseenOnly(true)} className={chipClass(unseenOnly, "sm")}>
              {w.listUnwatched} <span className="opacity-70 tabular-nums">{num(visible.length - watchedCount, locale)}</span>
            </button>
          </div>
        ) : null}
        <div className="hidden desk:grid grid-cols-5 gap-4">
          {visible.map((it, i) => unseenOnly && libState?.[keyOf(it)]?.watched ? null : (
            <div key={keyOf(it)} className="min-w-0">
              <PosterTile
                item={it}
                n={badges?.[keyOf(it)] ?? (numbered ? i + 1 : null)}
                rating={ratings[keyOf(it)] ?? null}
                canRemove={canEditItems}
                onRemove={() => remove(it)}
                addedBy={sharedRow && it.added_by ? (avatarOf.get(it.added_by) ?? null) : undefined}
                quickAdd={
                  libState && !isOwner
                    ? { added: !!libState[keyOf(it)]?.added, locale }
                    : undefined
                }
                state={libState?.[keyOf(it)]}
                t={t}
              />
            </div>
          ))}
        </div>
        </>
      )}

      {/* 🆕 234 — **العضوُ يضيف أعمالاً** (٣أ): قائمةُ النقاط لصاحبها وحدَه، فالبابُ هنا تحت الرفّ */}
      {!isOwner && canEditItems && visible.length > 0 && <div className="mt-4">{addButton}</div>}

      {/* 🆕 **شريطُ الحال** (D-677/D-678، تصميمُه): ♥ عددُ الحفظ · 💬 عددُ
          الآراء · ★ المتوسّط · **ومفتاحُ التشغيل في طرفه** — **تشريحُ
          بطاقة القائمة نفسُه من الداخل** (`ListCardShell`)، فالخارجُ
          والداخلُ يقرآن واحداً. **والقلبُ هنا هو زرُّ الحفظ نفسُه**
          (D-324: القلبُ هو الحفظ) — **وعدُّه يتبع ضغطتك في مكانه.**
          ⚠️ **والمفتاحُ لمن يملك صفّاً يكتب فيه وحدَه** (D-217/D-674):
          المالكُ في صفِّ قائمته، والحافظُ في صفِّ حفظه — **وزائرٌ
          بلا حسابٍ يرى الأرقامَ ساكنة.** */}
      </div>
      <div className="desk:sticky desk:top-6 desk:mt-12 desk:rounded-2xl desk:border desk:border-border desk:bg-surface desk:p-4">
      {/* 🆕 R266 — «تقدّمك» في القائمة — للعضو (حالةُ مكتبته في يد الصفحة أصلاً)، وعلى الحاسوب وحده */}
      {libState && visible.length > 0 ? (
        <div className="hidden desk:block mb-4 pb-4 border-b border-[color:var(--divider)]">
          <p className="flex items-center gap-1.5 text-12 font-bold text-muted">
            <Icon name="check" size={14} className="shrink-0" />
            {w.listYourProgress}
          </p>
          <p className="mt-1.5 flex items-baseline gap-2">
            <span className="text-24 font-bold tabular-nums">{num(watchedCount, locale)}</span>
            <span className="text-14 text-muted">{w.listOfWatched(num(visible.length, locale))}</span>
          </p>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2">
            <span className="block h-full rounded-full bg-[color:var(--success)]" style={{ width: `${Math.round((watchedCount / visible.length) * 100)}%` }} />
          </span>
          {nextUp ? (
            <p className="mt-2 truncate text-12 text-muted">
              {w.listNextUp} <bdi className="font-bold text-foreground">{nextUp.title}</bdi>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center gap-5 mt-4 mb-5 pb-4 border-b border-[color:var(--divider)] min-w-0 desk:mt-0 desk:flex-wrap desk:gap-y-3">
        {/* ⚖️ 🆕 249 — **القلبُ إعجابٌ لا حفظ** (أحمد ١٩ نوفمبر ٢٠٢٦) — ينقض D-324 «القلبُ هو الحفظ» بكلمة صاحبه:
            كان يضيف القائمةَ إلى قوائمك. والحفظُ رقاقةُ «احفظ» في طرف الصفّ (صورةُ page-B). */}
        {canLike ? (
          <button
            type="button"
            onClick={toggleLike}
            aria-pressed={liked}
            aria-label={liked ? t.listUnlikeLabel : t.listLikeLabel}
            title={liked ? t.listUnlikeLabel : t.listLikeLabel}
            className="flex items-center gap-2 text-15 font-bold tabular-nums transition active:scale-95"
            dir="ltr"
          >
            <Icon
              name={liked ? "heart-filled" : "heart"}
              size={19}
              className={`text-accent ${liked ? "fill-current" : ""}`}
            />
            {/* **والصفرُ لا يُطبع** (D-219) — قلبٌ فارغٌ يقول «لا أحد» بلا رقم */}
            {likeCount > 0 && num(likeCount, locale)}
          </button>
        ) : (
          <span className="flex items-center gap-2 text-15 font-bold tabular-nums" dir="ltr">
            <Icon name="heart-filled" size={19} className="fill-current text-accent" />
            {(likes ?? 0) > 0 && num(likes ?? 0, locale)}
          </span>
        )}
        <span className="flex items-center gap-2 text-15 font-bold tabular-nums" dir="ltr">
          <Icon name="comment" size={18} className="text-accent" />
          {num(reviews?.count ?? 0, locale)}
        </span>
        <span className="flex items-center gap-2 text-15 font-bold tabular-nums min-w-0" dir="ltr">
          <Icon name="star" size={18} className="text-accent" />
          {num(reviews?.avg ?? 0, locale)}
          {(reviews?.count ?? 0) > 0 && (
            <span className="text-12 font-medium text-muted truncate">
              · {t.listReviewCount(num(reviews!.count, locale))}
            </span>
          )}
        </span>
        {/* 🆕 249 — **«احفظ» في طرف الصفّ مكانَ «انسخها لقوائمي»** بعد إزالة النسخ (صورةُ page-B المعتمدة) */}
        {/* 🆕 T599 — **علامةُ الحفظ في سطر العلامات ومعها عددُ من حفظوها** (أحمد ٢٦ نوفمبر) — كالتطبيق: تحفظ وتُلغي في مكانها.
            والصفرُ لا يُطبع (D-219) */}
        {canSave ? (
          <button
            type="button"
            onClick={toggleSave}
            aria-pressed={saved}
            aria-label={saved ? t.listUnsaveLabel : t.listSaveBtn}
            title={saved ? t.listUnsaveLabel : t.listSaveBtn}
            className="flex items-center gap-2 text-15 font-bold tabular-nums transition active:scale-95"
            dir="ltr"
          >
            <Icon name="bookmark" size={18} className={`text-accent ${saved ? "fill-current" : ""}`} />
            {saveCount > 0 && num(saveCount, locale)}
          </button>
        ) : (saves ?? 0) > 0 ? (
          <span className="flex items-center gap-2 text-15 font-bold tabular-nums" dir="ltr">
            <Icon name="bookmark" size={18} className="text-accent fill-current" />
            {num(saves ?? 0, locale)}
          </span>
        ) : null}
        {(isOwner
          ? initialPlaylist !== null && initialPlaylist !== undefined
          : /* ↩️ T915 — **محفوظتُك لها مفتاحُها ما دامت محفوظة** ولو حُفظت في هذه الزيارة: الحفظُ صار يضيفها موقوفةً، فالمفتاحُ
               بابُ تشغيلها الوحيد — وشرطُ «رايةٍ عند التحميل» كان يُخفيه حتى إعادة فتح الصفحة */
            saved) &&
          visible.length > 0 && (
            /* 🆕 **مفتاحٌ بقرصٍ منزلق** (D-681، لقطتُه: «On ⬤——») —
               **الكلمةُ باقيةٌ** (D-142) والكاتبُ كاتبُ D-674 نفسُه. */
            <button
              type="button"
              onClick={togglePlaylist}
              aria-pressed={playlist}
              aria-label={t.listPlaylist}
              title={t.listPlaylist}
              /* 🆕 T599 — المفتاحُ وحدَه في طرف الصفّ: «احفظ» صار علامةً بين أخواتها (♥💬★🔖) لا رقاقةً في الطرف */
              className={`ms-auto shrink-0 flex items-center gap-2 ps-4 border-s border-[color:var(--divider)] transition active:scale-95`}
            >
              <span className={`text-14 font-bold ${playlist ? "" : "text-muted"}`}>
                {playlist ? t.toWatchOn : t.toWatchOff}
              </span>
              <span
                aria-hidden
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  playlist ? "bg-accent" : "bg-surface-2 border border-border"
                }`}
              >
                <span
                  className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full transition-transform ${
                    playlist
                      ? "bg-[color:var(--on-accent)] translate-x-5 rtl:-translate-x-5"
                      : "bg-[color:var(--divider)]"
                  }`}
                />
              </span>
            </button>
          )}
      </div>

      {/* **والآراءُ في القاع بلا تبويب** — `ListReviews` بعنوانه
          وصندوقِ كتابته كما هو، **والذي تبدّل بابُه لا جسدُه.** */}
      {reviewsSlot && <div className="mt-2">{reviewsSlot}</div>}
      </div>
      </div>


      {sheet === "menu" && (
        <Sheet open onClose={() => setSheet(null)} closeLabel={t.closeLabel} labelledBy="list-menu-title">
          <SheetHeader
            id="list-menu-title"
            title={name}
            closeLabel={t.closeLabel}
            onClose={() => setSheet(null)}
          >
            <p className="text-xs text-muted mt-0.5">{t.listCount(visible.length)}</p>
          </SheetHeader>
          {/* «عدّل القائمة» لا «غيّر الاسم»: الورقة تحمل الاسم والوصف معاً،
              فهما هويّة القائمة الواحدة — وصفٌّ لكلٍّ منهما بابان إلى ورقةٍ
              واحدة */}
          {/* 🆕 **«أضف أعمالاً» أوّلَ القائمة** (D-681) — غادر الترويسةَ
              مع تصميمها، **والبابُ لا يُغلق**: هنا وفي حالة الفراغ. */}
          {canEditItems && (
            <MenuRow icon="plus" label={t.listAddTitles} onClick={() => router.push(`/lists/new?add=${listId}`)} />
          )}
          {/* 🆕 **ولا صفَّ تسميةٍ للمفضّلة** (D-860): **الحارسُ في
              `renameList` هو الحكم** — **وصفٌّ يُعرض ثم يُرفض عند الباب
              فخٌّ لا ميزة** (D-217)، **والغيابُ يُقرأ غياباً** (D-063). */}
          {kind !== "favorites" && (
            <MenuRow icon="edit" label={t.listEditTitle} onClick={() => setSheet("rename")} />
          )}
          {/* مشاركة القائمة — في المجتمع (تظهر في ملفّك العام) أو خارج
              التطبيق (رابط). بابٌ واحد لكل فعل، فمكانها هنا لا على البطاقة */}
          <MenuRow icon="share" label={t.listShare} onClick={() => setSheet("share")} />
          {/* غلافُ القائمة (D-208): بابٌ واحد لفعلٍ واحد — من قائمة النقاط
              لا من البطاقة، كما التسميةُ والنوعُ والحذف */}
          <MenuRow
            icon="image"
            label={t.listCover}
            value={cover?.backdrop ? t.listCoverSet : undefined}
            onClick={() => setSheet("cover")}
          />
          {/* ⚠️ **ولا تبديلَ نوعٍ لقائمةٍ ذكيّة**: **الأنواعُ الثلاثةُ
              في الورقة لا تشمل `smart`** — **فصفٌّ يقول «عاديّة» عن
              قائمةٍ ليست كذلك يكذب، وضغطُه يمحو شرطَها** (D-217). */}
          {!smart && (
            <MenuRow
              icon="list"
              label={t.listType}
              value={
                kind === "ranked"
                  ? t.listTypeRanked
                  : kind === "watch_order"
                    ? t.listTypeWatch
                    : t.listTypeRegular
              }
              onClick={() => setSheet("type")}
            />
          )}
          {/* «أعد الترتيب» لا يظهر على قائمةٍ عادية: صفٌّ يفتح وضعاً بلا أثرٍ
              مرئيّ هو وعدٌ كاذب — ومن أراده غيّر النوع أوّلاً */}
          {numbered && !smart && visible.length > 1 && (
            <MenuRow icon="grip" label={t.listReorder} onClick={() => setSheet("reorder")} />
          )}
          {/* 🆕 **قائمةُ التشغيل** (D-505): تُعرض في «تابِع المشاهدة»
              وكلُّ صحٍّ على فيلمٍ يقلبها إلى الذي بعده. **الصفُّ يظهر
              فقط حين وصلت الرايةُ من الخادم** — غيابُها يعني هجرةً لم
              تُشغَّل، **وصفٌّ يَعِد بما لا تحفظه القاعدة وعدٌ كاذب**
              (D-217/D-462). والفعلُ يقلب فوراً ويغلق الورقةَ بلا
              تأكيدٍ ثانٍ — راية، لا عمليّة. */}
          {/* 🔴 🆕 **ولا مفتاحَ تشغيلٍ لقائمةٍ ذكيّة** (D-823 · وجدتُه في
              القياس الحيِّ بعد النشر): **طابورُ «تابِع المشاهدة» يقرأ
              `user_list_items`** — **ولا صفَّ للقائمة الذكيّة فيه** —
              **فالرايةُ تُرفع ولا يظهر شيء.** **وشرطُ `visible.length`
              يمرّ لأنّ الستّين محسوبةٌ في الصفحة لا مخزَّنةٌ في
              القاعدة** — **وهو بالضبط ما جعل الحارسَ القديم أعمى.**
              ⚖️ **والحلُّ منعٌ لا حسابٌ في الطابور**: **الطابورُ يُقرأ
              في الرئيسيّة** — **ونداءُ TMDB لكلِّ قائمةٍ ذكيّةٍ هناك
              مسارٌ حرجٌ يُدفع ثمنُه في كلِّ فتحة** (D-515). */}
          {!smart && initialPlaylist !== undefined && initialPlaylist !== null && visible.length > 0 && (
            <MenuRow
              icon="play"
              label={t.listPlaylist}
              value={playlist ? t.listPlaylistOnState : undefined}
              onClick={() => {
                togglePlaylist();
                setSheet(null);
              }}
            />
          )}
          <MenuRow icon="trash" label={t.listDeleteThis} danger onClick={() => setSheet("delete")} />
        </Sheet>
      )}

      {sheet === "cover" && (
        <ListCoverSheet
          listId={listId}
          /* الأعمالُ المرئية لا الأصلية: من حذف عملاً قبل قليل لا يُعرض
             عليه غلافٌ من عملٍ لم يعد في قائمته */
          items={visible}
          current={{
            tmdbId: cover?.tmdbId ?? null,
            mediaType: cover?.mediaType ?? null,
            backdrop: cover?.backdrop ?? null,
          }}
          locale={locale}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === "share" && (
        <ShareListSheet
          listId={listId}
          name={name}
          isPublic={isPublic}
          locale={locale}
          canSendToFriend={isOwner}
          onClose={() => setSheet(null)}
          onChanged={() => router.refresh()}
        />
      )}

      {sheet === "rename" && (
        <RenameSheet
          listId={listId}
          name={name}
          subtitle={subtitle}
          isPublic={isPublic}
          t={t}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            router.refresh();
          }}
        />
      )}

      {sheet === "type" && (
        <Sheet open onClose={() => setSheet(null)} closeLabel={t.closeLabel} labelledBy="list-type-title">
          <SheetHeader
            id="list-type-title"
            title={t.listType}
            closeLabel={t.closeLabel}
            onClose={() => setSheet(null)}
          />
          {(
            [
              { id: "regular", label: t.listTypeRegular, hint: t.listTypeRegularHint, icon: "grid" },
              { id: "ranked", label: t.listTypeRanked, hint: t.listTypeRankedHint, icon: "chart" },
              { id: "watch_order", label: t.listTypeWatch, hint: t.listTypeWatchHint, icon: "play" },
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={pending}
              onClick={() => {
                tap(8);
                setSheet(null);
                start(async () => {
                  try {
                    await setListKind(listId, o.id);
                    router.refresh();
                  } catch (e) {
                    flashError((e as Error).message);
                  }
                });
              }}
              className="flex items-center gap-3 w-full text-start px-5 py-3.5 border-t border-[color:var(--divider)] first-of-type:border-t-0 transition active:bg-surface-2 disabled:opacity-40"
            >
              <Icon
                name={o.icon}
                size={20}
                className={`shrink-0 ${kind === o.id ? "text-accent" : "text-muted"}`}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{o.label}</span>
                <span className="block text-12 text-muted mt-0.5 leading-snug">{o.hint}</span>
              </span>
              {kind === o.id && (
                <Icon name="check" size={18} className="shrink-0 text-accent" strokeWidth={2.4} />
              )}
            </button>
          ))}
        </Sheet>
      )}

      {sheet === "reorder" && (
        <ReorderSheet
          items={visible}
          t={t}
          onClose={() => setSheet(null)}
          onDone={(keys) => {
            setOrder(keys);
            setSheet(null);
            start(async () => {
              try {
                await reorderList(listId, keys);
                router.refresh();
              } catch (e) {
                flashError((e as Error).message);
              }
            });
          }}
        />
      )}

      {sheet === "delete" && (
        <Sheet
          open
          variant="center"
          onClose={() => setSheet(null)}
          closeLabel={t.closeLabel}
          labelledBy="list-del-title"
        >
          <div className="p-5">
            <h3 id="list-del-title" className="text-15 font-bold mb-1.5">
              {t.listDeleteThis}
            </h3>
            <p className="text-12 text-muted leading-relaxed mb-5">{t.listDeleteBody}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSheet(null)}
                className={buttonClass({ variant: "ghost", size: "sm", className: "flex-1" })}
              >
                {t.listCancel}
              </button>
              {/* الحذف يستعمل صيغة `danger` من مصنع الأزرار الواحد (D-017)
                  لا زرّاً أحمر مكتوباً باليد */}
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    try {
                      await deleteList(listId);
                      router.replace("/library?filter=list");
                    } catch (e) {
                      flashError((e as Error).message);
                    }
                  })
                }
                className={buttonClass({ variant: "danger", size: "sm", className: "flex-1" })}
              >
                {t.listDeleteYes}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** صفٌّ في قائمة الأفعال — نفس مقاسات لوح الإجراءات السريعة في المكتبة */
// ShareListSheet انتقل إلى مكوّنٍ مستقل ليُستعمل من صفحة «قوائمي» أيضاً (D-053)

function MenuRow({
  icon,
  label,
  value,
  danger = false,
  onClick,
}: {
  icon: IconName;
  label: string;
  value?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 w-full text-start px-5 py-3.5 text-sm font-semibold border-t border-[color:var(--divider)] first-of-type:border-t-0 transition active:bg-surface-2"
    >
      <Icon
        name={icon}
        size={20}
        className={`shrink-0 ${danger ? "text-[color:var(--error)]" : "text-accent"}`}
      />
      <span className={`flex-1 min-w-0 truncate ${danger ? "text-[color:var(--error)]" : ""}`}>
        {label}
      </span>
      {value && <span className="shrink-0 text-12 font-normal text-muted">{value}</span>}
    </button>
  );
}

/** تغيير الاسم — ورقةٌ علوية لأنّ فيها حقلاً يُكتب فيه (D-018) */
function RenameSheet({
  listId,
  name,
  subtitle,
  isPublic,
  t,
  onClose,
  onSaved,
}: {
  listId: string;
  name: string;
  subtitle: string | null;
  isPublic: boolean;
  t: Dict;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const [sub, setSub] = useState(subtitle ?? "");
  const [pending, start] = useTransition();

  const dirty = draft.trim() !== name || sub.trim() !== (subtitle ?? "");

  function save() {
    const clean = draft.trim();
    if (!clean) return;
    if (!dirty) return onClose();
    start(async () => {
      try {
        await renameList(listId, clean, isPublic, sub);
        onSaved();
      } catch (e) {
        flashError((e as Error).message);
      }
    });
  }

  const field =
    "w-full rounded-control bg-surface-2 border border-border px-3 py-2.5 text-base outline-none focus:border-accent transition";

  return (
    <Sheet open variant="top" onClose={onClose} closeLabel={t.closeLabel} labelledBy="list-rn-title">
      <SheetHeader
        id="list-rn-title"
        title={t.listEditTitle}
        closeLabel={t.closeLabel}
        onClose={onClose}
      />
      <div className="p-5 space-y-3">
        {/* ١٦ بكسل لا أصغر في كل حقل: سفاري iOS يكبّر الصفحة عند التركيز
            على أي حقلٍ أصغر ولا يتراجع عن التكبير (D-033) */}
        <label className="block">
          <span className="block text-12 font-semibold text-muted mb-1.5">{t.listNameLabel}</span>
          <input
            autoFocus
            value={draft}
            maxLength={60}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
            className={field}
          />
        </label>

        <label className="block">
          <span className="block text-12 font-semibold text-muted mb-1.5">
            {t.listSubtitleLabel}
          </span>
          {/* سطرٌ واحد لا منطقة نصّ: السقف ١٢٠ حرفاً وجملةٌ واحدة، ومنطقة
              النصّ تدعو إلى فقرة ثم تُقصّ عند العرض */}
          <input
            value={sub}
            maxLength={120}
            placeholder={t.listSubtitlePlaceholder}
            onChange={(e) => setSub(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
            className={field}
          />
          <span className="block text-12 text-muted/70 mt-1 tabular-nums" dir="ltr">
            {sub.length}/120
          </span>
        </label>

        <button
          type="button"
          onClick={save}
          disabled={pending || !draft.trim()}
          className={buttonClass({ size: "sm", full: true })}
        >
          {t.listSave}
        </button>
      </div>
    </Sheet>
  );
}

/* ارتفاع الصفّ ثابتٌ عمداً: حساب موضع الإفلات قسمةٌ على هذا الرقم، وصفوفٌ
   متفاوتة الارتفاع تعني رياضياتٍ تقريبية تُخطئ الهدف بصفٍّ كامل */
/**
 * ملصقٌ في شبكة القائمة.
 *
 * الرقم والتقييم معلومتان مستقلّتان تماماً ولا يجوز أن تُقرآ واحدة: الرقم
 * ترتيبُ مشاهدةٍ أو مرتبة، والتقييم رأيُ صاحب الحساب. ولذلك اختلفا شكلاً
 * قبل أن يختلفا موضعاً — الرقم رقمٌ عارٍ بلون الهوية بلا إطارٍ ولا خلفية،
 * والتقييم قرصٌ أسود صغير بنجمة، وهو فوقه لا بجانبه.
 *
 * الحجاب السفليّ الخفيف على الصورة (لا على الرقم) هو ما يجعل الأصفر مقروءاً
 * فوق ملصقٍ فاتح: #FFD200 على أبيض نسبتُه ١٫٥:١ — أي غير مقروء. هو نفس
 * الحلّ المستعمل في بطاقة الملصق منذ البداية (D-004)، لا شارةً ولا ظلّاً.
 */
function PosterTile({
  item,
  n,
  rating,
  canRemove,
  onRemove,
  quickAdd,
  state,
  addedBy,
  t,
}: {
  /** 🆕 234 — صورةُ من أضافه: `undefined` لا شارة · `null` شارةٌ بلا صورة (أخفى صورتَه) */
  addedBy?: string | null;
  item: ListItem;
  n: number | null;
  rating: number | null;
  canRemove: boolean;
  onRemove: () => void;
  /** 🆕 D-495 — حالةُ الإضافة ولغةُ القارئ؛ الغيابُ يعني لا زرّ */
  quickAdd?: { added: boolean; locale: Locale };
  /** 🆕 D-542 — حالُ العمل عندك؛ الغيابُ يعني لا خيط */
  state?: TitleState;
  t: Dict;
}) {
  const url = posterUrl(item.poster_path, "w342");
  const href = item.media_type === "movie" ? `/movie/${item.tmdb_id}` : `/show/${item.tmdb_id}`;

  return (
    <div className="relative group">
      <Link href={href} prefetch={false} className="block">
        <div className="relative aspect-[2/3] rounded-poster overflow-hidden bg-surface-2 border border-border">
          {url ? (
            <Image
              src={url}
              alt={item.title ?? ""}
              fill
              sizes="(max-width: 640px) 33vw, 140px"
              className="object-cover transition duration-300 group-hover:scale-[1.04]"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-muted">
              <Icon name={item.media_type === "movie" ? "film" : "tv"} size={20} />
            </span>
          )}

          {addedBy !== undefined && (
            <span className="absolute bottom-1.5 end-1.5 w-5 h-5 rounded-full overflow-hidden bg-surface-2 border border-[color:var(--background)] pointer-events-none">
              {addedBy ? <Image src={addedBy} alt="" fill sizes="20px" className="object-cover" /> : null}
            </span>
          )}
          {(n !== null || rating !== null) && (
            <>
              <div
                className="absolute inset-x-0 bottom-0 h-2/5 pointer-events-none"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.72), transparent)" }}
              />
              <div className="absolute bottom-1.5 start-1.5 flex flex-col items-start gap-1 pointer-events-none">
                {rating !== null && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums leading-none"
                    dir="ltr"
                  >
                    <Icon
                      name="star"
                      size={10}
                      strokeWidth={2.4}
                      className="text-[color:var(--verified)]"
                    />
                    {rating}
                  </span>
                )}
                {n !== null && (
                  /* `key` على القيمة: تغيّرُ الرقم يعيد تركيب العنصر فتعمل
                     قفزةُ `check-pop` — الأرقام تتبدّل بعد الترتيب فتُرى */
                  <span
                    key={n}
                    className="check-pop block text-accent font-extrabold leading-none tabular-nums text-[26px] sm:text-[30px]"
                    dir="ltr"
                  >
                    {n}
                  </span>
                )}
              </div>
            </>
          )}

          {/* ===== 🆕 خيطُ الحالة تحت الملصق (D-542) =====

              **طلبُ أحمد: «خط الأخضر والأزرق — موجود عندي أو لا، وهل
              شاهدته أو لا».** **وهو خيطٌ مبنيٌّ منذ D-229 ومستخرَجٌ
              منذ D-322**، يرسمه كلُّ رفٍّ في المكتبة واكتشف —
              **والذي كان ناقصاً أنّ شبكةَ القائمة لا تعرف ما تعرفه
              المكتبة**: كانت تُمرَّر بولياناً واحداً («عندك؟») لأجل
              زرِّ «+» وحدَه.

              **ولا وصفةَ ثانية**: `StatusThread` حرفاً — **سماويٌّ
              عندك، وأخضرُ انتهيت، وأصفرُ بمقدار ما شاهدت، وأحمرُ
              موقوف** (القاعدة ٣: لونُ نجاحٍ واحد، ولا عائلةَ ألوانٍ
              ثانية). **وطلبُه لونان لأن سؤالَيه اثنان** — **والخيطُ
              يجيبهما ويزيد**، بلا استعلامٍ زائد.

              ⚠️ **وبلا `inset`**: هذا الصندوقُ `overflow-hidden`
              بحوافِّه أصلاً فيقصُّ الخيطَ بنفسه (D-238). ===== */}
          {state && (
            <StatusThread
              saved={state.added}
              watched={state.watched}
              progress={state.progress}
              dropped={state.dropped}
            />
          )}
        </div>
        <p className="mt-1.5 text-12 leading-tight line-clamp-2">
          {item.title ?? `#${item.tmdb_id}`}
        </p>
      </Link>

      {/* 🆕 **خارج الرابط** (D-155/D-347): زرٌّ داخل رابطٍ عطلٌ يمسكه
          `button.closest('a')` — و`QuickAdd` مطلقُ الموضع فيجلس فوق
          الملصق بلا أن يسكن رابطَه. */}
      {quickAdd && (
        <QuickAdd
          tmdbId={item.tmdb_id}
          mediaType={item.media_type}
          title={item.title ?? ""}
          posterPath={item.poster_path}
          added={quickAdd.added}
          locale={quickAdd.locale}
        />
      )}

      {canRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t.listRemove}
          /* ظاهرٌ دائماً لا عند التمرير: الجوال لا يعرف hover، وإخفاؤه
             خلفه كان سيمحو الإزالة من الجهاز الذي تُستعمل فيه أكثر */
          /* ظاهرٌ دائماً (الجوال لا يعرف hover) لكن خافتٌ عمداً: ستّ بطاقات
             بستّ علاماتٍ صارخة تنافس أرقام الترتيب على أول ما تقع عليه
             العين. الهدف ٣٢ بكسلاً واللمس عليه، والدائرة ٢٠ */
          className="absolute top-1 end-1 grid place-items-center w-8 h-8 text-white/60 transition active:scale-90 hover:text-white"
        >
          <span className="grid place-items-center w-5 h-5 rounded-full bg-black/55 backdrop-blur-sm">
            <Icon name="close" size={11} strokeWidth={2.2} />
          </span>
        </button>
      )}
    </div>
  );
}

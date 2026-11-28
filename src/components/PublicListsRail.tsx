import Link from "next/link";
import Image from "next/image";
import { Avatar } from "./Avatar";
import { MarqueeText } from "./MarqueeText";
import { Icon } from "./Icon";
import { PosterRail, RailItem } from "./PosterRail";
import { posterUrl, POSTER_INTRINSIC } from "@/core/media";
import { compactNum, getDict, num, type Locale } from "@/core/i18n";
import { curatedName } from "@/core/universes";
import { ListLikeHeart } from "./ListLikeHeart";
import { ListAddChip, ListShareMark } from "./ListSaveChip";
import { ListPlayToggle } from "./ListPlayToggle";
import { ListRateStar } from "./ListRateStar";
import type { PublicListCard } from "@/lib/data";

/**
 * 🆕 **دسُّ البطاقة الغريبة في موضعها** (D-866) — **حسبةٌ واحدةٌ
 * للفرعين** (الرفُّ والشبكة، D-145): موضعٌ سالبٌ أو خارجُ المدى يعني
 * «لا موضعَ لها» فتُترك، **والصفرُ هو السلوكُ القائم** (الصدارة).
 */
function slots(
  cards: React.ReactNode[],
  lead: React.ReactNode | null,
  at: number,
): React.ReactNode[] {
  if (!lead) return cards;
  const i = Math.min(Math.max(at, 0), cards.length);
  return [...cards.slice(0, i), lead, ...cards.slice(i)];
}

/**
 * صفّ «قوائم من المجتمع» — اكتشاف القوائم المعلنة في اكتشف.
 *
 * مكوّن خادمٍ بلا تفاعل: البطاقة رابطٌ واحد إلى `/lists/[id]` (الصفحة
 * نفسها تقرأ قائمة الغير عبر `public_list` — البنية جاهزة من D-053).
 * الهندسة هندسة بطاقة `/lists` نفسها مصغّرةً لصفٍّ أفقيّ: الاسم فالعدّ
 * فسطر الصاحب، وتحتها شريط أربعة ملصقات — لا نظام بصريّ جديد.
 * قائمة مخفي الاسم تظهر بلا سطر صاحبٍ أصلاً (D-011): سطرٌ باسمٍ بديل
 * يوحي بأن «مستخدم» شخصٌ يُقصَد، والغياب أصدق.
 *
 * D-068: البطاقة نفسها صارت تخدم ثلاثة أبواب — اكتشف، والمحفوظة في
 * قوائمي، وقوائم الشخص في ملفّه — فالعنوان صار معاملاً بدل أن تُنسخ
 * البطاقة ثلاث مرات. الافتراضي يبقى عنوان اكتشف.
 */
export function PublicListsRail({
  lists,
  locale,
  title,
  grid = false,
  action,
  titleDoor,
  headless = false,
  leading,
  leadingIndex = 0,
  progress,
  noPlay = false,
}: {
  lists: PublicListCard[];
  locale: Locale;
  /** 🆕 T473 — بلا رقاقة «شغّالة/متوقّفة» على البطاقات: «اكتشف» كالتطبيق (`ListsRails`: `playlist: null`) — الرايةُ
      تُدار من «مكتبتي» وصفحةِ القائمة، وصفُّ الاكتشاف للتصفّح والحفظ والإعجاب */
  noPlay?: boolean;
  /** 🆕 R272 — كم شاهدتَ من كلِّ قائمة (معرّفُها ← العدّ) — لشريط البطاقة على الحاسوب */
  progress?: Record<string, { watched: number; total: number }>;
  /** عنوان الصفّ — يغيب فيحلّ عنوان «قوائم من المجتمع» */
  title?: string;
  /**
   * 🆕 **عنصرٌ في طرف العنوان** (D-581) — يُمرَّر إلى `PosterRail` كما
   * هو: **مقبضُ ترتيبٍ في ملفّ صاحبها**، ولا شيءَ في سائر الأبواب.
   */
  action?: React.ReactNode;
  /**
   * 🔴 🆕 **شبكةٌ لا صفّ — حيث تجاورها شبكة** (D-433، طلبُ أحمد: «في
   * المكتبة كل البطائق أبغاها بالمقاس الجديد»).
   *
   * **مكتبتُه ترسم قوائمَه شبكةَ عمودين، ورفُّ «المحفوظة» تحتها
   * مباشرةً يرسم البطاقةَ نفسَها صفّاً أضيق** — **بطاقةٌ واحدةٌ بمقاسين
   * في شاشةٍ واحدة، والقارئُ يقرأ الفرقَ معنًى لا وجود له.**
   *
   * ⚠️ **ولا ترويسةٌ ثانيةٌ ولا شبكةٌ ثانية**: `PosterRail bare` (D-428)
   * يعطي الرأسَ نفسَه، **والشبكةُ هي شبكةُ `ListManager` حرفاً**
   * (`grid-cols-2 gap-2.5`) — **ورقمان أو صنفان لشيءٍ واحدٍ في صفحةٍ
   * واحدة هو العطلُ بعينه** (القاعدة ٦).
   */
  grid?: boolean;
  /** 🆕 D-1355 — العنوانُ بابُ ورقة «الكلّ» (يُمرَّر إلى `PosterRail` كما هو) */
  titleDoor?: React.ReactNode;
  /** 🆕 D-1355 — الشبكةُ وحدَها بلا رأس: جسدُ ورقة «الكلّ» في الرئيسيّة (البطاقةُ نفسُها، لا نسخةٌ ثانية) */
  headless?: boolean;
  /**
   * 🆕 **بطاقةٌ أولى ليست قائمةً** (D-703) — طابورُ «للمشاهدة» في صفِّ
   * الرئيسية: **مكانُه بين القوائم لأنه يُقرأ قائمةً** (عرفُ
   * `ListManager` منذ D-559)، **وليس له صفٌّ في `user_lists`** فلا
   * يدخل `lists`. **ولا بطاقةَ ثانيةً تُخترع**: المستدعي يمرّر
   * `ToWatchListCard` نفسَها.
   */
  leading?: React.ReactNode;
  /**
   * 🆕 **وموضعُها ليس الصدارةَ حتماً** (D-866، بلاغُ أحمد: «تو واتش
   * خليها تكون ظاهرة هنا عشان أرتّبها»): **بطاقةٌ تُعرض تُرتَّب** —
   * **فالمستدعي يقول أين تجلس بين البطاقات** بعد تطبيق ترتيب صاحبها،
   * **والافتراضُ صفرٌ فلا يتغيّر مستدعٍ قائم** (D-028: المكتبةُ لا
   * ترتّب صفَّها فتبقى بطاقتُها أوّلاً).
   */
  leadingIndex?: number;
}) {
  const t = getDict(locale);
  if (!lists.length && !leading) return null;

  const cards = lists.map((l) => (
    <CommunityListCard key={l.id} list={l} locale={locale} className="w-full h-full" progress={progress?.[l.id]} noPlay={noPlay} />
  ));

  if (headless) {
    return (
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {slots(
          lists.map((l, i) => (
            <li key={l.id} className="min-w-0">
              {cards[i]}
            </li>
          )),
          leading ? <li key="lead" className="min-w-0">{leading}</li> : null,
          leadingIndex,
        )}
      </ul>
    );
  }

  if (grid) {
    return (
      <PosterRail
        title={title ?? t.publicListsRail}
        icon="list"
        iconColor="var(--accent-2)"
        action={action}
        titleDoor={titleDoor}
        bare
      >
        {/* 🆕 ⚖️ **عمودٌ واحدٌ على الجوّال** (D-461، حكمُ أحمد: «أحجام
              الليستات في المكتبة تكون مثل أحجامها في الديسكفري»).

              **والقياسُ يقول ما رآه**: بطاقةُ اكتشف `280px` على شاشة ٣٩٠،
              **وبطاقةُ المكتبة في عمودين `174`** — **٦٢٪ منها**،
              فالملصقاتُ الثلاثةُ داخلها تصغر معها إلى النصف تقريباً.

              **ولماذا عمودٌ واحدٌ لا رفٌّ مطابق:** الرفُّ يُظهر طرفَ
              البطاقة التالية فيدعو للتمرير — **وهو صحيحٌ في اكتشف حيث
              القوائمُ اقتراحاتٌ تُتصفَّح**. **والمكتبةُ سؤالُها «ماذا
              عندي؟» وجوابُه جردٌ يُقرأ عمودياً** (D-006) — **ورفٌّ أفقيٌّ
              فيها يُخفي ما تملكه خلف الحافّة.** فالعرضُ يكبر والاتّجاه
              يبقى.
              ⚠️ **ومن `sm` عمودان**: الشاشةُ الواسعة تسع الاثنين
              بعرضٍ يفوق ٢٨٠ لكلٍّ منهما.
              ⚖️ 🆕 **وثلاثةٌ من `xl`** (D-867): **الحاويةُ صارت ١٤٤٠
              فعمودان يعطيان ٧٠٠px للبطاقة** — **وثلاثةٌ تعطي ٤٦٢، فوق
              حدِّ D-461 نفسِه** — فالعمودُ الثالثُ تطبيقُ حجّته. */}
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {slots(
            lists.map((l, i) => (
              <li key={l.id} className="min-w-0">
                {cards[i]}
              </li>
            )),
            leading ? <li key="lead" className="min-w-0">{leading}</li> : null,
            leadingIndex,
          )}
        </ul>
      </PosterRail>
    );
  }

  return (
    <PosterRail
      title={title ?? t.publicListsRail}
      icon="list"
      iconColor="var(--accent-2)"
      action={action}
      titleDoor={titleDoor}
    >
      {slots(
        lists.map((l, i) => (
          /* `size="list"` لا الافتراض: خانة الملصق (118px) لبطاقةٍ أعرض
             منها كانت تجعل البطاقات تتراكب فوق بعضها (لقطة المالك — D-084)،
             🆕 **والمقاسُ كبر في D-433 ليساوي بطاقةَ الشبكة.** */
          <RailItem key={l.id} size="list">
            {cards[i]}
          </RailItem>
        )),
        leading ? (
          <RailItem key="lead" size="list">
            {leading}
          </RailItem>
        ) : null,
        leadingIndex,
      )}
    </PosterRail>
  );
}

/**
 * بطاقة القائمة نفسها، مُخرَجةً باسمها: الصفّ الأفقيّ يعطيها `w-56`،
 * وشبكة تبويب «القوائم» في اكتشف تعطيها العرض الكامل — بطاقةٌ واحدة
 * للبابين لا نسختان تتباعدان (نفس حجّة D-068 حين خدمت ثلاثة أبواب).
 */
export function CommunityListCard({
  list: l,
  locale,
  className = "w-full",
  countLabel,
  cover,
  action,
  progress,
  noPlay = false,
}: {
  list: PublicListCard;
  locale: Locale;
  /** 🆕 T473 — بلا رقاقة التشغيل (اكتشف) */
  noPlay?: boolean;
  /**
   * 🆕 **بديلُ سطر العدّ** (D-290): البطاقةُ تقول «N عملاً» لأنها في
   * «اكتشف» تعرّف بحجم القائمة — **وفي قسم «ما يحفظه الناس» المقياسُ
   * هو الحفظ لا الحجم**، **ورقمٌ يُقرأ بمعنًى غير معناه أسوأُ من لا
   * رقم** (D-219). **فيُمرَّر النصُّ ولا تُنسخ البطاقة** (D-068: بطاقةٌ
   * واحدةٌ لأربعة أبواب).
   */
  countLabel?: string;
  /**
   * 🆕 **غلافُ صاحبها إن اختاره** (D-364/D-208) — **يحلّ محلَّ صفِّ
   * الملصقات لا فوقه**: بطاقةٌ تحمل غلافاً **و**ثلاثةَ ملصقات تقول
   * الشيءَ مرّتين بارتفاعٍ مضاعف (نصُّ `ListManager` حرفاً).
   * ⚠️ **وغيابُه هو السلوكُ القائم** لبقيّة قرّاء البطاقة (D-152).
   */
  cover?: string | null;
  /**
   * 🆕 **فتحةٌ في عمود الزاوية** (D-364) — **حيث يجلس ♥ و★**. مكتبتُك
   * لا تعرض الاثنين على قوائمك (لا تحفظ ما تملك ولا تقيّمه — D-217)،
   * **فالعمودُ فارغٌ هناك وبابُ المشاركة يسكنه** بدل صفٍّ ثالث.
   */
  action?: React.ReactNode;
  /** 🆕 R272 — كم شاهدتَ منها — شريطٌ أخضرُ رفيعٌ أسفل البطاقة على الحاسوب وحده (غائبٌ ⇒ لا شريط) */
  progress?: { watched: number; total: number };
  /** عرض البطاقة — ثابتٌ في الصفّ الممرَّر، كاملٌ في الشبكة */
  className?: string;
}) {
  const t = getDict(locale);
  const posters = l.posters.map((p) => posterUrl(p, "w185")).filter(Boolean) as string[];
  /* 🆕 **اسمُ قائمةِ لوبز بلغة القارئ** (دَينُ D-328): الصفُّ مكتوبٌ
     بالعربية في القاعدة **والهويّةُ في `source_slug`** — فالقارئُ
     الإنجليزيُّ كان يرى «أفضل ٢٥٠ فيلماً» في «الأكثر حفظاً» بينما يراها
     «Top 250 Movies» في رفّها. **واسمٌ واحدٌ بوجهين في صفحةٍ واحدة
     يُقرأ قائمتين** (D-147/D-273). وقائمةُ العضو تعود باسمها كما هو. */
  const name = curatedName(l.source_slug, l.name, locale === "en" ? "en" : "ar");
  /* 🆕 **مفتاحُ التشغيل على كلِّ بطاقةٍ يملك قارئُها صفَّها** (D-674،
     حكمُ أحمد: «نعم الكل له مفتاح تشغيل و إيقاف»): **قائمتُك برايتها
     في صفِّها (١٢٢)، ومحفوظتُك برايتها في صفِّ حفظك (١٤٩)** —
     **ورقاقةٌ واحدةٌ لا تعرف الفرقَ إلا عند الكتابة** (القاعدة ٣).
     ⚠️ **ولا مفتاحَ حيث لا رايةَ نعرفها** (`playlist === undefined`):
     بطاقةُ غريبٍ لم تحفظها **لا صفَّ لها تُكتب فيه** — **ومفتاحٌ
     يفشل عند الضغط وعدٌ كاذب** (D-217) — **وسطحٌ لم يمرِّرها بعد
     يبقى كما كان** (D-028).
     ⚠️ **ولا مفتاحَ لقائمةٍ فارغة**: رايةٌ على قائمةٍ بلا أعمالٍ لا
     تُظهر شيئاً في «تابِع المشاهدة» (شرطُ D-563 حرفاً). */
  const play =
    noPlay || l.playlist === undefined || l.item_count <= 0 ? null : (
      <ListPlayToggle
        listId={l.id}
        locale={locale}
        initialOn={l.playlist}
        saved={!l.mine}
      />
    );
  const body = (
    <ListCardShell
      name={name}
      play={play}
      /* **القلبُ والآراءُ والنجمةُ في شريط الحال** (D-677، تصميمُه) —
         **والفاعلُ فاعلٌ والساكنُ ساكن**: من يملك الفعلَ يضغط زرَّه
         (نفسُ شرط `list_saves` و`list_reviews` — D-217)، **ومن لا
         يملكه يرى الرقمَ ساكناً بصفره** (نقضُ D-219 المحصورُ المسجَّل
         في رأس الهيكل). */
      star={
        l.can_review ? (
          <ListRateStar
            listId={l.id}
            listName={name}
            rating={l.rating ?? null}
            mine={l.my_review ?? null}
            locale={locale}
          />
        ) : (
          <span
            className="shrink-0 flex items-center gap-1 text-12 font-bold text-accent tabular-nums"
            dir="ltr"
          >
            <Icon name="star" size={15} />
            {/* T624 — الصفرُ لا يُطبع (م٣١ «١أ») */}
            {l.rating ? num(l.rating, locale) : null}
          </span>
        )
      }
      /* 🆕 249 — **القلبُ إعجابٌ والحفظُ إشارةٌ في الزاوية السفلى** (أحمد ١٩ نوفمبر ٢٠٢٦، صورةُ card-B): كان القلبُ
         يحفظ فيضيف القائمةَ إلى قوائمك؛ صار يُعجب وحدَه، ورقمُه عددُ المعجبين. */
      heart={
        l.can_save ? (
          <ListLikeHeart
            listId={l.id}
            liked={l.liked_by_me}
            count={l.likes ?? 0}
            locale={locale}
          />
        ) : (
          <span
            className="shrink-0 flex items-center gap-1 text-12 text-muted tabular-nums"
            dir="ltr"
          >
            <Icon name="heart-filled" size={15} className="fill-current text-accent" />
            {/* **والصفرُ لا يُطبع** (D-219) — كالقلب التفاعليّ جارِه */}
            {(l.likes ?? 0) > 0 && compactNum(l.likes ?? 0, locale)}
          </span>
        )
      }
      /* 🆕 T624 (م٣١ «١أ») — **سقطت إشارةُ الحفظ من الزاوية**: «إضافة للمكتبة» رقاقةٌ تحت سطر العدد، مكانَ رقاقة التشغيل التي
         لا تظهر إلّا لقائمةٍ في مكتبتك — فلا يجتمعان */
      add={l.can_save && !play ? <ListAddChip listId={l.id} saved={l.saved_by_me} locale={locale} /> : null}
      share={<ListShareMark listId={l.id} title={name} locale={locale} />}
      comments={
        <span
          className="shrink-0 flex items-center gap-1 text-12 text-muted tabular-nums"
          dir="ltr"
        >
          <Icon name="comment" size={15} className={(l.reviews ?? 0) > 0 ? "text-accent" : ""} />
          {(l.reviews ?? 0) > 0 ? compactNum(l.reviews ?? 0, locale) : null}
        </span>
      }
      action={action}
      /* **وجهُ الصاحب دائرةً قبل اسمه** (D-335) — ومخفي الاسم بلا وجهٍ
         ولا اسمٍ أصلاً، الغيابُ أصدق (D-011). */
      ownerAvatar={
        l.owner ? <Avatar src={l.owner_avatar} name={l.owner} size={14} className="shrink-0" /> : null
      }
      ownerName={l.owner ?? null}
      countText={countLabel ?? l.count_label ?? t.listCount(l.item_count)}
      posters={posters}
      cover={cover}
      event={l.event ? { poster: posterUrl(l.event.poster, "w185") ?? null, badge: l.event.badge } : undefined}
    />
  );

  /* **رابطٌ دائماً — وسقطت المعاينةُ المنبثقة** (D-334، طلبُ أحمد:
     «وهذي المنبثقة إلغيها»): صفحةُ القائمة صارت تعطي كلَّ ما كانت
     الورقةُ تعطيه وفوقَه التقييمُ والتبويبات (D-327/D-333) — **وبابان
     لمحتوًى واحدٍ عطلٌ** (D-068). */
  return (
    <Link
      href={`/lists/${l.id}`}
      prefetch={false}
      /* **البطاقةُ بلا حشوة** (D-677): الأرضيّةُ تملأها والهيكلُ يحشو
         محتواه بنفسه — `overflow-hidden` يقصّ الملصقاتِ على زواياها. */
      className={`relative block rounded-2xl border border-border bg-surface overflow-hidden hover:border-accent/40 transition ${className}`}
    >
      {body}
      {/* 🆕 R272 — خيطُ «كم شاهدتَ منها» — لونُ النجاح الواحد، وعلى الحاسوب وحده (صورةُ القوائم المعتمدة) */}
      {progress && progress.total > 0 && progress.watched > 0 ? (
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 hidden desk:block h-1 bg-surface-2">
          <span className="block h-full bg-[color:var(--success)]" style={{ width: `${Math.round((progress.watched / progress.total) * 100)}%` }} />
        </span>
      ) : null}
    </Link>
  );
}

/**
 * 🆕 **هيكلُ بطاقة القائمة — واحدٌ لكلِّ باب، بوجه D-677** (تصميمُ أحمد
 * بلقطتين: «أبغاك تطبق هذا التصميم الجديد لليست، ويطبق في كل مكان:
 * الديسكفري والهوم والمكتبة والبروفايل والكوميونتي — وسواءً الليست لي
 * أو لا، التصميم يكون موحد»).
 *
 * **تشريحُ البطاقة الجديد:**
 *  ١) الملصقاتُ (أو الغلافُ المختار) **أرضيّةُ البطاقة كلِّها** من جهة
 *     النهاية، وحجابٌ من جهة البداية يُقرأ عليه النصّ.
 *  ٢) الاسمُ عريضاً **بسطرين يلتفّان** — ⚖️ **نقضٌ محصورٌ لمشي D-486
 *     في هذه البطاقة بتصميمه**: لقطتُه تُظهر الاسمَ ملتفّاً لا ماشياً.
 *  ٣) وجهُ الصاحب واسمُه، ثمّ عددُ الأعمال.
 *  ٤) **شريطُ الحال في القاع**: ♥ · 💬 · ★ · ↗ **ومفتاحُ التشغيل في طرفه** (D-674).
 *     ⚖️ 🆕 T624 (م٣١ «١أ» — أحمد ٢٨ نوفمبر: «لازم كلّ وحدة فيها الأربع علامات») — **العلاماتُ الأربع دائماً والصفرُ لا يُطبع**
 *     (يعود D-219): الخانةُ الثابتةُ تحفظ التشريح، والرقمُ الغائبُ صفرٌ بلا ضجيج. والأرقامُ من الألف مختصرة (`compactNum`)،
 *     و↗ مثبّتةٌ آخرَ العنقود لا تُقصّ أبداً. و«إضافة للمكتبة» رقاقةٌ تحت سطر العدد (`add`) بدلَ إشارة الحفظ في الزاوية.
 *
 * **والبطاقةُ واحدةٌ في كلِّ سطح** (D-375/D-383): اكتشف والرئيسية
 * والمكتبة والملفّ والمجتمع و`/news` — **فسطحٌ واحدٌ يُعدَّل يغيّرها
 * كلَّها**، وهو حرفُ طلبه.
 */
export function ListCardShell({
  name,
  icon,
  star,
  play,
  add,
  share,
  heart,
  comments,
  action,
  ownerAvatar,
  ownerName,
  countText,
  extra,
  posters,
  cover,
  event,
}: {
  name: string;
  /** رمزٌ قبل الاسم — لقوائم لوبز وطابور «للمشاهدة» */
  icon?: React.ReactNode;
  star?: React.ReactNode;
  /** رقاقةُ التشغيل/الإيقاف (D-674) — طرفُ شريط الحال */
  play?: React.ReactNode;
  /** 🆕 T624 — رقاقةُ «إضافة للمكتبة» تحت سطر العدد (تحلّ محلَّ إشارة الحفظ في الزاوية منذ 249) */
  add?: React.ReactNode;
  /** 🆕 T624 — ↗ مثبّتةٌ آخرَ علامات الحال فلا تُقصّ */
  share?: React.ReactNode;
  heart?: React.ReactNode;
  /** 🆕 عدُّ الآراء (D-677) — خانةُ 💬 في شريط الحال */
  comments?: React.ReactNode;
  action?: React.ReactNode;
  ownerAvatar?: React.ReactNode;
  ownerName?: string | null;
  countText: string;
  /** ذيلُ سطر العدّ — «بترتيب الأحداث» أو جسمُ الجائزة */
  extra?: string;
  posters?: string[];
  cover?: string | null;
  /** 🆕 T474 — قائمةُ الحدث: ملصقُه (رابطٌ جاهز) في آخر خانة وعليه شارةُ العدّ */
  event?: { poster: string | null; badge: string };
}) {
  /* 🆕 T474 — **ملصقُ الحدث يأخذ أوضحَ خانة** (أحمد: «يظهر فالمكان الاسود عاليسار ك استثناء»): الخانةُ الأخيرةُ في جهة النهاية
     أبعدُ ما يكون عن الحجاب، فتأخذ ملصقَ الحدث وما قبلها ملصقاتُ القائمة. وبلا ملصقٍ للحدث تبقى الثالثةُ وعليها الشارة */
  const tiles = posters ?? [];
  const slots = event ? [...tiles.slice(0, 2), event.poster ?? tiles[2] ?? null] : tiles.slice(0, 3);
  const stats = [heart, comments, star].filter(
    (x) => x !== undefined && x !== null && x !== false,
  );
  return (
    /* ⚖️ 🆕 D-1258 — **البطاقةُ داكنةٌ في «النهاري» أيضاً** (أحمد بعد D-1257 في التطبيق: «نفس الشيء نفّذه في الويب»).
       حجابٌ أبيضُ فوق الملصقات يبقى ضباباً مهما خُفِّف — فبطاقةُ الثيم الرسميّ نفسُها تُرسم داخل الصفحة الفاتحة:
       `data-ink="dark"` جزيرةٌ يعرّفها `themeCss` للفاتح وحدَه (في الثيمات الداكنة بلا أثر)، **والهيكلُ يحمل أرضيّتَه
       ولونَ نصِّه بنفسه** لأنّ أغلفتَه الخمسة خارج الجزيرة — الأرضيّةُ `surface` نفسُها التي تلبسها الأغلفة فلا يتبدّل
       شيءٌ في الداكن؛ و`color` موروثةٌ محسوبةً من `body` فتُعاد هنا صراحةً. الحدُّ يبقى للغلاف: من ثيم الصفحة.
       ⚖️ 🆕 D-1270 — **والأرضيّةُ لونُ الصفحة لا `surface`** (أحمد، ٤ أكتوبر، بعد صورةٍ بثلاثة ثيمات: «الأرضيّة
       فقط») — كبطاقة التطبيق (`bg` منذ D-1081): البطاقةُ تذوب في الصفحة وإطارُها يحدّها. ينقض حدَّ D-1258
       («تبقى على وصفة الويب») في اللون وحدَه؛ **وتدرّجُ الحجاب الناعمُ باقٍ** (D-686): وقفاتُ التطبيق (D-1135)
       عُرضت عليه في الصورة نفسِها ورُدّت — عمودُ النصّ هنا ٥٨٪ فيخرج الاسمُ عن جزئها الصلب، وحدُّها يُقرأ قصّاً.
       والحجابُ والهالةُ يتبعان الأرضيّةَ لأنّهما لونُها. */
    <span
      data-ink="dark"
      className="relative block h-full min-h-[10.5rem] isolate bg-[color:var(--background)] text-foreground"
    >
      {/* **الأرضيّة**: الغلافُ المختارُ كاملاً، وإلّا الملصقاتُ الثلاثة
          من جهة النهاية — **والفراغُ أرضيّةُ البطاقة وحدَها** (D-063:
          الغيابُ لا يُزخرف). */}
      {/* 🆕 **واللونُ في مرتبة الغلاف لا فوقه ولا تحته** (D-824):
          **غلافٌ واحدٌ لا اثنان** — **والصورةُ تسبقه لأنّها الأخصّ**
          (اختيرت من أعمال القائمة نفسِها)، **واللونُ يسبق الملصقات**
          لأنّه اختيارُ صاحبها والملصقاتُ افتراضُنا (D-152).
          ⚠️ **ويقع تحت نفس الحجاب**: **النصُّ محبوسٌ في عمود الحجاب**
          (D-686) **فلا يحتاج اللونُ لونَ نصٍّ يقابله** — وهو ما جعل
          سجلَّه بلا قيمتين لكلِّ لون. */}
      {cover ? (
        <span aria-hidden className="absolute inset-0">
          <Image src={cover} alt="" fill sizes="(max-width: 640px) 100vw, 320px" className="object-cover" />
        </span>
      /* 🗑️ **وفرعُ اللون سقط** (D-848): **الأرضيّةُ غلافٌ مختارٌ
         وإلّا ملصقاتُ القائمة** — **ولا مرتبةَ ثالثةً بينهما.** */
      ) : (
        slots.length > 0 && (
          <span aria-hidden className="absolute inset-y-0 end-0 w-[72%] flex justify-end">
            {slots.map((url, i) =>
              event && i === slots.length - 1 ? (
                /* 🆕 T474 — **خانةُ الحدث: تكبيرٌ متوسّط** (نموذجُ أحمد «اليسار عاجبتني اكثر»): يظهر ٧٢٪ من عرض الملصق ملتصقاً
                   بالقاع، وفوقه الملصقُ نفسُه مموّهاً معتماً يحمل الشارة — فالقناعُ والاسمُ واضحان والشارةُ لا تغطّي وجهاً.
                   والحافّةُ العليا تذوب في المموّه (`mask-image`) لا خطٌّ يقطعها */
                <span key={i} className="relative h-full flex-1 min-w-0">
                  {url ? (
                    <span className="absolute inset-0 overflow-hidden">
                      <Image src={url} alt="" {...POSTER_INTRINSIC.w185} className="absolute inset-0 w-full h-full object-cover scale-110 blur-md brightness-[.55]" />
                      <Image src={url} alt="" {...POSTER_INTRINSIC.w185} className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[139%] max-w-none h-auto [mask-image:linear-gradient(to_bottom,transparent,black_1.25rem)]" />
                    </span>
                  ) : null}
                  {/* الشارةُ صفراءُ لونِ الهويّة — والجزيرةُ الداكنة (`data-ink`) تُبقيها هي نفسَها في «النهاري».
                      ⚖️ **صغيرةٌ ووسطَ الخانة لا تتجاوزها** (أحمد: «الشارة الصفراء كبيرة … هي لعمل دومزداي فقط لا تدخل عالعمل
                      الثاني» ثمّ «أ»): ٩px وحشوةٌ ٤، وسقفُها عرضُ الخانة. **ونصٌّ أطولُ منها يمشي ولا يُقصّ** («Tomorrow» — أحمد:
                      «خليها متحركه عشان تظهر بشكل كامل»): `MarqueeText` نفسُه لا حركةٌ ثانية، ولا يحرّك إلا ما فاض */}
                  <span className="absolute top-1.5 inset-x-0 flex justify-center px-1">
                    <span className="min-w-0 max-w-full rounded-full bg-accent px-1 py-px text-[9px] font-bold leading-tight text-[color:var(--on-accent)] shadow-sm">
                      <MarqueeText text={event.badge} />
                    </span>
                  </span>
                </span>
              ) : url ? (
                <span key={i} className="relative h-full flex-1 min-w-0">
                  <Image src={url} alt="" {...POSTER_INTRINSIC.w185} className="absolute inset-0 w-full h-full object-cover" />
                </span>
              ) : null,
            )}
          </span>
        )
      )}
      {/* **الحجابُ بلون أرضيّة البطاقة نفسِه** (لونُ الصفحة منذ D-1270) — فيصحّ في `daylight` بلا رقمٍ
          أصمّ (رمزُ الثيم لا لونٌ مكتوب)، **واتّجاهُه اتّجاهُ القراءة**
          (القاعدة ١٧).
          ⚖️ 🆕 **وانحسر عن الملصقات** (D-678، حكمُ أحمد على المنشور:
          «الضلام سيء كأنه غبار وأغلب البوسترات ما هي واضحة»): كان
          يمتدّ إلى آخر البطاقة بعتمة ١٠٪ **وفوقَه حزامٌ سفليٌّ كامل**
          — **فقُرئ غباراً لا حجاباً.** صار يذوب إلى الصفر عند ٧٢٪
          **وسقط الحزامُ السفليّ**: شريطُ الحال يجلس في الجهة الداكنة
          أصلاً، **ورقاقةُ المفتاح تحمل أرضيّتها بنفسها.**
          🆕 **ثمّ صار «ذكيّاً» (D-686، حكمُه: «خله ذكي حول الكلام
          والأيقونات بحيث البوسترات واضحة»)**: الذوبانُ اكتمل عند ٦٠٪،
          **والنصوصُ حُبست في عموده** (`max-w-[58%]` — نصٌّ لا يغادر
          حجابَه لا يحتاج حجاباً يطارده)، **وعنقودُ الحال لبس هالتَه
          المحلّيّة** — العتمةُ تتبع الكلامَ لا تفترش البطاقة. */}
      <span
        aria-hidden
        className="absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-[color:var(--background)] from-[32%] via-[color:var(--background)]/60 via-[44%] to-transparent to-[60%]"
      />

      <span className="relative flex h-full min-h-[10.5rem] flex-col p-3.5">
        <span className="flex items-start gap-1.5">
          {icon && <span className="shrink-0 mt-0.5">{icon}</span>}
          <span dir="auto" className="min-w-0 flex-1 max-w-[64%] text-15 font-bold leading-snug line-clamp-2 break-words">
            {name}
          </span>
          {action && <span className="shrink-0">{action}</span>}
        </span>
        {(ownerAvatar || ownerName) && (
          <span className="mt-1.5 flex items-center gap-1.5 text-12 text-muted min-w-0 max-w-[58%]">
            {ownerAvatar}
            {ownerName && <span className="truncate">{ownerName}</span>}
          </span>
        )}
        <span className="mt-1 text-12 text-muted min-w-0 max-w-[58%] truncate">
          {countText}
          {extra ?? ""}
          {/* الشارةُ في طبقة الملصقات المخفيّة عن قارئ الشاشة — فيُقال العدُّ هنا */}
          {event ? <span className="sr-only"> · {event.badge}</span> : null}
        </span>
        {add ? <span className="mt-2 flex">{add}</span> : null}

        {(stats.length > 0 || play || share) && (
          <span className="mt-auto pt-3 flex items-center min-w-0">
            {(stats.length > 0 || share) && (
              /* **هالةُ العنقود المحلّيّة** (D-686): أرضيّةٌ بعرض محتواه
                 لا حزامٌ بعرض البطاقة (نقضُ الحزامِ في D-678 باقٍ) —
                 فالملصقاتُ بين العنقود والمفتاح صافية.
                 🆕 T624 — الفواصلُ ٢ لا ٢٫٥ كي تتّسع الأربع، والعنقودُ يتقلّص (الرقمُ قبل الرمز) و↗ خارجَه لا يتقلّص */
              <span className="flex items-center min-w-0 rounded-full bg-[color:var(--background)]/70 -ms-1.5 px-2 py-1">
                <span className="flex items-center min-w-0 overflow-hidden">
                  {stats.map((node, i) => (
                    <span key={i} className="flex items-center shrink-0">
                      {i > 0 && (
                        <span aria-hidden className="w-px h-4 bg-[color:var(--divider)] mx-2" />
                      )}
                      {node}
                    </span>
                  ))}
                </span>
                {share ? (
                  <span className="flex items-center shrink-0">
                    {stats.length > 0 && <span aria-hidden className="w-px h-4 bg-[color:var(--divider)] mx-2" />}
                    {share}
                  </span>
                ) : null}
              </span>
            )}
            {play && (
              <span className="ms-auto ps-2 shrink-0 flex items-center gap-2">
                {play}
              </span>
            )}
          </span>
        )}
      </span>
    </span>
  );
}

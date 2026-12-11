import { plainReview } from "@/core/reviewMarkup";
import Link from "next/link";
import { boardRows } from "@/core/communityFeed";
import Image from "next/image";
import { posterUrl, backdropUrl } from "@/lib/tmdb";
import { getDict, num, type Locale } from "@/core/i18n";
import { timeAgoShort } from "@/core/when";
import { dirOf, alignOf } from "@/core/dir";
import type {
  PeopleLeaderRow,
  PeopleTopReviewRow,
  PersonaBoardRow,
  PublicListCard,
  TalkRoom,
} from "@/lib/data";
import { PersonName } from "./PersonRow";
import { PERSONA_BOARD, personaLang, personaOf, personaReviewsLabel } from "@/core/personas";
import { FollowUserButton } from "./FollowUserButton";
import { PosterRail, RailItem } from "./PosterRail";
import { RailScroll } from "./RailScroll";
import { CommunityListCard } from "./PublicListsRail";
import { TalkRoomCard } from "./WorksTalk";
import { SpoilerText } from "./SpoilerText";
import { Icon, type IconName } from "./Icon";

/**
 * **أقسامُ تبويب «الناس»** (D-263 · D-264 · الهجرتان ٨١ و٨٢).
 *
 * ================= ⚠️ إعادةُ تصميمٍ بلوحة أحمد =================
 *
 * **حكمُ أحمد على النسخة الأولى: «التصميم سيء».** وكانت صفوفاً مكدّسةً
 * بخطوطٍ فاصلة — **وهي وصفةُ خطٍّ يُمسح لا وصفةُ لوحةٍ تُتصفَّح**:
 * الصفُّ الطويل يقول «اقرأني بالترتيب»، **واللوحةُ تقول «انظر من هنا»**.
 * فصارت **بطاقاتٍ ثلاثاً في الصفّ**، ولكلِّ قسمٍ **رأسٌ برمزٍ و«عرض
 * الكل»** كما في لوحته حرفاً.
 *
 * ================= وما لم يُنقل من اللوحة، ولماذا =================
 *
 * **١) «٢٤٥ نقطة» لم تُنقل** — **وأحمد أكّد العددَ الصريح بسؤالٍ ثانٍ.**
 * فالبطاقةُ تحمل «٨ تفاعلات» **ومكوّناتِها تحتها** (مشاركة · رأي ·
 * إعجاب): **رقمٌ لا يستطيع أحدٌ مراجعتَه يُفقِد الثقةَ بالصفحة كلِّها**
 * (D-219). **والمراجعةُ تُكتب ولا تُترك ممكنة** — ولهذا سطران لا سطر.
 *
 * **٢) «تطابق ٩٢٪» ورقاقاتُ الأنواع لم تُنقل** (اختيارُ أحمد): **لا
 * نملك أيّاً منهما في القاعدة**، ونسبةٌ مخترَعةٌ هي «النقطة» نفسُها في
 * ثوبٍ آخر. **والسببُ الحقيقيُّ في موضعها**: «يشاركك ٦ أعمال» — محسوبٌ
 * من مكتبتك وقابلٌ للمراجعة (D-216/D-126).
 *
 * **٣) قسما المتابعة صارا واحداً** (اختيارُ أحمد): مصدرُهما عندنا
 * `people_to_follow` وحدها، **وقسمان من مصدرٍ واحد يعرضان الأشخاصَ
 * أنفسَهم مرّتين** — وقد تكرّر Razan وM7MD في اللوحة نفسِها.
 * ⚠️ **ثم حُذف القسمُ الموحَّد كلُّه في D-270** بحكم أحمد، **وحُذف معه
 * «ما أضافه الأعضاء إلى مكتباتهم»** — انظر التذييل آخرَ الملفّ.
 *
 * ================= وأربعةُ أقسامٍ اليوم =================
 *
 * **مميّزون · الأكثرُ مشاركةً هذا الأسبوع · أعلى التعليقات · نجومٌ
 * صاعدون** (D-270، ترتيبُ أحمد). **وثلاثةٌ منها لوحةُ نشاطٍ واحدة
 * بثلاثة أوضاع** — لا ثلاثةُ مكوّنات.
 *
 * ================= ولا قسمَ فارغاً يُرسم =================
 *
 * كلُّ مكوّنٍ هنا يعيد `null` حين لا صفَّ له، **والصفحةُ تُعلن الفراغَ
 * مرّةً واحدةً حين تفرغ الأربعةُ معاً** (D-181/D-263).
 */

/**
 * **ألوانُ رموزِ الأقسام** (D-268، طلبُ أحمد: «رموزٌ ملوّنة كما في
 * لوحتي»).
 *
 * ⚠️ **وهذه علاماتُ أقسامٍ لا ألوانُ حالة** — والفرقُ يُقال صراحةً كي
 * لا تُقرأ نقضاً لـD-003 («اللون يحمل الحالة، ولون نجاح واحد لا
 * اثنان»): **لا أحدَ منها يعني نجاحاً ولا خطأً ولا تحذيراً**، هي
 * فهرسٌ بصريٌّ يميّز عناوينَ متجاورة. **وحالاتُ التطبيق تبقى على
 * `--accent` و`--success` وحدهما.**
 *
 * **وهي هنا في خريطةٍ واحدة لا مبثوثةٌ في النداءات** — **خامسٌ يُضاف
 * يُضاف هنا** (D-145: وصفةٌ لا نسخة).
 */
const SECTION_TONE = {
  /** 🆕 T896 ✍️ الورديُّ لـ«كتّاب مخضرمون» — لونٌ لم يشغله قسمٌ قبله */
  veterans: "text-[#F472B6]",
  /** ✨ البنفسجيُّ للمميّزين — ورث لونَ الاقتراحات المحذوفة (D-270) */
  featured: "text-[#A78BFA]",
  /** 🏆 الذهبُ لونُ العلامة أصلاً — والمرتبةُ الأولى تستحقّه */
  top: "text-accent",
  /** ❤️ */
  reviews: "text-[#F26D6D]",
  /** 🔥 */
  rising: "text-[#FB923C]",
  /**
   * 🆕 💬 **الفيروزيُّ للعمل الذي يدور حوله الكلام** (D-291).
   * **والخمسةُ فوقه شغلت البنفسجيَّ والذهبَ والأحمرَ والأزرقَ
   * والبرتقاليّ** — **والفيروزيُّ آخرُ درجةٍ تُميَّز عنها كلِّها بنظرة.**
   * ⚠️ **وليس أخضرَ النجاح** (`#90CEA1`): ذاك حالةُ «شاهدته» وله معنًى
   * محجوز، **ولونٌ واحدٌ لمعنيين هو ما تمنعه القاعدة ٣.**
   */
  talked: "text-[#2DD4BF]",
} as const;

/* ============================================================
   وصفةُ القسم — رأسٌ برمزٍ و«عرض الكل»
   ============================================================
   **رمزٌ من `Icon.tsx` لا إيموجي**: لوحةُ أحمد ملوّنةٌ بالإيموجي،
   **والإيموجي يُرسم بخطّ النظام فيختلف شكلاً ولوناً بين أندرويد وآيفون**
   — وهو نصُّ قرارِ `Icon.tsx` منذ أوّل يوم. **الرموزُ ترث `currentColor`
   فتتبع الثيم**، ولا عائلةَ ثانية (D-002). */
export function BoardSection({
  icon,
  tone,
  title,
  seeAllHref,
  seeAllLabel,
  children,
}: {
  icon: IconName;
  /** **لونُ رمزِ القسم** — انظر `SECTION_TONE` (D-268) */
  tone?: string;
  title: string;
  seeAllHref?: string;
  seeAllLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      /* **ولا خطَّ فاصلاً بين الأقسام** (D-269، طلبُ أحمد بلقطتين للخطّ
         وحده): **البطاقاتُ تفصل نفسَها بحوافّها**، والخطُّ فوقها فاصلٌ
         ثانٍ لِما هو مفصولٌ أصلاً — **وهو منطقُ D-134 نفسُه** (خطٌّ
         فاصلٌ واحد لا خطّان). **والمسافةُ وحدَها تفصل.** */
      className="mt-7 first:mt-0"
    >
      <header className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-15 font-bold min-w-0">
            <Icon name={icon} size={17} className={`shrink-0 ${tone ?? "text-accent"}`} />
            <span className="truncate">{title}</span>
          </h2>
        </div>
        {seeAllHref && seeAllLabel && (
          <Link
            href={seeAllHref}
            prefetch={false}
            className="shrink-0 mt-0.5 text-12 text-muted hover:text-accent transition"
          >
            {seeAllLabel}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/* **⚠️ `PeopleSearch` حُذف في يومه** (D-267، طلبُ أحمد: «احذف البحث لأنه
   مضاف في البحث عندي خيار ناس»): **بحثُ الشريط العلويّ فيه تبويبُ «أشخاص»
   منذ زمن** — فكان الحقلُ هنا **سطحاً ثانياً لسؤالٍ واحد** (D-222)،
   وبناؤه كان خطأَ جردٍ لا خطأَ تنفيذ: **قرأتُ «بلا سطحٍ هنا» في `05`
   ولم أفحص الأسطحَ الأخرى** — وقاعدةُ D-262 كانت تسأل: **هل هو مبنيٌّ
   وغيرُ موصول؟ بل كان مبنيّاً وموصولاً في مكانٍ آخر.**
   و`searchPeople` باقيةٌ لقارئها القائم (ورقةُ المحادثات وبحثُ الشريط). */

/** **ثلاثٌ في الصفّ على كل عرض** — وبطاقةُ الشخص واحدةٌ في الأقسام الثلاثة */
function CardGrid({ children, deskFive = false }: { children: React.ReactNode; deskFive?: boolean }) {
  /* 🆕 R283 — **خمسٌ في الصفّ على الحاسوب** (أحمد «أ»): العمودُ العريضُ يتّسع لخمس، والهاتفُ يبقى على ثلاث */
  return <ul className={`grid grid-cols-3 gap-2.5 ${deskFive ? "desk:grid-cols-5 desk:gap-3" : ""}`}>{children}</ul>;
}

function PersonCard({
  children,
  as: Tag = "li",
  deskOnly = false,
}: {
  children: React.ReactNode;
  /** 🆕 R283 — بطاقةٌ لا تُرسم إلّا على الحاسوب (الرابعةُ والخامسة في صفِّ الخمس) */
  deskOnly?: boolean;
  /** 🆕 D-1608b — `div` في الصفّ الأفقيّ (`RailScroll` ليس قائمة `ul`) — البطاقةُ نفسُها */
  as?: "li" | "div";
}) {
  return (
    <Tag className={`${deskOnly ? "hidden desk:flex" : "flex"} flex-col items-center gap-2 p-3 rounded-2xl bg-surface border border-border`}>
      {children}
    </Tag>
  );
}

/**
 * **شارةُ المرتبة** — ذهبٌ وفضّةٌ وبرونز كما في اللوحة، **وما بعد الثالث
 * رقمٌ صامت**: الميداليةُ تمييزٌ، **وميداليةٌ للعاشر تُلغي معنى الأولى.**
 */
function RankBadge({ rank, locale }: { rank: number; locale: Locale }) {
  const tone =
    rank === 1
      ? "bg-accent text-black"
      : rank === 2
        ? "bg-[#C8CCD4] text-black"
        : rank === 3
          ? "bg-[#B77B45] text-white"
          : "bg-surface-2 text-muted border border-border";
  return (
    <span
      aria-hidden
      className={`absolute -bottom-1 -start-1 w-[22px] h-[22px] rounded-full grid place-items-center text-12 font-extrabold tabular-nums ${tone}`}
    >
      {num(rank, locale)}
    </span>
  );
}

/**
 * **لوحةُ النشاط — ثلاثةُ أقسامٍ بمكوّنٍ واحد** (D-198 · D-270).
 *
 * `mode="top"` يسأل عن **حجم** نافذة الأسبوع، و`mode="rising"` عن **الفرق**
 * بينها وبين التي قبلها — **ونداءٌ واحدٌ يخدمهما** لأن الدالّةَ ترجع
 * النافذتين معاً فالواجهةُ تطرح.
 * **و`mode="featured"` نافذةٌ أخرى بالكامل** (تسعون يوماً، الهجرة ٨٥)
 * **فصفوفُه تأتي من نداءٍ ثانٍ** — ولذلك `rows` تُمرَّر من الصفحة ولا
 * يفترض المكوّنُ مصدرَها.
 *
 * ⚠️ **والشكلُ واحدٌ فالمكوّنُ واحد** (D-145/D-222): ثلاثةُ أقسامٍ تعرض
 * **وجهاً ورقماً وتفصيلَه**، **ونسخةٌ ثالثة من بطاقةِ شخصٍ كانت ستكون
 * العائلةَ الرابعة.** **والمختلفُ ثلاثةُ أشياءٍ فقط**: الفرز، والميدالية،
 * والعنوان.
 *
 * ⚠️ **والفرزُ هنا لا في SQL**: الدالّةُ ترتّب بالمجموع، **والصاعدُ قد
 * يكون العاشرَ مجموعاً وهو الأوّل فرقاً** — فلو قُصّت القائمةُ في القاعدة
 * بثلاثةٍ لصار القسمُ الثاني نسخةً من الأوّل بترتيبٍ آخر.
 *
 * **والنافذةُ أسبوعٌ تقويميٌّ يبدأ السبت** (D-265، طلبُ أحمد «خلها يتصفر
 * كل سبت» — **نقضٌ صريحٌ لجوابه في D-264**): المرساةُ في SQL بتوقيت
 * الرياض، **فالرقمُ يقف يومَ السبت ولا يتدحرج.**
 */
export function PeopleLeaderboard({
  rows,
  locale,
  mode,
  limit = 3,
  seeAllHref,
  meId,
  following,
  follow = false,
  deskFive = false,
}: {
  rows: PeopleLeaderRow[];
  locale: Locale;
  mode: "top" | "rising" | "featured" | "veterans";
  limit?: number;
  /** 🆕 R283 — صفُّ خمسٍ على الحاسوب: يُجلب خمسةٌ ويُخفى ما بعد `limit` على الهاتف */
  deskFive?: boolean;
  seeAllHref?: string;
  /**
   * 🆕 **أتُعرض علامةُ المتابعة؟** (D-281) — **`false` في المعاينة
   * و`true` في «عرض الكل»**، بحكم أحمد.
   *
   * **وهو صريحٌ لا مستنتَجٌ من `seeAllHref`**: صحيحٌ أن المعاينةَ وحدَها
   * تحمل رابطَ «الكل» اليوم، **لكنّ ربطَ فعلٍ بغياب رابطٍ اقترانٌ ينكسر
   * صامتاً** يومَ يظهر قسمٌ بلا رابط. **ما يُقصد يُكتب.**
   */
  follow?: boolean;
  /**
   * 🆕 **هويّتي — فلا يُعرض عليَّ أن أتابع نفسي** (D-275).
   */
  meId?: string;
  /**
   * 🆕 **من أتابعهم** (D-275) — **والحالةُ الابتدائية تأتي من الخادم**:
   * القسمُ يعرض الناسَ كلَّهم لا الغرباءَ وحدهم، **و«متابعة» تحت اسمِ من
   * تتابعه كذبةٌ يراها صاحبُها في الحال** (D-216).
   * **ونداءٌ واحدٌ مخزَّنٌ للصفحة** لا سؤالٌ من كل بطاقة (D-205/D-223).
   */
  following?: Set<string>;
}) {
  const t = getDict(locale);

  /* **ومن لم يصعد لا يظهر في «الصاعدين»**: فرقٌ صفرٌ أو سالبٌ ليس
     صعوداً، **و«زاد ٠» تحت عنوانٍ يقول «صاعدون» تكذب** (D-216).
     **و«المميّزون» يُفرزون بالمجموع كـ«الأكثر»** — والفرقُ نافذتُهما
     لا قاعدةُ فرزهما، **و`prevTotal` تصل صفراً فيهم دائماً.** */
  /* 🆕 النصُّ في `core/communityFeed.ts` (M0) — البابُ يقصّ القسمَ بالدالّة نفسِها */
  const list = boardRows(rows, mode, deskFive ? Math.max(limit, 5) : limit);

  if (!list.length) return null;

  const icon: IconName =
    mode === "veterans" ? "edit" : mode === "featured" ? "sparkle-star" : mode === "top" ? "chart" : "trending";
  const tone =
    mode === "veterans"
      ? SECTION_TONE.veterans
      : mode === "featured"
      ? SECTION_TONE.featured
      : mode === "top"
        ? SECTION_TONE.top
        : SECTION_TONE.rising;
  const title =
    mode === "veterans"
      ? t.peopleBoardVeterans
      : mode === "featured"
      ? t.peopleBoardFeatured
      : mode === "top"
        ? t.peopleBoardTop
        : t.peopleBoardRising;

  return (
    <BoardSection
      icon={icon}
      tone={tone}
      title={title}
      /* ⚖️ **وسقط سطرُ «آخر ٩٠ يوماً»** (D-283، طلبُ أحمد: «احذف هذي
         العبارة»)، **🆕 وسقطت معه خانتُه اليوم** (D-303): **بقيت ثلاثةَ
         أسابيعَ بلا قارئٍ واحد** — **ومعاملٌ يُحتفظ به «لمن يحتاجه
         لاحقاً» هو تعريفُ ما تمنعه D-214**: يُقرأ في كل مراجعةٍ، ويُحمل
         في كل توقيع، **ولا يرسم شيئاً.** **وإرجاعُه ثلاثةُ أسطرٍ يومَ
         يُطلب.**
         ⚠️ **والثمنُ يُقال:** كُتب السطرُ في D-270 لأن «مميّزون» تُقرأ
         «اخترناهم بأيدينا» وهم محسوبون. **وأحمد رآه ثم حكم** — وحكمٌ
         بعد رؤيةٍ غيرُ حكمٍ عن غياب (D-270). */
      seeAllHref={seeAllHref}
      seeAllLabel={t.seeAll}
    >
      <CardGrid deskFive={deskFive}>
        {list.map((p, i) => (
          <PersonCard key={p.id} deskOnly={deskFive && i >= limit}>
            <PersonName
              person={p}
              t={t}
              size={56}
              vertical
              /* **الميداليةُ للوحة الأسبوع وحدها**: الصعودُ ليس ترتيباً
                 دائماً بل حركةَ أسبوع، **و«المميّزون» ثلاثةٌ متساوون في
                 صفةٍ واحدة لا سبّاقٌ ووصيف** — **وميداليةٌ في قسمين
                 تُلغي معنى الأولى** (حجّةُ `RankBadge` نفسُها). */
              badge={mode === "top" ? <RankBadge rank={i + 1} locale={locale} /> : undefined}
              /* **علامةُ المتابعة على حافّة الوجه — وفي «عرض الكل» وحدَه**
                 (D-281، طلبُ أحمد). **والزاويتان متقابلتان** فلا تصطدم
                 بالميدالية: هذه `top-end` وتلك `bottom-start`. */
              corner={
                follow && meId && p.id !== meId ? (
                  <FollowUserButton
                    variant="corner"
                    targetId={p.id}
                    locale={locale}
                    initialFollowing={following?.has(p.id) ?? false}
                  />
                ) : undefined
              }
              sub={
                <>
                  <span
                    className={`block text-12 font-bold tabular-nums ${
                      mode === "rising" ? "text-success" : "text-accent"
                    }`}
                  >
                    {mode === "rising"
                      ? t.peopleBoardDelta(p.total - p.prevTotal)
                      : /* 🆕 T896 — المخضرمون بعدد مراجعاتهم كلِّها (المكتوبةُ هنا والمستوردة) */
                        mode === "veterans"
                        ? t.peopleBoardReviews(p.reviews)
                        : t.peopleBoardActions(p.total)}
                  </span>
                  {/* **مكوّناتُ الرقم تحته** — وهي سببُ بقاء العدد صريحاً.
                      ⚠️ **وفي «الصاعدين» الرقمان اللذان يُطرحان لا
                      المكوّنات** (D-275): المكوّناتُ تجمع `total` **والعنوانُ
                      فرقٌ**، فكانت تكذب كلَّ أسبوعٍ يكون فيه رصيدٌ سابق —
                      **وتصادفت مع الحقّ ما دام `prev = 0`.** */}
                  <span className="block mt-0.5 min-h-[1.3em] text-[10px] opacity-80">
                    {mode === "rising"
                      ? t.peopleBoardVsLast(p.total, p.prevTotal)
                      : mode === "veterans"
                      ? null
                      : /* ⚖️ **والإعجابُ خرج من المكوّنات** (D-288، بعد
                           تشغيل ٨٩): **`total` صار مشاركاتٍ وآراءَ فقط**،
                           **وتفصيلٌ يذكر ثالثاً لا يجمعه العنوانُ كذبٌ**
                           (D-219/D-275). */
                        t.peopleBoardBreakdown(p.posts, p.reviews)}
                  </span>
                </>
              }
            />

            {/* ⚖️ **وسقط الزرُّ العريض تحت الوجه** (D-281 ينقض شكلَ D-275
                لا حجّتَه، بحكم أحمد: «حركة إضافة هذي ألغيها بالكامل…
                وما تكون هنا لأنها تسوّي للصفحة»).
                **وحجّةُ D-275 باقيةٌ حرفاً**: سطحُ اكتشافٍ بلا فعلٍ معرضٌ
                لا اكتشاف — **والفعلُ لم يُحذف، انتقل.**
                **وثلاثةُ أزرارٍ عريضة × أربعةِ أقسام = اثنا عشر نداءً
                للفعل في لوحةٍ وظيفتُها أن تُقرأ**: الصفحةُ تطول
                والبطاقاتُ تثقل، **وسطحُ العرض يصير سطحَ إدارة.**
                **فالمعاينةُ تُقرأ، و«عرض الكل» يُعمل فيه.** */}
          </PersonCard>
        ))}
      </CardGrid>
    </BoardSection>
  );
}

/**
 * **أعلى التعليقات إعجاباً** — **ثلاثةٌ لا واحد** (طلبُ أحمد، الهجرة ٨٢).
 *
 * **وواحدٌ كان قليلاً بحقّ:** قسمٌ يعرض صفّاً واحداً **لا يُقرأ قسماً بل
 * استثناء**، وثلاثةٌ تُظهر أن للموقع كلاماً يُعجب الناس. **والسقفُ كان
 * `limit 1` في جسم الدالّة** فلم يكن للواجهة أن تطلب أكثر — **حدٌّ
 * متجمّدٌ لا حارس** (D-193/D-264).
 *
 * **والبطاقةُ بابٌ إلى `/review`** حيث الردودُ والإعجاب، **ولا نسخةَ
 * ثانية من شريط الأفعال** (D-224). **والوجهُ في البداية والملصقُ في
 * النهاية** — عائلةُ صفّ النشاط نفسُها (D-222)، لا عائلةُ بطاقةِ الغرفة
 * التي لا وجهَ فيها (D-257).
 */
/**
 * 🆕 **ما يحفظه الناس — صفٌّ أفقيٌّ يكسر إيقاعَ اللوحة** (D-290، بلاغُ
 * أحمد على أوّل نسخة: «العنوان غيّره، والتصميم وطريقة العرض غيّرها…
 * وأنا أحتاج شيئاً بينهم يكسر طابعَ التكرار، وكان في بالي قائمة
 * الليست»).
 *
 * ================= لماذا صفٌّ أفقيٌّ لا صفوفٌ مكدّسة =================
 *
 * **الأقسامُ الأربعةُ حوله كلُّها إيقاعٌ واحد**: عنوانٌ ثم بطاقاتُ وجوهٍ
 * متجاورة. **ونسختي الأولى كانت صفّاً مكدّساً بملصقاتٍ صغيرة** — **شكلاً
 * خامساً من العائلة نفسِها، فلم تكسر شيئاً.**
 * **والكسرُ يقع بالإيقاع لا بالمحتوى**: صفٌّ **يُسحب أفقيّاً** ببطاقاتٍ
 * عريضةٍ فيها ثلاثةُ ملصقات **يختلف عن شبكة الوجوه في اتّجاهه وحجمه
 * معاً** — فتقع العينُ عليه فتعرف أنها غيّرت الموضوع.
 *
 * ================= ولا بطاقةَ جديدة =================
 *
 * **`CommunityListCard` مبنيّةٌ منذ D-063 وتخدم ثلاثةَ أبواب** (اكتشف ·
 * قوائمي المحفوظة · قوائم الشخص) — **وهذا رابعُها** (D-068/D-262: أرخصُ
 * مكوّنٍ هو الذي لا يُكتب، **وقبل أن يُبنى شيء يُسأل: أهو مبنيٌّ في
 * مكانٍ آخر؟**). **وسطرُ العدّ وحدَه اختلف** فصار `countLabel`.
 *
 * **و`PosterRail` هي ترويسةُ الصفّ نفسُها** التي تحملها رفوفُ التطبيق —
 * **بعنوانٍ ورمزٍ ورابط «الكل»**، فلا ترويسةَ ثانيةٌ تُخترع لهذا القسم
 * (D-002).
 */
export function TopSavedLists({
  cards,
  locale,
  seeAllHref,
  phone,
}: {
  /** 🆕 R283 — سقفُ الصفّ على الهاتف حين تطلب الصفحةُ أكثرَ لشبكة الحاسوب */
  phone?: number;
  /**
   * 🆕 **بطاقاتٌ مشكَّلةٌ من البوّابة نفسِها** (D-375، بلاغُ أحمد: «شكل
   * الليست في الأعضاء لازم تكون مثل شكلها في كل مكان، لها قلب ولها نجمة
   * تقييم بعددهم»).
   *
   * **وكانت تُبنى هنا باليد من عائد `top_saved_lists`** — بلا وجهِ صاحبٍ
   * ولا ♥ ولا ★ ولا زرِّ حفظ، **ومكانَها سطرُ «N save» نصّاً** —
   * **فبطاقةٌ واحدةٌ تُقرأ بشكلين في بابين** (القاعدة ٦/D-068).
   * **والآن `shapeListCards` تشكّلها كما تشكّل بطاقةَ اكتشف والمكتبة
   * وصفحةِ الشخص** — **مكانٌ واحدٌ تُبنى فيه البطاقة.**
   */
  /* ✅ **وحزامُ النشر (`rows`) سقط في الرفعة التالية كما وُعد** (D-028/D-214) */
  cards: PublicListCard[];
  locale: Locale;
  seeAllHref?: string;
}) {
  const t = getDict(locale);
  /* **ومن لا شيءَ له لا يُعرض في لوحة** (D-181) — والقسمُ يغيب كلُّه */
  if (!cards.length) return null;

  return (
    <>
    <PosterRail
      title={t.peopleBoardSavedLists}
      icon="bookmark"
      iconColor="#60A5FA"
      href={seeAllHref}
      seeAllLabel={seeAllHref ? t.seeAll : undefined}
      /* **هامشُ أقسام اللوحة نفسُه** (بلاغُ أحمد: «الكلام لاصق في
         الكارد»): قسمُ `PosterRail` عارٍ لأن صفوفَ الصفحات الأخرى
         تُباعدها حاويتُها — **وهنا كلُّ قسمٍ يحمل هامشَه** (وصفةُ
         `BoardSection` حرفاً). */
      className="mt-7 first:mt-0 desk:hidden"
    >
      {(phone ? cards.slice(0, phone) : cards).map((c) => (
        /* **`wide` لا الافتراضي** — خانةُ الملصق أضيقُ من بطاقة قائمة
           (D-084)، **والبطاقاتُ كانت تتراكب.** */
        <RailItem key={c.id} size="list">
          {/* ⚖️ **وسقط `countLabel` معها** (نقضُ D-290 المسجَّل): كُتب يومَ
              كانت البطاقةُ بلا ♥، **فكان «N save» هو الرقمَ الوحيد** —
              **واليومَ القلبُ يحمل العددَ نفسَه في موضعه من كلِّ بطاقة**،
              **ورقمٌ يُطبع مرّتين في بطاقةٍ واحدة يُقرأ رقمين** (D-223/D-357). */}
          <CommunityListCard list={c} locale={locale} className="w-full" />
        </RailItem>
      ))}
    </PosterRail>
    {/* 🆕 R283 — **على الحاسوب شبكةُ أربع لا صفٌّ يُسحب** (أحمد «أ»): السحبُ إيماءةُ إصبع، والفأرةُ ترى أربعاً معاً */}
    <div className="hidden desk:block mt-7">
      <BoardSection icon="bookmark" tone="text-[#60A5FA]" title={t.peopleBoardSavedLists} seeAllHref={seeAllHref} seeAllLabel={seeAllHref ? t.seeAll : undefined}>
        <ul className="grid grid-cols-4 gap-3">
          {cards.slice(0, 4).map((c) => (
            <li key={c.id} className="min-w-0">
              <CommunityListCard list={c} locale={locale} className="w-full" />
            </li>
          ))}
        </ul>
      </BoardSection>
    </div>
    </>
  );
}

/**
 * 🆕 **«العملُ الذي يدور حوله الكلام» — بطاقةٌ عريضةٌ واحدة** (D-291،
 * اقتراحٌ في `05_Todo` أقرّه أحمد).
 *
 * ================= لماذا بطاقةٌ واحدةٌ لا قسمٌ سادس =================
 *
 * **الشكوى كانت «أحتاج شيئاً بينهم يكسر طابعَ التكرار»** (D-290)،
 * **ورفُّ القوائم كسره بالاتّجاه** — أفقيٌّ وسط شبكاتٍ رأسيّة.
 * **وهذه تكسره بالحجم**: بطاقةٌ واحدةٌ بعرض اللوحة كلِّها **وسط أقسامٍ
 * كلُّها ثلاثةُ عناصرَ في صفّ.** **وكسرانِ مختلفانِ خيرٌ من كسرٍ يتكرّر**
 * — **ورفٌّ ثانٍ كان سيصير هو نفسُه الإيقاعَ الذي يُكسر.**
 *
 * **وهي أيضاً الترتيبُ الوحيدُ في اللوحة الذي ليس عن شخص**: أربعةٌ
 * ترتّب الناسَ وما يصنعون، **وهذا يرتّب عملاً** — **فاختلافُه في
 * الشكل صادقٌ لأن اختلافَه في النوع حقيقيّ** (D-290: الكسرُ يقع
 * بالإيقاع، **وهنا الإيقاعُ والمضمونُ اختلفا معاً**).
 *
 * ================= 🆕 D-311 — «هذا الأسبوع» عادت بصدقها ==============
 *
 * **العبارةُ سقطت يومَ D-291 عمداً** لأن `title_talk_rooms` كانت تُرجع
 * عدَّ العمر كلِّه، **وعنوانٌ يقول «هذا الأسبوع» فوق رقمٍ عمرُه سنةٌ هو
 * الرقمُ الذي لا يستطيع أحدٌ مراجعتَه** (D-219). **والهجرةُ ٩٦ أعطت
 * الدالّةَ `posts_week` بمرساة سبت الرياض نفسِها** (D-265) — فعاد
 * العنوانُ والرقمُ يملكان النافذةَ معاً (`weekly` على البطاقة)،
 * **والاختيارُ نفسُه صار بالعدّ الأسبوعيّ** (`pickTalkedAboutRoom`).
 *
 * **ودَينا D-273 قُفلا معاً في ٩٦**: «N مشاركة» صارت تعدّ كلامَ الناس
 * وحدَه (`kind is null`) — **هنا وفي تبويب «نقاش» بلا لمسةٍ ثانية**
 * (D-261: العدُّ يملكه موضعٌ واحد).
 *
 * **وبلا نداءٍ جديدٍ ولا هجرة**: الغرفُ مجلوبةٌ أصلاً لهذا التبويب
 * (D-194: ما يُدفع مرّةً لا يُدفع مرّتين).
 */
export function TalkedAboutWork({
  room,
  locale,
}: {
  /** **الغرفةُ المختارةُ في الصفحة** — غيابُها يُغيّب القسمَ كلَّه (D-181) */
  room: TalkRoom | null;
  locale: Locale;
}) {
  const t = getDict(locale);
  /* **ولا حالةَ فارغةً تُرسم**: قسمٌ يقول «لا أحدَ يتكلّم» يجعل اللوحةَ
     تبدو معطوبةً لا ناقصة (D-181) — **والقسمُ يغيب كلُّه.** */
  if (!room) return null;

  return (
    <BoardSection icon="comment" tone={SECTION_TONE.talked} title={t.peopleBoardTalked}>
      {/* **والبطاقةُ بطاقةُ `/talk` نفسُها بـ`hero`** — **لا نسخةٌ ثانية**
          (D-291/D-068): تدرّجُ الغطاء فيها صُحّح مرّتين، **ونسخةٌ ثانيةٌ
          تُصلَح مرّةً وتبقى الأخرى مقلوبة** (D-145). */}
      <TalkRoomCard room={room} locale={locale} hero weekly />
    </BoardSection>
  );
}

export function TopReviews({
  rows,
  locale,
  seeAllHref,
  phone,
  desk,
}: {
  rows: PeopleTopReviewRow[];
  locale: Locale;
  seeAllHref?: string;
  /** 🆕 R283 — كم تعليقاً على الهاتف وكم على الحاسوب حين تطلب الصفحةُ خمساً (الحاسوبُ اثنان في الصفّ) */
  phone?: number;
  desk?: number;
}) {
  const t = getDict(locale);
  if (!rows.length) return null;

  return (
    <BoardSection
      icon="heart-filled"
      tone={SECTION_TONE.reviews}
      title={t.peopleBoardTopReview}
      seeAllHref={seeAllHref}
      seeAllLabel={t.seeAll}
    >
      {/* 🆕 R283 — اثنتان في الصفّ على الحاسوب (أحمد «أ») */}
      <ul className="space-y-2.5 desk:space-y-0 desk:grid desk:grid-cols-2 desk:gap-3">
        {rows.slice(0, Math.max(phone ?? rows.length, desk ?? 0)).map((row, i) => {
          const poster = posterUrl(row.posterPath, "w185");
          /* ما بعد سقف الهاتف للحاسوب وحدَه، وما بعد سقف الحاسوب للهاتف وحدَه */
          const vis = phone !== undefined && i >= phone ? "hidden desk:block" : desk !== undefined && i >= desk ? "desk:hidden" : "";
          /* 🆕 **الغلافُ الحقيقيُّ أوّلاً** (D-313، الهجرة ٩٨) — والملصقُ
             الممدودُ حزامَ الصفوف القديمة (D-179) */
          const bg = backdropUrl(row.backdropPath, "w780") ?? poster;
          const title = row.title?.trim();
          const reviewHref = `/review/${row.mediaType}/${row.tmdbId}/${row.id}`;
          const titleHref =
            row.mediaType === "tv" ? `/show/${row.tmdbId}` : `/movie/${row.tmdbId}`;
          return (
            <li key={`${row.id}-${row.mediaType}-${row.tmdbId}`} className={`desk:h-full ${vis}`}>
              <article className="relative overflow-hidden flex gap-3 p-3.5 rounded-2xl bg-surface border border-border desk:h-full">
                {/* ============ غلافُ العمل خلف البطاقة (D-283) ============
                    **طلبُ أحمد: «حط الخلفية غلاف الفلم على أفضل الردود،
                    يستاهلون».** **ووصفةُ `WorksTalk` نفسُها حرفاً**
                    (D-145: وصفةٌ تُنسخ ناقصةً عطلٌ لا أسلوب): صورةٌ
                    بـ`opacity-[0.40]` ثم طبقةٌ من لون السطح إلى الشفّاف
                    **باتّجاه البداية حيث يُقرأ النصّ**.
                    ✅ **والغلافُ الحقيقيُّ وصل** (D-313، الهجرة ٩٨):
                    `ratings.backdrop_path` يُكتب مع كلِّ حفظٍ من صفحة
                    العمل — **والصفوفُ القديمة بلا غلافٍ تعود لملصقها
                    الممدود** (D-179): قيمةٌ لا تُخترع (D-216). */}
                {bg && (
                  <>
                    <Image
                      src={bg}
                      alt=""
                      fill
                      sizes="680px"
                      className="object-cover opacity-[0.40] pointer-events-none"
                    />
                    <span
                      aria-hidden
                      className="absolute inset-0 pointer-events-none bg-gradient-to-r rtl:bg-gradient-to-l from-[color:var(--surface)] via-[color:var(--surface)]/70 via-[55%] to-transparent"
                    />
                  </>
                )}
                <div className="relative min-w-0 flex-1 flex flex-col">
                  {/* **الترويسةُ ترويسةُ صفّ «النشاط» حرفاً** (D-272، طلبُ
                      أحمد: «خلي تنسيقه مثل الرفيو في اكتيفتي عشان
                      التناسق»): **وجهٌ ٤٤ · اسمٌ ثم عمرٌ مختصرٌ في الطرف ·
                      وسطرٌ ثانٍ فيه العملُ ونجمتُه.**

                      **وحجّةُ ذلك الصفّ تنتقل معه** (D-228): عنوانٌ طويل
                      بجانب الاسم يقصّهما معاً، **فسطرٌ يملكه العملُ يحلّها
                      بلا قصّ** — **و★ بعد العنوان لا بعد الاسم** لأن
                      الترويسةَ كلَّها كلامُ صاحب الصفّ فنجمتُها نجمتُه.

                      ⚠️ **والوسمُ الزمنيّ صار مختصراً** (`7d` لا «7 days
                      ago»): **جملةٌ في موضع وسمٍ تسرق العرضَ من الاسم**،
                      **وبابُه التعليقُ لا الملفّ** — ولهذا هو في `end`
                      خارج رابط الاسم. */}
                  <PersonName
                    person={row}
                    t={t}
                    size={44}
                    end={
                      <Link
                        href={reviewHref}
                        prefetch={false}
                        className="text-12 text-muted tabular-nums hover:text-accent transition"
                      >
                        {timeAgoShort(row.createdAt, t)}
                      </Link>
                    }
                    sub={
                      <span className="flex items-center gap-1.5">
                        {title && (
                          <Link
                            href={titleHref}
                            prefetch={false}
                            className="min-w-0 truncate text-14 hover:text-accent transition"
                          >
                            <bdi>{title}</bdi>
                          </Link>
                        )}
                        {row.rating > 0 && (
                          <span
                            className="shrink-0 text-14 font-bold text-accent tabular-nums"
                            title={t.rateOutOf(row.rating)}
                          >
                            ★ <span dir="ltr">{row.rating.toFixed(1)}</span>
                          </span>
                        )}
                      </span>
                    }
                  />

                  {/* **والكلامُ بعرض العمود تحت الوجه** — لا بجانبه (D-228)
                      🆕 **والمحجوبُ خلف حاجبه هنا أيضاً** (D-315): زرُّ
                      الكشف لا يسكن رابطاً (D-155). */}
                  {row.hasSpoiler ? (
                    <SpoilerText text={row.review} locale={locale} />
                  ) : (
                    <Link
                      href={reviewHref}
                      prefetch={false}
                      /* **الاتّجاه على الرابط لا على المقصوص** — D-282 */
                      dir={dirOf(row.review)}
                      className={`block mt-2 ${alignOf(row.review)}`}
                    >
                      <p className="text-14 leading-relaxed text-foreground/85 line-clamp-3">
                        {plainReview(row.review ?? "")}
                      </p>
                    </Link>
                  )}

                  {/* **والإعجابُ يبقى وحدَه في الذيل** — **وهو سببُ وجود
                      القسم**: «أعلى التعليقات إعجاباً» بلا رقمِ إعجابٍ
                      عنوانٌ بلا دليل (D-219). **ولا شريطَ أفعالٍ ثانٍ**:
                      البطاقةُ بابٌ إلى `/review` حيث الردُّ والإعجاب
                      يعملان (D-224). */}
                  {/* **و`mt-auto` تُنزله إلى القاع** فيثبت موضعُه بين
                      البطاقات مهما قصُر الكلام (D-224) — **والملصقُ أطولُ
                      من النصّ في أكثر البطاقات، فبلا هذا يطفو الرقمُ في
                      وسط فراغ.** */}
                  <p className="mt-auto pt-2 inline-flex items-center gap-1.5 text-12 text-muted">
                    <Icon name="heart-filled" size={13} className="shrink-0" />
                    <span className="tabular-nums">{t.peopleBoardLikes(row.likes)}</span>
                  </p>
                </div>

                {/* **والملصقُ بعرض ملصقِ «النشاط» نفسِه** (٩٢px، طلبُ أحمد
                    «كبّره شوي»): **كان ٤٨×٧٢ فيُقرأ زينةً لا باباً** —
                    **ومقاسٌ ثانٍ لمعنًى واحدٍ في سطحين هو ما تمنعه
                    D-222.** **والنسبةُ ٢:٣ تحفظه من التمدّد** (D-046). */}
                <Link
                  href={titleHref}
                  prefetch={false}
                  className="relative w-[92px] aspect-[2/3] shrink-0 self-start rounded-xl overflow-hidden bg-surface-2 border border-border"
                >
                  {poster ? (
                    <Image src={poster} alt="" fill sizes="92px" className="object-cover" />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center text-muted">
                      <Icon name={row.mediaType === "tv" ? "tv" : "film"} size={16} />
                    </span>
                  )}
                </Link>
              </article>
            </li>
          );
        })}
      </ul>
    </BoardSection>
  );
}

/* ⚠️ **`PeopleSuggestions` و`PeopleWatching` حُذفا** (D-270، طلبُ أحمد
   بالحرف: «نفس العناوين في الصورة المرسلة ما نبغى — People to follow ·
   Added to their libraries»).

   **وكانا يعملان ببياناتٍ حقيقية بلا عطل** — **والحذفُ حكمُ صاحبِ المنتج
   على قسمٍ لا حكمٌ على شيفرته.** وقد كتبتُ يومَ بنيتُهما أن «حذفَ ما يعمل
   لأنه غاب عن رسمةٍ ليس تصميماً»، **وهذه ليست تلك الحالة**: أحمد رأى
   القسمين مبنيَّين على شاشته **ثم حكم** — **وحكمٌ بعد رؤيةٍ غيرُ حكمٍ عن
   غياب.**

   **وحُذفا كاملَين ولم يُخفَيا** (D-214): **قسمٌ يُخفى بشرطٍ يبقى شيفرةً
   تُقرأ في كل مراجعةٍ ولا تُرسم على شاشة.** **وحجّتُهما محفوظةٌ في تاريخ
   الملفّ** — من أرادها وجدها، **ولا تُستنسخ من هنا يوماً.**

   ⚠️ **والترتيبُ معكوسٌ عمداً** (D-028): يسقطان من `page.tsx` **قبل** أن
   يسقطا من هنا — **ولو حُذفا من هنا أوّلاً لكسر البناءُ في نشرةٍ وسيطة**،
   وهو خطأٌ وقعتُ فيه فعلاً في `b9bf25a`. */

/**
 * 🆕 D-1608 — **«شخصيات لوبز AI» — آخرُ أقسام اللوحة** (أحمد ٣١ أكتوبر: «الأعضاء فقط · ٣ أ» ثمّ «يكون في آخر قسم في الأعضاء»).
 *
 * كانت الشخصيّاتُ لا تُرى إلّا فوق مراجعاتها أو بالبحث باسمها — ومراجعاتُها لا تدخل «النشاط» إلّا لمن يتابعها (D-1605)، فبابُ
 * المتابعة كان غائباً. **بطاقةُ العضو نفسُها** (`PersonCard` · `PersonName`) بعلامة المتابعة على حافّة الوجه — **وهنا في
 * المعاينة لا في «عرض الكل»** خلافاً لـD-281، لأنّ القسمَ كلَّه خمسةٌ لا «كلَّ» لها، والمتابعةُ هي غايتُه.
 * وتحت الاسم: عددُ المراجعات الظاهرة، ثمّ الأنواعُ التي تكتب عنها (`tastes`) — اختيارُه «٣ أ».
 */
export function PersonaBoard({
  rows,
  locale,
  meId,
  following,
}: {
  rows: PersonaBoardRow[];
  locale: Locale;
  meId?: string;
  following?: Set<string>;
}) {
  if (!rows.length) return null;
  const t = getDict(locale);
  const lang = personaLang(locale);
  return (
    <BoardSection icon="sparkle-star" tone="text-accent" title={PERSONA_BOARD.title[lang]}>
      <p className="-mt-1.5 mb-3 text-12 text-muted">{PERSONA_BOARD.hint[lang]}</p>
      {/* 🆕 D-1608b — صفٌّ واحدٌ يُمرَّر (أحمد: «خلها صف واحد و تمرر فيه») بالشريط الأفقيّ نفسِه الذي تحمله القوائمُ في اللوحة،
          وبعرض الملصق (`RailItem`) فتظهر ثلاثٌ ونصف على الهاتف */}
      <div className="desk:hidden">
      <RailScroll prevLabel="السابق / Previous" nextLabel="التالي / Next">
        {rows.map((p) => (
          <RailItem key={p.id}>
          <PersonCard as="div">
            <PersonName
              person={p}
              t={t}
              size={56}
              vertical
              corner={
                meId && p.id !== meId ? (
                  <FollowUserButton variant="corner" targetId={p.id} locale={locale} initialFollowing={following?.has(p.id) ?? false} />
                ) : undefined
              }
              sub={
                <>
                  <span className="block text-12 font-bold tabular-nums text-accent">{personaReviewsLabel(p.reviews, locale)}</span>
                  <span className="block mt-0.5 text-[10px] opacity-80">{personaOf(p.id)?.tastes[lang] ?? ""}</span>
                </>
              }
            />
          </PersonCard>
          </RailItem>
        ))}
      </RailScroll>
      </div>
      {/* 🆕 R283 — **على الحاسوب صفٌّ واحدٌ ثابتٌ بلا سحب** (أحمد «أ»): البطاقةُ نفسُها وعلامةُ المتابعة نفسُها */}
      <ul className="hidden desk:grid grid-cols-5 gap-3">
        {rows.slice(0, 5).map((p) => (
          <PersonCard key={p.id}>
            <PersonName
              person={p}
              t={t}
              size={56}
              vertical
              corner={
                meId && p.id !== meId ? (
                  <FollowUserButton variant="corner" targetId={p.id} locale={locale} initialFollowing={following?.has(p.id) ?? false} />
                ) : undefined
              }
              sub={
                <>
                  <span className="block text-12 font-bold tabular-nums text-accent">{personaReviewsLabel(p.reviews, locale)}</span>
                  <span className="block mt-0.5 text-[10px] opacity-80">{personaOf(p.id)?.tastes[lang] ?? ""}</span>
                </>
              }
            />
          </PersonCard>
        ))}
      </ul>
    </BoardSection>
  );
}

/**
 * 🆕 R283 — **«الأكثر مشاركة» و«الصاعدون» في عمود الحاسوب** (أحمد ١٩ نوفمبر: «أ»، ثمّ «زر تابِع في العمود الجانبي»).
 *
 * صفوفٌ لا بطاقات: العمودُ ثلاثمئة بكسل، وبطاقةُ الوجه العموديّة تتّسع فيه لاثنتين فتُضيّع الترتيب. **والفرزُ فرزُ اللوحة
 * نفسُها** (`boardRows`) فلا يختلف الجانبُ عن «عرض الكل».
 * ⚖️ **وزرُّ «تابِع» هنا في المعاينة** خلافاً لـD-281 — حكمُ أحمد للحاسوب بعد أن سُئل عنه صراحةً؛ والهاتفُ على D-281 كما هو.
 */
export function PeopleSideBoard({
  rows,
  locale,
  mode,
  seeAllHref,
  meId,
  following,
}: {
  rows: PeopleLeaderRow[];
  locale: Locale;
  mode: "top" | "rising";
  seeAllHref?: string;
  meId?: string;
  following?: Set<string>;
}) {
  const t = getDict(locale);
  const list = boardRows(rows, mode, 5);
  if (!list.length) return null;
  return (
    <section aria-label={mode === "top" ? t.peopleBoardTop : t.peopleBoardRising} className="rounded-2xl bg-surface border border-border p-4">
      <header className="flex items-center justify-between gap-2 mb-1.5">
        <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-muted min-w-0">
          <Icon name={mode === "top" ? "chart" : "trending"} size={15} className={`shrink-0 ${mode === "top" ? SECTION_TONE.top : SECTION_TONE.rising}`} />
          <span className="truncate">{mode === "top" ? t.peopleBoardTop : t.peopleBoardRising}</span>
        </h2>
        {seeAllHref ? (
          <Link href={seeAllHref} prefetch={false} className="shrink-0 text-12 text-muted hover:text-accent transition">
            {t.seeAll}
          </Link>
        ) : null}
      </header>
      <ul>
        {list.map((p, i) => (
          <li key={p.id} className="flex items-center gap-2.5 py-2 border-b border-border last:border-b-0">
            <span className={`w-4 shrink-0 text-center text-[13px] font-extrabold tabular-nums ${i < 3 ? "text-accent" : "text-muted"}`}>{num(i + 1, locale)}</span>
            <div className="min-w-0 flex-1">
              <PersonName
                person={p}
                t={t}
                size={34}
                sub={
                  <span className={`block text-[11.5px] tabular-nums ${mode === "rising" ? "text-success" : "text-muted"}`}>
                    {mode === "rising" ? t.peopleBoardDelta(p.total - p.prevTotal) : t.peopleBoardActions(p.total)}
                  </span>
                }
              />
            </div>
            {meId && p.id !== meId ? (
              <FollowUserButton targetId={p.id} locale={locale} size="xs" initialFollowing={following?.has(p.id) ?? false} />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

import Image from "next/image";
import { PosterCard } from "@/components/PosterCard";
import { PlusPreview } from "@/components/stats/PlusPreview";
import { ProfileStatSheet } from "@/components/ProfileStatSheet";
import { buttonClass } from "@/components/ui/Button";
import { getProfile } from "@/lib/data";
import { loadTasteMatch, genreLabel } from "@/lib/memberStatsCore";
import { hasFullStats } from "@/core/plan";
import { getDict, num, type Locale } from "@/core/i18n";
import { matchVerdict } from "@/core/matchVerdict";

/**
 * ============ «أنت وهو» — بابٌ في بطاقة الذوق (D-814 → ⚖️ D-829) ============
 *
 * **حكمُ أحمد بلقطةٍ محوَّطة**: «المقارنة خلها في زر هنا وبعدها يفتح
 * قسم فيه المقارنة منفصلة عن كارد الشخص».
 *
 * ⚖️ **ونقضٌ مسجَّلٌ لموضعِ D-814 لا لحجّتها**: تلك وضعت القسمَ **أعلى
 * الصفحة** بحجّة «الزائرُ جاء ليقيس نفسَه به لا ليقرأ أرقامَه» —
 * **والحجّةُ تصف سببَ الفتح لا حقَّ القسم في صدر الصفحة**: **قسمٌ
 * بارتفاع شاشةٍ يعلو بطاقةَ صاحب الملفّ يدفع صاحبَ الصفحة تحت الطَّيّ
 * في صفحةٍ اسمُها باسمه.** **فالمقارنةُ صارت باباً في بطاقة الذوق —
 * حيث تسكن**، **والقسمُ خلفه كاملاً بلا قصّ.**
 *
 * 🔑 **وموضعُ الباب ليس ذوقاً**: **المقارنةُ ذوقٌ، وبطاقةُ الذوق هي
 * بيتُها** — **وبابٌ يجلس بعيداً عمّا يفتحه يُقرأ زينةَ ترويسة.**
 *
 * 🔑 **والنسبةُ على وجه الباب لا خلفه**: **بابٌ مكتوبٌ عليه «المقارنة»
 * يُفتح مرّةً من الفضول**، **وبابٌ مكتوبٌ عليه «٦٢٪» يُفتح ليُعرف
 * ممَّ جاء الرقم.** **وهي قاعدةُ الضباب نفسُها** (D-809): **أوّلُ
 * حقيقةٍ تُعطى بلا ثمن، والتفصيلُ خلفها.**
 *
 * ⚠️ **ولا ورقةَ جديدةٌ ولا زرَّ جديد** (القاعدة ٣/D-018/D-017):
 * `ProfileStatSheet` بعينها — **الوجهُ يُمرَّر إليها والقسمُ مرسومٌ من
 * الخادم** (درسُ D-238) — **و`buttonClass` هي مصدرُ شكل الزرّ**،
 * **ورتبةُ `xs` هي التي وُلدت لزرٍّ يجاور كلمةً** (D-634).
 *
 * ⚖️ **ولا هجرةَ ولا دالّةَ قاعدةٍ جديدة**: الدوالُّ الثلاثُ قائمةٌ
 * ومحروسةٌ بـ`can_view_profile` (الهجرتان ١٤٢/١٤٥) — **فحسابٌ خاصٌّ لا
 * تخرج منه صفوفٌ أصلاً، والبابُ يغيب ولا يُرسم قفلاً كاذباً.**
 *
 * ⚠️ **ولا يُرسم لصاحب الملفّ نفسِه** (مقارنةُ المرء بنفسه ١٠٠٪ لا تقول
 * شيئاً) **ولا لزائرٍ بلا حساب** (لا ذوقَ له يُقارَن به) — **وزرٌّ لا
 * يفتح شيئاً وعدٌ فارغ** (D-217/D-346).
 */
export async function TasteMatchDoor({
  targetId,
  targetName,
  targetAvatar = null,
  locale,
}: {
  targetId: string;
  targetName: string;
  /** 🆕 T646 — صورتُه في رأس الورقة بجوار صورتك */
  targetAvatar?: string | null;
  locale: Locale;
}) {
  const ar = locale !== "en";
  const t = getDict(locale);
  const me = await getProfile();
  /* **الزائرُ وصاحبُ الملفّ لا يُرسم لهما** — والغيابُ صمتٌ لا رسالة */
  if (!me || me.id === targetId) return null;

  /* 🆕 11-N · N4 — القراءةُ والتطابقُ في `lib/memberStatsCore.ts` بحرفهما (العدُّ بـ`tallyGenres` نفسِها — D-145)، لتقرأهما
     شاشةُ التطبيق أيضاً. الغيابُ كما كان: مكتبةٌ فارغةٌ أو بياناتٌ أقلُّ من أن تُقارَن ⇒ لا باب (D-063/D-217). */
  const got = await loadTasteMatch(me.id, targetId, locale);
  if (!got) return null;
  const { match, picks } = got;

  /* ⚠️ **ولا عنوانَ داخلَ الورقة**: **الورقةُ تحمل اسمَها في ترويستها**
     (`ProfileStatSheet`) — **وعنوانٌ ثانٍ تحته يقول الشيءَ مرّتين**
     (D-664). */
  /* 🆕 T646 «٤أ» — الرأس: الصورتان متداخلتان، ثمّ الحلقةُ بالنسبة، ثمّ الحكم */
  const face = (src: string | null | undefined, label: string, ring: string) => (
    <span className={`relative grid place-items-center w-16 h-16 rounded-full overflow-hidden bg-surface-2 border-2 ${ring} text-14 font-extrabold`}>
      {src ? <Image src={src} alt="" fill sizes="64px" className="object-cover" /> : label}
    </span>
  );
  const R = 60;
  const C = 2 * Math.PI * R;
  const open = (
    <section className="flex flex-col items-center text-center">
      <span className="flex">
        {face(me.avatar_url, ar ? "أنت" : "You", "border-border")}
        <span className="-ms-3.5">{face(targetAvatar, targetName.slice(0, 1), "border-accent")}</span>
      </span>
      <span className="relative mt-3.5 grid place-items-center">
        <svg width={132} height={132} viewBox="0 0 132 132" aria-hidden>
          <circle cx={66} cy={66} r={R} stroke="var(--surface-2)" strokeWidth={12} fill="none" />
          <circle cx={66} cy={66} r={R} stroke="var(--accent)" strokeWidth={12} fill="none" strokeLinecap="round" strokeDasharray={`${(C * Math.min(100, match.pct)) / 100} ${C}`} transform="rotate(-90 66 66)" />
        </svg>
        <span className="absolute text-[34px] font-extrabold tabular-nums">{num(match.pct, locale)}%</span>
      </span>
      <p className="mt-3 text-22 font-extrabold">{matchVerdict(match.pct, ar ? "ar" : "en")}</p>
      {/* 🔑 **وسطرٌ يقول ما قِيس** (D-800) — حصصُ الأنواع لا الأعمالُ نفسُها */}
      <p className="text-12 text-muted mt-1.5 leading-relaxed">
        {ar
          ? "محسوبٌ من حصص الأنواع في مكتبتيكما — لا من الأعمال نفسها."
          : "Measured from the genre mix of both libraries — not the titles themselves."}
      </p>
    </section>
  );
  const maxShared = Math.max(1, ...match.shared.flatMap((r) => [r.mine, r.theirs]));

  const locked = (
    <>
      {match.shared.length > 0 && (
        <section className="mt-6">
          <h3 className="text-14 font-bold mb-1">
            {ar ? "تجتمعان على" : "You both watch"}
          </h3>
          {/* **ووسيلةُ إيضاحٍ واحدةٌ للقسمين** — تُكتب مرّةً فوق أوّلهما */}
          <p className="text-12 text-muted mb-2.5 flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="w-2 h-2 rounded-full bg-accent" />
              {ar ? "أنت" : "You"}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="w-2 h-2 rounded-full bg-[color:var(--muted)]" />
              {targetName}
            </span>
          </p>
          {/* 🆕 T646 — شريطان متقابلان من الوسط: نصيبُك نحو البداية بلون الهويّة، ونصيبُه نحو النهاية خافتاً */}
          <ul className="space-y-3.5">
            {match.shared.map((r) => (
              <li key={r.slug} className="space-y-1.5">
                <p className="text-13 font-bold text-center">{genreLabel(r.slug, locale)}</p>
                <span className="flex items-center gap-2">
                  <span className="w-10 text-12 font-bold text-accent tabular-nums">{num(r.mine, locale)}%</span>
                  <span className="flex-1 flex justify-end">
                    <span className="h-2.5 rounded-full bg-accent" style={{ width: `${(r.mine / maxShared) * 100}%` }} />
                  </span>
                  <span className="w-0.5" />
                  <span className="flex-1 flex">
                    <span className="h-2.5 rounded-full bg-[color:var(--muted)]" style={{ width: `${(r.theirs / maxShared) * 100}%` }} />
                  </span>
                  <span className="w-10 text-12 text-muted tabular-nums text-end">{num(r.theirs, locale)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {match.apart.length > 0 && (
        <section className="mt-6">
          <h3 className="text-14 font-bold mb-2.5">
            {ar ? "وتفترقان في" : "Where you differ"}
          </h3>
          <div className="flex flex-wrap gap-2">
            {match.apart.map((r) => (
              <span key={r.slug} className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-3.5 py-2 text-13 leading-none">
                <span className="font-bold">{genreLabel(r.slug, locale)}</span>
                {/* 🆕 T646 — كلُّ رقمٍ باسم صاحبه («13% / 7%» وحدَهما لا يُقرآن) */}
                <bdi className="tabular-nums font-bold text-accent">{ar ? "أنت" : "You"} {num(r.mine, locale)}%</bdi>
                <bdi className="tabular-nums text-muted truncate max-w-[10rem]">{targetName} {num(r.theirs, locale)}%</bdi>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* ═══ الثمرة — **مقارنةٌ لا تنتهي إلى شيءٍ يُشاهَد رقمٌ يُنظر إليه مرّة** ═══ */}
      {picks.length > 0 && (
        <section className="mt-7">
          <h3 className="text-14 font-bold mb-3">
            {ar ? "في مكتبته وليست عندك" : "In their library, not yours"}
          </h3>
          <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-1">
            {picks.map((f) => (
              <div key={`${f.media_type}-${f.tmdb_id}`} className="w-[120px] shrink-0">
                <PosterCard
                  href={`/${f.media_type === "tv" ? "show" : "movie"}/${f.tmdb_id}`}
                  title={f.title}
                  posterPath={f.poster_path}
                  titleBelow
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );

  return (
    <ProfileStatSheet
      title={ar ? `أنت و${targetName}` : `You and ${targetName}`}
      closeLabel={t.closeLabel}
      /* ⚠️ **والمرئيُّ رتبةٌ وهدفُ اللمس أوسعُ منه** (D-033/D-634):
         `-my-2 py-2` تمدّ الصندوقَ إلى ~٤٢ بكسلاً **بلا أن تزيح سطرَ
         العنوان** — وهي وصفةُ `HeaderTrailing` نفسُها (٢٤ مرئيّاً في ٤٤).
         **و`ms-auto` على الزرّ لا على غلافٍ ثالث**: **الفراغُ ملكُ
         المجموعة** (D-634). */
      className="ms-auto shrink-0 -my-2 py-2 active:opacity-70 transition"
      content={
        /* 🆕 T540 — التفصيلُ للجميع (أحمد ٢٤ نوفمبر): `hasFullStats` لا `isPlus` */
        hasFullStats(me) ? (
          <>
            {open}
            {locked}
          </>
        ) : (
          /* 🔒 **والقسمُ كلُّه بلس** (D-783 §٣) **والقفلُ ضبابٌ لا بابٌ
             مغلق** (D-809): **النسبةُ مكشوفةٌ لأنها الطُّعم، والتفصيلُ
             مموَّه** — **ومن رأى ما يشتريه اشتراه.** */
          <PlusPreview locale={locale} open={open} locked={locked} />
        )
      }
    >
      {/* 🆕 T644 «ج» — الرقاقةُ في رأس الصفحة بحلقةٍ صغيرة بالنسبة (التطبيقُ `MiniRing` نفسُه) */}
      <span className={buttonClass({ variant: "surface", size: "xs" })}>
        <MiniRing pct={match.pct} />
        <bdi className="tabular-nums font-bold">{num(match.pct, locale)}%</bdi>
        <span className="font-normal text-muted">{t.tasteMatchShort}</span>
        <span className="sr-only">{t.tasteMatchLabel}</span>
      </span>
    </ProfileStatSheet>
  );
}

/** شريطُ حصّة — **مقياسٌ واحدٌ للصفّين** فلا يُقارَن طولان بمرجعين */
/* 🗑️ T646 — `Bar` (شريطان فوق بعض، أنت ثمّ هو): صارا شريطين متقابلين من الوسط */

/** 🆕 T644 — حلقةٌ صغيرة بنسبة التطابق، تبدأ من الأعلى */
function MiniRing({ pct, size = 18, stroke = 3 }: { pct: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-2)" strokeWidth={stroke} fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--accent)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(c * Math.min(100, pct)) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}

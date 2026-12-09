"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fitForUpload, UPLOAD_MAX_BYTES } from "@/lib/imageFile";
import { updateProfile } from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import { SITE_URL } from "@/lib/site";
import { shortPath } from "@/core/shareLink";
import { avatarStoragePath } from "@/core/avatarPath";
import { Avatar } from "../Avatar";
import { Icon } from "../Icon";
import { type Socials } from "@/core/socials";
import { XLinkRow } from "./XLinkRow";
import { Alert } from "../ui/Alert";
import { buttonClass } from "../ui/Button";
import { segmentedItem, segmentedTrackFull } from "../ui/controls";
import { SettingsPageLayout } from "./SettingsPageLayout";
import { SettingsRow } from "./SettingsRow";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";

/** حدُّ النبذة في هذه الشاشة (مواصفةُ أحمد) — والقاعدةُ تقبل ١٦٠ */
const BIO_MAX = 120;
/** 🆕 T892 — وجهُ «التخصيص» من «تعديل الملف» */
const CUSTOM_HREF = "/profile/settings/home?tab=profile";

type Snapshot = {
  nickname: string;
  username: string;
  bio: string;
  /**
   * 🗑️ **واللقبُ الذي كان يسكن `profile_prefs` حُذف** (D-807)
   * (انظر `profilePrefs.ts`)، **ويُحرَّر هنا** لأن مكانَه بين الاسم
   * والنبذة: **ثلاثتُها ما يقرؤه زائرُك عن هويّتك**، **وحقلٌ يعيش في
   * شاشةٍ ثانيةٍ لأن عمودَه في مكانٍ آخر تسريبُ تنظيمِ القاعدة إلى
   * الواجهة.**
   *
   * ⚠️ **واختياريٌّ في النوع** (D-028): **النموذجُ في `settings`
   * والصفحةُ في `app/profile/edit` — دليلان فكوميتان.**
   */
  /**
   * 🆕 **روابطُ التواصل** (D-546) — **داخل اللقطة لا خارجها**: زرُّ
   * الحفظ يستيقظ بتغيّرها كما يستيقظ بتغيّر الاسم، **وحوارُ «تعديلاتٌ
   * لم تُحفظ» يحرسها** — **وحقلٌ خارج اللقطة يُفقد بلا إنذار.**
   *
   * ⚠️ **واختياريّةٌ في النوع** (D-028): **النموذجُ في `settings`
   * والصفحةُ في `app/profile/edit` — دليلان فكوميتان**، **والكوميتُ
   * الأوّل تقرؤه الصفحةُ القديمةُ التي لا تمرّرها.**
   */
  socials?: Socials;
  avatarUrl: string | null;
  coverUrl: string | null;
  coverPos: number;
  avatarPos: number;
};

/**
 * تعديلُ الملفّ — **صفحةٌ واحدةٌ لهويّتك وحدَها** (D-462، مواصفةُ أحمد).
 *
 * **وكانت الهويّةُ موزّعةً على نموذجين**: الصورةُ والاسمُ المستعار في
 * `ProfileForm`، **واسمُ المستخدم في `AccountSettings`** — **ونموذجان
 * يكتبان صفَّ `profiles` نفسَه لا يجوز أن يظهرا معاً**: حفظُ أحدهما
 * يكتب قيمَ الآخر الابتدائيّة فوق تعديلٍ لم يُحفظ. **فصار الكاتبُ
 * واحداً هنا**، وذهب الثيمُ والأنواعُ وبلدُ المشاهدة إلى صفحاتِ
 * التفضيلات، والبريدُ إلى «الحساب».
 *
 * ⚠️ **و«حفظ» في الترويسة لا تحت كلِّ بطاقة**: أربعةُ حقولٍ وصورتان
 * بزرِّ حفظٍ واحدٍ **يُرى دائماً ولا يُمرَّر إليه** — **ولا يستيقظ إلّا
 * حين يوجد ما يُحفظ** (`dirty`)، **فزرٌّ حيٌّ بلا تغييرٍ يَعِد بفعلٍ لا
 * يقع** (D-217).
 *
 * ⚠️ **والصورتان معاينةٌ واحدةٌ لا بطاقتان**: الغلافُ والصورةُ يظهران
 * للناس متراكبين — **وضبطُهما في صندوقين متباعدين يجعل النتيجةَ تُخمَّن
 * لا تُرى.**
 */
export function EditProfileForm({
  userId,
  email,
  locale,
  isPrivate,
  genres,
  xEnabled = false,
  xVerified = false,
  initial,
}: {
  userId: string;
  email: string;
  locale: Locale;
  /** لعرضِ حالةِ الظهور — تُضبط في «الخصوصية»، وتُقرأ هنا فقط */
  isPrivate: boolean;
  /**
   * **هل مزوّدُ X مفعَّل؟** — القسمُ كلُّه يغيب بدونه (D-217).
   * ⚠️ **اختياريّةٌ بافتراضٍ آمن** (D-028/D-152): **الصفحةُ التي تمرّرها
   * تصل في التزامٍ بعد هذا** — **والغيابُ يعني «لا تُرسم»**، وهو
   * السلوكُ القائمُ بالضبط.
   */
  xEnabled?: boolean;
  /** **هل ثبت المعرّفُ بتسجيل دخول؟** (`x_verified_at` موجود) */
  xVerified?: boolean;
  /** تمرُّ كما هي: `updateProfile` يطلب الأنواعَ في كلِّ نداء */
  genres: number[];
  /**
   * 🆕 **سجلُّ تخصيص الملفّ كاملاً** (D-561) — **يُقرأ ليُعاد كتابتُه.**
   *
   * **و`updateProfile` تستبدل العمودَ كلَّه** (`sanitizeProfilePrefs`
   * على ما وصل)، **فحفظُ اللقب وحدَه كان سيمحو الترتيبَ والكثافةَ
   * وجمهورَ الزيارات** — **وهو عطلُ النموذجين نفسُه** (D-462): **حقلٌ
   * لا يعرضه نموذجٌ لا يجوز أن يمحوَه.** **فالسجلُّ يمرّ كاملاً ويعود
   * كاملاً بحرفٍ واحدٍ مبدَّل.**
   */
  initial: Snapshot;
}) {
  const t = getDict(locale);
  const router = useRouter();

  const [base, setBase] = useState<Snapshot>(initial);
  const [nickname, setNickname] = useState(initial.nickname);
  const [username, setUsername] = useState(initial.username);
  const [bio, setBio] = useState(initial.bio);

  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [coverUrl, setCoverUrl] = useState(initial.coverUrl);
  const [coverPos, setCoverPos] = useState(initial.coverPos);
  const [avatarPos, setAvatarPos] = useState(initial.avatarPos);

  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState(false);
  const [pending, start] = useTransition();

  const avatarRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  /* 🔴 🆕 **والخطأُ يُقرأ حيث يقع لا في قاع الصفحة** (D-837).

     📏 **والمسافةُ كانت مقيسة**: صندوقُ الغلاف عند ٩١ من رأس
     الصفحة **والرسالةُ عند ١٠٥٠** — **شاشةٌ ونصفٌ بينهما**، **فمن
     اختار صورةً ثقيلةً رأى غلافَه لم يتغيّر ولم ير لماذا.**

     🔑 **وموضعٌ واحدٌ لا موضعان**: **الرأسُ** — **فمن رفع صورةً
     فهو عنده أصلاً**، **ومن حفظ فزرُّ الحفظ في الترويسة فوقه.**
     **والتمريرُ يضمن الحالةَ الثالثة** (خطأُ حفظٍ وهو في قاع النموذج):
     **صندوقُ تنبيهٍ يُرسم ولا يُرى كأنه لم يُرسم** (D-063). */
  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);

  const cleaned = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const usernameInvalid = cleaned.length > 0 && cleaned.length < 3;

  const dirty =
    nickname !== base.nickname ||
    username !== base.username ||
    bio !== base.bio ||
    avatarUrl !== base.avatarUrl ||
    coverUrl !== base.coverUrl ||
    coverPos !== base.coverPos ||
    avatarPos !== base.avatarPos ||
    /* 🗑️ **وحساباتُ التواصل خرجت من اللقطة** (D-839): **لم تعد
       تُحرَّر في هذا النموذج** — **يكتبها `syncXIdentity` وحدَها**
       (D-462: حقلٌ واحدٌ لا يملك كاتبَين) — **وقيمةٌ لا تُحرَّر لا
       تُوقظ زرَّ الحفظ.** */
    false;

  /* ===== الرفع ===== منقولٌ بحرفه من `ProfileForm`: نفسُ المخزن ونفسُ
     الحدّ (٢ ميجابايت) ونفسُ حذفِ السابق — **وملفٌّ قديمٌ يبقى في المخزن
     مع كلِّ تغييرٍ يملأ السعةَ بصورٍ لا يراها أحد.** */
  async function upload(picked: File, kind: "avatar" | "cover") {
    setError(null);
    if (!picked.type.startsWith("image/")) return setError(t.errPickImage);

    setUploading(kind);
    try {
      /* 🆕 **تُصغَّر قبل أن تُقاس** (D-837): **الحدُّ كان يردّ
         خلفيّةَ حاسوبٍ عاديّةً ورسالتُه خارج الشاشة** — **فالرفضُ يقع
         صامتاً ويُقرأ «الرفع لا يعمل».** والحجّةُ كاملةً في
         `lib/imageFile.ts`. */
      const file = await fitForUpload(picked);
      if (file.size > UPLOAD_MAX_BYTES) {
        setError(t.errTooLarge);
        return;
      }
      const supabase = await createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${userId}/${kind}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw new Error(upErr.message);

      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      if (kind === "avatar") setAvatarUrl(data.publicUrl);
      else setCoverUrl(data.publicUrl);

      /* 🆕 D-1108 — **المحفوظةُ لا تُمسّ هنا**: كانت تُحذف لحظةَ الرفع، فمن تراجع بقي ملفُّه يشير إلى
         ملفٍّ محذوف. يحذفها `updateProfile` بعد أن يثبت الحفظ. ما يُحذف هنا رفعةٌ سابقةٌ **في هذه
         الجلسة لم تُحفظ** (بدّل صورتَه مرّتين قبل «حفظ») — لا يعرفها أحدٌ سواه. */
      const previous = kind === "avatar" ? avatarUrl : coverUrl;
      const saved = kind === "avatar" ? base.avatarUrl : base.coverUrl;
      const oldPath = previous !== saved ? avatarStoragePath(previous, userId) : null;
      if (oldPath && oldPath !== path) {
        await supabase.storage.from("avatars").remove([oldPath]);
      }
    } catch (e) {
      setError(t.errUpload + (e as Error).message);
    } finally {
      setUploading(null);
    }
  }

  /* ===== السحبُ لضبط التموضع ===== المحورُ الرأسيُّ وحدَه: الغلافُ يملأ
     العرضَ دائماً، **وشكوى الصورة الدائرية وجهٌ مقصوصٌ من أعلى أو أسفل.** */
  const drag = useRef<{ kind: "avatar" | "cover"; startY: number; startPos: number; h: number } | null>(
    null,
  );

  function dragStart(e: React.PointerEvent, kind: "avatar" | "cover") {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    drag.current = {
      kind,
      startY: e.clientY,
      startPos: kind === "cover" ? coverPos : avatarPos,
      h: el.clientHeight || 1,
    };
  }

  function dragMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const delta = ((e.clientY - d.startY) / d.h) * 100;
    const next = Math.round(Math.min(100, Math.max(0, d.startPos - delta)));
    if (d.kind === "cover") setCoverPos(next);
    else setAvatarPos(next);
  }

  function dragEnd() {
    drag.current = null;
  }

  function save() {
    setError(null);
    if (usernameInvalid) return setError(t.usernameShort);
    const next: Snapshot = { nickname, username, bio, avatarUrl, coverUrl, coverPos, avatarPos };
    start(async () => {
      try {
        await updateProfile({
          nickname,
          username: cleaned,
          bio,
          avatarUrl,
          coverUrl,
          coverPos,
          avatarPos,
          favoriteGenres: genres,
          /* 🗑️ **و`socials` لم تعد تُرسل من هنا** (D-839): **كاتبُها
             `syncXIdentity` وحدَها** — **ونموذجٌ يرسل حقلاً لا يعرضه
             يمحوه يومَ يُحفظ.** */
        });
        /* **الخطُّ الأساسُ يتقدّم بعد النجاح وحدَه**: لو تقدّم قبله لأطفأ
           زرَّ الحفظ على تعديلٍ لم يصل — **وأسوأُ من فشلٍ ظاهرٍ فشلٌ
           يبدو نجاحاً.** */
        setBase(next);
        setToast(true);
        window.setTimeout(() => setToast(false), 2400);
        router.refresh();
      } catch (e) {
        setError(t.errSave + (e as Error).message);
      }
    });
  }

  /** 🆕 T892 — وجهةٌ بعد ورقة «تعديلات لم تُحفظ» غيرُ الرجوع: وجهُ «التخصيص» */
  const [askTo, setAskTo] = useState<string | null>(null);
  function leave() {
    setAsk(false);
    if (askTo) {
      const to = askTo;
      setAskTo(null);
      router.push(to);
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push("/profile/settings");
  }

  /* 🆕 T792 — «مشاركة الرابط» لا «نسخ الرابط» (أحمد ٦ ديسمبر «٣ب»): ورقةُ النظام فيها نسخ، والنسخُ بديلُها في حاسوبٍ بلا ورقة */
  async function shareProfileLink() {
    const link = `${SITE_URL}${shortPath(`/u/${cleaned}`, { lang: locale })}`;
    try {
      if (navigator.share) {
        await navigator.share({ url: link });
        return;
      }
    } catch {
      return; // أُغلقت ورقةُ المشاركة — ليس خطأً
    }
    try {
      /* 🆕 T647 — رابطُ الملفّ الذي يُنسخ ويُرى هو رابطُ المشاركة القصير (`/s/ahmed`): يفتح الملفَّ نفسَه، وبطاقتُه تصل إلى واتساب الآيفون */
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* لا رسالةَ خطأ لنسخةٍ فاشلة: الرابطُ ظاهرٌ في السطر فيُحدَّد يدوياً */
    }
  }

  return (
    <SettingsPageLayout
      title={t.setEditProfile}
      wide
      onBack={() => {
        if (dirty) {
          setAsk(true);
          return false;
        }
      }}
      action={
        <>
          <button
            type="button"
            onClick={save}
            disabled={!dirty || pending || uploading !== null}
            className="desk:hidden h-11 px-2 -me-2 text-14 font-bold text-accent disabled:text-[color:var(--disabled)] transition active:scale-95 disabled:active:scale-100"
          >
            {pending ? t.saving : t.setSave}
          </button>
          {/* 🆕 T416 — على الحاسوب (تصميم ب، أحمد ١٨ نوفمبر): «حفظ» زرٌّ أصفرُ ظاهرٌ لا نصٌّ رماديٌّ في الزاوية، و«معاينة» بجانبه
              (كانت تحت الصورة) — الزرُّ نفسُه وقفلُه نفسُه (`dirty`)؛ والجوالُ على نصّه كما هو */}
          <span className="hidden desk:flex items-center gap-2.5">
            {cleaned.length >= 3 && (
              <Link href={`/u/${cleaned}`} className={buttonClass({ variant: "surface", size: "md" })}>
                <Icon name="eye" size={16} />
                {t.setPreviewProfile}
              </Link>
            )}
            <button
              type="button"
              onClick={save}
              disabled={!dirty || pending || uploading !== null}
              className={buttonClass({ size: "md", className: "!px-7" })}
            >
              {pending ? t.saving : t.setSave}
            </button>
          </span>
        </>
      }
    >
      {/* 🆕 T892 — «البيانات | التخصيص» (تصميمُ أحمد: القلمُ يفتح قسمين) — عائلةُ المقسّم الواحدة؛ «التخصيص» صفحةُ تخصيص الملفّ
          نفسُها، والتعديلُ غيرُ المحفوظ يمرّ بورقته قبل الانتقال كما يمرّ بها الرجوع */}
      <nav className={segmentedTrackFull} aria-label={t.setEditProfile}>
        <span aria-current="page" className={segmentedItem(true, "flex-1 text-center")}>{t.editSegData}</span>
        <Link
          href={CUSTOM_HREF}
          onClick={(e) => {
            if (!dirty) return;
            e.preventDefault();
            setAskTo(CUSTOM_HREF);
            setAsk(true);
          }}
          className={segmentedItem(false, "flex-1 text-center")}
        >
          {t.editSegCustom}
        </Link>
      </nav>
      {error && (
        <div ref={alertRef}>
          <Alert>{error}</Alert>
        </div>
      )}

      {/* ===== المعاينةُ المدمجة ===== */}
      {/* ===== بطاقةُ الهويّة — الصورةُ وحقولُها معاً ===== */}
      {/* 🆕 **بطاقةٌ واحدةٌ لا بطاقتان** (D-641، بلاغُ أحمد بلقطة: «الترتيب
          سيّئ، المفروض البايو بعد الاسم وتكون في كارد واحد مع الصورة»).
          **الصورةُ والاسمُ واللقبُ والمعرّفُ والنبذةُ شيءٌ واحد: هويّتُك**
          — **وبطاقتان تفصلان وجهَك عن اسمك تجعلانهما موضوعين.**
          **وهي `SettingsSection boxed` بروحها** (D-555): كتلةُ محتوًى
          مختلطٍ لا قائمةُ صفوف. */}
      {/* 🆕 T416 — **على الحاسوب رأسُ الصفحة هو ملفُّك** (تصميم ب): الغلافُ بعرض الصفحة والصورةُ فوقه يُعدَّلان في مكانهما، وتحته
          عمودان — الحقولُ في الأوّل، والرابطُ والظهورُ وحسابُ X في الثاني. **شجرةٌ واحدةٌ لا شجرتان**: البطاقةُ تصير `contents`
          فتجلس أبناؤها في شبكة الصفحة — فلا يتكرّر حقلٌ ولا مرجعُ رفع. والجوالُ كما كان حرفاً. */}
      <div className="space-y-4 desk:space-y-0 desk:grid desk:grid-cols-2 desk:gap-x-6 desk:gap-y-5 desk:items-start">
      <section className="desk:contents">
        <h2 className="px-1 mb-2 text-12 font-semibold uppercase tracking-wide text-muted desk:hidden">
          {t.setProfileDetails}
        </h2>
        <div className="rounded-2xl border border-border bg-surface divide-y divide-[color:var(--divider)] overflow-hidden desk:contents desk:divide-y-0">
        {/* ⚠️ **وكتلةُ الصورة ابنٌ واحدٌ للبطاقة لا ثلاثة**: `divide-y`
            تفصل بين كلِّ ابنَين، **فغلافٌ وصورةٌ وتلميحٌ عراةً كانوا
            سيكتسبون خطَّين لا يفصلان معنًى.** */}
        <div className="desk:col-span-2 desk:row-start-1">
        <div
          /* ⚖️ T492 → 🆕 T493 — ٢٫٤ إلى ١ (`COVER_RATIO`) في كلّ عرض — نسبةُ غلاف صفحة الملفّ نفسُها، فما يُضبط هنا يُرى هناك بلا تكبير */
          className={`relative aspect-[12/5] desk:rounded-[20px] desk:overflow-hidden bg-surface-2 ${
            coverUrl ? "cursor-grab active:cursor-grabbing touch-none select-none" : ""
          }`}
          role={coverUrl ? "slider" : undefined}
          aria-label={coverUrl ? t.repositionAria : undefined}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={coverUrl ? coverPos : undefined}
          onPointerDown={coverUrl ? (e) => dragStart(e, "cover") : undefined}
          onPointerMove={coverUrl ? dragMove : undefined}
          onPointerUp={dragEnd}
          onPointerCancel={dragEnd}
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt=""
              draggable={false}
              className="w-full h-full object-cover pointer-events-none"
              style={{ objectPosition: `50% ${coverPos}%` }}
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-14 text-muted">
              {t.noCover}
            </span>
          )}
          {coverUrl && (
            <span
              aria-hidden
              className="hidden desk:flex pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-xl border border-dashed border-white/35 bg-black/55 px-3 py-1.5 text-12 font-semibold text-white"
            >
              ↕ {t.repositionHint}
            </span>
          )}

          <input
            ref={coverRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f, "cover");
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={uploading !== null}
            onClick={() => coverRef.current?.click()}
            aria-label={t.setEditCover}
            title={t.setEditCover}
            className={`absolute top-2 end-2 desk:top-3.5 ${coverUrl ? "desk:end-[64px]" : "desk:end-3.5"} grid desk:flex place-items-center desk:items-center w-9 h-9 desk:w-auto desk:px-3.5 desk:gap-2 rounded-full desk:rounded-xl bg-black/55 text-white backdrop-blur-sm hover:bg-black/70 active:scale-95 transition disabled:opacity-60`}
          >
            <Icon name={uploading === "cover" ? "hourglass" : "image"} size={16} />
            <span className="hidden desk:inline text-14 font-semibold">{t.setEditCover}</span>
          </button>
          {coverUrl && (
            <button
              type="button"
              onClick={() => setCoverUrl(null)}
              aria-label={t.removeCover}
              title={t.removeCover}
              className="absolute top-2 end-12 desk:top-3.5 desk:end-3.5 grid place-items-center w-9 h-9 rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/70 active:scale-95 transition"
            >
              <Icon name="trash" size={16} />
            </button>
          )}
        </div>

        <div className="relative z-[1] px-4 pb-3.5 flex items-end gap-3 -mt-9 desk:-mt-[52px] desk:px-7 desk:pb-0 desk:gap-4">
          <span
            className={`relative shrink-0 ${
              avatarUrl ? "cursor-grab active:cursor-grabbing touch-none select-none" : ""
            }`}
            role={avatarUrl ? "slider" : undefined}
            aria-label={avatarUrl ? t.repositionAria : undefined}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={avatarUrl ? avatarPos : undefined}
            onPointerDown={avatarUrl ? (e) => dragStart(e, "avatar") : undefined}
            onPointerMove={avatarUrl ? dragMove : undefined}
            onPointerUp={dragEnd}
            onPointerCancel={dragEnd}
          >
            <Avatar
              src={avatarUrl}
              name={nickname || email}
              size={120}
              alt={t.avatarAlt}
              posY={avatarPos}
              boxClass="w-[76px] h-[76px] desk:w-[120px] desk:h-[120px] text-2xl desk:text-4xl"
              className="pointer-events-none ring-4 ring-[color:var(--surface)] desk:ring-[5px] desk:ring-[color:var(--background)]"
            />
            <input
              ref={avatarRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f, "avatar");
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={uploading !== null}
              onClick={() => avatarRef.current?.click()}
              aria-label={t.setEditAvatar}
              title={t.setEditAvatar}
              className="absolute bottom-0 end-0 desk:bottom-1.5 grid place-items-center w-8 h-8 desk:w-9 desk:h-9 rounded-full bg-accent text-[color:var(--on-accent)] ring-2 desk:ring-[3px] ring-[color:var(--surface)] desk:ring-[color:var(--background)] active:scale-95 transition disabled:opacity-60"
            >
              <Icon name={uploading === "avatar" ? "hourglass" : "image"} size={14} />
            </button>
          </span>

          {/* على الحاسوب: الاسمُ والمعرّفُ بجانب الصورة كما في الملفّ — يتبعان الحقولَ حرفاً حرفاً */}
          <span className="hidden desk:block min-w-0 flex-1 pb-2">
            <b className="block text-[24px] font-extrabold leading-tight truncate">{nickname || email}</b>
            {cleaned && (
              <span className="block text-14 text-muted truncate">
                <bdi dir="ltr">@{cleaned}</bdi>
              </span>
            )}
          </span>
          <span className="flex-1 min-w-0 flex justify-end pb-1 desk:hidden">
            {cleaned.length >= 3 && (
              <Link
                href={`/u/${cleaned}`}
                className="rounded-2xl border border-border px-3.5 h-9 inline-flex items-center text-12 font-semibold hover:border-accent/50 active:scale-95 transition"
              >
                {t.setPreviewProfile}
              </Link>
            )}
          </span>
        </div>

        {/* **السطرُ يُكتب حين يمكن السحبُ فقط** — **وتلميحٌ فوق صندوقٍ
            فارغٍ يشرح فعلاً لا يقع** (D-044) */}
        {(coverUrl || avatarUrl) && (
          <p className="px-4 pb-3.5 text-12 text-muted leading-relaxed desk:hidden">{t.repositionHint}</p>
        )}
        </div>
          <div className="divide-y divide-[color:var(--divider)] desk:col-start-1 desk:row-start-2 desk:row-span-2 desk:rounded-2xl desk:border desk:border-border desk:bg-surface desk:overflow-hidden">
          {/* الاسمُ الظاهر — **واحدٌ لا اثنان**: كان «الاسم المستعار» في
              نموذجٍ و«الاسم الظاهر» في آخر لعمود `nickname` نفسِه
              (مواصفةُ أحمد: احذف المكرَّر). */}
          <div className="px-4 py-3.5">
            <label className="block text-12 font-semibold text-muted mb-1.5" htmlFor="ep-name">
              {t.displayNameSection}
            </label>
            <input
              id="ep-name"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={40}
              placeholder={t.displayNamePlaceholder}
              /* ١٦ بكسلاً استثناءٌ موثَّق: أصغرُ منها يجعل سفاري يقرّب الصفحة عند التركيز */
              className="w-full bg-transparent text-[16px] outline-none placeholder:text-[color:var(--disabled)]"
            />
          </div>

          {/* 🗑️ ⚖️ **وحقلُ «اللقب» حُذف** (D-807، حكمُ أحمد) — **نقضٌ
              صريحٌ لـD-561 التي وُلد فيها.** **ولا موضعَ يعرضه بعد
              اليوم**، **وحقلٌ يُكتب ولا يُقرأ أسوأُ من حقلٍ لا يوجد**
              (D-217). ⚠️ **والقيمةُ المخزَّنةُ في `profile_prefs.title`
              تبقى** — **لا تُقرأ ولا تُتلف** (D-063). */}
          <div className="px-4 py-3.5">
            <label className="block text-12 font-semibold text-muted mb-1.5" htmlFor="ep-user">
              {t.usernameSection}
            </label>
            {/* T892 — `@` والاسمُ على خطٍّ واحد (أحمد: «اليوزر خله على نفس الخط مع @»): محاذاةُ الخطّ الأساسيّ وسطرٌ واحدٌ للاثنين،
                لا توسيطُ صندوقين مختلفَي الارتفاع */}
            <div className="flex items-baseline gap-1" dir="ltr">
              <span className="text-[16px] leading-6 text-muted">@</span>
              <input
                id="ep-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={24}
                placeholder="ahmed_92"
                dir="ltr"
                className="flex-1 min-w-0 bg-transparent text-[16px] leading-6 outline-none text-left placeholder:text-[color:var(--disabled)]"
              />
            </div>
            {cleaned !== username.trim().toLowerCase() && username.trim() !== "" && (
              <p className="text-12 text-muted mt-1.5" dir="ltr">
                {t.willSaveAs(cleaned || "—")}
              </p>
            )}
          </div>

          <div className="px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label className="text-12 font-semibold text-muted" htmlFor="ep-bio">
                {t.bioSection}
              </label>
              {/* **العدّادُ يُقرأ عدّاً لا تحذيراً** حتى الحرف الأخير */}
              <span
                className={`text-12 tabular-nums ${
                  bio.length >= BIO_MAX ? "text-[color:var(--error)]" : "text-muted"
                }`}
                dir="ltr"
              >
                {t.setBioCount(String(bio.length), String(BIO_MAX))}
              </span>
            </div>
            <textarea
              id="ep-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, BIO_MAX))}
              maxLength={BIO_MAX}
              rows={2}
              placeholder={t.bioPlaceholder}
              className="w-full bg-transparent text-[16px] leading-relaxed outline-none resize-none placeholder:text-[color:var(--disabled)]"
            />
          </div>
          </div>

          <div className="divide-y divide-[color:var(--divider)] desk:col-start-2 desk:row-start-2 desk:rounded-2xl desk:border desk:border-border desk:bg-surface desk:overflow-hidden">
          {/* رابطُ الملفّ — **يُعرض حين يوجد اسمُ مستخدمٍ صالحٌ فقط**:
              **رابطٌ يُشارَك ولا يُفتح أسوأُ من غيابه** (D-217) */}
          {cleaned.length >= 3 && (
            <SettingsRow
              icon="share"
              title={t.setProfileLink}
              subtitle={`${SITE_URL.replace(/^https?:\/\//, "")}${shortPath(`/u/${cleaned}`)}`}
              trailing={
                <button
                  type="button"
                  onClick={shareProfileLink}
                  className="shrink-0 rounded-2xl border border-border px-3 h-8 inline-flex items-center gap-1.5 text-12 font-semibold hover:border-accent/50 active:scale-95 transition"
                >
                  <Icon name={copied ? "check" : "share"} size={13} />
                  {copied ? t.setCopied : t.shareLinkAction}
                </button>
              }
            />
          )}

          {/* **الظهورُ يُعرض هنا ويُضبط هناك**: مفتاحان لقيمةٍ واحدةٍ في
              صفحتين يجعلان الحفظَين يتسابقان (القاعدة ٦) */}
          <SettingsRow
            href="/profile/settings/privacy"
            icon="eye"
            title={t.setProfileVisibility}
            value={isPrivate ? t.setVisibilityPrivate : t.setVisibilityPublic}
          />
          </div>
        </div>
      </section>

      {/* ===== حساباتُ التواصل — مجموعةٌ مستقلّة ===== */}
      {/* 🆕 ⚖️ **خرجت من بطاقة الهويّة** (D-641، بحكمه). **وموضعُها في
          D-546 كان «بعد المعرّف مباشرةً» بحجّةٍ صحيحة** (هي معرّفاتُك في
          أماكنَ أخرى) — **لكنّ تنفيذَها دَسَّ أربعةَ حقولٍ بين المعرّف
          والنبذة فكسر ترتيباً كان الملفُّ نفسُه ينصّ عليه**: «اسمٌ ثمّ
          لقبٌ ثمّ معرّفٌ ثمّ نبذة».
          🔑 **والقرابةُ لا تعني المجاورة**: المعرّفاتُ الخارجيّةُ قريبةٌ
          من معرّفك معنًى، **وبُعدُها عنه سطراً واحداً لا يقطع تلك
          القرابة** — **بينما دَسُّها في منتصف الهويّة يقطع تسلسلَ
          قراءتها.** **فمجموعةٌ بعنوانها أصدقُ من جوارٍ يزاحم.** */}
      <section hidden={!xEnabled} className="desk:col-start-2 desk:row-start-3">
        <h2 className="px-1 mb-2 text-12 font-semibold uppercase tracking-wide text-muted">
          {t.setXSection}
        </h2>
        <div className="rounded-2xl border border-border bg-surface divide-y divide-[color:var(--divider)] overflow-hidden">
          {/* ===== 🆕 حساباتُ التواصل (D-546) =====

              **طلبُ أحمد: «تحت كتابة النِّك نيم أماكنُ مخصّصةٌ لكتابة
              حساب تويتر وسناب شات وإنستقرام وفيسبوك».** **وموضعُها
              بعد المعرّف مباشرةً** — **هي معرّفاتُك في أماكنَ أخرى**،
              فتسكن مع معرّفك هنا لا مع النبذة ولا في صفحةٍ ثالثة.

              **وصفٌّ لكلِّ منصّةٍ بنفس شكلِ صفِّ المعرّف** (اسمُ المنصّة
              مكانَ العنوان، و`@` بادئةً ثابتة) — **ولا عائلةَ حقولٍ
              ثانية** (القاعدة ٣). **وسقفُ الحروف سقفُ المنصّة نفسِها**
              فلا يُكتب ما لا يقبله موقعُها.

              ⚠️ **ولا أيقوناتِ علاماتٍ تجاريّة هنا**: مجموعةُ الأيقونات
              واحدةٌ في التطبيق (القاعدة ٣) **وليست فيها شعاراتُ منصّات**
              — **وإضافةُ أربعةِ شعاراتٍ لأجل نموذجٍ مكتوبِ التسميات
              عائلةٌ ثانيةٌ بلا مكسب.** **ومكانُها صفُّ الملفّ حين يصل
              تصميمُه.**

              ⚠️ **و`dir="ltr"` على الحقل**: المعرّفاتُ لاتينيّةٌ دائماً،
              **وحقلٌ يتبع اتّجاهَ الصفحة يقفز فيه المؤشّرُ عند أوّل
              حرف** (وهو نفسُ سببِ `dir="ltr"` في حقل المعرّف أعلاه). ===== */}
          {/* ⚖️ 🔴 **والحقولُ الأربعةُ صارت زرَّ ربطٍ واحداً** (D-839،
              حكمُ أحمد: «أبغاه ربط حقيقي مو بس كتابة اسم، بحيث يعمل
              تسجيل دخول عن طريقهم عشان يكون أكثر مصداقيّة»).

              🔑 **ونقضٌ مسجَّلٌ لشكل D-546 لا لحاجتها**: الحاجةُ («أين
              أجدك خارج Loopz؟») باقيةٌ — **والشكلُ كان يجيب بكلامٍ لا
              بدليل**: **معرّفٌ يُكتب باليد يقول «أنا فلان» ولا يثبته.**

              🔴 **وثلاثتُها سقطت لأنّها لا تستطيع، لا لأنّنا لم نبنِ**:
              سناب لا تعطي اسمَ المستخدم أصلاً · وإنستقرام أغلقت واجهةَ
              الحسابات الشخصيّة في ٤ ديسمبر ٢٠٢٤ · وفيسبوك هجرت
              `username` منذ Graph v2.0. **والتفصيلُ في رأس
              `lib/socials.ts`** — **كي لا يُعاد البحثُ بعد سنة.**

              ⚠️ **والصفُّ لا يُرسم حتّى يوجد المزوّد** (`xEnabled`،
              D-217) — **والقسمُ كلُّه يغيب معه**: **عنوانٌ فوق فراغٍ
              أسوأُ من قسمٍ لم يُرسم** (D-219/D-280). */}
          <XLinkRow
            locale={locale}
            handle={initial.socials?.x ?? null}
            verified={xVerified}
            dirty={dirty}
          />
        </div>
      </section>
      </div>

      {/* **بشارةُ الحفظ تمرّ ولا تُقيم**: سطرٌ ثابتٌ «حُفظ» يبقى صادقاً
          بعد تعديلٍ جديدٍ فيكذب (D-030) */}
      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center pointer-events-none px-4"
        >
          <span className="rounded-2xl bg-[color:var(--surface-inverse)] text-[color:var(--on-surface-inverse)] px-4 py-2.5 text-14 font-semibold shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            {t.setSaved}
          </span>
        </div>
      )}

      <UnsavedChangesDialog
        open={ask}
        title={t.setUnsavedTitle}
        body={t.setUnsavedBody}
        discardLabel={t.setDiscard}
        keepLabel={t.setKeepEditing}
        closeLabel={t.setKeepEditing}
        onDiscard={leave}
        onKeep={() => {
          setAsk(false);
          setAskTo(null);
        }}
      />
    </SettingsPageLayout>
  );
}

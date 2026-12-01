"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateProfile, syncThemeCookie } from "@/lib/actions";
import { CUSTOM_BASES, THEMES, customThemeId, guardAccent, parseCustomTheme, themeById, themeName, type CustomBase } from "@/core/themes";
import { Button } from "../ui/Button";
import { segmentedItem, segmentedTrackFull } from "../ui/controls";
import { getDict, type Locale } from "@/core/i18n";
import { tap } from "@/lib/haptics";
import { toast } from "@/lib/toast";
import { Icon } from "../Icon";
import { SettingsExpandRow } from "./SettingsExpandRow";
import { SettingsBlock } from "./SettingsBlock";
import { themeNeedsPlus } from "@/core/plan";
import { openPlusGate } from "@/lib/plusGate";

/**
 * الثيم — **شبكةٌ عمودان، وصحٌّ لا حلقة** (D-555، مواصفةُ أحمد).
 *
 * ================= ثلاثةٌ تبدّلت =================
 *
 * **١) الحلقةُ سقطت.** كانت `ring-2 ring-accent/40` **فوق حدٍّ أصفرَ
 * أصلاً** — **أربعةُ بكسلاتٍ صفراءُ حول المربّع** — **وهي بعينها «حلقاتٌ
 * صفراءُ سميكة» في قائمة الممنوعات.** **والآن حدٌّ بلونِ الهويّة وصحٌّ
 * في زاوية الاسم**: إشارتان دقيقتان بدل هالة.
 *
 * **٢) الحفظُ صار لحظيّاً.** كان الثيمُ ينتظر «حفظ التغييرات» **بينما
 * اللغةُ وحجمُ الخطّ يُطبَّقان لحظةَ الضغط في الصفحة نفسها** —
 * **قاعدتان لحفظِ إعدادٍ في شاشةٍ واحدة**، والمستخدمُ لا يعلم أيَّهما
 * تحكم هذا الصفّ. **والقاعدةُ الآن واحدةٌ: خيارٌ واحدٌ يُطبَّق فوراً،
 * وصفحةُ حقولٍ تنتظر شريطَ الحفظ.**
 *
 * **٣) رسالةُ «✓ تم الحفظ» المقيمةُ سقطت** — **رشّةٌ تقول ثمّ تمضي**
 * (شرطُ المواصفة: «لا رسالة نجاح دائمة»).
 *
 * ⚠️ **ولا فعلَ خادمٍ جديد**: `updateProfile` و`syncThemeCookie`
 * **هما اللذان كان يستدعيهما الزرُّ القديم** — **والذي تبدّل لحظةُ
 * النداء لا النداء** (شرطُ «لا تغيّر منطق حفظ التفضيلات»).
 *
 * ⚠️ **والحقولُ الأخرى تُمرَّر كما جاءت**: `updateProfile` يكتب
 * `nickname` و`avatar_url` في **كلِّ** نداء — **وحذفُها يمحو الاسمَ
 * والصورةَ عند تبديل ثيم**. **التحذيرُ وُرّث عن `ProfileForm` وبقي
 * بعد حذفها** (D-214): **الحجّةُ في الفعل لا في الملفّ الذي حملها.**
 */
export function ThemeSection({
  locale,
  initialTheme,
  plus = false,
  carry,
  layout = "row",
}: {
  /** 🆕 R260 — `block` على الحاسوب: الثيماتُ ظاهرةً شبكةً بلا فتح (إعداداتُ اللوحتين) */
  layout?: "row" | "block";
  locale: Locale;
  initialTheme: string;
  /* 🆕 **الخطّة** (D-633): الملوّنةُ للبلس، **و`amber` و`daylight`
     للجميع** — الافتراضيُّ وإتاحةُ النهار (بموافقة أحمد على الإتاحة).
     **وافتراضٌ صامتٌ `false`** فلا ينكسر قارئٌ لا يمرّرها (D-028). */
  plus?: boolean;
  /** ما يجب أن يُعاد كتابتُه كما هو مع كلِّ نداء — انظر التحذير أعلاه */
  carry: {
    nickname: string;
    bio: string;
    avatarUrl: string | null;
    coverUrl: string | null;
    coverPos: number;
    avatarPos: number;
    favoriteGenres: number[];
  };
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [theme, setTheme] = useState(initialTheme);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function pick(id: string) {
    /* ⚖️ **والقفلُ عند اللمس لا عند الرسم** (D-633): المربّعاتُ الملوّنةُ
       تبقى **مرئيّةً كاملةً** — من يرى ما يشتريه يشتريه، ومن يُمنع من
       الرؤية ينصرف. **والحارسُ الحقيقيُّ في الخادم** (`updateProfile`)،
       وهذا تجربةٌ تشرح لا سياجٌ يحمي. */
    if (!plus && themeNeedsPlus(id)) {
      tap(8);
      openPlusGate();
      return;
    }
    if (id === theme || pending) return;
    const prev = theme;
    setTheme(id);
    tap(8);
    start(async () => {
      try {
        await updateProfile({ ...carry, theme: id });
        /* الكوكي هو ما يقرأه `layout` قبل أوّل بكسل — **وبلا مزامنته
           يعود الثيمُ القديمَ عند أوّل تحميلٍ كامل** */
        await syncThemeCookie(id);
        router.refresh();
      } catch {
        setTheme(prev);
        toast(t.errSaveShort, { tone: "error" });
      }
    });
  }

  const current = themeById(theme);
  /* 🆕 T690 — «صمّم لونك» (أحمد «٢أ»): الأرضيّةُ ثلاثٌ محدودة واللونُ حرّ — بمنتقي المتصفّح نفسِه (`input type=color`) */
  const custom = parseCustomTheme(theme) ? current : null;
  const was = parseCustomTheme(theme);
  const [making, setMaking] = useState(false);
  const [base, setBase] = useState<CustomBase>(was?.base ?? "loopz");
  const [raw, setRaw] = useState(was?.accent ?? "#5cc8ff");
  const guarded = guardAccent(raw, base);
  const made = customThemeId(base, raw);
  const mv = themeById(made).vars;
  const SW = ["#FFD400", "#FF8A00", "#FF6FA3", "#F472B6", "#A78BFA", "#7C83FF", "#3B82F6", "#5CC8FF", "#2DD4BF", "#5EE0B5", "#C6F432", "#E5E7EB"];

  const grid = (
    <div
      role="radiogroup"
      aria-label={t.themeSection}
      className={`grid grid-cols-2 gap-2.5 ${layout === "block" ? "sm:grid-cols-5" : ""} ${pending ? "opacity-70 pointer-events-none" : ""}`}
    >
      {THEMES.map((th) => {
        const on = th.id === theme;
        return (
          <button
            key={th.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => pick(th.id)}
            className={`rounded-lg overflow-hidden text-start transition active:scale-[0.98] ${
              on ? "ring-1 ring-accent" : "bg-surface-2"
            }`}
          >
            <span
              className="block h-8 w-full"
              style={{
                background: `linear-gradient(120deg, ${th.vars.accent} 0%, ${th.vars.accent} 38%, ${th.vars["accent-2"]} 38%, ${th.vars["accent-2"]} 62%, ${th.vars.surface} 62%, ${th.vars.background} 100%)`,
              }}
            />
            <span className="flex items-center gap-1.5 px-2.5 min-h-10 text-12 font-semibold">
              <span className="min-w-0 flex-1 truncate">{themeName(th, locale)}</span>
              {/* **الرمزُ يقول أيَّهما**: صحٌّ للمختار، ونجمةٌ لما يحتاج
                  بلس — **ولا يجتمعان** لأن المختارَ مملوكٌ بالضرورة. */}
              {on ? (
                <Icon name="check" size={14} className="shrink-0 text-accent" />
              ) : !plus && themeNeedsPlus(th.id) ? (
                <Icon
                  name="sparkle-star"
                  size={13}
                  className="shrink-0 text-accent/70"
                  aria-label={t.plusLocked}
                />
              ) : null}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={making}
        onClick={() => setMaking((v) => !v)}
        className={`rounded-lg overflow-hidden text-start transition active:scale-[0.98] ${custom ? "ring-1 ring-accent" : "bg-surface-2"}`}
      >
        <span
          className="block h-8 w-full"
          style={{
            background: custom
              ? `linear-gradient(120deg, ${custom.vars.accent} 0%, ${custom.vars.accent} 38%, ${custom.vars["accent-2"]} 38%, ${custom.vars["accent-2"]} 62%, ${custom.vars.surface} 62%, ${custom.vars.background} 100%)`
              : "linear-gradient(90deg, #FF6FA3, #FFD400, #5EE0B5, #5CC8FF, #A78BFA)",
          }}
        />
        <span className="flex items-center gap-1.5 px-2.5 min-h-10 text-12 font-semibold">
          <span className="min-w-0 flex-1 truncate">{t.themeMakeTile}</span>
          <Icon name={custom ? "check" : "palette"} size={14} className={`shrink-0 ${custom ? "text-accent" : "text-muted"}`} />
        </span>
      </button>
    </div>
  );

  const maker = making ? (
    <div className="mt-3 rounded-xl border border-border bg-surface p-3.5 space-y-3">
      <div>
        <p className="text-[calc(13px*var(--fs))] font-bold mb-1.5">{t.themeMakeBase}</p>
        <div role="radiogroup" className={segmentedTrackFull}>
          {CUSTOM_BASES.map((b) => (
            <button key={b} type="button" role="radio" aria-checked={base === b} onClick={() => setBase(b)} className={segmentedItem(base === b, "flex-1")}>
              {b === "loopz" ? t.themeBaseBlack : b === "charcoal" ? t.themeBaseCharcoal : t.themeBaseDay}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[calc(13px*var(--fs))] font-bold mb-2">{t.themeMakeColor}</p>
        <div role="radiogroup" className="flex flex-wrap gap-2.5">
          {SW.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={c.toLowerCase() === raw.toLowerCase()} aria-label={c} onClick={() => setRaw(c)} className={`size-8 rounded-full border-2 grid place-items-center ${c.toLowerCase() === raw.toLowerCase() ? "border-foreground" : "border-transparent"}`}>
              <span className="size-6 rounded-full" style={{ background: c }} />
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2.5 text-12 text-muted">
        {t.themeMakeHex}
        <input type="color" value={raw} onChange={(e) => setRaw(e.target.value)} className="h-9 w-14 cursor-pointer rounded-md border border-border bg-surface-2" />
        <span dir="ltr" className="font-mono text-foreground">{guarded.toUpperCase()}</span>
      </label>
      {guarded.toLowerCase() !== raw.toLowerCase() ? <p className="text-12 text-muted">{t.themeMakeGuard}</p> : null}
      <div className="rounded-lg border p-3 space-y-2.5" style={{ background: mv.background, borderColor: mv.border, color: mv.foreground }}>
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: mv["surface-2"] }}>
          <div className="h-full w-[62%]" style={{ background: mv.accent }} />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="rounded-md px-3.5 h-9 inline-flex items-center text-[calc(13px*var(--fs))] font-bold" style={{ background: mv.accent, color: mv["on-accent"] }}>{t.themeMakeSave}</span>
          <span className="text-12" style={{ color: mv.muted }}>{t.themeMakeSample}</span>
        </div>
      </div>
      <Button full disabled={pending} onClick={() => { setMaking(false); pick(made); }}>{t.themeMakeSave}</Button>
    </div>
  ) : null;

  if (layout === "block") {
    return (
      <SettingsBlock icon="palette" title={t.themeSection}>
        {grid}
        {maker}
      </SettingsBlock>
    );
  }

  return (
    /* ⚖️ 🆕 **والورقةُ السفليّةُ صارت توسّعاً في المكان** (D-569، طلبُ
       أحمد) — الحجّةُ في `SettingsExpandRow`. **واللوحُ لا يُغلق عند
       الاختيار**: **الثيمُ يُطبَّق على الشاشة كلِّها لحظةَ اللمس**،
       **ولوحٌ يبقى مفتوحاً يسمح بتجريب الثاني والثالث بلا فتحٍ ثالث**
       — وهو ما لم تكن الورقةُ تسمح به. */
    <SettingsExpandRow
      icon="palette"
      title={t.themeSection}
      value={themeName(current, locale)}
      open={open}
      onToggle={() => setOpen((v) => !v)}
    >
      {grid}
      {maker}
    </SettingsExpandRow>
  );
}

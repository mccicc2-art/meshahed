"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateProfile, syncThemeCookie } from "@/lib/actions";
import { PLAIN_LOOK, THEMES, WASH_CHOICES, customThemeId, finishGlow, finishSheen, guardAccent, hslHex, hslOf, paletteBgOf, parseCustomTheme, pickBg, themeById, themeName, washCss, washTile, type ThemeFinish, type ThemeLook } from "@/core/themes";
import { chipClass } from "../ui/controls";
import { Button } from "../ui/Button";
import { getDict, type Locale } from "@/core/i18n";
import { tap } from "@/lib/haptics";
import { toast } from "@/lib/toast";
import { Icon } from "../Icon";
import { SettingsExpandRow } from "./SettingsExpandRow";
import { SettingsBlock } from "./SettingsBlock";
import { themeNeedsPlus } from "@/core/plan";
import { openPlusGate } from "@/lib/plusGate";

/* شريطُ «صمّم لونك» — شريطان بصنفٍ واحد (لونُ الخلفية واللونُ الثاني) لا نسختان منه */
const RANGE =
  "mt-1.5 block w-full h-7 cursor-pointer appearance-none rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-8 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-transparent [&::-webkit-slider-thumb]:shadow-[0_1px_4px_rgba(0,0,0,0.45)] [&::-moz-range-thumb]:size-7 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent";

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
  /* 🆕 T690 — «صمّم لونك» (أحمد «٢أ»): اللونُ حرٌّ بمنتقي المتصفّح نفسِه (`input type=color`).
     🆕 T695 — **والخلفيّةُ شريطان بدل الأرضيّات الثلاث** (أحمد: «الفحمي و الأسود احذف هذي الألوان و خلها شريط» — «٢ ب»: لونُها ودرجتُها)،
     والخطُّ يُختار من الخلفيّة تلقائيّاً (`themes.ts`) — كالتطبيق حرفاً */
  const custom = parseCustomTheme(theme) ? current : null;
  const was = parseCustomTheme(theme);
  const startBg = was?.bg ?? current.vars.background;
  const [making, setMaking] = useState(false);
  /* 🆕 T708 — **شريطان فقط** (أحمد ٢ ديسمبر «ب» بلقطةٍ شطب فيها «قوّتها» و«درجتها»): الخلفيّةُ صبغةٌ وحدها بقوّةٍ ودرجةٍ ثابتتين
     (`pickBg`)، والفاتحُ لمن أراده «تدرّجٌ إلى الأبيض». أرضُ صاحبها تبقى حرفاً ما لم يلمس شريطَها — كالتطبيق */
  const [bgHue, setBgHue] = useState(() => hslOf(startBg)[0]);
  const [bgTouched, setBgTouched] = useState(false);
  const bg = bgTouched ? pickBg(bgHue) : startBg;
  const [raw, setRaw] = useState(was?.accent ?? "#5cc8ff");
  const [look, setLook] = useState<ThemeLook>(was?.look ?? PLAIN_LOOK);
  const guarded = guardAccent(raw, paletteBgOf(bg, look));
  const made = customThemeId(bg, raw, look);
  const spectrum = [0, 60, 120, 180, 240, 300, 360].map((h) => pickBg(h)).join(",");
  const madeTheme = themeById(made);
  const mv = madeTheme.vars;
  /* 🆕 T699 — **لونُ التمييز بشريط درجاتٍ كالتطبيق** بدل الدوائر الاثنتي عشرة (أحمد شطبها في التطبيق: «احذف الي عليها خط و قلل
     الهوامش») — شريطٌ واحدٌ يعطي كلَّ درجة، ومنتقي المتصفّح ورمزُ اللون باقيان لمن يعرف لونَه */
  const accentHue = Math.round(hslOf(raw)[0]);
  const accents = [0, 60, 120, 180, 240, 300, 360].map((h) => hslHex(h % 360, 0.85, 0.6)).join(",");
  const finishes: { id: ThemeFinish; label: string }[] = [
    { id: "flat", label: t.themeFinishFlat },
    { id: "glow", label: t.themeFinishGlow },
    { id: "gloss", label: t.themeFinishGloss },
  ];
  const glow = finishGlow(madeTheme) ?? undefined;
  const sheen = finishSheen(madeTheme) ?? undefined;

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
        /* 🆕 T695 — **بعرض الصفّ وأطول** (أحمد: «خلها اكبر عشان تكون واضحه انها مختلفه عن البقية») — بابُ صنعٍ لا ثيمٌ تاسع */
        className={`col-span-full rounded-lg overflow-hidden text-start transition active:scale-[0.98] ${custom ? "ring-1 ring-accent" : "bg-surface-2 ring-1 ring-border"}`}
      >
        <span
          className="block h-14 w-full"
          style={{
            background: custom
              ? `linear-gradient(120deg, ${custom.vars.accent} 0%, ${custom.vars.accent} 38%, ${custom.vars["accent-2"]} 38%, ${custom.vars["accent-2"]} 62%, ${custom.vars.surface} 62%, ${custom.vars.background} 100%)`
              : "linear-gradient(90deg, #FF6FA3, #FFD400, #5EE0B5, #5CC8FF, #A78BFA)",
          }}
        />
        <span className="flex items-center gap-2 px-3 min-h-12 text-[calc(14px*var(--fs))] font-bold">
          <Icon name="palette" size={18} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate">{t.themeMakeTile}</span>
          {custom ? <Icon name="check" size={16} className="shrink-0 text-accent" /> : null}
        </span>
      </button>
    </div>
  );

  const maker = making ? (
    <div className="mt-3 rounded-xl border border-border bg-surface p-3 space-y-3">
      <p className="text-[calc(13px*var(--fs))] font-bold">{t.themeMakeBase}</p>
      {/* الشريطُ يُقرأ من اليسار دائماً: الطيفُ صورةٌ لا جملة */}
      <label className="block text-12 text-muted">
        {t.themeMakeBgHue}
        <input
          type="range" min={0} max={359} step={1} dir="ltr" value={Math.round(bgHue)}
          onChange={(e) => { setBgTouched(true); setBgHue(Number(e.target.value)); }}
          className={RANGE}
          style={{ background: `linear-gradient(90deg, ${spectrum})` }}
        />
      </label>
      <div className="text-12 text-muted">
        {/* رمزُ اللون صغيرٌ في سطر اسمه (أحمد «ب») — منتقي المتصفّح نفسُه لمن يعرف لونَه */}
        <div className="flex items-center justify-between gap-2">
          <span>{t.themeMakeHue}</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer" aria-label={t.themeMakeHex}>
            <input type="color" value={raw} onChange={(e) => setRaw(e.target.value)} className="size-6 cursor-pointer rounded-full border border-border bg-transparent p-0" />
            <span dir="ltr" className="font-mono text-foreground">{guarded.toUpperCase()}</span>
          </label>
        </div>
        <input
          type="range" min={0} max={359} step={1} dir="ltr" value={accentHue} aria-label={t.themeMakeHue}
          onChange={(e) => setRaw(hslHex(Number(e.target.value), 0.85, 0.6))}
          className={RANGE}
          style={{ background: `linear-gradient(90deg, ${accents})` }}
        />
      </div>
      <div className="flex items-center gap-2" role="radiogroup" aria-label={t.themeMakeFinish}>
        <span className="text-12 text-muted w-14 shrink-0">{t.themeMakeFinish}</span>
        {finishes.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={look.finish === f.id} onClick={() => setLook((l) => ({ ...l, finish: f.id }))} className={chipClass(look.finish === f.id, "md", "flex-1")}>
            {f.label}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label={t.themeMakeWash}>
        <div className="flex items-center justify-between text-12 text-muted mb-1.5">
          <span>{t.themeMakeWash}</span>
          <span className="text-[11px]">{t.themeWashHint}</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {WASH_CHOICES.map((w) => {
            const on = look.to === w.to && (w.to === "none" || look.from === w.from);
            const tile = washTile(bg, w.to);
            const name = w.to === "none" ? t.themeWashNone : w.to === "black" ? t.themeWashBlack : t.themeWashWhite;
            const arrow = w.to === "none" ? "" : w.from === "top" ? " ↓" : " ↑";
            const spoken = w.to === "none" ? name : `${name}${t.themeWashSep}${w.from === "top" ? t.themeWashFromTop : t.themeWashFromBottom}`;
            return (
              <button key={`${w.to}-${w.from}`} type="button" role="radio" aria-checked={on} aria-label={spoken} onClick={() => setLook((l) => ({ ...l, to: w.to, from: w.from }))} className="flex flex-col items-center gap-1">
                <span
                  className={`block w-full aspect-square rounded-lg ${on ? "ring-2 ring-accent" : "border border-border"}`}
                  style={{ background: `linear-gradient(${w.from === "top" ? "to bottom" : "to top"}, ${tile.band} 10%, ${tile.base})` }}
                />
                <span aria-hidden="true" className={`max-w-full truncate text-[11px] font-bold ${on ? "text-accent" : "text-muted"}`}>{name}{arrow}</span>
              </button>
            );
          })}
        </div>
      </div>
      {/* المعاينةُ بالثيم المصنوع نفسِه: تدرّجُه ولمستُه — تبويبٌ وبطاقةٌ وشريطُ تقدّمٍ وزرّ */}
      <div
        className="rounded-xl border p-3 space-y-2.5"
        style={{ backgroundColor: mv.background, backgroundImage: washCss(madeTheme) ?? undefined, borderColor: mv.border, color: mv.foreground }}
      >
        <div className="flex gap-5 text-[calc(13px*var(--fs))] font-bold">
          <span className="border-b-2 pb-1" style={{ borderColor: mv.accent }}>{t.loopzTabNews}</span>
          <span style={{ color: mv.muted }}>{t.loopzTabLists}</span>
        </div>
        <div className="rounded-lg border px-3 py-2 flex justify-between text-12" style={{ backgroundColor: mv.surface, borderColor: mv.border }}>
          <span><b className="text-[calc(16px*var(--fs))]">63</b> {t.shareEpisodes}</span>
          <span style={{ color: mv.muted }}>{t.statWatchTime}</span>
        </div>
        <div className="h-1.5 rounded-full" style={{ background: mv["surface-2"] }}>
          <div className="h-full w-[62%] rounded-full" style={{ background: mv.accent, boxShadow: glow }} />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="rounded-md px-3.5 h-9 inline-flex items-center text-[calc(13px*var(--fs))] font-bold" style={{ backgroundColor: mv.accent, backgroundImage: sheen, color: mv["on-accent"], boxShadow: glow }}>{t.themeMakeSave}</span>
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

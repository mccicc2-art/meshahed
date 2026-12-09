"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateProfile, updateUiState } from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import { openPlusGate } from "@/lib/plusGate";
import {
  defaultProfilePrefs,
  HIDEABLE_PROFILE_TABS,
  KIND_SECTIONS,
  PROFILE_NUDGE_DOT_HINT,
  PROFILE_NUDGE_HINT,
  PROFILE_SECTIONS,
  PROFILE_TABS_MAX,
  PROFILE_TABS_MIN,
  kindSectionMeta,
  kindSectionsOf,
  type ProfileKind,
  PROFILE_STATS,
  type ProfileStatKey,
  orderedProfileTabs,
  profileSectionMeta,
  profileTabMeta,
  sanitizeProfilePrefs,
  type HideableProfileTab,
  type ProfilePrefs,
  touchesPaidProfilePrefs,
} from "@/core/profilePrefs";
import { Alert } from "./ui/Alert";
import { webWords } from "./webWords";
import { CardCountRow, PosterSizeRow, ToggleRow } from "./ui/SectionOrderList";
import { SettingsGroup } from "./settings/SettingsGroup";
import { SettingsRow } from "./settings/SettingsRow";
import { SettingsSaveBar } from "./settings/SettingsSaveBar";
import { SettingsArrangeSheet } from "./settings/SettingsArrangeSheet";
import { toast } from "@/lib/toast";
import { CustomizePreview } from "./CustomizePreview";
import { Icon, type IconName } from "./Icon";
import { tap } from "@/lib/haptics";
import { PrefTemplatesRow } from "./PrefTemplatesRow";
import { type PrefTemplate } from "@/core/prefTemplates";
import type { Density } from "@/core/density";

/**
 * تخصيص البروفايل (D-129 → D-465) — **توأم `HomeCustomize` لا نسخته**.
 *
 * نفس `SectionOrderList` ونفس `ToggleRow` ونفس `updateProfile`؛ الفرق
 * سجلُّ الأقسام وحده.
 *
 * **والفرق الجوهري عن شاشة الرئيسية، وهو مكتوبٌ للمستخدم لا لنا:** ما
 * يخفيه هنا يختفي **عن الزائر** — **وخلطُ الإخراج بالخصوصية أخطرُ سوء
 * فهمٍ ممكنٍ في هذه الشاشة**، فالسطرُ الشارح يقولها صراحةً.
 *
 * 🆕 **والترتيبُ صار ترتيبَ تصميم أحمد** (D-465): معاينةٌ · «أعلى
 * البروفايل» · «الأقسام» بعنوانٍ خارج البطاقة · بطاقةُ «التنسيق وحجم
 * الملصق» · وزرُّ حفظٍ يملأ العرض.
 */
export function ProfileCustomize({
  locale,
  nickname,
  avatarUrl,
  genres,
  initial,
  username,
  bio,
  coverUrl,
  coverPos,
  avatarPos,
  counters,
  registerReset,
  nudgePending = false,
  templates = [],
  plus = false,
}: {
  locale: Locale;
  /** يمرّران كما هما — `updateProfile` يكتب الصفّ كاملاً */
  nickname: string;
  avatarUrl: string | null;
  genres: number[];
  initial: unknown;
  username?: string | null;
  bio?: string | null;
  coverUrl?: string | null;
  coverPos?: number;
  avatarPos?: number;
  counters?: { followers: number; following: number; visits: number };
  /** يسلّم زرَّ «استعادة» في الترويسة مقبضاً على هذا اللوح (D-465) */
  registerReset?: (fn: () => void) => void;
  /** 🆕 T892 — تنبيهُ الملفّ ونقطتُه قائمان: فتحُ هذا اللوح يطفئهما */
  nudgePending?: boolean;
  /* 🆕 **قوالبُ التخصيص** (D-822) — تمرّ كما هي، **والمكوّنُ يملك حالتَها** */
  templates?: PrefTemplate[];
  /* 🆕 **الخطّة** (D-633) — افتراضٌ صامتٌ `false` (D-028) */
  plus?: boolean;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [prefs, setPrefs] = useState<ProfilePrefs>(() => sanitizeProfilePrefs(initial));
  /** **ما هو محفوظٌ فعلاً** — به وحده يستيقظ شريطُ الحفظ (D-555) */
  const [base, setBase] = useState<ProfilePrefs>(() => sanitizeProfilePrefs(initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [arrange, setArrange] = useState(false);
  const [arrangeTabs, setArrangeTabs] = useState(false);
  /** 🆕 T892 — ورقةُ ترتيب أقسام تبويب نوع (`null` مغلقة) */
  const [arrangeKind, setArrangeKind] = useState<ProfileKind | null>(null);
  /* 🆕 T892 — فتحُ تخصيص الملفّ يطفئ نقطةَ الترس وبطاقةَ «صفحتك صارت أقساماً» (`ui_state.hints` — كالتطبيق) */
  useEffect(() => {
    if (nudgePending) void updateUiState({ addHints: [PROFILE_NUDGE_DOT_HINT, PROFILE_NUDGE_HINT] }).catch(() => {});
  }, [nudgePending]);

  const dirty = JSON.stringify(prefs) !== JSON.stringify(base);

  /* سجلٌّ واحد تقرؤه هذه الشاشة وصفحةُ البروفايل معاً (D-152) */
  const sectionMeta = profileSectionMeta(t);
  const tabMeta = profileTabMeta(t);
  /* الظاهرُ بترتيبه — **ما تعرضه الورقةُ هو ما يراه الزائرُ حرفاً** */
  const visibleTabs = orderedProfileTabs(prefs).filter((k) => !prefs.hiddenTabs.includes(k));

  function set(next: ProfilePrefs) {
    setPrefs(next);
  }

  /* 🆕 **أرقامُ بطاقة الملفّ — اختيارٌ وترتيبٌ بالضغط** (أحمد ١٩ نوفمبر «ب»: كالتطبيق حرفاً — `PickGrid` في
     `apps/mobile/src/settings/CustomizeScreen.tsx`، D-1630). الضغطُ يضيف في آخر الترتيب أو يُخرج، **ولا شيءَ يُخفي البطاقة**؛
     و`stats`/`statsLink` يُكتبان معه كما يكتبهما التطبيق (`stats` = في الشبكة شيء، `statsLink` = «الإحصائيات» فيها) */
  const statMeta: Record<ProfileStatKey, { icon: IconName; label: string }> = {
    shows: { icon: "tv", label: t.shortShows },
    movies: { icon: "film", label: t.shortMovies },
    anime: { icon: "torii", label: t.discoverTabAnime },
    stats: { icon: "chart", label: t.statsPageTitle },
  };
  const statsPick: ProfileStatKey[] = prefs.stats ? prefs.statsPick : [];
  function tapStat(k: ProfileStatKey) {
    tap(6);
    const next = statsPick.includes(k) ? statsPick.filter((x) => x !== k) : [...statsPick, k];
    set(next.length ? { ...prefs, stats: true, statsPick: next, statsLink: next.includes("stats") } : { ...prefs, stats: false });
  }

  /* **الاستعادةُ صعدت إلى الترويسة** (D-465): كانت زرَّ نصٍّ صغيراً داخل
     بطاقة الأقسام **فتستعيد ترتيبَها وحدَه**، **والآن تستعيد اللوحَ
     كلَّه** — وهو ما يقوله اسمُها في التصميم. */
  useEffect(() => {
    registerReset?.(() => {
      setPrefs(defaultProfilePrefs(plus)); // D-1487 — افتراضيُّ خطّته
    });
  }, [registerReset, plus]);

  function save() {
    /* ⚖️ **القفلُ عند الحفظ لا عند الرسم** (D-633) — الحجّةُ كاملةً في
       `HomeCustomize`: المعاينةُ تُباع، والمنعُ من رؤيتها يُخرج الزائرَ
       بلا معرفةِ ما فاته. */
    /* 🆕 D-1322 — **والبوّابةُ على الحقل المدفوع لا على الحفظ كلِّه** (حكمُ أحمد ٨ أكتوبر): ما هو مجّانيٌّ في
       اللوح يُحفظ لغير المشترك، وتُفتح البوّابةُ حين يمسّ ما يبيعه بلس — والخادمُ يحكم بالدالّة نفسِها. */
    if (!plus && touchesPaidProfilePrefs(base, prefs)) {
      openPlusGate();
      return;
    }
    setError(null);
    start(async () => {
      try {
        await updateProfile({
          nickname,
          avatarUrl,
          favoriteGenres: genres,
          profilePrefs: prefs,
        });
        setBase(prefs);
        toast(t.savedToast, { tone: "success" });
        router.refresh();
      } catch (e) {
        setError(t.errSave + (e as Error).message);
      }
    });
  }

  const posterLabel: Record<Density, string> = {
    compact: t.custPosterS,
    comfortable: t.custPosterM,
    large: t.custPosterL,
  };

  return (
    <div className="space-y-5 lz-custgrid">
      <CustomizePreview
        kind="profile"
        title={t.custPreview}
        name={nickname}
        avatarUrl={avatarUrl}
        username={username}
        bio={bio}
        coverUrl={coverUrl}
        coverPos={coverPos}
        avatarPos={avatarPos}
        counters={counters}
        labels={{
          followers: t.followersLabel,
          following: t.followingLabel,
          visits: t.visitsLabel,
          follow: t.followingUser,
        }}
        showStats={statsPick.length > 0}
        stats={statsPick.map((k) => ({ key: k, ...statMeta[k] }))}
        rows={prefs.order.map((k) => ({ key: k, ...sectionMeta[k] }))}
        density={prefs.density}
        /* 🆕 R262 — على الحاسوب معاينةٌ بجهازين (الحجّةُ في `CustomizePreview`) */
        deviceLabels={{ phone: webWords(locale).custPhone, desk: webWords(locale).custDesk, note: webWords(locale).custOneOrder }}
      />

      {/* 🆕 **قوالبُ التخصيص** (D-822) — **موضعُها هنا كموضعِها في توأمها**
          (`HomeCustomize`): **سطحان بشكلٍ واحد، والمستخدمُ يتعلّم مرّةً.**
          ⚠️ **وقوالبُ هذا السطح وحدَه تُعرض** — **وقالبُ رئيسيّةٍ يُطبَّق
          على الملفّ يغيّر شاشةً لم يفتحها صاحبُها** (D-644). */}
      <PrefTemplatesRow
        locale={locale}
        surface="profile"
        initial={templates}
        current={prefs as unknown as Record<string, unknown>}
        onApply={(p) => setPrefs(sanitizeProfilePrefs(p))}
        plus={plus}
      />

      {/* ===== ١) أعلى البروفايل ===== */}
      <SettingsGroup label={t.custProfileHeader}>
        <div className="p-3.5">
          <p className="mb-3 text-12 text-muted leading-relaxed">{webWords(locale).profStatsHint}</p>
          <div className="grid grid-cols-4 gap-2.5">
            {PROFILE_STATS.map((k) => {
              const n = statsPick.indexOf(k);
              const on = n >= 0;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => tapStat(k)}
                  aria-pressed={on}
                  className={`relative flex min-w-0 flex-col items-center gap-1.5 rounded-card border-[1.5px] px-1 py-3 text-[13px] font-bold transition active:scale-[0.98] ${
                    on ? "border-accent bg-accent/10" : "border-border bg-surface-2 hover:border-accent/50"
                  }`}
                >
                  {on && (
                    <span className="absolute -top-2 -end-2 grid size-5 place-items-center rounded-full bg-accent text-12 font-bold text-[color:var(--on-accent)] tabular-nums">
                      {n + 1}
                    </span>
                  )}
                  <Icon name={statMeta[k].icon} size={20} className={on ? "text-accent" : "text-muted"} />
                  <span className="max-w-full truncate">{statMeta[k].label}</span>
                </button>
              );
            })}
          </div>
        </div>
        {/* 🗑️ ⚖️ **ومفتاحُ المستوى سقط معه** (D-807، حكمُ أحمد: «احذف
            نظام الليفل بالكامل»): **مفتاحٌ يضبط ما لا يُرسم وعدٌ بفعلٍ
            لا يقع** (D-217) — **وهو مصيرُ مفتاح الزيارات في D-584
            حرفاً.** **والحقلُ يُهمَل في `profile_prefs` ولا يُتلف.** */}
        {/* ⚖️ 🆕 **ومفتاحُ الزيارات وجمهورُه سقطا** (D-584، حكمُ أحمد:
            «احذف visit، غير مهمّة») — **العدّادُ لم يعد يُرسم في
            الصفحة، ومفتاحٌ يضبط ما لا يظهر وعدٌ بفعلٍ لا يقع** (D-217،
            وهي حجّةُ تعطيل الجمهور نفسِها وقد بلغت غايتَها). **والحقلان
            باقيان في `profile_prefs`** فلا ينكسر مخزونٌ قديم، **وعودةُ
            الميزة يوماً تعيد الصفوفَ كما كانت.** */}
      </SettingsGroup>

      {/* ===== ٢) 🆕 التبويبات (D-617، حكمُ أحمد: «حدّث هذي — التخصيص
          الحالي لا يناسب شكل البروفايل الحالي، بحيث أقدر أخفي تبويب
          أو أخفي قسم داخل تبويب») — **الشاشةُ صارت بلغة الصفحة**:
          البروفايلُ تبويباتٌ منذ D-438/D-561، والتحكّمُ كان ما زال
          يخاطب صفحةً واحدةً قديمة.

          ⚖️ 🆕 **و«نظرة عامة» دخلت القائمة مطفأةً افتراضاً، و«المفضّلة»
          حلّت محلَّها باباً بلا مفتاح** (D-658، حكمُ أحمد: «هنا يكون فيه
          أوفر فيو وفيفورت — وأوفر فيو يكون مقفل والي يبغاه يفعّله»).
          **والبابُ باقٍ وإن تبدّلت هويّتُه** (حجّةُ D-617) — **والسطرُ
          تحت القائمة يقول أيُّهما هو.** */}
      <SettingsGroup label={`${t.custPageTabsTitle} · ${t.custTabsOf(visibleTabs.length, PROFILE_TABS_MAX)}`}>
        {/* ⚖️ 🆕 **خمسةُ مفاتيحَ صارت ورقةَ ترتيبٍ واحدة** (D-940، طلبُ أحمد:
            «أضِف إمكانيّة تعديل الترتيب للمستخدم») — **الورقةُ نفسُها التي
            ترتّب أقسامَ «نظرة عامة» تحتها** (`SettingsArrangeSheet`: أسهمٌ
            ومقبضٌ وإظهار/إخفاء)، **لا سجلُّ مفاتيحَ وسجلُّ ترتيبٍ لشيءٍ
            واحد** (القاعدة ٣). **والإخفاءُ باقٍ داخلها** كما كان في
            المفاتيح — **ومن أخفى الكلَّ صفحتُه بلا صفٍّ ونصُّها صريح** (D-667). */}
        <SettingsRow
          icon="grip"
          /* D-1323 — «رتّب التبويبات» لا «رتّب الأقسام»: الصفُّ تحته يحمل ذاك الاسم لفعلٍ آخر */
          title={t.custArrangeTabs}
          subtitle={t.custSectionsHint}
          value={t.custShownN(visibleTabs.length)}
          onClick={() => setArrangeTabs(true)}
        />
      </SettingsGroup>

      {/* ===== ٣) داخل «نظرة عامة» — **السجلُّ خرج إلى ورقة** (D-555) ===== */}
      <SettingsGroup label={t.custOverviewTab}>
        <SettingsRow
          icon="grip"
          title={t.custArrange}
          subtitle={t.custSectionsHint}
          value={t.custShownN(prefs.order.length)}
          onClick={() => setArrange(true)}
        />
      </SettingsGroup>

      {/* **إخراجٌ لا خصوصية** — والسطرُ يقولها كي لا يظنّ أن الإخفاء قفل */}
      <p className="px-1 -mt-4 text-12 text-muted leading-relaxed">
        {t.custProfileHint}
        {/* الفراغ مسموحٌ هنا بخلاف الرئيسية — لكنه يُقال بصوتٍ عالٍ */}
        {prefs.order.length === 0 && ` — ${t.custProfileEmpty}`}
      </p>

      {/* ===== 🆕 T892 — أقسامُ كلِّ تبويب نوعٍ ظاهر (تصميمُ أحمد: «تبويبات الصفحة مع أقسام كل تبويب») — الورقةُ نفسُها ===== */}
      {visibleTabs
        .filter((k): k is ProfileKind => k === "series" || k === "movies" || k === "anime")
        .map((k) => (
          <SettingsGroup key={k} label={tabMeta[k].label}>
            <SettingsRow icon="grip" title={t.custArrange} subtitle={t.custSectionsHint} value={t.custShownN(kindSectionsOf(prefs, k).length)} onClick={() => setArrangeKind(k)} />
          </SettingsGroup>
        ))}


      {/* ===== ٤) 🆕 داخل «القوائم» (D-617) — **مفتاحُ D-594 نفسُه من
          بابٍ ثانٍ لا مفتاحٌ ثانٍ**: الرايةُ `savedLists` واحدةٌ، ورقاقةُ
          «متوقّفة» على بطاقة القسم باقيةٌ كما حكم يومَها. */}
      <SettingsGroup label={t.custListsGroup}>
        {/* 🆕 T892 — القوائمُ المنسوخةُ تظهر افتراضاً ويطفئها من شاء (أحمد «١ بشمل ويقدر يطفيها») */}
        <ToggleRow
          icon="copy"
          label={t.custCopiedLists}
          checked={prefs.copiedLists}
          onChange={() => set({ ...prefs, copiedLists: !prefs.copiedLists })}
        />
        <ToggleRow
          icon="bookmark"
          label={t.savedListsSection}
          checked={prefs.savedLists}
          onChange={() => set({ ...prefs, savedLists: !prefs.savedLists })}
        />
      </SettingsGroup>

      {/* ===== ٣) العرض ===== */}
      <SettingsGroup label={t.custDisplay}>
        <div className="flex items-center gap-3 min-h-14 px-4 py-2.5">
          <span className="shrink-0 text-15 font-semibold">{t.custLayout}</span>
          <span className="min-w-0 flex-1">
            <CardCountRow
              value={prefs.cards}
              labels={{
                compact: t.cardsCompact,
                medium: t.cardsMedium,
                full: t.cardsFull,
              }}
              onChange={(cards) => set({ ...prefs, cards })}
            />
          </span>
        </div>
        <div className="flex items-center gap-3 min-h-14 px-4 py-2.5">
          <span className="min-w-0 flex-1 text-15 font-semibold">{t.custPosterSize}</span>
          <PosterSizeRow
            value={prefs.density}
            labels={posterLabel}
            onChange={(density) => set({ ...prefs, density })}
          />
        </div>
      </SettingsGroup>

      <SettingsArrangeSheet
        open={arrangeTabs}
        title={t.custPageTabsTitle}
        hint={t.custPageTabsHint}
        all={HIDEABLE_PROFILE_TABS}
        picked={visibleTabs}
        meta={tabMeta}
        min={PROFILE_TABS_MIN}
        max={PROFILE_TABS_MAX}
        labels={{
          up: t.custMoveUp,
          down: t.custMoveDown,
          hide: t.custHide,
          show: t.custShow,
          drag: t.custReorder,
        }}
        onCancel={() => setArrangeTabs(false)}
        onDone={(picked) => {
          /* **الظاهرُ بترتيبه ثمّ المخفيُّ بترتيبه السابق** — فمن أعاد تبويباً
             وجده حيث تركه؛ **و`hiddenTabs` يُشتقّ لا يُحرَّر** (مخزونٌ واحد) */
          const hidden = orderedProfileTabs(prefs).filter((k) => !picked.includes(k));
          set({
            ...prefs,
            tabOrder: [...picked, ...hidden],
            hiddenTabs: HIDEABLE_PROFILE_TABS.filter((k): k is HideableProfileTab => hidden.includes(k)),
          });
          setArrangeTabs(false);
        }}
        cancelLabel={t.cancelLabel}
        doneLabel={t.doneLabel}
      />

      <SettingsArrangeSheet
        open={arrange}
        title={t.custArrange}
        hint={t.custOrderHint}
        all={PROFILE_SECTIONS}
        picked={prefs.order}
        meta={sectionMeta}
        labels={{
          up: t.custMoveUp,
          down: t.custMoveDown,
          hide: t.custHide,
          show: t.custShow,
          drag: t.custReorder,
        }}
        onCancel={() => setArrange(false)}
        onDone={(order) => {
          set({ ...prefs, order });
          setArrange(false);
        }}
        cancelLabel={t.cancelLabel}
        doneLabel={t.doneLabel}
      />

      {/* 🆕 T892 — أقسامُ تبويب النوع: المفضّلة · آخر المشاهدات · أعلى تصنيفين · أعلى التقييمات · بقية الأعمال */}
      <SettingsArrangeSheet
        open={arrangeKind !== null}
        title={arrangeKind ? tabMeta[arrangeKind].label : ""}
        hint={t.custOrderHint}
        all={KIND_SECTIONS}
        picked={arrangeKind ? kindSectionsOf(prefs, arrangeKind) : []}
        meta={kindSectionMeta(t)}
        labels={{
          up: t.custMoveUp,
          down: t.custMoveDown,
          hide: t.custHide,
          show: t.custShow,
          drag: t.custReorder,
        }}
        onCancel={() => setArrangeKind(null)}
        onDone={(next) => {
          if (arrangeKind) set({ ...prefs, kindSections: { ...prefs.kindSections, [arrangeKind]: next } });
          setArrangeKind(null);
        }}
        cancelLabel={t.cancelLabel}
        doneLabel={t.doneLabel}
      />

      {error && <Alert>{error}</Alert>}

      <SettingsSaveBar
        visible={dirty}
        pending={pending}
        onSave={save}
        saveLabel={t.saveChanges}
        savingLabel={t.saving}
      />
    </div>
  );
}

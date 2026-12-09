"use client";

import { useCallback, useRef, useState } from "react";
import { getDict, type Locale } from "@/core/i18n";
import { HomeCustomize } from "../HomeCustomize";
import { ProfileCustomize } from "../ProfileCustomize";
import { chipClass, pillTrack } from "../ui/controls";
import { SettingsPageLayout } from "./SettingsPageLayout";
import { SettingsGroup, settingsCard } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";
import { type PrefTemplate } from "@/core/prefTemplates";
import { TabsPrefs } from "../TabsPrefs";
import { RailsPrefs } from "../RailsPrefs";
import type { TabPref } from "@/core/tabPrefs";
import type { RailTab } from "@/core/railPrefs";

/**
 * شاشةُ التخصيص — **سطحان لا صفحتان** (D-129)، **وترويستُها تحمل
 * «استعادة»** (D-465، تصميمُ أحمد).
 *
 * **ولماذا صارت مكوّنَ عميلٍ يرسم القالبَ بنفسه**: زرُّ «استعادة» يسكن
 * ترويسةَ الصفحة **وفعلُه في اللوح المفتوح** — **وصفحةُ خادمٍ لا تملك
 * مقبضاً على حالة ابنها.** فاللوحُ يسلّم مقبضَه عند تركيبه، والترويسةُ
 * تستدعيه. **وحين يتبدّل التبويب يُركَّب اللوحُ الآخرُ فيسلّم مقبضَه**،
 * فلا يستعيد زرٌّ لوحاً مغلقاً.
 *
 * ⚠️ **والاستعادةُ لا تكتب في القاعدة**: تُعيد الشاشةَ إلى الافتراضيّ
 * **وتنتظر «حفظ التغييرات»** — **وفعلٌ لا رجعةَ فيه لا يُطلق بضغطةٍ في
 * زاوية.**
 *
 * ================= 🆕 و«استعادة» نزلت من الترويسة (D-555) =================
 *
 * **كانت في الطرف الآخر من العنوان** (D-465) — **بجوار زرِّ الرجوع
 * حيث يقع الإبهامُ وهو يمرّر** — **وهي الفعلُ الوحيدُ في الشاشة الذي
 * يمحو عملَ عشرِ ضغطات.** **وفعلٌ متلفٌ في أعلى الشاشة يُضغط سهواً.**
 * **ومكانُه الآن قاعُ الصفحة في صفٍّ هادئ**، حيث يُقصد قصداً.
 *
 * ⚠️ **ولا يكتب في القاعدة**: يُعيد الشاشةَ إلى الافتراضيّ **وينتظر
 * شريطَ الحفظ** (حجّةُ D-465 قائمةٌ بحرفها).
 *
 * **والمبدِّلُ رقاقتان لا مقسَّم** (تصميمُ أحمد: خانةٌ ممتلئةٌ بالأصفر):
 * **عائلةُ الرقاقة هي شكلُ «المختار ممتلئ» في هذا التطبيق** — والمقسَّمُ
 * خطٌّ سفليٌّ منذ ١٢ أغسطس. **ولا عائلةَ ثالثة** (القاعدة ٦).
 *
 * 🆕 T724 — **وثلاثُ رقائقَ للصفحات: «مكتبتي» و«اكتشف» و«المجتمع»** (أحمد ٣ ديسمبر: «احذف عرض من مكتبتي واكتشف والمجتمع» ثمّ
 * «١أ»): لوحُ «عرض» خرج من أوراق الأدوات، وجاء هنا بمكوّنيه نفسَيهما (`TabsPrefs` · `RailsPrefs`) — يُحفظان عند اللمس كما كانا
 * في الأوراق، فلا «استعادة» لهما في قاع الصفحة (الاستعادةُ تنتظر «حفظ» في اللوحين الآخرين وحدهما).
 */
export function CustomizeScreen({
  locale,
  nickname,
  avatarUrl,
  genres,
  homePrefs,
  profilePrefs,
  username,
  bio,
  coverUrl,
  coverPos,
  avatarPos,
  counters,
  templates = [],
  nudgePending = false,
  plus = false,
  initialTab = "home",
  pages = null,
}: {
  locale: Locale;
  nickname: string;
  avatarUrl: string | null;
  genres: number[];
  homePrefs?: unknown;
  profilePrefs?: unknown;
  username?: string | null;
  bio?: string | null;
  coverUrl?: string | null;
  coverPos?: number;
  avatarPos?: number;
  counters?: { followers: number; following: number; visits: number };
  /* 🆕 **قوالبُ التخصيص** (D-822) — **تُقرأ مرّةً في الخادم وتمرّ للوحين**:
     **العمودُ واحدٌ وفيه السطحان**، **والمكوّنُ يصفّي سطحَه.** */
  templates?: PrefTemplate[];
  /** 🆕 T892 — تنبيهُ الملفّ لم يُطفأ بعد */
  nudgePending?: boolean;
  /* 🆕 **الخطّة تمرّ ولا تُقرأ هنا** (D-633): الشاشةُ حاويةٌ، **والحكمُ
     في `lib/plan.ts` والقفلُ في اللوحين** — ولا شرطَ ثالث. */
  plus?: boolean;
  initialTab?: CustomizeTab;
  /** 🆕 T724 — تبويباتُ الصفحات الثلاث وصفوفُها المخفيّة (كاملةً بمفاتيح `tab:key`) — من كوكيّاتها على الخادم */
  pages?: { library: TabPref[]; discover: TabPref[]; community: TabPref[]; hidden: string[] } | null;
}) {
  const t = getDict(locale);
  /* 🆕 D-1488 — «خصّص ملفك» يفتح على تبويب الملفّ (`?tab=profile`) */
  const [tab, setTab] = useState<CustomizeTab>(initialTab);
  /* 🆕 T724 — المخفيُّ من الصفوف واحدٌ لكلِّ اللوحات (`RailsPrefs shared`): الفعلُ يستبدل القائمةَ كلَّها */
  const [railsHidden, setRailsHidden] = useState<string[]>(pages?.hidden ?? []);
  const reset = useRef<(() => void) | null>(null);

  /* مرجعٌ ثابت — **ولو تبدّل في كلِّ رسمةٍ لأُعيد التسجيلُ بلا نهاية** */
  const registerReset = useCallback((fn: () => void) => {
    reset.current = fn;
  }, []);

  return (
    <SettingsPageLayout title={t.custTitle}>
      <div
        role="tablist"
        aria-label={t.custTitle}
        className={pillTrack}
      >
        {(
          [
            { k: "home" as const, label: t.custTabHome },
            { k: "profile" as const, label: t.custTabProfileShort },
            ...(pages
              ? [
                  { k: "library" as const, label: t.navLibrary },
                  { k: "discover" as const, label: t.navNews },
                  { k: "community" as const, label: t.navPeople },
                ]
              : []),
          ]
        ).map(({ k, label }) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            /* 🆕 T724 — خمسٌ في عرض الهاتف: الكلمةُ تُقصّ بنقاطٍ داخل خانتها ولا تفيض عليها (مراجعةُ الوكيل) */
            className={chipClass(tab === k, "md", "flex-1 basis-0 min-w-0 h-10 px-1.5 overflow-hidden text-ellipsis")}
          >
            {label}
          </button>
        ))}
      </div>

      {(tab === "library" || tab === "discover" || tab === "community") && pages ? (
        <PagePrefs locale={locale} page={tab} pages={pages} rails={{ value: railsHidden, set: setRailsHidden }} />
      ) : tab === "home" ? (
        <HomeCustomize
          locale={locale}
          nickname={nickname}
          avatarUrl={avatarUrl}
          genres={genres}
          initial={homePrefs}
          registerReset={registerReset}
          templates={templates}
          plus={plus}
        />
      ) : (
        <ProfileCustomize
          locale={locale}
          nickname={nickname}
          avatarUrl={avatarUrl}
          genres={genres}
          initial={profilePrefs}
          username={username}
          bio={bio}
          coverUrl={coverUrl}
          coverPos={coverPos}
          avatarPos={avatarPos}
          counters={counters}
          registerReset={registerReset}
          templates={templates}
          nudgePending={nudgePending}
          plus={plus}
        />
      )}

      {tab === "home" || tab === "profile" ? (
        <SettingsGroup>
          <SettingsRow
            icon="repeat"
            title={t.custResetShort}
            subtitle={t.custResetHint}
            onClick={() => reset.current?.()}
          />
        </SettingsGroup>
      ) : null}
    </SettingsPageLayout>
  );
}

type CustomizeTab = "home" | "profile" | "library" | "discover" | "community";

/**
 * 🆕 T724 — **تبويبُ صفحةٍ في «التخصيص»**: ما كان في لوح «عرض» بورقة أدواتها — التبويباتُ ثمّ صفوفُ كلِّ نطاق. المكوّنان نفسُهما
 * (القاعدة ٣)، والأسماءُ أسماءُ الشريط من القاموس نفسِه. «اكتشف» ثلاثةُ نطاقاتٍ (مسلسلات · أفلام · أنمي)، والصفحتان نطاقٌ واحد.
 */
function PagePrefs({
  locale,
  page,
  pages,
  rails,
}: {
  locale: Locale;
  page: "library" | "discover" | "community";
  pages: { library: TabPref[]; discover: TabPref[]; community: TabPref[]; hidden: string[] };
  rails: { value: string[]; set: (next: string[]) => void };
}) {
  const t = getDict(locale);
  const ar = locale !== "en";
  const labels: Record<string, string> =
    page === "community"
      ? { activity: t.communityTabMine, talk: t.communityTabWorks, people: t.communityTabPeople }
      : page === "library"
        ? { shows: t.shortShows, movies: t.shortMovies, anime: t.discoverTabAnime, artists: t.shortArtists, lists: t.listsTitle }
        : { shows: t.discoverTabShows, movies: t.discoverTabMovies, anime: t.discoverTabAnime, lists: t.discoverTabLists };
  const scopes: RailTab[] = page === "discover" ? ["shows", "movies", "anime"] : [page];
  const scopeName = (sc: RailTab) =>
    sc === "library" ? t.listsTitle : sc === "community" ? t.communityTabPeople : labels[sc] ?? sc;
  return (
    <section className={`${settingsCard} py-1`}>
      <TabsPrefs key={`tabs-${page}`} locale={locale} surface={page} prefs={pages[page]} labels={labels} title={t.tabsPrefsGroup} />
      {scopes.map((sc) => (
        <RailsPrefs key={`rails-${sc}`} locale={locale} tab={sc} hidden={rails.value} shared={rails} title={ar ? `صفوف «${scopeName(sc)}»` : `${scopeName(sc)} rows`} />
      ))}
    </section>
  );
}

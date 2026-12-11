import React, { useRef } from "react";
import { Pressable, View } from "react-native";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import type { ToastHostRef } from "../HoldHost";
import { SettingsScreen, Group, OptionRow, OptionList, RowsSkeleton, Pane, SelectField, Tags, SplitCols } from "./ui";
import { useSettings, saveSetting, patchSettings } from "./api";
import { ALL_LANGS, BROWSE_COUNTRIES, BROWSE_GENRES, browseCountryName, browseGenreName, langName, type BrowseGenre } from "@/core/browse";
import { WATCH_REGIONS, regionName, regionFlag } from "@/core/region";
import { DEFAULT_TITLE_MODE, TITLE_MODES, TITLE_SAMPLES, resolveMediaTitle, sampleNames, type TitleMode } from "@/core/titleMode";
import type { ContentPrefs } from "@/core/contentPrefs";
import type { ContentPrefsBody, RegionBody, TitleModeBody } from "../contracts";

/**
 * ====== المحتوى — التفضيلاتُ الأربع · أسماءُ الأعمال · بلدُ المشاهدة (Phase 11-I · I2) ======
 *
 * ترجمةُ `content/page.tsx`: مجموعتا الذوق واللغات (`ContentPrefsSection`)، ثمّ أسماءُ الأعمال مع معاينتها (`TitleModeSection`)
 * وبلدُ المشاهدة (`RegionSwitch`)، ثمّ زرُّ إعادة الضبط الأحمر.
 *
 * 🆕 T711 (أحمد ٢ ديسمبر: «ما ابغا زحمة وتشوّه بصري، يختار من قائمة منسدلة ويظهر تحتها مربّع الي اختاره») — **لا لوحَ يُطوى ولا
 * شبكةَ رقائق**: الأنواعُ (١٥) واللغاتُ (٣٠) والبلدان (١٥) حقولٌ منسدلة (`SelectField`) والمختارُ مربّعاتٌ تحتها بـ× (`Tags`)،
 * والمفضّلةُ من اللغات قائمةٌ مرقّمةٌ بسهمين لأنّ ترتيبَها معنى. **وأسماءُ الأعمال أربعةُ خياراتٍ ظاهرة** مع معاينتها دائماً
 * (القاعدة: ما زاد على أربعة ينسدل). وما في القائمة الأخرى باهتٌ مقفلٌ وكلمتُه في آخر السطر («في «أقلّ»») — لا نوعَ في القائمتين.
 *
 * 🆕 T928 (أحمد ١١ ديسمبر: «صفحة التفضيلات رتّبها بشكلٍ أجمل — بالبداية اعرض أكثر من باللون الأخضر، وتحت اعرض أقل من، وحطّ فيهم
 * الأنواع والبلد واللغة» — «س٥٤ أ»): قسمان لا أربعُ مجموعات — «اعرض أكثر من» برأسٍ أخضر (لونُ النجاح الواحد) و«اعرض أقل من» برأسٍ
 * محايد (الأحمرُ لونُ الخطأ — مراجعةُ التصميم)، وفي كلٍّ منهما الأنواعُ والبلدُ (جديد، الهجرة ٣٢٨) واللغة. الحقولُ نفسُها (`SelectField`
 * والمربّعاتُ تحته) — تغيّر الترتيبُ لا العائلة. واللغةُ في «أقل» تُخفى تماماً لا تُخفَّض («س٥٧ ب») فسطرُها يقول ذلك.
 *
 * الكتابةُ لحظةَ الضغطة لا مؤجَّلة: الويبُ يؤجّلها ٩٠٠م لأنّ كلَّ ضغطةٍ هناك `router.refresh()` كامل؛ هنا الردُّ يرقّع
 * الحمولةَ وحدَها فلا داعيَ للانتظار — **والتعارضُ يحسمه الخادمُ** (`sanitizeContentPrefs`: المفضَّلُ يغلب) ويعود ما حُفظ فعلاً.
 */
const idOf = (g: BrowseGenre) => (g.movie[0] ?? g.tv[0])!;

export function ContentScreen() {
  const { t, tokens, locale } = useApp();
  const loc = locale === "en" ? "en" : "ar";
  const q = useSettings();
  const s = q.data;
  const toast = useRef<ToastHostRef>(null);
  const fail = () => toast.current?.say(t.errSaveShort);

  const nameOf = (id: number) => {
    const g = BROWSE_GENRES.find((x) => idOf(x) === id) ?? BROWSE_GENRES.find((x) => x.movie.includes(id) || x.tv.includes(id));
    return g ? browseGenreName(g, loc) : String(id);
  };
  const titleLabel: Record<TitleMode, string> = { loopz: t.titleModeLoopz, localized: t.titleModeLocalized, original: t.titleModeOriginal, translit: t.titleModeTranslit };

  async function savePrefs(patch: Partial<ContentPrefs>) {
    if (!s) return;
    const out = await saveSetting<ContentPrefs>("/api/v1/me/settings/content-prefs", patch satisfies ContentPrefsBody, (x) => ({ ...x, content: { ...x.content, prefs: { ...x.content.prefs, ...patch } } }), (saved) =>
      /* ما حُفظ فعلاً (بعد حسم التعارض في الخادم) يحلّ محلَّ الترقيع التفاؤليّ */
      patchSettings((x) => ({ ...x, content: { ...x.content, prefs: saved } })),
    );
    if (!out) fail();
  }

  function setNums(list: "genres" | "unwantedGenres", ids: number[]) {
    const other = list === "genres" ? "unwantedGenres" : "genres";
    void savePrefs({ [list]: ids, [other]: s!.content.prefs[other].filter((x) => !ids.includes(x)) } as Partial<ContentPrefs>);
  }
  function setLangs(list: "languages" | "excludedLanguages", codes: string[]) {
    const other = list === "languages" ? "excludedLanguages" : "languages";
    void savePrefs({ [list]: codes, [other]: s!.content.prefs[other].filter((x) => !codes.includes(x)) } as Partial<ContentPrefs>);
  }
  /* T928 — والبلدُ كاللغة: ما دخل قائمةً خرج من الأخرى (والخادمُ يحسم أيضاً) */
  function setCountries(list: "countries" | "excludedCountries", codes: string[]) {
    const other = list === "countries" ? "excludedCountries" : "countries";
    void savePrefs({ [list]: codes, [other]: (s!.content.prefs[other] ?? []).filter((x) => !codes.includes(x)) } as Partial<ContentPrefs>);
  }
  async function pickTitleMode(mode: TitleMode) {
    if (!s || mode === s.content.title_mode) return;
    const out = await saveSetting<{ mode: string }>("/api/v1/me/settings/title-mode", { mode } satisfies TitleModeBody, (x) => ({ ...x, content: { ...x.content, title_mode: mode } }));
    if (!out) fail();
  }
  async function pickRegion(code: string) {
    if (!s || code === s.content.region) return;
    const out = await saveSetting<{ region: string }>("/api/v1/me/settings/region", { region: code } satisfies RegionBody, (x) => ({ ...x, content: { ...x.content, region: code } }));
    if (!out) fail();
  }
  async function resetAll() {
    haptic.pick();
    const empty: ContentPrefs = { genres: [], unwantedGenres: [], languages: [], excludedLanguages: [], countries: [], excludedCountries: [] };
    const out = await saveSetting<ContentPrefs>("/api/v1/me/settings/content-prefs", empty satisfies ContentPrefsBody, (x) => ({ ...x, content: { ...x.content, prefs: empty } }));
    if (!out) return fail();
    haptic.success();
    toast.current?.say(t.cpResetDone, undefined, undefined, "success");
  }

  /* خياراتُ المنسدلة: الكلُّ بترتيبه، وما في القائمة الأخرى باهتٌ مقفلٌ وكلمتُه في آخر السطر */
  const genreOptions = (other: number[], otherWord: string) =>
    BROWSE_GENRES.map((g) => ({ key: String(idOf(g)), label: browseGenreName(g, loc), disabled: other.includes(idOf(g)), trail: other.includes(idOf(g)) ? otherWord : undefined }));
  const langOptions = (other: string[], otherWord: string) =>
    ALL_LANGS.map((l) => ({ key: l.code, label: langName(l.code, loc), disabled: other.includes(l.code), trail: other.includes(l.code) ? otherWord : undefined }));
  const countryLabel = (code: string) => {
    const c = BROWSE_COUNTRIES.find((x) => x.code === code);
    return `${regionFlag(code)}  ${c ? browseCountryName(c, loc) : code}`;
  };
  const countryOptions = (other: string[], otherWord: string) =>
    BROWSE_COUNTRIES.map((c) => ({ key: c.code, label: countryLabel(c.code), disabled: other.includes(c.code), trail: other.includes(c.code) ? otherWord : undefined }));

  if (!s) {
    return (
      <SettingsScreen wide title={t.setContent} toast={toast}>
        <RowsSkeleton rows={2} />
        <RowsSkeleton rows={2} />
      </SettingsScreen>
    );
  }
  const p = s.content.prefs;
  return (
    <SettingsScreen wide title={t.setContent} toast={toast}>
      {/* T753 — أفقياً في لوح الآيباد: الذوقُ واللغاتُ في البداية، وأسماءُ الأعمال والمنطقةُ في النهاية (الصورةُ المعتمدة r15-set-content) */}
      <SplitCols
        start={
      <>
      {/* T928 — «اعرض أكثر من» أوّلاً بالأخضر، و«اعرض أقل من» تحته؛ في كلٍّ منهما الأنواعُ والبلدُ واللغة */}
      <PrefSection tone="more" title={t.cpShowMore} hint={t.cpMoreHint}>
        <Pane title={t.cpGenresRow}>
          <SelectField label={t.cpShowMore} placeholder={t.cpPickGenre} multi max={20} options={genreOptions(p.unwantedGenres, t.cpInShowLess)} value={p.genres.map(String)} onChange={(next) => setNums("genres", next.map(Number))} />
          <Tags items={p.genres.map((id) => ({ key: String(id), label: nameOf(id) }))} onRemove={(k) => setNums("genres", p.genres.filter((x) => x !== Number(k)))} removeLabel={t.cpRemoveAria} />
        </Pane>
        <Pane title={t.cpCountryRow}>
          <SelectField label={t.cpCountryRow} placeholder={t.cpPickCountry} multi max={12} options={countryOptions(p.excludedCountries ?? [], t.cpInShowLess)} value={p.countries ?? []} onChange={(next) => setCountries("countries", next)} />
          <Tags items={(p.countries ?? []).map((c) => ({ key: c, label: countryLabel(c) }))} onRemove={(k) => setCountries("countries", (p.countries ?? []).filter((x) => x !== k))} removeLabel={t.cpRemoveAria} />
        </Pane>
        <Pane title={t.cpLangRow}>
          <SelectField label={t.cpPreferred} placeholder={t.cpAddLang} multi max={12} options={langOptions(p.excludedLanguages, t.cpInExcluded)} value={p.languages} onChange={(next) => setLangs("languages", next)} />
          <Ordered items={p.languages} label={(c) => langName(c, loc)} onChange={(next) => setLangs("languages", next)} />
        </Pane>
      </PrefSection>

      <PrefSection tone="less" title={t.cpShowLess} hint={t.cpLessHint}>
        <Pane title={t.cpGenresRow}>
          <SelectField label={t.cpShowLess} placeholder={t.cpPickGenre} multi max={20} options={genreOptions(p.genres, t.cpInShowMore)} value={p.unwantedGenres.map(String)} onChange={(next) => setNums("unwantedGenres", next.map(Number))} />
          <Tags items={p.unwantedGenres.map((id) => ({ key: String(id), label: nameOf(id) }))} onRemove={(k) => setNums("unwantedGenres", p.unwantedGenres.filter((x) => x !== Number(k)))} removeLabel={t.cpRemoveAria} />
        </Pane>
        <Pane title={t.cpCountryRow}>
          <SelectField label={t.cpCountryRow} placeholder={t.cpPickCountry} multi max={12} options={countryOptions(p.countries ?? [], t.cpInShowMore)} value={p.excludedCountries ?? []} onChange={(next) => setCountries("excludedCountries", next)} />
          <Tags items={(p.excludedCountries ?? []).map((c) => ({ key: c, label: countryLabel(c) }))} onRemove={(k) => setCountries("excludedCountries", (p.excludedCountries ?? []).filter((x) => x !== k))} removeLabel={t.cpRemoveAria} />
        </Pane>
        <Pane title={t.cpLangRow} hint={t.cpLangHiddenHint}>
          <SelectField label={t.cpExcluded} placeholder={t.cpAddLang} multi max={12} options={langOptions(p.languages, t.cpInPreferred)} value={p.excludedLanguages} onChange={(next) => setLangs("excludedLanguages", next)} />
          <Tags items={p.excludedLanguages.map((c) => ({ key: c, label: langName(c, loc) }))} onRemove={(k) => setLangs("excludedLanguages", p.excludedLanguages.filter((x) => x !== k))} removeLabel={t.cpRemoveAria} />
        </Pane>
      </PrefSection>

      </>
        }
        end={
      <>
      <Group label={t.titleNamesTitle}>
        <View style={{ padding: 10, gap: 10 }}>
          <OptionList>
            {TITLE_MODES.map((m) => (
              <OptionRow key={m} selected={m === s.content.title_mode} title={titleLabel[m]} subtitle={m === DEFAULT_TITLE_MODE ? t.titleModeRecommended : undefined} onSelect={() => void pickTitleMode(m)} />
            ))}
          </OptionList>
          {/* المعاينةُ كما في الويب: الأمثلةُ الثلاثة (`TITLE_SAMPLES`) تُحلّ بالوضع المختار؛ و«Loopz» يسبقها سطرُه الشارح (D-1266) */}
          <View style={{ borderRadius: radius.md, backgroundColor: tokens.surface2, padding: 12, gap: 8 }}>
            <Text size={12} muted>{t.cpPreview}</Text>
            {s.content.title_mode === "loopz" ? <Text size={12} muted>{t.titleModeLoopzNote}</Text> : null}
            {TITLE_SAMPLES.map((sample) => {
              const r = resolveMediaTitle(sampleNames(sample, locale === "en" ? "en" : "ar"), s.content.title_mode);
              return (
                <View key={sample.original}>
                  <Text size={14} weight="600">{r.primary}</Text>
                  {r.secondary ? <Text size={12} muted style={{ marginTop: 2 }}>{r.secondary}</Text> : null}
                </View>
              );
            })}
          </View>
        </View>
      </Group>

      <Group label={t.regionSection}>
        <Pane>
          <SelectField
            label={t.regionSection}
            placeholder={t.regionSection}
            options={WATCH_REGIONS.map((r) => ({ key: r.code, label: `${regionFlag(r.code)}  ${regionName(r.code, loc)}` }))}
            value={[s.content.region]}
            onPick={(k) => void pickRegion(k)}
          />
        </Pane>
      </Group>
      </>
        }
      />

      {/* إعادةُ الضبط — نصٌّ أحمرُ بلا بطاقة كما في `ContentPrefsReset` */}
      <Pressable onPress={() => void resetAll()} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 56, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}>
        <Text size={14} weight="600" color={tokens.error}>{t.cpResetAll}</Text>
      </Pressable>
    </SettingsScreen>
  );
}

/**
 * المفضّلةُ من اللغات بترتيبها (الأولى أوّلُ ما يُعرض): رقمٌ · الاسمُ · سهما رفعٍ وخفض · × يحذف. كانت داخلَ المنتقي القديم،
 * وبقيت كما هي تحت الحقل المنسدل — الترتيبُ معنىً لا تحمله المربّعات.
 */
function Ordered({ items, label, onChange }: { items: string[]; label: (k: string) => string; onChange: (next: string[]) => void }) {
  const { t, tokens } = useApp();
  if (!items.length) return null;
  function move(key: string, delta: -1 | 1) {
    const from = items.indexOf(key);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= items.length) return;
    haptic.pick();
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  }
  return (
    <View style={{ borderRadius: radius.control, borderWidth: 1, borderColor: tokens.divider }}>
      {items.map((k, i) => (
        <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingStart: 12, paddingEnd: 4, minHeight: 44, borderTopWidth: i ? 1 : 0, borderTopColor: tokens.divider }}>
          <Text size={12} weight="700" muted>{i + 1}</Text>
          <Text size={14} weight="600" numberOfLines={1} style={{ flex: 1 }}>{label(k)}</Text>
          <Pressable onPress={() => move(k, -1)} disabled={i === 0} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t.cpLangUp} — ${label(k)}`} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: i === 0 ? 0.3 : 1 }}>
            <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron-down" size={16} color={tokens.muted} /></View>
          </Pressable>
          <Pressable onPress={() => move(k, 1)} disabled={i === items.length - 1} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t.cpLangDown} — ${label(k)}`} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: i === items.length - 1 ? 0.3 : 1 }}>
            <Icon name="chevron-down" size={16} color={tokens.muted} />
          </Pressable>
          <Pressable onPress={() => { haptic.pick(); onChange(items.filter((x) => x !== k)); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.cpRemoveAria(label(k))} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={14} color={tokens.muted} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/**
 * 🆕 T928 — قسمُ «أكثر» أو «أقل»: بطاقةُ المجموعة نفسُها (`Group`) برأسٍ داخلها — الأخضرُ لونُ النجاح الواحد للأكثر، والمحايدُ للأقلّ.
 * لا عائلةَ ثالثة: الحدُّ والسطحُ ونصفُ القطر من `Group`، والفرقُ لونُ الرأس وحدَه.
 */
function PrefSection({ tone, title, hint, children }: { tone: "more" | "less"; title: string; hint: string; children: React.ReactNode }) {
  const { tokens } = useApp();
  const more = tone === "more";
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden", borderWidth: 1, borderColor: more ? tokens.success + "59" : tokens.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: more ? tokens.success + "1F" : tokens.surface2 }}>
        <Icon name={more ? "plus" : "minus"} size={16} color={more ? tokens.success : tokens.muted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={15} weight="800" color={more ? tokens.success : tokens.fg}>{title}</Text>
          <Text size={12} muted>{hint}</Text>
        </View>
      </View>
      {rows.map((r, i) => (
        <View key={i} style={{ borderTopWidth: 1, borderTopColor: tokens.divider }}>{r}</View>
      ))}
    </View>
  );
}

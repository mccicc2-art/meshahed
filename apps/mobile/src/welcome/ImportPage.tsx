import React, { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { num } from "@/core/i18n";
import { autoRecords, readAuto, runHeaders, type AutoOptions, type AutoTable, type KnownSource } from "@/core/importAuto";
import type { ImportRunSource } from "@/core/importer";
import type { RawRecord } from "@/core/importParse";
import { ApiError } from "../api";
import { haptic } from "../haptics";
import { Icon } from "../icons";
import { ImportAutoReview } from "../settings/ImportAutoReview";
import { importRecords } from "../settings/importPipeline";
import { pickExportFiles, readExportFiles, SOURCES, type PickedBuf } from "../settings/importSources";
import { importFromTrakt } from "../settings/trakt";
import { TraktPendingSheet, type TraktPending } from "../settings/TraktPendingSheet";
import { SerializdSheet } from "../settings/serializd/SerializdSheet";
import { serializdRecords, type SerializdDump } from "@/core/serializd";
import { Group } from "../settings/ui";
import { messageOf } from "../settings/api";
import { useApp } from "../state";
import { isLightTheme } from "@/core/themes";
import { radius, space } from "../theme";
import { Button, Text } from "../ui";

/**
 * ====== 🆕 T735 — «استورد سجلّك»: الصفحةُ الثانية من الترحيب (أحمد ٣ ديسمبر «٤أ») ======
 *
 * من عنده سجلٌّ في تطبيقٍ آخر ينقله قبل أن يختار، فيجد أعمالَه محدّدةً في «اختر أعمالك» بدل أن يبحث عنها واحداً واحداً.
 * ⚖️ **المسارُ مسارُ شاشة الاستيراد بحرفه** — القرّاءُ والمنتقي (`importSources.ts`) والمطابقةُ والكتابةُ (`importPipeline.ts`)
 * وTrakt (`trakt.ts`) ومراجعةُ الملفّ المجهول (`ImportAutoReview`) ونجومُ تعليقات Trakt (`TraktPendingSheet`). هنا الصفوفُ وحالُها فقط.
 * ⚖️ **الحالُ في الشاشة الأمّ** (`useWelcomeImport`): الاستيرادُ يكمل إن انتقل إلى الصفحة التالية، وحين ينتهي تُقرأ المكتبةُ ثانيةً.
 * ⚖️ واحدٌ في كلِّ مرّة: سجلٌّ يُكتب نصفُه ثمّ يبدأ آخر يخلط الشريطَ وحصيلتَه.
 */
/* 🆕 T882 — `serializd` (دخولٌ كـTrakt) و`bingers` (ملفّ) — خالد ٩ ديسمبر «ج» */
export type ImportRowId = "trakt" | "serializd" | "letterboxd" | "imdb" | "tvtime" | "bingers" | "simkl" | "mal" | "other";
type RowState = { phase: "idle" } | { phase: "busy"; pct: number | null } | { phase: "done"; works: number } | { phase: "error"; msg: string };

/* 🆕 T882 — الترتيبُ «ج» (خالد ٩ ديسمبر): الدخولان أوّلاً (Trakt ثمّ Serializd)، وBingers بعد TV Time — جمهورُهما متقارب.
   لونُ Serializd من شعار موقعهم (أخضرُ مائلٌ للزرقة)، وBingers بلا لون: لا نعرف لونَ علامته يقيناً */
const ROWS: { id: ImportRowId; name: string; color?: string }[] = [
  { id: "trakt", name: "Trakt", color: "#ED1C24" },
  { id: "serializd", name: "Serializd", color: "#2FB5A0" },
  { id: "letterboxd", name: "Letterboxd" },
  { id: "imdb", name: "IMDb", color: "#F5C518" },
  { id: "tvtime", name: "TV Time", color: "#FFD000" },
  { id: "bingers", name: "Bingers" },
  { id: "simkl", name: "Simkl" },
  { id: "mal", name: "MyAnimeList", color: "#6B8DE3" },
];

/** اسمُ المصدر في سطر «حدّدنا … من سجلّ X» وشارةِ الملصق — الملفُّ المجهولُ بلا اسم */
const SOURCE_NAME: Partial<Record<ImportRunSource, string>> = {
  trakt: "Trakt",
  letterboxd: "Letterboxd",
  imdb: "IMDb",
  tvtime: "TV Time",
  simkl: "Simkl",
  mal: "MyAnimeList",
  bingers: "Bingers",
  serializd: "Serializd",
};

export function useWelcomeImport() {
  const { t } = useApp();
  const dict = t as unknown as Record<string, unknown>;
  const [rows, setRows] = useState<Partial<Record<ImportRowId, RowState>>>({});
  const [review, setReview] = useState<{ row: ImportRowId; tables: AutoTable[]; skipped: string[]; bufs: PickedBuf[] } | null>(null);
  const [pending, setPending] = useState<TraktPending[]>([]);
  /** ما نُقل في هذه الجلسة: عددُ الأعمال لكلِّ مصدر — منه زرُّ «التالي · ١٢٤ عملاً» وسطرُ صفحة الاختيار */
  const [got, setGot] = useState<Record<string, number>>({});
  /** يزيد بعد كلِّ استيرادٍ تمّ — صفحةُ الاختيار تعيد قراءةَ المكتبة به */
  const [tick, setTick] = useState(0);
  const busyRow = useRef<ImportRowId | null>(null);
  /** 🆕 T882 — صفحةُ دخول Serializd (نفسُ صفحة الإعدادات `SerializdSheet`) */
  const [sdOpen, setSdOpen] = useState(false);
  const stop = useRef(false);
  /* 🆕 T922 (أحمد ١١ ديسمبر «نفذ») — **إنهاءُ الترحيب لا يوقف الاستيراد**: كان يتوقّف حين يخرج العضوُ من الترحيب فيُختم «أُلغي» وقد
     بقي نصفُه — وإنهاءُ الترحيب ليس طلبَ إيقاف، والعضوُ لا يرى الشريطَ بعده ليعرف. الحلقةُ تكمل حتى آخرها (`upsert` كلُّها)، والختامُ
     يُبطل المكتبةَ والرئيسيّة فيراها كاملةً. الإيقافُ بيده يبقى حيث يظهر الشريط */

  const set = (id: ImportRowId, s: RowState) => setRows((p) => ({ ...p, [id]: s }));
  const failMsg = (e: unknown, parsed: boolean) => (e instanceof ApiError ? messageOf(e, dict, t.apiInternal) : parsed ? t.apiInternal : t.importNothing);

  const finishRow = useCallback((id: ImportRowId, source: ImportRunSource, works: number) => {
    set(id, { phase: "done", works });
    setGot((p) => ({ ...p, [source]: (p[source] ?? 0) + works }));
    setTick((n) => n + 1);
    haptic.success();
  }, []);

  /** المطابقةُ ثمّ الكتابة — الشريطُ نصفان: المطابقةُ ٠–٥٠ والكتابةُ ٥٠–١٠٠، فلا يعود إلى الصفر في منتصفه */
  const importParsed = useCallback(
    async (id: ImportRowId, records: RawRecord[], source: ImportRunSource, headers?: string[]) => {
      if (!records.length) return set(id, { phase: "error", msg: t.importNothing });
      let half = 0;
      const done = await importRecords(
        records,
        { stopped: () => stop.current, phase: (p) => void (half = p === "writing" ? 50 : 0), pct: (n) => set(id, { phase: "busy", pct: half + Math.round(n / 2) }) },
        /* «ما في Loopz يبقى» كما في شاشة الاستيراد، والمصدرُ لسطر «استيراداتك» */
        { keep: true, favoritesName: t.favListName, source, headers },
      );
      if (!done) return set(id, { phase: "idle" });
      finishRow(id, source, done.shows + done.movies);
    },
    [t, finishRow],
  );

  const guarded = useCallback(
    async (id: ImportRowId, fn: () => Promise<void>) => {
      busyRow.current = id;
      set(id, { phase: "busy", pct: null });
      try {
        await fn();
      } catch (e) {
        set(id, { phase: "error", msg: failMsg(e, true) });
      } finally {
        busyRow.current = null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );

  const run = useCallback(
    async (id: ImportRowId) => {
      if (busyRow.current) return;
      haptic.pick();
      stop.current = false;
      /* 🆕 T882 — Serializd: صفحةُ دخولهم تقرأ المكتبةَ وتُغلق، ثمّ المسارُ نفسُه (`onSerializd`) */
      if (id === "serializd") return void setSdOpen(true);
      if (id === "trakt") {
        busyRow.current = id;
        set(id, { phase: "busy", pct: null });
        try {
          const r = await importFromTrakt();
          if (r.kind === "done") {
            finishRow(id, "trakt", r.shows + r.movies);
            /* تعليقاتُه بلا تقييم ⇐ ورقةُ النجوم نفسُها (T516) */
            if (r.pending.length) setPending(r.pending);
          } else set(id, r.kind === "cancel" ? { phase: "idle" } : { phase: "error", msg: r.why === "grant" ? t.apiTraktGrant : t.importTraktFailed });
        } finally {
          busyRow.current = null;
        }
        return;
      }
      let files: { name: string; uri: string }[] | null;
      try {
        files = await pickExportFiles();
      } catch {
        return set(id, { phase: "error", msg: t.apiInternal });
      }
      if (!files) return;
      if (!files.length) return set(id, { phase: "error", msg: t.importNothing });
      busyRow.current = id;
      set(id, { phase: "busy", pct: null });
      let parsed = false;
      try {
        const bufs = await readExportFiles(files);
        /* صفُّ تطبيقٍ بعينه يُقرأ ملفُّه بقارئه أوّلاً؛ وإن لم يُفهم فبالكاشف كما في «ارفع ملفك من أي تطبيق» */
        if (id !== "other") {
          const records = (await SOURCES[id].parse(bufs)).records;
          if (records.length) {
            parsed = true;
            return void (await importParsed(id, records, id));
          }
        }
        const read = await readAuto(bufs);
        if (read.kind === "tables") {
          set(id, { phase: "idle" });
          return void setReview({ row: id, tables: read.tables, skipped: read.skipped, bufs });
        }
        if (read.kind === "none") return set(id, { phase: "error", msg: t.importNothing });
        const records = (await SOURCES[read.source].parse(bufs)).records;
        parsed = true;
        await importParsed(id, records, read.source);
      } catch (e) {
        set(id, { phase: "error", msg: failMsg(e, parsed) });
      } finally {
        busyRow.current = null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, importParsed, finishRow],
  );

  const reviewed = useCallback(
    (tables: AutoTable[], opts: AutoOptions) => {
      const row = review?.row ?? "other";
      setReview(null);
      void guarded(row, () => importParsed(row, autoRecords(tables, opts), "auto", runHeaders(tables)));
    },
    [review, guarded, importParsed],
  );
  const readAs = useCallback(
    (source: KnownSource) => {
      const row = review?.row ?? "other";
      const bufs = review?.bufs ?? [];
      setReview(null);
      void guarded(row, async () => importParsed(row, (await SOURCES[source].parse(bufs)).records, source));
    },
    [review, guarded, importParsed],
  );

  /* 🆕 T882 — مكتبةُ Serializd قُرئت ⇐ الصفُّ يدور بالشريط نفسِه حتى «تمّ» */
  const onSerializd = useCallback(
    (d: SerializdDump) => {
      setSdOpen(false);
      void guarded("serializd", () => importParsed("serializd", serializdRecords(d).records, "serializd"));
    },
    [guarded, importParsed],
  );
  const onSerializdFail = useCallback(() => {
    setSdOpen(false);
    set("serializd", { phase: "error", msg: t.importSdFailed });
  }, [t]);

  const sources = Object.keys(got).filter((k) => got[k] > 0);
  const total = sources.reduce((n, k) => n + got[k], 0);
  /** اسمُ المصدر حين يكون واحداً معروفاً — مصدران أو ملفٌّ مجهول ⇐ سطرٌ بلا اسم */
  const soleName = sources.length === 1 ? (SOURCE_NAME[sources[0] as ImportRunSource] ?? null) : null;
  const busy = Object.values(rows).some((r) => r?.phase === "busy");
  return { rows, run, review, setReview, reviewed, readAs, pending, setPending, total, soleName, tick, busy, sdOpen, setSdOpen, onSerializd, onSerializdFail };
}

export type WelcomeImport = ReturnType<typeof useWelcomeImport>;

export function ImportPage({ imp }: { imp: WelcomeImport }) {
  const { t, tokens, locale } = useApp();
  const sub: Record<ImportRowId, string> = {
    trakt: t.ob3SubTrakt,
    serializd: t.ob3SubSerializd,
    letterboxd: t.ob3SubLetterboxd,
    imdb: t.ob3SubImdb,
    tvtime: t.ob3SubTvTime,
    simkl: t.ob3SubSimkl,
    bingers: t.ob3SubBingers,
    mal: t.ob3SubMal,
    other: t.ob3SubOther,
  };
  const row = (id: ImportRowId, mark: React.ReactNode, title: string, ltr: boolean) => {
    const s = imp.rows[id] ?? { phase: "idle" };
    const line =
      s.phase === "busy"
        ? s.pct == null
          ? id === "trakt"
            ? t.importTraktWorking
            : t.importReading
          : t.ob3Working(num(s.pct, locale))
        : s.phase === "done"
          ? t.ob3Imported(s.works)
          : s.phase === "error"
            ? s.msg
            : sub[id];
    return (
      <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 14, paddingVertical: space.md }}>
        {mark}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={15} weight="700" numberOfLines={1} style={ltr ? { writingDirection: "ltr" } : undefined}>{title}</Text>
          <Text size={12} muted={s.phase !== "error"} color={s.phase === "error" ? tokens.error : undefined} style={{ marginTop: 2, lineHeight: 18 }}>{line}</Text>
        </View>
        {s.phase === "done" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon name="check-line" size={16} color={tokens.success} />
            <Text size={12} weight="700" color={tokens.success}>{t.ob3Done}</Text>
          </View>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            label={id === "trakt" || id === "serializd" ? t.ob2Link : t.ob3Upload}
            busy={s.phase === "busy"}
            disabled={imp.busy && s.phase !== "busy"}
            onPress={() => void imp.run(id)}
            style={{ minWidth: 64 }}
          />
        )}
      </View>
    );
  };
  return (
    <View style={{ gap: space.md }}>
      <Group>{ROWS.map((r) => row(r.id, <NameMark name={r.name} color={r.color} />, r.name, true))}</Group>
      <Group>
        {row(
          "other",
          <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            <Icon name="download" size={18} color={tokens.success} />
          </View>,
          t.ob3OtherTitle,
          false,
        )}
      </Group>

      {imp.review ? (
        <ImportAutoReview tables={imp.review.tables} skipped={imp.review.skipped} onCancel={() => imp.setReview(null)} onImport={imp.reviewed} onPickSource={imp.readAs} />
      ) : null}
      {imp.pending.length ? <TraktPendingSheet items={imp.pending} onClose={() => imp.setPending([])} /> : null}
      {/* 🆕 T882 — صفحةُ دخول Serializd كاملةَ الشاشة، كما في الإعدادات */}
      <SerializdSheet visible={imp.sdOpen} onClose={() => imp.setSdOpen(false)} onDump={imp.onSerializd} onFail={imp.onSerializdFail} />
    </View>
  );
}

/** اسمُ خدمةٍ في إطار `PlatformMark` (السطحُ والحدُّ والزاوية) — كتابةٌ لا شعار (لا شعارَ بلا إذن) */
function NameMark({ name, color }: { name: string; color?: string }) {
  const { tokens, themeId } = useApp();
  /* الأصفرُ لا يُقرأ على السطح الفاتح (`daylight`) — هناك بلون النصّ */
  const ink = color && !isLightTheme(themeId) ? color : undefined;
  const short = name === "MyAnimeList" ? "MAL" : name === "Letterboxd" ? "Letter\nboxd" : name === "TV Time" ? "TV\nTime" : name === "Serializd" ? "Seria\nlizd" : name;
  return (
    <View style={{ width: 44, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 }}>
      <Text size={short.includes("\n") ? 9.5 : name === "Bingers" ? 10 : name === "Simkl" || name === "Trakt" ? 11 : 12} weight="800" color={ink} numberOfLines={2} style={{ textAlign: "center", writingDirection: "ltr", lineHeight: short.includes("\n") ? 11 : undefined }}>
        {short}
      </Text>
    </View>
  );
}

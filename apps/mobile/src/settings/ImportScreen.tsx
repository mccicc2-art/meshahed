import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { File, Paths } from "expo-file-system";
import { useApp } from "../state";
import { Text, Button } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { Sheet } from "../library/Sheet";
import { api, downloadTo, ApiError } from "../api";
import type { ToastHostRef } from "../HoldHost";
import { SettingsScreen, Group, Row, SplitCols, useSplitCols, PageSectionTitle } from "./ui";
import { messageOf } from "./api";
import { num } from "@/core/i18n";
import type { RawRecord } from "@/core/importParse";
import { autoRecords, readAuto, runHeaders, type AutoOptions, type AutoTable, type KnownSource } from "@/core/importAuto";
import { importRunCounts, importRunTitle, importRunWhen, type ImportRun, type ImportRunSource } from "@/core/importer";
import { ImportAutoReview } from "./ImportAutoReview";
import { ImportHistorySheet } from "./ImportHistorySheet";
import { ImportFixSheet } from "./ImportFixSheet";
import type { FixItem } from "@/core/importFix";
import { importRecords, type ImportResult, type ImportStopWhy } from "./importPipeline";
import { useNavigation, usePreventRemove } from "expo-router";
import { DONE_HOLD_MS, makeLine } from "../links/progressLine";
import { importFromTrakt, traktRemembered } from "./trakt";
import { TraktPendingSheet, type TraktPending } from "./TraktPendingSheet";
import { pickExportFiles, readExportFiles, SOURCES } from "./importSources";
import { serializdRecords, type SerializdDump } from "@/core/serializd";
import { SerializdSheet } from "./serializd/SerializdSheet";
import { ImportDoneSheet } from "./serializd/ImportDoneSheet";

/**
 * ====== الاستيراد والتصدير (🆕 D-1369 · V-C · C6) — `settings/import/page.tsx` ======
 *
 * 🔑 **المراحلُ الثلاث في أماكنها كما في الويب** (`ImportPanel`): **القراءةُ في الجهاز** (الملفُّ لا يُرفع — المحلّلاتُ
 * الثلاثةُ من `core` بحرفها)، **والمطابقةُ على الخادم** (مفتاحُ TMDB لا يغادره)، **والكتابةُ دفعاتٍ صغيرة** يتقدّم بها الشريط
 * وما كُتب منها يبقى. والتجميعُ بينها `buildImport` الواحدة — لا نسخةَ ثانيةً من قواعده هنا.
 *
 * ⚖️ **الفكُّ بـ`fflate`** والسجلُّ والمنتقي في `importSources.ts` (🆕 T735): يقرؤها الترحيبُ أيضاً (صفحةُ «استورد سجلّك»).
 * ⚖️ **«تصدير بياناتك» هنا وحدَه** (قرارُ أحمد «7 أ»): انتقل من «الخصوصيّة» إلى حيث هو في الويب — بياناتُك داخلةً وخارجةً
 * في مكانٍ واحد (D-462)، و«الخصوصيّة» بقيت لمن يراك.
 * 🆕 **Trakt صفٌّ يعمل** (R281، أحمد ١٩ نوفمبر): كان مغلقاً («9 أ» · D-155) والخدمةُ مطفأة؛ صار الربطُ قائماً في الموقع
 * (R275–R280) فانتقل إلى هنا بنافذة الدخول نفسِها التي يربط بها Google (`trakt.ts`). والنتيجةُ إشعارٌ واحد من المضيف القائم.
 * 🆕 T507 — **رفعٌ واحدٌ وأدلّةٌ ستّة** (أحمد ٢١–٢٢ نوفمبر «١أ»، و«آخر استيراد» «تحت تراكت»): صفُّ الرفع يتعرّف على مصدر الملفّ،
 * والتطبيقاتُ الستّة أدلّةُ تصديرٍ تُفتح ورقتُها بشرحها وزرِّ «ارفع الملف الآن» (يُقرأ الملفُّ بقارئ ذلك التطبيق أوّلاً). والتقدّمُ
 * والحصيلةُ في ورقة الرفع الواحدة — كما في الويب.
 */
type SourceId = KnownSource;
type Phase = "idle" | "reading" | "matching" | "writing" | "done";
/** 🆕 المهمّة ٧٣٨ — حصصُ خطِّ الاستيراد: قراءةُ الملفّ · المطابقةُ في TMDB · الكتابةُ في المكتبة */
const IMPORT_STAGES = { reading: [0, 12], matching: [12, 55], writing: [55, 97] } as const;
type Result = ImportResult & { spoilerNote: boolean };

/** 🆕 T762 — حرفان محايدان لكلِّ تطبيق لا شعارُه (الشعاراتُ تحتاج إذناً — كما في الربط): الاسمُ مكتوباً تحته */
const MONO: Record<SourceId, string> = { imdb: "IM", mal: "MA", letterboxd: "Lb", simkl: "Si", bingers: "Bi", tvtime: "TV" };

/** ورقةٌ واحدةٌ مفتوحةٌ في كلِّ مرّة (iOS لا يقدّم نافذتين في آنٍ): دليلُ تطبيق، أو الرفعُ (تقدّمُه وحصيلتُه)، أو «استيراداتك» */
/* 🆕 T881 — `sdDone`: ورقةُ حصيلة Serializd (التصميم «ب») */
type Open = SourceId | "upload" | "history" | "fix" | "sdDone" | null;

/** 🆕 T922 — أعمدةُ ملفّ Trakt الجانبيّ: معرّفُ Trakt مع «قُيّم في» أو «أُخفي في» — لا تاريخَ مشاهدة */
function traktSideFile(headers: string[]): boolean {
  const h = new Set(headers.map((x) => x.trim().toLowerCase()));
  const trakt = [...h].some((x) => /^(show|movie|episode|season)\.ids\.trakt$/.test(x));
  return trakt && (h.has("rated_at") || h.has("hidden_at")) && !h.has("watched_at") && !h.has("last_watched_at");
}

export function ImportScreen() {
  const { t, tokens, locale } = useApp();
  const toast = useRef<ToastHostRef>(null);
  const two = useSplitCols();
  const dict = t as unknown as Record<string, unknown>;
  const stop = useRef(false);
  /** 🆕 T922 — سببُ الإيقاف لسطر «أُلغي»: زرُّ «إيقاف» أم الخروجُ من الشاشة */
  const stopWhy = useRef<ImportStopWhy>("user");
  /* من غادر الشاشةَ والاستيرادُ يعمل يوقفه: حلقةٌ تكتب في الخلفيّة بلا شريطٍ يُرى ولا زرِّ إيقاف أسوأُ من توقّفٍ يُعاد (وكلُّ كتابةٍ `upsert`) */
  useEffect(
    () => () => {
      stopWhy.current = "left";
      stop.current = true;
    },
    [],
  );

  const [open, setOpen] = useState<Open>(null);
  /** 🆕 T537 — أخطاءُ استيرادٍ سابقٍ وجدتها إعادةُ الرفع (تُعرض بشروطها من الخادم) */
  const [fixes, setFixes] = useState<FixItem[]>([]);
  /** جداولُ ملفٍّ لا نعرفه تنتظر المراجعة — ومعها ملفّاتُه إن قال «هو من تطبيقٍ نعرفه» */
  const [review, setReview] = useState<{ tables: AutoTable[]; skipped: string[]; bufs: { name: string; buf: ArrayBuffer }[] } | null>(null);
  const [known, setKnown] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [pct, setPct] = useState(0);
  /* 🆕 المهمّة ٧٣٨ (أحمد ٣ ديسمبر) — خطٌّ واحدٌ للاستيراد كلِّه: كانت القراءةُ تقف على صفر، والكتابةُ تعيد الخطَّ إلى صفرٍ بعد أن بلغت
     المطابقةُ مئة. الآن القراءةُ ثمّ المطابقةُ ثمّ الكتابةُ حصصٌ من خطٍّ لا يرجع (`links/progressLine.ts`) */
  const [line] = useState(() => makeLine<keyof typeof IMPORT_STAGES>(IMPORT_STAGES, "reading", setPct));
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [runs, setRuns] = useState<ImportRun[]>([]);
  const busy = phase === "reading" || phase === "matching" || phase === "writing";
  /* 🆕 T922 (أحمد ١١ ديسمبر «نفذ») — **الخروجُ أثناء الاستيراد يُسأل عنه**: كان الرجوعُ يوقفه بصمت فيُختم «أُلغي» ويظنّ العضوُ أنّه
     اكتمل — استيرادُ Bingers الكبير يأخذ دقائق. الآن «الاستيراد لم يكتمل»: «ابقَ حتى يكتمل» أو «أوقفه واخرج» (والمكتوبُ باقٍ) */
  /* 🔴 مراجعةُ الوكيل (البند ١): `usePreventRemove` لا مستمعُ `beforeRemove` الخامّ — هو وحده يمنع سحبَ الرجوع الأصليَّ في آيفون
     (native-stack)، والمستمعُ الخامُّ كان يترك الشاشةَ تخرج أصليّاً والحالُ في JS باقية */
  const navigation = useNavigation() as unknown as { dispatch: (action: unknown) => void };
  const [leaving, setLeaving] = useState<unknown>(null);
  const [leaveAsk, setLeaveAsk] = useState<null | (() => void)>(null);
  usePreventRemove(busy && leaving == null, ({ data }) => {
    haptic.pick();
    setLeaveAsk(() => () => setLeaving(data.action));
  });
  /* «أوقفه واخرج»: يُرفع المنعُ أوّلاً ثمّ يُنفَّذ الخروجُ المؤجَّل في الدورة التالية */
  useEffect(() => {
    if (leaving != null) navigation.dispatch(leaving);
  }, [leaving, navigation]);
  /* توقّف (خطأٌ · إلغاء · خروجٌ من الشاشة) ⇒ الخطُّ يقف حيث هو */
  useEffect(() => {
    if (!busy) line.stop();
  }, [busy, line]);
  useEffect(() => line.stop, [line]);

  /* 🆕 T507 — «استيراداتك»: تُقرأ عند فتح الشاشة وبعد كلِّ استيراد. خادمٌ قبل T507 أو خطأ ⇐ لا صفّ */
  const refreshRuns = useCallback(() => {
    api<{ runs: ImportRun[] }>("/api/v1/me/import/runs")
      .then((r) => setRuns(Array.isArray(r.data?.runs) ? r.data.runs : []))
      .catch(() => setRuns([]));
  }, []);
  useEffect(() => {
    refreshRuns();
  }, [refreshRuns]);

  /** ورقتان أصليّتان لا تُعرضان معاً: تُغلق الأولى وتُفتح الثانية بعد انغلاقها */
  const swap = (next: () => void) => {
    setOpen(null);
    setTimeout(next, 350);
  };

  async function pick(hint: SourceId | null) {
    if (busy) return;
    setSdRun(false);
    haptic.pick();
    setError(null);
    /* 🆕 T507 — **ورقةٌ مفتوحةٌ تُغلق قبل المنتقي** (مراجعةُ الوكيل الثاني، البند ٥): المنتقي نافذةٌ أصليّةٌ ثالثة، وبعده تُفتح ورقةُ
       الرفع — ودليلٌ ما زال مفتوحاً تحتهما يجعل iOS يُسقط إحداهما فيمضي الاستيرادُ بلا شريطٍ ولا «إيقاف» */
    if (open) {
      setOpen(null);
      await new Promise((r) => setTimeout(r, 350));
    }
    try {
      /* المنتقي يُحمَّل عند الحاجة (في البناء منذ 1.12.5، D-1350) — وإن غاب في ثنائيٍّ ما فرسالةٌ في الورقة لا سقوطُ الشاشة */
      const files = await pickExportFiles();
      if (!files) return;
      setResult(null);
      if (!files.length) {
        setPhase("idle");
        setError(t.importNothing);
        return void setOpen("upload");
      }
      await run(files, hint);
    } catch {
      setPhase("idle");
      setError(t.apiInternal);
      setOpen("upload");
    }
  }

  async function run(files: { name: string; uri: string }[], hint: SourceId | null) {
    stop.current = false;
    stopWhy.current = "user";
    setOpen("upload");
    setError(null);
    setResult(null);
    setKnown(null);
    setPct(0);
    line.start();
    setPhase("reading");
    /* خطأٌ قبل اكتمال القراءة ملفٌّ لم يُفهم؛ وبعدها شبكةٌ أو خادم — رسالتان لا واحدة تقول «لم نتعرّف» عن انقطاع الاتصال */
    let parsed = false;
    try {
      /* القراءةُ ثمّ مسحُ نسخ المنتقي من الكاش (والكاشُ وحدَه) — في `importSources.ts` */
      const bufs = await readExportFiles(files);
      /* 🆕 T507 — من جاء من دليل تطبيقٍ يُقرأ ملفُّه بقارئ ذلك التطبيق أوّلاً: طريقُه قبل التوحيد بحرفه (مراجعةُ الوكيل، البند ١٠) */
      if (hint) {
        const records = (await SOURCES[hint].parse(bufs)).records;
        if (records.length) {
          parsed = true;
          return void (await importParsed(records, hint));
        }
      }
      const got = await readAuto(bufs);
      /* 🆕 T922 — **ملفٌّ من تصدير Trakt لا يحمل المشاهدات** (التقييماتُ أو المخفيّات): كان يمرّ بالمراجعة ثمّ لا يُكتب منه شيء —
         ورفعه عضوان بدل ملفّ المشاهدات. يُقال له أين السجلُّ الكامل: زرُّ Trakt بالدخول */
      if (got.kind === "tables" && got.tables.length && got.tables.every((tb) => traktSideFile(tb.headers))) {
        setPhase("idle");
        return void setError(
          locale === "en"
            ? "This is a Trakt export file without your watch history (ratings or hidden items). Use the Trakt row above to import everything by signing in."
            : "هذا ملف من تصدير Trakt لا يحمل سجلّ مشاهداتك (التقييمات أو المخفيّات). استورد سجلّك كاملًا من زر Trakt في الأعلى بتسجيل الدخول.",
        );
      }
      if (got.kind === "tables") {
        setPhase("idle");
        return void swap(() => setReview({ tables: got.tables, skipped: got.skipped, bufs }));
      }
      if (got.kind === "none") {
        setPhase("idle");
        return void setError(got.skipped.length ? `${t.importNothing} ${t.importAutoSkipped(got.skipped.join(" · "))}` : t.importNothing);
      }
      setKnown(t.importAutoKnown(sourceTitle(got.source)));
      const records = (await SOURCES[got.source].parse(bufs)).records;
      parsed = true;
      await importParsed(records, got.source);
    } catch (e) {
      setPhase("idle");
      setError(e instanceof ApiError ? messageOf(e, dict, t.apiInternal) : parsed ? t.apiInternal : t.importNothing);
    }
  }

  /** بعد المراجعة: الصفوفُ بالمعاني التي أقرّها ⇐ سجلّاتٌ في المسار نفسِه — والتقدّمُ في ورقة الرفع بعد انغلاق المراجعة */
  async function runReviewed(tables: AutoTable[], opts: AutoOptions) {
    setReview(null);
    setTimeout(() => setOpen("upload"), 350);
    await guarded(() => importParsed(autoRecords(tables, opts), "auto", runHeaders(tables)));
  }

  /** 🆕 T507 — «الملف من تطبيقٍ نعرفه؟»: الملفّاتُ نفسُها بقارئ ذلك التطبيق */
  async function runAs(source: SourceId) {
    const bufs = review?.bufs ?? [];
    setReview(null);
    setTimeout(() => setOpen("upload"), 350);
    await guarded(async () => importParsed((await SOURCES[source].parse(bufs)).records, source));
  }

  async function guarded(fn: () => Promise<void>) {
    setError(null);
    setResult(null);
    setPct(0);
    line.start();
    setPhase("reading");
    try {
      await fn();
    } catch (e) {
      setPhase("idle");
      setError(e instanceof ApiError ? messageOf(e, dict, t.apiInternal) : t.apiInternal);
    }
  }

  /** المطابقةُ ثمّ التجميعُ ثمّ الكتابة — لكلِّ مصدر، و«من تطبيق آخر» بعد مراجعته. الأخطاءُ لمناديها */
  async function importParsed(records: RawRecord[], source: ImportRunSource, headers?: string[]) {
    stop.current = false;
    stopWhy.current = "user";
    if (!records.length) {
      setPhase("idle");
      setError(t.importNothing);
      return;
    }
    /* 🆕 المطابقةُ والتجميعُ والكتابةُ في `importPipeline.ts` — قارئُها الثاني استيرادُ Plex (هجرة ٢٣٥) */
    const done = await importRecords(
      records,
      {
        stopped: () => stop.current,
        why: () => stopWhy.current,
        phase: (p) => {
          line.stage(p);
          setPhase(p);
        },
        pct: (n) => line.frac(n / 100),
      },
      /* «ما في Loopz يبقى» لكلِّ ملفٍّ كما في الويب (أحمد ٢٠ نوفمبر «١ أ») · 🆕 T507 — المصدرُ وأعمدةُ الملفّ المجهول لـ«استيراداتك» */
      { keep: true, favoritesName: t.favListName, source, headers },
    );
    refreshRuns();
    if (!done) {
      /* 🆕 T881 — «إيقاف» في جولة Serializd: لا ورقةَ رفعٍ فارغةٍ تبقى بلا زرّ (المراجعةُ المستقلّة) */
      if (source === "serializd") {
        setSdRun(false);
        setOpen(null);
      }
      return void setPhase("idle");
    }
    /* اكتمل: الخطُّ يبلغ مئةً ويُرى لحظةً قبل أن تحلّ النتيجةُ مكانَه */
    line.done();
    await new Promise((r) => setTimeout(r, DONE_HOLD_MS));
    setResult({ ...done, spoilerNote: source === "letterboxd" && done.reviews > 0 });
    setPhase("done");
    haptic.success();
    /* 🆕 T881 — Serializd يُختم بورقة حصيلته لا بورقة الرفع: الرفعُ تُغلق ثمّ تُفتح الحصيلة (ورقتان معاً لا تُرسمان على iOS).
       ومطابقتُه بمعرّفات TMDB فلا تصحيحَ يُسأل عنه بعدها */
    if (source === "serializd") {
      setOpen(null);
      setTimeout(() => setOpen("sdDone"), 350);
      return;
    }
    /* 🆕 T537 — هل أدخل استيرادٌ سابقٌ غيرَ ما في هذا الملفّ؟ الخادمُ يقرّر بشروطه، والفشلُ صمتٌ لا يمسّ ما تمّ */
    setFixes([]);
    if (done.fixPairs.length) {
      try {
        const r = await api<{ items: FixItem[] }>("/api/v1/me/import/fix", { method: "POST", body: { pairs: done.fixPairs, apply: false } });
        setFixes(Array.isArray(r.data?.items) ? r.data.items : []);
      } catch {
        /* لا عرض */
      }
    }
  }

  /* 🆕 R281 — Trakt: لا ملفَّ ولا مراحل — نافذةُ موافقةٍ ثمّ طلبٌ واحدٌ على الخادم؛ الصفُّ يدور حتى يعود */
  const [traktBusy, setTraktBusy] = useState(false);
  /** 🆕 T516 — تعليقاتُ Trakt التي تنتظر نجومَها */
  const [pending, setPending] = useState<TraktPending[]>([]);
  /* 🆕 T841 — سطرُ «من حساب Trakt آخر» يظهر حين تكون الضغطةُ العاديّة مباشرةً (هذا الحسابُ استورد على هذا الجهاز قبلُ):
     قبل ذلك تعرض الضغطةُ العاديّةُ صفحةَ دخول Trakt أصلاً فلا معنى للسطر (خالد ٨ ديسمبر) */
  const [traktKnown, setTraktKnown] = useState(false);
  useEffect(() => {
    let live = true;
    void traktRemembered().then((v) => live && setTraktKnown(v));
    return () => {
      live = false;
    };
  }, []);
  async function connectTrakt(otherAccount = false) {
    if (traktBusy || busy) return;
    haptic.pick();
    setTraktBusy(true);
    try {
      const r = await importFromTrakt({ otherAccount });
      if (r.kind === "done") {
        /* يُقرأ من المحفوظ لا يُفترض: استيرادٌ لم يُعرف فيه رقمُ الحساب لم يُحفظ، فالضغطةُ التالية تسأل ولا معنى للسطر */
        void traktRemembered().then(setTraktKnown);
        haptic.success();
        /* 🆕 نغمةُ النجاح صريحةً: الإشعارُ بلا نغمةٍ خطأٌ أحمر (D-1323) — فكان «تمّ الاستيراد» يظهر أحمرَ (أحمد ٢٢ نوفمبر) */
        toast.current?.say(
          `${t.importDone} — ${t.importDoneBody(r.shows, r.episodes, r.movies)}${r.reviews > 0 ? ` ${t.importDoneReviews(num(r.reviews, locale))}` : ""}`,
          undefined,
          undefined,
          "success",
        );
        refreshRuns();
        /* 🆕 T516 — تعليقاتٌ بلا تقييم ⇐ ورقةُ النجوم بعد الإشعار (أحمد ٢٢ نوفمبر «٢أ») */
        if (r.pending.length) setPending(r.pending);
      } else {
        /* 🆕 T837 — رسالةُ رفض Trakt تعليماتٌ من جملتين: ثماني ثوانٍ لا ٣٫٢ (المراجعةُ المستقلّة) */
        if (r.kind !== "cancel" && r.why === "grant") toast.current?.say(t.apiTraktGrant, undefined, 8000, "error");
        else toast.current?.say(r.kind === "cancel" ? t.importTraktDenied : t.importTraktFailed);
      }
    } finally {
      setTraktBusy(false);
    }
  }

  /* 🆕 T876 — Serializd: صفحةُ دخولهم في متصفّح التطبيق تقرأ المكتبةَ وتغلق، ثمّ مسارُ الملفّات نفسُه (المطابقةُ لا تلزم: معرّفاتُ TMDB) */
  const [sdOpen, setSdOpen] = useState(false);
  /* 🆕 T881 — الجولةُ الجاريةُ من Serializd: ورقةُ الرفع تحمل تقدّمَه وحده (بلا شرح الملفّ ولا زرِّ «اختر ملفاً») */
  const [sdRun, setSdRun] = useState(false);
  const [sdUnread, setSdUnread] = useState(0);
  function onSerializd(d: SerializdDump) {
    setSdOpen(false);
    setSdRun(true);
    /* ورقةٌ واحدةٌ في كلِّ مرّة (iOS): ورقةُ الرفع تُفتح بعد أن تُغلق صفحةُ Serializd */
    setTimeout(() => setOpen("upload"), 350);
    /* ما لم يُقرأ يُقال في ورقة الحصيلة نفسِها — الإشعارُ كان يُرسم تحتها فلا يُرى (المراجعةُ المستقلّة) */
    setSdUnread(Number(d.unread) || 0);
    void guarded(async () => importParsed(serializdRecords(d).records, "serializd"));
  }

  /** الوصفةُ في `PrivacyScreen` قبل D-1369 بحرفها (D-1359): كاشٌ ثمّ ورقةُ المشاركة، وتصديرٌ جديدٌ يمسح ما قبله */
  const [exporting, setExporting] = useState(false);
  async function exportData() {
    if (exporting) return;
    haptic.pick();
    setExporting(true);
    try {
      for (const f of Paths.cache.list()) {
        if (f instanceof File && f.name.startsWith("loopz-export-")) f.delete();
      }
      const file = new File(Paths.cache, `loopz-export-${new Date().toISOString().slice(0, 10)}.json`);
      await downloadTo("/api/v1/me/export", file);
      const Sharing = await import("expo-sharing");
      if (!(await Sharing.isAvailableAsync())) throw new Error("sharing unavailable");
      await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: t.dataExportTitle });
    } catch (e) {
      toast.current?.say(e instanceof ApiError && e.error.code === "rate_limited" ? t.deleteAccountBusyGate : t.dataExportFailed);
    } finally {
      setExporting(false);
    }
  }

  /* الأدلّةُ الستّة بترتيبها كما في الويب — IMDb أوّلاً: أوسعُها جمهوراً وأدقُّها مطابقة */
  const guides: { id: SourceId; title: string; hint: string; fileHint: string }[] = [
    { id: "imdb", title: t.importImdbTitle, hint: t.importImdbHint, fileHint: t.importImdbFileHint },
    { id: "mal", title: t.importMalTitle, hint: t.importMalHint, fileHint: t.importMalFileHint },
    { id: "letterboxd", title: t.importLetterboxdTitle, hint: t.importLetterboxdHint, fileHint: t.importLetterboxdFileHint },
    { id: "simkl", title: t.importSimklTitle, hint: t.importSimklHint, fileHint: t.importSimklFileHint },
    { id: "bingers", title: t.importBingersTitle, hint: t.importBingersHint, fileHint: t.importBingersFileHint },
    { id: "tvtime", title: t.importTvTimeTitle, hint: t.importTvTimeHint, fileHint: t.importFileHint },
  ];
  function sourceTitle(id: SourceId): string {
    return guides.find((g) => g.id === id)?.title ?? id;
  }
  const guide = guides.find((g) => g.id === open);
  const last = runs[0] ?? null;
  const phaseLabel = phase === "reading" ? t.importReading : phase === "matching" ? t.importMatching : phase === "writing" ? t.importWriting : "";

  /* 🆕 T762 — «بياناتك» قسمٌ واحد (أحمد ٥ ديسمبر «الاستيراد أ»): سجلُّ الاستيراد والتصديرُ معاً — ما دخل وما يخرج */
  const dataGroup = (
    <View>
      <PageSectionTitle title={t.importDataSection} />
      <View style={{ height: 8 }} />
      <Group>
        {last ? (
          <Row
            icon="clock"
            title={t.importLastRun(importRunTitle(last.source, t))}
            subtitle={`${importRunWhen(last.createdAt, locale === "en" ? "en" : "ar")} · ${importRunCounts(last, t, (n) => num(n, locale))}`}
            onPress={() => setOpen("history")}
          />
        ) : null}
        <Row
          icon="share"
          title={t.importExportRow}
          subtitle={exporting ? t.dataExportBusy : t.importExportRowHint}
          busy={exporting}
          onPress={() => void exportData()}
        />
      </Group>
    </View>
  );

  return (
    <SettingsScreen wide title={t.setImport} toast={toast}>
      {/* 🆕 T753 — الآيباد بالعرض: بطاقةُ النقل و«بياناتك» في عمود، و«كيف أحصل على ملفي؟» بجانبه */}
      <SplitCols
        start={<>
      {/* ===== 🆕 T762 — بطاقةُ النقل: الرفعُ هو الفعلُ الأوّل فصار بطاقةً بعنوانٍ وزرٍّ أساسيّ، وTrakt طريقُها الثاني تحت خطٍّ فيها ===== */}
      <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden" }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 16, gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: `${tokens.accent}1F`, alignItems: "center", justifyContent: "center" }}>
              <Icon name="download" size={22} color={tokens.accent} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size={18} weight="800">{t.importHeroTitle}</Text>
              <Text size={13} weight="500" muted style={{ marginTop: 2, lineHeight: 19 }}>{t.importHeroHint}</Text>
            </View>
          </View>
          <View style={{ gap: 10 }}>
            {/* أثناءَ العمل يحمل الزرُّ التقدّمَ ويبقى فعّالاً (لا `busy` الذي يعطّله): ضغطُه يفتح الورقةَ وفيها «إيقاف» */}
            <Button
              label={busy ? `${phaseLabel} ${num(pct, locale)}%` : t.importUploadPick}
              /* 🆕 T881 — بعد جولة Serializd انتهت (بخطأ) يفتح الزرُّ المنتقي لا ورقتَها — ورقتُها بلا زرِّ ملف (المراجعةُ المستقلّة) */
              onPress={() => (busy || (!sdRun && (phase === "done" || error)) ? setOpen("upload") : void pick(null))}
            />
            {/* الطمأنةُ سطرٌ تحت الزرّ لا جملةٌ في الوصف: تُقرأ لحظةَ القرار */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Icon name="shield" size={14} color={tokens.muted} />
              <Text size={12} weight="500" muted style={{ flexShrink: 1, textAlign: "center" }}>{t.importPrivacyLine}</Text>
            </View>
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: tokens.divider }} />
        {/* T841 (خالد ٨ ديسمبر: «الشعار جاي حق ربط .. خله حق استيراد») — رمزُ التنزيل (السهمُ النازل) لا السلسلة: Trakt استيرادٌ مرّةً لا ربطٌ دائم (T839)؛ ولا السهمُ الصاعد: يُقرأ «تصدير» */}
        <Row icon="download" title={t.importTraktRow} subtitle={traktBusy ? t.importTraktWorking : t.importTraktRowHint} busy={traktBusy} onPress={() => void connectTrakt()} />
        {/* 🆕 T841 — لمن دخل حسابَ Trakt غلطاً: يفتح صفحةَ دخول Trakt بدل الاستيراد المباشر (خالد ٨ ديسمبر) */}
        {traktKnown ? (
          <>
            <View style={{ height: 1, backgroundColor: tokens.divider }} />
            <Row icon="person" title={t.importTraktOther} subtitle={t.importTraktOtherHint} disabled={traktBusy} onPress={() => void connectTrakt(true)} />
          </>
        ) : null}
        {/* 🆕 T876 — Serializd تحت Trakt: استيرادٌ مرّةً بلا ملفّ مثله، فبرمزه نفسِه */}
        <View style={{ height: 1, backgroundColor: tokens.divider }} />
        <Row
          icon="download"
          title={t.importSdRow}
          subtitle={t.importSdRowHint}
          disabled={busy || traktBusy}
          onPress={() => {
            haptic.pick();
            setSdOpen(true);
          }}
        />
      </View>
      {two ? dataGroup : null}
        </>}
        end={<>
      {/* ===== 🆕 T762 — الأدلّةُ شبكةُ ستِّ خانات: تُرى كلُّها في نظرة، وكلُّ خانةٍ تفتح ورقةَ خطواتها كما كان الصفّ ===== */}
      <View>
        <PageSectionTitle title={t.importGuidesLabel} sub={t.importGuidesSub} />
        <View style={{ height: 10 }} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {guides.map((g) => (
            <Pressable
              key={g.id}
              accessibilityRole="button"
              accessibilityLabel={g.title}
              onPress={() => {
                haptic.pick();
                setOpen(g.id);
              }}
              style={({ pressed }) => ({
                flexBasis: "30%",
                flexGrow: 1,
                height: 78,
                borderRadius: radius.card,
                backgroundColor: tokens.surface,
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text size={12} weight="700" muted>{MONO[g.id]}</Text>
              </View>
              <Text size={12.5} weight="600" numberOfLines={1} style={{ paddingHorizontal: 6 }}>{g.title}</Text>
            </Pressable>
          ))}
        </View>
        <Text size={12} weight="500" muted style={{ paddingHorizontal: 4, marginTop: 10, lineHeight: 19 }}>{t.importOtherNote}</Text>
      </View>
      {two ? null : dataGroup}
        </>}
      />

      {/* ===== 🆕 T516 — ورقةُ نجوم تعليقات Trakt ===== */}
      {pending.length ? (
        <TraktPendingSheet
          items={pending}
          onClose={(saved) => {
            setPending([]);
            if (saved > 0) toast.current?.say(t.importPendingSaved(num(saved, locale)), undefined, undefined, "success");
          }}
        />
      ) : null}

      {/* ===== ورقةُ الدليل: الشرحُ كاملاً وزرُّ «ارفع الملف الآن» (بقارئ هذا التطبيق أوّلاً) ===== */}
      {guide ? (
        <Sheet title={guide.title} onClose={() => setOpen(null)}>
          <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
            <Text size={12} muted style={{ lineHeight: 19, marginBottom: 12 }}>{guide.hint}</Text>
            <Button label={t.importGuideUpload} disabled={busy} onPress={() => void pick(guide.id)} style={{ opacity: busy ? 0.5 : 1 }} />
            <Text size={12} muted style={{ marginTop: 8 }}>{guide.fileHint}</Text>
          </ScrollView>
        </Sheet>
      ) : null}

      {/* ===== ورقةُ الرفع: التقدّمُ والإيقافُ والحصيلة ===== */}
      {open === "upload" ? (
        <Sheet
          title={sdRun ? t.importSdRow : t.importUploadTitle}
          onClose={() => {
            setOpen(null);
            /* جولةُ Serializd انتهت بخطأ وأُغلقت ورقتُها ⇐ الشاشةُ إلى أوّلها: الرفعُ التالي ورقتُه كاملةٌ بزرّها */
            if (sdRun && !busy) {
              setSdRun(false);
              setError(null);
              setPhase("idle");
            }
          }}
        >
          <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
            {/* 🆕 T881 — جولةُ Serializd بلا ملفّ: لا شرحَ رفعٍ ولا «اختر ملفاً» — «إيقاف» وحده أثناء العمل */}
            {sdRun ? null : <Text size={12} muted style={{ lineHeight: 19, marginBottom: 12 }}>{t.importUploadHint}</Text>}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {sdRun ? null : <Button label={t.importUploadPick} disabled={busy} onPress={() => void pick(null)} style={{ opacity: busy ? 0.5 : 1 }} />}
              {busy ? (
                <Button
                  label={t.importCancel}
                  variant="ghost"
                  onPress={() => {
                    stopWhy.current = "user";
                    stop.current = true;
                  }}
                />
              ) : null}
            </View>

            {busy ? (
              <View style={{ marginTop: 16 }}>
                <Text size={12} muted style={{ marginBottom: 6 }}>{phaseLabel}</Text>
                {/* العرضُ بالنسبة والاتّجاهُ من الصفّ: في العربيّة يمتلئ من اليمين كما في الويب (`rtl:origin-right`) */}
                <View style={{ height: 6, borderRadius: 3, backgroundColor: tokens.surface2, overflow: "hidden", flexDirection: "row" }}>
                  <View style={{ width: `${Math.max(2, pct)}%`, backgroundColor: tokens.accent }} />
                </View>
              </View>
            ) : null}

            {known ? <Text size={12} muted style={{ marginTop: 12 }}>{known}</Text> : null}
            {error ? <Note tone="error" body={error} /> : null}

            {phase === "done" && result ? (
              <>
                <Note
                  tone="success"
                  title={t.importDone}
                  body={`${t.importDoneBody(result.shows, result.episodes, result.movies)}${result.lists > 0 ? ` ${t.importDoneLists(num(result.lists, locale))}` : ""}${result.reviews > 0 ? ` ${t.importDoneReviews(num(result.reviews, locale))}` : ""}`}
                />
                {result.listsSkipped > 0 ? <Note tone="error" body={t.importListsFull} /> : null}
                {result.reviewsSkipped > 0 ? <Text size={12} muted style={{ marginTop: 12, lineHeight: 19 }}>{t.importReviewsSkipped(num(result.reviewsSkipped, locale))}</Text> : null}
                {result.spoilerNote ? <Text size={12} muted style={{ marginTop: 8, lineHeight: 19 }}>{t.importReviewsSpoiler}</Text> : null}
                {/* 🆕 T537 — بابُ التصحيح: الورقةُ تُغلق ثمّ تُفتح ورقتُه (ورقتان معاً لا تُرسمان على iOS) */}
                {fixes.length ? (
                  <View style={{ marginTop: 12 }}>
                    <Group>
                      <Row
                        icon="repeat"
                        title={t.importFixTitle}
                        value={num(fixes.length, locale)}
                        onPress={() => {
                          setOpen(null);
                          setTimeout(() => setOpen("fix"), 350);
                        }}
                      />
                    </Group>
                  </View>
                ) : null}
                {result.unmatched.length > 0 ? (
                  <View style={{ marginTop: 12, borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, padding: 12 }}>
                    <Text size={12} weight="700" style={{ marginBottom: 4 }}>{t.importUnmatchedTitle(num(result.unmatched.length, locale))}</Text>
                    <Text size={12} muted style={{ marginBottom: 8 }}>{t.importUnmatchedHint}</Text>
                    <Text size={12} muted style={{ lineHeight: 19 }}>{result.unmatched.join(" · ")}</Text>
                  </View>
                ) : null}
              </>
            ) : null}
          </ScrollView>
        </Sheet>
      ) : null}

      {open === "history" ? <ImportHistorySheet runs={runs} onClose={() => setOpen(null)} /> : null}
      {open === "fix" && fixes.length ? (
        <ImportFixSheet
          items={fixes}
          onClose={(done) => {
            setOpen(null);
            if (!done) return;
            setFixes([]);
            if (done.fixed > 0) toast.current?.say(t.importFixDone(num(done.fixed, locale)), undefined, undefined, "success");
            if (done.failed > 0) toast.current?.say(t.importFixFailed);
          }}
        />
      ) : null}
      {leaveAsk ? (
        <Sheet title={locale === "en" ? "Import not finished" : "الاستيراد لم يكتمل"} onClose={() => setLeaveAsk(null)} placement="center">
          <Text size={13} muted style={{ lineHeight: 20, marginBottom: 16 }}>
            {locale === "en"
              ? "If you leave now the import stops. What was already added stays in your library."
              : "إذا خرجت الآن يتوقف الاستيراد. ما أُضيف حتى الآن يبقى في مكتبتك."}
          </Text>
          <View style={{ gap: 10 }}>
            <Button label={locale === "en" ? "Stay until it finishes" : "ابقَ حتى يكتمل"} onPress={() => setLeaveAsk(null)} />
            <Button
              label={locale === "en" ? "Stop and leave" : "أوقفه واخرج"}
              variant="ghost"
              onPress={() => {
                const go = leaveAsk;
                setLeaveAsk(null);
                stopWhy.current = "left";
                stop.current = true;
                go();
              }}
            />
          </View>
        </Sheet>
      ) : null}
      {review ? (
        <ImportAutoReview
          tables={review.tables}
          skipped={review.skipped}
          onCancel={() => setReview(null)}
          onImport={(tables, opts) => void runReviewed(tables, opts)}
          onPickSource={(src) => void runAs(src)}
        />
      ) : null}
      {/* 🆕 T881 — ورقةُ حصيلة Serializd. إغلاقُها يُعيد الشاشةَ إلى أوّلها: زرُّ الرفع لا يفتح بعدها ورقةَ رفعٍ فيها حصيلةُ Serializd */}
      {open === "sdDone" && result ? (
        <ImportDoneSheet
          title={t.importSdDoneTitle}
          counts={{ shows: result.shows, episodes: result.episodes, movies: result.movies, reviews: result.reviews }}
          notes={[
            ...(result.reviewsSkipped > 0 ? [t.importReviewsSkipped(num(result.reviewsSkipped, locale))] : []),
            ...(sdUnread > 0 ? [t.importSdUnread(num(sdUnread, locale))] : []),
          ]}
          onClose={() => {
            setOpen(null);
            setPhase("idle");
            setResult(null);
            setSdRun(false);
          }}
        />
      ) : null}
      {/* 🆕 T876 — صفحةُ دخول Serializd كاملةَ الشاشة */}
      <SerializdSheet
        visible={sdOpen}
        onClose={() => setSdOpen(false)}
        onDump={onSerializd}
        onFail={() => {
          setSdOpen(false);
          toast.current?.say(t.importSdFailed);
        }}
      />
    </SettingsScreen>
  );
}

/** سطرُ حالٍ داخل الورقة — لونُ النجاح الواحد ولونُ الخطأ الواحد من الرموز (القاعدة ٣)، لا مضيفَ إشعارٍ ثانياً تحت ورقة */
export function Note({ tone, title, body }: { tone: "error" | "success"; title?: string; body: string }) {
  const { tokens } = useApp();
  const c = tone === "error" ? tokens.error : tokens.success;
  return (
    <View style={{ marginTop: 12, borderRadius: radius.control, borderWidth: 1, borderColor: `${c}55`, backgroundColor: `${c}1A`, padding: 12 }}>
      {title ? <Text size={13} weight="700" style={{ marginBottom: 2 }}>{title}</Text> : null}
      <Text size={13} style={{ lineHeight: 20 }}>{body}</Text>
    </View>
  );
}

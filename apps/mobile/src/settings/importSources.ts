import { File, Paths } from "expo-file-system";
import { inflateSync } from "fflate";
import { parseTvTimeFiles } from "@/core/tvtime";
import { parseLetterboxdFiles } from "@/core/letterboxd";
import { parseTrackerExport } from "@/core/trackerExport";
import { parseImdbFiles } from "@/core/imdb";
import { parseMalFiles } from "@/core/mal";
import { parseBingersFiles } from "@/core/bingers";
import { setInflateRaw, type ParseOutcome } from "@/core/importParse";
import type { KnownSource } from "@/core/importAuto";

/**
 * ====== 🆕 T735 — قرّاءُ ملفّات التصدير ومنتقيها: لقارئَين ======
 *
 * كانت في `ImportScreen` وحدَها؛ وصفحةُ «استورد سجلّك» في الترحيب (أحمد ٣ ديسمبر) ترفع الملفّاتِ نفسَها بالقرّاء نفسِهم.
 * نسخةٌ ثانيةٌ من السجلّ أو من قراءة الملفّ كانت ستفترق عند أوّل مصدرٍ جديد — فانتقلت إلى هنا ويقرؤها الاثنان.
 *
 * ⚖️ **الفكُّ بـ`fflate`** يُسجَّل مرّةً عند تحميل هذا الملفّ: محرّكُ التطبيق لا يحمل `DecompressionStream` التي يقرأ بها الويب.
 */
setInflateRaw((data) => inflateSync(data));

/** الرفعُ يقبل صيغَ المصادر كلِّها: لا يُعرف من أين جاء الملفّ قبل أن يُقرأ */
export const ACCEPT_ALL = [".zip", ".csv", ".tsv", ".txt", ".json", ".gz", ".xml"] as const;

/** سجلٌّ لا فرعُ شرط (D-153): مصدرٌ جديدٌ سطرٌ هنا لا نسخةٌ من المسار */
export const SOURCES: Record<KnownSource, { parse: (f: { name: string; buf: ArrayBuffer }[]) => Promise<ParseOutcome> }> = {
  /* IMDb — ملفّاتٌ عدّة (التقييمات · قائمة المشاهدة · القوائم) تُختار معاً */
  imdb: { parse: parseImdbFiles },
  /* MyAnimeList — `animelist_….xml.gz` كما نزل (يُفكّ بالفاكّ المسجَّل أعلاه) */
  mal: { parse: parseMalFiles },
  letterboxd: { parse: parseLetterboxdFiles },
  simkl: { parse: parseTrackerExport },
  /* Bingers — zip الأربعة كما نزل */
  bingers: { parse: parseBingersFiles },
  tvtime: { parse: parseTvTimeFiles },
};

export type PickedBuf = { name: string; buf: ArrayBuffer };

/**
 * منتقي الملفّات ثمّ قراءتُها: `null` إن ألغى، و`[]` إن لم يكن بينها ملفٌّ بصيغةٍ نقرؤها.
 * يُحمَّل المنتقي عند الحاجة — وإن غاب في ثنائيٍّ ما فخطأٌ يلتقطه المنادي لا سقوطُ الشاشة.
 */
export async function pickExportFiles(): Promise<{ name: string; uri: string }[] | null> {
  const Picker = await import("expo-document-picker");
  /* `*‎/*`: أنواعُ MIME للـcsv والـzip تختلف بين مديري الملفّات على أندرويد، وفلترٌ بها يُخفي الملفَّ الصحيح؛ الامتدادُ يُفحص هنا */
  const got = await Picker.getDocumentAsync({ type: "*/*", multiple: true, copyToCacheDirectory: true });
  if (got.canceled || !got.assets?.length) return null;
  return got.assets.filter((a) => ACCEPT_ALL.some((x) => a.name.toLowerCase().endsWith(x))).map((a) => ({ name: a.name, uri: a.uri }));
}

/** يقرأ الملفّاتِ المختارة ثمّ يمسح نسخَ المنتقي من الكاش — تصديرُ سنواتٍ قد يكون عشراتِ الميجابايت ولا قارئَ له بعد هذا */
export async function readExportFiles(files: { name: string; uri: string }[]): Promise<PickedBuf[]> {
  const bufs = await Promise.all(files.map(async (f) => ({ name: f.name, buf: await new File(f.uri).arrayBuffer() })));
  /* 🔴 **الكاشُ وحدَه**: مسارٌ خارجَه هو ملفُّ صاحبه الأصليّ — لا يُمسّ مهما أعاد المنتقي */
  for (const f of files) {
    if (!f.uri.startsWith(Paths.cache.uri)) continue;
    try {
      new File(f.uri).delete();
    } catch {
      /* نسخةٌ لم تُحذف تبقى في كاشٍ يمسحه النظام — لا يوقف الاستيراد */
    }
  }
  return bufs;
}

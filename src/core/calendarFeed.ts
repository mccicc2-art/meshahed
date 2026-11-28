/**
 * ====== 🆕 T621 (س٧٣/س٧٢ «أ») — **ملفُّ التقويم `.ics` للاشتراك من تقويم الجهاز** ======
 *
 * أحمد ٢٨ نوفمبر بلقطة التقويم: «ضيف تحت خيار أقدر أضيفه على تقويم الجهاز». اشتراكٌ لا تصدير: التقويمُ يعيد الجلبَ وحدَه
 * (آيفون عبر `webcal://`، وتقويم Google بإضافة الرابط — يجدّد كلَّ ١٢–٢٤ ساعة بجدوله لا بجدولنا) فما يُضاف إلى المكتبة يظهر
 * بلا ضغطةٍ ثانية. المواعيدُ مواعيدُ التقويم داخل Loopz نفسُها (`calendarEntries`) — لا حسابٌ ثانٍ.
 *
 * 🔑 **أيّامٌ كاملة لا ساعات** (`VALUE=DATE`): ما نعرفه يومُ العرض لا ساعتُه — وحدثٌ بساعةٍ مخترعة يوقظ صاحبَه على كذبة.
 * 🔑 **`UID` ثابتٌ للعمل واليوم**: الجلبُ الثاني يحدّث الحدثَ نفسَه لا يكرّره؛ وموعدٌ تغيّر يومُه حدثٌ جديدٌ ويسقط القديم.
 * 🔑 **المتوقَّعُ مكتوبٌ في العنوان** (الصادقُ: موعدٌ من الإيقاع الأسبوعيّ لا إعلان — كالباهت في الشبكة).
 * 🔑 **RFC 5545 حرفاً**: أسطرٌ تنتهي بـCRLF، وتُطوى عند ٧٥ بايتاً بلا قطعِ حرفٍ عربيٍّ في وسطه، والفواصلُ تُهرَّب.
 * بلا تبعيّات لتختبره `node --test` مباشرة.
 */

export interface FeedEntry {
  key: string;
  tmdbId: number;
  media: "tv" | "movie";
  title: string;
  date: string;
  expected?: boolean;
}

export interface FeedOptions {
  /** اسمُ التقويم في تطبيق الجهاز */
  name: string;
  /** كلمةُ المتوقَّع («حلقة متوقّعة») تُلحق بالعنوان */
  expectedLabel: string;
  /** أصلُ الروابط داخل الأحداث (`https://loopztv.com`) */
  origin: string;
  /** لحظةُ البناء `DTSTAMP` — تُمرَّر فيبقى الناتجُ حتميّاً في الاختبار */
  stamp: Date;
  timeZone?: string | null;
}

/** تهريبُ النصّ (RFC 5545 §3.3.11): الشرطةُ المائلة والفاصلة والفاصلة المنقوطة وكسرُ السطر */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** طيُّ السطر عند ٧٥ بايتاً (§3.1) — بالحروف لا بالبايتات الخامّ فلا ينقسم حرفٌ متعدّدُ البايتات بين سطرين */
export function icsFold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    /* السطرُ الأوّل ٧٥، وما بعده ٧٤ لأنّ المسافةَ في أوّله تُحسب */
    const max = out.length ? 74 : 75;
    if (bytes + n > max) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const ymd = (date: string) => date.replace(/-/g, "");
function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const stampOf = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildCalendarFeed(entries: readonly FeedEntry[], opt: FeedOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Loopz//Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(opt.name)}`,
    ...(opt.timeZone ? [`X-WR-TIMEZONE:${icsEscape(opt.timeZone)}`] : []),
    /* اقتراحٌ لتقويمٍ يحترمه (آبل وأوتلوك) — Google يتجاهله ويجدّد بجدوله */
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
  ];
  const stamp = stampOf(opt.stamp);
  for (const e of entries) {
    const title = e.expected ? `${e.title} · ${opt.expectedLabel}` : e.title;
    const url = `${opt.origin}/${e.media === "tv" ? "show" : "movie"}/${e.tmdbId}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.key}-${ymd(e.date)}@loopztv.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(e.date)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(e.date))}`,
      `SUMMARY:${icsEscape(title)}`,
      `URL:${url}`,
      /* شفّافٌ: يومُ عرضٍ لا يشغل وقتَ صاحبه في «المشغول/المتاح» */
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

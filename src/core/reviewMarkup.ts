/**
 * ====== 🆕 T924 — تنسيقُ المراجعة (أحمد ١١ ديسمبر «س٤٦ أ · س٤٧ أ · س٤٨ أ · نفذ») ======
 *
 * **لماذا رموزٌ في النصّ لا نصٌّ غنيّ**: حقلُ الكتابة في التطبيق (`TextInput`) لا يحمل خطّاً عريضاً داخله، والنصُّ يُقرأ في أماكنَ
 * كثيرة (التطبيق · الويب · صورُ المشاركة · الإشعارات · البحث). فالمراجعةُ تبقى نصّاً عاديّاً بعلاماتٍ قليلة، وقارئٌ واحدٌ هنا يفهمها
 * لكلّ من يرسم — ونسخةٌ لكلّ قارئ كانت ستفترق عند أوّل إصلاح:
 * - `**عريض**` · `*مائل*` · `||حرق||` (يُغطّى ويُكشف باللمس) — داخل السطر.
 * - سطرٌ يبدأ بـ`> ` اقتباس، وسطرٌ يبدأ بـ`- ` أو `• ` بندٌ في قائمة.
 * - `@اسم` والروابطُ يقرؤها `richTokens` من النصّ داخل كلّ مقطع كما في الرسائل.
 * ⚖️ **العلامةُ بلا شريكها نصٌّ عاديّ** (نجمةٌ وحدها تبقى نجمة) — مراجعاتُ ما قبل اليوم تُقرأ كما كُتبت.
 * ⚖️ **الطولُ ما يُرى** («س٤٨ أ»): الرموزُ لا تُحسب من الحدّ (`visibleLength`).
 */

export type ReviewSpan = { text: string; bold?: boolean; italic?: boolean; spoiler?: boolean };
export type ReviewLine = { kind: "para" | "quote" | "item"; spans: ReviewSpan[] };

/** الحدُّ الظاهر للمراجعة، والحدُّ الخامّ الذي يحرس القاعدةَ من نصٍّ كلُّه رموز */
export const REVIEW_MAX_VISIBLE = 2000;
export const REVIEW_MAX_RAW = 2600;

const MARKS: { open: string; key: "bold" | "italic" | "spoiler" }[] = [
  { open: "||", key: "spoiler" },
  { open: "**", key: "bold" },
  { open: "*", key: "italic" },
];

/** مقاطعُ السطر الواحد — العلامةُ تُفتح وتُغلق في السطر نفسِه، والتداخلُ مسموحٌ (حرقٌ عريض) */
export function parseInline(line: string, base: Omit<ReviewSpan, "text"> = {}): ReviewSpan[] {
  const out: ReviewSpan[] = [];
  let buf = "";
  let i = 0;
  const flush = () => {
    if (buf) out.push({ text: buf, ...base });
    buf = "";
  };
  while (i < line.length) {
    /* الرابطُ كما هو حتى أوّل مسافة: نجمةٌ أو «||» داخله جزءٌ منه لا تنسيق (مراجعةُ الوكيل، البند ٤) */
    const url = /^(?:https?:\/\/|www\.)\S+/i.exec(line.slice(i));
    if (url && (i === 0 || /\s/.test(line[i - 1]))) {
      buf += url[0];
      i += url[0].length;
      continue;
    }
    const mark = MARKS.find(
      (m) =>
        line.startsWith(m.open, i) &&
        !base[m.key] &&
        /* «*» بين رقمين أو حرفين لاتينيّين («2*3*4» · «a*b») ليس مائلاً؛ وبعد «و» العربيّة يبقى («و*الإخراج*» يلفّه الشريط) */
        !(m.key === "italic" && i > 0 && /[A-Za-z0-9]/.test(line[i - 1])),
    );
    if (mark) {
      const close = line.indexOf(mark.open, i + mark.open.length);
      /* مقطعٌ فارغٌ أو بلا شريكٍ ⇐ العلامةُ نصّ («**» وحدها، «* *»). والمقطعُ لا يبدأ بمسافةٍ ولا ينتهي بها (قاعدةُ markdown):
         «5 * 3 = 15» حسابٌ لا مائل */
      const inner = close > i + mark.open.length ? line.slice(i + mark.open.length, close) : "";
      const after = line[close + mark.open.length] ?? "";
      if (inner.trim() && !/^\s|\s$/.test(inner) && !(mark.key === "italic" && /[A-Za-z0-9]/.test(after))) {
        flush();
        out.push(...parseInline(line.slice(i + mark.open.length, close), { ...base, [mark.key]: true }));
        i = close + mark.open.length;
        continue;
      }
    }
    buf += line[i];
    i++;
  }
  flush();
  return out;
}

export function parseReview(text: string): ReviewLine[] {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw): ReviewLine => {
      const q = /^\s*>\s?/.exec(raw);
      if (q) return { kind: "quote", spans: parseInline(raw.slice(q[0].length)) };
      const it = /^\s*[-•]\s+/.exec(raw);
      if (it) return { kind: "item", spans: parseInline(raw.slice(it[0].length)) };
      return { kind: "para", spans: parseInline(raw) };
    });
}

/** فيها تنسيقٌ يُرسم؟ — قارئٌ يرسم النصَّ كما هو حين لا (أسرعُ، ولا يتغيّر شيءٌ في مراجعات ما قبل اليوم) */
export function hasMarkup(text: string): boolean {
  return parseReview(text).some((l) => l.kind !== "para" || l.spans.some((s) => s.bold || s.italic || s.spoiler));
}

/** فيها حرقٌ جزئيّ؟ */
export function hasInlineSpoiler(text: string): boolean {
  return parseReview(text).some((l) => l.spans.some((s) => s.spoiler));
}

/**
 * النصُّ بلا رموز — للإشعارات ومعاينات الروابط والبحث وصور المشاركة. `spoiler`:
 * `hide` (الافتراض) يضع مكانَ الحرق علامةً لا تكشفه، و`drop` يحذفه، و`keep` يُبقيه (لصاحبه وحده).
 */
export function plainReview(text: string, o: { spoiler?: "hide" | "drop" | "keep"; mark?: string } = {}): string {
  const mode = o.spoiler ?? "hide";
  const mark = o.mark ?? "▒▒▒";
  return parseReview(text)
    .map((l) => {
      let s = "";
      for (const sp of l.spans) s += sp.spoiler ? (mode === "keep" ? sp.text : mode === "hide" ? (s.endsWith(mark) ? "" : mark) : "") : sp.text;
      s = s.replace(/\s{2,}/g, " ");
      return l.kind === "item" ? `• ${s}` : l.kind === "quote" ? `«${s.trim()}»` : s;
    })
    .join("\n")
    .trim();
}

/** عدُّ ما يُرى («س٤٨ أ»): الرموزُ لا تُحسب، والحرقُ يُحسب بحروفه */
export function visibleLength(text: string): number {
  return plainReview(text, { spoiler: "keep" }).replace(/^• |^«|»$/gm, "").length;
}

/** أسماءُ `@` في المراجعة (بقاعدة `mentionsIn`: ٣–٢٤ من a–z · 0–9 · `_`) — لا تُحسب من داخل الحرق؟ تُحسب: الإشعارُ لا يكشف النصّ */
export function reviewMentions(text: string): string[] {
  const seen = new Set<string>();
  for (const m of String(text ?? "").matchAll(/(^|[^A-Za-z0-9_@/.])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])/g)) seen.add(m[2].toLowerCase());
  return [...seen].slice(0, 10);
}

/**
 * التطبيقُ يلفّ التحديد بعلامةٍ أو يضع بادئةَ السطر — وظيفةٌ خالصةٌ تُختبر هنا ويستعملها شريطُ الأدوات.
 * يعيد النصَّ الجديد ومكانَ المؤشّر بعده.
 */
export function applyFormat(
  text: string,
  sel: { start: number; end: number },
  kind: "bold" | "italic" | "spoiler" | "quote" | "item",
): { text: string; cursor: { start: number; end: number } } {
  const s = Math.max(0, Math.min(sel.start, sel.end));
  const e = Math.min(text.length, Math.max(sel.start, sel.end));
  if (kind === "quote" || kind === "item") {
    const prefix = kind === "quote" ? "> " : "- ";
    const lineStart = text.lastIndexOf("\n", s - 1) + 1;
    const has = text.startsWith(prefix, lineStart);
    /* البادئةُ نفسُها مرّةً ثانيةً تُزيلها — الزرُّ يُشغّل ويُطفئ */
    const next = has ? text.slice(0, lineStart) + text.slice(lineStart + prefix.length) : text.slice(0, lineStart) + prefix + text.slice(lineStart);
    const d = has ? -prefix.length : prefix.length;
    return { text: next, cursor: { start: Math.max(lineStart, s + d), end: Math.max(lineStart, e + d) } };
  }
  const m = kind === "bold" ? "**" : kind === "italic" ? "*" : "||";
  /* تحديدٌ ملفوفٌ بالعلامة نفسِها ⇐ تُزال */
  if (text.slice(s - m.length, s) === m && text.slice(e, e + m.length) === m && (m !== "*" || (text[s - 2] !== "*" && text[e + 1] !== "*"))) {
    return { text: text.slice(0, s - m.length) + text.slice(s, e) + text.slice(e + m.length), cursor: { start: s - m.length, end: e - m.length } };
  }
  const next = text.slice(0, s) + m + text.slice(s, e) + m + text.slice(e);
  /* بلا تحديد ⇐ المؤشّرُ بين العلامتين ليكتب داخلهما */
  return { text: next, cursor: s === e ? { start: s + m.length, end: s + m.length } : { start: s + m.length, end: e + m.length } };
}

/** النصُّ في حدّيه: ما يُرى ٢٠٠٠ حرفٍ حدّاً («س٤٨ أ»)، والخامُّ بالرموز ٢٦٠٠ — يُقصّ من آخره حتى يدخل */
export function clampReview(text: string, rawMax: number = REVIEW_MAX_RAW): string {
  let s = String(text ?? "").trim().slice(0, rawMax);
  for (let n = 0; n < 50; n++) {
    const over = visibleLength(s) - REVIEW_MAX_VISIBLE;
    if (over <= 0) break;
    s = s.slice(0, s.length - over).trimEnd();
  }
  /* القصُّ لا يترك علامةً مفتوحة: «||» بلا شريكها تكشف الحرقَ نصّاً عاديّاً (مراجعةُ الوكيل، البند ٢) — يُقصّ إلى ما قبلها */
  for (const m of ["||", "**"]) {
    const n = s.split(m).length - 1;
    if (n % 2 === 1) s = s.slice(0, s.lastIndexOf(m)).trimEnd();
  }
  return s;
}

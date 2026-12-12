import React from "react";
import { Text as RNText, type TextStyle } from "react-native";

/**
 * ====== المراجعةُ كما تُكتب (🆕 T939 — أحمد ١٢ ديسمبر: «النص ابغا اشوف شكله وهو بولد ومايل … الرموز ما أحد يفهمها»، ثمّ «س٦٧ … النص ب») ======
 *
 * الخيارُ «ب» الآمن: الرموزُ (`**` · `*` · `||` · `>` · `•`) **تبقى في الحقل باهتةً** وأثرُها يظهر على كلماتها وأنت تكتب — العريضُ
 * عريضٌ، والحرقُ على خلفيّة، والاقتباسُ خافت. إخفاؤها كلّياً يُتعثّر فيه المؤشّر وقد يُكرّر حروفاً عربيّةً على أندرويد (مراجعةُ الإمكان).
 * **والمائلُ بلونٍ لا بإمالة**: خطُّ التطبيق بلا وجهٍ مائل، والإمالةُ المصطنعةُ للعربيّة تبدو مكسورة (مراجعةُ المصمّم).
 *
 * التقطيعُ هنا مرآةُ `parseInline` في `core/reviewMarkup` بقواعده نفسِها (المسافاتُ حول المقطع · «*» بين رقمين · الروابط)، غير أنّه
 * **يُبقي كلَّ حرف**: اجتماعُ القطع يساوي النصَّ حرفاً بحرف — شرطُ أبناء `TextInput` كي لا يتزحزح المؤشّر.
 */
type Seg = { text: string; mark?: boolean; bold?: boolean; italic?: boolean; spoiler?: boolean; quote?: boolean };

const MARKS: { open: string; key: "bold" | "italic" | "spoiler" }[] = [
  { open: "||", key: "spoiler" },
  { open: "**", key: "bold" },
  { open: "*", key: "italic" },
];

function inline(line: string, base: Omit<Seg, "text">, out: Seg[]) {
  let buf = "";
  let i = 0;
  const flush = () => {
    if (buf) out.push({ text: buf, ...base });
    buf = "";
  };
  while (i < line.length) {
    const url = /^(?:https?:\/\/|www\.)\S+/i.exec(line.slice(i));
    if (url && (i === 0 || /\s/.test(line[i - 1]))) {
      buf += url[0];
      i += url[0].length;
      continue;
    }
    const mark = MARKS.find((m) => line.startsWith(m.open, i) && !base[m.key] && !(m.key === "italic" && i > 0 && /[A-Za-z0-9]/.test(line[i - 1])));
    if (mark) {
      const close = line.indexOf(mark.open, i + mark.open.length);
      const inner = close > i + mark.open.length ? line.slice(i + mark.open.length, close) : "";
      const after = line[close + mark.open.length] ?? "";
      if (inner.trim() && !/^\s|\s$/.test(inner) && !(mark.key === "italic" && /[A-Za-z0-9]/.test(after))) {
        flush();
        const on = { ...base, [mark.key]: true };
        out.push({ text: mark.open, ...on, mark: true });
        inline(inner, on, out);
        out.push({ text: mark.open, ...on, mark: true });
        i = close + mark.open.length;
        continue;
      }
    }
    buf += line[i];
    i++;
  }
  flush();
}

export function markSegments(text: string): Seg[] {
  const out: Seg[] = [];
  const lines = text.split("\n");
  lines.forEach((raw, n) => {
    const q = /^\s*>\s?/.exec(raw);
    const it = q ? null : /^\s*[-•]\s+/.exec(raw);
    const lead = q?.[0] ?? it?.[0] ?? "";
    if (lead) out.push({ text: lead, mark: true, quote: !!q });
    inline(raw.slice(lead.length), q ? { quote: true } : {}, out);
    if (n < lines.length - 1) out.push({ text: "\n" });
  });
  return out;
}

/** أبناءُ الحقل: بلا تنسيقٍ ⇐ النصُّ كما هو (لا كلفةَ ولا خطرَ على المؤشّر في أغلب المراجعات) */
export function markChildren(text: string, c: { fg: string; muted: string; tint: string; italic: string }): React.ReactNode {
  if (!/[*|>•]|^\s*-\s/m.test(text)) return text;
  return markSegments(text).map((s, i) => {
    const st: { -readonly [K in keyof TextStyle]?: TextStyle[K] } = {};
    if (s.mark) {
      st.color = c.muted;
      st.opacity = 0.45;
    } else {
      if (s.bold) st.fontWeight = "800";
      if (s.italic) st.color = c.italic;
      if (s.quote) st.color = c.muted;
      if (s.spoiler) st.backgroundColor = c.tint;
    }
    return (
      <RNText key={i} style={st}>
        {s.text}
      </RNText>
    );
  });
}

/**
 * 🆕 T680 — **جوائزُ العمل من سطر OMDb** («Won 3 Oscars. 47 wins & 92 nominations total»).
 *
 * لماذا نحلّله ولا نعرضه كما هو: السطرُ إنجليزيٌّ دائماً، والواجهةُ عربيّةٌ أوّلاً — فنستخرج منه أرقاماً
 * تُكتب بلغة القارئ (أحمد ١ ديسمبر: «الجوائز» قسمٌ في تبويب المعلومات). والسطرُ يصلنا في ردّ OMDb نفسِه الذي
 * نطلبه للتقييم ونخبّئه يوماً — فلا نداءَ جديد.
 *
 * ما لا نفهمه نرميه لا نخمّنه: سطرٌ بلا رقمٍ مقروء ⇒ `null`، والقسمُ يختفي (الغيابُ أصدقُ من البديل، D-063).
 */

export type MajorAward = "oscar" | "emmy" | "golden_globe" | "bafta";

export type Awards = {
  /** كلُّ الجوائز التي فاز بها العمل (شاملةً الكبرى) */
  wins: number;
  /** كلُّ الترشيحات */
  nominations: number;
  /** الجائزةُ الكبرى التي يبدأ بها السطر، إن وُجدت: فوزٌ أو ترشيح */
  top: { award: MajorAward; won: number; nominated: number } | null;
};

/* الاسمُ كما تكتبه OMDb، مفرداً وجمعاً */
const MAJOR: { award: MajorAward; re: string }[] = [
  { award: "oscar", re: "Oscars?" },
  { award: "emmy", re: "(?:Primetime )?Emmys?" },
  { award: "golden_globe", re: "Golden Globes?" },
  { award: "bafta", re: "BAFTA(?: Film| TV)?(?: Awards?)?" },
];

export function parseAwards(raw: string | null | undefined): Awards | null {
  const s = (raw ?? "").trim();
  if (!s || s.toUpperCase() === "N/A") return null;
  const num = (re: RegExp) => {
    const m = s.match(re);
    return m ? Number(m[1]) : 0;
  };
  const wins = num(/(\d+)\s+wins?\b/i);
  const nominations = num(/(\d+)\s+nominations?\b/i);
  let top: Awards["top"] = null;
  for (const { award, re } of MAJOR) {
    const won = num(new RegExp(`Won\\s+(\\d+)\\s+${re}\\b`, "i"));
    const nominated = num(new RegExp(`Nominated\\s+for\\s+(\\d+)\\s+${re}\\b`, "i"));
    if (won || nominated) {
      top = { award, won, nominated };
      break;
    }
  }
  if (!wins && !nominations && !top) return null;
  return { wins, nominations, top };
}

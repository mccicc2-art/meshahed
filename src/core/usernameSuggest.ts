import { cleanUsername, usernameIssue, USERNAME_MAX } from "./username.ts";

/**
 * ====== 🆕 T731 — اسمُ المستخدم المقترح في الترحيب (أحمد ٣ ديسمبر) ======
 *
 * «اسم اليوزر نيم خليه بناءً على اسمه، والنظام يولّد له اسم من اسمه، وإذا فيه شخص نفس اسمه يحط أرقام عشوائية بعد اسمه»،
 * ثمّ «١ب»: **الاسمُ الأوّلُ وحدَه** (`ahmed_73`) — اسمُ العائلة لا يُنشر دون رغبة صاحبه. و«٢أ»: الاسمُ العربيُّ يُكتب بحروفه
 * اللاتينيّة من قائمةٍ لأشهر الأسماء، وما ليس فيها يأخذ اسماً محايداً — لا تحويلَ آليّاً يخرج بحروفٍ غريبة.
 *
 * ⚠️ **لا يُؤخذ من البريد أبداً**: الجزءُ قبل @ كثيراً ما يكون اسماً كاملاً أو رقمَ هاتف.
 * والأرقامُ رقمان أو ثلاثة (لا ١٩xx/٢٠xx فلا تُقرأ سنةَ ميلاد، ولا تكرارٌ يشبه رقماً شخصيّاً).
 * الدالّاتُ هنا خالصةٌ (بلا قاعدة) — الخادمُ يفحص التوفّرَ مرشّحاً بعد مرشّح (`welcome` · `welcome/username`).
 */

/** أشهرُ الأسماء الأولى بحروفها اللاتينيّة الشائعة — المفتاحُ بعد التطبيع (`normAr`) */
const AR_NAMES: Record<string, string> = {
  محمد: "mohammed", احمد: "ahmed", محمود: "mahmoud", عبدالله: "abdullah", عبدالرحمن: "abdulrahman", عبدالعزيز: "abdulaziz",
  عبدالملك: "abdulmalik", عبدالمجيد: "abdulmajeed", عبدالكريم: "abdulkarim", عبدالاله: "abdulelah", خالد: "khalid", فهد: "fahad",
  سعد: "saad", سعود: "saud", فيصل: "faisal", سلطان: "sultan", ناصر: "nasser", علي: "ali", عمر: "omar", عمار: "ammar",
  يوسف: "yousef", ابراهيم: "ibrahim", اسماعيل: "ismail", مشعل: "mishaal", تركي: "turki", بندر: "bandar", ماجد: "majed",
  نواف: "nawaf", راكان: "rakan", ريان: "rayan", حمد: "hamad", حمود: "hamoud", حسن: "hassan", حسين: "hussein", مصطفى: "mustafa",
  طارق: "tariq", زياد: "ziad", سامي: "sami", هشام: "hisham", وليد: "waleed", ياسر: "yasser", عادل: "adel", منصور: "mansour",
  مازن: "mazen", نايف: "naif", بدر: "badr", سلمان: "salman", عثمان: "othman", حمزه: "hamza", انس: "anas", مالك: "malik",
  صالح: "saleh", سالم: "salem", سعيد: "saeed", عيسي: "eisa", موسي: "musa", جابر: "jaber", رائد: "raed", ثامر: "thamer",
  عزام: "azzam", مهند: "muhannad", معاذ: "muath", اياد: "eyad", نادر: "nader", كريم: "karim", رامي: "rami", باسل: "basel",
  فارس: "fares", غازي: "ghazi", متعب: "mutaib", مشاري: "mishari", نهار: "nahar", هاني: "hani", حازم: "hazem", وائل: "wael",
  زيد: "zaid", سيف: "saif", عبدالرحيم: "abdulrahim", منيف: "munif", لؤي: "luai",
  ساره: "sara", نوره: "noura", فاطمه: "fatima", مريم: "maryam", عائشه: "aisha", ريم: "reem", هند: "hind", لمي: "lama",
  دانه: "dana", شهد: "shahad", رغد: "raghad", جود: "joud", لينا: "lina", نوف: "nouf", العنود: "alanoud", منيره: "munira",
  امل: "amal", هيا: "haya", رهف: "rahaf", غاده: "ghada", مني: "mona", ليلي: "layla", ياسمين: "yasmin", عبير: "abeer",
  اسماء: "asma", خلود: "khulood", حصه: "hessa", الجوهره: "aljohara", لطيفه: "latifa", نجلاء: "najla", ندي: "nada", رنا: "rana",
  رزان: "razan", لجين: "lujain", بشاير: "bashayer", وعد: "waad", اروي: "arwa", سلمي: "salma", زينب: "zainab", خديجه: "khadija",
};

/** أسماءٌ محايدةٌ لمن لا يُعرف اسمُه بحروفٍ لاتينيّة — كلماتٌ من عالم المشاهدة، لا شيءَ يُنسب إلى صاحبه */
const NEUTRAL = ["viewer", "watcher", "binger", "popcorn", "cinephile", "screen", "reel", "scene"] as const;

/** يوحّد الكتابةَ العربيّة للبحث: بلا تشكيل ولا تطويل، والألفاتُ ألفٌ، والتاءُ المربوطة هاءٌ، والألفُ المقصورة ياء */
export function normAr(s: string): string {
  return s
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

/**
 * أساسُ الاسم من «الاسم الظاهر» (اسم Google عادةً): أوّلُ كلمةٍ لاتينيّةٍ بحروفها، أو أوّلُ اسمٍ عربيٍّ من القائمة
 * («عبد الله» كلمتان تُضمّان). `null` ⇒ لا أساسَ يُوثق به، فيأخذ اسماً محايداً.
 */
export function baseFromName(nickname: string): string | null {
  const words = String(nickname ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const first = words[0];
  if (/[a-zA-Z]/.test(first)) {
    const latin = cleanUsername(first.replace(/[^a-zA-Z0-9]/g, ""));
    return latin.length >= 3 && !/^\d/.test(latin) ? latin.slice(0, USERNAME_MAX - 4) : null;
  }
  const one = normAr(first);
  const two = words.length > 1 ? normAr(first + words[1]) : "";
  const hit = (one === "عبد" && two && AR_NAMES[two]) || AR_NAMES[one] || null;
  return hit;
}

/** رقمان أو ثلاثة — لا سنةَ ميلادٍ ولا أرقامٌ متكرّرة («٧٧٧») */
export function randomDigits(rand: () => number = Math.random): string {
  for (;;) {
    const len = rand() < 0.5 ? 2 : 3;
    const n = Math.floor(rand() * (len === 2 ? 90 : 900)) + (len === 2 ? 10 : 100);
    const s = String(n);
    if (/^(.)\1+$/.test(s)) continue;
    return s;
  }
}

/**
 * المرشّحون بالترتيب: الأساسُ وحدَه أوّلاً ثمّ بأرقام — أو اسمٌ محايدٌ بأرقام لمن لا أساسَ له. كلُّها سليمةُ الشكل
 * (`usernameIssue` فارغ: لا قصيرٌ ولا محجوز).
 */
export function usernameCandidates(base: string | null, count = 6, rand: () => number = Math.random): string[] {
  const out: string[] = [];
  const stem = base && !usernameIssue(cleanUsername(base)) ? cleanUsername(base) : null;
  if (stem) out.push(stem);
  let guard = 0;
  while (out.length < count && guard++ < count * 8) {
    const root = stem ?? NEUTRAL[Math.floor(rand() * NEUTRAL.length)];
    const name = cleanUsername(`${root}_${randomDigits(rand)}`);
    if (!out.includes(name) && !usernameIssue(name)) out.push(name);
  }
  return out;
}

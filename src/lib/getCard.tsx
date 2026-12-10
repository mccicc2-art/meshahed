/* البطاقةُ تُرسم بـsatori (`ImageResponse`) لا في متصفّح: `next/image` لا يعمل فيها، ولا قارئَ شاشةٍ يقرأ ملصقاً داخل صورة */
/* eslint-disable @next/next/no-img-element */
import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { shapedText } from "@/lib/reviewCard";
import { img } from "@/lib/yearCard";
import { ANDROID_PUBLIC } from "@/components/plus/plusStore";

/**
 * 🆕 T888 — **بطاقةُ معاينة رابط التنزيل `/get`** (1200×630) — أحمد ٩ ديسمبر: التصميم «أ» بالخلفية «١».
 *
 * 🔴 **لماذا وُجدت**: تغريدةُ @Loopztv بالرابط `/get` ظهرت بمربّعٍ رماديٍّ فارغ. برنامجُ معاينة X ليس آيفون ولا أندرويد،
 * فكان `/get` يحوّله إلى `/plus` — وصفحةُ الاشتراك تكتب `openGraph` خاصّاً بها فيسقط معه `og:image` الموروث، ويبقى
 * `twitter:card = summary_large_image` بلا صورة: فيرسم X إطارَ الصورة فارغاً. **ورابطُ تنزيلٍ يُنشر في تغريدةٍ عامّة لا
 * تُعرض معاينتُه بطاقةَ اشتراكٍ مدفوع** — فالمعاينةُ دعوةٌ إلى التطبيق، والجهازُ الحقيقيُّ يتحوّل إلى متجره كما كان.
 *
 * 🔑 **الرسالةُ في الوسط** (قصُّ واتساب المربّع يُبقي الـ630 الوسطى) و**الأسفلُ الأيمن خالٍ من المهمّ**: X يضع فوقه شريحةَ
 * العنوان. والملصقاتُ حقيقيّةٌ من TMDB (D-R332)، عمودان في كلّ جانب يتلاشيان نحو الوسط — لا نسخةَ مموّهةً ولا حشو.
 * والعربيُّ مسارٌ مشكَّل (`shapedText`) لا نصُّ satori (T620).
 */
const Y = "#FFD400", FG = "#F7F7F7", BG = "#050505";

/* اثنا عشر عملاً بترتيب الأعمدة الأربعة (من اليسار): عالميٌّ وأنمي وعربيٌّ أصليّ معاً — لا عملَ يتكرّر */
const POSTERS = [
  "uOOtwVbSr4QDjAGIifLDwpb2Pdl", "ggFHVNu6YYI5L9pCfOacjizRGt", "7tcxEtM1ZPMqH1hgYIPMQZJeJpV", // Stranger Things · Breaking Bad · Sakamoto Days
  "jHXGiVEA1bWC1m6PB7rRL5Uzzql", "6spxkjxCcog8HR3cLsDVROsjz3h", "yny70m8G480mbPsIxlqn0cbHbl4", // Attack on Titan · Harry Potter · MobLand
  "kFPgvpB8AItJkzzhdF9BMNOUzEL", "uKvVjHNqB5VmOrdxqAt2F7J78ED", "a3GlsRvZx7i1a77IVMxuvR7TZj0", // الجواهرجي · The Last of Us · My Hero Academia
  "5VTN0pR8gcqV3EPUHHfMGnJYN9L", "R2siOqOvlIowzDe1IQ0hQvS4Lh", "4V1DsqIwLmEKsgfzQayDF60eRYc", // The Lord of the Rings · بيج رامي · Trinity
];

const PW = 150, PH = 225, G = 14;

/* ملصقٌ لم يُجلب يُرسم مكانَه مستطيلٌ داكنٌ بالمقاس نفسِه: الخانةُ ثابتة، فلا يتزحزح ما حولها */
async function poster(path: string): Promise<string | null> {
  try {
    const res = await fetch(`https://image.tmdb.org/t/p/w342/${path}.jpg`, { cache: "force-cache" });
    if (!res.ok) return null;
    return dataUri(Buffer.from(await res.arrayBuffer()), "image/jpeg");
  } catch {
    return null;
  }
}

/* المسارُ مكتوبٌ حرفاً عند كلِّ نداء (لا متغيّراً): Turbopack يتتبّع الملفَّ المسمّى وحدَه، والمسارُ المتغيّرُ يجرّ المشروعَ كلَّه */
const dataUri = (b: Buffer, mime: string) => `data:${mime};base64,${b.toString("base64")}`;

async function storeBadges(h: number) {
  const [apple, top, name] = await Promise.all([
    readFile(join(process.cwd(), "public/badges/app-store-ar.svg")).then((b) => dataUri(b, "image/svg+xml")),
    shapedText(ANDROID_PUBLIC ? "احصل عليه من" : "انضم للتجربة على", { width: 150, size: 14, lineHeight: 1.15, maxLines: 1, color: "#D0D0D0", dir: "rtl", face: "app-regular", align: "start" }),
    shapedText("Google Play", { width: 150, size: 21, lineHeight: 1.1, maxLines: 1, color: "#FFFFFF", dir: "ltr", face: "app", align: "start" }),
  ]);
  return (
    <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
      <div style={{ display: "flex", height: h, borderRadius: 10, border: "1.5px solid #A6A6A6", background: "#000", alignItems: "center", padding: "0 16px", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center" }}>{img(top)}{img(name)}</div>
        <svg width="30" height="33" viewBox="0 0 30 33">
          <path d="M1 1 L17 16.5 L1 32 Z" fill="#00D7FE" />
          <path d="M1 1 L22 12.6 L17 16.5 Z" fill="#00F076" />
          <path d="M1 32 L17 16.5 L22 20.4 Z" fill="#F63448" />
          <path d="M22 12.6 L29 16.5 L22 20.4 L17 16.5 Z" fill="#FFD400" />
        </svg>
      </div>
      <img src={apple} alt="" width={Math.round((119.66 / 40) * h)} height={h} style={{ display: "flex" }} />
    </div>
  );
}

export async function getCardElement() {
  const [ps, word, mark, l1, l2, sub, badges] = await Promise.all([
    Promise.all(POSTERS.map(poster)),
    readFile(join(process.cwd(), "public/loopz-wordmark.png")).then((b) => dataUri(b, "image/png")),
    readFile(join(process.cwd(), "public/loopz-mark.png")).then((b) => dataUri(b, "image/png")),
    shapedText("كل ما تشاهده", { width: 620, size: 70, lineHeight: 1.15, maxLines: 1, color: FG, dir: "rtl", face: "app", align: "center" }),
    shapedText("في مكان واحد", { width: 620, size: 70, lineHeight: 1.15, maxLines: 1, color: Y, dir: "rtl", face: "app", align: "center" }),
    shapedText("تتبّع مسلسلاتك وأفلامك والأنمي", { width: 620, size: 32, lineHeight: 1.3, maxLines: 1, color: "#B4B4B4", dir: "rtl", face: "app-regular", align: "center" }),
    storeBadges(52),
  ]);
  /* الأعمدةُ الخارجيّة أعلى من الداخليّة (‎-150 مقابل ‎-40) فيتدرّج الإيقاع، والتناظرُ بين الجانبين تامّ */
  const cols = [
    { x: -40, y: -150, k: [0, 1, 2] },
    { x: -40 + PW + G, y: -40, k: [3, 4, 5] },
    { x: 1200 - 2 * PW - G + 40, y: -40, k: [6, 7, 8] },
    { x: 1200 - PW + 40, y: -150, k: [9, 10, 11] },
  ];
  const veil = (backgroundImage: string) => (
    <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", backgroundImage }} />
  );
  return (
    <div style={{ width: 1200, height: 630, display: "flex", background: BG, position: "relative" }}>
      {cols.map((c, ci) => (
        <div key={ci} style={{ position: "absolute", left: c.x, top: c.y, display: "flex", flexDirection: "column", gap: G }}>
          {c.k.map((k) => {
            const src = ps[k];
            return src ? (
              <img key={k} src={src} alt="" width={PW} height={PH} style={{ display: "flex", borderRadius: 14 }} />
            ) : (
              <div key={k} style={{ display: "flex", width: PW, height: PH, borderRadius: 14, background: "#151515" }} />
            );
          })}
        </div>
      ))}
      {veil("linear-gradient(90deg, rgba(5,5,5,.05) 0%, rgba(5,5,5,.55) 16%, rgba(5,5,5,1) 29%, rgba(5,5,5,1) 71%, rgba(5,5,5,.55) 84%, rgba(5,5,5,.05) 100%)")}
      {veil("radial-gradient(ellipse 460px 320px at 50% 44%, rgba(255,212,0,0.16), rgba(5,5,5,0))")}
      <div style={{ position: "absolute", top: 0, left: 290, width: 620, height: 630, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
          <img src={word} alt="" width={170} height={58} style={{ display: "flex" }} />
          <img src={mark} alt="" width={64} height={64} style={{ display: "flex" }} />
        </div>
        {img(l1)}
        {img(l2)}
        {img(sub, { marginTop: 16 })}
        <div style={{ display: "flex", marginTop: 30, marginBottom: 40 }}>{badges}</div>
      </div>
    </div>
  );
}

/**
 * 🆕 T889 — **الصورةُ نفسُها للبابين** (`/get` و`/download`): JPEG لا PNG — اثنا عشر ملصقاً صوريّاً تجعل الـPNG ~٨٢٠ ك.ب،
 * وواتساب لا يعرض صورةَ معاينةٍ بهذا الحجم. `sharp` هو ما يستعمله Next نفسُه للصور (تبعيّةٌ صريحةٌ بالإصدار ذاتِه في القفل).
 */
export const GET_CARD_ALT = "Loopz — كل ما تشاهده في مكان واحد";

export async function getCardJpeg(): Promise<Response> {
  const png = Buffer.from(await new ImageResponse(await getCardElement(), { width: 1200, height: 630 }).arrayBuffer());
  const jpeg = await sharp(png).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "content-type": "image/jpeg" } });
}

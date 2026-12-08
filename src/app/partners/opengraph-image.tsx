import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { shapedText } from "@/lib/reviewCard";
import { img } from "@/lib/yearCard";

/**
 * 🆕 T853 — **معاينةُ رابط صفحة الشركاء** في X وواتساب وتيليجرام (1200×630، `summary_large_image` من قالب التخطيط).
 * الرابطُ يُرسَل لصنّاع المحتوى، والمعاينةُ أوّلُ ما يرونه منه: الجملةُ نفسُها في رأس الصفحة، وسطرُ المزايا الثلاث، والعنوان.
 * بلا نقطةٍ في آخر السطرين ولا شَرطةِ مدى: النقطةُ بعد كلمةٍ لاتينيّةٍ في سطرٍ عربيٍّ تقع في غير موضعها، والشَّرطةُ لا رسمَ لها في الخطّ.
 * العربيُّ مسارٌ مشكَّلٌ (`shapedText`) لا نصُّ satori: satori بلا ترتيبٍ ثنائيّ الاتّجاه، فيفرّق الحروفَ ويقلب الترقيم (T620).
 */
export const alt = "Loopz Partners";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const Y = "#FFD400";

export default async function Image() {
  const [word, line1, line2, sub, url] = await Promise.all([
    readFile(join(process.cwd(), "public/loopz-wordmark.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`),
    shapedText("شارك القصص", { width: 1000, size: 84, lineHeight: 1.2, maxLines: 1, color: "#F7F7F7", dir: "rtl", face: "app", align: "start" }),
    shapedText("واكسب مع Loopz", { width: 1000, size: 84, lineHeight: 1.2, maxLines: 1, color: Y, dir: "rtl", face: "app", align: "start" }),
    shapedText("عمولة من ٢٥ إلى ٣٥٪ · Loopz Plus مجاني · هدية ٧ أيام لجمهورك", { width: 1000, size: 34, lineHeight: 1.3, maxLines: 1, color: "#A0A0A0", dir: "rtl", face: "app-regular", align: "start" }),
    shapedText("loopztv.com/partners", { width: 600, size: 28, lineHeight: 1.2, maxLines: 1, color: "#8A8A8A", dir: "rtl", face: "app-regular", align: "start" }),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 64px", background: "#050505", position: "relative" }}>
        <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", backgroundImage: "radial-gradient(ellipse 680px 400px at 70% 38%, rgba(255,212,0,0.16), rgba(5,5,5,0))" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", border: "2px solid rgba(255,212,0,0.35)", background: "rgba(255,212,0,0.08)", borderRadius: 999, padding: "8px 22px", color: Y, fontSize: 26 }}>
            Loopz Partners
          </div>
          <img src={word} alt="" width={170} height={58} style={{ display: "flex" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
          {img(line1)}
          {img(line2)}
          {img(sub, { marginTop: 14 })}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>{img(url)}</div>
      </div>
    ),
    { ...size },
  );
}

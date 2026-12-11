import { saveList } from "@/lib/actions";
import { bodyRoute } from "@/lib/v1body";
import type { SaveListBody } from "@/core/contracts/library";

/** `POST /api/v1/lists/save` — حفظُ قائمةِ غيري أو إلغاؤه (`ListSaveChip`) */
export const POST = bodyRoute<SaveListBody, { saved: boolean }>(
  async (b) => {
    const id = String(b.listId ?? "");
    /* ↩️ T915 (أحمد ١١ ديسمبر: «بدون ما تسأله خلها تنضاف فالقوائم وهو بنفسه يقدر يشغلها») — **الحفظُ يضيفها إلى قوائمه موقوفةً**:
       كان T583 يقلب رايةَ التشغيل مع الحفظ فتقفز القائمةُ إلى «أكمل المشاهدة» بلا طلب. الصفُّ الجديد يولد بـ`is_playlist = false`
       (الهجرة ١٤٩)، وإعادةُ الحفظ (`upsert`) لا تمسّ رايةً شغّلها بنفسه؛ والتشغيلُ من مفتاح البطاقة (`/api/v1/lists/playlist`) */
    await saveList(id, !!b.save);
    return { saved: !!b.save };
  },
  () => ["me:lists", "me:library", "home"],
);

import { useCallback, useRef, useState } from "react";

/**
 * 🆕 T752 — **مسوّدةُ الردّ تبقى لمحادثتها** (فحصُ الآيباد: «Remount across 700 loses unsaved edits»): على الآيباد تُرسم المحادثةُ في لوح
 * `MessagesSplit`، فإذا ضاقت النافذةُ تحت ٧٠٠ (Split View) صار المسارُ `MessagesScreen` وحده وأُزيلت المحادثة — فضاع ما كُتب ولم يُرسل.
 * المسوّدةُ هنا في الذاكرة بمفتاح المحادثة: تُقرأ حين تُركَّب المحادثةُ من جديد، وتُمسح بالإرسال (النصُّ الفارغ)، وبالخروج من الحساب
 * (`clearDrafts` من `forgetCache`). لا تُحفظ في القرص: إغلاقُ التطبيق يمسحها. وعلى الجوال أيضاً: الخروجُ من محادثةٍ والعودةُ إليها في الجلسة
 * نفسِها يُبقي ما كُتب (كان يضيع).
 */
const store = new Map<string, string>();

/** يُمسح كلُّه حين يخرج الحساب — مسوّدةُ حسابٍ لا تظهر لحسابٍ يدخل بعده في الجلسة نفسِها */
export function clearDrafts(): void {
  store.clear();
}

export function useDraft(key: string): [string, (next: string | ((cur: string) => string)) => void] {
  const [text, setTextState] = useState(() => store.get(key) ?? "");
  /* الحاضرُ في مرجعٍ فيُكتب المخزنُ فوراً لا داخل دالّة التحديث — إن أُزيلت المحادثةُ قبل أن يُعالَج التحديثُ بقي المخزنُ صحيحاً */
  const cur = useRef(text);
  const setText = useCallback(
    (next: string | ((c: string) => string)) => {
      const v = typeof next === "function" ? next(cur.current) : next;
      cur.current = v;
      if (v) store.set(key, v);
      else store.delete(key);
      setTextState(v);
    },
    [key],
  );
  return [text, setText];
}

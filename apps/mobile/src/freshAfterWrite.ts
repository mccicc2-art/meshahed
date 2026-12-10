import type { QueryClient } from "@tanstack/react-query";
import type { Tag } from "./contracts";
import { isLibraryEcho, touchesLibrary } from "@/core/libraryEcho";

/**
 * 🆕 T903 — **ما يُبنى من مكتبتي يتجدّد بعد كلِّ كتابةٍ فيها** (القاعدةُ والسببُ في `core/libraryEcho.ts`). خطوتان:
 *  ١ · **فوراً**: يُعلَّم شائخاً بلا جلب — فشاشةٌ تُفتح بعدها تجلب بنفسها ولو لم تمضِ دقيقةُ `staleTime`.
 *  ٢ · **بعد هدوء الكتابات** (`QUIET_MS`): يُجلب المعروضُ منه (شاشةٌ تحت شاشة، تبويبٌ حيّ) **وملفّي ولو لم يُفتح** — فيجده صاحبُه
 *      محدَّثاً حين يفتحه. وتأشيرُ عشر حلقاتٍ متتابعةٍ جلبٌ واحدٌ لا عشرة.
 * 🔑 **لا يُسأل «أشائخٌ هو؟» عند الجلب** (المراجعةُ المستقلّة): كتابةٌ ثانيةٌ والجلبُ الأوّلُ في الطريق — ردُّه القديم يمحو علامةَ الشيخوخة
 *    فيُظنّ جديداً وتضيع الثانية. فكلُّ كتابةٍ يتبعها جلبٌ بدأ بعدها، ولو زاد واحداً.
 * ⚖️ **وبين جلبين `GAP_MS` على الأقلّ**: من يؤشّر حلقةً كلَّ ثانيةٍ ونصف كان سيتجاوز حدَّ مسار القوائم (٣٠ في الدقيقة).
 * ⚖️ ملفٌّ عاد من ملفّ الكاش ولم يُفتح في هذه الجلسة لا دالّةَ جلبٍ له بعد — يبقى شائخاً فيُجلب عند فتحه.
 */
const QUIET_MS = 700;
const GAP_MS = 3_000;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastRun = 0;

export function freshenLibraryEcho(client: QueryClient, tags: readonly Tag[]): void {
  if (!touchesLibrary(tags)) return;
  const me = () => client.getQueryData<{ username?: string | null }>(["user:me:profile"])?.username;
  const name = me();
  void client.invalidateQueries({ predicate: (q) => isLibraryEcho(q.queryKey[0], name), refetchType: "none" });
  if (timer) clearTimeout(timer);
  timer = setTimeout(
    () => {
      timer = null;
      lastRun = Date.now();
      const now = me();
      const mine = now ? `profile:${now.toLowerCase()}` : null;
      void client.refetchQueries({
        predicate: (q) =>
          isLibraryEcho(q.queryKey[0], now) && (q.isActive() || (q.queryKey.length === 1 && q.queryKey[0] === mine && typeof q.options.queryFn === "function")),
      });
    },
    Math.max(QUIET_MS, lastRun + GAP_MS - Date.now()),
  );
}

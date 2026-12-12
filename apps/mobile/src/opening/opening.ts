import * as SecureStore from "expo-secure-store";

/**
 * ====== 🆕 D-1350 — إشارةُ «التطبيقُ جاهز» لأنميشن الفتح ======
 *
 * أنميشنُ الفتح (`Opening.tsx`) يغطّي الشاشةَ حتى تقول الشاشةُ التي تحته إنّها رُسمت بمحتواها — الرئيسيّةُ حين تصلها
 * حمولتُها (من الكاش المحفوظ غالباً، فوراً)، وشاشةُ الدخول والترحيبُ حين يُركَّبان، وطبقةُ الويب حين تكون هي الشاشة
 * (رابطُ الودجت) وينتهي تحميلُها. من يسبق يكفي، والأنميشنُ يحمل سقفَه بنفسه (خمسُ ثوانٍ) فلا يُحبس أحدٌ خلفه.
 *
 * ⚖️ **بلا اعتماديّاتٍ على الشاشات**: هي تستورد هذا الملفّ لا العكس.
 */
const SKIP_KEY = "loopz.open.skip";

let ready = false;
const listeners = new Set<() => void>();
/* 🆕 1.14.1 — ممسكو الستار (`hold`) وجاهزيّةٌ وصلت وهم ممسكون */
let holds = 0;
let readyWaiting = false;

function fire() {
  ready = true;
  readyWaiting = false;
  for (const l of listeners) l();
  listeners.clear();
}
const coverListeners = new Set<() => void>();
/* 🆕 T990 — الستارُ غاب (`Opening` وصل «gone») ومن ينتظر ذلك */
let closed = false;
const closedListeners = new Set<() => void>();
/** سقفُ الانتظار: الستارُ نفسُه يغيب خلال خمس ثوانٍ، وهذا حزامٌ إن لم يُركَّب أو لم يبدأ عرضُه أصلاً */
const CLOSED_CAP_MS = 7000;

/* يُقرأ مرّةً عند تحميل الوحدة ويُمحى: إعادةُ تحميلٍ طلبها التطبيقُ نفسُه (قلبُ اللغة) ليست «فتحةً جديدة» */
const skipped = (() => {
  try {
    if (SecureStore.getItem(SKIP_KEY) !== "1") return false;
    SecureStore.deleteItemAsync(SKIP_KEY).catch(() => {});
    return true;
  } catch {
    return false;
  }
})();

/* 🆕 T972 — أُلغيت «العودةُ القريبة» (T943): كلُّ إقلاعٍ يأخذ الأنميشنَ الكامل، فلا تُحفظ لحظةُ النزول إلى الخلفيّة. ويُمحى المفتاحُ
   القديمُ مرّةً من الأجهزة التي كتبته — لا يبقى في الخزنة ما لا يُقرأ */
try {
  SecureStore.deleteItemAsync("loopz.open.last").catch(() => {});
} catch {
  /* لا خزنة — لا شيءَ لمحوه */
}

export const opening = {
  /** الشاشةُ تحت الستار رُسمت بمحتواها (أو عرفت أنّها لن تصل) — النداءُ الأوّلُ وحدَه يُحسب */
  ready() {
    if (ready) return;
    /* 🆕 1.14.1 — ممسوكٌ (`hold`) ⇐ تُحفظ الجاهزيّةُ وتُعلَن حين يُفلت آخرُ ممسك */
    if (holds > 0) {
      readyWaiting = true;
      return;
    }
    fire();
  },
  isReady(): boolean {
    return ready;
  },
  onReady(l: () => void): () => void {
    if (ready) {
      l();
      return () => {};
    }
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /**
   * 🆕 1.14.1 — **إمساكُ الستار** (`firstLaunchUpdate.tsx`): في أوّل فتحةٍ بعد التثبيت ينتظر الستارُ قرارَ التحديث الهوائيّ —
   * إعادةُ تحميلٍ خلفه أو لا — قبل أن ينكشف، فلا تُرى الشاشةُ ثمّ تُهدم. يُعيد دالّةَ الإفلات (مرّةً واحدة تُحسب)، وسقفُ
   * الأنميشن نفسُه (خمسُ ثوانٍ في `Opening.tsx`) يبقى فوق كلِّ إمساك فلا يُحبس أحد.
   */
  hold(): () => void {
    holds++;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      holds--;
      if (holds === 0 && readyWaiting && !ready) fire();
    };
  },
  /** 🆕 T990 — `Opening` غاب عن الشاشة (يُنادى من `gone` وحدَه) */
  closed() {
    if (closed) return;
    closed = true;
    for (const l of closedListeners) l();
    closedListeners.clear();
  },
  /**
   * 🆕 T990 — **عملٌ يُركّب شاشاتٍ ثقيلةً لا يبدأ والستارُ يتحرّك** (تسجيلُ أحمد ١٢ ديسمبر: «فريز او تعنيفه بعد ظهور صور
   * الرئيسية»). حركةُ العبور على خيط الواجهة، لكنّ تركيبَ شاشةٍ مخفيّة (`router.prefetch` للمكتبة و«اكتشف») يُثبَّت على
   * الخيط نفسِه — وقع في منتصف التكبير فتجمّدت ستّةُ إطاراتٍ (~١٠٠ms) ثمّ قفزت اللوحة. يُنادى فوراً إن كان الستارُ قد غاب،
   * وإلّا حين يغيب، وبسقفٍ لا يُحبس بعده شيء. يُعيد دالّةَ الإلغاء.
   */
  afterClosed(fn: () => void): () => void {
    if (closed) {
      fn();
      return () => {};
    }
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      clearTimeout(cap);
      closedListeners.delete(run);
      fn();
    };
    const cap = setTimeout(run, CLOSED_CAP_MS);
    closedListeners.add(run);
    return () => {
      done = true;
      clearTimeout(cap);
      closedListeners.delete(run);
    };
  },
  /** هذا الإقلاعُ إعادةُ تحميلٍ من التطبيق نفسِه ⇒ لا أنميشن */
  skipped(): boolean {
    return skipped;
  },
  /**
   * 🆕 D-1463 — **ستارُ لوبز فوراً** (طلبُ أحمد ١٨ أكتوبر: «وقت تغيير اللغة… ترمش و شاشة بيضاء، الأفضل شاشة انتظار فيها علامة
   * لوبز»): يُنادى قبل إعادة التحميل التي يطلبها التطبيق، فيغطّي `Opening` الشاشةَ بالشعار الثابت قبل أن تُهدم.
   */
  cover() {
    for (const l of coverListeners) l();
  },
  onCover(l: () => void): () => void {
    coverListeners.add(l);
    return () => coverListeners.delete(l);
  },
  /** 🆕 1.14.1 — إعادةُ تحميلٍ طُلبت ثمّ رُفضت: الإقلاعُ التالي فتحةٌ عاديّةٌ بأنميشنها (عكسُ `skipNext`) */
  clearSkip() {
    SecureStore.deleteItemAsync(SKIP_KEY).catch(() => {});
  },
  /** قبل `Updates.reloadAsync()` التي يطلبها التطبيق: الإقلاعُ التالي لا يعرض الأنميشن — بل الستارَ الهادئ (D-1463) */
  skipNext() {
    try {
      SecureStore.setItem(SKIP_KEY, "1");
    } catch {
      /* المخزنُ تعذّر ⇒ يُعرض الأنميشنُ مرّةً زائدة — لا أكثر */
    }
  },
};

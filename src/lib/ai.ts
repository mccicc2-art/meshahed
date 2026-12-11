/**
 * جسر Gemini — ترشيح أعمالٍ من وصفٍ حرّ (بحث الذكاء، D-076؛ أُعيد بناؤه
 * 9 Aug بعد حكم أحمد: «الـAI ما زال سيء جداً ويعتمد على الفلاتر»).
 *
 * النموذج يقترح والـTMDB هو الحقيقة: هذا الملف يعيد **أسماء مرشّحة**
 * فقط، ولا يصل شيءٌ منها للشاشة قبل أن يثبّته `searchByName` بنتيجة TMDB
 * حقيقية — فلا «هلوسة» تُعرض ولا رابط يُبنى على تخمين.
 *
 * ثلاثة أشياء تغيّرت لترتفع الجودة:
 *  1. **الذوق يُمرَّر**: أعلى ما قيّمه المستخدم وأنواعه المفضّلة تدخل
 *     التعليمات، فالجواب يصير له هو لا لأي أحد. هذا ما يفرّق «ذكاءً»
 *     عن «بحثٍ بكلمات».
 *  2. **السبب يُطلب**: سطرٌ قصير بلغة المستخدم يشرح لماذا هذا العمل —
 *     اقتراحٌ بلا سبب يُقرأ عشوائياً وإن كان صائباً.
 *  3. **ما شُوهد يُستبعد**: قائمة استبعادٍ تمنع اقتراح ما في مكتبته.
 *
 * المفتاح بالاسم لا بالقيمة (قاعدة المشروع): `GEMINI_API_KEY` يضعه أحمد
 * في Vercel env بنفسه، وغيابه يعيد `null` — والواجهة حينها **لا تنكسر**:
 * لها مسارٌ بديل بلا نموذج (كلمات TMDB المفتاحية، انظر actions.ts).
 * والنموذج قابل للتبديل عبر `GEMINI_MODEL` لأن أسماء النماذج تتقادم
 * أسرع من الكود.
 *
 * 🆕 D-1259 (٤ أكتوبر ٢٠٢٦ — يومَ أضاف أحمد المفتاح):
 *  - **سلسلةُ نماذج لا نموذجٌ واحد**: الافتراضيُّ القديم (`gemini-2.5-flash`)
 *    خرج من قائمة Google ولم يعلم أحد — الفشلُ كان صامتاً. الآن إن ردّ
 *    النموذجُ الأوّل بـ404 (اسمٌ تقادم) أو 429 (حدُّ الباقة المجّانيّة، وهو
 *    **لكلِّ نموذجٍ على حدة**) أو 5xx، يُجرَّب التالي.
 *  - **المفتاحُ في الترويسة `x-goog-api-key` لا في العنوان**: مفاتيحُ AI Studio
 *    الجديدة (auth keys) موثَّقةٌ بالترويسة وحدَها، والعنوانُ يُكتب في السجلّات.
 *  - **التفكيرُ منخفض**: نماذجُ 3.x تفكّر قبل الجواب، ورموزُ التفكير تُحسب من
 *    `maxOutputTokens` — فكان الجوابُ سيُقصّ قبل أن يكتمل الـJSON. إن رفض
 *    النموذجُ الحقلَ (400) يُعاد الطلبُ بدونه مرّةً.
 *  - **كلُّ فشلٍ يُكتب سطراً** (`[ai]`) في سجلّ Vercel — بلا المفتاح وبلا
 *    وصفِ المستخدم: النموذجُ والحالةُ ورسالةُ Google فقط.
 */

export interface AiCandidate {
  /** الاسم الإنجليزي كما في TMDB — ما يُبحث به */
  title: string;
  /** 🆕 D-1260 — الاسمُ بلغته الأصليّة إن اختلف: فرصةٌ ثانيةٌ للمطابقة (`core/aiGround.ts`) */
  original?: string;
  year?: number;
  type: "movie" | "tv";
  /** لماذا هذا العمل — سطرٌ قصير بلغة المستخدم */
  reason?: string;
}

/** ما نعرفه عن ذوق صاحب الطلب — كلّه اختياري، وغيابه يُنقص الدقة لا يمنعها */
export interface AiTaste {
  /** أعلى ما قيّم — أقوى إشارةٍ ممكنة */
  loved?: string[];
  /** أنواعه المفضّلة بأسمائها */
  genres?: string[];
  /** ما في مكتبته — لا يُقترح عليه ما عنده */
  exclude?: string[];
  /** لغة الواجهة — بها يُكتب السبب */
  locale?: "ar" | "en";
}

/** الأجودُ أوّلاً، ثم الأخفُّ (حدٌّ مجّانيٌّ أوسع) — راجِع القائمة حين يُكتب سطرُ `[ai] … 404` */
const MODEL_CHAIN = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
/** مهلةُ النداء الواحد — سلسلةٌ بلا مهلةٍ تُبقي المستخدمَ أمام «جارٍ البحث» */
const ATTEMPT_MS = 14_000;
/**
 * 🆕 المهمّة ٣٨٠ — **مهلةٌ أقصرُ لكلِّ نموذجٍ بعده بديل**. قِيس في R224 (١٣ نوفمبر، ٩ بحثاتٍ من جهاز أحمد): الأوّلُ
 * (`gemini-3.8-flash`) لم يُجب مرّةً — ستُّ مهلٍ كاملة و٥٠٣ «ضغطٌ عالٍ» ثلاثاً — والبديلُ أجاب في ٢–٣ث، فكان البحثُ ١٧–١٩ث
 * أغلبُها انتظارُ من لن يجيب. المفتاحُ مجّانيّ، وطلباتُ المدفوع تُقدَّم وقتَ الضغط. ٦ث تبقي للأدقّ فرصتَه حين يكون متاحاً،
 * وتنزل بأسوأ بحثٍ إلى ~٩ث. **والأخيرُ يبقى ١٤ث**: لا بديلَ بعده، وقطعُه مبكّراً يعني «لم أجد» بدل نتيجةٍ متأخّرة.
 */
const FALLBACK_AFTER_MS = 6_000;
/**
 * 🆕 M-32 (المراقب ١٠ ديسمبر، وافق خالد «نحسّن التعامل مع النفاد») — **النفادُ والضغطُ لا يُنهيان البحث من أوّل ردّ**.
 * سجلُّ الإنتاج (١٠–١١ ديسمبر): كلُّ بحثٍ بقي بلا جواب كان الأخيرُ فيه (`flash-lite`) ردّ 503 «ضغطٌ عالٍ، حاول لاحقاً» خلال ثانيةٍ
 * من فشل الأوّل — فانتهت السلسلةُ والمهلةُ لم تُستهلك. فـ:
 *  - **الأخيرُ يُعاد مرّةً** بعد وقفةٍ قصيرة إن ردّ 429 أو 5xx **سريعاً** (لا بعد مهلةٍ كاملة: من لم يُجب في ١٤ث لا يُنتظر مثلَها
 *    مرّةً ثانية، والوقفةُ تكسر عنقودَ الضغط اللحظيّ).
 *  - **نموذجٌ ردّ 429 (حصّتُه نفدت — وهي لكلِّ نموذجٍ على حدة) يُتخطّى دقيقةً** في هذه النسخة من الخادم: كلُّ بحثٍ بعده كان يطرق
 *    البابَ نفسَه ويُرفض قبل أن يصل إلى البديل. **والأخيرُ لا يُتخطّى أبداً** — سلسلةٌ فارغةٌ تعني «لم أجد» بلا محاولة.
 */
const COOL_AFTER_429_MS = 60_000;
const RETRY_PAUSE_MS = 1_500;
/** ردٌّ بعد هذا لا يُعاد: البحثُ انتظر أصلاً، وإعادتُه تمدّه فوق أسوأ زمنٍ كان (٦ + ١٤ث) */
const RETRY_IF_FAILED_WITHIN_MS = 4_000;
const coolUntil = new Map<string, number>();

type Attempt =
  | { ok: true; text: string }
  /** `next`: جرّب النموذجَ التالي · `noThinking`: أعِد بلا حقل التفكير · `stop`: المفتاحُ نفسُه مرفوض ·
   *  `status`: رمزُ HTTP إن وصل ردّ (لا مهلةَ ولا شبكة) */
  | { ok: false; then: "next" | "noThinking" | "stop"; status?: number };

/** M-32 — السلسلةُ بلا ما نفدت حصّتُه للتوّ، والأخيرُ باقٍ دائماً */
function fullChain(): string[] {
  const custom = process.env.GEMINI_MODEL?.trim();
  return [...new Set([...(custom ? [custom] : []), ...MODEL_CHAIN])];
}
function liveChain(): string[] {
  const models = fullChain();
  const now = Date.now();
  return models.filter((m, i) => i === models.length - 1 || (coolUntil.get(m) ?? 0) <= now);
}

/**
 * نموذجٌ واحدٌ من السلسلة بقواعده كلِّها: بلا تفكيرٍ إن رُفض الحقل (400)، وتخطٍّ دقيقةً بعد 429، وإعادةٌ واحدةٌ للأخير (M-32).
 * `onTry` يُنادى لكلِّ نداءٍ إلى Google (عدّادُ `try` في علامة البحث).
 */
async function askStep(model: string, last: boolean, key: string, prompt: string, ms: number, temperature: number, onTry?: () => void): Promise<Attempt> {
  let thinking = true;
  let retried = false;
  for (;;) {
    const t0 = Date.now();
    const got = await askModel(model, key, prompt, thinking, ms, temperature);
    onTry?.();
    if (got.ok) return got;
    if (got.then === "noThinking" && thinking) {
      thinking = false;
      continue;
    }
    const busy = got.status === 429 || (got.status ?? 0) >= 500;
    if (got.status === 429 && !last) coolUntil.set(model, Date.now() + COOL_AFTER_429_MS);
    if (last && busy && !retried && Date.now() - t0 < RETRY_IF_FAILED_WITHIN_MS) {
      retried = true;
      await new Promise((r) => setTimeout(r, RETRY_PAUSE_MS));
      continue;
    }
    return got;
  }
}

async function askModel(model: string, key: string, prompt: string, thinking: boolean, timeoutMs: number, temperature = 0.25): Promise<Attempt> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            /* حرارةٌ أدنى من السابق (0.4): الترشيح مهمّة دقّةٍ لا إنشاء،
               والارتفاع كان يولّد أسماءً قريبةً من الصحيح لا صحيحة */
            temperature,
            /* كان 1600 يومَ لم يكن تفكير؛ السقفُ الآن يسع التفكيرَ والجواب معاً */
            maxOutputTokens: 4096,
            ...(thinking ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
          },
        }),
        /* لا خبيئة: كل وصفٍ سؤالٌ جديد، وأجوبة النموذج ليست حقائق تُخبّأ */
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 240);
      console.error("[ai]", model, res.status, thinking ? "thinking" : "plain", body);
      if (res.status === 400 && thinking) return { ok: false, then: "noThinking" };
      if (res.status === 401 || res.status === 403) return { ok: false, then: "stop" };
      return { ok: false, then: "next", status: res.status };
    }
    const data = (await res.json()) as {
      candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const cand = data.candidates?.[0];
    const text = cand?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) {
      console.error("[ai]", model, "empty", cand?.finishReason ?? "no-candidate");
      return { ok: false, then: "next" };
    }
    return { ok: true, text };
  } catch (e) {
    console.error("[ai]", model, "threw", (e as Error)?.name ?? "error");
    return { ok: false, then: "next" };
  }
}

/**
 * 🆕 المهمّة ٣٧٩ — **أيُّ نموذجٍ أجاب وبكم محاولة** (بلاغُ mesho ١٢ نوفمبر: «بحث ال AI بطيء جداً»). السلسلةُ تنتقل
 * بصمتٍ إلى التالي عند الفشل، فبحثٌ أجابه الثاني دفع مهلةَ الأوّل كاملةً — وهذا لا يُرى في زمنٍ واحد. يُملأ ولا يُقرأ هنا.
 */
export interface AiAnswerInfo {
  /** ترتيبُ النموذج الذي أجاب في السلسلة (١ = الأوّل) · ٠ = لم يُجب أحد */
  model: number;
  /** كم نداءً خرج إلى Google (إعادةُ «بلا تفكير» نداءٌ ثانٍ) */
  tries: number;
}

/** `null` = المفتاح غير موجود (ميزة غير مفعّلة)؛ `[]` = فشل أو لا نتائج */
export async function aiSuggestTitles(
  description: string,
  taste: AiTaste = {},
  info?: AiAnswerInfo,
): Promise<AiCandidate[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  /* M-32 — `mdl` يبقى ترتيبَ النموذج في السلسلة الكاملة: تخطّي الأوّل لا يجعل البديلَ «الأوّل» في القياس */
  const all = fullChain();
  const models = liveChain();

  const ar = taste.locale !== "en";
  const lines: string[] = [
    "You are a world-class film and TV curator with encyclopedic knowledge, including Arabic, Turkish, Korean and Japanese productions.",
    "The user writes freely: a half-remembered plot, a mood, a comparison to another title, or a very specific wish.",
    "Return the 10 REAL titles that genuinely best answer them, ordered by how well they fit.",
    "Rules that matter:",
    "- Prefer precision over popularity: an obscure perfect match beats a famous near-miss.",
    /* 🆕 D-1260 — **نيّتان لا واحدة** (بلاغُ أحمد: «Anime has guy name luffy» أعاد أشباهَ ون بيس بلا ون بيس).
       القاعدةُ القديمة («إن سمّى عملاً فلا تُرجعه») صحيحةٌ للترشيح وخاطئةٌ للتعرّف، والنموذجُ عدّ اسمَ
       الشخصيّة تسميةً للعمل. حكمُ أحمد: «دامه بحث عنه لازم يطلع أوّل» — ولو كان في مكتبته أو شاهده. */
    "- First decide what the user wants:",
    "  (A) IDENTIFY — they describe ONE specific work to find out which it is: its plot, a scene, a character's name, an actor in a role, a half-remembered detail.",
    "  (B) RECOMMEND — they ask for something like a title they name, or describe a mood, a genre or a wish.",
    "- In case A the work they mean MUST be item 1, even if it is in their library or among the titles they rated. If two or three works plausibly fit, list them first by likelihood. Fill the rest with the closest matches.",
    "- In case B do NOT return the title they named; return what a fan of it would love next.",
    "- When unsure between A and B, treat it as A.",
    "- Mix eras and countries when it serves the request; never fill the list with sequels of one franchise.",
    "- Never invent a title. If unsure it exists on TMDB, drop it.",
  ];

  if (taste.loved?.length) {
    lines.push(
      `The user rated these highly — match this taste unless the request contradicts it: ${taste.loved.slice(0, 12).join(", ")}.`,
    );
  }
  if (taste.genres?.length) {
    lines.push(`Favourite genres: ${taste.genres.slice(0, 6).join(", ")}.`);
  }
  if (taste.exclude?.length) {
    lines.push(
      `Already in their library — do NOT suggest these as recommendations (this never removes the work identified in case A): ${taste.exclude.slice(0, 40).join(", ")}.`,
    );
  }

  lines.push(
    'Reply with a JSON array only (no commentary). Each item: {"title": "<English title as listed on TMDB>", "original": "<title in its original language and script, only if different>", "year": <first release year>, "type": "movie" | "tv" (anime series are "tv"), "reason": "<one short sentence, max 12 words, in ' +
      (ar ? "Arabic" : "English") +
      '>"}.',
    "",
    "User request:",
    description,
  );

  const prompt = lines.join("\n");
  for (const [i, model] of models.entries()) {
    const last = i === models.length - 1;
    const ms = last ? ATTEMPT_MS : FALLBACK_AFTER_MS;
    const got = await askStep(model, last, key, prompt, ms, 0.25, () => {
      if (info) info.tries += 1;
    });
    if (got.ok) {
      const parsed = parseCandidates(got.text);
      if (parsed.length) {
        if (info) info.model = all.indexOf(model) + 1;
        return parsed;
      }
      /* جوابٌ وصل ولم يُقرأ (JSON مقصوص أو قائمةٌ فارغة) — يُكتب ويُجرَّب التالي */
      console.error("[ai]", model, "unparsed", got.text.length);
      continue;
    }
    if (got.then === "stop") break;
  }
  return [];
}

/** قراءةٌ متسامحة: النموذج قد يلفّ الـJSON بأسوار كود رغم التعليمات */
function parseCandidates(text: string): AiCandidate[] {
  const cleaned = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(cleaned);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const out: AiCandidate[] = [];
  for (const item of raw) {
    if (out.length >= 12) break;
    if (typeof item !== "object" || item === null) continue;
    const o = item as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim().slice(0, 200) : "";
    if (!title) continue;
    const type = o.type === "tv" ? "tv" : "movie";
    const yearNum = Number(o.year);
    const year = Number.isInteger(yearNum) && yearNum > 1870 && yearNum < 2200 ? yearNum : undefined;
    const reason = typeof o.reason === "string" ? o.reason.trim().slice(0, 140) : undefined;
    const original = typeof o.original === "string" ? o.original.trim().slice(0, 200) : "";
    out.push({ title, original: original && original !== title ? original : undefined, year, type, reason: reason || undefined });
  }
  return out;
}

/**
 * 🆕 T683 — **نداءُ كتابةٍ عامّ يُرجع JSON** (كاتبُ أخبار لوبز، `lib/newsWriter.ts`): السلسلةُ نفسُها والمهلُ نفسُها، وحرارةٌ أعلى
 * لأنّ المطلوبَ هنا صياغةٌ متنوّعة لا أسماءٌ دقيقة — والدقّةُ يحرسها `core/newsCopy.checkCopy` بعده لا الحرارة.
 * `null` = لا مفتاح · `undefined` = لم يُجب نموذج.
 */
export async function aiWriteJson(prompt: string, temperature = 0.8): Promise<unknown | null | undefined> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const models = liveChain();
  for (const [i, model] of models.entries()) {
    const last = i === models.length - 1;
    const ms = last ? ATTEMPT_MS : FALLBACK_AFTER_MS + 4_000;
    const got = await askStep(model, last, key, prompt, ms, temperature);
    if (got.ok) {
      const cleaned = got.text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
      try {
        return JSON.parse(cleaned) as unknown;
      } catch {
        console.error("[ai]", model, "unparsed-json", got.text.length);
        continue;
      }
    }
    if (got.then === "stop") break;
  }
  return undefined;
}

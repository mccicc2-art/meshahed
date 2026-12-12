import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, PixelRatio, StyleSheet, View, useWindowDimensions, type ViewInstance } from "react-native";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import Reanimated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { mark } from "../perfMarks";
import { touchTarget } from "../touchTargets";
import { opening } from "./opening";

/**
 * ====== 🆕 D-1350 — أنميشنُ فتح التطبيق ======
 *
 * فكرةُ أحمد وتصميمُه (١١ أكتوبر، بمقطعَين ثمّ معاينتَين): «انميشن لوبز ثم يكبر ويختفي، مثل نظام دخول اكس و شاهد» —
 * «نستفيد ويتحمل التطبيق قبل الشخص لا يدخل». قراراتُه: في كلِّ فتحةٍ جديدة · ثانيتان · خلفيّةٌ سوداءُ وشعارٌ أبيضُ
 * دائماً (لا نسخةَ نهاريّة) · إن تأخّر التجهيزُ يثبت الشعارُ حتى يجهز بسقف خمس ثوانٍ · وصورةُ النظام عند الفتح
 * سوداءُ فارغة (`app.json`) كي لا يظهر الشعارُ ثمّ يختفي ثمّ يُرسم.
 *
 * **المراحل** (أزمنةُ المعاينة المعتمدة — 🆕 T943 قصّرها نحو الثلث، والأزمنةُ الجاريةُ في الثوابت تحت): سوادٌ ٠٫١ث ← الشعارُ يُرسم على مساره ٠٫٨٦ث ← يثبت ثلثَ ثانيةٍ على الأقلّ وحتى
 * تقول الشاشةُ تحته إنّها جاهزة (`opening.ready`) ← ينكمش إلى ٠٫٩ في ٠٫١٦ث ← يكبر إلى ١١ ضعفاً في ٠٫٤٢ث ويبهت **هو
 * وحده** على السواد ← ثمّ يبهت السوادُ في ٠٫١٥ث فتنكشف الشاشة.
 *
 * 🔴 D-1351 — **الشعارُ والشاشةُ لا يجتمعان في إطار** (تسجيلُ أحمد ١١ أكتوبر على 1.12.5: «ما عجبني تظهر الرئيسية
 * والشعار لسى ما راح»). كان الستارُ كلُّه — السوادُ والشعارُ معاً — يبهت في أثناء التكبير، وأغلبُ التكبير في آخره،
 * فرُئيت الرئيسيّةُ كاملةً وفوقها شعارٌ رماديٌّ بثلاثة أضعافٍ يذوب. الآن السوادُ معتمٌ حتى يغيب الشعار، ثمّ يبهت
 * وحده؛ ومنحنى التكبير أقلُّ تأخّراً (أُسّ ١٫٨ لا ٢٫٤) كي يُرى الشعارُ يكبر قبل أن يبهت.
 *
 * 🔑 **طبقتان لا رسمٌ حيّ**: الرسمُ صورةٌ متحرّكةٌ جاهزة (`loopz-open-draw.webp` — وصفةُ شاشة التجهيز D-1348 التي
 * ثبتت على الجهاز)، والتكبيرُ تحريكُ صورةٍ ثابتةٍ بضعف الدقّة (`loopz-mark-xl.png`) على خيط الواجهة. الطبقةُ الثابتةُ
 * تحلّ محلَّ المتحرّكة والشعارُ كاملٌ في الاثنتين (الملفّان من كِفافٍ واحد — `scripts/logo-draw/open.py`)، فلا يُرى
 * التبديل. ⚖️ بضعف الدقّة لا أكثر: تصغيرُ ٢:١ بالعتاد نظيفٌ والشعارُ ثابت، وما فوق الضعفين يلين وهو يبهت — ورسمُه متّجهاً في كلِّ إطار (`react-native-svg`) غيرُ مجرَّبٍ على المنصّتين.
 *
 * 🔑 **الساعةُ تبدأ من ظهور الصورة المتحرّكة لا من تركيبها** (`onDisplay`): تفكيكُها قد يتأخّر، ومؤقّتٌ يسبقها
 * يقطع الرسمَ قبل أن يكتمل. لم تُعلن ظهورَها في ٠٫٧ث (مفكِّكٌ تعثّر) ⇒ الشعارُ الثابتُ مباشرةً ويمضي.
 *
 * 🆕 T969 (خالد ١٢ ديسمبر، الخيارُ «A» على المعاينة ثمّ «نفذ») — **الخروجُ عبورٌ من حلقة الشعار، مثلُ دخول X**: «الطريقة اللي يقفل
 * فيها مهي موزونة مع الشعار» — خطٌّ رفيعٌ يُرسم بهدوء ثمّ كتلةٌ رماديّةٌ بأحد عشر ضعفاً تملأ الشاشة. الآن بعد الانكماش تحلّ «لوحةُ
 * العبور» (`loopz-gate.png`: حبرٌ أبيضُ وما حوله أسود وثقبا الحلقتين شفّافان، `scripts/logo-draw/gate.py`) محلَّ الشعار
 * والستار معاً في إطارٍ واحد، فتُرى الرئيسيّةُ من داخل الحلقتين؛ ثمّ تكبر إلى سبعين ضعفاً ومركزُ الحلقة اليمنى ينتقل إلى وسط
 * الشاشة حتى يملأها الثقب. الحبرُ يخفت إلى السواد في نصف العبور الثاني (لوحةٌ سوداءُ فوقه تظهر) فلا ومضةَ بياض. والرسمُ نفسُه
 * صار من زاوية الشعار إلى زاويته (`trace.py`). ⚖️ **بلا قناعٍ ولا مكتبةٍ جديدة** (بناءٌ أصليّ): الثقبُ شفافيّةُ صورة، والسوادُ
 * حولها أربعةُ مستطيلاتٍ تكبر معها. وتُعرض اللوحةُ بدقّة ملفّها (١٠٢٤ بكسلاً) لا بقياس الشعار، فالتكبيرُ من صورةٍ أكبر.
 *
 * ⚖️ **لا يحبس أحداً**: السقفُ خمسُ ثوانٍ من بدء العرض مهما قالت الشاشات، ومن أطفأ الحركةَ يرى الشعارَ ثابتاً ثمّ
 * يبهت. وإعادةُ تحميلٍ طلبها التطبيقُ (قلبُ اللغة) ليست فتحةً جديدة (`opening.skipped`).
 */
const BG = "#050505"; /* `backgroundColor` في `app.json` — لونُ صورة النظام عند الفتح */
const DRAW = require("../../assets/loopz-open-draw.webp");
const XL = require("../../assets/loopz-mark-xl.png");
const GATE = require("../../assets/loopz-gate.png");
const GATE_DARK = require("../../assets/loopz-gate-dark.png");
/** 🆕 T969 — مركزُ الحلقة اليمنى نسبةً إلى اللوحة (يطبعه `gate.py`) — منه يُعبر */
const HOLE_X = 0.7111;
const HOLE_Y = 0.5001;
/** أقصى تكبيرٍ للّوحة (نسبةً إلى الشعار): الثقبُ عندها أعرضُ من الشاشة وأطولُ منها */
const GATE_MAX = 70;

/* 🆕 T943 (البند ٩، أحمد ١٢ ديسمبر «٦٨ د») — **الأنميشنُ من ~٢٫٠ث إلى ~١٫٣ث، والشكلُ نفسُه**: القياسُ (٨–١٢ ديسمبر) رأى الرئيسيّةَ
   ترسم محفوظَها في ٠٫٤ث (آيفون) و٠٫٦ث (أندرويد) ثمّ تنتظر خلف الشعار حتى `open.hide` = ٢٫١ث / ٢٫٤ث في الوسيط — فالستارُ هو
   أطولُ ما في الفتح البارد لا الشبكة. كلُّ مرحلةٍ أقصرُ بنسبةٍ متقاربة فيبقى الإيقاعُ نفسُه: الرسمُ ٨٦٠ ⇐ ٥٢٠ms (الملفُّ المتحرّكُ
   أُعيد توقيتُه بالإطارات نفسِها، إطارٌ كلَّ ٢٠ms)، والثباتُ والانكماشُ والتكبيرُ والانكشافُ بنحو الثلثين */
const LEAD_MS = 60;
const DRAW_MS = 520;
/** التبديلُ إلى الطبقة الثابتة بعد اكتمال الرسم بهذا الهامش (المتحرّكةُ ثابتةٌ على إطارها الأخير منذ اكتماله) */
const SWAP_AFTER_MS = 80;
const HOLD_MS = 120;
const DIP_MS = 120;
/** 🆕 T969 — العبورُ كلُّه: لا انكشافَ بعده، الثقبُ يملأ الشاشة */
const ZOOM_MS = 420;
const CAP_MS = 5000;
const DISPLAY_WAIT_MS = 700;
const DIP = 0.92;
const GROW = Math.log(GATE_MAX / DIP);
/** حبرُ الشعار ٤٣١ من لوحةٍ ٥١٢، ويُعرض بثلث عرض الشاشة (كما في المعاينة) */
const INK = 431 / 512;

type Phase = "lead" | "draw" | "still" | "gone";

export function Opening({ start }: { start: boolean }) {
  const { width, height } = useWindowDimensions();
  /* 🆕 D-1463 — إعادةُ تحميلٍ طلبها التطبيقُ (قلبُ اللغة) كانت بلا ستار: سوادٌ ودوّارٌ ووميضٌ حتى تُرسم الرئيسيّة. الآن الشعارُ
     الثابتُ من أوّل إطار («هادئ»: بلا رسمٍ ولا تكبير)، ويبهت حين تجهز الشاشةُ تحته */
  /* 🆕 T943 («٦٨ د») — **عودةٌ قريبة = الستارُ الهادئ**: فُتح التطبيقُ خلال ٣٠ دقيقةً من آخر استعمال (`opening.recent()`) ⇒ الشعارُ
     ثابتٌ ويبهت حين تجهز الشاشة، بلا رسمٍ ولا تكبير — الرسمُ الكاملُ لأوّل فتحةٍ بعد غياب */
  const calm = opening.skipped() || opening.recent();
  const [phase, setPhase] = useState<Phase>(() => (calm ? "still" : "lead"));
  const quiet = useRef(calm);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [reduced, setReduced] = useState(false);
  const reducedRef = useRef(false);
  /** لحظةُ بدء العرض (بعد زوال صورة النظام) — منها السقفُ والقياس */
  const t0 = useRef(0);
  const leaving = useRef(false);
  /** 🆕 T969 — لوحتا العبور ظهرتا (`onDisplay`) — شرطُ خروج العبور */
  const gateShown = useRef(false);
  const gateSeen = useRef(0);
  /** 🆕 T969 — طلبُ الستار قبل إعادة التحميل (`onCover`) يُنزل لوحةَ العبور */
  const [covered, setCovered] = useState(false);
  const drawing = useRef(false);
  /* المتحرّكةُ تبقى لحظةً تحت الثابتة ثمّ تُنزع: بقاؤها حتى التكبير يترك شعاراً صغيراً ثابتاً تحت الذي يكبر */
  const [drawUp, setDrawUp] = useState(() => !calm);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(
    () => () => {
      for (const t of timers.current) clearTimeout(t);
    },
    [],
  );

  const dip = useSharedValue(1);
  const zoom = useSharedValue(0);
  const fade = useSharedValue(1);
  /** ٠: الشعارُ على الستار · ١: لوحةُ العبور وحدَها (الستارُ شفّاف) */
  const gate = useSharedValue(0);

  const gone = useCallback((why: string) => {
    /* الحزامُ ونداءُ نهاية الحركة قد يصلان معاً (عودةٌ من الخلفيّة) — يُقاس ويُغلق مرّةً */
    if (phaseRef.current === "gone") return;
    phaseRef.current = "gone";
    /* `calm=1`: الستارُ الهادئ (عودةٌ قريبة أو إعادةُ تحميل) — يُفصل عن الفتح الكامل في القياس */
    mark("open.hide", Date.now() - t0.current, quiet.current ? { why, calm: 1 } : { why });
    setPhase("gone");
  }, []);

  /** الخروج: مرّةً واحدة، والشعارُ كاملٌ على الشاشة */
  const leave = useCallback(
    (why: string) => {
      if (leaving.current || phaseRef.current === "gone") return;
      leaving.current = true;
      /* 🆕 T969 — لوحةُ العبور لم تُعرض بعد (مفكِّكٌ تأخّر) ⇒ الخروجُ الهادئ: ستارٌ شفّافٌ ولوحةٌ لم تُرسم يكشفان الشاشةَ دفعةً */
      if (reducedRef.current || quiet.current || !gateShown.current) {
        fade.value = withTiming(0, { duration: 200 }, (done) => {
          if (done) runOnJS(gone)(why);
        });
        return;
      }
      dip.value = withTiming(DIP, { duration: DIP_MS, easing: Easing.inOut(Easing.quad) });
      /* 🆕 T969 — بعد الانكماش: اللوحةُ تحلّ محلَّ الشعار والستار في إطارٍ واحد (`gate`) ثمّ تكبر — والثقبُ يكشف ما تحته */
      gate.value = withDelay(DIP_MS, withTiming(1, { duration: 0 }));
      zoom.value = withDelay(
        DIP_MS,
        withTiming(1, { duration: ZOOM_MS, easing: Easing.linear }, (done) => {
          if (done) runOnJS(gone)(why);
        }),
      );
      /* حزام: إن لم يُبلَّغ انتهاءُ الحركة (التطبيقُ ذهب للخلفيّة في أثنائها) لا يبقى الستار */
      later(() => {
        if (phaseRef.current !== "gone") gone(why);
      }, DIP_MS + ZOOM_MS + 400);
    },
    [dip, zoom, gate, fade, gone, later],
  );

  /** الشعارُ كاملٌ وثابت ⇒ يُنتظر الحدُّ الأدنى للثبات ثمّ جاهزيّةُ الشاشة (أو السقف) */
  const settle = useCallback(() => {
    if (phaseRef.current !== "draw" && phaseRef.current !== "lead") return;
    setPhase("still");
    later(() => setDrawUp(false), 100);
    later(() => {
      const off = opening.onReady(() => leave("ready"));
      const left = CAP_MS - (Date.now() - t0.current);
      later(() => {
        off();
        leave("cap");
      }, Math.max(0, left));
    }, reducedRef.current ? 400 : HOLD_MS);
  }, [later, leave]);

  /* 🆕 D-1463 — الستارُ الهادئ: من أوّل إطارٍ حتى تجهز الشاشة (أو السقف)، ثمّ يبهت */
  useEffect(() => {
    if (!quiet.current) return;
    t0.current = Date.now();
    const off = opening.onReady(() => leave("ready"));
    const cap = setTimeout(() => leave("cap"), CAP_MS);
    return () => {
      off();
      clearTimeout(cap);
    };
  }, [leave]);
  /* 🆕 D-1463 — طلبُ الستار قبل إعادة التحميل: يعود الشعارُ الثابتُ فوق كلِّ شيء ولا يُغادر (التطبيقُ يُهدم تحته) */
  useEffect(
    () =>
      opening.onCover(() => {
        leaving.current = true;
        quiet.current = true;
        /* 🆕 T969 — بعد عبورٍ اكتمل تبقى قيمُه (اللوحةُ مكبَّرةٌ والستارُ شفّاف): تُصفَّر فيعود السوادُ والشعار */
        cancelAnimation(gate);
        cancelAnimation(zoom);
        cancelAnimation(dip);
        gate.value = 0;
        zoom.value = 0;
        dip.value = 1;
        setCovered(true);
        fade.value = 1;
        setDrawUp(false);
        setPhase("still");
      }),
    [fade, gate, zoom, dip],
  );

  /* بدءُ العرض: بعد أن تزول صورةُ النظام */
  useEffect(() => {
    if (!start || phaseRef.current !== "lead" || t0.current) return;
    t0.current = Date.now();
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((on) => {
        if (!alive) return;
        if (on) {
          reducedRef.current = true;
          setReduced(true);
          settle();
          return;
        }
        later(() => {
          if (phaseRef.current !== "lead") return;
          setPhase("draw");
          /* الصورةُ المتحرّكةُ لم تُعلن ظهورَها ⇒ الثابتةُ ويمضي */
          later(() => {
            if (phaseRef.current === "draw" && !drawing.current) settle();
          }, DISPLAY_WAIT_MS);
        }, LEAD_MS);
      });
    return () => {
      alive = false;
    };
  }, [start, later, settle]);

  /** 🆕 T969 — اللوحتان كلتاهما ظهرتا ⇒ العبورُ ممكن */
  const onGateShown = useCallback(() => {
    gateSeen.current += 1;
    if (gateSeen.current >= 2) gateShown.current = true;
  }, []);

  /** الصورةُ المتحرّكةُ ظهرت: رسمُها يأخذ `DRAW_MS`، ثمّ إطارُها الأخير (الشعارُ كاملاً) ثابتٌ ثانيةً ونصفاً */
  const onDrawShown = useCallback(() => {
    if (drawing.current) return;
    drawing.current = true;
    later(settle, DRAW_MS + SWAP_AFTER_MS);
  }, [later, settle]);

  /* السوادُ: معتمٌ حتى العبور، ويغيب حين تحلّ اللوحة (سوادُها يحيط بالثقب)؛ و`fade` للستار الهادئ */
  const sheet = useAnimatedStyle(() => ({ opacity: fade.value, backgroundColor: gate.value > 0.5 ? "transparent" : BG }));
  /* الشعارُ الثابت: ينكمش ثمّ يغيب في إطار حلول اللوحة */
  const big = useAnimatedStyle(() => ({ opacity: gate.value > 0.5 ? 0 : 1, transform: [{ scale: 0.5 * dip.value }] }));
  /* 🆕 T969 — اللوحة: تكبر (تسارعٌ ‎p^2.3‎) ومركزُ الحلقة اليمنى يصل وسطَ الشاشة في أوّل ٦٠٪ من العبور */
  const box = Math.round(width / 3 / INK);
  /** اللوحةُ تُعرض بدقّة ملفّها: ١٠٢٤ بكسلاً بنقاط الشاشة — والتكبيرُ نسبةً إلى الشعار */
  const G = 1024 / PixelRatio.get();
  const gateStyle = useAnimatedStyle(() => {
    const p = zoom.value;
    const q = Math.pow(p, 2.3);
    const s = DIP * Math.exp(GROW * q);
    const m = Math.min(1, p * 1.6);
    const k = m < 0.5 ? 2 * m * m : 1 - Math.pow(-2 * m + 2, 2) / 2;
    const size = box * s;
    return {
      opacity: gate.value > 0.5 ? 1 : 0,
      transform: [{ translateX: -(HOLE_X - 0.5) * size * k }, { translateY: -(HOLE_Y - 0.5) * size * k }, { scale: size / G }],
    };
  });
  /* الحبرُ يخفت إلى السواد في نصف العبور الثاني */
  const inkOut = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, (zoom.value - 0.45) / 0.4)) }));

  /* 🩺 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٢أ) — الستارُ يملأ الشاشةَ ويقبل اللمسَ ما دام مركَّباً: يُسجَّل هدفاً حتى «gone» */
  const sheetRef = useRef<ViewInstance>(null);
  useEffect(() => touchTarget("opn", (cb) => sheetRef.current?.measureInWindow(cb), () => phaseRef.current !== "gone"), []);

  if (phase === "gone") return null;
  /* صندوقُ اللوحة (`box` فوق): حبرُ الشعار بثلث العرض؛ والطبقةُ الثابتةُ ضعفُه مصغَّرةً إلى النصف */
  const still = phase === "still";
  /** السوادُ حول اللوحة: يغطّي الشاشةَ وهي في أصغر قياسها */
  const E = Math.ceil((3 * Math.max(width, height) * G) / box);
  return (
    <Reanimated.View ref={sheetRef} style={[StyleSheet.absoluteFill, { backgroundColor: BG, alignItems: "center", justifyContent: "center" }, sheet]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <StatusBar style="light" />
      {(phase === "draw" || still) && drawUp && !reduced ? (
        <Image source={DRAW} style={{ position: "absolute", width: box, height: box, left: (width - box) / 2, top: (height - box) / 2 }} contentFit="contain" autoplay cachePolicy="memory" onDisplay={onDrawShown} onError={() => settle()} />
      ) : null}
      {/* الثابتةُ تُركَّب مع الرسم (تُفكَّك صورتُها في أثنائه) وتُرى حين يكتمل */}
      {phase === "draw" || still ? (
        <Reanimated.View style={{ position: "absolute", width: box * 2, height: box * 2, left: (width - box * 2) / 2, top: (height - box * 2) / 2, opacity: still ? 1 : 0 }}>
          <Reanimated.View style={[{ width: box * 2, height: box * 2 }, big]}>
            <Image source={XL} style={{ width: box * 2, height: box * 2 }} contentFit="contain" />
          </Reanimated.View>
        </Reanimated.View>
      ) : null}
      {/* 🆕 T969 — لوحةُ العبور: مركَّبةٌ من أوّل الرسم (تُفكَّك صورتاها في أثنائه) ومخفيّةٌ حتى تحلّ محلَّ الشعار */}
      {(phase === "draw" || still) && !reduced && !calm && !covered ? (
        <Reanimated.View pointerEvents="none" style={[{ position: "absolute", width: G, height: G, left: (width - G) / 2, top: (height - G) / 2 }, gateStyle]}>
          <View style={{ position: "absolute", left: -E, right: -E, top: -E, height: E + 1, backgroundColor: BG }} />
          <View style={{ position: "absolute", left: -E, right: -E, bottom: -E, height: E + 1, backgroundColor: BG }} />
          <View style={{ position: "absolute", left: -E, top: 0, bottom: 0, width: E + 1, backgroundColor: BG }} />
          <View style={{ position: "absolute", right: -E, top: 0, bottom: 0, width: E + 1, backgroundColor: BG }} />
          <Image source={GATE} style={{ width: G, height: G }} contentFit="contain" onDisplay={onGateShown} />
          <Reanimated.View style={[StyleSheet.absoluteFill, inkOut]}>
            <Image source={GATE_DARK} style={{ width: G, height: G }} contentFit="contain" onDisplay={onGateShown} />
          </Reanimated.View>
        </Reanimated.View>
      ) : null}
    </Reanimated.View>
  );
}

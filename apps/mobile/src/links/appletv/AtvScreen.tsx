import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../../state";
import { Text } from "../../ui";
import { Icon } from "../../icons";
import { LinkingCover, PlatformScreen, type PlatformDriver, type PlatformLoginProps } from "../netflix/NetflixScreen";
import { mark } from "../../perfMarks";
import { ATV_HOME, AtvWeb, type AtvPageState, type AtvReady, type AtvSeen, type AtvWebRef } from "./bridge";
import { buildAtv, clearAtvLocal, linkAtv, readAtv, readAtvLocal, unlinkAtv, useAtvAdded, writeAtvLocal, clearAtvRead, stashAtvRead } from "./sync";
import { requestAtvSignOut, requestAtvSync, useAtvSync } from "./AtvSyncHost";

/**
 * ====== 🆕 صفحةُ Apple TV — صفحةُ المنصّة نفسُها (`PlatformScreen`) بما يخصّ Apple TV (المهمّة ٦٥٢) ======
 * الموافقة ⇐ صفحةُ Apple TV نفسُها كاملةَ الشاشة (الدخولُ عند Apple بزرّها «Sign In») ⇐ مدارُ الربط يقرأ ⇐ سؤالُ الاستيراد.
 * لا ملفّاتِ مشاهدةٍ في Apple TV على الويب (قيس S0: الحسابُ وحدَه) — فلا خطوةَ اختيار.
 */
export function AtvScreen() {
  const { t } = useApp();
  const drv = useMemo<PlatformDriver>(
    () => ({
      platform: "appletv",
      name: t.appletvName,
      useSync: useAtvSync,
      requestSync: requestAtvSync,
      requestSignOut: requestAtvSignOut,
      readLocal: readAtvLocal,
      writeLocal: writeAtvLocal,
      clearLocal: clearAtvLocal,
      link: linkAtv,
      unlink: unlinkAtv,
      useAdded: useAtvAdded,
      Login: AtvLogin,
      str: {
        consentLead: t.appletvConsentLead,
        consent1Title: t.appletvConsent1Title,
        consent1Sub: t.appletvConsent1Sub,
        continue_: t.appletvContinue,
        importLaterNote: t.appletvImportLaterNote,
        stoppedSub: t.appletvStoppedSub,
        profileSub: t.appletvProfileSub,
        added: t.appletvAdded,
      },
    }),
    [t],
  );
  return <PlatformScreen drv={drv} />;
}

/** كلمةٌ يقبلها القياس (`[\w.-]{1,16}`): المسارُ والمضيفُ بلا رموزٍ أخرى */
const word = (v: string) => v.replace(/[^\w.-]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 16) || "-";
/** ما رآه السكربت كلمةً للقياس: ترويسات · حساب · زرُّ الدخول · من أين جاء الحساب */
const seenWord = (s: AtvSeen | null) => (s ? word(`h${s.h}u${s.u}b${s.b}g${s.g ?? 0}.${s.src}`) : "-");

/**
 * صفحةُ دخول Apple TV كاملةَ الشاشة. تُفتح على الرئيسية ليدخل صاحبُ الجلسة القائمة مباشرةً، ومَن ظهرت له بلا دخولٍ يضغط «Sign In» في
 * الصفحة نفسِها. ⚠️ **لم يُجرَّب دخولُ Apple ID داخل متصفّح الجوّال**: كلُّ حالٍ جديدةٍ علامةُ قياسٍ بنوع `appletv.login` (ما رآه السكربت
 * والمسار)، وكلُّ موقعٍ غريبٍ مرّت به الصفحةُ علامةُ `foreign` — التجربةُ الأولى على الهاتف تقول أين وقف.
 */
function AtvLogin({ d, onClose, onFound }: PlatformLoginProps) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const web = useRef<AtvWebRef>(null);
  const done = useRef(false);
  const [cover, setCover] = useState(false);
  const started = useRef(Date.now());
  const note = useCallback((result: string, extra: Record<string, string | number> = {}) => {
    mark("nfx.sync", Math.max(0, Date.now() - started.current), { kind: "appletv.login", result, ...extra });
  }, []);

  /* 🆕 T927 — **نافذةُ الدخول وحدَها، لا صفحةُ Apple** (خالد ١١ ديسمبر بفيديو: «المفترض مباشرة لصفحة تسجيل الدخول ولا يقدر يتصفح في
     تطبيقهم»): النافذةُ مغطّاةٌ بمدار الربط من فتحها — الغطاءُ نفسُه في Disney+ (T665) — ويُرفع حين تظهر نافذةُ الدخول وحدَها (`g`).
     وزرُّ «Sign In» يُضغط ثمّ يُعاد كلَّ ثانيتين ونصف حتى تظهر (علامةُ ١١ ديسمبر: ضُغط مرّةً قبل أن تجهز الصفحة فلم تظهر، ولم يُعَد).
     أغلقها العضو بلا دخول ⇐ يعود الغطاءُ ويُضغط من جديد. سقفٌ: ستُّ ضغطات، وخمسَ عشرةَ ثانيةً للغطاء ثمّ يُرفع عمّا هو موجود والعلامةُ تقول */
  const [veil, setVeil] = useState(true);
  const veilOn = useRef(true);
  const veilTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lift = useCallback(
    (why2: string) => {
      if (veilTimer.current) clearTimeout(veilTimer.current);
      veilTimer.current = null;
      if (!veilOn.current || done.current) return;
      veilOn.current = false;
      setVeil(false);
      note("veil", { why: why2 });
    },
    [note],
  );
  const cover_ = useCallback(() => {
    if (!veilOn.current) {
      veilOn.current = true;
      setVeil(true);
    }
    if (veilTimer.current) clearTimeout(veilTimer.current);
    /* 🆕 T944 — ثماني ثوانٍ لا خمسَ عشرة: أطولُ منها تبدو تعليقاً (خالد ١٢ ديسمبر: «يقول إني قاعد أربط ويعلق») */
    veilTimer.current = setTimeout(() => lift("time"), 8_000);
  }, [lift]);
  const latest = useRef<{ seen: AtvSeen | null; path: string }>({ seen: null, path: "" });
  const press = useRef<{ n: number; timer: ReturnType<typeof setTimeout> | null; dlg: boolean }>({ n: 0, timer: null, dlg: false });
  const tryPress = useCallback(() => {
    const g = press.current;
    g.timer = null;
    const s = latest.current.seen;
    if (done.current || g.n >= 6 || !s || (s.g ?? 0) > 0 || s.u === 1 || s.b !== 1) return;
    /* 🆕 T944 — ثواني الغطاء الثماني تُعدّ من أوّل ضغطة لا من فتح الشاشة: قبلها تحميلُ الصفحة وأربعُ ثوانٍ لـ«خرجت» (المراجعة) */
    if (g.n === 0) cover_();
    g.n += 1;
    note("signin", { count: g.n });
    web.current?.signin(latest.current.path);
    g.timer = setTimeout(tryPress, 2_500);
  }, [note, cover_]);
  useEffect(() => {
    cover_();
    const g = press.current;
    return () => {
      if (veilTimer.current) clearTimeout(veilTimer.current);
      if (g.timer) clearTimeout(g.timer);
    };
  }, [cover_]);

  /* نافذةُ الدخول أمام العضو (رآها النبضُ أو ردّت الصفحةُ الضغطة): لا ضغطَ فوقها، والغطاءُ يُرفع */
  const onDialog = useCallback(() => {
    const g = press.current;
    g.dlg = true;
    if (g.timer) clearTimeout(g.timer);
    g.timer = null;
    lift("dlg");
  }, [lift]);

  const onPageState = useCallback(
    (s: AtvPageState, path: string, seen: AtvSeen | null) => {
      if (done.current) return;
      note(s, { why: seenWord(seen), go: word(path) });
      latest.current = { seen, path };
      const g = press.current;
      if ((seen?.g ?? 0) > 0) {
        onDialog();
        return;
      }
      /* الضغطُ على «خرجت» وحدَها — وهي بعد أربع ثوانٍ متّصلةٍ بلا حساب (`atvBootScript`): بعد دخولٍ ناجحٍ تعيد Apple تحميلَ الصفحة
         فيظهر الزرُّ لحظةً قبل الحساب، ولا يُعاد فتحُ الدخول فوق جلسةٍ قائمة (المراجعة) */
      if (s !== "signed-out" || !seen || seen.b !== 1 || seen.u !== 0) return;
      /* أُغلقت نافذةُ الدخول ولا حساب ⇐ الغطاءُ يعود والضغطُ من جديد بثلاث ضغطاتٍ أخرى؛ انتهت الضغطاتُ ⇐ لا غطاءَ بلا شيءٍ تحته */
      if (g.dlg) {
        g.dlg = false;
        if (g.n >= 6) g.n = 3;
        cover_();
      }
      if (!g.timer && g.n < 6) g.timer = setTimeout(tryPress, 600);
    },
    [note, onDialog, cover_, tryPress],
  );

  const onReady = useCallback(
    (r: AtvReady, _path: string, seen: AtvSeen | null) => {
      if (done.current) return;
      done.current = true;
      /* لا قياسَ «غطاء» ولا ضغطَ بعد الجاهزيّة (المراجعة) */
      if (veilTimer.current) clearTimeout(veilTimer.current);
      if (press.current.timer) clearTimeout(press.current.timer);
      press.current.timer = null;
      note("ready", { why: seenWord(seen) });
      setCover(true);
      onFound(r.name, async () => {
        clearAtvRead();
        const read = await readAtv(web.current as AtvWebRef, () => false);
        if (!read || read === "auth") {
          note("count", { why: read === "auth" ? "auth" : web.current?.why() || "-" });
          return { episodes: 0, movies: 0 };
        }
        /* 🆕 T659 — ما قُرئ هنا هو ما يُستورد: نافذةُ الدخول فيها حسابُ العضو يقيناً */
        stashAtvRead(read);
        const b = buildAtv(read, null, {});
        return { episodes: b.records.filter((x) => x.kind === "ep-name").length, movies: b.records.filter((x) => x.kind === "movie-name").length };
      });
    },
    [onFound, note],
  );

  return (
    <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <Pressable onPress={onClose} hitSlop={8} accessibilityLabel={t.closeLabel} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={18} color={tokens.muted} />
        </Pressable>
        <Text size={13} muted style={{ flex: 1, lineHeight: 18 }}>{cover || veil ? "" : t.appletvLoginHint}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <AtvWeb
          ref={web}
          url={ATV_HOME}
          mode="visible"
          onReady={onReady}
          onPageState={onPageState}
          onSocialBlocked={() => note("social")}
          onPressed={(ok) => {
            note("pressed", { why: ok === 1 ? "yes" : ok === 2 ? "dlg" : ok === 0 ? "no" : "noscript" });
            /* 🆕 T944 — الصفحةُ ردّت الضغطة لأنّ نافذةَ الدخول أمام العضو: يُرفع الغطاءُ ويتوقّف الضغط */
            if (ok === 2) onDialog();
          }}
          onForeign={(host) => note("foreign", { src: word(host) })}
        />
        {cover ? <LinkingCover d={d} platform="appletv" reading /> : veil ? <LinkingCover d={d} platform="appletv" reading={false} /> : null}
      </View>
    </View>
  );
}

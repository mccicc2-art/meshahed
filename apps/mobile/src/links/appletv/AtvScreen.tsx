import React, { useCallback, useMemo, useRef, useState } from "react";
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
const seenWord = (s: AtvSeen | null) => (s ? word(`h${s.h}u${s.u}b${s.b}.${s.src}`) : "-");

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

  /* 🆕 صفحةُ الدخول مباشرةً (أحمد ٣٠ نوفمبر بتسجيلٍ: «المفترض يفتح مباشرة صفحة تسجيل الدخول … كل ما تنزل ربط جديد تغلط نفس الغلط»):
     ظهر زرُّ الدخول في صفحة المنصّة ولا حساب ⇐ يضغطه لوبز بعد لحظة. مرّةً لكلِّ صفحة (لا يُضغط ثانيةً فوق نافذة الدخول وهي مفتوحة)،
     وثلاثاً على الأكثر — قاعدةٌ لكلِّ منصّةٍ تُربط بمتصفّح التطبيق (كبرايم، R337) */
  const pressed = useRef<{ n: number; paths: Set<string> }>({ n: 0, paths: new Set() });
  const pressSignIn = useCallback(
    (path: string) => {
      const g = pressed.current;
      if (done.current || g.n >= 3 || g.paths.has(path)) return;
      g.n += 1;
      g.paths.add(path);
      note("signin", { count: g.n });
      setTimeout(() => {
        if (!done.current) web.current?.signin(path);
      }, 1200);
    },
    [note],
  );

  const onPageState = useCallback(
    (s: AtvPageState, path: string, seen: AtvSeen | null) => {
      if (done.current) return;
      note(s, { why: seenWord(seen), go: word(path) });
      if (seen && seen.b === 1 && seen.u === 0) pressSignIn(path);
    },
    [note, pressSignIn],
  );

  const onReady = useCallback(
    (r: AtvReady, _path: string, seen: AtvSeen | null) => {
      if (done.current) return;
      done.current = true;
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
        <Text size={13} muted style={{ flex: 1, lineHeight: 18 }}>{cover ? "" : t.appletvLoginHint}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <AtvWeb
          ref={web}
          url={ATV_HOME}
          mode="visible"
          onReady={onReady}
          onPageState={onPageState}
          onSocialBlocked={() => note("social")}
          onPressed={(ok) => note("pressed", { why: ok === 1 ? "yes" : ok === 0 ? "no" : "noscript" })}
          onForeign={(host) => note("foreign", { src: word(host) })}
        />
        {cover ? <LinkingCover d={d} platform="appletv" reading /> : null}
      </View>
    </View>
  );
}

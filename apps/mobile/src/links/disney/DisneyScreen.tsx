import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../../state";
import { Text } from "../../ui";
import { Icon } from "../../icons";
import { LinkingCover, PlatformScreen, type PlatformDriver, type PlatformLoginProps } from "../netflix/NetflixScreen";
import { mark } from "../../perfMarks";
import { DISNEY_HOME, DisWeb, type DisPageState, type DisReady, type DisSeen, type DisWebRef } from "./bridge";
import { buildDis, clearDisLocal, linkDis, readDis, readDisLocal, clearDisRead, stashDisRead, unlinkDis, useDisAdded, writeDisLocal } from "./sync";
import { requestDisSignOut, requestDisSync, useDisSync } from "./DisSyncHost";

/**
 * ====== 🆕 صفحةُ Disney+ — صفحةُ المنصّة نفسُها (`PlatformScreen`) بما يخصّ Disney+ (المهمّة ٦٥٤) ======
 * الموافقة ⇐ صفحةُ Disney+ نفسُها كاملةَ الشاشة (الدخولُ عند Disney بزرّها «تسجيل الدخول») ⇐ اختيارُ الملفّ في صفحة Disney+ ⇐ مدارُ
 * الربط يقرأ ⇐ سؤالُ الاستيراد.
 */
export function DisneyScreen() {
  const { t } = useApp();
  const drv = useMemo<PlatformDriver>(
    () => ({
      platform: "disney",
      name: t.disneyName,
      useSync: useDisSync,
      requestSync: requestDisSync,
      requestSignOut: requestDisSignOut,
      readLocal: readDisLocal,
      writeLocal: writeDisLocal,
      clearLocal: clearDisLocal,
      link: linkDis,
      unlink: unlinkDis,
      useAdded: useDisAdded,
      Login: DisLogin,
      str: {
        consentLead: t.disneyConsentLead,
        consent1Title: t.disneyConsent1Title,
        consent1Sub: t.disneyConsent1Sub,
        continue_: t.disneyContinue,
        importLaterNote: t.disneyImportLaterNote,
        stoppedSub: t.disneyStoppedSub,
        profileSub: t.disneyProfileSub,
        added: t.disneyAdded,
      },
    }),
    [t],
  );
  return <PlatformScreen drv={drv} />;
}

/** كلمةٌ يقبلها القياس (`[\w.-]{1,16}`): المسارُ والمضيفُ بلا رموزٍ أخرى */
const word = (v: string) => v.replace(/[^\w.-]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 16) || "-";
/** ما رآه السكربت كلمةً للقياس: صفحةٌ مرسومة · زرُّ الدخول · «مَن يشاهد؟» */
const seenWord = (s: DisSeen | null) => (s ? `p${s.pg}b${s.b}k${s.k}` : "-");

/**
 * صفحةُ دخول Disney+ كاملةَ الشاشة. تُفتح على الرئيسية ليدخل صاحبُ الجلسة القائمة مباشرةً، ومَن ظهرت له بلا دخولٍ يضغط «تسجيل الدخول» في
 * الصفحة نفسِها، ثمّ يختار ملفّه في «مَن يشاهد؟» من الموقع. ⚠️ **لم يُجرَّب الدخولُ داخل متصفّح الجوّال**: كلُّ حالٍ جديدةٍ علامةُ قياسٍ بنوع `disney.login` (ما رآه السكربت
 * والمسار)، وكلُّ موقعٍ غريبٍ مرّت به الصفحةُ علامةُ `foreign` — التجربةُ الأولى على الهاتف تقول أين وقف.
 */
function DisLogin({ why, d, onClose, onFound }: PlatformLoginProps) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const web = useRef<DisWebRef>(null);
  const done = useRef(false);
  const [cover, setCover] = useState(false);
  const [social, setSocial] = useState(false);
  const started = useRef(Date.now());
  const note = useCallback((result: string, extra: Record<string, string | number> = {}) => {
    mark("nfx.sync", Math.max(0, Date.now() - started.current), { kind: "disney.login", result, ...extra });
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

  /* 🆕 T660/T661 — «غيّر الملف» (تسجيلا أحمد ٣٠ نوفمبر: قرأ الملفَّ نفسَه مباشرة، ثمّ `/profiles` أعاده إلى الرئيسيّة بلا سؤال): الداخلُ
     بملفّه لا يُقبل حتى تُرى «مَن يشاهد؟» بنصّها — من داخل الموقع، وإلّا بخروجٍ ودخول */
  const accept = useRef<(r: DisReady, seen: DisSeen | null) => void>(() => undefined);
  const gate = useRef<{ asked: boolean; seen: boolean; answered: boolean; dog: ReturnType<typeof setTimeout> | null; last: { r: DisReady; seen: DisSeen | null } | null }>({ asked: false, seen: false, answered: false, dog: null, last: null });
  useEffect(() => () => {
    if (gate.current.dog) clearTimeout(gate.current.dog);
  }, []);
  /* جوابُ فتح «مَن يشاهد؟» — مرّةً واحدة: فُتحت ⇐ الجاهزيّةُ التالية اختيارُه. لم تُفتح في ثماني ثوانٍ (أو لم يُجب السكربتُ في ١٢) ⇐ يُكمل
     بملفّه الحاليّ، والعلامةُ تقول أين وقفت الصفحة. 🆕 T662 — لا خروجَ من الحساب (أحمد: «ليش سجل خروج؟») */
  const profDone = useCallback(
    (how: number, path = "") => {
      const g = gate.current;
      if (g.answered || done.current) return;
      g.answered = true;
      if (g.dog) clearTimeout(g.dog);
      g.seen = true;
      note("picker", { why: how > 0 ? `h${how}` : how === 0 ? "nogate" : "dog", go: word(path) });
      if (how <= 0 && g.last) accept.current(g.last.r, g.last.seen);
    },
    [note],
  );

  const onPageState = useCallback(
    (s: DisPageState, path: string, seen: DisSeen | null) => {
      if (done.current) return;
      /* «مَن يشاهد؟» بنصّها (`k` = ٢) تكفي أينما ظهرت — بعد دخولٍ طبيعيٍّ أيضاً */
      if (seen?.k === 2) {
        /* ظهرت «مَن يشاهد؟»: الجوابُ وصل — الحارسُ لا يقبل الملفَّ القديم وهي مفتوحة (المراجعة) */
        gate.current.seen = true;
        gate.current.answered = true;
        if (gate.current.dog) clearTimeout(gate.current.dog);
      }
      /* المسارُ بلا لغته: يتّسع القياسُ (١٦ خانة) لاسم الصفحة كاملاً */
      note(s, { why: seenWord(seen), go: word(path.replace(/^\/[a-z]{2}-[a-z]{2}\//i, "/")) });
      if (seen && seen.b === 1 && seen.pg === 0) pressSignIn(path);
    },
    [note, pressSignIn],
  );

  const onReady = useCallback(
    (r: DisReady, _path: string, seen: DisSeen | null) => {
      if (done.current) return;
      const g = gate.current;
      /* «غيّر الملف»: الداخلُ بملفّه لا يُقبل حتى تُفتح له «مَن يشاهد؟» (`onProf`) ويختار — أو يخرج ويدخل فيسأله Disney */
      if (why === "profile" && !g.seen) {
        if (g.asked) {
          g.last = { r, seen };
          return;
        }
        g.last = { r, seen };
        g.asked = true;
        note("picker");
        web.current?.profiles();
        g.dog = setTimeout(() => profDone(-1), 12_000);
        return;
      }
      accept.current(r, seen);
    },
    [why, note, profDone],
  );
  accept.current = useCallback(
    (r: DisReady, seen: DisSeen | null) => {
      if (done.current) return;
      done.current = true;
      note("ready", { why: seenWord(seen) });
      setCover(true);
      onFound(r.name, async () => {
        clearDisRead();
        const read = await readDis(web.current as DisWebRef, () => false);
        if (!read || read === "auth") {
          note("count", { why: read === "auth" ? "auth" : web.current?.why() || "-" });
          return { episodes: 0, movies: 0 };
        }
        /* 🆕 T659 — ما قُرئ هنا هو ما يُستورد: فتحُ الموقع من جديدٍ في صفحةٍ مخفيّة يردّه Disney لمن دخل (قياسُ ٣٠ نوفمبر) */
        stashDisRead(read);
        const b = buildDis(read, null, {});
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
        <Text size={13} muted style={{ flex: 1, lineHeight: 18 }}>{cover ? "" : social ? t.disneySocialBlocked : t.disneyLoginHint}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <DisWeb
          ref={web}
          url={DISNEY_HOME}
          mode="visible"
          onReady={onReady}
          onPageState={onPageState}
          onSocialBlocked={() => {
            setSocial(true);
            note("social");
          }}
          onPressed={(ok) => note("pressed", { why: ok === 1 ? "yes" : ok === 0 ? "no" : "noscript" })}
          onForeign={(host) => note("foreign", { src: word(host) })}
          onBlocked={(scheme, to) => note("blocked", { why: word(scheme), go: to })}
          onProf={profDone}
        />
        {cover ? <LinkingCover d={d} platform="disney" reading /> : null}
      </View>
    </View>
  );
}

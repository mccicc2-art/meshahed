import React, { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../../state";
import { Text } from "../../ui";
import { Icon } from "../../icons";
import { LinkingCover, PlatformScreen, type PlatformDriver, type PlatformLoginProps } from "../netflix/NetflixScreen";
import { CR_HOME, CR_LOGIN, CrWeb, type CrReady, type CrWebRef } from "./bridge";
import { clearCrLocal, countCr, linkCr, readCrLocal, unlinkCr, useCrAdded, writeCrLocal } from "./sync";
import { requestCrSignOut, requestCrSync, useCrSync } from "./CrSyncHost";
import { mark } from "../../perfMarks";

/**
 * ====== 🆕 صفحةُ كرانشي رول — صفحةُ المنصّة نفسُها (`PlatformScreen`) بما يخصّ كرانشي رول (المهمّة ٨٥٦) ======
 * الموافقة ⇐ صفحةُ دخول كرانشي رول نفسُها كاملةَ الشاشة (مباشرةً، بلا صفحة ترحيب) ⇐ مدارُ الربط يقرأ ⇐ سؤالُ الاستيراد.
 */
export function CrunchyrollScreen() {
  const { t } = useApp();
  const drv = useMemo<PlatformDriver>(
    () => ({
      platform: "crunchyroll",
      name: t.crName,
      useSync: useCrSync,
      requestSync: requestCrSync,
      requestSignOut: requestCrSignOut,
      readLocal: readCrLocal,
      writeLocal: writeCrLocal,
      clearLocal: clearCrLocal,
      link: linkCr,
      unlink: unlinkCr,
      useAdded: useCrAdded,
      Login: CrLogin,
      str: {
        consentLead: t.crConsentLead,
        consent1Title: t.crConsent1Title,
        consent1Sub: t.crConsent1Sub,
        continue_: t.crContinue,
        importLaterNote: t.crImportLaterNote,
        stoppedSub: t.crStoppedSub,
        profileSub: t.crProfileSub,
        added: t.crAdded,
      },
    }),
    [t],
  );
  return <PlatformScreen drv={drv} />;
}

/**
 * صفحةُ دخول كرانشي رول كاملةَ الشاشة. داخلَ الحساب برمزٍ وملفٍّ مختار ⇐ مدارُ الربط يغطّي الموقع، ويُعدّ ما في السجلّ للسؤال.
 * من جاء ليختار ملفّه من جديد (`why === "profile"`) تُفتح له صفحةُ الحساب لا الدخول.
 */
function CrLogin({ why, d, onClose, onFound }: PlatformLoginProps) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const web = useRef<CrWebRef>(null);
  const done = useRef(false);
  const [cover, setCover] = useState(false);
  const [social, setSocial] = useState(false);
  /* 🆕 T919 — قياسُ نافذة الدخول نفسِها: كم بقيت وآخرُ حالٍ قالتها الصفحة — فحصُ Cloudflare الذي يدور يُرى هنا لا في المزامنة */
  const started = useRef(Date.now());
  const lastState = useRef("open");
  const note = useCallback((result: string) => {
    mark("nfx.sync", Math.max(0, Date.now() - started.current), { kind: "cr.login", result, stg: lastState.current });
  }, []);
  const close = useCallback(() => {
    if (!done.current) note("closed");
    onClose();
  }, [note, onClose]);

  const onReady = useCallback(
    (r: CrReady) => {
      if (done.current) return;
      done.current = true;
      note("ready");
      setCover(true);
      onFound(r.name, async () => (await countCr(web.current as CrWebRef)) ?? { episodes: 0, movies: 0 });
    },
    [onFound, note],
  );

  return (
    <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <Pressable onPress={close} hitSlop={8} accessibilityLabel={t.closeLabel} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={18} color={tokens.muted} />
        </Pressable>
        <Text size={13} muted style={{ flex: 1, lineHeight: 18 }}>{cover ? "" : social ? t.crSocialBlocked : t.crLoginHint}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <CrWeb
          ref={web}
          url={why === "profile" ? CR_HOME : CR_LOGIN}
          mode="visible"
          onReady={onReady}
          onPageState={(s, _path, w) => {
            /* رموزٌ قصيرة: السببُ يُقطع عند ستّ عشرة خانة (`out.ref.t401j` لا `signed-out.ref.t` — المراجعة) */
            const code = s === "signed-out" ? "out" : s;
            lastState.current = (w ? `${code}.${w}` : code).slice(0, 16);
          }}
          onNav={(u) => {
            /* المضيفُ وحدَه (فحصُ Cloudflare صفحةٌ من نطاقٍ آخر أحياناً) — لا مسارَ ولا استعلام */
            if (!/^https:\/\/www\.crunchyroll\.com\//i.test(u)) lastState.current = `h.${(/^https?:\/\/([^/?#]+)/i.exec(u)?.[1] ?? "-").replace(/^www\./, "")}`.replace(/[^\w.-]+/g, ".").slice(0, 16);
          }}
          onSocialBlocked={() => setSocial(true)}
        />
        {cover ? <LinkingCover d={d} platform="crunchyroll" reading /> : null}
      </View>
    </View>
  );
}

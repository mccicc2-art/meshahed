import React, { useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "../library/ToolsSheet";
import { editSegItems, type EditSeg } from "./CustomizeScreen";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Reanimated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { api, filePart, postForm, queryClient, write, ApiError } from "../api";
import { Sheet } from "../library/Sheet";
import { useImageCrop } from "../imageCrop";
import { linkProvider } from "../linkGoogle";
import type { ToastHostRef } from "../HoldHost";
import type { ProfileEditPayload, ProfileImagePayload, ProfileSaveBody } from "../contracts";
import { SettingsScreen, Row, Field, LinkedRow, RowsSkeleton, SplitCols } from "./ui";
import { radius } from "../theme";
import { profileCoverRatio } from "../layout";
import { SETTINGS_KEY, messageOf, useOpenWeb } from "./api";

/**
 * ====== تعديلُ الملفّ أصليّاً — Phase 11-I · I3 (D-1106) ======
 *
 * 🔑 **ترجمةُ `EditProfileForm` لا إعادةُ تصميمه** (D-1067: الشكلُ للتطبيق، الوظائفُ من الويب):
 * بطاقةُ هويّةٍ واحدة (الغلافُ والصورةُ متراكبان كما يراهما الناس، ثمّ الاسمُ فالمعرّفُ فالنبذة —
 * D-641) · «حفظ» في الترويسة يستيقظ حين يوجد ما يُحفظ (D-217) · سحبٌ رأسيٌّ لتموضع الصورتين ·
 * حوارُ «تعديلاتٌ لم تُحفظ» عند الرجوع. (🆕 T711: ذهب رابطُ الملفّ ونسخُه، وذهب سطرُ الظهور وبابُه — «حساب خاص» في الخصوصيّة وحدَها.)
 *
 * **الرفعُ**: منتقي النظام (Photo Picker — بلا إذن معرضٍ ولا كاميرا) ثمّ تصغيرٌ إلى ١٩٢٠ بجودة ٠٫٨٥
 * (`fitForUpload` في الويب) ثمّ `POST /me/profile/image` — الرابطُ يعود ولا يُكتب حتى «حفظ».
 * **ربطُ X بابٌ**: هويّةٌ تُثبت بتسجيل دخولٍ في جلسة الويب (D-932)، فصفُّه يعرض ويفتح الصفحة.
 */
const BIO_MAX = 120;
/** T492 — ارتفاعُ الصندوق قبل أن يُقاس عرضُه (إطارٌ أوّل)؛ بعده `عرضُه ÷ COVER_RATIO` — نسبةُ صفحة الملفّ نفسُها */
const COVER_H0 = 128;
const AVATAR = 88;
const KEY = ["me:profile-edit"] as const;
/** 🆕 T-EDIT — خيارُ الاستعلام الواحد، يشاركه تسخينُ «تعديل الملف» (`ProfileEditScreen`) فلا يُكتب مرّتين */
export const profileEditQuery = {
  queryKey: KEY,
  queryFn: async () => (await api<ProfileEditPayload>("/api/v1/me/profile")).data,
  /* T-EDIT (أحمد: «البيانات والتخصيص والمظهر يوجد تأخر وثقل في التنقل بينهم») — نصفُ دقيقة لا صفر: التنقّلُ بين الوجوه الثلاثة لا يعيد
     الجلبَ في كلِّ مرّة (كان كلُّ تبديلٍ طلباً)، وفتحُ الشاشة من جديدٍ بعدها يجلب كما كان */
  staleTime: 30_000,
};

type Snap = { nickname: string; username: string; bio: string; avatarUrl: string | null; coverUrl: string | null; coverPos: number; avatarPos: number };
const snapOf = (d: ProfileEditPayload): Snap => ({
  nickname: d.nickname,
  username: d.username,
  bio: d.bio,
  avatarUrl: d.avatar_url,
  coverUrl: d.cover_url,
  coverPos: d.cover_pos,
  avatarPos: d.avatar_pos,
});

export function ProfileScreen({ seg }: { seg?: EditSeg } = {}) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const openWeb = useOpenWeb();
  const toast = useRef<ToastHostRef>(null);
  const { pickCropped, cropUi } = useImageCrop();
  const q = useQuery(profileEditQuery);
  const d = q.data;

  /* T-EDIT — اللقطةُ من الكاش في الرسمة الأولى نفسِها (كانت تنتظر أثراً بعد الرسم فيظهر الهيكلُ لحظةً في كلِّ تبديل) */
  const fresh = !!d && !q.isStale;
  const [base, setBase] = useState<Snap | null>(() => (fresh && d ? snapOf(d) : null));
  const [v, setV] = useState<Snap | null>(() => (fresh && d ? snapOf(d) : null));
  /* اللقطةُ تُؤخذ مرّةً عند الوصول — جلبٌ ثانٍ لا يدوس ما يكتبه الآن */
  useEffect(() => {
    /* T-EDIT — كاشٌ قديمٌ يُجدَّد ⇐ تُنتظر النسخةُ الجديدة (لا تُبنى المسودّةُ على ما تغيّر بعده)؛ والفشلُ يبني على الموجود */
    if (d && !base && (!q.isStale || !q.isFetching)) {
      setBase(snapOf(d));
      setV(snapOf(d));
    }
  }, [d, base, q.isStale, q.isFetching]);

  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  /* 🆕 T892 — وجهُ «التخصيص» المطلوب بعد ورقة «تعديلات لم تُحفظ» (`null` = رجوعٌ عاديّ) */
  const [toSeg, setToSeg] = useState<EditSeg["value"] | null>(null);
  /** رفعاتُ هذه الجلسة التي لم تُحفظ — تُسلَّم للخادم ليحذف ما استُبدل منها */
  const pendingUpload = useRef<{ avatar: string | null; cover: string | null }>({ avatar: null, cover: null });

  const set = <K extends keyof Snap>(k: K, val: Snap[K]) => setV((s) => (s ? { ...s, [k]: val } : s));
  const cleaned = (v?.username ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const dirty = !!v && !!base && (Object.keys(v) as (keyof Snap)[]).some((k) => v[k] !== base[k]);

  /* ===== الرفع ===== */
  async function pick(kind: "avatar" | "cover") {
    if (uploading) return;
    setError(null);
    /* 🆕 القصُّ قبل الرفع (أحمد ١٥ أكتوبر): ما في الإطار هو ما يُحفظ — تكبيرٌ وتحريكٌ ولفٌّ ربعيّ (`imageCrop`) */
    /* 🆕 T318 — فشلُ التجهيز يُقال (كان يُبتلع فلا يرى صاحبُه شيئاً — فيديو مشعل ٤ نوفمبر) */
    const cropped = await pickCropped(kind === "avatar" ? "circle" : "wide").catch(() => {
      setError(t.errUpload.replace(/[:：]\s*$/, ""));
      return null;
    });
    if (!cropped) return;
    setUploading(kind);
    try {
      /* المقصوصةُ صغيرةٌ أصلاً (٦٤٠ للصورة · ١٥٠٠ للغلاف) — ضغطٌ أخير بالوصفة نفسِها */
      const img = await (await ImageManipulator.manipulate(cropped).renderAsync()).saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
      const form = new FormData();
      form.append("kind", kind);
      const prev = pendingUpload.current[kind];
      if (prev) form.append("replaces", prev);
      /* 🔴 M3-fix — `filePart` لا `{uri,name,type}`: `expo/fetch` يرفض الشكلَ القديم (رأسُ `filePart`) */
      form.append("file", filePart(img.uri, `${kind}.jpg`, "image/jpeg"));
      const out = await postForm<ProfileImagePayload>("/api/v1/me/profile/image", form);
      pendingUpload.current[kind] = out.url;
      set(kind === "avatar" ? "avatarUrl" : "coverUrl", out.url);
      /* الإطارُ اختار ما يظهر — التموضعُ القديمُ يخصّ الصورةَ السابقة فيعود للمنتصف (السحبُ يبقى للتدقيق) */
      set(kind === "avatar" ? "avatarPos" : "coverPos", 50);
      haptic.pick();
    } catch (e) {
      setError(e instanceof ApiError ? messageOf(e, t as unknown as Record<string, unknown>, t.errUpload) : t.errUpload);
    } finally {
      setUploading(null);
    }
  }

  /* ===== السحبُ لضبط التموضع ===== المحورُ الرأسيُّ وحدَه (الويب حرفاً): الغلافُ يملأ العرضَ دائماً.
     🆕 K2 — على خيط الواجهة (انظر `usePosDrag`): الصورةُ تتبع الإصبعَ بلا رسمٍ للنموذج كلِّه، والقيمةُ تُكتب مرّةً عند الرفع */
  const setRef = useRef(set);
  setRef.current = set;
  /* 🆕 T492 — **صندوقُ التعديل بنسبة صفحة الملفّ** (`COVER_RATIO` — بلاغُ خالد: «ابعاد الغلاف ف الملف غير عن ابعاد الغلاف ف التعديل»):
     كان ارتفاعاً ثابتاً ١٢٨ (≈٢٫٨ إلى ١)، فما يضبطه صاحبُه هنا يُرى مكبَّراً هناك. الارتفاعُ من عرضه المقيس، والسحبُ يقرؤه */
  /* 🆕 T732 — النسبةُ من `profileCoverRatio`: على الآيباد غلافُ الملفّ أقصر من ٢٫٤، والصندوقُ هنا يتبعه (القرارُ نفسُه — T492) */
  const [coverBoxW, setCoverBoxW] = useState(0);
  const { width: winW } = useWindowDimensions();
  const coverH = coverBoxW ? Math.round(coverBoxW / profileCoverRatio(winW)) : COVER_H0;
  const cover = usePosDrag(v?.coverPos ?? 50, coverH, !!v?.coverUrl, (n) => setRef.current("coverPos", n));
  const avatar = usePosDrag(v?.avatarPos ?? 50, AVATAR, !!v?.avatarUrl, (n) => setRef.current("avatarPos", n));

  /* ===== الحفظ ===== الخطُّ الأساسُ يتقدّم بعد النجاح وحدَه — لا يطفئ «حفظ» على ما لم يصل */
  async function save() {
    if (!v || !dirty || saving || uploading) return;
    setError(null);
    if (cleaned.length > 0 && cleaned.length < 3) return setError(t.usernameShort);
    setSaving(true);
    try {
      const body: ProfileSaveBody = {
        nickname: v.nickname,
        username: cleaned,
        bio: v.bio,
        avatar_url: v.avatarUrl,
        cover_url: v.coverUrl,
        cover_pos: v.coverPos,
        avatar_pos: v.avatarPos,
      };
      const out = await write<ProfileEditPayload>("/api/v1/me/profile", body);
      queryClient.setQueryData(KEY, out);
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
      pendingUpload.current = { avatar: null, cover: null };
      setBase(snapOf(out));
      setV(snapOf(out));
      haptic.success();
      toast.current?.say(t.setSaved, undefined, undefined, "success");
    } catch (e) {
      setError(messageOf(e, t as unknown as Record<string, unknown>, t.errSaveShort));
    } finally {
      setSaving(false);
    }
  }

  /* ===== حسابُ X ===== 🆕 «لا ويب في التطبيق» ٣ */
  const [xBusy, setXBusy] = useState(false);
  const [xAsk, setXAsk] = useState(false);
  async function xAction(action: "sync" | "unlink"): Promise<boolean> {
    const out = await write<{ handle: string | null; error?: string }>("/api/v1/me/profile/x", { action });
    if (out.error) throw new Error(out.error);
    await q.refetch();
    return action === "unlink" || !!out.handle;
  }
  async function connectX() {
    if (xBusy) return;
    setXBusy(true);
    try {
      const r = await linkProvider("x");
      if (r === "taken") return toast.current?.say(t.xError + "identity_already_exists");
      if (r !== "linked") {
        if (r === "failed") toast.current?.say(t.linkGoogleFailed);
        return;
      }
      if (await xAction("sync")) toast.current?.say(t.appXLinked, undefined, undefined, "success");
    } catch (e) {
      toast.current?.say(t.xError + (e instanceof Error ? e.message : ""));
    } finally {
      setXBusy(false);
    }
  }
  async function disconnectX() {
    setXAsk(false);
    setXBusy(true);
    try {
      await xAction("unlink");
      toast.current?.say(t.appXUnlinked, undefined, undefined, "success");
    } catch (e) {
      toast.current?.say(t.xError + (e instanceof Error ? e.message : ""));
    } finally {
      setXBusy(false);
    }
  }

  const back = () => {
    setToSeg(null);
    if (dirty) return setAsk(true);
    if (router.canGoBack()) router.back();
  };
  const pickSeg = (to: EditSeg["value"]) => {
    if (!seg || to === seg.value) return;
    if (!dirty) return seg.onPick(to);
    setToSeg(to);
    setAsk(true);
  };
  /* T892 — «البيانات | التخصيص» ثابتٌ تحت الترويسة كتبويبات التخصيص */
  const segBar = seg ? <Segmented items={editSegItems(t)} value={seg.value} onChange={(x) => pickSeg(x as EditSeg["value"])} /> : undefined;

  const saveAction = (
    <Pressable onPress={() => void save()} disabled={!dirty || saving || !!uploading} hitSlop={10} accessibilityRole="button" style={{ height: 44, justifyContent: "center", paddingHorizontal: 4 }}>
      <Text size={14} weight="700" color={dirty && !saving && !uploading ? tokens.accent : tokens.muted}>{saving ? t.saving : t.setSave}</Text>
    </Pressable>
  );

  const overlay = ask ? (
    <Sheet title={t.setUnsavedTitle} placement="center" onClose={() => { setAsk(false); setToSeg(null); }}>
      <Text size={14} muted style={{ lineHeight: 21 }}>{t.setUnsavedBody}</Text>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
        <Button label={t.setKeepEditing} variant="ghost" style={{ flex: 1 }} onPress={() => { setAsk(false); setToSeg(null); }} />
        <Button
          label={t.setDiscard}
          variant="danger"
          style={{ flex: 1 }}
          onPress={() => {
            setAsk(false);
            if (toSeg && seg) {
              setToSeg(null);
              return seg.onPick(toSeg);
            }
            if (router.canGoBack()) router.back();
          }}
        />
      </View>
    </Sheet>
  ) : null;

  if (!d || !v) {
    return (
      <SettingsScreen wide title={t.setEditProfile} pinned={segBar}>
        {/* 🆕 T653 — **والخطأُ يُعاد منه** (فيديو خالد ٣٠ نوفمبر: الصفحةُ بلا حسابٍ تدور ثمّ تقف على جملةٍ بلا مخرج): زرُّ «حاول مجدداً»
            بالنصّ اللونيّ نفسِه الذي في تبويب التقييمات (`member/ProfileScreen`)، لا زرٌّ جديد */}
        {q.isError ? (
          <View style={{ alignItems: "center", paddingVertical: 24, gap: 8 }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Pressable onPress={() => void q.refetch()} accessibilityRole="button" hitSlop={8} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
              <Text size={13} weight="700" color={tokens.accent}>{t.errorRetry}</Text>
            </Pressable>
          </View>
        ) : (
          <RowsSkeleton rows={5} />
        )}
      </SettingsScreen>
    );
  }

  const disc = (name: "image" | "trash", onPress: () => void, label: string, busy?: boolean) => (
    <Pressable onPress={onPress} disabled={!!uploading} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", opacity: uploading && !busy ? 0.6 : 1 }}>
      <Icon name={busy ? "hourglass" : name} size={16} color="#fff" />
    </Pressable>
  );

  return (
    <SettingsScreen wide title={t.setEditProfile} toast={toast} onBack={back} unsaved={dirty} action={saveAction} overlay={overlay} pinned={segBar}>
      {/* 🆕 T753 — الآيباد بالعرض: البطاقةُ الرئيسيّة في عمود (٦٠٪) والحساباتُ المرتبطة بجانبها؛ غيرُه عمودٌ واحد كما كان */}
      <SplitCols
        startFlex={1.5}
        start={<>
      {error ? (
        <View style={{ borderRadius: 12, borderWidth: 1, borderColor: tokens.error, padding: 12 }}>
          <Text size={13} color={tokens.error}>{error}</Text>
        </View>
      ) : null}

      {/* ===== 🆕 تصميمُ أحمد (١٩ أكتوبر) — بطاقةٌ واحدةٌ فيها الصورتان ثمّ الحقول ===== الغلافُ بزواياه داخل البطاقة،
          والوجهُ أكبر (٨٨) بشارة كاميرا، و«معاينة الملف الشخصي» في الطرف الآخر. 🆕 T711 — الحقولُ صناديقُ كتابةٍ بلا بطاقاتٍ ولا رموز */}
      <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, padding: 10, gap: 12 }}>
        <GestureHandlerRootView>
          <GestureDetector gesture={cover.gesture}>
          <View onLayout={(e) => setCoverBoxW(e.nativeEvent.layout.width)} style={{ height: coverH, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
            {v.coverUrl ? (
              <PosImage uri={v.coverUrl} value={v.coverPos} pos={cover.pos} boxH={coverH} />
            ) : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <Text size={14} muted>{t.noCover}</Text>
              </View>
            )}
            <View style={{ position: "absolute", top: 10, end: 10, flexDirection: "row", gap: 8 }}>
              {v.coverUrl ? disc("trash", () => set("coverUrl", null), t.removeCover) : null}
              {disc("image", () => void pick("cover"), t.setEditCover, uploading === "cover")}
            </View>
          </View>
          </GestureDetector>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, paddingHorizontal: 6, marginTop: -(AVATAR / 2) }}>
            <GestureDetector gesture={avatar.gesture}>
            <View>
              <View style={{ width: AVATAR + 8, height: AVATAR + 8, borderRadius: (AVATAR + 8) / 2, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                  {v.avatarUrl ? (
                    <PosImage uri={v.avatarUrl} value={v.avatarPos} pos={avatar.pos} boxH={AVATAR} label={t.avatarAlt} />
                  ) : (
                    <Icon name="person" size={32} color={tokens.muted} />
                  )}
                </View>
              </View>
              <Pressable
                onPress={() => void pick("avatar")}
                disabled={!!uploading}
                accessibilityRole="button"
                accessibilityLabel={t.setEditAvatar}
                style={{ position: "absolute", bottom: 2, end: 2, width: 32, height: 32, borderRadius: 16, backgroundColor: tokens.accent, borderWidth: 2, borderColor: tokens.surface, alignItems: "center", justifyContent: "center", opacity: uploading && uploading !== "avatar" ? 0.6 : 1 }}
              >
                <Icon name={uploading === "avatar" ? "hourglass" : "camera"} size={15} color={tokens.onAccent} />
              </Pressable>
            </View>
            </GestureDetector>
            <View style={{ flex: 1, alignItems: "flex-end", paddingBottom: 6 }}>
              {cleaned.length >= 3 ? <Button size="sm" variant="ghost" label={t.appPreviewProfile} onPress={() => openWeb(`/u/${cleaned}`)} /> : null}
            </View>
          </View>
          {v.coverUrl || v.avatarUrl ? <Text size={12} muted style={{ paddingHorizontal: 6, paddingTop: 8, lineHeight: 18 }}>{t.repositionHint}</Text> : null}
        </GestureHandlerRootView>

        {/* 🆕 T711 (أحمد ٢ ديسمبر: «حطها في مربع، ماهو واضح انه يقدر يكتب» · «احذف الرابط») — الاسمُ واسمُ المستخدم سطران: العنوانُ
            بجانب صندوق الكتابة، والنبذةُ عنوانُها فوق صندوقها. **ذهب رابطُ الملفّ** (المشاركةُ في صفحة الملفّ نفسِها) **وذهب «خصوصيّة
            الملف»** — «حساب خاص» في «الخصوصيّة والأمان» وحدَها، لا مكانان لإعدادٍ واحد */}
        <View style={{ paddingHorizontal: 4, paddingBottom: 4 }}>
          <Field inline label={t.displayNameSection} value={v.nickname} onChange={(x) => set("nickname", x)} maxLength={40} placeholder={t.displayNamePlaceholder} />
          <View style={{ height: 1, backgroundColor: tokens.divider, marginVertical: 12 }} />
          <Field
            inline
            label={t.usernameSection}
            value={v.username}
            onChange={(x) => set("username", x)}
            maxLength={24}
            placeholder="ahmed_92"
            ltr
            prefix="@"
            hint={cleaned !== v.username.trim().toLowerCase() && v.username.trim() !== "" ? t.willSaveAs(cleaned || "—") : undefined}
          />
          <View style={{ height: 1, backgroundColor: tokens.divider, marginVertical: 12 }} />
          <Field boxed label={t.bioSection} value={v.bio} onChange={(x) => set("bio", x.slice(0, BIO_MAX))} maxLength={BIO_MAX} counter multiline lines={2} placeholder={t.bioPlaceholder} />
        </View>
      </View>

        </>}
        end={
      /* ===== الحساباتُ المرتبطة ===== يغيب مع مزوّده (D-217). 🆕 «لا ويب في التطبيق» ٣ — الربطُ من متصفّح النظام
          (`linkProvider("x")`) ثمّ `sync`، والفكُّ بتأكيدٍ ثمّ `unlink` — فعلا الويب نفسُهما عبر `/api/v1/me/profile/x` */
      d.x ? (
        <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, paddingTop: 14, overflow: "hidden" }}>
          <Text size={15} weight="700" style={{ paddingHorizontal: 14, marginBottom: 4 }}>{t.appLinkedAccounts}</Text>
          {d.x.handle && d.x.verified ? (
            <LinkedRow
              leading={<Icon name="x-logo" size={22} color={tokens.fg} />}
              title={`@${d.x.handle}`}
              status={t.linkGoogleLinked}
              actionLabel={t.appManage}
              busy={xBusy}
              /* 🆕 T503 — «احفظ أولاً» توجيهٌ لا خطأ: رماديّ */
              onPress={() => (dirty ? toast.current?.say(t.xSaveFirst, undefined, undefined, "info") : setXAsk(true))}
            />
          ) : (
            <Row
              leading={<Icon name="x-logo" size={22} color={tokens.fg} />}
              title="X"
              subtitle={dirty ? t.xSaveFirst : t.xHint}
              trailing={<Button size="sm" variant="ghost" busy={xBusy} disabled={dirty || xBusy} label={t.xConnect} onPress={() => void connectX()} />}
            />
          )}
        </View>
      ) : null
        }
      />
      {xAsk ? (
        <Sheet title={t.appXUnlinkTitle} placement="center" onClose={() => setXAsk(false)}>
          <Text size={14} muted style={{ lineHeight: 21 }}>{t.appXUnlinkBody}</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
            <Button label={t.setKeepEditing} variant="ghost" style={{ flex: 1 }} onPress={() => setXAsk(false)} />
            <Button label={t.xDisconnect} variant="danger" style={{ flex: 1 }} onPress={() => void disconnectX()} />
          </View>
        </Sheet>
      ) : null}
      {cropUi}
    </SettingsScreen>
  );
}

/**
 * 🆕 K2 — **سحبُ التموضع على خيط الواجهة**. كان `PanResponder` يكتب `coverPos`/`avatarPos` في حالة النموذج مع كلِّ
 * حركة — فيُعاد رسمُ الشاشة كلِّها (الحقولُ والصفوف) في كلِّ إطارٍ والإصبعُ على الصورة. الآن القيمةُ `SharedValue`
 * تحرّك الصورةَ وحدَها، وتصل الحالةَ **مرّةً عند الرفع** (فيستيقظ «حفظ» عند الرفع لا في أثناء السحب).
 * **الأرقامُ كما كانت حرفاً**: القفلُ بعد ٤px والعمودُ يغلب الأفق · `next = round(clamp(start − dy/h × 100))`.
 */
function usePosDrag(value: number, h: number, enabled: boolean, commit: (n: number) => void) {
  const pos = useSharedValue(value);
  const start = useSharedValue(value);
  const live = useSharedValue(0);
  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  /* قيمةٌ جاءت من خارج السحب (صورةٌ جديدة، تراجع) تُعتمد ما لم يكن الإصبعُ على الصورة */
  useEffect(() => {
    if (!live.value) pos.value = value;
  }, [value, pos, live]);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const gesture = useMemo(() => {
    const done = (n: number) => commitRef.current(n);
    return Gesture.Pan()
      .enabled(enabled)
      .manualActivation(true)
      .onTouchesDown((e) => {
        const t0 = e.changedTouches[0];
        if (t0) {
          x0.value = t0.absoluteX;
          y0.value = t0.absoluteY;
        }
      })
      .onTouchesMove((e, m) => {
        const t0 = e.allTouches[0];
        if (!t0) return;
        const dx = t0.absoluteX - x0.value;
        const dy = t0.absoluteY - y0.value;
        if (Math.abs(dy) > 4 && Math.abs(dy) > Math.abs(dx)) m.activate();
        else if (Math.abs(dx) > 4) m.fail();
      })
      .onStart(() => {
        live.value = 1;
        start.value = pos.value;
      })
      .onUpdate((e) => {
        pos.value = Math.round(Math.min(100, Math.max(0, start.value - (e.translationY / h) * 100)));
      })
      .onFinalize(() => {
        if (!live.value) return;
        live.value = 0;
        scheduleOnRN(done, pos.value);
      });
  }, [enabled, h, pos, start, live, x0, y0]);
  return { gesture, pos };
}

/**
 * الصورةُ مملوءةً (`cover`) ومزاحةً رأسيّاً بـ`pos` — **الحسبةُ حسبةُ `object-position`** (ما يرسمه الويبُ والملفُّ):
 * المقياسُ `max(عرض/عرض، ارتفاع/ارتفاع)` والإزاحةُ `(ارتفاعُ الصندوق − ارتفاعُ الصورة) × pos%` والأفقُ في الوسط.
 * قبل أن تُعرف أبعادُ الصورة تُرسم بـ`contentPosition` كما كانت — **والعنصرُ نفسُه** فلا وميضَ عند التبديل.
 */
function PosImage({ uri, value, pos, boxH, label }: { uri: string; value: number; pos: SharedValue<number>; boxH: number; label?: string }) {
  const [boxW, setBoxW] = useState(0);
  const [dims, setDims] = useState<{ uri: string; w: number; h: number } | null>(null);
  const known = dims && dims.uri === uri && boxW > 0 ? dims : null;
  const scale = known ? Math.max(boxW / known.w, boxH / known.h) : 1;
  const rw = known ? known.w * scale : 0;
  const rh = known ? known.h * scale : 0;
  const slide = useAnimatedStyle(() => (known ? { transform: [{ translateY: ((boxH - rh) * pos.value) / 100 }] } : {}), [known, boxH, rh]);
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      <Reanimated.View style={known ? [{ position: "absolute", top: 0, left: (boxW - rw) / 2, width: rw, height: rh }, slide] : StyleSheet.absoluteFill}>
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={known ? undefined : { top: `${value}%`, left: "50%" }}
          accessibilityLabel={label}
          onLoad={(e) => {
            if (e.source.width > 0 && e.source.height > 0) setDims({ uri, w: e.source.width, h: e.source.height });
          }}
        />
      </Reanimated.View>
    </View>
  );
}

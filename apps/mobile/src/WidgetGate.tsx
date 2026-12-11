import { useEffect, useRef, useState } from "react";
import * as Linking from "expo-linking";
import { AppState } from "react-native";
import { useRouter, useSegments } from "expo-router";
import { LoopzWidget } from "../modules/loopz-widget";
import { session } from "./session";
import { widgetBus } from "./widget/bus";
import { siteLinkOf, type ResolvedLink } from "@/core/shareLink";
import { api } from "./api";

/**
 * ====== 🆕 لمسةُ الودجت ⇢ الشاشةُ الأصليّة (خطّةُ الودجتات §2.3) ======
 *
 * الودجتُ يفتح `com.loopztv.app://w/<فعل>?…` — و`+native-intent` يردّه فارغاً فلا ينتقل الموجِّهُ إلى شاشةٍ
 * لا وجودَ لها، والتنفيذُ هنا. **لا `web?u=`** (بابُ الويب الأخير الذي كان للودجت — V-A).
 *
 * 🔑 **الإقلاعُ من الودجت ينتظر الجذر** — وصفةُ `PushGate` حرفاً: التطبيقُ يُقلع ثمّ تُدفع الرئيسيّةُ الأصليّة، وشاشةٌ
 * تُدفع قبلها تُدفن تحتها. فالرابطُ يُحفظ حتى يصير أعلى المكدّس شاشةً أصليّة، ويسقط بعد عشر ثوانٍ (لا جلسة).
 */
const WAIT_MS = 10_000;

type Action =
  | { do: "title"; kind: "tv" | "movie"; id: number }
  | { do: "all"; section: "continue" | "towatch" | "upcoming" }
  | { do: "calendar" }
  | { do: "discover" }
  /* 🆕 الودجت الواحد: شريطُ البحث يفتح البحث (لا كتابةَ في ودجت)، و«الإعدادات»/القفلُ يفتحان «ودجت لوبز» */
  | { do: "search"; q?: string }
  /* 🆕 W40 — `widget`: رقمُ ودجتِ أندرويد الذي فُتحت إعداداتُه (الضغطُ المطوّل، أو بعد «أضف ودجت») */
  | { do: "settings"; widget?: number }
  | { do: "list"; id: string }
  /* 🆕 T650 — رابطُ ملفٍّ أو إحصائيّاته من الموقع (`/u/…` · `/s/ahmed`) — انظر `siteLinkOf` */
  | { do: "profile"; name: string }
  | { do: "stats"; who: string }
  /* 🆕 T884 (أحمد ٩ ديسمبر: «في التطبيق يفتح صفحات التطبيق فقط») — الرابطُ القصيرُ للقائمة وللمراجعة بالاسم: الخادمُ يحوّله إلى معرّفٍ كامل
     (`links/resolve`) فتُفتح الشاشةُ الأصليّة؛ لم يوجد ⇐ الرئيسيّةُ مع رسالة. و«home» جذرُ الموقع، و«unknown» صفحةٌ لا شاشةَ لها — لا ويبَ أبداً */
  | { do: "short-list"; prefix: string }
  | { do: "short-review"; who: string; kind: "tv" | "movie"; id: number; season?: number; episode?: number }
  | { do: "home" }
  | { do: "unknown" }
  /* A-24 «أ» (المدقّق ٢٦ أكتوبر، قرارُ أحمد ٤ نوفمبر) — لا `title`: العنوانُ من بيانات التطبيق لا من الرابط */
  | { do: "start"; id: number; action: "start" | "unpause" }
  /* 🆕 1.12.7 — لمسةُ إشعار الرسالة الأصليّ (`DmPush.kt`): خيطُ شخصٍ أو قروب — ما يدفعه `PushGate` لإشعار Expo */
  | { do: "msg"; peer: string }
  | { do: "msg"; group: string };

/** `com.loopztv.app://w/title?k=tv&id=1` ⇐ فعلٌ معروف، وكلُّ ما سواه يُهمل */
export function widgetActionOf(url: string | null): Action | null {
  if (!url) return null;
  /* 🆕 T538 — رابطُ العمل المشارَك (`https://loopztv.com/show/4607` من واتساب) يفتح صفحةَ العمل الأصليّة بطريق لمسة الودجت
     نفسِه (ينتظر الجذرَ والجلسة) — لا نسخةَ الويب داخل التطبيق كما كان (أحمد ٢٤ نوفمبر «٢أ») */
  const link = APP_TITLE_LINK.exec(url);
  if (link) {
    const id = Number(link[2]);
    return Number.isInteger(id) && id > 0 ? { do: "title", kind: link[1].toLowerCase() === "movie" ? "movie" : "tv", id } : null;
  }
  /* 🆕 T647 · T650 — روابطُ الموقع الأخرى (القصيرةُ `/s/…`، الملفُّ `/u/…` وإحصائيّاتُه، القائمةُ `/lists/<id>`) بالقارئ الواحد
     `siteLinkOf` — 🔴 T884: لا طبقةَ ويب بعد اليوم؛ كلُّ رابطٍ منها شاشةٌ أصليّةٌ أو الرئيسيّةُ (مع رسالةٍ حين لا شاشةَ له) */
  const site = siteLinkOf(url);
  if (site) {
    switch (site.kind) {
      case "work":
        return { do: "title", kind: site.type, id: site.id };
      case "profile":
        return { do: "profile", name: site.name };
      case "stats":
        return { do: "stats", who: site.who };
      case "list":
        return { do: "list", id: site.id };
      case "short-list":
        return { do: "short-list", prefix: site.prefix };
      case "review":
        /* 🆕 T917 — رابطُ رأي الحلقة يفتح خيطَ الحلقة لا رأيَ العمل */
        return { do: "short-review", who: site.who, kind: site.type, id: site.id, season: site.season, episode: site.episode };
      case "home":
        return { do: "home" };
      case "none":
        return { do: "unknown" };
    }
  }
  const m =/^com\.loopztv\.app:\/\/w\/([a-z]+)(?:\?(.*))?$/i.exec(url);
  if (!m) return null;
  const q = new URLSearchParams(m[2] ?? "");
  const id = Number(q.get("id"));
  switch (m[1]) {
    case "title": {
      const kind = q.get("k") === "movie" ? "movie" : q.get("k") === "tv" ? "tv" : null;
      return kind && Number.isInteger(id) && id > 0 ? { do: "title", kind, id } : null;
    }
    case "all": {
      const s = q.get("s");
      return s === "continue" || s === "towatch" || s === "upcoming" ? { do: "all", section: s } : null;
    }
    case "calendar":
      return { do: "calendar" };
    case "discover":
      return { do: "discover" };
    case "search": {
      /* 🆕 D-1500 — من Spotlight («ابحث في Loopz»): النصُّ الذي كُتب هناك */
      const text = (q.get("q") ?? "").trim().slice(0, 100);
      return text ? { do: "search", q: text } : { do: "search" };
    }
    case "settings":
      return Number.isInteger(id) && id > 0 ? { do: "settings", widget: id } : { do: "settings" };
    case "list": {
      const lid = q.get("id") ?? "";
      return /^[0-9a-f-]{36}$/i.test(lid) ? { do: "list", id: lid } : null;
    }
    case "start": {
      const a = q.get("a") === "unpause" ? "unpause" : "start";
      /* `t` في الرابط يُهمل عمداً: أيُّ صفحةٍ أو تطبيقٍ يستطيع فتحَ هذا الرابط، فنصُّه لا يُعرض */
      return Number.isInteger(id) && id > 0 ? { do: "start", id, action: a } : null;
    }
    case "msg": {
      const peer = q.get("with") ?? "";
      const group = q.get("group") ?? "";
      if (UUID_RE.test(peer)) return { do: "msg", peer };
      return UUID_RE.test(group) ? { do: "msg", group } : null;
    }
    default:
      return null;
  }
}

/** 🆕 T884 — الأحرفُ العشرةُ (أو اسمُ صاحب المراجعة) ⇐ المعرّفُ الكامل من الخادم؛ أيُّ فشلٍ (خاصّة، محذوفة، لا اتصال) `null` فلا يُفتح شيء */
async function resolveShort(s: string): Promise<ResolvedLink | null> {
  try {
    return (await api<ResolvedLink>(`/api/v1/links/resolve?s=${encodeURIComponent(s)}`)).data;
  } catch {
    return null;
  }
}

/** مسارا العمل اللذان يعلنهما `app.json` (`intentFilters`) و`src/lib/appLinks.ts` في الويب — انظر `+native-intent` */
const APP_TITLE_LINK = /^https?:\/\/(?:www\.)?loopztv\.com\/(show|movie)\/(\d+)\/?(?:[?#].*)?$/i;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function WidgetGate() {
  const router = useRouter();
  const segments = useSegments();
  const [pending, setPending] = useState<{ action: Action; at: number } | null>(null);
  const nav = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (nav.current) clearTimeout(nav.current);
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    void Linking.getInitialURL().then((u) => {
      const a = widgetActionOf(u);
      if (alive && a) setPending({ action: a, at: Date.now() });
    });
    const sub = Linking.addEventListener("url", ({ url }) => {
      const a = widgetActionOf(url);
      if (a) setPending({ action: a, at: Date.now() });
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  /* 🆕 D-1500 — رابطٌ لا يمرّ بـ`Linking` (بحثُ Spotlight يحفظه في الجسر): يُؤخذ عند التركيب (تطبيقٌ فُتح للتوّ)، وحين
     ينبّه الجسرُ (مفتوحٌ)، وعند كلِّ عودةٍ للواجهة احتياطاً — والجسرُ يمحوه بعد أوّل قراءة فلا يُنفَّذ مرّتين */
  useEffect(() => {
    const w = LoopzWidget;
    if (!w?.takeLink) return;
    const take = () => {
      let u: string | null = null;
      try {
        u = w.takeLink?.() ?? null;
      } catch {
        /* لا شيء */
      }
      const a = widgetActionOf(u);
      if (a) setPending({ action: a, at: Date.now() });
    };
    take();
    const sub = w.addListener?.("onLink", take);
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") take();
    });
    return () => {
      sub?.remove();
      app.remove();
    };
  }, []);

  const top = String(segments[0] ?? "");
  useEffect(() => {
    if (!pending) return;
    if (Date.now() - pending.at > WAIT_MS || !session.seen()) {
      setPending(null);
      return;
    }
    /* 🆕 T538 (مراجعةُ الوكيل، البند ٣) — رابطُ العمل المشارَك يصل من لم يُكمل الترحيبَ أيضاً: لا يُدفع فوق الترحيب ولا شاشات
       الدخول — ينتظر مثلها، ويسقط بعد المهلة */
    if (!top || top === "web" || top === "index" || top === "welcome" || top === "sign-in" || top === "signing-out" || top === "auth") {
      const t = setTimeout(() => setPending((p) => (p && Date.now() - p.at > WAIT_MS ? null : p ? { ...p } : p)), 1500);
      return () => clearTimeout(t);
    }
    const { action } = pending;
    setPending(null);
    if (nav.current) clearTimeout(nav.current);
    nav.current = setTimeout(() => {
      nav.current = null;
      switch (action.do) {
        case "title":
          router.push({ pathname: "/title/[kind]/[id]", params: { kind: action.kind, id: String(action.id), from: "home" } });
          return;
        case "list":
          router.push({ pathname: "/list/[id]", params: { id: action.id, from: "home" } });
          return;
        case "short-list":
        case "short-review": {
          const key = action.do === "short-list" ? `l${action.prefix}` : `${action.who}/${action.kind === "tv" ? "t" : "m"}${action.id}`;
          void resolveShort(key).then((r) => {
            if (r?.kind === "list") router.push({ pathname: "/list/[id]", params: { id: r.id, from: "home" } });
            else if (r?.kind === "review") {
              const ep = action.do === "short-review" && action.season != null && action.episode != null ? { s: String(action.season), e: String(action.episode) } : {};
              router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind: r.type, id: String(r.id), user: r.user, from: "home", ...ep } });
            }
            else {
              router.navigate("/home");
              widgetBus.emit({ type: "link-missing" });
            }
          });
          return;
        }
        case "home":
          router.navigate("/home");
          return;
        case "unknown":
          router.navigate("/home");
          widgetBus.emit({ type: "link-missing" });
          return;
        case "profile":
          router.push({ pathname: "/u/[username]", params: { username: action.name, from: "home" } });
          return;
        case "stats":
          router.push({ pathname: "/member-stats/[username]", params: { username: action.who, from: "home" } });
          return;
        case "calendar":
          router.push({ pathname: "/calendar", params: { from: "home" } });
          return;
        case "discover":
          router.navigate("/discover");
          return;
        case "search":
          /* 🆕 واللوحةُ ظاهرة (`focus`، قرارُ أحمد «١ ب») */
          router.navigate({ pathname: "/search", params: action.q ? { focus: String(Date.now()), q: action.q } : { focus: String(Date.now()) } });
          return;
        case "settings":
          router.push({ pathname: "/settings/[section]", params: action.widget ? { section: "widget", widget: String(action.widget) } : { section: "widget" } });
          return;
        case "all":
          router.navigate("/home");
          widgetBus.emit({ type: "all", section: action.section });
          return;
        case "msg":
          if ("peer" in action) router.push({ pathname: "/messages/[peer]", params: { peer: action.peer, from: "home" } });
          else router.push({ pathname: "/messages/group/[id]", params: { id: action.group, from: "home" } });
          return;
        case "start":
          /* «ابدأ» من الخانة الباهتة (W5) — A-24 «أ»: الرابطُ يصل من خارج الودجت أيضاً، فلا كتابةَ حين يصل.
             الرئيسيّةُ تسأل بتوستٍ فيه زرُّ «ابدأ»، والكتابةُ عند اللمس وحدَه (`HomeScreen` ⇢ `startFromWidget`) */
          router.navigate("/home");
          widgetBus.emit({ type: "ask-start", id: action.id, action: action.action });
          return;
      }
    }, 250);
    return undefined;
  }, [pending, top, router]);

  return null;
}

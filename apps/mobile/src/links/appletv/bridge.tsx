import React, { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { ATV_ORIGIN } from "@/core/appletv";
import { DESKTOP_UA } from "../netflix/bridge";

/**
 * ====== 🆕 جسرُ Apple TV — متصفّحُ التطبيق على موقع Apple TV نفسِه (المهمّة ٦٥٢، الفحص S0 في ٣٠ نوفمبر) ======
 *
 * 🔑 **كلمةُ المرور لا تمرّ من هنا**: العضوُ يكتبها في صفحة Apple، والسكربتُ المحقون لا يلمس نموذجاً ولا يقرأ حقلاً.
 * 🔑 **ترويساتُ الدخول لا تغادر الصفحة**: واجهةُ Apple TV (`/api/uts/v3/…`) لا تجيب بالكوكي وحدَه (قيس S0: يعود الشكلُ المجهول)، والصفحةُ
 * تضيف إلى طلباتها ترويساتِ حساب العضو. فسكربتٌ يُحقن **قبل** سكربتات الصفحة يرى طلباتِها إلى الواجهة ويحفظ ترويساتِها ومعاملاتِها
 * (`utsk` · `utscf` · `sf` …) في متغيّرٍ داخل الصفحة، ثمّ تطلب الصفحةُ بها ما نحتاج وتقلّم الردَّ **قبل أن يغادرها**: أسماءٌ وأرقامٌ
 * وحالُ مشاهدة — لا رمزَ ولا ترويسةَ ولا معرّفَ حساب. وما يصل التطبيقَ عن الترويسات أعدادٌ وأعلامٌ للقياس وحدَها.
 * ⚖️ إن لم تطلب الصفحةُ الواجهةَ بعدُ: ما تحمله هي نفسُها لحسابها (`MusicKit`، ثمّ كوكي `media-user-token` ورمزُ الموقع العامّ في
 * إعداده) — والقياسُ يقول أيُّها عمل (`src`). ⚠️ لم يُقَس شيءٌ من هذا داخل متصفّح الجوّال بعد.
 *
 * حالُ الصفحة: `signed-out` (زرُّ «تسجيل الدخول» ظاهرٌ ولا حساب) · `ready` (حسابٌ ظاهرٌ في ترويسات الصفحة).
 */
export const ATV_HOME = `${ATV_ORIGIN}/`;

export type AtvReady = { profileId: string; name: string };
/** `wait`: لا حسابَ ظاهراً ولا زرَّ دخولٍ بعد — الصفحةُ تُحمَّل أو لم تطلب الواجهة */
export type AtvPageState = "signed-out" | "gate" | "ready" | "wait";
/** ما رآه السكربت: أعدادٌ وأعلامٌ لا رموز (ترويساتٌ محفوظة · معاملات · حسابٌ ظاهر · زرُّ الدخول · من أين) */
export type AtvSeen = { h: number; q: number; u: number; b: number; src: string };
/** ردٌّ مقلَّم — `contents` أعمالٌ بحقولٍ مسمّاة، و`personal` خرائطُ الحال بمعرّفاتها، و`pages` كم صفحةً تُبعت */
export type AtvApiData = { contents: unknown[]; personal: Record<string, unknown>; pages: number };

/** ما يُحقن قبل سكربتات الصفحة: يرى طلباتها إلى الواجهة ويحفظ ترويساتها في الصفحة نفسِها */
export function atvHookScript(): string {
  return `(function () {
  if (window.__lzAtv) return true;
  var cap = { h: {}, q: {}, src: "none" };
  var API = /\\/uts\\/v\\d\\//;
  var keepQ = function (u) {
    try {
      var p = new URL(u, location.href).searchParams;
      p.forEach(function (v, k) { if (k !== "nextToken" && k !== "id") cap.q[k] = v; });
    } catch (e) {}
  };
  var keepH = function (h) {
    if (!h) return;
    var put = function (k, v) {
      k = String(k).toLowerCase();
      if (k === "content-type" || k === "content-length" || k === "accept") return;
      if (typeof v === "string" && v) { cap.h[k] = v; if (/user-token/.test(k)) cap.src = "hook"; }
    };
    try {
      if (typeof h.forEach === "function" && !Array.isArray(h)) h.forEach(function (v, k) { put(k, v); });
      else if (Array.isArray(h)) h.forEach(function (p) { put(p[0], p[1]); });
      else Object.keys(h).forEach(function (k) { put(k, h[k]); });
    } catch (e) {}
  };
  var of = window.fetch;
  window.fetch = function (input, init) {
    try {
      var u = typeof input === "string" ? input : input && input.url;
      if (u && API.test(u)) { keepQ(u); keepH(init && init.headers); if (input && input.headers) keepH(input.headers); }
    } catch (e) {}
    return of.apply(this, arguments);
  };
  var xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (m, u) { try { this.__lzApi = !!(u && API.test(String(u))); if (this.__lzApi) keepQ(String(u)); } catch (e) {} return xo.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { try { if (this.__lzApi) { var o = {}; o[k] = v; keepH(o); } } catch (e) {} return xs.apply(this, arguments); };
  /* ما تحمله الصفحةُ لحسابها إن لم تطلب الواجهةَ بعدُ */
  var fallback = function () {
    if (hasUser()) return;
    try {
      var mk = window.MusicKit && window.MusicKit.getInstance && window.MusicKit.getInstance();
      if (mk && mk.musicUserToken && mk.developerToken) {
        cap.h["authorization"] = "Bearer " + mk.developerToken;
        cap.h["media-user-token"] = mk.musicUserToken;
        cap.src = "mk";
        return;
      }
    } catch (e) {}
    try {
      var ck = document.cookie.split(";").map(function (c) { return c.trim(); }).filter(function (c) { return c.indexOf("media-user-token=") === 0; })[0];
      var dev = null, ms = document.querySelectorAll("meta[name$='config/environment']");
      for (var i = 0; i < ms.length && !dev; i++) {
        var s = decodeURIComponent(ms[i].getAttribute("content") || "");
        var m = /"token"\\s*:\\s*"(eyJ[^"]+)"/.exec(s);
        if (m) dev = m[1];
      }
      if (ck && (dev || cap.h["authorization"])) {
        if (dev && !cap.h["authorization"]) cap.h["authorization"] = "Bearer " + dev;
        cap.h["media-user-token"] = decodeURIComponent(ck.slice("media-user-token=".length));
        cap.src = "ck";
      }
    } catch (e) {}
  };
  var hasUser = function () { for (var k in cap.h) if (/user-token/.test(k) && cap.h[k]) return true; return false; };
  /* ===== التقليم: ما يغادر الصفحة ===== */
  var CK = ["id", "type", "title", "showId", "showTitle", "seasonNumber", "episodeNumber", "releaseDate", "duration"];
  var PK = /watched|played|position|progress|elapsed|percent|resume|bookmark|completed|lastUpdated|lastModified|timestamp/i;
  var ISO = /^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+(Z|[+-]\\d\\d:?\\d\\d)?$/;
  var pick = function (o, r) {
    r = r || {};
    for (var k in o) {
      var v = o[k];
      if (!PK.test(k)) continue;
      if (typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && ISO.test(v))) r[k] = v;
    }
    return r;
  };
  var slim = function (root, acc) {
    var walk = function (v, d) {
      if (!v || typeof v !== "object" || d > 14) return;
      if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) walk(v[i], d + 1); return; }
      if (typeof v.id === "string" && typeof v.type === "string" && /^(episode|movie|show)$/i.test(v.type) && typeof v.title === "string") {
        var c = {};
        CK.forEach(function (k) { var x = v[k]; if (typeof x === "string" || typeof x === "number") c[k] = x; });
        pick(v, c);
        if (v.contentPersonalizedInfo && typeof v.contentPersonalizedInfo === "object") pick(v.contentPersonalizedInfo, c);
        acc.contents.push(c);
      }
      for (var k in v) {
        var x = v[k];
        if (/PersonalizedInfo$/.test(k) && x && typeof x === "object" && !Array.isArray(x) && k !== "contentPersonalizedInfo") {
          for (var id in x) if (x[id] && typeof x[id] === "object") acc.personal[id] = pick(x[id], acc.personal[id]);
        }
        walk(x, d + 1);
      }
    };
    walk(root, 0);
  };
  var nextOf = function (j) {
    var d = j && j.data;
    var t = (d && (d.nextToken || (d.shelf && d.shelf.nextToken))) || (j && j.nextToken);
    return typeof t === "string" && t ? t : null;
  };
  var post = function (m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} };
  window.__lzAtv = {
    seen: function () {
      fallback();
      var b = 0, els = document.querySelectorAll("button, a, [role=button]");
      for (var i = 0; i < els.length && !b; i++) {
        var t = (els[i].textContent || "").trim();
        if (t.length <= 20 && /^(sign in|تسجيل الدخول)$/i.test(t) && els[i].offsetParent !== null) b = 1;
      }
      return { h: Object.keys(cap.h).length, q: Object.keys(cap.q).length, u: hasUser() ? 1 : 0, b: b, src: cap.src, sf: cap.q.sf || "" };
    },
    api: async function (id, path, maxPages) {
      fallback();
      if (!hasUser()) { post({ t: "api", id: id, status: 401 }); return; }
      var acc = { contents: [], personal: {}, pages: 0 };
      var q = {};
      for (var k in cap.q) q[k] = cap.q[k];
      /* 🆕 الأسماءُ بالإنجليزيّة: TMDB يعرف «Dark Matter» لا تعريبَها (درسُ برايم، المهمّة ٦١٣) — en-GB تقبلها المتاجرُ غيرُ الأمريكيّة (قيس S0 على /sa) */
      q.locale = q.sf === "143441" ? "en-US" : "en-GB";
      var token = null, status = 0;
      try {
        for (var p = 0; p < (maxPages || 1); p++) {
          var qs = new URLSearchParams(q);
          if (token) qs.set("nextToken", token);
          var r = await of.call(window, path + (path.indexOf("?") < 0 ? "?" : "&") + qs.toString(), { credentials: "include", cache: "no-store", headers: cap.h });
          status = r.status;
          if (r.status === 401 || r.status === 403) { post({ t: "api", id: id, status: 401 }); return; }
          if (!r.ok) break;
          var j = await r.json();
          slim(j, acc);
          acc.pages++;
          token = nextOf(j);
          if (!token) break;
        }
      } catch (e) { if (!acc.pages) { post({ t: "api", id: id, status: 0 }); return; } }
      post(acc.pages ? { t: "api", id: id, status: 200, body: JSON.stringify(acc) } : { t: "api", id: id, status: status || 0 });
    }
  };
  return true;
})();`;
}

/** ما يُحقن بعد تحميل الصفحة: حالُها كلَّ نصف ثانية */
export function atvBootScript(): string {
  return `(function () {
  if (window.__lzAtvTick) return true;
  window.__lzAtvTick = 1;
  var post = function (m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} };
  var mark = function (s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return "a" + (h >>> 0).toString(36); };
  var last = "", bSince = 0;
  var tick = function () {
    var a = window.__lzAtv;
    if (!a) { post({ t: "state", state: "signed-out", path: location.host, d: null }); return; }
    var d = a.seen(), now = Date.now();
    /* زرُّ الدخول يظهر لحظةً قبل أن تُحمّل الصفحةُ حسابَها — فلا «خرجت» إلّا بعد أربع ثوانٍ متّصلةٍ بلا حساب (لا تُوقف مزامنةٌ بحالٍ عابرة) */
    if (d.b && !d.u) { if (!bSince) bSince = now; } else bSince = 0;
    var s = !/(^|\\.)tv\\.apple\\.com$/i.test(location.host) ? "signed-out" : d.u ? "ready" : d.b && now - bSince >= 4000 ? "signed-out" : "wait";
    var key = s + "|" + location.pathname + "|" + JSON.stringify(d);
    if (key === last) return;
    last = key;
    var seen = { h: d.h, q: d.q, u: d.u, b: d.b, src: d.src };
    if (s === "ready") post({ t: "ready", profileId: mark(d.sf || "-"), name: "", path: location.pathname, d: seen });
    else post({ t: "state", state: s, path: /(^|\\.)tv\\.apple\\.com$/i.test(location.host) ? location.pathname : location.host, d: seen });
  };
  tick();
  setInterval(tick, 500);
  return true;
})();`;
}

const HOOK = atvHookScript();
const BOOT = atvBootScript();
/* الخروجُ عند الفكّ: يمسح ما تقرؤه الصفحةُ من كوكياتها وتخزينها المحلّيّ (حيث تحفظ Apple رمزَ الحساب) ثمّ يقول «signed-out».
   ⚠️ ما كان منها `HttpOnly` لا يصله سكربت — فالخروجُ الكاملُ من Apple بيد العضو من صفحته إن أراده */
const SIGN_OUT = `(function(){ try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} document.cookie.split(";").forEach(function(c){ var n = c.split("=")[0].trim(); if (!n) return; ["", "; domain=.apple.com", "; domain=tv.apple.com", "; domain=.tv.apple.com"].forEach(function(d){ document.cookie = n + "=; Max-Age=0; path=/" + d; }); }); try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "state", state: "signed-out", path: location.pathname })); } catch (e) {} true; })();`;

export type AtvWebRef = {
  /** طلبٌ إلى واجهة Apple TV بترويسات الصفحة، مقلَّماً — أو `null` (لم تُجب)، أو `"auth"` (لا حساب) */
  api: (path: string, opts?: { pages?: number; ms?: number }) => Promise<AtvApiData | null | "auth">;
  go: (url: string) => void;
  /** لماذا فشل آخرُ طلب: `s<رقم>` · `nav` انتقلت الصفحة · `time` لا جواب · `parse` ردٌّ غيرُ مفهوم */
  why: () => string;
};

type Props = {
  url: string;
  mode: "visible" | "hidden";
  onReady?: (r: AtvReady, path: string, seen: AtvSeen | null) => void;
  onPageState?: (s: AtvPageState, path: string, seen: AtvSeen | null) => void;
  onSocialBlocked?: () => void;
  /** انتقالٌ إلى موقعٍ غير Apple (مسموح) — اسمُه للقياس */
  onForeign?: (host: string) => void;
  signOut?: boolean;
};

/** Apple ومواردُها — الدخولُ نفسُه عند `idmsa.apple.com`/`appleid.apple.com`، فـ«أبل» هنا ليست زرَّ دخولٍ اجتماعيٍّ كما في المنصّات الأخرى */
const ATV_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(apple\.com|icloud\.com|mzstatic\.com|apple-cloudkit\.com|cdn-apple\.com|apple-mapkit\.com)(\/|$)/i;
const SOCIAL = /^https:\/\/(accounts\.google\.com|([a-z0-9-]+\.)?facebook\.com)(\/|$)/i;

export const AtvWeb = forwardRef<AtvWebRef, Props>(function AtvWeb({ url, mode, onReady, onPageState, onSocialBlocked, onForeign, signOut }, ref) {
  const web = useRef<WebView<object>>(null);
  const seq = useRef(0);
  const pending = useRef(new Map<number, (v: AtvApiData | null | "auth") => void>());
  const lastWhy = useRef("");
  const settle = useRef(new Set<() => void>());

  useImperativeHandle(
    ref,
    () => ({
      api: async (path, opts = {}) => {
        const once = () =>
          new Promise<AtvApiData | null | "auth">((resolve) => {
            const id = ++seq.current;
            const timer = setTimeout(() => {
              pending.current.delete(id);
              lastWhy.current = "time";
              resolve(null);
            }, opts.ms ?? 30_000);
            pending.current.set(id, (v) => {
              clearTimeout(timer);
              resolve(v);
            });
            web.current?.injectJavaScript(`window.__lzAtv && window.__lzAtv.api(${id}, ${JSON.stringify(path)}, ${Math.max(1, Math.min(20, opts.pages ?? 1))}); true;`);
          });
        const v = await once();
        if (v !== null || lastWhy.current !== "nav") return v;
        /* انتقلت الصفحةُ أثناء الطلب: يُنتظر استقرارُها ثمّ يُعاد الطلبُ مرّةً واحدة (كبرايم) */
        await new Promise<void>((done) => {
          const t = setTimeout(() => {
            settle.current.delete(f);
            done();
          }, 12_000);
          const f = () => {
            clearTimeout(t);
            settle.current.delete(f);
            done();
          };
          settle.current.add(f);
        });
        return once();
      },
      why: () => lastWhy.current,
      go: (next) => web.current?.injectJavaScript(`location.href = ${JSON.stringify(next)}; true;`),
    }),
    [],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: { t?: string; id?: number; status?: number; body?: string; state?: AtvPageState; path?: string; profileId?: string; name?: string; d?: AtvSeen | null };
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m.t === "api" && typeof m.id === "number") {
        const done = pending.current.get(m.id);
        if (!done) return;
        pending.current.delete(m.id);
        if (m.status === 401) return done("auth");
        if (m.status !== 200 || !m.body) {
          lastWhy.current = `s${m.status ?? 0}`;
          return done(null);
        }
        try {
          done(JSON.parse(m.body) as AtvApiData);
        } catch {
          lastWhy.current = "parse";
          done(null);
        }
      } else if (m.t === "ready" && typeof m.profileId === "string") {
        for (const f of [...settle.current]) f();
        onReady?.({ profileId: m.profileId, name: m.name ?? "" }, m.path ?? "", m.d ?? null);
      } else if (m.t === "state" && m.state) {
        for (const f of [...settle.current]) f();
        onPageState?.(m.state, m.path ?? "", m.d ?? null);
      }
    },
    [onReady, onPageState],
  );

  const onLoadStart = useCallback(() => {
    if (pending.current.size) lastWhy.current = "nav";
    for (const done of pending.current.values()) done(null);
    pending.current.clear();
  }, []);

  return (
    <View style={mode === "hidden" ? styles.hidden : styles.full} pointerEvents={mode === "hidden" ? "none" : "auto"}>
      <WebView
        ref={web}
        source={{ uri: url }}
        userAgent={DESKTOP_UA}
        injectedJavaScriptBeforeContentLoaded={signOut ? undefined : HOOK}
        injectedJavaScript={signOut ? SIGN_OUT : BOOT}
        onMessage={onMessage}
        onLoadStart={onLoadStart}
        originWhitelist={["https://*"]}
        onShouldStartLoadWithRequest={(r) => {
          if (SOCIAL.test(r.url)) {
            onSocialBlocked?.();
            return false;
          }
          if (r.url === "about:blank" || ATV_HOSTS.test(r.url)) return true;
          if (!/^https:\/\//i.test(r.url)) return false;
          onForeign?.((/^https:\/\/([^/?#]+)/i.exec(r.url)?.[1] ?? "").toLowerCase());
          return true;
        }}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled={false}
        setSupportMultipleWindows={false}
        style={{ flex: 1, backgroundColor: "#000" }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  full: { flex: 1 },
  hidden: { position: "absolute", top: 0, left: 0, width: 2, height: 2, opacity: 0 },
});

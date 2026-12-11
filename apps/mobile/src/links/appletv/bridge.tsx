import React, { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { ATV_ORIGIN } from "@/core/appletv";
import { DESKTOP_UA } from "../netflix/bridge";
import { fromHost } from "../fromHost";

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
export type AtvSeen = { h: number; q: number; u: number; b: number; src: string; /** 🆕 T927 — نافذةُ الدخول ظاهرة */ g?: number };
/** ردٌّ مقلَّم — `contents` أعمالٌ بحقولٍ مسمّاة، و`personal` خرائطُ الحال بمعرّفاتها، و`pages` كم صفحةً تُبعت */
export type AtvApiData = { contents: unknown[]; personal: Record<string, unknown>; pages: number; raw?: number };

/** ما يُحقن قبل سكربتات الصفحة: يرى طلباتها إلى الواجهة ويحفظ ترويساتها في الصفحة نفسِها */
export function atvHookScript(): string {
  return `(function () {
  if (window.__lzAtv) return true;
  /* 🆕 هويّةُ المستند: أندرويد يقول «بدأ التحميل» عند \`pushState\` أيضاً، فلا يُعرف الانتقالُ الكامل إلّا بمستندٍ جديد (مراجعةُ الوكيل الثاني) */
  try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "doc", doc: String(Date.now()) + Math.random().toString(36).slice(2, 8) })); } catch (e) {}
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
  /* 🆕 T659 — ما تجيب به الواجهةُ الصفحةَ نفسَها يُقلَّم ويُحفظ في الصفحة: طلبُ الصفحة بترويساتها هو المضمونُ أنّه بحساب العضو
     (طلبُنا لرفّ «تابع المشاهدة» عاد ٢٠٠ بلا عملٍ واحد — قياسُ أحمد ٣٠ نوفمبر) */
  var page = { contents: [], personal: {}, pages: 0, raw: 0 };
  window.fetch = function (input, init) {
    var mine = false;
    try {
      var u = typeof input === "string" ? input : input && input.url;
      if (u && API.test(u)) { mine = true; keepQ(u); keepH(init && init.headers); if (input && input.headers) keepH(input.headers); }
    } catch (e) {}
    var p = of.apply(this, arguments);
    if (mine) {
      try {
        p.then(function (r) {
          if (!r || !r.ok || page.contents.length > 800) return;
          r.clone().json().then(function (j) { slim(j, page); page.pages++; }).catch(function () {});
        }).catch(function () {});
      } catch (e) {}
    }
    return p;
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
  /* 🆕 T919 — الحسابُ ظاهرٌ في الصفحة نفسِها: قائمةُ الحساب فيها «Sign Out» (مخفيّةً حتى تُفتح) — قيس في Chrome ١١ ديسمبر. لا يحتاج
     ترويسةً ملتقطة (الالتقاطُ يفشل إن سبقته سكربتاتُ الصفحة — علامات ٣٠ نوفمبر \`h0u0b1\` بعد الدخول) */
  var domUser = function () {
    var els = document.querySelectorAll("button, a, [role=button], [role=menuitem]");
    for (var i = 0; i < els.length; i++) { var t = (els[i].textContent || "").trim(); if (t.length <= 24 && /^(sign out|تسجيل الخروج)$/i.test(t)) return true; }
    return false;
  };
  var hasUser = function () { for (var k in cap.h) if (/user-token/.test(k) && cap.h[k]) return true; return domUser(); };
  /* ===== التقليم: ما يغادر الصفحة ===== */
  var CK = ["id", "type", "title", "showId", "showTitle", "seasonNumber", "episodeNumber", "releaseDate", "duration"];
  var PK = /watched|played|position|progress|elapsed|percent|resume|bookmark|completed|upnext|lastUpdated|lastModified|timestamp/i;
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
      /* كم عملاً في الردّ بأيِّ شكل — للقياس: ردٌّ فيه أعمالٌ لم نفهمها غيرُ ردٍّ فارغ */
      if (typeof v.id === "string" && v.id.indexOf("umc.") === 0) acc.raw = (acc.raw || 0) + 1;
      /* حالُ العمل بجانبه لا فيه (صفحةُ الفيلم والمسلسل: \`content\` و\`contentPersonalizedInfo\` أخوان) */
      if (v.content && typeof v.content === "object" && typeof v.content.id === "string" && v.contentPersonalizedInfo && typeof v.contentPersonalizedInfo === "object") {
        acc.personal[v.content.id] = pick(v.contentPersonalizedInfo, acc.personal[v.content.id]);
      }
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
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var primed = 0, primeP = null;
  var prime = async function () {
    if (primed) return;
    primed = 1;
    var as = document.querySelectorAll("a[href]"), a = null;
    for (var i = 0; i < as.length && !a; i++) {
      var u;
      try { u = new URL(as[i].getAttribute("href"), location.href); } catch (e) { continue; }
      /* صفحةُ مسلسلٍ على الموقع نفسِه وحدَها — لا تشغيلَ ولا شراءَ ولا نافذة */
      if (u.host === location.host && /^\\/[a-z]{2}\\/show\\/[^/]+\\/umc\\.[\\w.-]+$/i.test(u.pathname) && !as[i].closest("form") && as[i].getAttribute("target") !== "_blank") a = as[i];
    }
    if (!a) { primed = 3; return; }
    a.click();
    for (var t = 0; t < 20 && !cap.q.utsk; t++) await sleep(400);
    primed = cap.q.utsk ? 2 : 1;
    /* الصفحةُ تنتقل: طلبٌ يخرج أثناء الانتقال يسقط (قياسُ ٣٠ نوفمبر: \`s0\` بعد فتح صفحة المسلسل في الصفحة المخفيّة) */
    await sleep(1500);
  };
  /* للقياس: فُتحت صفحةُ مسلسلٍ فالتُقطت (\`.pr\`) · لم تُلتقط (\`.np\`) · لا رابطَ مسلسل (\`.nl\`) */
  var primeWord = function () { return primed === 2 ? ".pr" : primed === 1 ? ".np" : primed === 3 ? ".nl" : ""; };
  /* 🆕 T944 — **نافذةُ الدخول داخل الظلّ**: عناصرُ Apple (MusicKit) تُرسم في \`shadowRoot\` لا يراه \`querySelector\` — فكانت النافذةُ تُفتح
     تحت الغطاء ولوبز لا يراها، فيبقى الغطاءُ ١٥ ثانية (علامةُ خالد ١١ ديسمبر: الضغطةُ الرابعة رُدّت «no» — حارسُ «نافذةٌ مفتوحة»).
     بحثٌ يعبر الظلال، بسقفٍ للعناصر فلا يثقل نبضةً */
  /* الصفحةُ كلُّها بلا سقف (كما كان)، والظلالُ وحدَها بسقف — فلا تفوت نافذةٌ أُلحقت آخرَ الصفحة (المراجعة). مشيٌ واحدٌ للمحدِّدين */
  var deepAll = function (sels) {
    var out = sels.map(function () { return []; }), budget = 6000, all;
    try { all = document.querySelectorAll("*"); } catch (e) { return out; }
    var take = function (el) { for (var s = 0; s < sels.length; s++) { try { if (el.matches(sels[s])) out[s].push(el); } catch (e) {} } };
    var roots = [];
    for (var i = 0; i < all.length; i++) { take(all[i]); if (all[i].shadowRoot) roots.push(all[i].shadowRoot); }
    while (roots.length && budget > 0) {
      var r = roots.pop(), inner;
      try { inner = r.querySelectorAll("*"); } catch (e) { continue; }
      for (var j = 0; j < inner.length && budget > 0; j++, budget--) { take(inner[j]); if (inner[j].shadowRoot) roots.push(inner[j].shadowRoot); }
    }
    return out;
  };
  var deepActive = function () {
    var a = document.activeElement, n = 0;
    while (a && a.shadowRoot && a.shadowRoot.activeElement && n++ < 8) a = a.shadowRoot.activeElement;
    return a;
  };
  /* أقربُ سلفٍ يطابق، عبر حدود الظلّ (\`closest\` يقف عندها) */
  var upTo = function (el, sel) {
    var n = 0;
    while (el && n++ < 20) {
      try { var c = el.closest(sel); if (c) return c; } catch (e) { return null; }
      var root = el.getRootNode && el.getRootNode();
      el = root && root.host ? root.host : null;
    }
    return null;
  };
  /* ظاهرٌ حقّاً: حجمٌ وظهورٌ وعتامةٌ وفي الشاشة، وليس تحت \`aria-hidden\` ولو من خارج ظلّه (مراجعةُ T927 · T944) */
  var shown = function (el) {
    try {
      var rc = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (rc.width <= 100 || rc.height <= 100 || cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.1) return false;
      if (rc.bottom <= 0 || rc.right <= 0 || rc.top >= innerHeight || rc.left >= innerWidth) return false;
      return !upTo(el, "[aria-hidden=true]");
    } catch (e) { return false; }
  };
  var SIGN_IFRAME = /(idmsa|appleid|authorize\\.music)\\.apple\\.com/i;
  /* كلماتُ نافذة الدخول — حوارٌ بلا حقلٍ ولا إطار (اختيارُ الحساب) يُعدّ بها وحدَها، لا إعلانٌ ولا موافقةُ كوكيز (المراجعة) */
  var SIGN_WORDS = /apple (id|account)|sign in|password|تسجيل الدخول|كلمة (السر|المرور)|حساب apple/i;
  var textOf = function (d) { try { return ((d.innerText || d.textContent || "") + " " + (d.shadowRoot ? d.shadowRoot.textContent || "" : "")).slice(0, 3000); } catch (e) { return ""; } };
  /* نافذةُ دخولٍ مفتوحة: ١ في الصفحة · ٢ داخل ظلّ · ٠ لا شيء. \`dlg\` يُعيد الحوارَ نفسَه لحارس الضغط */
  var dialogOpen = function (want) {
    if (/^(idmsa|appleid|authorize\\.music)\\.apple\\.com$/i.test(location.host)) return 1;
    var found = deepAll(["iframe", "[aria-modal=true],[role=dialog],dialog[open]"]), fr = found[0], dl = found[1];
    for (var j = 0; j < fr.length; j++) if (SIGN_IFRAME.test(fr[j].src || "") && shown(fr[j])) return fr[j].getRootNode() === document ? 1 : 2;
    for (var k = 0; k < dl.length; k++) {
      var d = dl[k];
      if (!shown(d)) continue;
      var inner = false;
      try { inner = !!d.querySelector("iframe, input") || !!(d.shadowRoot && d.shadowRoot.querySelector("iframe, input")); } catch (e) {}
      if (inner || SIGN_WORDS.test(textOf(d))) { if (want) want.d = d; return d.getRootNode() === document ? 1 : 2; }
    }
    return 0;
  };
  window.__lzAtv = {
    /* 🆕 زرُّ الدخول في الصفحة نفسِها — يضغطه لوبز ليفتح نافذةَ الدخول مباشرةً (أحمد ٣٠ نوفمبر: «المفترض يفتح مباشرة صفحة تسجيل الدخول») */
    signin: function (path) {
      var HOST_RE = /(^|\\.)tv\\.apple\\.com$/i;
      /* حراسةٌ (مراجعةُ الوكيل الثاني): الصفحةُ نفسُها ما زالت معروضة، ولا نافذةَ دخولٍ مفتوحة، ولا حقلَ يُكتب فيه، ولا زرَّ إرسالٍ في نموذج —
         فلا يُضغط شيءٌ فوق ما يكتبه العضو */
      if (path && location.pathname !== path) return 0;
      if (HOST_RE.test(location.host) === false || /identity|login|password|signin|auth/i.test(location.pathname)) return 0;
      /* 🆕 T944 — نافذةٌ مفتوحة أو حقلٌ عليه المؤشّر (ولو داخل ظلّ): لا ضغط — و\`2\` يقول للتطبيق «الدخولُ أمامه» فيُرفع الغطاء */
      if (dialogOpen()) return 2;
      /* حقلٌ عليه المؤشّر: إطارُ دخول Apple أو داخل حوار ⇐ النافذةُ أمامه (٢). غيرُ ذلك (البحث · إعلانٌ مشغَّل) ⇐ لا ضغطَ فوقه ولا رفعَ للغطاء (٠) */
      var ae = deepActive();
      if (ae && /^(INPUT|TEXTAREA|IFRAME|SELECT)$/.test(ae.tagName)) return (ae.tagName === "IFRAME" && SIGN_IFRAME.test(ae.src || "")) || upTo(ae, "[aria-modal=true],[role=dialog],dialog") ? 2 : 0;
      var els = document.querySelectorAll("button, a, [role=button]");
      for (var i = 0; i < els.length; i++) {
        var t = (els[i].textContent || "").trim();
        if (t.length > 20 || !/^(sign in|تسجيل الدخول)$/i.test(t) || els[i].offsetParent === null) continue;
        if (els[i].closest("form") || els[i].getAttribute("type") === "submit") continue;
        els[i].click();
        return 1;
      }
      return 0;
    },
    seen: function () {
      fallback();
      var b = 0, els = document.querySelectorAll("button, a, [role=button]");
      for (var i = 0; i < els.length && !b; i++) {
        var t = (els[i].textContent || "").trim();
        if (t.length <= 20 && /^(sign in|تسجيل الدخول)$/i.test(t) && els[i].offsetParent !== null) b = 1;
      }
      /* 🆕 T927 · T944 — نافذةُ الدخول مفتوحة (في الصفحة أو داخل ظلّ): بها يُرفع غطاءُ النافذة ويتوقّف الضغط. \`.gd\` في المصدر: وُجدت داخل ظلّ */
      /* بحسابٍ قائمٍ لا بحث: لا دخولَ يُنتظر، ولا يثقل النبضُ كلَّ نصف ثانيةٍ طوال المزامنة (المراجعة). \`g\`: ٠ · ١ في الصفحة · ٢ داخل ظلّ */
      var u = hasUser() ? 1 : 0, gw = 0;
      if (!u) { try { gw = dialogOpen(); } catch (e) {} }
      return { h: Object.keys(cap.h).length, q: Object.keys(cap.q).length, u: u, b: b, g: gw, src: cap.src + primeWord(), sf: cap.q.sf || "" };
    },
    /* 🆕 T659 — ما حفظته الصفحةُ من ردود واجهتها. \`nav\`: تُفتح الرئيسيّةُ داخل الصفحة أوّلاً (رابطُها، وإلّا «رجوع») فتطلب رفوفَها بحساب العضو */
    page: async function (id, nav) {
      try {
        if (nav && hasUser()) {
          var before = page.pages, as = document.querySelectorAll("a[href]"), a = null;
          /* الرئيسيّةُ: «/» أو متجرُ العضو نفسُه (\`/sa\`) — لا متجرُ بلدٍ آخر (المراجعة) */
          var store = (/^\\/([a-z]{2})(\\/|$)/i.exec(location.pathname) || [])[1] || "";
          var isHome = function (pn) { pn = pn.replace(/\\/$/, ""); return pn === "" || (store && pn.toLowerCase() === "/" + store.toLowerCase()); };
          for (var i = 0; i < as.length && !a; i++) {
            var u;
            try { u = new URL(as[i].getAttribute("href"), location.href); } catch (e) { continue; }
            if (u.host === location.host && isHome(u.pathname) && !as[i].closest("form") && as[i].getAttribute("target") !== "_blank") a = as[i];
          }
          /* «رجوع» فقط إن كنّا نحن مَن فتح صفحةَ المسلسل — وإلّا قد تغادر الصفحةُ الموقع */
          if (isHome(location.pathname)) a = null; else if (a) a.click(); else if (primed === 1 || primed === 2) history.back();
          for (var t = 0; t < 15 && page.pages === before; t++) await sleep(400);
          await sleep(1200);
        }
      } catch (e) {}
      post({ t: "api", id: id, status: 200, body: JSON.stringify(page) });
    },
    /* 🆕 T919 — **القراءةُ من بيانات الخادم المضمّنة** (\`core/appletv.ts\`): تُطلب صفحةٌ من الموقع نفسِه بكوكي العضو، ويُقرأ منها JSON
       \`serialized-server-data\` ويُقلَّم هنا — أسماءٌ وأرقامٌ وحالُ مشاهدة، لا رمزَ ولا كوكي. \`what\`: \`cw\` رفُّ «متابعة المشاهدة» ·
       \`show\` صفحةُ مسلسلٍ بمعرّفه */
    ssr: async function (id, what, arg) {
      /* الأصلُ ثابتٌ ومتجرُ العضو من مسار الصفحة — وإلّا فمن تحويل الموقع نفسِه (\`/\` ⇐ \`/sa\`)، لا متجرَ مفترَض (المراجعة) */
      var ORIGIN = "https://tv.apple.com";
      /* 🆕 T927 — متجرُ العضو: الجوّالُ يفتح الموقعَ على \`/\` بلا متجرٍ في المسار، ولا يحوّل (علامةُ خالد ١١ ديسمبر \`nostore\`) — فمن المسار،
         ثمّ MusicKit (\`storefrontId\`)، ثمّ روابطِ الصفحة، ثمّ بياناتِ الرئيسيّة نفسِها */
      var sfrom = "path";
      var store = (/^\\/([a-z]{2})(\\/|$)/i.exec(location.pathname) || [])[1] || "";
      if (!store) { sfrom = "mk"; try { var mki = window.MusicKit && window.MusicKit.getInstance && window.MusicKit.getInstance(); var sid = mki && (mki.storefrontId || mki.storefrontCountryCode); if (typeof sid === "string" && /^[a-z]{2}$/i.test(sid)) store = sid; } catch (e) {} }
      if (!store) { sfrom = "link"; var as = document.querySelectorAll("a[href]"); for (var ai = 0; ai < as.length && !store; ai++) { var mm = /^(?:https:\\/\\/tv\\.apple\\.com)?\\/([a-z]{2})\\/(show|movie|episode|collection|channel|room|search)/i.exec(as[ai].getAttribute("href") || ""); if (mm) store = mm[1]; } }
      if (!store) { sfrom = "ssr"; try { var rs = await of.call(window, ORIGIN + "/", { credentials: "include", cache: "no-store" }); store = (/^\\/([a-z]{2})(\\/|$)/i.exec(new URL(rs.url).pathname) || [])[1] || ""; if (!store) { var hs = await rs.text(); store = (/"storefront"\\s*:\\s*"([a-z]{2})"/i.exec(hs) || [])[1] || ""; } } catch (e) {} }
      if (!store) { post({ t: "api", id: id, status: 0, why: "nostore" }); return; }
      store = store.toLowerCase();
      var num = function (v) { return typeof v === "number" && isFinite(v) ? v : null; };
      var yr = function (t) { return typeof t === "number" && t > 0 ? new Date(t).getUTCFullYear() : null; };
      var leftOf = function (s) { var m = /(?:(\\d+)\\s*hrs?\\b\\s*)?(?:(\\d+)\\s*mins?\\b\\s*)?left\\b/i.exec(s || ""); return m && (m[1] || m[2]) ? ((+m[1] || 0) * 60 + (+m[2] || 0)) * 60 : null; };
      var playable = function (it) { try { return it.playAction.contentDescriptor.items[0].playable || null; } catch (e) { return null; } };
      var load = async function (path) {
        var r = await of.call(window, ORIGIN + path, { credentials: "include", cache: "no-store" });
        if (!r.ok) return { st: r.status };
        var h = await r.text();
        var m = /<script[^>]*id="serialized-server-data"[^>]*>([\\s\\S]*?)<\\/script>/.exec(h);
        if (!m) return { st: 0, why: "nodata" };
        try { return { j: JSON.parse(m[1]) }; } catch (e) { return { st: 0, why: "json" }; }
      };
      var find = function (root, test) {
        var hit = null;
        var walk = function (v, d) {
          if (hit || !v || typeof v !== "object" || d > 16) return;
          if (test(v)) { hit = v; return; }
          for (var k in v) walk(v[k], d + 1);
        };
        walk(root, 0);
        return hit;
      };
      try {
        if (what === "cw") {
          /* صفحةُ الرفّ كاملاً (بمعاملاتها — بلاها ٤٠٤، قيس ١١ ديسمبر) ثمّ الرئيسيّة. \`l=en-GB\`: الأسماءُ بالإنجليزيّة كما يعرفها TMDB
             (بالعربيّة تعود الحلقةُ «الصندوق» و«الوقت المتبقي: ٥٠ د» — قيس)، ولا يغيّر لغةَ الموقع عند العضو (لا كوكي) */
          var paths = ["/" + store + "/collection/continue-watching-on-apple-tv/uts.col.ChannelUpNext.tvs.sbd.4000?ctx_cvs=uts.tcvs.tv-plus-personalized-canvas-adaptive&ctx_brand=tvs.sbd.4000&ctx_shelf=uts.shlf.gen.UpNextMarker_tvs.sbd.4000&l=en-GB", "/" + store + "?l=en-GB"];
          var why = "";
          for (var i = 0; i < paths.length; i++) {
            var got = await load(paths[i]);
            if (!got.j) { why = got.why || "s" + got.st; continue; }
            var shelf = find(got.j, function (v) { return typeof v.id === "string" && /ChannelUpNext/.test(v.id) && Array.isArray(v.items); });
            if (!shelf) continue;
            /* 🔑 **كاملٌ** = صفحةُ الرفّ نفسُه بلا صفحةٍ تالية: وحدَه تُقارَن به اللقطة (ما غاب عنه غاب حقّاً). الرئيسيّةُ أوّلُ صفحةٍ وحدَها */
            var paged = !!(shelf.nextToken || shelf.paginationIntent || shelf.items.some(function (x) { return x && x.paginationIntent && !x.playAction; }));
            var cw = [];
            for (var n = 0; n < shelf.items.length && cw.length < 200; n++) {
              var it = shelf.items[n] || {}, p = playable(it) || {}, cm = p.canonicalMetadata || {}, dest = (it.segue && it.segue.destination) || {};
              cw.push({ id: String(it.id || p.contentId || ""), k: String(it.type || p.contentType || ""), t: typeof it.title === "string" ? it.title : (p.title || null),
                sh: cm.showTitle || null, sid: typeof dest.showId === "string" ? dest.showId : null, s: num(cm.seasonNumber), e: num(cm.episodeNumber),
                et: cm.episodeTitle || null, d: num(p.duration) || num(cm.duration), y: yr(cm.releaseDate || p.releaseDate), p: num(it.progress), left: leftOf(it.ariaLabel) });
            }
            post({ t: "api", id: id, status: 200, body: JSON.stringify({ cw: cw, src: (i === 0 ? "col" : "home") + "." + sfrom, full: i === 0 && !paged }) });
            return;
          }
          /* لا رفَّ: حسابٌ بلا «متابعة مشاهدة» (فارغ) أو لا حساب — والحسابُ من الصفحة نفسِها (قائمةُ الحساب)، لا من نصٍّ في HTML */
          if (hasUser()) post({ t: "api", id: id, status: 200, body: JSON.stringify({ cw: [], src: "empty." + sfrom, full: false }) });
          else post({ t: "api", id: id, status: why ? 0 : 401, why: why || "nouser" });
          return;
        }
        if (what === "show" && typeof arg === "string" && /^umc\\.[\\w.-]+$/.test(arg)) {
          var sg = await load("/" + store + "/show/x/" + encodeURIComponent(arg) + "?l=en-GB");
          if (!sg.j) { post({ t: "api", id: id, status: sg.st || 0, why: sg.why || "s" + sg.st }); return; }
          var ss = find(sg.j, function (v) { return Array.isArray(v.seasons) && v.seasons.length && v.seasons[0] && typeof v.seasons[0] === "object" && "episodeCount" in v.seasons[0]; });
          var seasons = ((ss && ss.seasons) || []).map(function (x) { return { n: num(x.seasonNumber), c: num(x.episodeCount) }; }).filter(function (x) { return x.n != null && x.c != null; }).slice(0, 60);
          var eps = [], title = null, seenEp = {};
          var walk = function (v, d) {
            if (!v || typeof v !== "object" || d > 16 || eps.length >= 400) return;
            if (v.type === "Episode" && "isWatched" in v) {
              var p = playable(v) || {}, cm = p.canonicalMetadata || {};
              var key = String(v.id || p.contentId || "");
              if (key && !seenEp[key]) {
                seenEp[key] = 1;
                title = title || cm.showTitle || null;
                eps.push({ id: key, s: num(cm.seasonNumber), e: num(cm.episodeNumber), t: cm.episodeTitle || null, d: num(p.duration) || num(cm.duration), w: v.isWatched === true, p: num(v.progress), y: yr(cm.releaseDate || p.releaseDate) });
              }
            }
            for (var k in v) walk(v[k], d + 1);
          };
          walk(sg.j, 0);
          post({ t: "api", id: id, status: 200, body: JSON.stringify({ sid: arg, title: title, seasons: seasons, eps: eps }) });
          return;
        }
        post({ t: "api", id: id, status: 0, why: "arg" });
      } catch (e) { post({ t: "api", id: id, status: 0, why: "ssrerr" }); }
    },
    api: async function (id, path, maxPages) {
      /* 🆕 T656 — معاملاتُ الواجهة (\`utsk\` · \`utscf\` · \`caller\` · \`v\` · \`pfm\`) لا تُعرف إلّا من طلبٍ تطلبه الصفحةُ نفسُها، والرئيسيّةُ
         تُرسم في خادم Apple فلا تطلب شيئاً (قيس في Chrome ٣٠ نوفمبر: صفرُ طلبات، وفتحُ صفحة مسلسلٍ يطلب الواجهة بها) — فكانت كلُّ قراءةٍ
         تُردّ بـ400 و405 (قياسُ أحمد: \`appletv.read … s405\`). فإن لم تُلتقط بعدُ: تُفتح صفحةُ مسلسلٍ واحدة داخل الصفحة نفسِها (رابطٌ
         لا نموذج) وتُنتظر طلباتُها */
      fallback();
      /* لا ترويساتِ حسابٍ بعد ≠ «خرجت»: الصفحةُ لم تطلب واجهتها بعد (بعد إعادة تحميلٍ مثلاً) — «لم تُقرأ»، و401 الحقيقيُّ وحدَه خروج.
         وقبل فتح صفحة المسلسل: بلا حسابٍ لا يُنتقل في الصفحة */
      if (!hasUser()) { post({ t: "api", id: id, status: 0, why: "nouser" }); return; }
      if (!cap.q.utsk) await (primeP = primeP || prime());
      var acc = { contents: [], personal: {}, pages: 0, raw: 0 };
      var q = {};
      /* ما يخصّ صفحةَ المسلسل التي التُقطت منها لا يُحمل إلى غيرها */
      for (var k in cap.q) if (k !== "ctx_agid" && k !== "includeSeasonSummary") q[k] = cap.q[k];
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
    /* السكربتُ الأوّل لم يُحقن بعدُ (أندرويد لا يضمن ترتيبه) — «تُحمَّل»، لا «خرجت» */
    if (!a) { post({ t: "state", state: "wait", path: location.host, d: null }); return; }
    var d = a.seen(), now = Date.now();
    /* زرُّ الدخول يظهر لحظةً قبل أن تُحمّل الصفحةُ حسابَها — فلا «خرجت» إلّا بعد أربع ثوانٍ متّصلةٍ بلا حساب (لا تُوقف مزامنةٌ بحالٍ عابرة) */
    if (d.b && !d.u) { if (!bSince) bSince = now; } else bSince = 0;
    var s = !/(^|\\.)tv\\.apple\\.com$/i.test(location.host) ? "signed-out" : d.u ? "ready" : d.b && now - bSince >= 4000 ? "signed-out" : "wait";
    var key = s + "|" + location.pathname + "|" + JSON.stringify(d);
    if (key === last) return;
    last = key;
    var seen = { h: d.h, q: d.q, u: d.u, b: d.b, g: d.g, src: d.src };
    if (s === "ready") post({ t: "ready", profileId: mark(d.sf || "-"), name: "", path: location.pathname, d: seen });
    else post({ t: "state", state: s, path: /(^|\\.)tv\\.apple\\.com$/i.test(location.host) ? location.pathname : location.host, d: seen });
  };
  tick();
  setInterval(tick, 500);
  return true;
})();`;
}

const HOOK = atvHookScript();
/* السكربتُ الأوّل يُحقن مع الثاني أيضاً — أندرويد يحقن «قبل المحتوى» عند بدء الصفحة بلا ضمانٍ أنّه يسبق سكربتاتها؛ وهو لا يعمل مرّتين */
const BOOT = `${HOOK}\n${atvBootScript()}`;
/* الخروجُ عند الفكّ: يمسح ما تقرؤه الصفحةُ من كوكياتها وتخزينها المحلّيّ (حيث تحفظ Apple رمزَ الحساب) ثمّ يقول «signed-out».
   ⚠️ ما كان منها `HttpOnly` لا يصله سكربت — فالخروجُ الكاملُ من Apple بيد العضو من صفحته إن أراده */
const SIGN_OUT = `(function(){ try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} document.cookie.split(";").forEach(function(c){ var n = c.split("=")[0].trim(); if (!n) return; ["", "; domain=.apple.com", "; domain=tv.apple.com", "; domain=.tv.apple.com"].forEach(function(d){ document.cookie = n + "=; Max-Age=0; path=/" + d; }); }); try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "state", state: "signed-out", path: location.pathname })); } catch (e) {} true; })();`;

export type AtvWebRef = {
  /**
   * 🆕 T919 — بياناتُ الخادم المضمّنة في صفحةٍ من الموقع، مقلَّمةً في الصفحة: `cw` رفُّ «متابعة المشاهدة» (`{ cw, src }`) ·
   * `show` صفحةُ مسلسلٍ بمعرّفه (`{ sid, title, seasons, eps }`). `null`: لم تُجب (السببُ في `why`) · `"auth"`: لا حساب
   */
  ssr: (what: "cw" | "show", arg?: string, ms?: number) => Promise<unknown | null | "auth">;
  /** طلبٌ إلى واجهة Apple TV بترويسات الصفحة، مقلَّماً — أو `null` (لم تُجب)، أو `"auth"` (لا حساب) */
  api: (path: string, opts?: { pages?: number; ms?: number }) => Promise<AtvApiData | null | "auth">;
  /** يضغط زرَّ الدخول في صفحة Apple TV نفسِها — إن بقيت الصفحةُ على `path` ولا نافذةَ مفتوحة */
  signin: (path: string) => void;
  /** 🆕 T659 — ما حفظته الصفحةُ من ردود واجهتها هي؛ `nav` يفتح الرئيسيّةَ داخل الصفحة أوّلاً */
  page: (nav: boolean) => Promise<AtvApiData | null>;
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
  /** نتيجةُ ضغطِ زرّ الدخول: ١ ضُغط · ٠ لم يُضغط (حراسة أو لا زرّ) · −١ السكربتُ لم يُحقن */
  onPressed?: (ok: number) => void;
  /** انتقالٌ إلى موقعٍ غير Apple (مسموح) — اسمُه للقياس */
  onForeign?: (host: string) => void;
  signOut?: boolean;
};

/** Apple ومواردُها — الدخولُ نفسُه عند `idmsa.apple.com`/`appleid.apple.com`، فـ«أبل» هنا ليست زرَّ دخولٍ اجتماعيٍّ كما في المنصّات الأخرى */
const ATV_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(apple\.com|icloud\.com|mzstatic\.com|apple-cloudkit\.com|cdn-apple\.com|apple-mapkit\.com)(\/|$)/i;
const SOCIAL = /^https:\/\/(accounts\.google\.com|([a-z0-9-]+\.)?facebook\.com)(\/|$)/i;

export const AtvWeb = forwardRef<AtvWebRef, Props>(function AtvWeb({ url, mode, onReady, onPageState, onSocialBlocked, onPressed, onForeign, signOut }, ref) {
  const web = useRef<WebView<object>>(null);
  const seq = useRef(0);
  const pending = useRef(new Map<number, (v: AtvApiData | null | "auth") => void>());
  const lastWhy = useRef("");
  const settle = useRef(new Set<() => void>());
  const doc = useRef<string | null>(null);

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
      page: (nav) =>
        new Promise<AtvApiData | null>((resolve) => {
          const id = ++seq.current;
          const timer = setTimeout(() => {
            pending.current.delete(id);
            resolve(null);
          }, 15_000);
          pending.current.set(id, (v) => {
            clearTimeout(timer);
            resolve(v === "auth" ? null : v);
          });
          web.current?.injectJavaScript(`window.__lzAtv && window.__lzAtv.page(${id}, ${nav ? 1 : 0}); true;`);
        }),
      ssr: async (what, arg, ms = 30_000) => {
        const once = () =>
          new Promise<unknown | null | "auth">((resolve) => {
            const id = ++seq.current;
            lastWhy.current = "";
            const timer = setTimeout(() => {
              pending.current.delete(id);
              lastWhy.current = "time";
              resolve(null);
            }, ms);
            pending.current.set(id, (v) => {
              clearTimeout(timer);
              resolve(v as unknown);
            });
            web.current?.injectJavaScript(`window.__lzAtv && window.__lzAtv.ssr(${id}, ${JSON.stringify(what)}, ${JSON.stringify(arg ?? null)}); true;`);
          });
        const v = await once();
        if (v !== null || lastWhy.current !== "nav") return v;
        /* انتقلت الصفحةُ أثناء الطلب (Apple تعيد تحميلها بعد الدخول): يُنتظر استقرارُها ثمّ يُعاد مرّةً واحدة — كـ`api` (المراجعة) */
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
      signin: (path) =>
        web.current?.injectJavaScript(`(function(){ var r = window.__lzAtv ? window.__lzAtv.signin(${JSON.stringify(path)}) : -1; try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "pressed", ok: r })); } catch (e) {} })(); true;`),
      go: (next) => web.current?.injectJavaScript(`location.href = ${JSON.stringify(next)}; true;`),
    }),
    [],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: { t?: string; id?: number; doc?: string; why?: string; status?: number; body?: string; state?: AtvPageState; path?: string; profileId?: string; name?: string; d?: AtvSeen | null };
      /* A-89 + A-92 (المدقّق ٣٠ نوفمبر) — المتصفّحُ يسمح بصفحاتٍ ليست من Apple: ما يصل منها لا يُجيب طلباً ولا يغيّر حالةَ الربط */
      if (!fromHost(e, ATV_HOSTS)) return;
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m.t === "pressed") {
        onPressed?.(typeof (m as { ok?: unknown }).ok === "number" ? ((m as { ok: number }).ok) : -1);
      } else if (m.t === "doc" && typeof m.doc === "string") {
        /* مستندٌ جديد = انتقالٌ كامل: ما كان ينتظر في المستند السابق لن يجيب */
        if (doc.current && doc.current !== m.doc && pending.current.size) {
          lastWhy.current = "nav";
          for (const done of pending.current.values()) done(null);
          pending.current.clear();
        }
        doc.current = m.doc;
      } else if (m.t === "api" && typeof m.id === "number") {
        const done = pending.current.get(m.id);
        if (!done) return;
        pending.current.delete(m.id);
        if (m.status === 401) return done("auth");
        if (m.status !== 200 || !m.body) {
          lastWhy.current = m.why ?? `s${m.status ?? 0}`;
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
        /* الانتظارُ بعد الانتقال يُحلّ بالجاهزيّة أو بالخروج — «تُحمَّل» ليست جواباً */
        if (m.state !== "wait") for (const f of [...settle.current]) f();
        onPageState?.(m.state, m.path ?? "", m.d ?? null);
      }
    },
    [onReady, onPageState, onPressed],
  );

  return (
    <View style={mode === "hidden" ? styles.hidden : styles.full} pointerEvents={mode === "hidden" ? "none" : "auto"}>
      <WebView
        ref={web}
        source={{ uri: url }}
        userAgent={DESKTOP_UA}
        injectedJavaScriptBeforeContentLoaded={signOut ? undefined : HOOK}
        injectedJavaScript={signOut ? SIGN_OUT : BOOT}
        onMessage={onMessage}
        /* 🆕 T657 — كلُّ رابطٍ يمرّ بالحارس تحت: المكتبةُ تسلّم ما لا يطابق هذه القائمةَ لأندرويد قبل أن نراه، فكان رابطُ تطبيق Disney+
           (intent://) يفتح Chrome على صفحة «حمّل التطبيق» (تسجيلُ أحمد ٣٠ نوفمبر). والحارسُ يردّ كلَّ ما ليس https */
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(r) => {
          /* إطارٌ داخل الصفحة (آيفون يسأل عنه أيضاً): يُترك — نافذةُ دخول Apple نفسُها إطار (مراجعةُ الوكيل الثاني) */
          if ((r as { isTopFrame?: boolean }).isTopFrame === false) return /^(https:|about:|data:|blob:)/i.test(r.url);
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
        /* 🆕 T919 — نافذةُ دخول Apple إطارٌ من نطاقها هي (`idmsa.apple.com`) داخل صفحة tv.apple.com: بلا كوكي الطرف الثالث لا تُحفظ
           جلسةُ الدخول في أندرويد، فتعود الصفحةُ بلا حساب (علامات ٣٠ نوفمبر: «خرجت» بعد كلِّ دخول) */
        thirdPartyCookiesEnabled
        setSupportMultipleWindows={false}
        /* 🆕 T931 — نافذةُ دخول Apple تُفتح بـ`window.open`، والمتصفّحُ يمنعها بلا لمسةٍ حقيقيّة: ضغطُ لوبز الآليُّ على «Sign In» كان
           يقع بلا نافذة (علامات خالد ١١ ديسمبر: أربعُ ضغطاتٍ `pressed=yes` و`g0` بلا حوار)، ودخولُه اليدويُّ نجح. بالسماح تُفتح صفحةُ
           الدخول في الشاشة نفسِها (`setSupportMultipleWindows={false}`) كما فُتحت بلمسته. نافذةُ الدخول الظاهرة وحدَها: المزامنةُ
           المخفيّة لا دخولَ فيها، فلا تنتقل صفحتُها بلا لمسة (المراجعة) */
        javaScriptCanOpenWindowsAutomatically={mode === "visible"}
        style={{ flex: 1, backgroundColor: "#000" }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  full: { flex: 1 },
  hidden: { position: "absolute", top: 0, left: 0, width: 2, height: 2, opacity: 0 },
});

import React, { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import { DEVICE_UA } from "../deviceUa";

/**
 * ====== 🆕 جسرُ كرانشي رول — متصفّحُ التطبيق على موقع كرانشي رول نفسِه (المهمّة ٨٥٦، الفحص ٨ ديسمبر) ======
 *
 * 🔑 **كلمةُ المرور لا تمرّ من هنا**: العضوُ يكتبها في صفحة كرانشي رول. والسكربتُ المحقون لا يلمس نموذجاً ولا يقرأ حقلاً — يطلب رمزَ
 * الطلب كما يطلبه الموقعُ نفسُه عند كلِّ تحميل (`/auth/v1/token` بكوكي الجلسة `etp_rt` الذي يرسله المتصفّح ولا يراه السكربت، ومعرّفُ
 * العميل من إعداد الصفحة `__APP_CONFIG__.cxApiParams` — مقيس). **الرمزُ يبقى في الصفحة**: لا يُرسل إلى التطبيق ولا يُحفظ؛ والتطبيقُ
 * يطلب المسارَ فيعود إليه الردُّ نصّاً (`api`). الرمزُ يعيش خمسَ دقائق: يُجدَّد قبل انتهائه، وعند أوّل ٤٠١.
 *
 * حالُ الصفحة: `signed-out` (لا رمز — صفحةُ الدخول أو جلسةٌ انتهت) · `gate` (صفحةُ اختيار الملفّ) · `ready` (رمزٌ وملفٌّ مختار).
 * 🆕 T919 — **هويّةُ الجهاز نفسِه لا سطحُ المكتب** (`../deviceUa.ts`): كرانشي رول خلف Cloudflare، وعلامةُ خالد ٨ ديسمبر قالت إنّ
 * الدخولَ والرمزَ نجحا ثمّ رُدّت قراءةُ السجلّ بـ٤٠٣ (`why=s403`) — والخطواتُ نفسُها في Chrome المكتب أجابت بالسجلّ (فحصُ ١١ ديسمبر).
 * تعريفُ «كروم ويندوز» من متصفّحٍ هو أندرويد تناقضٌ يراه Cloudflare — درسُ Serializd (T879). ومعه كوكيُ الطرف الثالث لإطار فحصه.
 * ⚖️ **قياسُ السبب**: كلُّ ردٍّ غير ٢٠٠ يقول مصدرَه — `c` إطارُ Cloudflare (`cf-mitigated`) · `j` خطأُ كرانشي رول نفسِه (JSON فيه
 * `code`) · `h` صفحةٌ أخرى — و«خرجت» تقول لماذا: رفضُ الرمز مرّتين (`ref`) أو انتقالُ الصفحة إلى نطاقٍ آخر (`h.<المضيف>`).
 */
export const CR_ORIGIN = "https://www.crunchyroll.com";
/** صفحةٌ خفيفةٌ داخل الحساب — الموقعُ يحوّل من لم يدخل إلى صفحة الدخول */
export const CR_HOME = `${CR_ORIGIN}/ar/history`;
/** الدخولُ مباشرةً (خالد ٣٠ نوفمبر: «كل ما تنزل ربط جديد تغلط نفس الغلط» — لا صفحةَ ترحيبٍ قبل الدخول) */
export const CR_LOGIN = `${CR_ORIGIN}/ar/login`;

export type CrReady = { profileId: string; name: string };
/** 🆕 T919 — `cf`: صفحةُ فحص Cloudflare على النطاق نفسِه («Just a moment») — للقياس وحدَه، لا تغيّر مسار المزامنة */
export type CrPageState = "signed-out" | "gate" | "ready" | "cf";

/* 🆕 T944 — **مفتاحُ الموقع نفسِه**: سجلُّ خالد يظهر في Chrome جوّاله وحسابُه Premium، وطلبُنا بمفتاحنا يُرفض `403 forbidden`
   على جوّاله — وفي Chrome الكمبيوتر ينجح الطلبُ نفسُه باسم الجهاز نفسِه (فحصُ ١٢ ديسمبر). فالفرقُ مفتاحُ الجوّال لا الحساب:
   يُلتقط المفتاحُ الذي تُرسله الصفحةُ في طلباتها هي (قبل أن تُحمَّل، فلا يفوت أوّلُها)، ويُقرأ به السجلُّ إن رُفض مفتاحُنا */
const CAP = `(function () {
  if (window.__lzCap) return; window.__lzCap = 1;
  /* مفاتيحُنا كلُّها لا الأخيرُ وحدَه: طلبٌ جارٍ بمفتاحٍ قبل التجديد لا يُحسب «مفتاحَ الموقع» (المراجعة) */
  var keep = function (v) { try { if (typeof v === "string" && /^Bearer\\s+\\S{20,}/.test(v) && !(window.__lzOwn && window.__lzOwn[v])) window.__lzSiteTok = { v: v, at: Date.now() }; } catch (e) {} };
  var mine = function (u) { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } };
  var auth = function (h) {
    try {
      if (!h) return null;
      if (typeof h.get === "function") return h.get("Authorization");
      if (Array.isArray(h)) { for (var i = 0; i < h.length; i++) if (String(h[i][0]).toLowerCase() === "authorization") return h[i][1]; return null; }
      for (var k in h) if (k.toLowerCase() === "authorization") return h[k];
    } catch (e) {}
    return null;
  };
  /* 🆕 T965 — **ردُّ الموقع نفسِه على سجلّه**: صفحةُ السجلّ تطلب سجلَّ المشاهدة لنفسها في نافذتنا (\`CR_HOME\` صفحةُ السجلّ). خالد ١٢
     ديسمبر: طلبُنا يُرفض \`403\` بمفتاحنا وبمفتاح الموقع معاً (\`.s\`)، وسجلُّه يظهر في Chrome جوّاله — فالفرقُ في الطلب لا في المفتاح.
     يُحفظ آخرُ ردٍّ للموقع (عنوانُه وحالتُه ونصُّه)، وطلباتُنا تحمل \`__lz\` فلا تُحسب منه */
  var HIST = /\\/content\\/v2\\/[^\\/?]+\\/watch-history/, PAGED = /[?&](page|start|cursor)=/;
  /* رؤوسُ الطلب كائناً بسيطاً (Headers · مصفوفة · كائن) — تُعاد مع الصفحات التالية كما أرسلها الموقع */
  var plain = function (h) {
    var o = {};
    try {
      if (!h) return o;
      if (typeof h.forEach === "function" && !Array.isArray(h)) h.forEach(function (v, k) { o[k] = v; });
      else if (Array.isArray(h)) h.forEach(function (kv) { o[kv[0]] = kv[1]; });
      else for (var k in h) o[k] = h[k];
    } catch (e) {}
    return o;
  };
  /* آخرُ حالةٍ للموقع (للقياس) في خانة، وآخرُ صفحةٍ أولى ناجحةٍ مع رؤوسها في خانةٍ أخرى — صفحةٌ تاليةٌ أو طلبٌ أُلغي لا يمحوها (المراجعة) */
  var hist = function (u, status, body, hdr) {
    try {
      var x = new URL(u, location.href), path = x.pathname + x.search;
      window.__lzHistLast = { u: path, status: status, at: Date.now() };
      if (status === 200 && !PAGED.test(x.search) && body && body.length < 4000000) window.__lzHistOk = { u: path, at: Date.now(), body: body, hdr: hdr || {} };
    } catch (e) {}
  };
  try {
    var of = window.fetch;
    window.__lzOf = function (u, init) { return of.call(window, u, init); };
    window.fetch = function (input, init) {
      var u = "", ours = !!(init && init.__lz);
      try {
        u = typeof input === "string" ? input : (input && input.url) || "";
        if (mine(u)) keep(auth(init && init.headers) || (input && typeof input !== "string" ? auth(input.headers) : null));
      } catch (e) {}
      var p = of.apply(this, arguments);
      try {
        if (!ours && mine(u) && HIST.test(u)) {
          var hdr = plain((init && init.headers) || (input && typeof input !== "string" ? input.headers : null));
          p.then(function (res) { try { res.clone().text().then(function (t) { hist(u, res.status, t, hdr); }, function () {}); } catch (e) {} }, function () {});
        }
      } catch (e) {}
      return p;
    };
    var oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.open = function (m, u) {
      try {
        this.__lzMine = mine(u);
        /* عنوانُ كلِّ فتحٍ في الطلب نفسِه (طلبٌ يُعاد فتحُه لعنوانٍ آخر لا يُسجَّل بالقديم — المراجعة) */
        this.__lzHistU = this.__lzMine && HIST.test(String(u)) ? String(u) : "";
        this.__lzHdr = {};
        if (this.__lzHistU && !this.__lzHist) {
          this.__lzHist = 1;
          var xr = this;
          this.addEventListener("loadend", function () {
            try {
              if (!xr.__lzHistU) return;
              var t = "";
              try { t = xr.responseType === "json" ? JSON.stringify(xr.response) : xr.responseType === "" || xr.responseType === "text" ? xr.responseText : ""; } catch (e) {}
              hist(xr.__lzHistU, xr.status, t, xr.__lzHdr);
            } catch (e) {}
          });
        }
      } catch (e) {}
      return oo.apply(this, arguments);
    };
    XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
      try {
        if (this.__lzMine && String(k).toLowerCase() === "authorization") keep(v);
        if (this.__lzHistU) this.__lzHdr[k] = v;
      } catch (e) {}
      return os.apply(this, arguments);
    };
  } catch (e) {}
})(); true;`;

const BOOT = `(function () {
  if (window.__lz) return true;
  var post = function (m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} };
  var tok = null, exp = 0, profile = null, busy = null, pinfo = null, refused = 0, nextTry = 0, tokWhy = "", atGate = false, leaving = false;
  /* 🆕 T919 — مصدرُ ردٍّ لم ينجح، كلمةً للقياس: c إطارُ Cloudflare · j خطأُ الموقع نفسِه · h غيرُ ذلك */
  var src = function (r) { try { if (r.headers.get("cf-mitigated")) return "c"; return /json/i.test(r.headers.get("content-type") || "") ? "j" : "h"; } catch (e) { return "h"; } };
  var dev = function () { try { var d = localStorage.getItem("lzCrDev"); if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()); localStorage.setItem("lzCrDev", d); } return d; } catch (e) { return "lz-" + Date.now(); } };
  var token = function (force) {
    if (!force && tok && Date.now() < exp - 30000) return Promise.resolve(tok);
    if (busy) return busy;
    /* بلا جلسة (صفحةُ الدخول والعضوُ يكتب): لا طلبَ كلَّ نبضة — مرّةً كلَّ عشر ثوانٍ، فلا نُغرق بابَ دخولهم وهو يحلّ «لستُ روبوتاً» */
    if (!force && !tok && Date.now() < nextTry) return Promise.resolve(null);
    nextTry = Date.now() + 10000;
    var cx = window.__APP_CONFIG__ && window.__APP_CONFIG__.cxApiParams;
    if (!cx || !cx.accountAuthClientId) return Promise.resolve(null);
    busy = fetch("/auth/v1/token", { method: "POST", credentials: "include", headers: { "Authorization": "Basic " + btoa(cx.accountAuthClientId + ":"), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=etp_rt_cookie&device_id=" + encodeURIComponent(dev()) + "&device_type=" + encodeURIComponent("Loopz in-app browser") })
      /* رفضٌ صريح (٤٠٠ · ٤٠١) غيرُ عطلٍ عابر (شبكة · ٥xx · ٤٢٩ · تحدّي Cloudflare): الأوّلُ وحدَه يعني «لا جلسة»، ومرّتين متتاليتين —
         فلا يُعلَّم الربطُ «انتهت الجلسة» وتقف المزامنةُ التلقائيّة لعطلٍ مرّ (مراجعةٌ مستقلّة) */
      .then(function (r) { if (r.status === 400 || r.status === 401) { refused++; tokWhy = "t" + r.status + src(r); return null; } if (!r.ok) { tokWhy = "t" + r.status + src(r); return "flaky"; } return r.json(); })
      .then(function (j) { busy = null; if (j === "flaky") return "flaky"; if (!j || !j.access_token) { tok = null; return null; } refused = 0; tok = "Bearer " + j.access_token; (window.__lzOwn = window.__lzOwn || {})[tok] = 1; exp = Date.now() + (Number(j.expires_in) || 300) * 1000; window.__lzAcc = j.account_id; profile = j.profile_id || null; return tok; })
      .catch(function () { busy = null; tokWhy = "tnet"; return "flaky"; });
    return busy;
  };
  var last = "";
  var say = function (st) { var key = st.s + "|" + (st.profileId || "") + "|" + location.pathname; if (key === last) return; last = key; if (st.s === "ready") post({ t: "ready", profileId: st.profileId, name: st.name, path: location.pathname }); else post({ t: "state", state: st.s, path: location.pathname, why: st.why || "" }); };
  var tick = function () {
    if (leaving) return;
    /* 🆕 T919 — فحصُ Cloudflare يُرسم على النطاق نفسِه: يُقال للقياس، ولا يُطلب رمزٌ أثناءه (المراجعة) */
    if (window._cf_chl_opt || /just a moment|لحظة واحدة|checking your browser/i.test(document.title || "")) { say({ s: "cf" }); return; }
    if (location.host !== "www.crunchyroll.com") { say({ s: "signed-out", why: "h." + location.host.replace(/^www\\./, "").slice(0, 14) }); return; }
    if (/\\/profiles(\\/|$)/i.test(location.pathname)) { atGate = true; say({ s: "gate" }); return; }
    /* 🆕 T927 — خرج من «مَن يشاهد؟» بعد أن اختار: الموقعُ ينتقل بلا تحميلٍ جديد، فالرمزُ المحفوظُ هنا ما زال بلا ملفّ — يُطلب رمزٌ جديد */
    if (atGate) { atGate = false; tok = null; exp = 0; pinfo = null; nextTry = 0; }
    token(false).then(function (t) {
      if (leaving || t === "flaky") return;
      if (!t) { if (window.__APP_CONFIG__ && refused >= 2) say({ s: "signed-out", why: "ref." + tokWhy }); return; }
      /* الملفُّ يُسأل عنه مرّةً لكلِّ رمز — لا كلَّ نبضة */
      if (pinfo && pinfo.tok === t) { say(pinfo.st); return; }
      fetch("/accounts/v1/me/multiprofile", { headers: { "Authorization": t } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        var ps = (j && j.profiles) || [];
        var p = null;
        /* ملفُّ الرمز نفسِه أوّلاً — «is_selected» قد يكون ملفّاً اختير في جهازٍ آخر */
        for (var i = 0; i < ps.length; i++) if (profile && ps[i].profile_id === profile) { p = ps[i]; break; }
        if (!p) for (var k = 0; k < ps.length; k++) if (ps[k].is_selected) { p = ps[k]; break; }
        if (!p && ps.length === 1) p = ps[0];
        var st = !p ? { s: ps.length > 1 ? "gate" : "ready", profileId: String(profile || "main"), name: "" } : { s: "ready", profileId: String(p.profile_id || profile || "main"), name: String(p.profile_name || p.username || "") };
        /* 🆕 T927 — **رمزٌ بلا ملفٍّ مختار** (دخولٌ أوّلُ على هذا الجهاز): سجلُّ المشاهدة يخصّ ملفّاً، فيُردّ الطلبُ بـ٤٠٣ من كرانشي رول نفسِه
           (علامتا خالد ١١ ديسمبر \`s403j\` بعد «جاهز»). وفي Chrome المكتب يحمل الرمزُ الملفَّ المختار فتُجاب القراءة (فحصُ ١١ ديسمبر).
           ⇐ صفحةُ «مَن يشاهد؟» في الموقع نفسِه ليختار العضو — مرّتين على الأكثر في النافذة، ثمّ يُترك ويقول القياسُ \`noprof\` */
        /* نافذةُ الدخول الظاهرة وحدَها تنتقل (\`__lzCrVisible\`): المزامنةُ المخفيّة لا أحدَ فيها يختار — تقرأ، وردُّ ٤٠٣ بلا ملفٍّ يقول
           «اختر ملفك» (\`api\` تحت). و\`leaving\`: لا نبضةَ بعد الانتقال حتى يُرسم «مَن يشاهد؟» — كانت النبضةُ التالية تنتقل ثانيةً (المراجعة) */
        if (ps.length && !profile && window.__lzCrVisible) {
          var hops = 0;
          try { hops = +(sessionStorage.getItem("lzCrProf") || 0); } catch (e) {}
          if (hops < 2) {
            try { sessionStorage.setItem("lzCrProf", String(hops + 1)); } catch (e) {}
            leaving = true;
            say({ s: "gate", why: "noprof" });
            location.href = "/profiles";
            return;
          }
        }
        pinfo = { tok: t, st: st };
        say(st);
      }).catch(function () {});
    });
  };
  window.__lz = {
    api: async function (id, path) {
      try {
        /* 🆕 T869 — بلا رمزٍ يُطلب رمزٌ الآن: مهلةُ العشر ثوانٍ لنبضات صفحة الدخول، لا لطلبٍ صريح — وإلّا وقعت إعاداتُ القراءة
           الثلاث (كلَّ ثانيتين) كلُّها فيها وفشلت بلا سؤال (خالد ٨ ديسمبر: «كرنشي رول لسى ما يسوي مزامنة») */
        var t = await token(!tok);
        if (t === "flaky") { post({ t: "api", id: id, status: 0, body: "", why: tokWhy || "tflaky" }); return; }
        if (!t) { post({ t: "api", id: id, status: refused >= 2 ? 401 : 0, body: "", why: tokWhy || "notok" }); return; }
        /* 🆕 T931 — سجلُّ الملفّ الفرعيّ برقم الملفّ لا برقم الحساب: في الملفّ الأساسيّ الرقمان واحد (فحصُ ١١ ديسمبر على حساب أحمد —
           ملفٌّ واحد، والصفحةُ تطلب برقمٍ يساويهما)، وملفُّ خالد «Khalid rb» رُفض برقم الحساب \`403 forbidden\` والملفُّ مختار.
           برقم الملفّ أوّلاً، وإن رُفض فبرقم الحساب — فلا يخسر ما كان يعمل */
        /* الرقمان يُقرآن بعد كلِّ رمز: تجديدُ الرمز قد يغيّر الملفَّ والحساب (المراجعة) — والحسابُ الفارغُ لا يُجرَّب (\`//watch-history\`) */
        var ids = function () { var acc = window.__lzAcc || "", l = []; if (profile) l.push(profile); if (acc && acc !== profile) l.push(acc); return l.length ? l : [""]; };
        var list = ids(), second = false;
        var u = path.replace("{account}", list[0]);
        /* الرمزُ لا يخرج من الموقع: مسارٌ في الموقع نفسِه وحدَه (مراجعةٌ مستقلّة — «//مضيف» عنوانٌ في موقعٍ آخر) */
        if (new URL(u, location.origin).origin !== location.origin) { post({ t: "api", id: id, status: 0, body: "" }); return; }
        var r = await fetch(u, { headers: { "Authorization": t }, __lz: 1 });
        if (r.status === 401) { t = await token(true); if (t === "flaky" || !t) { post({ t: "api", id: id, status: t === "flaky" || refused < 2 ? 0 : 401, body: "", why: tokWhy || "notok" }); return; } list = ids(); u = path.replace("{account}", list[0]); r = await fetch(u, { headers: { "Authorization": t }, __lz: 1 }); }
        /* رفضٌ من كرانشي رول نفسِه (لا ٤٠١ ولا ٤٢٩ ولا تحدّي Cloudflare) ⇐ الرقمُ الآخر. وإن لم يُجب الآخرُ فالردُّ الأوّلُ هو ما يُبلَّغ —
           فلا يصير ٤٠١ من رقمٍ لا يطابق «خرجت» تفصلُ الربط (المراجعة) */
        if (path.indexOf("{account}") >= 0 && list.length > 1 && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429 && src(r) !== "c") {
          second = true;
          var r2 = await fetch(path.replace("{account}", list[1]), { headers: { "Authorization": t }, __lz: 1 });
          if (r2.ok) r = r2;
        }
        /* 🆕 T944 — ما زال مرفوضاً: مفتاحُ الموقع نفسِه، ما دام صالحاً (انتهاؤه من المفتاح نفسِه، وإلّا ٢٧٠ ثانية — يعيش نحو خمس دقائق)،
           ولملفِّ العضو نفسِه إن ذكر المفتاحُ ملفّاً — فلا يُستورد سجلُّ ملفٍّ آخر (المراجعة). \`.s\` رُفض · \`.x\` انتهى (٤٠١) · \`.n\` لا مفتاح */
        var viaSite = "", sk = window.__lzSiteTok, claim = null;
        try { if (sk) claim = JSON.parse(atob(sk.v.replace(/^Bearer\\s+/, "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { claim = null; }
        var skLive = !!sk && (claim && claim.exp ? claim.exp * 1000 - 15000 > Date.now() : Date.now() - sk.at < 270000);
        var skProf = !claim || !claim.profile_id || !profile || claim.profile_id === profile;
        if (path.indexOf("{account}") >= 0 && !r.ok && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429 && src(r) !== "c" && sk && sk.v !== t) {
          if (!skLive) viaSite = ".x";
          else if (!skProf) viaSite = ".p";
          else {
            viaSite = ".s";
            for (var si = 0; si < list.length; si++) {
              var r3 = await fetch(path.replace("{account}", list[si]), { headers: { "Authorization": sk.v }, __lz: 1 });
              if (r3.ok) { r = r3; viaSite = ""; break; }
              if (r3.status === 401) { viaSite = ".x"; break; }
            }
          }
        }
        var viaHist = "";
        var txt = await r.text(), why = "";
        /* 🆕 T927 — ٤٠٣ والرمزُ بلا ملفّ: السببُ معروف — «اختر ملفك» (المزامنةُ المخفيّة تنتهي بسبب \`profile\` ويُفتح الدخولُ لاختياره) */
        if (r.status === 403 && !profile) { say({ s: "gate", why: "noprof" }); post({ t: "api", id: id, status: 403, body: "", why: "s403.noprof" }); return; }
        /* 🆕 T965 — ما زال مرفوضاً: كما يطلب الموقعُ سجلَّه لنفسه في هذه النافذة (\`CR_HOME\` صفحةُ السجلّ). خالد ١٢ ديسمبر: طلبُنا يُرفض
           \`403\` بمفتاحنا وبمفتاح الموقع معاً (\`.s\`)، وسجلُّه يظهر في Chrome جوّاله — فالفرقُ في الطلب لا في المفتاح.
           الصفحةُ الأولى: ردُّ الموقع نفسُه كما هو (لهذا الحساب — رقمُه في عنوانه). التالية: \`next_page\` من ردّه، تُطلب برؤوس الموقع نفسِها
           وبالـ\`fetch\` الأصليّ. انتظارٌ حتى ثماني ثوانٍ للصفحة الأولى وحدَها. \`.h0\` لم يطلب الموقع · \`.ha\` أُلغي · \`.h<حالة>\` رُفض الموقعُ نفسُه */
        if (/\\/watch-history/.test(path) && !r.ok && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429 && src(r) !== "c") {
          var first = !/[?&](page|start|cursor)=/.test(path), hok = null;
          if (first) for (var hw = 0; hw < 16 && !window.__lzHistOk && !(window.__lzHistLast && window.__lzHistLast.status >= 400); hw++) await new Promise(function (ok) { setTimeout(ok, 500); });
          hok = window.__lzHistOk;
          var hseg = hok ? (hok.u.split("/")[3] || "") : "";
          if (hok && list.indexOf(hseg) < 0) hok = null;
          if (hok && first) { post({ t: "api", id: id, status: 200, body: hok.body, why: "" }); return; }
          if (hok && !first && window.__lzOf) {
            try {
              var r4 = await window.__lzOf(path, { headers: hok.hdr, credentials: "include" });
              if (r4.ok) { post({ t: "api", id: id, status: 200, body: await r4.text(), why: "" }); return; }
              viaHist = ".hp" + r4.status;
            } catch (e) { viaHist = ".hp0"; }
          } else {
            var hlast = window.__lzHistLast;
            viaHist = !hlast ? ".h0" : hlast.status === 0 ? ".ha" : ".h" + hlast.status;
          }
        }
        if (!r.ok) {
          /* 🆕 T927 — خطأُ كرانشي رول نفسِه بآخر مقطعٍ من رمزه (\`content.error.forbidden\` ⇐ \`forbidden\`): القياسُ يقول السببَ بالاسم */
          var code = "";
          if (src(r) === "j") { try { var jj = JSON.parse(txt); code = String(jj.code || jj.error || "").split(".").pop().replace(/[^\\w-]/g, "").slice(0, 9); } catch (e) {} }
          /* \`.2\` في آخره: جُرّب الرقمان (الملفّ ثمّ الحساب) ورُفضا كلاهما */
          /* \`.s\` في آخره: جُرّب مفتاحُ الموقع أيضاً ورُفض · \`.n\`: لم يُلتقط للموقع مفتاح. الرمزُ يُقصّ ليبقى الكلُّ ستّةَ عشر */
          var tail = (second ? ".2" : "") + (viaSite || (window.__lzSiteTok ? "" : ".n")) + viaHist, head = "s" + r.status + src(r);
          why = head + (code ? "." + code.slice(0, Math.max(0, 15 - head.length - tail.length)) : "") + tail;
        }
        post({ t: "api", id: id, status: r.status, body: txt, why: why });
      } catch (e) { post({ t: "api", id: id, status: 0, body: "", why: "snet" }); }
    }
  };
  /* أزرارُ الدخول بجوجل وأبل وفيسبوك تُخفى (درسُ OSN+، المهمّة ٥٥٨): جوجل ترفض الدخول من متصفّحٍ داخل تطبيق — فلا يُعرض بابٌ مسدود */
  var hideSocial = function () {
    var els = document.querySelectorAll("button, a, [role=button]");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.getAttribute("data-lz-hidden")) continue;
      var s = ((e.textContent || "") + " " + (e.getAttribute("aria-label") || "") + " " + (e.getAttribute("title") || "")).toLowerCase();
      if ((e.textContent || "").trim().length <= 60 && /google|apple|facebook|جوجل|أبل|آبل|فيسبوك/.test(s)) { e.style.display = "none"; e.setAttribute("data-lz-hidden", "1"); }
    }
  };
  tick();
  hideSocial();
  setInterval(function () { tick(); hideSocial(); }, 1500);
  return true;
})();`;

/* الخروجُ عند الفكّ (خالد ٣٠ نوفمبر: «اذا فكيت الربط خله يسجل خروج … طبقها على كل منصات البث»): كوكي الجلسة `etp_rt` لا يراه سكربت
   (HttpOnly)، فيُطلب إبطالُه من الموقع نفسِه بمعرّف العميل، ثمّ يُمسح ما تصله الصفحة (الكوكي المرئيّ والتخزين) ويُقال «خرجت».
   ثمّ صفحةُ الخروج في الموقع مرّةً (`/logout`) — خروجٌ يمسح ما لا يصله سكربت إن وُجدت.
   ⚠️ لم يُقَس الإبطالُ ولا صفحةُ الخروج (القياسُ كان سيُخرج خالداً من حسابه) — إن لم يُجيبا بقيت الجلسةُ في هذا الجهاز حتى تنتهي */
const SIGN_OUT = `(function(){ var say = function () { try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "state", state: "signed-out", path: location.pathname })); } catch (e) {} }; var clear = function () { try { document.cookie.split(";").forEach(function(c){ var n = c.split("=")[0].trim(); if (!n) return; ["", "; domain=.crunchyroll.com", "; domain=www.crunchyroll.com"].forEach(function(d){ document.cookie = n + "=; Max-Age=0; path=/" + d; }); }); localStorage.clear(); sessionStorage.clear(); } catch (e) {} }; var done = function () { clear(); var go = false; try { go = !sessionStorage.getItem("lzOut"); sessionStorage.setItem("lzOut", "1"); } catch (e) {} if (go) { setTimeout(say, 4000); location.href = "/logout"; } else setTimeout(say, 300); }; try { var cx = window.__APP_CONFIG__ && window.__APP_CONFIG__.cxApiParams; if (!cx) { done(); } else { var basic = "Basic " + btoa(cx.accountAuthClientId + ":"); fetch("/auth/v1/token", { method: "POST", credentials: "include", headers: { "Authorization": basic, "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=etp_rt_cookie&device_id=lz-signout&device_type=Loopz" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !j.refresh_token) return; return fetch("/auth/v1/revoke", { method: "POST", credentials: "include", headers: { "Authorization": basic, "Content-Type": "application/x-www-form-urlencoded" }, body: "token=" + encodeURIComponent(j.refresh_token) + "&token_type_hint=refresh_token" }); }).catch(function(){}).then(done); } } catch (e) { done(); } true; })();`;

export type CrWebRef = {
  /** طلبٌ `GET` إلى واجهة كرانشي رول بجلسة الصفحة (`{account}` يُستبدل بمعرّف الحساب فيها) — الردُّ JSON، أو `null`، أو `"auth"` */
  api: (path: string, ms?: number) => Promise<unknown>;
  go: (url: string) => void;
  /**
   * 🆕 T869 — سببُ آخر طلبٍ لم يُجب، للقياس (خالد ٨ ديسمبر: استيرادٌ توقّف عند أوّل قراءة بعد ٢٫٢ ثانية بلا سبب): `s<رقم>` ردُّ
   * كرانشي رول برقمه · `s0` لا رمزَ أو انقطاعٌ في الصفحة · `nav` الصفحةُ انتقلت والطلبُ معلّق · `time` لم يُجب في مهلته · `json` ردٌّ لا يُقرأ
   */
  why: () => string;
};

type Props = {
  url: string;
  mode: "visible" | "hidden";
  onReady?: (r: CrReady, path: string) => void;
  /** 🆕 T919 — `why`: لماذا «خرجت» (`ref.<ردّ الرمز>` · `h.<المضيف>`) — للقياس وحدَه */
  onPageState?: (s: CrPageState, path: string, why: string) => void;
  onNav?: (url: string) => void;
  onSocialBlocked?: () => void;
  signOut?: boolean;
};

export const CrWeb = forwardRef<CrWebRef, Props>(function CrWeb({ url, mode, onReady, onPageState, onNav, onSocialBlocked, signOut }, ref) {
  const web = useRef<WebView<object>>(null);
  const seq = useRef(0);
  const pending = useRef(new Map<number, (v: unknown) => void>());
  const lastWhy = useRef("");

  useImperativeHandle(
    ref,
    () => ({
      api: (path, ms = 30_000) =>
        new Promise((resolve) => {
          const id = ++seq.current;
          /* سببُ الفشل لآخر طلب لا لطلبٍ قديمٍ نجح بعده غيرُه */
          lastWhy.current = "";
          const timer = setTimeout(() => {
            pending.current.delete(id);
            lastWhy.current = "time";
            resolve(null);
          }, ms);
          pending.current.set(id, (v) => {
            clearTimeout(timer);
            resolve(v);
          });
          web.current?.injectJavaScript(`window.__lz && window.__lz.api(${id}, ${JSON.stringify(path)}); true;`);
        }),
      go: (next) => web.current?.injectJavaScript(`location.href = ${JSON.stringify(next)}; true;`),
      why: () => lastWhy.current,
    }),
    [],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: { t?: string; id?: number; status?: number; body?: string; state?: CrPageState; path?: string; profileId?: string; name?: string; why?: string };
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
        /* 🆕 T919 — سببُ الصفحة نفسِها إن قالته (مصدرُ الردّ · ردُّ الرمز)، وإلّا الرقمُ وحدَه */
        if (m.status !== 200 || !m.body) lastWhy.current = (m.why || `s${m.status ?? 0}`).slice(0, 16);
        try {
          done(m.status === 200 && m.body ? JSON.parse(m.body) : null);
        } catch {
          lastWhy.current = "json";
          done(null);
        }
      } else if (m.t === "ready" && typeof m.profileId === "string") {
        onReady?.({ profileId: m.profileId, name: m.name ?? "" }, m.path ?? "");
      } else if (m.t === "state" && m.state) {
        onPageState?.(m.state, m.path ?? "", (m.why ?? "").replace(/[^\w.-]+/g, ".").slice(0, 16));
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
        /* 🆕 T919 — هويّةُ الجهاز (أندرويد: متصفّحُه كما هو · آيفون: سفاري الجوّال) — لا «كروم ويندوز» من هاتف */
        userAgent={DEVICE_UA}
        /* 🆕 T927 — الظاهرةُ تُعلَّم قبل السكربت: وحدَها تنتقل إلى «مَن يشاهد؟» */
        injectedJavaScriptBeforeContentLoaded={signOut ? undefined : CAP}
        /* 🆕 T944 — الالتقاطُ مرّةً ثانيةً مع السكربت: قد يجري سكربتُ ما قبل التحميل في أندرويد بعد سكربتات الصفحة (`__lzCap` يمنع التكرار) */
        injectedJavaScript={signOut ? SIGN_OUT : `window.__lzCrVisible = ${mode === "visible" ? "true" : "false"};\n${CAP}\n${BOOT}`}
        onMessage={onMessage}
        onLoadStart={onLoadStart}
        onNavigationStateChange={(n: WebViewNavigation) => onNav?.(n.url)}
        /* كلُّ رابطٍ يمرّ بالحارس تحت (T657): ما ليس https يُردّ ولا يُسلَّم لأندرويد */
        originWhitelist={["*"]}
        /* صفحاتُ كرانشي رول وحدها، ومعها فحصُ «لستُ روبوتاً» حين يطلبه الدخول (Cloudflare · reCAPTCHA · hCaptcha). دخولُ جوجل وأبل
           وفيسبوك يُمنع ويُقال لماذا */
        onShouldStartLoadWithRequest={(r) => {
          if (/^https:\/\/(accounts\.google\.com|appleid\.apple\.com|([a-z0-9-]+\.)*facebook\.com)(\/|$)/i.test(r.url)) {
            onSocialBlocked?.();
            return false;
          }
          /* إطارٌ داخل الصفحة (آيفون يسأل عنه أيضاً) — فحصُ «لستُ روبوتاً» أيّاً كان مزوّدُه لم يُقَس، فلا يُمنع ما دام https */
          /* 🆕 T919 — ومعه `about:` و`blob:` و`data:`: إطارُ Cloudflare يكتب فيها (درسُ آيفون في Serializd، T883) */
          if (r.isTopFrame === false) return /^(https:|about:|data:|blob:)/i.test(r.url);
          return (
            /^https:\/\/([a-z0-9-]+\.)*crunchyroll\.com(\/|$)/i.test(r.url) ||
            /^https:\/\/challenges\.cloudflare\.com\//i.test(r.url) ||
            /^https:\/\/(www\.google\.com|www\.recaptcha\.net)\/recaptcha\//i.test(r.url) ||
            r.url === "about:blank"
          );
        }}
        javaScriptEnabled
        domStorageEnabled
        /* 🆕 T919 — إطارُ فحص Cloudflare من نطاقه هو (`challenges.cloudflare.com`): بلا كوكي الطرف الثالث لا يحفظ أنّه مرّ (درسُ T879) */
        thirdPartyCookiesEnabled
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

import { test } from "node:test";
import assert from "node:assert/strict";
import { alertWord, linkAlertKey, linkAlertOfSync, linkAlertText } from "./linkAlert.ts";

test("علامةُ مزامنةٍ فاشلة ⇢ تنبيه؛ وما يعالجه العضوُ بنفسه لا ينبّه", () => {
  assert.deepEqual(linkAlertOfSync({ kind: "manual", result: "unreadable" }), { what: "netflix", code: "unreadable", hands: true });
  assert.deepEqual(linkAlertOfSync({ kind: "disney.auto", result: "unreadable" }), { what: "disney", code: "unreadable", hands: false });
  /* خطوةُ دخولٍ مُنعت ليست فشلَ ربط — الدخولُ يكمل بعدها */
  assert.equal(linkAlertOfSync({ kind: "disney.login", result: "blocked" }), null);
  assert.equal(linkAlertOfSync({ kind: "prime.login", result: "unreadable" }), null);
  assert.deepEqual(linkAlertOfSync({ kind: "shahid.import", result: "server" }), { what: "shahid", code: "server", hands: true });
  for (const result of ["ok", "signed-out", "profile", "stopped", "wait", "gate"]) assert.equal(linkAlertOfSync({ kind: "auto", result }), null, result);
  /* علاماتُ التشخيص ليست مزامنة */
  assert.equal(linkAlertOfSync({ kind: "disney.read", result: "server" }), null);
  assert.equal(linkAlertOfSync({ kind: "kodi", result: "server" }), null);
  assert.equal(linkAlertOfSync({ kind: "evil.auto", result: "unreadable" }), null);
  assert.equal(linkAlertOfSync(null), null);
  assert.equal(linkAlertOfSync({ kind: 5, result: "unreadable" }), null);
});

test("المفتاح: ساعةٌ لمن يربط بيده، ويومٌ للخلفيّة — وبلا هويّة", () => {
  const at = Date.parse("2026-12-08T01:30:00Z");
  assert.equal(linkAlertKey({ what: "trakt", code: "http_500", hands: true }, at), "linkfail:trakt:http_500:2026-12-08T01");
  /* T837 — رفضٌ من حساب العضو: مرّةً في اليوم */
  assert.equal(linkAlertKey({ what: "trakt", code: "invalid_grant", hands: true }, at), "linkfail:trakt:invalid_grant:day:2026-12-08");
  /* وكثرتُه في ساعةٍ تعيده ساعيّاً بمفتاحٍ آخر */
  assert.equal(linkAlertKey({ what: "trakt", code: "invalid_grant", hands: true }, at, true), "linkfail:trakt:invalid_grant:burst:2026-12-08T01");
  assert.match(linkAlertText({ what: "trakt", code: "invalid_grant", hands: true }, true).title, /بكثرة/);
  assert.equal(linkAlertKey({ what: "netflix", code: "server", hands: true }, at, true), "linkfail:netflix:server:2026-12-08T01");
  assert.equal(linkAlertKey({ what: "netflix", code: "unreadable", hands: false }, at), "linkfail:netflix:unreadable:bg:2026-12-08");
});

test("النصّ والكلمةُ الآمنة", () => {
  assert.equal(linkAlertText({ what: "trakt", code: "import", hands: true }).title, "فشل استيراد Trakt");
  assert.equal(linkAlertText({ what: "trakt", code: "invalid_grant", hands: true }).title, "Trakt رفض استيراد عضو");
  /* T901 — السببُ كما قاله Trakt، ولا تخمينَ عن حساب العضو؛ ونصٌّ لم ينقَّ لا يدخل */
  const refused = { what: "trakt", code: "invalid_grant", hands: true };
  const said = "this_user_not_allowed_to_sign_in_to_this_client";
  assert.match(linkAlertText(refused, false, said).body, /«this user not allowed to sign in to this client»/);
  assert.match(linkAlertText(refused, true, said).body, /«this user not allowed to sign in to this client».*عطلاً/);
  assert.match(linkAlertText(refused).body, /لم يذكر Trakt السبب/);
  assert.doesNotMatch(linkAlertText(refused, false, "a@b.com Secret").body, /Secret/);
  assert.doesNotMatch(linkAlertText(refused).body, /مربوط/);
  assert.equal(linkAlertText({ what: "netflix", code: "server", hands: true }).title, "فشل ربط Netflix");
  assert.match(linkAlertText({ what: "disney", code: "unreadable", hands: false }).body, /خلفية/);
  /* T839 — أجهزةُ البيت والملفّات */
  assert.equal(linkAlertText({ what: "kodi", code: "link", hands: true }).title, "فشل ربط Kodi");
  assert.equal(linkAlertText({ what: "plex", code: "position", hands: false }).title, "Plex: رسالة لم تُسجَّل");
  assert.match(linkAlertText({ what: "plex", code: "position", hands: false }).body, /لم تُحفظ/);
  assert.equal(linkAlertText({ what: "home", code: "record", hands: false }).title, "سيرفر البيت: رسالة لم تُسجَّل");
  assert.match(linkAlertText({ what: "kodi", code: "resume", hands: false }).body, /resume/);
  assert.equal(linkAlertText({ what: "netflix", code: "position", hands: false }).title, "Netflix: موضع لم يُحفظ");
  assert.match(linkAlertText({ what: "netflix", code: "position", hands: false }).body, /الربط نفسه سليم/);
  assert.equal(linkAlertText({ what: "netflix", code: "apply", hands: false }).title, "فشل ربط Netflix");
  assert.match(linkAlertText({ what: "netflix", code: "apply", hands: false }).body, /خلفية/);
  assert.equal(linkAlertText({ what: "file", code: "finish", hands: true }).title, "فشل استيراد ملف");
  assert.equal(linkAlertKey({ what: "plex", code: "position", hands: false }, Date.parse("2026-12-08T01:20:00Z")), "linkfail:plex:position:bg:2026-12-08");
  assert.equal(linkAlertKey({ what: "kodi", code: "link", hands: true }, Date.parse("2026-12-08T01:20:00Z")), "linkfail:kodi:link:2026-12-08T01");
  assert.equal(linkAlertText({ what: "file", code: "apply", hands: true }).title, "فشل استيراد ملف");
  assert.match(linkAlertText({ what: "file", code: "apply", hands: true }).body, /يستورد/);
  assert.equal(alertWord("invalid_grant"), "invalid_grant");
  assert.equal(alertWord("free text <b>"), "-");
  assert.equal(alertWord(null), "-");
});

test("T848 — rows the database refused say so, not «link failed»", () => {
  assert.equal(linkAlertText({ what: "file", code: "write", hands: true }).title, "استيراد ملف: صفوف لم تُحفظ");
  assert.match(linkAlertText({ what: "file", code: "write", hands: true }).body, /قبل ساعة/);
  assert.equal(linkAlertText({ what: "netflix", code: "write", hands: false }).title, "Netflix: صفوف لم تُحفظ");
  assert.match(linkAlertText({ what: "netflix", code: "write", hands: false }).body, /اليوم/);
});

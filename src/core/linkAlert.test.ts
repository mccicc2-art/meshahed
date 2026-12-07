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
  assert.equal(linkAlertKey({ what: "trakt", code: "invalid_grant", hands: true }, at), "linkfail:trakt:invalid_grant:2026-12-08T01");
  assert.equal(linkAlertKey({ what: "netflix", code: "unreadable", hands: false }, at), "linkfail:netflix:unreadable:bg:2026-12-08");
});

test("النصّ والكلمةُ الآمنة", () => {
  assert.equal(linkAlertText({ what: "trakt", code: "invalid_grant", hands: true }).title, "فشل ربط Trakt");
  assert.match(linkAlertText({ what: "disney", code: "unreadable", hands: false }).body, /خلفية/);
  assert.equal(alertWord("invalid_grant"), "invalid_grant");
  assert.equal(alertWord("free text <b>"), "-");
  assert.equal(alertWord(null), "-");
});

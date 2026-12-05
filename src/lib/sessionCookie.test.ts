import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeSessionCookie, sessionAccessToken, sessionCookieParts } from "./sessionCookie.ts";

const b64url = (s: string) => Buffer.from(s).toString("base64url");
const jwt = (payload: object) => `${b64url('{"alg":"ES256"}')}.${b64url(JSON.stringify(payload))}.sig`;

test("access token from a plain cookie", () => {
  const token = jwt({ sub: "u1", exp: 2_000_000_000 });
  const parts = [JSON.stringify({ access_token: token, refresh_token: "r" })];
  assert.equal(sessionAccessToken(parts), token);
  assert.deepEqual(decodeSessionCookie(parts), { sub: "u1", exp: 2_000_000_000 });
});

test("access token from a split base64 cookie", () => {
  const token = jwt({ sub: "u2", exp: 1 });
  const raw = `base64-${Buffer.from(JSON.stringify({ access_token: token })).toString("base64url")}`;
  const cookies = [
    { name: "sb-x-auth-token.1", value: raw.slice(20) },
    { name: "sb-x-auth-token.0", value: raw.slice(0, 20) },
    { name: "sb-x-auth-token-code-verifier", value: "zzz" },
  ];
  assert.equal(sessionAccessToken(sessionCookieParts(cookies)), token);
});

test("malformed cookies give null", () => {
  assert.equal(sessionAccessToken([]), null);
  assert.equal(sessionAccessToken(["{"]), null);
  assert.equal(sessionAccessToken([JSON.stringify({ access_token: "not-a-jwt" })]), null);
  assert.equal(decodeSessionCookie([JSON.stringify({})]), null);
});

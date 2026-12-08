import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { episodesFromHistory, pickOAuthError, pickOAuthKeys, pickOAuthReason, traktAuthorizeUrl, traktConfigured, traktHeaders, traktPkce } from "./trakt.ts";

test("PKCE verifier is 43–128 url-safe chars and the challenge is its S256", async () => {
  const { verifier, challenge } = await traktPkce();
  assert.match(verifier, /^[A-Za-z0-9\-_]{43,128}$/);
  const expected = createHash("sha256").update(verifier).digest("base64url");
  assert.equal(challenge, expected);
});

test("two runs never share a verifier", async () => {
  const a = await traktPkce();
  const b = await traktPkce();
  assert.notEqual(a.verifier, b.verifier);
});

test("authorize URL carries the challenge and S256, never a secret", () => {
  process.env.TRAKT_CLIENT_ID = "test-id";
  process.env.TRAKT_CLIENT_SECRET = "should-not-appear";
  const u = new URL(traktAuthorizeUrl("https://loopztv.com/api/trakt/callback", "st", "ch"));
  assert.equal(u.searchParams.get("code_challenge"), "ch");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("client_id"), "test-id");
  assert.equal(u.toString().includes("should-not-appear"), false);
});

test("configured needs only the client id (PKCE apps have no secret)", () => {
  process.env.TRAKT_CLIENT_ID = "test-id";
  delete process.env.TRAKT_CLIENT_SECRET;
  assert.equal(traktConfigured(), true);
  delete process.env.TRAKT_CLIENT_ID;
  assert.equal(traktConfigured(), false);
});

test("authorize goes to auth.trakt.tv", () => {
  process.env.TRAKT_CLIENT_ID = "test-id";
  const u = new URL(traktAuthorizeUrl("https://loopztv.com/api/trakt/callback", "st", "ch"));
  assert.equal(u.host, "auth.trakt.tv");
});

test("every request carries Trakt's required headers; bearer only when a token is given", () => {
  process.env.TRAKT_CLIENT_ID = "test-id";
  const h = traktHeaders();
  assert.equal(h["trakt-api-key"], "test-id");
  assert.equal(h["trakt-api-version"], "2");
  assert.match(h["user-agent"], /^Loopz\//);
  assert.equal(h["content-type"], "application/json");
  assert.equal("authorization" in h, false);
  assert.equal(traktHeaders("tok").authorization, "Bearer tok");
});

test("history → episodes: rewatches fold onto the latest date, non-episodes and bad rows are dropped", () => {
  const eps = episodesFromHistory([
    { type: "episode", watched_at: "2026-11-01T10:00:00.000Z", episode: { season: 1, number: 1 } },
    { type: "episode", watched_at: "2026-11-18T10:00:00.000Z", episode: { season: 1, number: 1 } },
    { type: "episode", watched_at: "2026-11-02T10:00:00.000Z", episode: { season: 1, number: 2 } },
    { type: "movie", watched_at: "2026-11-02T10:00:00.000Z" },
    { type: "episode", episode: { season: 1 } },
  ]);
  assert.deepEqual(
    eps.sort((a, b) => a.e - b.e),
    [
      { s: 1, e: 1, at: "2026-11-18T10:00:00.000Z" },
      { s: 1, e: 2, at: "2026-11-02T10:00:00.000Z" },
    ],
  );
});

test("history → episodes keeps a watch with no date (the import stamps it)", () => {
  assert.deepEqual(episodesFromHistory([{ type: "episode", episode: { season: 0, number: 3 } }]), [{ s: 0, e: 3, at: undefined }]);
});

test("A-70: pickOAuthError keeps only a short OAuth error code", () => {
  assert.equal(pickOAuthError({ error: "invalid_grant", error_description: "free text" }), "invalid_grant");
  assert.equal(pickOAuthError({ error: "invalid_client" }), "invalid_client");
  assert.equal(pickOAuthError({ error: "Bad Request with spaces" }), "-");
  assert.equal(pickOAuthError({ error: 42 }), "-");
  assert.equal(pickOAuthError({ message: "x" }), "-");
  assert.equal(pickOAuthError(null), "-");
  assert.equal(pickOAuthError("invalid_grant"), "-");
});

/* 🆕 T507 — تعليقاتُ Trakt ⇐ آراء */
import { reviewsFromComments } from "./trakt.ts";

test("Trakt comments: one latest review per title, spoiler tags stripped and flagged, episode comments ignored", () => {
  const out = reviewsFromComments([
    { type: "movie", movie: { title: "Dune", ids: { tmdb: 1 } }, comment: { comment: "old take", created_at: "2023-01-01T00:00:00Z", user_stats: { rating: 7 } } },
    { type: "movie", movie: { title: "Dune", ids: { tmdb: 1 } }, comment: { comment: "new take [spoiler]he wins[/spoiler]", created_at: "2024-01-01T00:00:00Z" } },
    { type: "episode", show: { title: "S", ids: { tmdb: 2 } }, comment: { comment: "ep words", created_at: "2024-01-01T00:00:00Z" } },
    { type: "show", show: { title: "S", ids: { tmdb: 2 } }, comment: { comment: "show words", spoiler: true, created_at: "2024-02-01T00:00:00Z", user_stats: { rating: 9 } } },
    { type: "movie", movie: { title: "No id", ids: {} }, comment: { comment: "x" } },
  ]);
  assert.equal(out.length, 2);
  const dune = out.find((r) => r.kind === "movie");
  assert.equal(dune?.text, "new take he wins");
  assert.equal(dune?.spoiler, true);
  assert.equal(dune?.rating, undefined);
  const show = out.find((r) => r.kind === "tv");
  assert.equal(show?.spoiler, true);
  assert.equal(show?.rating, 9);
});

/* 🆕 ما قُيِّم أو عُلِّق عليه ولم يُعلَّم مشاهَداً ⇐ مشاهَد (أحمد ٢٢ نوفمبر) */
import { unwatchedRatedOrReviewed } from "./trakt.ts";

test("Trakt rated or commented but unwatched titles come in as watched; watched ones are left alone", () => {
  const out = unwatchedRatedOrReviewed(
    [
      { rating: 8, rated_at: "2025-05-01T10:00:00Z", show: { title: "MobLand", ids: { tmdb: 247718 } } },
      { rating: 9, rated_at: "2024-01-01T00:00:00Z", show: { title: "Watched", ids: { tmdb: 1 } } },
    ],
    [{ rating: 0, rated_at: "2024-01-01T00:00:00Z", movie: { title: "Bad rating", ids: { tmdb: 5 } } }],
    [
      { kind: "tv", tmdbId: 247718, title: "MobLand", text: "x", at: "2025-06-01T00:00:00Z", spoiler: false },
      { kind: "movie", tmdbId: 7, title: "Commented only", text: "y", at: "2023-03-03T00:00:00Z", spoiler: false },
    ],
    { shows: [{ tmdbId: 1 }], movies: [] },
  );
  assert.deepEqual(out.shows, [{ tmdbId: 247718, title: "MobLand", episodes: [], rating: 8, allAired: true, at: "2025-05-01T10:00:00Z" }]);
  assert.equal(out.movies.length, 2);
  assert.equal(out.movies.find((m) => m.tmdbId === 5)?.rating, undefined);
  assert.deepEqual(out.movies.find((m) => m.tmdbId === 7), { tmdbId: 7, title: "Commented only", at: "2023-03-03T00:00:00Z", rating: undefined });
});

test("T836: token exchange and revoke go to auth.trakt.tv, data calls stay on api.trakt.tv", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("./trakt.ts", import.meta.url), "utf8");
  assert.match(src, /fetch\(`\$\{AUTH\}\/oauth\/token`/);
  assert.match(src, /fetch\(`\$\{AUTH\}\/oauth\/revoke`/);
  assert.doesNotMatch(src, /\$\{API\}\/oauth\//);
  assert.match(src, /const AUTH = "https:\/\/auth\.trakt\.tv";/);
});

test("T836: pickOAuthReason keeps a short lowercase description only", () => {
  assert.equal(pickOAuthReason({ error: "invalid_grant", error_description: "invalid code" }), "invalid_code");
  assert.equal(pickOAuthReason({ error_description: "Session not found" }), "session_not_found");
  /* T837 — أوسع: أرقامٌ وعلاماتُ ترقيم تمرّ كلماتٍ، وما طال من كلمةٍ (رمزٌ) يسقط */
  assert.equal(pickOAuthReason({ error_description: "You have reached the limit of 1 connected app." }), "you_have_reached_the_limit_of_1_connected_app");
  assert.equal(pickOAuthReason({ error_description: "code 0123456789abcdef0123456789abcdef is invalid" }), "code_is_invalid");
  /* الكلمةُ تُحكم كاملة: رمزٌ بشرطاتٍ، مُتحقِّق، رابط، بريد، اسمُ مستخدم — لا قطعةَ منها تمرّ */
  assert.equal(pickOAuthReason({ error_description: "code 550e8400-e29b-41d4-a716-446655440000 is invalid" }), "code_is_invalid");
  assert.equal(pickOAuthReason({ error_description: "code verifier dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk mismatch" }), "code_verifier_mismatch");
  assert.equal(pickOAuthReason({ error_description: "user john.doe@gmail.com has reached the limit" }), "user_has_reached_the_limit");
  assert.equal(pickOAuthReason({ error_description: "User ahmed_1990 already has 1 connected app (Plex)" }), "user_already_has_1_connected_app_plex");
  assert.equal(pickOAuthReason({ error_description: "User ahmed already has 1 connected app" }), "user_already_has_1_connected_app");
  assert.equal(pickOAuthReason({ error_description: "redirect_uri https://loopztv.com/api/trakt/callback?code=abc123def456 mismatch" }), "mismatch");
  assert.equal(pickOAuthReason({ error_description: "code a1b2c3d4e5f6a7b8c9d0 expired" }), "code_expired");
  assert.equal(pickOAuthReason({ error_description: "a".repeat(80) }), "-");
  assert.equal(pickOAuthReason({ error_description: "x ".repeat(200) }).length <= 120, true);
  assert.equal(pickOAuthReason({}), "-");
  assert.equal(pickOAuthKeys({ error: "x", error_description: "y", "Weird Key": 1 }), "error,error_description");
  assert.equal(pickOAuthKeys("x"), "-");
});

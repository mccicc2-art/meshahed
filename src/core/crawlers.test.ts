import { test } from "node:test";
import assert from "node:assert/strict";
import { ANSWER_BOTS, BLOCKED_BOTS, PREVIEW_BOTS, crawlerVerdict, isPreviewBot, namedRobotsGroups } from "./crawlers.ts";

const UA = {
  oaiSearch: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot",
  chatgptUser: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  gptbot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
  claudeSearch: "Mozilla/5.0 (compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)",
  claudeBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  perplexity: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  seranking: "Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)",
  browser: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
};

test("answer bots read the three introduction pages only", () => {
  for (const ua of [UA.oaiSearch, UA.chatgptUser, UA.claudeSearch, UA.perplexity]) {
    for (const p of ["/", "/features", "/features/", "/privacy"]) assert.equal(crawlerVerdict(ua, p), "pass", `${ua} ${p}`);
    for (const p of ["/movie/550", "/show/1399", "/terms", "/u/ahmed", "/lists/1", "/featuresx"]) {
      assert.equal(crawlerVerdict(ua, p), "block", `${ua} ${p}`);
    }
  }
});

test("training crawlers and SEO scrapers stay out of everything", () => {
  for (const ua of [UA.gptbot, UA.claudeBot, UA.seranking]) {
    for (const p of ["/", "/features", "/movie/550"]) assert.equal(crawlerVerdict(ua, p), "block", `${ua} ${p}`);
  }
});

test("everyone may read robots.txt, browsers and search engines pass", () => {
  for (const ua of [UA.gptbot, UA.oaiSearch, UA.seranking]) assert.equal(crawlerVerdict(ua, "/robots.txt"), "pass");
  for (const p of ["/", "/movie/550", "/show/1399"]) {
    assert.equal(crawlerVerdict(UA.browser, p), "pass");
    assert.equal(crawlerVerdict(UA.googlebot, p), "pass");
  }
});

test("a name is never in both lists", () => {
  const blocked = new Set<string>(BLOCKED_BOTS.map((b) => b.toLowerCase()));
  for (const a of ANSWER_BOTS) assert.equal(blocked.has(a.toLowerCase()), false, a);
});

test("robots groups allow the exact pages and disallow the rest", () => {
  const txt = namedRobotsGroups().join("\n");
  assert.match(txt, /User-agent: OAI-SearchBot\nAllow: \/\$\nAllow: \/features\$\nAllow: \/privacy\$\nDisallow: \/\n/);
  assert.match(txt, /User-agent: GPTBot\nDisallow: \/\n/);
  assert.doesNotMatch(txt, /User-agent: GPTBot\nAllow/);
});

test("link-preview bots are recognised, browsers and blocked crawlers are not", () => {
  assert.ok(isPreviewBot("Twitterbot/1.0"));
  assert.ok(isPreviewBot("WhatsApp/2.23.20.0 A"));
  assert.ok(isPreviewBot("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"));
  assert.ok(!isPreviewBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148"));
  assert.ok(!isPreviewBot("Mozilla/5.0 (compatible; GPTBot/1.2)"));
  for (const b of PREVIEW_BOTS) assert.ok(!(BLOCKED_BOTS as readonly string[]).includes(b));
});

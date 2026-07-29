import assert from "node:assert/strict";
import test from "node:test";

import { renderSiteHtml } from "../src/config/siteMetadata.js";
import { resolveSiteConfig } from "../src/config/siteConfig.js";

const TEMPLATE = `<!doctype html>
<html lang="__SITE_LOCALE__">
  <head>
    <meta name="description" content="__SITE_DESCRIPTION__" />
    <meta property="og:locale" content="__OG_LOCALE__" />
    <meta property="og:title" content="__SITE_TITLE__" />
    <!-- site:head -->
    <title>__SITE_TITLE__</title>
  </head>
</html>`;

test("public HTML defaults contain useful metadata without private brand paths", () => {
  const html = renderSiteHtml(TEMPLATE, resolveSiteConfig({}));

  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Orbital Timepiece<\/title>/);
  assert.match(html, /<link rel="manifest" href="\/site\.webmanifest" \/>/);
  assert.doesNotMatch(html, /og:image|apple-touch-icon|\/branding\//);
});

test("HTML rendering escapes text and injects configured canonical brand links", () => {
  const config = resolveSiteConfig({
    VITE_SITE_TITLE: "Clock & <Orbit>",
    VITE_SITE_DESCRIPTION: 'Time & "space"',
    VITE_SITE_URL: "https://clock.example/",
    VITE_SITE_LOCALE: "zh-CN",
    VITE_BRAND_ENABLED: "true",
    VITE_BRAND_ASSET_BASE: "/private-brand",
  });
  const html = renderSiteHtml(TEMPLATE, config);

  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<title>Clock &amp; &lt;Orbit&gt;<\/title>/);
  assert.match(html, /content="Time &amp; &quot;space&quot;"/);
  assert.match(html, /content="zh_CN"/);
  assert.match(html, /rel="canonical" href="https:\/\/clock\.example\/"/);
  assert.match(html, /rel="icon"[^>]+href="\/private-brand\/favicon-32x32\.png"/);
  assert.match(html, /property="og:image" content="https:\/\/clock\.example\/private-brand\/og-image\.png"/);
  assert.match(html, /name="twitter:image" content="https:\/\/clock\.example\/private-brand\/og-image\.png"/);
});

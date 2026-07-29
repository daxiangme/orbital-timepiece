import { BRAND_ASSETS } from "./brandAssets.js";

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toOpenGraphLocale(locale) {
  return locale.replace("-", "_");
}

function absoluteAssetUrl(config, relativeUrl) {
  return config.siteUrl ? `${config.siteUrl}${relativeUrl}` : relativeUrl;
}

function createHeadTags(config) {
  const tags = ['<link rel="manifest" href="/site.webmanifest" />'];

  if (config.siteUrl) {
    const canonicalUrl = `${config.siteUrl}/`;
    tags.push(
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    );
  }

  if (config.brand.enabled) {
    const faviconUrl = `${config.brand.assetBase}/${BRAND_ASSETS.favicon}`;
    const appleTouchUrl = `${config.brand.assetBase}/${BRAND_ASSETS.appleTouchIcon}`;
    const socialImageUrl = absoluteAssetUrl(
      config,
      `${config.brand.assetBase}/${BRAND_ASSETS.socialImage}`,
    );

    tags.push(
      `<link rel="icon" type="image/png" sizes="32x32" href="${escapeHtml(faviconUrl)}" />`,
      `<link rel="apple-touch-icon" sizes="180x180" href="${escapeHtml(appleTouchUrl)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
      `<meta property="og:image" content="${escapeHtml(socialImageUrl)}" />`,
      `<meta property="og:image:alt" content="${escapeHtml(config.siteTitle)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(socialImageUrl)}" />`,
    );
  } else {
    tags.push('<meta name="twitter:card" content="summary" />');
  }

  return tags.join("\n    ");
}

export function renderSiteHtml(template, config) {
  if (!template.includes("<!-- site:head -->")) {
    throw new Error("index.html must contain the <!-- site:head --> marker");
  }

  const replacements = {
    __SITE_LOCALE__: config.siteLocale,
    __OG_LOCALE__: toOpenGraphLocale(config.siteLocale),
    __SITE_TITLE__: config.siteTitle,
    __SITE_DESCRIPTION__: config.siteDescription,
  };

  let html = template;
  for (const [token, value] of Object.entries(replacements)) {
    html = html.replaceAll(token, escapeHtml(value));
  }

  return html.replace("<!-- site:head -->", createHeadTags(config));
}

const DEFAULTS = Object.freeze({
  siteTitle: "Orbital Timepiece",
  siteDescription: "An interactive orbital clock.",
  siteUrl: "",
  siteLocale: "en",
  timeZone: "Asia/Shanghai",
  locationLabel: "ASIA / SHANGHAI · UTC+08",
  brandAssetBase: "/branding",
  icpUrl: "https://beian.miit.gov.cn/",
});

function textOrDefault(value, fallback) {
  const text = typeof value === "string" ? value.trim() : "";
  return text || fallback;
}

function trimTrailingSlash(value) {
  return value.length > 1 ? value.replace(/\/+$/, "") : value;
}

function normalizePublicPath(value) {
  const path = textOrDefault(value, DEFAULTS.brandAssetBase);
  return trimTrailingSlash(path.startsWith("/") ? path : `/${path}`);
}

export function parseBoolean(value, fallback = false, key = "value") {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  throw new TypeError(
    `${key} must be one of true, false, 1, 0, yes, no, on, or off`,
  );
}

export function resolveSiteConfig(env = {}) {
  return {
    siteTitle: textOrDefault(env.VITE_SITE_TITLE, DEFAULTS.siteTitle),
    siteDescription: textOrDefault(
      env.VITE_SITE_DESCRIPTION,
      DEFAULTS.siteDescription,
    ),
    siteUrl: trimTrailingSlash(textOrDefault(env.VITE_SITE_URL, DEFAULTS.siteUrl)),
    siteLocale: textOrDefault(env.VITE_SITE_LOCALE, DEFAULTS.siteLocale),
    timeZone: textOrDefault(env.VITE_TIME_ZONE, DEFAULTS.timeZone),
    locationLabel: textOrDefault(
      env.VITE_LOCATION_LABEL,
      DEFAULTS.locationLabel,
    ),
    brand: {
      enabled: parseBoolean(
        env.VITE_BRAND_ENABLED,
        false,
        "VITE_BRAND_ENABLED",
      ),
      assetBase: normalizePublicPath(env.VITE_BRAND_ASSET_BASE),
    },
    icp: {
      enabled: parseBoolean(env.VITE_ICP_ENABLED, false, "VITE_ICP_ENABLED"),
      number: textOrDefault(env.VITE_ICP_NUMBER, ""),
      url: trimTrailingSlash(textOrDefault(env.VITE_ICP_URL, DEFAULTS.icpUrl)),
    },
  };
}

export function validateSiteConfig(config) {
  if (config.icp.enabled && !config.icp.number) {
    throw new Error(
      "VITE_ICP_NUMBER is required when VITE_ICP_ENABLED is true",
    );
  }

  try {
    new Intl.DateTimeFormat(config.siteLocale, { timeZone: config.timeZone });
  } catch (error) {
    throw new Error(
      `Invalid VITE_SITE_LOCALE or VITE_TIME_ZONE: ${error.message}`,
      { cause: error },
    );
  }

  return config;
}

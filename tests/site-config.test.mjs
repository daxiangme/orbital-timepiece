import assert from "node:assert/strict";
import test from "node:test";

import {
  parseBoolean,
  resolveSiteConfig,
  validateSiteConfig,
} from "../src/config/siteConfig.js";

test("site config has publish-safe defaults", () => {
  const config = resolveSiteConfig({});

  assert.equal(config.siteTitle, "Orbital Timepiece");
  assert.equal(config.siteDescription, "An interactive orbital clock.");
  assert.equal(config.siteLocale, "en");
  assert.equal(config.timeZone, "Asia/Shanghai");
  assert.equal(config.locationLabel, "ASIA / SHANGHAI · UTC+08");
  assert.deepEqual(config.brand, {
    enabled: false,
    assetBase: "/branding",
  });
  assert.deepEqual(config.icp, {
    enabled: false,
    number: "",
    url: "https://beian.miit.gov.cn",
  });
});

test("site config trims public text values and normalizes the brand base", () => {
  const config = resolveSiteConfig({
    VITE_SITE_TITLE: "  My Clock  ",
    VITE_SITE_DESCRIPTION: "  A quiet clock.  ",
    VITE_SITE_URL: " https://clock.example/ ",
    VITE_SITE_LOCALE: " zh-CN ",
    VITE_TIME_ZONE: " Asia/Shanghai ",
    VITE_LOCATION_LABEL: " 上海 · UTC+08 ",
    VITE_BRAND_ASSET_BASE: "custom-brand/",
    VITE_ICP_NUMBER: " 沪ICP备00000000号-1 ",
    VITE_ICP_URL: " https://beian.miit.gov.cn ",
  });

  assert.equal(config.siteTitle, "My Clock");
  assert.equal(config.siteDescription, "A quiet clock.");
  assert.equal(config.siteUrl, "https://clock.example");
  assert.equal(config.siteLocale, "zh-CN");
  assert.equal(config.locationLabel, "上海 · UTC+08");
  assert.equal(config.brand.assetBase, "/custom-brand");
  assert.equal(config.icp.number, "沪ICP备00000000号-1");
  assert.equal(config.icp.url, "https://beian.miit.gov.cn");
});

test("boolean config accepts explicit build-time values", () => {
  for (const value of [true, "true", "1", "yes", "on"]) {
    assert.equal(parseBoolean(value, false, "FLAG"), true);
  }

  for (const value of [false, "false", "0", "no", "off"]) {
    assert.equal(parseBoolean(value, true, "FLAG"), false);
  }

  assert.equal(parseBoolean(undefined, true, "FLAG"), true);
  assert.throws(
    () => parseBoolean("sometimes", false, "FLAG"),
    /FLAG must be one of true, false, 1, 0, yes, no, on, or off/,
  );
});

test("ICP details are required only when the footer is enabled", () => {
  assert.doesNotThrow(() =>
    validateSiteConfig(
      resolveSiteConfig({
        VITE_ICP_ENABLED: "false",
      }),
    ),
  );

  assert.throws(
    () =>
      validateSiteConfig(
        resolveSiteConfig({
          VITE_ICP_ENABLED: "true",
          VITE_ICP_NUMBER: " ",
        }),
      ),
    /VITE_ICP_NUMBER is required when VITE_ICP_ENABLED is true/,
  );

  assert.doesNotThrow(() =>
    validateSiteConfig(
      resolveSiteConfig({
        VITE_ICP_ENABLED: "true",
        VITE_ICP_NUMBER: "沪ICP备00000000号-1",
      }),
    ),
  );
});

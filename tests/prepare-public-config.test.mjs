import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  BRAND_FILES,
  preparePublicConfig,
} from "../scripts/prepare-public-config.mjs";

async function withTempProject(run) {
  const projectDir = await mkdtemp(path.join(tmpdir(), "orbital-timepiece-"));
  try {
    await run(projectDir);
  } finally {
    await rm(projectDir, { recursive: true, force: true });
  }
}

test("preparation writes a brand-free manifest for a public clone", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    await preparePublicConfig({ env: {}, publicDir });

    const manifest = JSON.parse(
      await readFile(path.join(publicDir, "site.webmanifest"), "utf8"),
    );

    assert.equal(manifest.name, "Orbital Timepiece");
    assert.equal(manifest.description, "An interactive orbital clock.");
    assert.equal(manifest.lang, "en");
    assert.equal("icons" in manifest, false);
  });
});

test("brand cleanup removes only generated filenames", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    const brandDir = path.join(publicDir, "branding");
    await mkdir(brandDir, { recursive: true });
    await writeFile(path.join(brandDir, "icon-192.png"), "stale-brand");
    await writeFile(path.join(brandDir, "keep.txt"), "unrelated");

    await preparePublicConfig({ env: {}, publicDir });

    assert.equal(await readFile(path.join(brandDir, "keep.txt"), "utf8"), "unrelated");
    await assert.rejects(readFile(path.join(brandDir, "icon-192.png")), /ENOENT/);
  });
});

test("brand cleanup removes stale generated files from an older custom base", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    const brandAssetDir = path.join(projectDir, "private-brand");
    const previousBrandDir = path.join(publicDir, "previous-brand");
    await mkdir(brandAssetDir, { recursive: true });
    for (const fileName of BRAND_FILES) {
      await writeFile(path.join(brandAssetDir, fileName), `asset:${fileName}`);
    }

    await preparePublicConfig({
      env: {
        VITE_BRAND_ENABLED: "true",
        VITE_BRAND_ASSET_BASE: "/previous-brand",
      },
      publicDir,
      brandAssetDir,
    });
    assert.equal(
      await readFile(path.join(previousBrandDir, "og-image.png"), "utf8"),
      "asset:og-image.png",
    );

    await preparePublicConfig({ env: {}, publicDir });

    await assert.rejects(readFile(path.join(previousBrandDir, "og-image.png")), /ENOENT/);
  });
});

test("brand cleanup leaves matching filenames outside managed targets alone", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    const unmanagedDir = path.join(publicDir, "editorial");
    await mkdir(unmanagedDir, { recursive: true });
    await writeFile(path.join(unmanagedDir, "og-image.png"), "unmanaged-image");

    await preparePublicConfig({ env: {}, publicDir });

    assert.equal(
      await readFile(path.join(unmanagedDir, "og-image.png"), "utf8"),
      "unmanaged-image",
    );
  });
});

test("private brand sources must stay outside the public directory", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    const brandAssetDir = path.join(publicDir, "source-brand");
    await mkdir(brandAssetDir, { recursive: true });
    for (const fileName of BRAND_FILES) {
      await writeFile(path.join(brandAssetDir, fileName), `asset:${fileName}`);
    }

    await assert.rejects(
      preparePublicConfig({
        env: { VITE_BRAND_ENABLED: "true" },
        publicDir,
        brandAssetDir,
      }),
      /BRAND_ASSET_DIR must be outside the public directory/,
    );
  });
});

test("brand preparation requires and copies the fixed private asset set", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    const brandAssetDir = path.join(projectDir, "private-brand");

    await assert.rejects(
      preparePublicConfig({
        env: { VITE_BRAND_ENABLED: "true" },
        publicDir,
      }),
      /BRAND_ASSET_DIR is required when VITE_BRAND_ENABLED is true/,
    );

    await mkdir(brandAssetDir, { recursive: true });
    for (const fileName of BRAND_FILES) {
      await writeFile(path.join(brandAssetDir, fileName), `asset:${fileName}`);
    }

    await preparePublicConfig({
      env: {
        VITE_BRAND_ENABLED: "true",
        VITE_BRAND_ASSET_BASE: "/custom-brand",
      },
      publicDir,
      brandAssetDir,
    });

    for (const fileName of BRAND_FILES) {
      assert.equal(
        await readFile(path.join(publicDir, "custom-brand", fileName), "utf8"),
        `asset:${fileName}`,
      );
    }

    const manifest = JSON.parse(
      await readFile(path.join(publicDir, "site.webmanifest"), "utf8"),
    );
    assert.deepEqual(
      manifest.icons.map(({ src, sizes }) => ({ src, sizes })),
      [
        { src: "/custom-brand/icon-192.png", sizes: "192x192" },
        { src: "/custom-brand/icon-512.png", sizes: "512x512" },
      ],
    );
  });
});

test("brand preparation reports every missing file before copying", async () => {
  await withTempProject(async (projectDir) => {
    const publicDir = path.join(projectDir, "public");
    const brandAssetDir = path.join(projectDir, "private-brand");
    await mkdir(brandAssetDir, { recursive: true });
    await writeFile(path.join(brandAssetDir, "icon-192.png"), "partial");

    await assert.rejects(
      preparePublicConfig({
        env: { VITE_BRAND_ENABLED: "true" },
        publicDir,
        brandAssetDir,
      }),
      /Missing brand assets:.*favicon-32x32\.png.*apple-touch-icon\.png.*icon-512\.png.*og-image\.png/s,
    );
  });
});

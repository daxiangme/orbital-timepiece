import {
  access,
  copyFile,
  mkdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { BRAND_ASSETS, BRAND_FILE_NAMES } from "../src/config/brandAssets.js";
import {
  resolveSiteConfig,
  validateSiteConfig,
} from "../src/config/siteConfig.js";
import { loadProjectEnv, readModeArgument } from "./load-project-env.mjs";

export const BRAND_FILES = BRAND_FILE_NAMES;

const BRAND_STATE_FILE = "orbital-timepiece-brand-state.json";

function isInsideDirectory(rootDir, candidatePath) {
  const relative = path.relative(rootDir, candidatePath);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
  );
}

function resolveBrandTarget(publicDir, assetBase) {
  const segments = assetBase.split("/").filter(Boolean);
  if (
    segments.length === 0 ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error("VITE_BRAND_ASSET_BASE must be a safe root-relative path");
  }

  const publicRoot = path.resolve(publicDir);
  const targetDir = path.resolve(publicRoot, ...segments);
  if (!isInsideDirectory(publicRoot, targetDir) || targetDir === publicRoot) {
    throw new Error("VITE_BRAND_ASSET_BASE must stay inside the public directory");
  }
  return targetDir;
}

async function cleanBrandTarget(directory) {
  await Promise.all(
    BRAND_FILES.map((fileName) =>
      rm(path.join(directory, fileName), { force: true }),
    ),
  );
}

async function readPreviousBrandBase(stateFile) {
  try {
    const state = JSON.parse(await readFile(stateFile, "utf8"));
    return typeof state.assetBase === "string" ? state.assetBase : null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function findMissingFiles(sourceDir) {
  const missing = [];
  for (const fileName of BRAND_FILES) {
    try {
      await access(path.join(sourceDir, fileName));
    } catch {
      missing.push(fileName);
    }
  }
  return missing;
}

function createManifest(config) {
  const manifest = {
    name: config.siteTitle,
    short_name: config.siteTitle,
    description: config.siteDescription,
    lang: config.siteLocale,
    start_url: "/",
    display: "standalone",
    background_color: "#020706",
    theme_color: "#020706",
  };

  if (config.brand.enabled) {
    manifest.icons = [
      {
        src: `${config.brand.assetBase}/${BRAND_ASSETS.icon192}`,
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: `${config.brand.assetBase}/${BRAND_ASSETS.icon512}`,
        sizes: "512x512",
        type: "image/png",
      },
    ];
  }

  return manifest;
}

export async function preparePublicConfig({
  env = {},
  publicDir,
  brandAssetDir = env.BRAND_ASSET_DIR,
  stateDir,
}) {
  if (!publicDir) {
    throw new Error("publicDir is required");
  }

  const config = validateSiteConfig(resolveSiteConfig(env));
  const publicRoot = path.resolve(publicDir);
  const stateRoot = path.resolve(
    stateDir ?? path.join(path.dirname(publicRoot), ".vite"),
  );
  const stateFile = path.join(stateRoot, BRAND_STATE_FILE);
  await mkdir(publicRoot, { recursive: true });

  const brandTarget = resolveBrandTarget(publicRoot, config.brand.assetBase);
  let sourceDir;

  if (config.brand.enabled) {
    if (!brandAssetDir) {
      throw new Error(
        "BRAND_ASSET_DIR is required when VITE_BRAND_ENABLED is true",
      );
    }

    sourceDir = path.resolve(brandAssetDir);
    if (isInsideDirectory(publicRoot, sourceDir)) {
      throw new Error("BRAND_ASSET_DIR must be outside the public directory");
    }
    const missing = await findMissingFiles(sourceDir);
    if (missing.length > 0) {
      throw new Error(`Missing brand assets: ${missing.join(", ")}`);
    }
  }

  const previousBrandBase = await readPreviousBrandBase(stateFile);
  const managedTargets = new Set([brandTarget]);
  if (previousBrandBase) {
    managedTargets.add(resolveBrandTarget(publicRoot, previousBrandBase));
  }
  await Promise.all([...managedTargets].map(cleanBrandTarget));

  if (config.brand.enabled) {
    await mkdir(brandTarget, { recursive: true });
    await Promise.all(
      BRAND_FILES.map((fileName) =>
        copyFile(path.join(sourceDir, fileName), path.join(brandTarget, fileName)),
      ),
    );
    await mkdir(stateRoot, { recursive: true });
    await writeFile(
      stateFile,
      `${JSON.stringify({ assetBase: config.brand.assetBase })}\n`,
      "utf8",
    );
  } else {
    await rm(stateFile, { force: true });
  }

  const manifest = createManifest(config);
  await writeFile(
    path.join(publicRoot, "site.webmanifest"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  return config;
}

async function runFromCli() {
  const projectRoot = process.cwd();
  const mode = readModeArgument(process.argv.slice(2));
  const env = loadProjectEnv(mode, projectRoot);
  const brandAssetDir = env.BRAND_ASSET_DIR
    ? path.resolve(projectRoot, env.BRAND_ASSET_DIR)
    : undefined;

  await preparePublicConfig({
    env,
    publicDir: path.join(projectRoot, "public"),
    brandAssetDir,
  });
}

const isCliEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCliEntry) {
  await runFromCli();
}

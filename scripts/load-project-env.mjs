import { loadEnv } from "vite";

const SUPPORTED_MODES = new Set(["development", "production"]);

export function readModeArgument(args) {
  const modeFlagIndex = args.indexOf("--mode");
  const mode = modeFlagIndex >= 0 ? args[modeFlagIndex + 1] : undefined;
  if (!SUPPORTED_MODES.has(mode)) {
    throw new Error("Pass --mode development or --mode production");
  }
  return mode;
}

export function loadProjectEnv(mode, projectRoot) {
  return { ...loadEnv(mode, projectRoot, ""), ...process.env };
}

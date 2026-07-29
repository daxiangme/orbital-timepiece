import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import { loadProjectEnv } from "./scripts/load-project-env.mjs";
import {
  resolveSiteConfig,
  validateSiteConfig,
} from "./src/config/siteConfig.js";
import { renderSiteHtml } from "./src/config/siteMetadata.js";

export default defineConfig(({ mode }) => {
  const env = loadProjectEnv(mode, process.cwd());
  const siteConfig = validateSiteConfig(resolveSiteConfig(env));

  return {
    build: {
      outDir: "dist/client",
    },
    optimizeDeps: {
      include: ["react", "react-dom/client"],
    },
    server: {
      host: "0.0.0.0",
      allowedHosts: ["terminal.local"],
      warmup: {
        clientFiles: ["./src/main.jsx"],
      },
    },
    plugins: [
      react(),
      {
        name: "site-metadata",
        transformIndexHtml: {
          order: "pre",
          handler: (html) => renderSiteHtml(html, siteConfig),
        },
      },
    ],
  };
});

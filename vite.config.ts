import { register } from "./reader.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "local-public-notes",
      configureServer: register,
      configurePreviewServer: register,
    },
    {
      name: "local-refresh",
      apply: "serve",
      transformIndexHtml(html) {
        return html.replace(
          "connect-src 'self' ws://localhost:*",
          "script-src 'self' 'unsafe-inline'; connect-src 'self' ws://localhost:* ws://127.0.0.1:*",
        );
      },
    },
  ],
  base: "./",
  build: { chunkSizeWarningLimit: 1400 },
});

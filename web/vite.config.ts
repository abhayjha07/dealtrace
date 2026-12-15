import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => ({
  base: "./",
  define: { __DEMO__: mode === "public-demo" },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api/": {
        target:
          loadEnv(mode, ".", "API_TARGET").API_TARGET ||
          "http://127.0.0.1:8765",
        rewrite: (path) => path.slice(4),
      },
    },
  },
}));

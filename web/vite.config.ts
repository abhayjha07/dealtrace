import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => ({
  base: "./",
  define: { __DEMO__: mode === "public-demo" },
  server: {
    port: Number(loadEnv(mode, ".", "VITE_").VITE_PORT || 5173),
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
  build: {
    rolldownOptions: {
      onwarn(warning, warn) {
        if (
          warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          warning.message.includes("lucide-react")
        ) {
          return;
        }
        warn(warning);
      },
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/zrender")) return "vendor-zrender";
          if (id.includes("node_modules/echarts/lib/chart"))
            return "vendor-echarts-charts";
          if (id.includes("node_modules/echarts")) return "vendor-echarts-core";
          if (id.includes("node_modules/lucide-react")) return "vendor-icons";
          if (id.includes("node_modules/react")) return "vendor-react";
        },
      },
    },
  },
}));

import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const API_PREFIXES = ["/items", "/projects", "/ingest", "/gantt", "/ai", "/healthz"];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      API_PREFIXES.map((p) => [p, { target: "http://127.0.0.1:8000", changeOrigin: true }])
    ),
  },
});

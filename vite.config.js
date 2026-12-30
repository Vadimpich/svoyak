import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
const backend = "http://127.0.0.1:" + (process.env.QUIZ_BACKEND_PORT || "8787");
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      "/ws": { target: backend, ws: true },
      "/avatar": backend,
      "/asset": backend,
      "/bank": backend,
      "/import": backend,
      "/media": backend,
      "/qr": backend,
    },
  },
});

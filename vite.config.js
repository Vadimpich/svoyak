import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      "/ws": { target: "ws://localhost:8787", ws: true },
      "/avatar": "http://localhost:8787",
      "/bank": "http://localhost:8787",
      "/import": "http://localhost:8787",
      "/media": "http://localhost:8787",
      "/qr": "http://localhost:8787",
    },
  },
});

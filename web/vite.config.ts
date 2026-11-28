import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  server: {
    proxy: {
      "/api": { target: "http://127.0.0.1:8000", rewrite: path => path.replace(/^\/api/, "") },
      "/data/cache/images": "http://127.0.0.1:8000",
    },
    fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] },
  },
});

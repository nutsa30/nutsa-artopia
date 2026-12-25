// Separate local entry point, deliberately excluded from the public vite build.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

if (!process.argv[2]) throw Error("Provide a preview build directory");
await build({
  configFile: false,
  envFile: false,
  publicDir: false,
  plugins: [react()],
  define: { "import.meta.env.VITE_API_BASE": "window.location.origin" },
  build: {
    outDir: resolve(process.argv[2]),
    emptyOutDir: false,
    rollupOptions: { input: resolve("scripts/chat-preview.html") },
  },
});

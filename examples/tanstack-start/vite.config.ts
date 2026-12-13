import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { monicon } from "@monicon/vite";

export default defineConfig({
  server: {
    port: 3000,
  },
  plugins: [
    monicon(),
    tanstackStart(),
    // React's Vite plugin must come after TanStack Start's
    viteReact(),
  ],
});

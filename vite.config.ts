import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  base: "/cv-spruce/",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  build: {
    assetsInlineLimit: (filePath) => (filePath.endsWith(".woff2") ? false : undefined),
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("react-dom") || id.includes("react-router") || id.includes("/react/")) {
            return "react-vendor";
          }
          if (id.includes("framer-motion")) {
            return "motion-vendor";
          }
          if (id.includes("@radix-ui")) {
            return "radix-vendor";
          }
          if (id.includes("@supabase")) {
            return "supabase-vendor";
          }
          if (id.includes("recharts") || id.includes("lucide-react")) {
            return "ui-vendor";
          }
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "favicon-32x32.png"],
      manifest: {
        name: "CV Spruce — AI Career Co-Pilot",
        short_name: "CV Spruce",
        description: "Discover roles, tailor fact-grounded CVs & cover letters, and monitor applications.",
        theme_color: "#F6F7F2",
        background_color: "#F6F7F2",
        display: "standalone",
        scope: "/cv-spruce/",
        start_url: "/cv-spruce/",
        share_target: {
          action: "/cv-spruce/",
          method: "GET",
          params: { title: "title", text: "text", url: "url" },
        },
        icons: [
          {
            src: "android-chrome-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "android-chrome-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,ico,png,svg,webmanifest,woff2}"],
        globIgnores: [
          "**/placeholder.svg",
          "**/site.webmanifest",
          "**/assets/pdf-*.js",
          "**/assets/pdf.worker*.mjs",
          "**/assets/mammoth.browser.min-*.js",
          "**/assets/jetbrains-mono-{cyrillic,greek,vietnamese}*.woff2",
          "**/assets/space-grotesk-vietnamese*.woff2",
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              /\/assets\/(pdf-|pdf\.worker|mammoth\.browser\.min-|.*\.woff2$)/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "lazy-assets-cache",
              expiration: {
                maxEntries: 24,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));

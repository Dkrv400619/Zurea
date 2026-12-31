import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function resolveAppVersion(): { version: string; commit: string } {
  let pkgVersion = '2.5.0';
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    if (pkg?.version) pkgVersion = String(pkg.version);
  } catch {
    // ignore
  }
  let gitTag = '';
  let gitCommit = '';
  try {
    gitTag = execSync('git describe --tags --abbrev=0', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
      .replace(/^v/i, '');
  } catch {
    // ignore if git is unavailable
  }
  try {
    gitCommit = execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    // ignore
  }
  return { version: gitTag || pkgVersion, commit: gitCommit };
}

/**
 * Provides a no-op stub for `virtual:pwa-register/react` when building
 * native Desktop (Tauri) or Android (Capacitor) bundles (`VITE_NATIVE_BUILD=true`),
 * preventing Service Worker cache conflicts inside tauri:// and capacitor:// shells.
 */
function nativePwaStubPlugin(): Plugin {
  const virtualId = 'virtual:pwa-register/react';
  const resolvedId = '\0' + virtualId;
  return {
    name: 'zurea-native-pwa-stub',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id === resolvedId) {
        return `
          import { useState } from 'react';
          export function useRegisterSW() {
            const needRefresh = useState(false);
            const offlineReady = useState(false);
            return {
              needRefresh,
              offlineReady,
              updateServiceWorker: async () => {},
            };
          }
        `;
      }
      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  const isNativeBuild = process.env.VITE_NATIVE_BUILD === 'true';
  const { version: appVersion, commit: gitCommit } = resolveAppVersion();

  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __GIT_COMMIT__: JSON.stringify(gitCommit),
    },
    plugins: [
      react(),
      tailwindcss(),
      isNativeBuild
        ? nativePwaStubPlugin()
        : VitePWA({
        registerType: 'prompt',
        manifest: false,
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          // Rare heavy Mermaid diagram chunks are cached on first use (runtime), not precached upfront
          globIgnores: [
            '**/cynefin*.js',
            '**/architectureDiagram*.js',
            '**/sequenceDiagram*.js',
            '**/swimlanes*.js',
            '**/sankeyDiagram*.js',
            '**/c4Diagram*.js',
            '**/flowDiagram*.js',
            '**/ganttDiagram*.js',
            '**/xychartDiagram*.js',
            '**/vennDiagram*.js',
            '**/blockDiagram*.js',
            '**/quadrantDiagram*.js',
            '**/requirementDiagram*.js',
            '**/timeline-definition*.js',
            '**/erDiagram*.js',
            '**/gitGraphDiagram*.js',
            '**/wardleyDiagram*.js',
            '**/journeyDiagram*.js',
            '**/mindmap-definition*.js',
            '**/kanban-definition*.js',
            '**/ishikawaDiagram*.js',
            '**/katex*.js',
          ],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/manifest\.webmanifest$/,
            /^\/sw\.js$/,
            /^\/registerSW\.js$/,
            /^\/offline\.html$/,
          ],
          runtimeCaching: [
            {
              // Never cache authenticated API endpoints or sensitive user data
              urlPattern: ({ url }) =>
                (url as unknown as { pathname: string }).pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              // Never cache external AI providers or OAuth endpoints
              urlPattern: ({ url }) => {
                const host = (url as unknown as { hostname: string }).hostname;
                return (
                  host.includes('googleapis.com') &&
                  !host.includes('fonts.googleapis.com')
                ) || host.includes('openai.com') || host.includes('groq.com');
              },
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url }) =>
                (url as unknown as { hostname: string }).hostname === 'fonts.googleapis.com',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'zurea-font-styles',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: ({ url }) =>
                (url as unknown as { hostname: string }).hostname === 'fonts.gstatic.com',
              handler: 'CacheFirst',
              options: {
                cacheName: 'zurea-font-files',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
            {
              urlPattern: ({ url }) =>
                /^\/assets\/.+\.js$/.test((url as unknown as { pathname: string }).pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'zurea-lazy-chunks',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 60 },
              },
            },
          ],
        },
      }),
    ],
    server: {
      port: 5173,
      host: true, // Allow mobile devices on the same LAN to access
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },
      },
    },
    esbuild: isProd
      ? {
          drop: ['console', 'debugger'],
          legalComments: 'none',
        }
      : undefined,
    build: {
      sourcemap: false,
      minify: 'esbuild',
      target: 'es2020',
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'zustand'],
            'vendor-tiptap': [
              '@tiptap/react',
              '@tiptap/starter-kit',
              '@tiptap/extension-color',
              '@tiptap/extension-highlight',
              '@tiptap/extension-image',
              '@tiptap/extension-link',
              '@tiptap/extension-placeholder',
              '@tiptap/extension-table',
              '@tiptap/extension-table-cell',
              '@tiptap/extension-table-header',
              '@tiptap/extension-table-row',
              '@tiptap/extension-task-item',
              '@tiptap/extension-task-list',
              '@tiptap/extension-text-style',
              '@tiptap/extension-underline',
            ],
            'vendor-icons': ['lucide-react'],
            'vendor-zip': ['jszip'],
            'vendor-utils': ['idb', 'dompurify', 'minisearch'],
          },
        },
      },
    },
  };
});

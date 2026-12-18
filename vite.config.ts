import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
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
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                (url as unknown as { pathname: string }).pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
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
            'vendor-utils': ['idb', 'jszip', 'dompurify'],
          },
        },
      },
    },
  };
});

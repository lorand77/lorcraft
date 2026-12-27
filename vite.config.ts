import { defineConfig } from 'vite';
import { designStore } from './tools/designStore.ts';

export default defineConfig({
  base: './',                                        // works at any address, also lorand77.dev/lorcraft
  plugins: [designStore()],
  cacheDir: process.env.LORCRAFT_DATA ? `${process.env.LORCRAFT_DATA}/vite-cache` : undefined,   // the play test's own
  preview: { port: 5175, strictPort: true },         // npm run design: a finished copy that doesn't reload while code changes
  server: {
    port: Number(process.env.PORT ?? 5174),          // LorSpeed uses 5173; both can run together
    strictPort: true,
    // The repo is on a VMware shared folder, which doesn't report file changes: look every 300 ms.
    // Saved designs and worlds are not code: they must not reload the page.
    watch: { usePolling: true, interval: 300, ignored: ['**/designs/**', '**/data/**', '**/shots/**'] },
  },
});

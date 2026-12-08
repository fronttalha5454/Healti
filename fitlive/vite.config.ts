import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // API sözleşmesi tek kaynaktan (yalnızca tip): server/src/coach/contract.ts
      '@contract': fileURLToPath(new URL('../server/src/coach/contract.ts', import.meta.url)),
    },
  },
  server: { port: 5190, strictPort: true, fs: { allow: ['..'] } },
  build: { sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});

import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  server: {
    host: true,
    port: 5173
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/') || id.includes('node_modules\\three\\')) {
            return 'vendor-three';
          }
          if (id.includes('node_modules/preact/') || id.includes('node_modules\\preact\\')) {
            return 'vendor-preact';
          }
          return undefined;
        }
      }
    }
  }
});

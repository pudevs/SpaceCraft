import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-three',
              test: /[\\/]node_modules[\\/]three[\\/](?!examples[\\/]jsm[\\/](loaders|libs)[\\/])/,
              priority: 20,
            },
            {
              name: 'vendor-r3f',
              test: /[\\/]node_modules[\\/](@react-three|three-stdlib|troika-.*|maath)[\\/]/,
              priority: 15,
            },
            {
              name: 'vendor-state',
              test: /[\\/]node_modules[\\/](zod|zustand)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});

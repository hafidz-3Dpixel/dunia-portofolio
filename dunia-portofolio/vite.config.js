import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Set SINGLE_FILE=1 untuk menghasilkan satu file HTML mandiri (berguna untuk pratinjau cepat).
// Tanpa itu, build biasa (folder dist/) siap di-deploy ke Vercel/Netlify.
const single = process.env.SINGLE_FILE === '1';

export default defineConfig({
  plugins: single ? [viteSingleFile()] : [],
  build: {
    outDir: single ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 1200,
  },
});

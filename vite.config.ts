import { defineConfig } from 'vitest/config';

// base './' keeps asset paths relative so the same build works on
// GitHub Pages (sub-path), itch.io (zip) and Capacitor (file/https scheme).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

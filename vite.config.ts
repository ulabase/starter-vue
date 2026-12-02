/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  // unit tests run in a simulated browser: the components read localStorage and the DOM
  test: { environment: 'jsdom' },
});

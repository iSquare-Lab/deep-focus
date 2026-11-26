import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the built app works from any folder it is served from.
  base: './',
  build: {
    target: 'es2022',
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // A zone with daylight saving time, so the date tests cross real 23- and 25-hour days.
    env: { TZ: 'Europe/Paris' },
  },
});

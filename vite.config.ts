import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    target: 'es2022',
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // A zone with daylight saving time, so the date tests cross real 23- and 25-hour days.
    env: { TZ: 'Europe/Paris' },
  },
});

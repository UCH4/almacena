import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['tests/reglas/**/*.test.js'], testTimeout: 15000 } });

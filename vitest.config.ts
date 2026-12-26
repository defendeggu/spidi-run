import { defineConfig } from 'vitest/config';

// The first test of a file also loads the physics: busy or slow machines (CI) need more than the default 5 s.
export default defineConfig({ test: { testTimeout: 20_000 } });

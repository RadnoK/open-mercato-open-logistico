import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    test: {
      environment: 'node',
      include: ['src/**/__tests__/**/*.ai-test.(ts|tsx)'],
      testTimeout: 30_000,
      passWithNoTests: false,
      env,
      reporters: process.env.CI
        ? ['github-actions', 'default']
        : ['default'],
    },
    resolve: {
      alias: {
        '@/.mercato/generated': path.resolve(__dirname, '.mercato/generated'),
        '@/generated': path.resolve(__dirname, '.mercato/generated'),
        '@': path.resolve(__dirname, 'src'),
      },
    },
  }
})

import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.(ts|tsx)'],
    passWithNoTests: true,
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
})
